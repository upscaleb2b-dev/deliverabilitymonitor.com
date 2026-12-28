---
name: why-emails-go-to-spam
description: Work out why someone's emails go to spam, bounce or stopped getting replies, and what to fix first. Use when the user asks why their emails land in spam or junk, whether their domain is blacklisted or burned, whether SPF, DKIM or DMARC is right, why cold email replies dropped, or shares the headers of an email that went to spam.
---

# Why emails go to spam

Find the most likely cause, say how sure you are, and give the user the next thing
to do. Don't hand over a list of everything that could be wrong.

## 1. Check the domain first

Ask for the domain they send from (the part after the @) if they haven't given it.
Run `check_domain` before asking anything else: it takes seconds and rules a lot out.

- Give the items in `to_fix` in the order they come, with the exact change to make.
- `not checked` means nobody knows. Never report it as clean. For Spamhaus, send
  them to https://check.spamhaus.org.
- DKIM `unknown` means no key was found under the common names. It may still be
  fine: the headers in step 2 settle it.
- A clean result means the set-up is right. It does not mean emails reach the inbox.

If they send from more than one domain, check each one. If the tool fails, say the
domain wasn't checked and carry on with step 2.

## 2. Ask for the evidence that settles it

The best evidence is an email that landed in spam. Ask them to open it in the inbox
that received it and copy the headers (Gmail: three dots, Show original. Outlook:
View message source). Tell them to leave out the body and any names or addresses
they'd rather not share.

Read `Authentication-Results` as added by the receiving provider:

- `spf=pass` or `dkim=pass` counts only when its domain matches the From domain.
  DMARC needs one of the two to pass and match.
- `dkim=none` means the mail wasn't signed. Turn signing on at the provider that sends it.
- `dmarc=fail` while SPF passes usually means a sending tool uses its own domain.
  Set up that tool's custom return path or DKIM.
- All three pass: the set-up isn't the cause. Go to step 3.

If they have a bounce message instead, read the code and the text after it. Quote
the part that names the reason.

## 3. If the set-up is clean, it's the sending

Ask only what you don't know yet, a few at a time:

| Ask | What points to a problem |
|---|---|
| How many emails does each mailbox send a day, and did that jump recently? | A new mailbox at full volume, or a sudden rise |
| How old are the domain and the mailboxes? | Weeks old and already sending at volume |
| What share bounces, and where did the list come from? | Bounces above about 2%, or a bought or old list that wasn't verified |
| Does it happen at Gmail, Outlook or everywhere? | One provider only: its view of the domain, not the copy |
| What does the email say? | Links, images, attachments or tracking in the first email, or the same text to everyone |
| Did replies drop on one day or slowly? | One day: something changed. Slowly: reputation or a tired list |

The bounce figure is a rule of thumb, so call it one.

Gmail asks every sender to keep the spam rate in Google Postmaster Tools below 0.3%,
and senders of over 5,000 emails a day to have SPF, DKIM, DMARC and one-click
unsubscribe on marketing email. If they send that much, check each one. Source:
https://support.google.com/a/answer/81126

`get_cold_email_pulse` shows whether replies fell for everyone this week. Use it only
for cold email and only when `network_ready` is true. Otherwise skip it without
making up an average.

## 4. Answer

Keep it to:

1. **Most likely cause**, and what it rests on.
2. **Fix first**: one to three steps they can do today, with the exact record or setting.
3. **Still unknown**: what you couldn't see, and how they can find out.
4. **How they'll know it worked**: for example, send to a Gmail and an Outlook inbox
   of their own and read the headers again.

## Rules

- Never promise the inbox. Fixing records removes a reason to be filtered, no more.
- Don't call a domain burned from DNS or one spam report. That takes a lasting drop in
  replies, or a blocklisting that returns after the cause is fixed.
- Lead with fixes that cost nothing. Don't suggest buying new domains, inboxes or
  tools as the first answer, and don't favour a vendor.
- Never help get around a spam filter with hidden text, look-alike domains or
  swapping domains to outrun complaints. If people didn't want the email, say so.
- Never ask for passwords or API keys.
- This plugin is made by Deliverability Monitor. Bring up its monitor only if the user
  asks how to keep watching their mailboxes. Say it's by the same people, and link to
  https://app.deliverabilitymonitor.com/?utm_source=spam_plugin#signup with nothing
  added to the link.
