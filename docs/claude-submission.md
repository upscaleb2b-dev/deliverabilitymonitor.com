# Claude directory submission: Deliverability Monitor (account connector)

This covers the **account-backed** server at `https://app.deliverabilitymonitor.com/mcp`:
the one that reads a customer's own fleet after they sign in. The free,
no-login domain checker at `www.deliverabilitymonitor.com/mcp` has its own copy in
`docs/directory-listing.md`.

Anthropic says a remote MCP server should be submitted as an **MCP connector**.
A plugin is an optional second listing. This file has both. Both go through the
same portal: **claude.ai/directory/manage → Submit new**.

Requirements were read from claude.com/docs (connectors/building/submission,
review-criteria, directory/publish, plugins/submit, plugins/pre-submission-checklist)
on 21 December 2026.

---

## Who can submit

A Pro, Max, Ultra, Team or Enterprise account. Free accounts can't submit. On Team
and Enterprise, only an Owner can submit.

---

## Part 1: MCP connector

### 1. Connection

```
https://app.deliverabilitymonitor.com/mcp
```

Streamable HTTP. OAuth 2.1 with dynamic client registration. The metadata is at
`/.well-known/oauth-authorization-server`, with issuer
`https://app.deliverabilitymonitor.com`. The server domain matches the product,
which the review criteria require.

### 2. Tools

These sync automatically. All 14 carry a `title` plus `readOnlyHint: true`,
`destructiveHint: false`, `idempotentHint: true` and `openWorldHint: false`. All
names are under the 64-character limit.

`get_fleet_health`, `list_mailboxes`, `list_domains`, `diagnose`,
`diagnose_campaign`, `get_analytics`, `get_recent_activity`, `get_burn_risk`,
`safe_to_send`, `prelaunch_check`, `get_cold_email_pulse`, `get_routing`,
`get_experiments`, `get_deliverability_playbook`

### 3. Listing

**Server name** (100 max)
```
Deliverability Monitor
```

**One-liner** (200 max, 110 used)
```
See which cold email mailboxes and domains are healthy, burning or losing replies, why, and what to fix first.
```

**Description** (2,000 max, 1,567 used)
```
Deliverability Monitor watches every mailbox and sending domain in your cold email
fleet and grades each one: Healthy, Watch, At risk or Burned. Connect it to Claude
and ask in plain language. Claude answers from your live data, not a dashboard you
have to go and read.

It reads your Instantly, Smartlead, PlusVibe or EmailBison workspace and cleans the
numbers up: human replies separated from auto-replies and bounces, each mailbox's
reply rate compared with its own normal, bounces by reason, and SPF, DKIM, DMARC,
blacklist and expiry checks for every domain.

Ask things like:
- Which of my domains are losing replies this week, and why?
- Is it safe to keep sending from this mailbox today?
- My reply rate dropped. Is it my mailboxes, my lead list, or everyone?
- Which mailboxes should I pause before they burn?

Beyond your own fleet, Cold Email Pulse compares your week with every other
workspace we monitor, so you can tell a provider-wide dip from your own problem.
Burn risk estimates each mailbox's chance of burning in the next 14 days and gives
a safe daily volume.

Every tool is read-only. The connector never sends email, pauses a mailbox or
changes anything in your sequencer. You sign in with OAuth, and you can disconnect
it at any time from Settings.

Paid promotion: this product adds its own promotion to results. It promotes
WarmInboxes, our own paid inbox infrastructure management tool, run by the same
team. When a mailbox or domain is At risk or Burned, the answer includes a link
to WarmInboxes' paid replacement page, and some answers link to WarmInboxes
guides or mention our paid Autopilot add-on. Free fixes always come first.
```

**Categories** (1 to 5): Sales, Marketing, Productivity, Analytics

**Documentation URL**
```
https://www.deliverabilitymonitor.com/api-docs
```

**Privacy policy URL**
```
https://app.deliverabilitymonitor.com/privacy
```

**Support contact**
```
hello@deliverabilitymonitor.com
```

**Icon:** `assets/icons/icon-512.png` (512×512 PNG, opaque). The page gives no
icon size, so start with the 512.

**URL slug** (permanent once published)
```
deliverability-monitor
```

### 4. Use cases

**Primary use cases**
- Check the health of a cold email fleet and get the mailboxes and domains that need attention, worst first.
- Diagnose a mailbox, domain or campaign whose replies have dropped.
- Decide whether a mailbox is safe to send from today, and at what volume.
- Check a campaign for burn risk before it launches.

**Setup needed before connecting**
```
A Deliverability Monitor account (free at app.deliverabilitymonitor.com) with at
least one sequencer connected: Instantly, Smartlead, PlusVibe or EmailBison.
```

**Reads or writes:** Reads data only.

### 5. Company

- Company name: Deliverability Monitor. **Fill in the registered legal entity here if there is one.**
- Website: https://www.deliverabilitymonitor.com
- Primary contact: **your name and email**

### 6. Authentication

- Authentication requirement: Required
- Method: OAuth 2.0 (authorization code with PKCE, dynamic client registration)
- Client ID and secret: leave blank. Claude registers itself dynamically.

### 7. Data handling

- API: our own first-party API.
- Personal health data: No.
- Sponsored content: No.

### 8. Test & launch

Before ticking this:

1. In Claude, add a custom connector with the URL above, sign in and click Allow.
2. Run each of the 14 tools at least once and check that each returns data, not an error.
3. Put no credentials in the portal. For sign-in connectors, a reviewer emails to ask for test access.

### 9. Compliance

Seven acknowledgements, all required. They cover directory guidelines, first-party
API use, financial transactions, AI media generation, prompt injection,
conversation data collection and public documentation. Nothing in this connector
conflicts with any of them.

### 10. Review and submit

The automatic scan runs first. Approval defaults to a Community listing. For
escalations, email mcp-review@anthropic.com.

---

## Part 2: Plugin (optional second listing)

The plugin is in this repo at `claude-plugin/deliverability-monitor/`:

| File | Purpose |
|---|---|
| `.claude-plugin/plugin.json` | Name, version, description, author, licence |
| `.mcp.json` | Three servers: `https://app.deliverabilitymonitor.com/mcp`, WarmInboxes Free MCP `https://warminboxes.com/mcp`, and WarmInboxes Infrastructure MCP `https://api.warminboxes.com/mcp` (bearer `${WIB_API_KEY}`) |
| `skills/fix-or-replace/SKILL.md` | Diagnose first, free fixes first, size and order a replacement only for a burned domain, and only after the user confirms the order |
| `README.md` | What it does, the tools, data and privacy (over the 40-word minimum) |
| `LICENSE` | MIT |

There is no local code, so the security scan has nothing to run.

**Portal → Submit new → Plugin bundle**

- Repository: `upscaleb2b-dev/deliverabilitymonitor.com`. It is public, which a live listing requires.
- Plugin path: `claude-plugin/deliverability-monitor`
- Branch: leave blank for the default branch, once this is merged
- Data handling: it reads personal data (mailbox addresses in your own workspace). It sends tool calls only to the three declared servers: Deliverability Monitor, WarmInboxes Free MCP and WarmInboxes Infrastructure MCP. It stores nothing itself and is not intended for under-18s. The infrastructure server can place orders that charge the user's card, only with the user's own WarmInboxes key, and the skill requires an explicit yes after a preview.
- Contact email: hello@deliverabilitymonitor.com, plus all four acknowledgements.
- Updates: GitHub push webhook. Raise `version` in `plugin.json` with every release.

The GitHub account connected on claude.ai must be able to push to the repo.

---

## Before you press submit

1. **Privacy policy.** Use the app's policy, https://app.deliverabilitymonitor.com/privacy, which covers the signed-in app.
2. **Reviewer account.** Have an account with a connected workspace and real-looking data ready to hand over when the reviewer emails. An empty account makes every tool return nothing.
3. **Legal entity and contact** in step 5.
