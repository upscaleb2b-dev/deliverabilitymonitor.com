/**
 * DNS-over-HTTPS resolver.
 *
 * Why DoH rather than node:dns — a serverless function cannot rely on raw UDP
 * 53 being open, and the platform resolver differs between runtimes. DoH is
 * plain HTTPS, so it behaves the same on Vercel, Cloudflare Workers or a local
 * box, and it is trivially stubbable in tests (inject `fetchImpl`).
 *
 * The JSON DoH response shape is:
 *   { Status: 0, Answer: [ { name, type, TTL, data }, ... ] }
 * Status follows DNS RCODE: 0 NOERROR, 2 SERVFAIL, 3 NXDOMAIN.
 */

const DOH_ENDPOINT = 'https://cloudflare-dns.com/dns-query';

export const RCODE = { NOERROR: 0, FORMERR: 1, SERVFAIL: 2, NXDOMAIN: 3, REFUSED: 5 };

const TYPE = { A: 1, TXT: 16, MX: 15, NS: 2, CNAME: 5 };

/**
 * A TXT record longer than 255 bytes arrives as several quoted strings that
 * must be concatenated with no separator. DKIM keys and long SPF records hit
 * this constantly, and naive parsers lose the join and then report the record
 * as malformed.
 */
export function joinTxtChunks(data) {
  const chunks = data.match(/"((?:[^"\\]|\\.)*)"/g);
  if (!chunks) return data.replace(/^"|"$/g, '');
  return chunks.map((c) => c.slice(1, -1).replace(/\\"/g, '"')).join('');
}

export function createResolver({ fetchImpl = fetch, endpoint = DOH_ENDPOINT, timeoutMs = 5000 } = {}) {
  async function query(name, type) {
    const url = `${endpoint}?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await fetchImpl(url, {
        headers: { accept: 'application/dns-json' },
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      const reason = err && err.name === 'AbortError' ? 'timed out' : 'could not be reached';
      throw new ResolverError(`DNS lookup for ${name} ${reason}`);
    }
    clearTimeout(timer);
    if (!res.ok) throw new ResolverError(`DNS lookup for ${name} failed (HTTP ${res.status})`);
    const body = await res.json();
    return {
      status: typeof body.Status === 'number' ? body.Status : RCODE.SERVFAIL,
      answers: Array.isArray(body.Answer) ? body.Answer : [],
    };
  }

  return {
    /** TXT strings at `name`, already de-chunked. Empty array when absent. */
    async txt(name) {
      const { status, answers } = await query(name, 'TXT');
      if (status === RCODE.NXDOMAIN) return [];
      return answers.filter((a) => a.type === TYPE.TXT).map((a) => joinTxtChunks(a.data));
    },

    /** MX records sorted by preference, lowest (most preferred) first. */
    async mx(name) {
      const { status, answers } = await query(name, 'MX');
      if (status === RCODE.NXDOMAIN) return [];
      return answers
        .filter((a) => a.type === TYPE.MX)
        .map((a) => {
          const [pref, ...host] = String(a.data).trim().split(/\s+/);
          return { preference: Number(pref), exchange: host.join(' ').replace(/\.$/, '') };
        })
        .filter((m) => m.exchange)
        .sort((a, b) => a.preference - b.preference);
    },

    async a(name) {
      const { status, answers } = await query(name, 'A');
      if (status === RCODE.NXDOMAIN) return [];
      return answers.filter((x) => x.type === TYPE.A).map((x) => x.data);
    },

    async ns(name) {
      const { status, answers } = await query(name, 'NS');
      if (status === RCODE.NXDOMAIN) return [];
      return answers.filter((x) => x.type === TYPE.NS).map((x) => String(x.data).replace(/\.$/, ''));
    },

    /** Raw access, for callers that need the RCODE itself (blocklists do). */
    query,
  };
}

export class ResolverError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ResolverError';
  }
}

/** A hostname we are willing to look up. Keeps junk out of the DoH endpoint. */
export function normaliseDomain(input) {
  if (typeof input !== 'string') return null;
  let d = input.trim().toLowerCase();
  if (!d) return null;
  // Accept a pasted URL or an email address and take the domain out of it.
  if (d.includes('@')) d = d.slice(d.lastIndexOf('@') + 1);
  d = d.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split('/')[0].split('?')[0];
  d = d.replace(/\.$/, '');
  if (d.length > 253) return null;
  if (!/^(?=.{1,253}$)([a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z]{2,63}$/.test(d)) return null;
  return d;
}
