#!/usr/bin/env node
/**
 * Submit this site's sitemap URLs to IndexNow.
 *
 * Bing, Yandex, Seznam and Naver re-crawl a URL soon after it is submitted.
 * Google does not take IndexNow; it reads sitemap.xml via Search Console.
 *
 * The URLs come from sitemap.xml so the two can never drift apart, and the
 * key is read from the key file in the repo root rather than hard-coded,
 * so rotating the key is a matter of replacing that one file.
 *
 *   node scripts/indexnow.mjs            submit every URL in sitemap.xml
 *   node scripts/indexnow.mjs --dry-run  print what would be sent
 *   node scripts/indexnow.mjs <url>...   submit only these URLs
 *
 * Node's fetch needs NODE_USE_ENV_PROXY=1 to honour HTTPS_PROXY in the
 * cloud sandbox; harmless everywhere else.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOST = 'www.deliverabilitymonitor.com';
const ENDPOINT = 'https://api.indexnow.org/indexnow';

/** The key file is named after its own contents: <key>.txt holding <key>. */
function readKey() {
  const named = readdirSync(ROOT).filter(f => /^[0-9a-f]{8,128}\.txt$/.test(f));
  if (named.length !== 1) {
    throw new Error(`expected exactly one IndexNow key file in the repo root, found ${named.length}`);
  }
  const file = named[0];
  const key = readFileSync(join(ROOT, file), 'utf8').trim();
  if (`${key}.txt` !== file) {
    throw new Error(`key file ${file} does not contain its own name (${key}); IndexNow will reject it`);
  }
  return key;
}

function sitemapUrls() {
  const xml = readFileSync(join(ROOT, 'sitemap.xml'), 'utf8');
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1]);
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const explicit = args.filter(a => a.startsWith('http'));

const key = readKey();
const urlList = explicit.length ? explicit : sitemapUrls();

const offSite = urlList.filter(u => new URL(u).host !== HOST);
if (offSite.length) {
  throw new Error(`IndexNow only accepts URLs on ${HOST}; refusing: ${offSite.join(', ')}`);
}

const body = {
  host: HOST,
  key,
  keyLocation: `https://${HOST}/${key}.txt`,
  urlList,
};

console.log(`${urlList.length} URL(s), key ${key.slice(0, 8)}…`);
for (const u of urlList) console.log('  ' + u);

if (dryRun) {
  console.log('\n--dry-run, nothing sent');
  process.exit(0);
}

// The key must already be live at keyLocation or IndexNow returns 403.
const probe = await fetch(body.keyLocation);
const served = (await probe.text()).trim();
if (!probe.ok || served !== key) {
  throw new Error(`key file not serving correctly at ${body.keyLocation} (HTTP ${probe.status}, body ${JSON.stringify(served.slice(0, 40))})`);
}
console.log(`\nkey file verified live at ${body.keyLocation}`);

const res = await fetch(ENDPOINT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(body),
});
const text = await res.text();

// 200 accepted, 202 accepted but key not yet validated. Both are successes.
console.log(`\nIndexNow responded ${res.status} ${res.statusText}${text ? ' ' + text.slice(0, 300) : ''}`);
if (res.status !== 200 && res.status !== 202) process.exit(1);
console.log(res.status === 202 ? 'Accepted; key validation pending.' : 'Accepted.');
