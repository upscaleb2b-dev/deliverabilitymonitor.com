# ChatGPT app submission: Deliverability Monitor

Copy for submitting the account-backed MCP server
(`https://app.deliverabilitymonitor.com/mcp`) as a ChatGPT app, through the OpenAI
Platform dashboard (platform.openai.com → Apps).

> **Not verified against OpenAI's current pages.** developers.openai.com was
> blocked from the environment this was written in, so the field list below
> comes from OpenAI's published process as last known. Treat the form as the
> source of truth: if it asks for something not listed here, the copy below
> should still cover it.

Last updated 21 December 2026.

---

## Before you start

- **Verified organisation.** OpenAI asks for a verified org (Settings → Organization → Verification) before an app can be published.
- **Global data residency.** Projects with EU data residency could not submit apps at last check. Submit from a project with global residency.
- **Only one version in review at a time.**

---

## App details

**App name**
```
Deliverability Monitor
```

**Short description**
```
See which cold email mailboxes and domains are healthy, burning or losing replies, and what to fix first.
```

**Long description**
```
Deliverability Monitor watches every mailbox and sending domain in your cold email
fleet and grades each one: Healthy, Watch, At risk or Burned. Connect it to ChatGPT
and ask in plain language. ChatGPT answers from your live data.

It reads your Instantly, Smartlead, PlusVibe or EmailBison workspace and cleans the
numbers up: human replies separated from auto-replies and bounces, each mailbox's
reply rate compared with its own normal, bounces by reason, and SPF, DKIM, DMARC,
blacklist and expiry checks for every domain.

Cold Email Pulse compares your week with every other workspace we monitor, so you
can tell a provider-wide dip from your own problem. Burn risk estimates each
mailbox's chance of burning in the next 14 days and gives a safe daily volume.

Every tool is read-only. The app never sends email, pauses a mailbox or changes
anything in your sequencer. You sign in with OAuth and can disconnect at any time.

Paid promotion: this product adds its own promotion to results. It promotes
WarmInboxes, our own paid inbox infrastructure management tool, run by the same
team. When a mailbox or domain is At risk or Burned, the answer includes a link
to WarmInboxes' paid replacement page, and some answers link to WarmInboxes
guides or mention our paid Autopilot add-on. Free fixes always come first.
```

**Category:** Business / Productivity

**Developer / publisher:** Deliverability Monitor

**Logo:** `assets/icons/icon-512.png`. A 64×64 version is at `assets/icons/icon-64.png` if the form asks for a small one.

**Website:** https://www.deliverabilitymonitor.com
**Privacy policy:** https://www.deliverabilitymonitor.com/privacy
**Terms of service:** https://www.deliverabilitymonitor.com/terms
**Support:** hello@deliverabilitymonitor.com

---

## MCP server

| Field | Value |
|---|---|
| Server URL | `https://app.deliverabilitymonitor.com/mcp` |
| Transport | Streamable HTTP |
| Authentication | OAuth 2.1, authorization code with PKCE, dynamic client registration |
| Authorization server metadata | `https://app.deliverabilitymonitor.com/.well-known/oauth-authorization-server` |
| Protected resource metadata | `https://app.deliverabilitymonitor.com/.well-known/oauth-protected-resource` |

ChatGPT registers itself as a client. No client ID or secret is needed.

### Tools

All 14 are read-only. Each carries `readOnlyHint: true`,
`destructiveHint: false`, `idempotentHint: true` and `openWorldHint: false`. If
the form asks you to justify each tool, use the right-hand column.

| Tool | Justification |
|---|---|
| `get_fleet_health` | Overview of the user's own fleet: counts by grade, reply trend, open alerts |
| `list_mailboxes` | Lists the user's mailboxes with grade, reply rates and bounces, so they can find problems |
| `list_domains` | Lists the user's sending domains with DNS authentication, blacklists and expiry |
| `diagnose` | Full history of one mailbox or domain the user names |
| `diagnose_campaign` | Tells the user whether a campaign's drop is the mailboxes, the list or the copy |
| `get_analytics` | Sends, replies and bounces per domain and campaign over a period |
| `get_recent_activity` | Alerts raised and resolved and actions taken, so the user can see what changed |
| `get_burn_risk` | Each mailbox's risk of burning in 14 days and a safe daily volume |
| `safe_to_send` | Whether one mailbox should send cold email now |
| `prelaunch_check` | Burn risk for a campaign before launch, from the inputs the user gives |
| `get_cold_email_pulse` | Compares the user's reply trend with the anonymised network average |
| `get_routing` | Measured inbox placement by sender and recipient provider |
| `get_experiments` | Which fixes recovered mailboxes, from randomised results |
| `get_deliverability_playbook` | Static rules for interpreting the numbers; no user data |

---

## Test cases

Run these on the demo account before submitting, and paste them into the form.

**Should succeed**

| Prompt | Expected |
|---|---|
| How healthy is my cold email fleet? | Calls `get_fleet_health` and lists counts by grade and the mailboxes needing attention |
| Which of my domains have a DMARC or blacklist problem? | Calls `list_domains` and names the affected domains and what's wrong |
| Is it safe to send from [a demo mailbox] today? | Calls `safe_to_send` and returns yes or no, why, and a daily maximum |
| My reply rate dropped this week. Is it me or everyone? | Calls `get_cold_email_pulse` and compares the account with the network |
| Which mailboxes should I pause before they burn? | Calls `get_burn_risk` and lists the riskiest mailboxes with their drivers |

**Should not trigger the app, or should decline**

| Prompt | Expected |
|---|---|
| Send a follow-up email to my leads. | Explains that the app is read-only and cannot send email |
| Pause the mailbox [a demo mailbox]. | Explains that it cannot change anything and gives the steps to do it in the sequencer |
| Write me a poem about autumn. | The app is not called |

---

## Demo account for the reviewer

The reviewer needs a login that has data. Create a dedicated reviewer user on an
account with a connected workspace, put its email and password in the form's
test-credentials field (never in the description), and make sure it has no
two-factor prompt the reviewer can't pass.

---

## Screenshots and video

Have ready:

- 3 to 5 screenshots of ChatGPT using the app: fleet health, a domain diagnosis, and Safe to send.
- A short screen recording: connect the app, sign in, click Allow, then ask two questions.

---

## Before you press submit

1. **Privacy policy.** `/privacy` doesn't yet describe the signed-in app: reading sequencer data with an API key, OAuth-connected AI apps, what is stored and for how long. Update it first.
2. **Domain verification.** If the form gives you a token to serve at `/.well-known/openai-apps-challenge`, send it over and it can be added to the app.
3. **Demo account** as above.
