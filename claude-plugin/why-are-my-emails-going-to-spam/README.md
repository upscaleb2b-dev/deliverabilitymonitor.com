# Why Are My Emails Going to Spam?

Ask Claude why your emails go to spam and get told what to fix first. Give it the
domain you send from. It looks up your public DNS records and blocklists, reads the
headers of an email that landed in spam if you have one, and asks about your list,
volume and copy when the set-up turns out to be fine.

No account, no key and no sign-in. Made by [Deliverability Monitor](https://www.deliverabilitymonitor.com).

## Try asking

- Why are my emails going to spam? I send from example.com.
- Is example.com blacklisted?
- Are my SPF, DKIM and DMARC records right?
- My cold emails stopped getting replies last week. What should I check?
- Here are the headers of an email that went to junk. What went wrong?

## What it checks

| Tool | What it answers |
|---|---|
| `check_domain` | SPF with its DNS lookup count, DKIM, DMARC, MX and blocklists for one domain, with what to fix first |
| `get_cold_email_pulse` | Whether cold email replies fell for everyone this week. It opens once enough workspaces are sending through us, and says so until then |
| `compare_mailbox_providers` | Reply rates by kind of mailbox, on the same condition |

All three only read. Nothing sends email or changes your DNS.

## What it can't tell you

- Whether your emails reach the inbox. Correct records remove one reason to be
  filtered. Your reputation, list and copy decide the rest.
- Your Spamhaus status. Look it up at <https://check.spamhaus.org>.
- Whether DKIM is on when your key has an uncommon name. An email's headers show it.

## What it runs, sends and stores

- The plugin runs nothing on your computer. It holds one skill (written instructions)
  and the address of one remote server.
- The only server is `https://app.deliverabilitymonitor.com/free/mcp`, run by
  Deliverability Monitor. It receives the domain Claude asks about, looks it up in
  public DNS and blocklists, and keeps the answer in memory for an hour. We count which tool was used,
  not which domain was asked about.
- Email headers you paste stay in your Claude chat. The skill never sends them to us.

## About us

Deliverability Monitor also has a free account that watches your own mailboxes. This
plugin works without it, and Claude brings it up only if you ask how to keep watching
them. The same team runs WarmInboxes, a paid inbox service. This plugin does not
promote or link to it.

[Privacy](https://app.deliverabilitymonitor.com/privacy) · [Terms](https://www.deliverabilitymonitor.com/terms) · hello@deliverabilitymonitor.com
