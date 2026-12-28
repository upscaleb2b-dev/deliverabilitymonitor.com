# Cline marketplace submission

Last updated 22 December 2026.

Submission is a **GitHub issue**, not a pull request. Older guides describe a PR
adding `registry/mcps/<slug>/entry.json`; the repository's own README now points
at an issue template. Use the README, not the guides.

Open: <https://github.com/cline/mcp-marketplace/issues/new?template=mcp-server-submission.yml>

## Read this before submitting

Two things make this submission a weaker fit than the others, and both are worth
knowing before spending the review slot:

1. **Cline's flow assumes a server it can clone and set up.** The README talks
   about Cline "autonomously handling cloning, setup, and configuration", guided
   by your `README.md` or an `llms-install.md`. Ours is a **remote** streamable
   HTTP endpoint with nothing to install, so most of that flow does not apply.
   That is an advantage for a user and an awkward fit for the form.
2. **The README asks you to confirm you have watched Cline set the server up
   from the README alone.** Nobody has done that yet. Do it before submitting
   rather than ticking the box, because the stated reason for the requirement is
   to avoid rejections when the reviewer cannot get it running.

Approval also weighs community adoption, maintainer credibility and project
maturity. A repository this new may simply be told to come back later, which
costs nothing but is worth expecting.

## What the form asks for

| Field | Value |
| --- | --- |
| GitHub repo URL | `https://github.com/upscaleb2b-dev/deliverabilitymonitor.com` |
| Logo | `assets/icons/icon-400.png` in this repo, 400×400 PNG |
| Reason for addition | below |

## Reason for addition

```
Deliverability Monitor is a remote MCP server that grades a sending domain's
email authentication: SPF (including the recursive lookup count that silently
breaks records once it passes ten), DKIM, DMARC, MX and public blocklists, with
an A–F grade and the specific record to change.

It is useful in Cline because deliverability failures are configuration bugs.
An agent editing DNS, setting up a transactional sender or debugging why mail
is not arriving can check the actual records rather than guess, and get back
the reason rather than a pass/fail.

Nothing to install and no account or key: it is a remote streamable HTTP
endpoint at https://www.deliverabilitymonitor.com/mcp. All six tools are
read-only and annotated readOnlyHint: true, destructiveHint: false. It reports;
it never sends mail or changes a record.

It is honest about what it cannot see. Several major blocklist zones refuse
queries from public resolvers, and the server reports those as unknown rather
than clean, which is the failure mode that matters when someone is deciding
whether a domain is safe to send from.
```

## Note on accuracy

The claim "all six tools are read-only" is enforced by a test in this repo, not
asserted by hand. The blocklist caveat is real and is in `llms.txt` too; do not
quietly drop it to make the pitch cleaner, because a reviewer checking the
server will find it.
