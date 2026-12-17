# MCP server

A read-only MCP server exposing email-deliverability checks against public DNS.
It ships in this repo as a Vercel function, so it deploys with the site and
needs no extra infrastructure.

| | |
|---|---|
| Endpoint | `https://www.deliverabilitymonitor.com/mcp` (also `/api/mcp`) |
| Transport | Streamable HTTP, stateless |
| SDK | `@modelcontextprotocol/sdk` 1.32.3 |
| Protocol | `2025-11-25` (the SDK's `LATEST_PROTOCOL_VERSION`), negotiating down to `2025-06-18`, `2025-03-26`, `2024-11-05`, `2024-10-07` |
| Auth | none — every tool reads public DNS only |
| Code | `api/mcp.js`, `api/_lib/` |

## Tools

All six are annotated `readOnlyHint: true`, `destructiveHint: false`,
`idempotentHint: true`, `openWorldHint: true`.

| Tool | What it does |
|---|---|
| `check_domain_auth` | SPF + DKIM + DMARC + MX in one call, with an A–F grade. The entry point for "is this domain set up right / why is my mail going to spam". |
| `check_spf` | SPF record plus the **recursive** DNS lookup count once includes and redirects expand. |
| `check_dmarc` | Policy, `pct`, alignment modes, whether aggregate reporting is configured. |
| `check_dkim` | Probes selectors for keys; distinguishes revoked, weak and test-mode keys. |
| `check_mx` | MX records in preference order, with mailbox-provider detection. |
| `check_blocklists` | Domain blocklists, and optionally the IPs behind the MX hosts. |

## Design decisions worth knowing

**Stateless.** A serverless function gets no guarantee that two requests hit
the same instance, so a session in instance memory would vanish exactly when it
mattered. `sessionIdGenerator` is omitted (the SDK's stateless mode) and
`enableJsonResponse` is on, so each POST is answered with a JSON body rather
than an SSE stream — nothing here streams, and a stream would just hold the
function open and bill for the wait. A fresh server and transport are built per
request and closed on response end.

**DNS over HTTPS, not `node:dns`.** A serverless runtime cannot be relied on to
have raw UDP 53 open, and the platform resolver differs between runtimes. DoH
is plain HTTPS, behaves identically on Vercel, Workers or a laptop, and is
trivially stubbable — which is what makes the test suite possible at all.

**Plain Node response APIs.** `res.status().json()` is Vercel/Express sugar that
does not exist on a bare `http.ServerResponse`. The handler uses `writeHead`/
`end`, so it runs on any Node server and can be tested against a real socket.

**TXT chunk joining.** A TXT record over 255 bytes arrives as several quoted
strings that must be concatenated with no separator. DKIM keys and long SPF
records hit this constantly, and a parser that loses the join reports a valid
key as malformed.

## The blocklist caveat — read this before trusting a clean result

The major DNSBL zones refuse queries that arrive via a public resolver, and
they signal that refusal with an ordinary A record in `127.255.255.0/24`
(`.254` unauthorised resolver, `.255` rate limited, `.252` malformed) rather
than a DNS error.

A checker that reads "got an A record" as "listed" produces false positives. One
that reads "no usable answer" as "clean" produces false negatives. Both are
worse than silence, so this server reports a refused zone as **`unavailable`**
and never folds it into the verdict. If every zone refuses, the verdict is
`unknown`, not `pass`.

Because the default DoH endpoint is Cloudflare — a public resolver — expect
Spamhaus ZEN, Spamhaus DBL and Barracuda to come back unavailable in
production. **To get authoritative blocklist answers, query from an unblocked
resolver: a Spamhaus DQS key (which gives you a private query domain) or a
self-hosted recursive resolver.** Until then the blocklist tool is honest but
partial, and the tool description says so to the model.

## What it deliberately does not do

Nothing account-backed. No inbox placement, no connected mailboxes, no bounce or
spam-complaint rates, no reply-rate drops, no ESP segmentation. Those need the
product's backend, which does not exist yet. Shipping them as stubs that return
"not implemented" would fail directory review and waste a reviewer's time.

## Verification status

Run `npm test` — 51 tests, all passing:

| Suite | Covers |
|---|---|
| `test/analyze.test.js` (26) | SPF lookup-budget maths, circular includes, DMARC grading, revoked DKIM, MX provider detection, blocklist refusal classification, DKIM key sizing against real RSA keys, A–F grading |
| `test/mcp.test.js` (12) | A real MCP `Client` against the real server over an in-memory transport: initialize, instructions, `tools/list`, annotations, every tool call, error paths |
| `test/http.test.js` (7) | The exported Vercel handler over a real socket: initialize, `tools/list`, GET refusal, CORS preflight, malformed body, and the real DoH request/response path with only the DoH host intercepted |
| `test/waitlist.test.js` (6) | Unchanged |

**Verified live** against production on 17 December 2026: `initialize`
negotiates correctly, and `check_domain_auth` on `github.com` returned a real
report — SPF parsed to exactly 10 of 10 lookups, seven DKIM selectors found,
`p=quarantine; sp=reject`, MX on Microsoft 365. Cloudflare DoH is reachable
from the Vercel runtime.

That first live call also found a bug worth recording: DKIM key size had been
estimated from the base64 length, which undershoots by a non-constant amount
(-48 bits at 1024, -16 at 2048). Real 1024-bit keys were reported as 976 and
flagged weak. The SPKI DER is now walked to the modulus for an exact size, and
an unparseable key returns `null` — unknown, never "weak".

To re-check after a deploy:

```bash
curl -sS https://www.deliverabilitymonitor.com/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{
        "protocolVersion":"2025-06-18","capabilities":{},
        "clientInfo":{"name":"curl","version":"1.0"}}}'
```

Then a real lookup against a domain with known-good records:

```bash
curl -sS https://www.deliverabilitymonitor.com/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{
        "name":"check_domain_auth","arguments":{"domain":"github.com"}}}'
```

## Before submitting to the directories

1. Deploy and run both curl checks above.
2. Decide the blocklist resolver question (DQS key, or accept partial answers).
3. Update the site ticker — it still says `mcp server · shipping soon`.
4. Note that the reviewer test account requirement largely falls away for this
   server: there is no auth and no account, so a reviewer can exercise every
   tool against any domain. That removes one of the four blockers in
   `docs/directory-listing.md`.
