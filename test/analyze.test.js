import { test } from 'node:test';
import assert from 'node:assert/strict';

import { joinTxtChunks, normaliseDomain } from '../api/_lib/resolver.js';
import {
  parseSpf,
  evaluateSpf,
  evaluateDmarc,
  evaluateDkim,
  evaluateMx,
  detectMxProvider,
  gradeAuth,
  publicKeyBits,
} from '../api/_lib/analyze.js';
import { classifyAnswers, reverseIpv4, checkDomain } from '../api/_lib/blacklist.js';
import { stubResolver, HEALTHY_ZONE, OVER_LIMIT_ZONE, TEST_DKIM_KEY } from './stub-resolver.js';

/* ── resolver helpers ────────────────────────────────────────────── */

test('joinTxtChunks concatenates a split TXT record with no separator', () => {
  // A >255-byte DKIM key arrives as several quoted strings; losing the join
  // turns a valid key into a malformed one.
  assert.equal(joinTxtChunks('"v=DKIM1; p=AAAA" "BBBB"'), 'v=DKIM1; p=AAAABBBB');
  assert.equal(joinTxtChunks('"v=spf1 -all"'), 'v=spf1 -all');
});

test('normaliseDomain accepts domains, emails and URLs, and rejects junk', () => {
  assert.equal(normaliseDomain('Example.COM'), 'example.com');
  assert.equal(normaliseDomain('someone@mail.example.com'), 'mail.example.com');
  assert.equal(normaliseDomain('https://example.com/pricing?x=1'), 'example.com');
  assert.equal(normaliseDomain('example.com.'), 'example.com');
  assert.equal(normaliseDomain('not a domain'), null);
  assert.equal(normaliseDomain('localhost'), null);
  assert.equal(normaliseDomain(''), null);
  assert.equal(normaliseDomain(undefined), null);
});

/* ── SPF ─────────────────────────────────────────────────────────── */

test('parseSpf marks only the mechanisms that cost a DNS lookup', () => {
  const p = parseSpf('v=spf1 ip4:1.2.3.4 include:a.test a mx ptr exists:b.test ip6:::1 ~all');
  const costly = p.terms.filter((t) => t.costsLookup).map((t) => t.kind);
  assert.deepEqual(costly, ['include', 'a', 'mx', 'ptr', 'exists']);
  assert.equal(p.all, '~');
  // ip4/ip6 are free
  assert.equal(p.terms.filter((t) => t.kind === 'ip4')[0].costsLookup, false);
});

test('parseSpf reads the all qualifier and the redirect modifier', () => {
  assert.equal(parseSpf('v=spf1 -all').all, '-');
  assert.equal(parseSpf('v=spf1 +all').all, '+');
  assert.equal(parseSpf('v=spf1 ?all').all, '?');
  assert.equal(parseSpf('v=spf1 ip4:1.2.3.4').all, null);
  assert.equal(parseSpf('v=spf1 redirect=other.test').redirect, 'other.test');
});

test('evaluateSpf passes a healthy record and counts its real lookups', async () => {
  const spf = await evaluateSpf('good.test', stubResolver(HEALTHY_ZONE));
  assert.equal(spf.found, true);
  assert.equal(spf.verdict, 'pass');
  assert.equal(spf.all, '-');
  assert.equal(spf.lookups, 1);
  assert.equal(spf.overLimit, false);
});

test('evaluateSpf catches a record that only breaches the limit once includes expand', async () => {
  // The headline case: bloated.test lists three includes and looks fine, but
  // expanding them costs 11 lookups, so receivers get a permerror and treat
  // the domain as having no SPF at all.
  const spf = await evaluateSpf('bloated.test', stubResolver(OVER_LIMIT_ZONE));
  assert.equal(spf.overLimit, true);
  assert.equal(spf.verdict, 'fail');
  assert.ok(spf.lookups > 10, `expected >10 lookups, got ${spf.lookups}`);
  assert.match(spf.summary, /limit is 10/);
  assert.match(spf.summary, /permerror/);
});

test('evaluateSpf fails a missing record and a +all record', async () => {
  const missing = await evaluateSpf('nothing.test', stubResolver());
  assert.equal(missing.found, false);
  assert.equal(missing.verdict, 'fail');

  const open = await evaluateSpf('open.test', stubResolver({ txt: { 'open.test': 'v=spf1 +all' } }));
  assert.equal(open.verdict, 'fail');
  assert.match(open.summary, /entire internet/);
});

test('evaluateSpf reports two SPF records as a permerror', async () => {
  const r = stubResolver({ txt: { 'dupe.test': ['v=spf1 ip4:1.1.1.1 ~all', 'v=spf1 ip4:2.2.2.2 ~all'] } });
  const spf = await evaluateSpf('dupe.test', r);
  assert.equal(spf.verdict, 'fail');
  assert.match(spf.summary, /multiple SPF records/);
});

test('evaluateSpf does not loop on a circular include', async () => {
  const r = stubResolver({
    txt: { 'loop.test': 'v=spf1 include:back.test ~all', 'back.test': 'v=spf1 include:loop.test ~all' },
  });
  const spf = await evaluateSpf('loop.test', r);
  assert.equal(spf.found, true); // terminated rather than hanging
});

/* ── DMARC ───────────────────────────────────────────────────────── */

test('evaluateDmarc grades policy strength and reporting', async () => {
  const strong = await evaluateDmarc('good.test', stubResolver(HEALTHY_ZONE));
  assert.equal(strong.verdict, 'pass');
  assert.equal(strong.policy, 'reject');
  assert.equal(strong.rua, 'mailto:dmarc@good.test');

  const none = await evaluateDmarc('weak.test', stubResolver({
    txt: { '_dmarc.weak.test': 'v=DMARC1; p=none; rua=mailto:x@weak.test' },
  }));
  assert.equal(none.verdict, 'warn');
  assert.match(none.summary, /monitoring only/);

  const missing = await evaluateDmarc('bare.test', stubResolver());
  assert.equal(missing.verdict, 'fail');
  assert.match(missing.summary, /bulk senders/);
});

test('evaluateDmarc warns on partial pct and on missing aggregate reporting', async () => {
  const partial = await evaluateDmarc('part.test', stubResolver({
    txt: { '_dmarc.part.test': 'v=DMARC1; p=reject; pct=20; rua=mailto:x@part.test' },
  }));
  assert.equal(partial.verdict, 'warn');
  assert.equal(partial.pct, 20);
  assert.match(partial.summary, /20% of failing mail/);

  const blind = await evaluateDmarc('blind.test', stubResolver({
    txt: { '_dmarc.blind.test': 'v=DMARC1; p=quarantine' },
  }));
  assert.equal(blind.verdict, 'warn');
  assert.match(blind.summary, /enforcing blind/);
});

/* ── DKIM ────────────────────────────────────────────────────────── */

test('publicKeyBits reads the true modulus size of real RSA keys', async () => {
  // Estimating from the base64 length undershoots by a non-constant amount
  // (-48 bits at 1024, -16 at 2048), so a genuine 1024-bit key reported as
  // 976 and tripped the "weak key" warning. Seen live on github.com's
  // selector1 and k1 before this was parsed properly.
  const crypto = await import('node:crypto');
  for (const bits of [1024, 2048, 4096]) {
    const der = crypto
      .generateKeyPairSync('rsa', { modulusLength: bits })
      .publicKey.export({ type: 'spki', format: 'der' })
      .toString('base64');
    assert.equal(publicKeyBits(der), bits, `expected exactly ${bits} bits`);
  }
});

test('publicKeyBits returns null for a key it cannot parse, never a guess', () => {
  // null means "unknown size" and must not be reported as weak.
  assert.equal(publicKeyBits('A'.repeat(392)), null);
  assert.equal(publicKeyBits(''), null);
  assert.equal(publicKeyBits(null), null);
});

test('a real 1024-bit key is not reported as weak', async () => {
  const crypto = await import('node:crypto');
  const der = crypto
    .generateKeyPairSync('rsa', { modulusLength: 1024 })
    .publicKey.export({ type: 'spki', format: 'der' })
    .toString('base64');
  const dkim = await evaluateDkim('ok.test', ['s1'], stubResolver({
    txt: { 's1._domainkey.ok.test': 'v=DKIM1; k=rsa; p=' + der },
  }));
  assert.equal(dkim.keys[0].keyBits, 1024);
  assert.equal(dkim.verdict, 'pass');
  assert.doesNotMatch(dkim.summary, /weak/);
});

test('a genuinely weak 512-bit key is still flagged', async () => {
  const crypto = await import('node:crypto');
  const der = crypto
    .generateKeyPairSync('rsa', { modulusLength: 512 })
    .publicKey.export({ type: 'spki', format: 'der' })
    .toString('base64');
  const dkim = await evaluateDkim('weakkey.test', ['s1'], stubResolver({
    txt: { 's1._domainkey.weakkey.test': 'v=DKIM1; k=rsa; p=' + der },
  }));
  assert.equal(dkim.keys[0].keyBits, 512);
  assert.equal(dkim.verdict, 'warn');
  assert.match(dkim.summary, /512-bit key; below 1024/);
});

test('evaluateDkim finds a key on a known selector', async () => {
  const dkim = await evaluateDkim('good.test', ['google'], stubResolver(HEALTHY_ZONE));
  assert.equal(dkim.found, true);
  assert.equal(dkim.verdict, 'pass');
  assert.equal(dkim.keys[0].selector, 'google');
  assert.equal(dkim.keys[0].revoked, false);
});

test('evaluateDkim treats an empty p= as revoked, not as absent', async () => {
  // Published-but-revoked is a distinct state. Reporting it as "no DKIM"
  // sends someone to re-publish a key they already have.
  const dkim = await evaluateDkim('revoked.test', ['s1'], stubResolver({
    txt: { 's1._domainkey.revoked.test': 'v=DKIM1; k=rsa; p=' },
  }));
  assert.equal(dkim.found, true);
  assert.equal(dkim.keys[0].revoked, true);
  assert.equal(dkim.verdict, 'fail');
  assert.match(dkim.summary, /revoked/);
});

test('evaluateDkim is honest that a miss only covers the selectors tried', async () => {
  const dkim = await evaluateDkim('unknown.test', ['google', 'selector1'], stubResolver());
  assert.equal(dkim.found, false);
  assert.equal(dkim.verdict, 'warn');
  assert.match(dkim.summary, /does not prove there is none/);
});

test('evaluateDkim flags a test-mode key', async () => {
  const dkim = await evaluateDkim('t.test', ['s1'], stubResolver({
    txt: { 's1._domainkey.t.test': 'v=DKIM1; k=rsa; t=y; p=' + TEST_DKIM_KEY },
  }));
  assert.equal(dkim.verdict, 'warn');
  assert.match(dkim.summary, /test mode/);
});

/* ── MX ──────────────────────────────────────────────────────────── */

test('detectMxProvider recognises the big hosts', () => {
  assert.equal(detectMxProvider(['aspmx.l.google.com']), 'Google Workspace');
  assert.equal(detectMxProvider(['example-com.mail.protection.outlook.com']), 'Microsoft 365');
  assert.equal(detectMxProvider(['mx.example.net']), null);
});

test('evaluateMx reports records in preference order and fails an empty set', async () => {
  const mx = await evaluateMx('good.test', stubResolver(HEALTHY_ZONE));
  assert.equal(mx.found, true);
  assert.equal(mx.provider, 'Google Workspace');
  assert.equal(mx.records[0].preference, 1);

  const none = await evaluateMx('nomx.test', stubResolver());
  assert.equal(none.verdict, 'fail');
  assert.match(none.summary, /bounces and replies/);
});

/* ── blocklists ──────────────────────────────────────────────────── */

test('reverseIpv4 reverses octets and rejects non-IPv4 input', () => {
  assert.equal(reverseIpv4('192.0.2.5'), '5.2.0.192');
  assert.equal(reverseIpv4('999.0.0.1'), null);
  assert.equal(reverseIpv4('2001:db8::1'), null);
});

test('classifyAnswers treats a 127.255.255.x refusal as unavailable, never as listed', () => {
  // This is the whole point of the module. .254 means "your resolver is not
  // allowed to ask", and counting it as a listing would be a false positive.
  const refused = classifyAnswers(['127.255.255.254']);
  assert.equal(refused.state, 'unavailable');
  assert.match(refused.reason, /public resolvers/);

  assert.equal(classifyAnswers([]).state, 'not-listed');
  assert.equal(classifyAnswers(['127.0.0.2']).state, 'listed');
});

test('a blocklist result where every zone refused is unknown, not clean', async () => {
  const r = stubResolver({
    a: {
      'x.test.dbl.spamhaus.org': '127.255.255.254',
      'x.test.multi.surbl.org': '127.255.255.254',
    },
  });
  const res = await checkDomain('x.test', r);
  assert.equal(res.verdict, 'unknown');
  assert.match(res.summary, /not evidence of being clean/);
  assert.equal(res.uncheckedCount, 2);
});

test('a genuine listing fails and is named', async () => {
  const r = stubResolver({ a: { 'bad.test.multi.surbl.org': '127.0.0.64' } });
  const res = await checkDomain('bad.test', r);
  assert.equal(res.verdict, 'fail');
  assert.equal(res.listedCount, 1);
  assert.match(res.summary, /SURBL/);
});

/* ── grading ─────────────────────────────────────────────────────── */

test('gradeAuth gives A for a clean sweep and a low grade for multiple failures', () => {
  const pass = { verdict: 'pass', summary: '' };
  const fail = { verdict: 'fail', summary: '' };
  const warn = { verdict: 'warn', summary: '' };

  assert.equal(gradeAuth({ spf: pass, dmarc: pass, dkim: pass, mx: pass }).grade, 'A');
  assert.equal(gradeAuth({ spf: pass, dmarc: warn, dkim: pass, mx: pass }).grade, 'B');

  const bad = gradeAuth({ spf: fail, dmarc: fail, dkim: fail, mx: pass });
  assert.equal(bad.grade, 'F');
  assert.equal(bad.failing, 3);
  assert.match(bad.headline, /3 checks failing/);
});
