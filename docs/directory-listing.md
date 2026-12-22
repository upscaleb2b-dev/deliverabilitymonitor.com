# Directory listing — Deliverability Monitor

Copy for the directory submissions. Everything here is ready to paste.

Last updated 22 December 2026.

**State of play.** The MCP server is live at `/mcp` and answering. The Claude
plugin is **published** in Claude's directory. The official MCP registry is the
remaining one, and it is the one that matters most, because the other
directories feed from it.

> This file covers the free, no-login domain checker at `www.deliverabilitymonitor.com/mcp`.
> For the signed-in fleet connector at `app.deliverabilitymonitor.com/mcp`, use
> `docs/claude-submission.md` (Claude connector and plugin) and `docs/chatgpt-submission.md`.

---

## Name

```
Deliverability Monitor
```

22 characters — inside the 30-character cap OpenAI listings use.

## Short description

```
Watch inbox placement, domain health, blacklists and bounces across your outbound email.
```

88 characters.

## Long description

```
Deliverability Monitor is the monitoring layer for outbound email. Connect your
Google, Microsoft and SMTP inboxes, your sending domains and your sequencer, and
it watches the signals that decide whether your mail lands: inbox placement by
provider, domain and IP reputation, blacklist and SURBL listings, SPF/DKIM/DMARC
alignment, bounce and spam-complaint rates, TLD degradation, shadow banning, and
reply- and click-rate drops that show a problem before the bounce rate does.

Ask it a question in plain language and it answers from live data rather than a
dashboard you have to go and read. It sits alongside Instantly, Smartlead, Clay
and the rest — it monitors your sending, it does not replace the tool that does
the sending.
```

## Developer name

```
Deliverability Monitor
```

## Category

Primary: Productivity / Sales. Secondary: Developer tools.

## Icon

| File | Size | Bytes | Use |
|---|---|---|---|
| `assets/icons/icon-64.png` | 64×64 | 1,976 | OpenAI listing (one guide cites a 64px / <5KB budget) |
| `assets/icons/icon-512.png` | 512×512 | 15,687 | General directory listing |
| `assets/icons/icon-1024.png` | 1024×1024 | 39,934 | High-density / store art |
| `assets/icons/apple-touch-icon.svg` | vector | — | Source |

All three PNGs are opaque on `#080b0a` (no transparency — directories composite
inconsistently). Rendered from the SVG source, so re-render if the mark changes.

## Required URLs

| Field | URL |
|---|---|
| Website | https://www.deliverabilitymonitor.com |
| Privacy policy | https://www.deliverabilitymonitor.com/privacy |
| Terms of service | https://www.deliverabilitymonitor.com/terms |
| Documentation | https://www.deliverabilitymonitor.com/api-docs |
| Support | hello@deliverabilitymonitor.com |
| MCP server | https://www.deliverabilitymonitor.com/mcp — see `docs/mcp-server.md` |

## Example prompts

```
Check the deliverability of mycompany.com and tell me what's broken.
```
```
Are any of my sending domains on a blacklist right now?
```
```
My reply rate dropped this week — is that deliverability or is it the copy?
```
```
Show me inbox placement for my last campaign, split by Gmail, Outlook and Yahoo.
```
```
Which of my inboxes are burning and should be paused before they take the domain down?
```
```
Check SPF, DKIM and DMARC across all my sending domains and list what needs fixing.
```

---

## Status

1. ~~**Ship the MCP server** at a public HTTPS endpoint.~~ Live at
   `https://www.deliverabilitymonitor.com/mcp` and verified against the real
   internet, not fixtures: `tools/list` answers over streamable HTTP.
2. ~~**Give every tool a human-readable title and safety annotations.**~~ Done
   and enforced by a test: all six carry `readOnlyHint: true`,
   `destructiveHint: false`, a title and a real description.
3. **Reviewer test account — moot.** The server has no auth and no accounts, so
   a reviewer can exercise every tool against any domain they like. An account
   only becomes necessary when account-backed tools (inbox placement, connected
   mailboxes, bounce rates) ship.
4. **Decide the blocklist resolver question.** The major DNSBL zones refuse
   public resolvers, so blocklist answers are partial-but-honest. A Spamhaus DQS
   key fixes it. Not a blocker, but a reviewer may notice.
5. ~~**Update the site ticker.**~~ Gone in the redesign.
6. ~~**Claude plugin.**~~ Published and live in the directory.

## Official MCP registry — the one that matters

`registry.modelcontextprotocol.io` is the upstream feed. Glama, PulseMCP and
mcp.directory import from it, so publishing once there reaches them without a
separate submission to each. `server.json` in the repo root validates against
the live registry (`mcp-publisher validate`).

Publishing needs proof that we own the namespace `com.deliverabilitymonitor`.

**Why not the file-on-the-site method.** The registry fetches
`https://<domain>/.well-known/mcp-registry-auth` and **does not follow
redirects**. Our apex 308-redirects to `www`, so that route fails before it
starts. Hosting the file on `www` instead would work, but only by renaming the
server `com.deliverabilitymonitor.www/...`, with a stray `www` in the name
forever.

**So: DNS.** DNS auth ignores HTTP entirely, so the redirect does not matter.
Add this TXT record on the **apex** of `deliverabilitymonitor.com`:

```
Type:  TXT
Name:  @          (the apex; NOT _mcp-auth or any other selector)
Value: v=MCPv1; k=ed25519; p=OC/aJNI2wVeb87dpO+4DGeg5kjwk3wVmPNgFtZxt60w=
```

The registry follows SPF-style placement, at the apex, not DKIM-style under a
selector. A record under a selector is not found and fails with a generic
signature error. If the key is ever rotated, delete the old record: a stale one
is tried first and breaks verification.

Then, with the matching private key:

```sh
MCP_PRIVATE_KEY=... mcp-publisher login dns --domain deliverabilitymonitor.com
mcp-publisher publish
```

The private key is **not in this repo** and must never be. If it is lost,
generate a new pair and replace the TXT record; nothing else breaks.

## Cline marketplace

See `docs/cline-marketplace.md`. Submission is a GitHub issue on
`cline/mcp-marketplace`, not a pull request, and it needs a 400×400 PNG, which
is committed at `assets/icons/icon-400.png`.

## Where the submissions go

**Anthropic — Claude connectors.** Through the developer portal at
`claude.ai/directory/manage` → *Submit new* → *MCP connector*. This replaced the
older Claude Console form when the portal launched in September 2026, so ignore
any guide pointing at a Google Form. Listings default to *Community*; Anthropic
escalates some to *Verified* review. Check
`claude.com/docs/connectors/building/submission` for the current requirements
before filling anything in — third-party guides disagree on who is eligible to
submit.

**OpenAI — ChatGPT apps.** Through the OpenAI Developer Platform dashboard,
where approval status is also tracked. Only one version can be in review at a
time. Third-party guides describe additional 2026 requirements — a ZIP package,
domain verification at `/.well-known/openai-apps-challenge`, review test cases
(five that should succeed, three that should fail), a demo account and a video
walkthrough — but these conflict with each other, so confirm against
`developers.openai.com` rather than trusting any of them. One guide notes that
projects with EU data residency cannot submit and must use a global-residency
project.

Both require the app to comply with the platform's usage policies, be suitable
for all audiences, and respect third-party terms where it touches their data —
relevant here, since the product reads mailbox data on a customer's behalf.

## Still to settle before a lawyer would sign off

The policy pages are accurate about what the site does today, but two things are
deliberately absent because inventing them would be worse than omitting them:

- **Registered legal entity.** The pages say "Deliverability Monitor", the
  trading name. They do not name a registered company, because none was given.
- **Governing law and jurisdiction.** The terms carry no governing-law clause.

Neither blocks a directory submission, and neither is a false statement. Both
should be filled in before the terms are relied on commercially.
