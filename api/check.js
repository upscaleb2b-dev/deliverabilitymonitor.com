/**
 * GET /api/check?domain=example.com
 *
 * The homepage "Check free" box. Same engine as the MCP server — it reuses
 * api/_lib/analyze.js rather than reimplementing any of it, so the answer a
 * visitor gets and the answer an AI client gets cannot drift apart.
 *
 * Read-only: public DNS lookups, nothing stored.
 */

import { createResolver, normaliseDomain } from './_lib/resolver.js';
import {
  evaluateSpf,
  evaluateDmarc,
  evaluateDkim,
  evaluateMx,
  gradeAuth,
  COMMON_DKIM_SELECTORS,
} from './_lib/analyze.js';

const RATE_LIMIT = { windowMs: 60_000, max: 10 };
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_LIMIT.windowMs);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear(); // crude cap; this is per-instance memory
  return recent.length > RATE_LIMIT.max;
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'public, max-age=300',
  });
  res.end(body);
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return send(res, 405, { error: 'Method not allowed' });
  }

  const url = new URL(req.url, 'http://localhost');
  const raw = url.searchParams.get('domain') || (req.body && req.body.domain) || '';
  const domain = normaliseDomain(raw);
  if (!domain) {
    return send(res, 400, { error: 'Enter a domain like example.com' });
  }

  const ip =
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  if (rateLimited(ip)) {
    return send(res, 429, { error: 'Too many checks — wait a minute and try again.' });
  }

  try {
    const resolver = createResolver();
    const [spf, dmarc, dkim, mx] = await Promise.all([
      evaluateSpf(domain, resolver),
      evaluateDmarc(domain, resolver),
      evaluateDkim(domain, COMMON_DKIM_SELECTORS, resolver),
      evaluateMx(domain, resolver),
    ]);
    const grade = gradeAuth({ spf, dmarc, dkim, mx });

    return send(res, 200, {
      domain,
      grade: grade.grade,
      headline: grade.headline,
      checks: [
        { name: 'SPF', verdict: spf.verdict, detail: spf.summary },
        { name: 'DKIM', verdict: dkim.verdict, detail: dkim.summary },
        { name: 'DMARC', verdict: dmarc.verdict, detail: dmarc.summary },
        { name: 'MX', verdict: mx.verdict, detail: mx.summary },
      ],
      // Said plainly here as well as in the UI: authentication is not placement.
      note: 'Authentication being correct does not guarantee inbox placement. It removes one reason for rejection; reputation and content decide the rest.',
    });
  } catch (err) {
    console.error('check failed', err);
    return send(res, 502, { error: 'Could not complete the DNS lookups. Try again shortly.' });
  }
}
