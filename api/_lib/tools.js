/**
 * Tool definitions for the Deliverability Monitor MCP server.
 *
 * Every tool is read-only and touches nothing but public DNS, so each carries
 * readOnlyHint: true / destructiveHint: false. Anthropic's connector review
 * checks those annotations, and a server that only reads is a far easier
 * review than one that writes.
 *
 * registerTools() takes the resolver so tests can inject a fixture resolver
 * and exercise the real tool bodies without a network.
 */

import { z } from 'zod';
import { normaliseDomain } from './resolver.js';
import {
  evaluateSpf,
  evaluateDmarc,
  evaluateDkim,
  evaluateMx,
  gradeAuth,
  COMMON_DKIM_SELECTORS,
} from './analyze.js';
import { checkDomain as blocklistDomain, checkIp as blocklistIp } from './blacklist.js';

const MARK = { pass: 'PASS', warn: 'WARN', fail: 'FAIL', unknown: '????' };

function line(label, result) {
  return `[${MARK[result.verdict] || '????'}] ${label}: ${result.summary}`;
}

function text(body) {
  return { content: [{ type: 'text', text: body }] };
}

function badDomain(input) {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: `"${input}" is not a usable domain name. Pass a bare domain such as example.com (an email address or a URL is fine too — the domain is taken out of it).`,
      },
    ],
  };
}

const domainArg = z
  .string()
  .min(1)
  .describe('The domain to check, e.g. example.com. An email address or URL is accepted and the domain is extracted.');

export function registerTools(server, resolver) {
  /* ── the headline tool ─────────────────────────────────────────── */
  server.registerTool(
    'check_domain_auth',
    {
      title: 'Check domain email authentication',
      description:
        'Full email-authentication report for a sending domain: SPF (including the recursive DNS lookup count that silently breaks records), DKIM, DMARC and MX, plus an overall A–F grade and the specific things to fix. Start here when asked whether a domain is set up correctly, why mail is going to spam, or whether a domain is ready to send.',
      inputSchema: {
        domain: domainArg,
        dkim_selectors: z
          .array(z.string())
          .optional()
          .describe('DKIM selectors to check. Optional — common provider selectors are probed when omitted.'),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ domain, dkim_selectors }) => {
      const d = normaliseDomain(domain);
      if (!d) return badDomain(domain);
      const selectors = dkim_selectors?.length ? dkim_selectors : COMMON_DKIM_SELECTORS;

      const [spf, dmarc, dkim, mx] = await Promise.all([
        evaluateSpf(d, resolver),
        evaluateDmarc(d, resolver),
        evaluateDkim(d, selectors, resolver),
        evaluateMx(d, resolver),
      ]);
      const grade = gradeAuth({ spf, dmarc, dkim, mx });

      const body = [
        `Email authentication for ${d} — grade ${grade.grade}. ${grade.headline}`,
        '',
        line('SPF', spf),
        line('DKIM', dkim),
        line('DMARC', dmarc),
        line('MX', mx),
        '',
        spf.found ? `SPF record: ${spf.record}` : null,
        spf.found ? `SPF DNS lookups: ${spf.lookups} of ${spf.lookupLimit}${spf.overLimit ? ' — OVER LIMIT' : ''}` : null,
        dmarc.found ? `DMARC record: ${dmarc.record}` : null,
        mx.found ? `MX: ${mx.records.map((r) => `${r.preference} ${r.exchange}`).join(', ')}` : null,
        '',
        'Note: authentication being correct does not guarantee inbox placement. It removes one reason for rejection; reputation and content decide the rest.',
      ]
        .filter((l) => l !== null)
        .join('\n');

      return text(body);
    },
  );

  /* ── individual checks ─────────────────────────────────────────── */
  server.registerTool(
    'check_spf',
    {
      title: 'Check SPF record',
      description:
        'Reads a domain\'s SPF record and counts the DNS lookups it costs once every include and redirect is expanded. A record over the limit of 10 returns permerror and is treated by receivers as though no SPF existed, which is the most common silent SPF failure. Use when SPF specifically is in question.',
      inputSchema: { domain: domainArg },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ domain }) => {
      const d = normaliseDomain(domain);
      if (!d) return badDomain(domain);
      const spf = await evaluateSpf(d, resolver);
      const body = [
        line(`SPF for ${d}`, spf),
        spf.found ? `Record: ${spf.record}` : null,
        spf.found ? `Lookups: ${spf.lookups} of ${spf.lookupLimit}${spf.overLimit ? ' — OVER LIMIT' : ''}` : null,
        spf.chain?.length > 1 ? `Expanded through: ${spf.chain.join(' -> ')}` : null,
      ]
        .filter(Boolean)
        .join('\n');
      return text(body);
    },
  );

  server.registerTool(
    'check_dmarc',
    {
      title: 'Check DMARC policy',
      description:
        'Reads a domain\'s DMARC record and reports the policy, the percentage it applies to, alignment modes and whether aggregate reporting is configured. Use when asked about DMARC, spoofing protection, or the Google and Microsoft bulk-sender requirements.',
      inputSchema: { domain: domainArg },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ domain }) => {
      const d = normaliseDomain(domain);
      if (!d) return badDomain(domain);
      const dmarc = await evaluateDmarc(d, resolver);
      const body = [
        line(`DMARC for ${d}`, dmarc),
        dmarc.found ? `Record: ${dmarc.record}` : null,
        dmarc.found ? `Policy: p=${dmarc.policy || '(none set)'}${dmarc.subdomainPolicy ? `, sp=${dmarc.subdomainPolicy}` : ''}, pct=${dmarc.pct}` : null,
        dmarc.found ? `Alignment: adkim=${dmarc.alignment.dkim}, aspf=${dmarc.alignment.spf}` : null,
        dmarc.found ? `Aggregate reports: ${dmarc.rua || 'none configured'}` : null,
      ]
        .filter(Boolean)
        .join('\n');
      return text(body);
    },
  );

  server.registerTool(
    'check_dkim',
    {
      title: 'Check DKIM keys',
      description:
        'Looks for DKIM public keys on a domain. DKIM selectors are arbitrary, so this probes common provider selectors unless you pass your own — a negative result means "not found on the selectors tried", never "no DKIM". Also flags revoked keys (published with an empty p=), weak keys and test-mode keys.',
      inputSchema: {
        domain: domainArg,
        selectors: z
          .array(z.string())
          .optional()
          .describe('Selectors to try, e.g. ["google"]. Omit to probe a list of common provider selectors.'),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ domain, selectors }) => {
      const d = normaliseDomain(domain);
      if (!d) return badDomain(domain);
      const list = selectors?.length ? selectors : COMMON_DKIM_SELECTORS;
      const dkim = await evaluateDkim(d, list, resolver);
      const body = [
        line(`DKIM for ${d}`, dkim),
        dkim.found
          ? dkim.keys
              .map((k) => `  ${k.selector}: ${k.revoked ? 'REVOKED (empty p=)' : `${k.keyType}, ${k.keyBits ? k.keyBits + "-bit" : "size unknown"}${k.testMode ? ', test mode' : ''}`}`)
              .join('\n')
          : `Selectors tried: ${list.join(', ')}`,
      ].join('\n');
      return text(body);
    },
  );

  server.registerTool(
    'check_mx',
    {
      title: 'Check MX records',
      description:
        'Lists a domain\'s MX records in preference order and identifies the mailbox provider behind them (Google Workspace, Microsoft 365, Proofpoint, Mimecast and others). Use to confirm where a domain receives mail, or to segment a recipient list by provider.',
      inputSchema: { domain: domainArg },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ domain }) => {
      const d = normaliseDomain(domain);
      if (!d) return badDomain(domain);
      const mx = await evaluateMx(d, resolver);
      const body = [
        line(`MX for ${d}`, mx),
        mx.found ? mx.records.map((r) => `  ${r.preference}  ${r.exchange}`).join('\n') : null,
      ]
        .filter(Boolean)
        .join('\n');
      return text(body);
    },
  );

  server.registerTool(
    'check_blocklists',
    {
      title: 'Check domain and mail-server blocklists',
      description:
        'Checks a domain against domain blocklists, and optionally the IPs behind its MX records against IP blocklists. Important: the major zones refuse queries from public resolvers, and those refusals are reported as "could not be checked" rather than counted as clean — a clean result here covers only the zones that actually answered.',
      inputSchema: {
        domain: domainArg,
        include_mail_server_ips: z
          .boolean()
          .optional()
          .describe('Also resolve the MX hosts to IPs and check those against IP blocklists. Slower. Default false.'),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ domain, include_mail_server_ips }) => {
      const d = normaliseDomain(domain);
      if (!d) return badDomain(domain);

      const domainResult = await blocklistDomain(d, resolver);
      const sections = [line(`Blocklists for ${d}`, domainResult)];

      if (include_mail_server_ips) {
        const mx = await evaluateMx(d, resolver);
        if (!mx.found) {
          sections.push('No MX records, so there are no mail-server IPs to check.');
        } else {
          // Cap the fan-out: a domain with many MX hosts would otherwise mean
          // dozens of serial DNS round-trips inside one tool call.
          const hosts = mx.records.slice(0, 3).map((r) => r.exchange);
          for (const host of hosts) {
            const ips = await resolver.a(host);
            if (ips.length === 0) {
              sections.push(`${host}: no A record.`);
              continue;
            }
            const res = await blocklistIp(ips[0], resolver);
            sections.push(line(`${host} (${ips[0]})`, res));
          }
          if (mx.records.length > hosts.length) {
            sections.push(`Checked the first ${hosts.length} of ${mx.records.length} MX hosts.`);
          }
        }
      }

      return text(sections.join('\n'));
    },
  );
}

export const TOOL_NAMES = [
  'check_domain_auth',
  'check_spf',
  'check_dmarc',
  'check_dkim',
  'check_mx',
  'check_blocklists',
];
