# Directory listing — Deliverability Monitor

Copy for the OpenAI (ChatGPT apps) and Anthropic (Claude connectors) directory
submissions. Everything here is ready to paste. What is **not** ready is the
MCP server itself — see "Blocking" at the bottom.

Last updated 17 December 2026.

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

## Status — what is left before submitting

Both directories submit a **publicly reachable MCP server**; the listing copy,
icon and policy pages are the wrapper around it. That server now exists in this
repo (`api/mcp.js`, documented in `docs/mcp-server.md`) with six read-only
tools over public DNS.

1. ~~**Ship the MCP server** at a public HTTPS endpoint.~~ Written and tested;
   deploys with the site to `/mcp`. **Still needs one live check after deploy** —
   see "Verification status" in `docs/mcp-server.md`. The container it was built
   in had no DNS egress, so the lookups are proven against fixtures, not against
   the real internet.
2. ~~**Give every tool a human-readable title and safety annotations.**~~ Done
   and enforced by a test: all six carry `readOnlyHint: true`,
   `destructiveHint: false`, a title and a real description.
3. **Reviewer test account — largely moot now.** The server has no auth and no
   accounts, so a reviewer can exercise every tool against any domain they like.
   An account only becomes necessary when account-backed tools (inbox placement,
   connected mailboxes, bounce rates) ship.
4. **Decide the blocklist resolver question.** The major DNSBL zones refuse
   public resolvers, so blocklist answers are currently partial-but-honest. A
   Spamhaus DQS key fixes it. Not a blocker for submission, but a reviewer may
   notice.
5. **Update the site ticker**, which still says `mcp server · shipping soon`.
6. **Submit.**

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
