# Submitting "Why Are My Emails Going to Spam?"

The no-account plugin for people who don't know us yet. The signed-in plugin and connector
are in `claude-submission.md`.

Rules read on 28 December 2026: claude.com/docs/plugins/submit, its pre-submission
checklist, the Anthropic Software Directory Policy, and OpenAI's plugin guidelines.

## Before submitting either one

1. The updated `check_domain` tool is live (it returns `to_fix`).
2. deliverabilitymonitor.com is off SURBL. A reviewer who tries our own domain sees "listed".

## Claude

Portal: **claude.ai/directory/manage → Submit new → Plugin bundle**

| Field | Value |
|---|---|
| Repository | `upscaleb2b-dev/deliverabilitymonitor.com` |
| Plugin path | `claude-plugin/why-are-my-emails-going-to-spam` |
| Branch | leave blank |
| Personal data | It doesn't need any. The server receives a domain name |
| Data sent to undeclared services | No |
| Retention | An answer is kept in memory for an hour. Tool use is counted without the domain |
| For under-18s | No |
| Contact email | hello@deliverabilitymonitor.com |
| Updates | GitHub push webhook. Raise `version` in `plugin.json` with every change |

Name, description, icon and links come from `plugin.json`; the rest from `README.md`.

Check before you submit:

```
claude plugin validate claude-plugin/why-are-my-emails-going-to-spam --profile directory
```

## ChatGPT

Wait until the signed-in Deliverability Monitor app is through review. This one is a second
listing for the server alone, because the skill is a Claude feature. The server's own
instructions and `to_fix` carry the method.

Limits below are from OpenAI's page as summarised on 28 December. The form decides.

| Field | Value |
|---|---|
| Name (30) | `Why Emails Go to Spam` |
| Short description (30) | `Find why emails go to spam` |
| Server URL | `https://app.deliverabilitymonitor.com/free/mcp` |
| Sign-in | None |
| Developer | Deliverability Monitor |
| Website | `https://www.deliverabilitymonitor.com` |
| Privacy | `https://app.deliverabilitymonitor.com/privacy` |
| Terms | `https://www.deliverabilitymonitor.com/terms` |

The full question is 32 characters, two over the limit. OpenAI doesn't allow prices, "free"
offers or comparisons in the copy, so there are none.

**Long description**

```
Find out why your emails go to spam and what to fix first.

Give ChatGPT the domain you send from. It looks up your SPF record and counts its DNS lookups, checks DKIM, DMARC and MX, looks for the domain on blocklists, and tells you what to fix in order, with the change to make.

It reads public records only. It can't see your mailboxes, send email or change your DNS, and it doesn't claim to know whether your emails reach the inbox. No sign-in is needed.

Made by Deliverability Monitor.
```

**Example prompts:** Why are my emails going to spam? I send from example.com. · Is example.com
blacklisted? · Are my SPF, DKIM and DMARC records right?

**Should work**

| Prompt | Expect |
|---|---|
| Why are my emails going to spam? I send from hubspot.com | Runs `check_domain`; reports each record; says set-up isn't inbox placement |
| Is github.com blacklisted? | Runs `check_domain`; names lists it couldn't check as unknown |
| How many DNS lookups does salesforce.com's SPF use? | Gives the count against the limit of 10 |
| Does gmail.com have DMARC? | Yes, policy `none` |
| Did cold email replies drop for everyone this week? | Runs `get_cold_email_pulse`; says the figures aren't open yet until they are |

**Should not call a tool, or should fail cleanly**

| Prompt | Expect |
|---|---|
| Send an email from my domain | Says it can't |
| Check the domain "not a domain" | Asks for a valid domain |
| Which of my mailboxes are burned? | Says it can't see mailboxes |

They also ask for a short video walkthrough.

## Search phrases to check in a keyword tool

Nobody has looked up volumes for these. Check before building a page for any of them.

- why are my emails going to spam
- why are my cold emails not getting replies
- is my domain blacklisted
- how to stop emails going to spam
- cold email reply rate benchmark (only once the Pulse has figures)
- check email deliverability with ChatGPT / Claude
