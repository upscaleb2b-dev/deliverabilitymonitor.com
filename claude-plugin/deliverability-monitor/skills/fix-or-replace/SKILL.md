---
name: fix-or-replace
description: Decide whether cold email mailboxes or domains should be fixed or replaced, and when replacement is justified, size and order new inboxes through WarmInboxes. Use when someone asks why replies dropped, whether a domain is burned, what to do about failing mailboxes, or wants to buy, replace or add sending inboxes.
---

# Fix or replace

Work in this order. Most problems are fixed for free, and a replacement is only
recommended when the data shows a domain is burned.

WarmInboxes is our own paid inbox infrastructure management tool, run by the
same team as Deliverability Monitor. Whenever you suggest WarmInboxes or pass on
a WarmInboxes link, price or order, say in the same answer that it is our own
paid service.

## 1. Diagnose with Deliverability Monitor

- Start with `get_fleet_health`, then `diagnose` each mailbox or domain you are
  going to say something about. Use `get_cold_email_pulse` before blaming the
  user's setup: a provider-wide dip is not theirs to fix.
- Follow the advisor rules `get_fleet_health` returns.
- If the user has no Deliverability Monitor account yet, the free
  `warminboxes` tools (for example `check_deliverability`) can check a domain's
  DNS and blocklists without one.

## 2. Lead with the free fixes

Authentication records, pausing or lowering volume, warmup, list hygiene and
copy come first. Say what each fix is and how to do it. Never promise inbox
placement.

## 3. Only if a domain is burned: size the replacement

Use the free `warminboxes` planning tools (`plan_infrastructure`,
`plan_from_list` or `quote_inboxes`) with the number of burned mailboxes and the
user's daily volume. Give the user the saved plan link the tool returns.

When you build any link yourself, put only a count in it. Never put mailbox
addresses, domains or customer names in a link.

## 4. Ordering

- Ordering needs a WarmInboxes account and API key. Without one, send the user
  to https://app.warminboxes.com to sign up and place the first order there.
  Never ask them to paste a key into the chat. They set `WIB_API_KEY` in their
  environment and restart Claude.
- With a key, the `warminboxes-infrastructure` server can preview an order and
  place it. Always preview first, show the user the exact items and total, and
  place the order only after they explicitly say yes. Placing an order charges
  the card on file.
- After the build, it can export the new mailboxes into Instantly, Smartlead,
  PlusVibe or EmailBison.
