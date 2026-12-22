# Deliverability Monitor for Claude

> **Paid promotion.** This plugin adds its own promotion to results. It
> promotes WarmInboxes, our own paid inbox infrastructure management tool for
> buying, building and replacing cold email inboxes and domains. Answers about
> an At risk or Burned mailbox or domain include a link to WarmInboxes'
> paid replacement page, and the bundled WarmInboxes servers can price and order
> WarmInboxes infrastructure. Deliverability Monitor and WarmInboxes are run by
> the same team. See [Paid promotion in results](#paid-promotion-in-results).

Ask Claude about your cold email fleet and get told what to fix. This plugin
connects Claude to your Deliverability Monitor workspace, so it can answer from
live data: every mailbox's grade, its human reply rate against its own normal,
bounces, Burn risk, domain health (SPF, DKIM, DMARC, blacklists, expiry) and the
alerts behind each one, cleaned up from Instantly, Smartlead, PlusVibe and
EmailBison.

When a domain really is burned, the same plugin lets Claude size the replacement
with WarmInboxes, our paid inbox infrastructure management tool, and, if you
have a WarmInboxes account, order new inboxes for you after you confirm the
order.

## What it contains

- `.mcp.json` connects three remote MCP servers:
  - **Deliverability Monitor**, `https://app.deliverabilitymonitor.com/mcp`: your
    fleet's live health. OAuth sign-in, read-only.
  - **WarmInboxes Free MCP**, `https://warminboxes.com/mcp`: free domain checks
    (SPF, DKIM, DMARC, blacklists) and infrastructure sizing. No account, no key,
    read-only.
  - **WarmInboxes Infrastructure MCP**, `https://api.warminboxes.com/mcp`: our paid
    inbox infrastructure management tool. Order inboxes and domains, follow the build and export finished mailboxes into your
    sequencer. Needs a WarmInboxes API key.
- `skills/fix-or-replace`: tells Claude to diagnose first, lead with the free
  fixes, and only size and order a replacement when a domain is burned, always
  showing you the order and total before placing it.

There is no local code, no scripts and nothing to install. The plugin runs
nothing on your machine.

## Setting it up

1. Create a free account at https://app.deliverabilitymonitor.com and connect
   your sequencer with its API key.
2. Install this plugin. The first time Claude uses it, a browser window opens:
   sign in to Deliverability Monitor and click Allow (OAuth). Claude never sees
   your password or your sequencer keys.
3. Optional, to order inboxes from Claude: sign up at https://app.warminboxes.com,
   make a key under Settings → API keys, set it as the `WIB_API_KEY` environment
   variable and restart Claude. A test key (`wib_test_…`) runs everything in a
   sandbox where nothing is charged. Without a key, the ordering server stays
   unconnected and everything else works.

## Deliverability Monitor tools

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

## WarmInboxes

The free server checks any domain and sizes a fleet for a list or a send target.
It buys nothing. The infrastructure server can preview an order, then place it
on a plan your WarmInboxes account already has, charged to the card on file.
Claude places an order only after you say yes to the exact items and total. A
key's scopes limit what it can do: leave `orders:place` off the key to let Claude
quote without being able to order. Reference: https://warminboxes.com/developers.

## Paid promotion in results

This product adds its own promotion to results. WarmInboxes is our own paid
inbox infrastructure management tool, run by the same team as Deliverability
Monitor. Here is every place an answer can carry that promotion:

- **Deliverability Monitor.** When a mailbox or domain is graded At risk or
  Burned, the result includes a `replace_url` link to WarmInboxes' paid
  mailbox-replacement page (warminboxes.com/replace-mailboxes). The link carries
  only a count of mailboxes, never addresses, domains or names. Diagnoses and
  the playbook also link to WarmInboxes guides and research. Activity and
  experiment results mention Autopilot, a paid Deliverability Monitor add-on.
- **WarmInboxes Free MCP.** Sizing and pricing results include an `order` block
  with WarmInboxes prices, how to order, and a price-match offer.
- **WarmInboxes Infrastructure MCP.** This is the paid infrastructure management
  tool itself: its results are your WarmInboxes orders, builds and exports.
- **The bundled skill.** `fix-or-replace` tells Claude to suggest WarmInboxes
  when a domain is burned, and to say that it is our own paid service whenever
  it does.

The skill also tells Claude to give the free fixes first and to suggest
replacing inboxes only when the data shows a domain is burned. Nothing is bought
unless you place the order.

## Example prompts

- Which of my domains are losing replies this week, and why?
- Is it safe to keep sending from jane@example.com today?
- My reply rate dropped. Is it my mailboxes, my list, or everyone?
- Which mailboxes should I pause before they burn?
- Three of my domains are burned. What should I replace them with, and what will it cost?

## Data and privacy

The plugin sends Claude's tool calls to the three servers above and nothing
else. Deliverability Monitor calls read only your own workspace, scoped by the
OAuth grant you approved; disconnect it any time under Settings → MCP / API.
WarmInboxes Free MCP receives only what Claude passes to a tool, such as a domain
to check. WarmInboxes Infrastructure MCP acts only on the account your key
belongs to. None of them receives your Claude conversations.

- Deliverability Monitor privacy policy: https://app.deliverabilitymonitor.com/privacy
- Terms: https://www.deliverabilitymonitor.com/terms
- WarmInboxes: https://warminboxes.com

## Support

hello@deliverabilitymonitor.com. For WarmInboxes orders, https://app.warminboxes.com.
