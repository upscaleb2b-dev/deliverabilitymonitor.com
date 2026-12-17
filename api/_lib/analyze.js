/**
 * Email-authentication analysis.
 *
 * Everything here is either pure (the parsers and the grader) or takes a
 * resolver, so the whole module is testable without a network. The pure
 * parsers hold the parts that are easy to get wrong — the SPF lookup budget
 * above all.
 */

/* ── SPF ─────────────────────────────────────────────────────────── */

/** Mechanisms that cost one DNS lookup each against the RFC 7208 limit of 10. */
const SPF_LOOKUP_MECHANISMS = new Set(['include', 'a', 'mx', 'ptr', 'exists']);
const SPF_LOOKUP_LIMIT = 10;

export function parseSpf(record) {
  const terms = record.trim().split(/\s+/).slice(1); // drop the v=spf1 token
  const out = { all: null, terms: [], redirect: null, raw: record };
  for (const term of terms) {
    const allMatch = /^([-~?+]?)all$/i.exec(term);
    if (allMatch) {
      out.all = allMatch[1] || '+';
      continue;
    }
    const redirect = /^redirect=(.+)$/i.exec(term);
    if (redirect) {
      out.redirect = redirect[1].toLowerCase();
      continue;
    }
    if (/^exp=/i.test(term)) continue; // explanation modifier, no lookup
    const mech = /^([-~?+]?)([a-z0-9]+)(?::(.*))?$/i.exec(term);
    if (!mech) {
      out.terms.push({ raw: term, kind: 'unparsed', costsLookup: false });
      continue;
    }
    const kind = mech[2].toLowerCase();
    out.terms.push({
      raw: term,
      qualifier: mech[1] || '+',
      kind,
      value: mech[3] ? mech[3].toLowerCase() : null,
      costsLookup: SPF_LOOKUP_MECHANISMS.has(kind),
    });
  }
  return out;
}

function spfRecordsIn(txts) {
  return txts.filter((t) => /^v=spf1(\s|$)/i.test(t.trim()));
}

/**
 * Walks include/redirect recursively and counts the real lookup cost. A domain
 * can sit under the limit in its own record and still break once a provider's
 * include expands, which is the single most common silent SPF failure.
 */
export async function evaluateSpf(domain, resolver) {
  const visited = new Set();
  const chain = [];
  let lookups = 0;
  let overLimit = false;

  async function walk(name, depth) {
    if (depth > 10 || visited.has(name)) return null;
    visited.add(name);
    const records = spfRecordsIn(await resolver.txt(name));
    if (records.length === 0) return { domain: name, found: false };
    if (records.length > 1) {
      return { domain: name, found: true, error: 'multiple SPF records (permerror)', records };
    }
    const parsed = parseSpf(records[0]);
    const node = { domain: name, found: true, record: records[0], all: parsed.all, children: [] };
    chain.push(node);

    for (const term of parsed.terms) {
      if (!term.costsLookup) continue;
      lookups += 1;
      if (lookups > SPF_LOOKUP_LIMIT) {
        overLimit = true;
        continue;
      }
      if (term.kind === 'include' && term.value) {
        const child = await walk(term.value, depth + 1);
        if (child) node.children.push(child);
      }
    }
    if (parsed.redirect) {
      lookups += 1;
      if (lookups > SPF_LOOKUP_LIMIT) overLimit = true;
      else {
        const child = await walk(parsed.redirect, depth + 1);
        if (child) node.children.push(child);
      }
    }
    return node;
  }

  const root = await walk(domain, 0);
  if (!root || !root.found) {
    return {
      found: false,
      lookups: 0,
      overLimit: false,
      verdict: 'fail',
      summary: `No SPF record on ${domain}. Receivers have nothing to check the envelope sender against.`,
    };
  }
  if (root.error) {
    return { found: true, error: root.error, lookups, overLimit, verdict: 'fail', summary: root.error };
  }

  const all = root.all;
  const notes = [];
  let verdict = 'pass';
  if (overLimit) {
    verdict = 'fail';
    notes.push(
      `The record needs ${lookups} DNS lookups once includes are expanded; the limit is ${SPF_LOOKUP_LIMIT}. Over the limit SPF returns permerror and receivers treat it as no SPF at all.`,
    );
  } else if (lookups >= 8) {
    verdict = verdict === 'pass' ? 'warn' : verdict;
    notes.push(`${lookups} of ${SPF_LOOKUP_LIMIT} DNS lookups used — little headroom before it breaks.`);
  }
  if (all === '+') {
    verdict = 'fail';
    notes.push('Ends in +all, which authorises the entire internet to send as this domain.');
  } else if (all === '?') {
    verdict = verdict === 'fail' ? 'fail' : 'warn';
    notes.push('Ends in ?all (neutral), which asserts nothing.');
  } else if (all === null) {
    verdict = verdict === 'fail' ? 'fail' : 'warn';
    notes.push('No all mechanism, so the record is open-ended.');
  } else if (all === '~') {
    notes.push('Ends in ~all (softfail) — normal, and the usual setting alongside an enforced DMARC policy.');
  } else if (all === '-') {
    notes.push('Ends in -all (hard fail) — the strictest setting.');
  }

  return {
    found: true,
    record: root.record,
    all,
    lookups,
    lookupLimit: SPF_LOOKUP_LIMIT,
    overLimit,
    chain: chain.map((c) => c.domain),
    verdict,
    summary: notes.join(' '),
  };
}

/* ── DMARC ───────────────────────────────────────────────────────── */

export function parseDmarc(record) {
  const out = { raw: record, tags: {} };
  for (const part of record.split(';')) {
    const [k, ...v] = part.split('=');
    if (!k || v.length === 0) continue;
    out.tags[k.trim().toLowerCase()] = v.join('=').trim();
  }
  return out;
}

export async function evaluateDmarc(domain, resolver) {
  const records = (await resolver.txt(`_dmarc.${domain}`)).filter((t) => /^v=DMARC1\s*;/i.test(t.trim()));
  if (records.length === 0) {
    return {
      found: false,
      verdict: 'fail',
      summary: `No DMARC record at _dmarc.${domain}. Nothing tells receivers what to do when SPF and DKIM fail, and Google and Microsoft now require one for bulk senders.`,
    };
  }
  if (records.length > 1) {
    return { found: true, verdict: 'fail', summary: 'More than one DMARC record — receivers ignore all of them.' };
  }

  const { tags } = parseDmarc(records[0]);
  const policy = (tags.p || '').toLowerCase();
  const pct = tags.pct === undefined ? 100 : Number(tags.pct);
  const notes = [];
  let verdict = 'pass';

  if (!policy) {
    verdict = 'fail';
    notes.push('No p= tag, so the record is invalid.');
  } else if (policy === 'none') {
    verdict = 'warn';
    notes.push('Policy is p=none — monitoring only. Failing mail is still delivered, so the domain is not protected from spoofing.');
  } else {
    notes.push(`Policy is p=${policy}, which is enforced.`);
  }
  if (Number.isFinite(pct) && pct < 100) {
    verdict = verdict === 'pass' ? 'warn' : verdict;
    notes.push(`pct=${pct}, so the policy applies to only ${pct}% of failing mail.`);
  }
  if (!tags.rua) {
    verdict = verdict === 'pass' ? 'warn' : verdict;
    notes.push('No rua= address, so no aggregate reports are being collected — you are enforcing blind.');
  }

  return {
    found: true,
    record: records[0],
    policy,
    subdomainPolicy: tags.sp || null,
    pct: Number.isFinite(pct) ? pct : null,
    rua: tags.rua || null,
    ruf: tags.ruf || null,
    alignment: { dkim: tags.adkim || 'r', spf: tags.aspf || 'r' },
    verdict,
    summary: notes.join(' '),
  };
}

/* ── DKIM ────────────────────────────────────────────────────────── */

/** Selectors worth probing when the caller does not know theirs. */
export const COMMON_DKIM_SELECTORS = [
  'google', 'selector1', 'selector2', 'k1', 'k2', 'k3', 's1', 's2',
  'dkim', 'default', 'mail', 'smtp', 'zoho', 'mandrill', 'sendgrid',
  'mailjet', 'postmark', 'sparkpost', 'amazonses', 'everlytickey1', 'pm',
];

function readDerLength(buf, pos) {
  let len = buf[pos++];
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4) return [null, pos];
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[pos++];
  }
  return [len, pos];
}

/**
 * True modulus size of a DKIM public key.
 *
 * Estimating this from the base64 length does not work: the DER wrapper is not
 * a constant overhead, so a real 1024-bit key reads as 976 and trips a
 * "weak key" warning that is simply wrong. (Observed against github.com's
 * live selector1 and k1 records.) Walking the SPKI structure to the modulus
 * is the only way to get it right.
 *
 * Returns null when the key cannot be parsed, which callers must treat as
 * "unknown size" rather than "weak".
 */
export function publicKeyBits(b64, keyType = 'rsa') {
  if (!b64) return null;
  let der;
  try {
    der = Buffer.from(b64, 'base64');
  } catch {
    return null;
  }
  if (der.length === 0) return null;
  // ed25519 keys are a raw 32-byte point, not DER.
  if (/ed25519/i.test(keyType)) return der.length === 32 ? 256 : null;

  let pos = 0;
  let len;
  if (der[pos++] !== 0x30) return null; // SubjectPublicKeyInfo
  [len, pos] = readDerLength(der, pos);
  if (len === null) return null;

  if (der[pos++] !== 0x30) return null; // AlgorithmIdentifier
  [len, pos] = readDerLength(der, pos);
  if (len === null) return null;
  pos += len;

  if (der[pos++] !== 0x03) return null; // BIT STRING
  [len, pos] = readDerLength(der, pos);
  if (len === null) return null;
  pos += 1; // unused-bits octet

  if (der[pos++] !== 0x30) return null; // RSAPublicKey
  [len, pos] = readDerLength(der, pos);
  if (len === null) return null;

  if (der[pos++] !== 0x02) return null; // modulus INTEGER
  let modLen;
  [modLen, pos] = readDerLength(der, pos);
  if (modLen === null || pos + modLen > der.length) return null;

  const end = pos + modLen;
  let start = pos;
  while (start < end && der[start] === 0x00) start += 1; // strip DER sign padding
  const byteCount = end - start;
  if (byteCount <= 0) return null;
  return (byteCount - 1) * 8 + (32 - Math.clz32(der[start]));
}

export function parseDkim(record) {
  const tags = {};
  for (const part of record.split(';')) {
    const [k, ...v] = part.split('=');
    if (!k || v.length === 0) continue;
    tags[k.trim().toLowerCase()] = v.join('=').trim();
  }
  return tags;
}

export async function evaluateDkim(domain, selectors, resolver) {
  const found = [];
  for (const selector of selectors) {
    const txts = await resolver.txt(`${selector}._domainkey.${domain}`);
    const rec = txts.find((t) => /(^|;)\s*v\s*=\s*DKIM1/i.test(t) || /(^|;)\s*p\s*=/i.test(t));
    if (!rec) continue;
    const tags = parseDkim(rec);
    const key = tags.p || '';
    found.push({
      selector,
      // An empty p= is a published-but-revoked key. It is not "no DKIM" and it
      // is not a working one, and conflating either way misleads.
      revoked: key === '',
      keyType: tags.k || 'rsa',
      keyBits: key ? publicKeyBits(key, tags.k || 'rsa') : null,
      testMode: /y/i.test(tags.t || ''),
    });
  }

  if (found.length === 0) {
    return {
      found: false,
      selectorsTried: selectors.length,
      verdict: 'warn',
      summary: `No DKIM key found on ${selectors.length} common selector${selectors.length === 1 ? '' : 's'}. That does not prove there is none — DKIM selectors are arbitrary, so pass your own with the selectors argument if you know it.`,
    };
  }

  const live = found.filter((f) => !f.revoked);
  const notes = [];
  let verdict = 'pass';
  if (live.length === 0) {
    verdict = 'fail';
    notes.push('Every key found is published with an empty p=, which means revoked.');
  } else {
    notes.push(`${live.length} active key${live.length === 1 ? '' : 's'}: ${live.map((f) => f.selector).join(', ')}.`);
  }
  for (const f of live) {
    // Only warn on a size we actually parsed. An unparseable key is unknown,
    // not weak — guessing produced false positives on real 1024-bit keys.
    if (f.keyBits !== null && f.keyBits < 1024) {
      verdict = 'warn';
      notes.push(`Selector ${f.selector} has a ${f.keyBits}-bit key; below 1024 bits is weak and some receivers ignore it.`);
    }
    if (f.testMode) {
      verdict = verdict === 'fail' ? 'fail' : 'warn';
      notes.push(`Selector ${f.selector} has t=y (test mode), so receivers are told to treat failures as if DKIM were not deployed.`);
    }
  }
  return { found: true, keys: found, verdict, summary: notes.join(' ') };
}

/* ── MX ──────────────────────────────────────────────────────────── */

const MX_PROVIDERS = [
  [/\.google\.com$|\.googlemail\.com$/, 'Google Workspace'],
  [/\.protection\.outlook\.com$|\.outlook\.com$/, 'Microsoft 365'],
  [/\.pphosted\.com$|\.ppe-hosted\.com$/, 'Proofpoint'],
  [/\.mimecast\.com$/, 'Mimecast'],
  [/\.messagelabs\.com$/, 'Broadcom / Symantec'],
  [/\.zoho\.com$|\.zoho\.eu$/, 'Zoho'],
  [/\.mail\.protection\.outlook\.com$/, 'Microsoft 365'],
  [/\.secureserver\.net$/, 'GoDaddy'],
  [/\.improvmx\.com$/, 'ImprovMX'],
  [/\.fastmail\.com$|\.messagingengine\.com$/, 'Fastmail'],
  [/\.yandex\.net$/, 'Yandex'],
  [/\.qq\.com$/, 'Tencent QQ'],
  [/\.barracudanetworks\.com$/, 'Barracuda'],
];

export function detectMxProvider(exchanges) {
  for (const host of exchanges) {
    for (const [pattern, name] of MX_PROVIDERS) {
      if (pattern.test(host)) return name;
    }
  }
  return null;
}

export async function evaluateMx(domain, resolver) {
  const records = await resolver.mx(domain);
  if (records.length === 0) {
    return {
      found: false,
      verdict: 'fail',
      summary: `No MX records on ${domain}, so it cannot receive mail. For a send-only domain that is deliberate, but it also means bounces and replies go nowhere.`,
    };
  }
  const provider = detectMxProvider(records.map((r) => r.exchange));
  return {
    found: true,
    records,
    provider,
    verdict: 'pass',
    summary: provider
      ? `${records.length} MX record${records.length === 1 ? '' : 's'}, hosted on ${provider}.`
      : `${records.length} MX record${records.length === 1 ? '' : 's'}; provider not recognised from the hostnames.`,
  };
}

/* ── overall grade ───────────────────────────────────────────────── */

const WEIGHTS = { pass: 0, warn: 1, fail: 3 };

export function gradeAuth({ spf, dmarc, dkim, mx }) {
  const parts = [spf, dmarc, dkim, mx].filter(Boolean);
  const score = parts.reduce((n, p) => n + (WEIGHTS[p.verdict] ?? 0), 0);
  let grade;
  if (score === 0) grade = 'A';
  else if (score <= 1) grade = 'B';
  else if (score <= 3) grade = 'C';
  else if (score <= 6) grade = 'D';
  else grade = 'F';

  const failing = parts.filter((p) => p.verdict === 'fail').length;
  const warning = parts.filter((p) => p.verdict === 'warn').length;
  return {
    grade,
    failing,
    warning,
    headline:
      failing > 0
        ? `${failing} check${failing === 1 ? '' : 's'} failing, ${warning} warning${warning === 1 ? '' : 's'}.`
        : warning > 0
          ? `Nothing failing, ${warning} warning${warning === 1 ? '' : 's'}.`
          : 'All authentication checks pass.',
  };
}
