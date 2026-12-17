/**
 * DNSBL / blocklist checks.
 *
 * The trap this module exists to avoid: the major zones refuse queries that
 * arrive via a public resolver, and they signal that refusal with an ordinary
 * A record in 127.255.255.0/24 rather than an error. A checker that treats
 * "got an A record" as "listed" reports false positives, and one that treats
 * "no usable answer" as "clean" reports false negatives. Both are worse than
 * saying nothing, so a refused query is reported as `unavailable` and never
 * folded into the verdict.
 *
 * Getting authoritative answers in production means querying from an
 * unblocked resolver — in practice a Spamhaus DQS key or a self-hosted
 * recursive resolver. See docs/mcp-server.md.
 */

import { RCODE } from './resolver.js';

/** Zones queried with a reversed IPv4 address. */
export const IP_ZONES = [
  { zone: 'zen.spamhaus.org', name: 'Spamhaus ZEN', publicResolverFriendly: false },
  { zone: 'bl.spamcop.net', name: 'SpamCop', publicResolverFriendly: true },
  { zone: 'b.barracudacentral.org', name: 'Barracuda', publicResolverFriendly: false },
  { zone: 'dnsbl.sorbs.net', name: 'SORBS', publicResolverFriendly: true },
];

/** Zones queried with the domain itself. */
export const DOMAIN_ZONES = [
  { zone: 'dbl.spamhaus.org', name: 'Spamhaus DBL', publicResolverFriendly: false },
  { zone: 'multi.surbl.org', name: 'SURBL', publicResolverFriendly: true },
];

export function reverseIpv4(ip) {
  const parts = String(ip).split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p) || Number(p) > 255)) return null;
  return parts.reverse().join('.');
}

/**
 * 127.255.255.x is the reserved "your query was rejected" range: .252 typing
 * error, .254 query came via an unauthorised/public resolver, .255 rate limit.
 * None of them mean the subject is listed.
 */
export function classifyAnswers(addresses) {
  if (addresses.length === 0) return { state: 'not-listed', codes: [] };
  const refusals = addresses.filter((a) => a.startsWith('127.255.255.'));
  if (refusals.length === addresses.length) {
    return { state: 'unavailable', codes: addresses, reason: refusalReason(refusals[0]) };
  }
  return { state: 'listed', codes: addresses.filter((a) => !a.startsWith('127.255.255.')) };
}

function refusalReason(code) {
  if (code === '127.255.255.254') return 'the zone refuses queries from public resolvers';
  if (code === '127.255.255.255') return 'the zone rate-limited this resolver';
  if (code === '127.255.255.252') return 'the zone rejected the query as malformed';
  return 'the zone rejected the query';
}

async function probe(resolver, lookupName, entry) {
  try {
    const { status, answers } = await resolver.query(lookupName, 'A');
    if (status === RCODE.NXDOMAIN) return { ...entry, state: 'not-listed', codes: [] };
    if (status !== RCODE.NOERROR) {
      return { ...entry, state: 'unavailable', reason: `lookup returned DNS status ${status}` };
    }
    const addresses = answers.filter((a) => a.type === 1).map((a) => a.data);
    return { ...entry, ...classifyAnswers(addresses) };
  } catch (err) {
    return { ...entry, state: 'unavailable', reason: err.message };
  }
}

export async function checkIp(ip, resolver) {
  const reversed = reverseIpv4(ip);
  if (!reversed) return { ip, error: 'Not an IPv4 address. IPv6 blocklist lookups are not supported.' };
  const results = await Promise.all(
    IP_ZONES.map((entry) => probe(resolver, `${reversed}.${entry.zone}`, entry)),
  );
  return { ip, results, ...summarise(results) };
}

export async function checkDomain(domain, resolver) {
  const results = await Promise.all(
    DOMAIN_ZONES.map((entry) => probe(resolver, `${domain}.${entry.zone}`, entry)),
  );
  return { domain, results, ...summarise(results) };
}

function summarise(results) {
  const listed = results.filter((r) => r.state === 'listed');
  const unavailable = results.filter((r) => r.state === 'unavailable');
  const checked = results.filter((r) => r.state === 'not-listed');

  const notes = [];
  let verdict;
  if (listed.length > 0) {
    verdict = 'fail';
    notes.push(`Listed on ${listed.map((r) => r.name).join(', ')}.`);
  } else if (checked.length === 0) {
    verdict = 'unknown';
    notes.push('No zone returned a usable answer, so this is not evidence of being clean.');
  } else {
    verdict = 'pass';
    notes.push(`Not listed on ${checked.map((r) => r.name).join(', ')}.`);
  }
  if (unavailable.length > 0) {
    notes.push(
      `${unavailable.length} zone${unavailable.length === 1 ? '' : 's'} could not be checked (${unavailable
        .map((r) => `${r.name}: ${r.reason}`)
        .join('; ')}). Treat those as unknown, not clean.`,
    );
  }
  return { verdict, summary: notes.join(' '), listedCount: listed.length, uncheckedCount: unavailable.length };
}
