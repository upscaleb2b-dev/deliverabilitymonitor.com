# Deliverability Monitor for Claude

Ask Claude about your cold email fleet and get told what to fix. This plugin
connects Claude to your Deliverability Monitor workspace, so it can answer from
live data: every mailbox's grade, its human reply rate against its own normal,
bounces, Burn risk, domain health (SPF, DKIM, DMARC, blacklists, expiry) and the
alerts behind each one, cleaned up from Instantly, Smartlead, PlusVibe and
EmailBison.

## What it contains

One file that matters: `.mcp.json`, which points Claude at the remote MCP server
`https://app.deliverabilitymonitor.com/mcp`. There is no local code, no scripts
and nothing to install. The plugin runs nothing on your machine.

## Setting it up

1. Create a free account at https://app.deliverabilitymonitor.com and connect
   your sequencer with its API key.
2. Install this plugin. The first time Claude uses it, a browser window opens:
   sign in to Deliverability Monitor and click Allow (OAuth). Claude never sees
   your password or your sequencer keys.

## Tools

All 14 tools are read-only. None of them sends email, pauses a mailbox or
changes anything in your sequencer.

| Tool | What it answers |
|---|---|
| `get_fleet_health` | The whole fleet in one read: counts by grade, reply rate trend, open alerts |
| `list_mailboxes` | Mailboxes with grade, score, reply rates, bounces and failing signals |
| `list_domains` | Domains with SPF / DKIM / DMARC, blacklist listings and expiry |
| `diagnose` | Everything known about one mailbox or domain |
| `diagnose_campaign` | Whether a campaign's problem is the mailboxes, the list or the copy |
| `get_analytics` | Sends, replies, bounces by reason and positives per domain and campaign |
| `get_recent_activity` | Alerts raised and resolved, actions taken |
| `get_burn_risk` | Each mailbox's chance of burning in 14 days and its safe daily volume |
| `safe_to_send` | Whether one mailbox should send cold email right now |
| `prelaunch_check` | Burn risk for a campaign before it starts |
| `get_cold_email_pulse` | Whether a reply drop is yours or happening to everyone |
| `get_routing` | Measured inbox placement by sender and recipient provider |
| `get_experiments` | Which fix recovered mailboxes, by random assignment |
| `get_deliverability_playbook` | The rules for reading these numbers |

## Example prompts

- Which of my domains are losing replies this week, and why?
- Is it safe to keep sending from jane@example.com today?
- My reply rate dropped. Is it my mailboxes, my list, or everyone?
- Which mailboxes should I pause before they burn?

## Data and privacy

The plugin sends Claude's tool calls to `app.deliverabilitymonitor.com` and
nothing else. Each call reads only your own workspace, scoped by the OAuth grant
you approved, and you can disconnect it at any time under Settings → MCP / API.
Deliverability Monitor does not receive your Claude conversations. Privacy
policy: https://www.deliverabilitymonitor.com/privacy. Terms:
https://www.deliverabilitymonitor.com/terms.

## Support

hello@deliverabilitymonitor.com
