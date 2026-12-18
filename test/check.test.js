/**
 * /api/check — the homepage domain box. Shares its engine with the MCP
 * server, so these tests guard the HTTP wrapper and the contract the
 * front-end script depends on, not the analysis itself.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

import handler from '../api/check.js';

const ZONE = {
  'acme.test|TXT': [{ type: 16, data: '"v=spf1 ip4:198.51.100.0/24 -all"' }],
  '_dmarc.acme.test|TXT': [{ type: 16, data: '"v=DMARC1; p=reject; rua=mailto:d@acme.test"' }],
  'acme.test|MX': [{ type: 15, data: '10 aspmx.l.google.com.' }],
};

async function withServer(run, zone = ZONE) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const href = typeof url === 'string' ? url : url.url;
    if (!href.includes('cloudflare-dns.com')) return realFetch(url, init);
    const u = new URL(href);
    const hit = zone[`${u.searchParams.get('name')}|${u.searchParams.get('type')}`];
    return new Response(JSON.stringify(hit ? { Status: 0, Answer: hit } : { Status: 3 }), { status: 200 });
  };
  const server = createServer((req, res) => {
    handler(req, res).catch(() => { if (!res.headersSent) res.writeHead(500).end(); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    return await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((r) => server.close(r));
    globalThis.fetch = realFetch;
  }
}

test('a good domain returns a grade and one entry per mechanism', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/check?domain=acme.test`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.domain, 'acme.test');
    assert.match(body.grade, /^[A-F]$/);
    // The front-end renders exactly these four rows.
    assert.deepEqual(body.checks.map((c) => c.name), ['SPF', 'DKIM', 'DMARC', 'MX']);
    for (const c of body.checks) {
      assert.ok(['pass', 'warn', 'fail', 'unknown'].includes(c.verdict), c.verdict);
      assert.ok(c.detail.length > 0);
    }
    // The placement caveat must reach the visitor, not just the docs.
    assert.match(body.note, /does not guarantee inbox placement/);
  });
});

test('an email address or URL is accepted and reduced to the domain', async () => {
  await withServer(async (base) => {
    for (const q of ['sales@acme.test', 'https://acme.test/pricing']) {
      const body = await (await fetch(`${base}/api/check?domain=${encodeURIComponent(q)}`)).json();
      assert.equal(body.domain, 'acme.test', `failed for ${q}`);
    }
  });
});

test('junk input is a 400 with a usable message, not a crash', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/check?domain=not%20a%20domain`);
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /Enter a domain/);
  });
});

test('a missing domain is rejected', async () => {
  await withServer(async (base) => {
    assert.equal((await fetch(`${base}/api/check`)).status, 400);
  });
});

test('a domain with no records still grades rather than erroring', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/check?domain=empty.test`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.grade, 'F');
    assert.ok(body.checks.some((c) => c.verdict === 'fail'));
  }, {});
});

test('other methods are refused', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/check?domain=acme.test`, { method: 'DELETE' });
    assert.equal(res.status, 405);
  });
});
