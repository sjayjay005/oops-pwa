<p align="center">
  <img src="projects/web/public/icons/og-card.png" alt="Oops. Team fines, seconded by your mates." width="720">
</p>

<p align="center">
  <a href="https://github.com/sjayjay005/oops-pwa/actions/workflows/ci.yml"><img src="https://github.com/sjayjay005/oops-pwa/actions/workflows/ci.yml/badge.svg" alt="Tests"></a>
</p>

<p align="center">
  <a href="https://oopsfines.pages.dev"><strong>Open the app</strong></a> ·
  <a href="https://github.com/sjayjay005/oops-pwa/wiki">Wiki</a> ·
  <a href="https://github.com/sjayjay005/oops-pwa/wiki/Requirements">Requirements</a> ·
  <a href="./CONTRIBUTING.md">Contributing</a>
</p>

# Oops

Oops is an installable web app for team fines. Anyone on a team can fine a
colleague, and the fine only counts once at least two other people second it.
Fines that nobody seconds go to the Graveyard.

It is open source under the MIT licence and built to run on free tiers.

## Contents

- [Features](#features)
- [How a fine works](#how-a-fine-works)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Project layout](#project-layout)
- [Deployment](#deployment)
- [Configuration](#configuration)
- [Running the drains from the database](#running-the-drains-from-the-database)
- [AI fix](#ai-fix)
- [Documentation](#documentation)
- [Project status](#project-status)
- [Contributing](#contributing)
- [Security](#security)
- [Licence](#licence)

## Features

| Area | What it does |
| --- | --- |
| Sign-in | Phone number and a one-time PIN sent by SMS |
| Teams | A team is started from the app. Members have roles: member, treasurer, admin |
| Fines | Issue a fine to one or more people, with a reason and optional photo or video proof |
| Seconding | A fine is valid once two other people second it. Otherwise it is buried in the Graveyard |
| Disputes | The person fined can dispute a fine, and the team votes on it |
| The tab and payment | What each person owes, payment by EFT with a per-member reference, and a pot ledger |
| Fines meeting | Schedule the meeting, with a countdown on Home |
| Stats | The pot, Most Wanted and each person's record |
| Themes | Six animal themes, four seasons, dark mode, sounds and an optional photo background |
| Comments | Comments and GIFs on a fine |
| Fair play | Per-team limits on how often one person can be fined, content reporting and data rights |
| Notifications | Web push, and installable as a PWA with offline support |

## How a fine works

1. A member issues a fine against a colleague.
2. Two other members second it. The person who issued it and the person fined cannot.
3. With two seconds the fine is valid and goes on the offender's tab. Without them after 48 hours it goes to the Graveyard.
4. The offender can dispute it. The team votes, and a tie goes to the offender.
5. Fines are settled at the fines meeting or by EFT, and the money goes into the pot.

These rules are enforced in the database, in `supabase/migrations`, and not only
in the app. The full rules are in the
[requirements](https://github.com/sjayjay005/oops-pwa/wiki/Requirements).

## Tech stack

| Part | Tool |
| --- | --- |
| App | Angular 22, TypeScript, installable PWA with a service worker (`projects/web`) |
| Backend | Supabase: Postgres with row-level security, phone sign-in, real-time, storage and Edge Functions (`supabase/`) |
| Hosting | Cloudflare Pages |
| SMS | Africa's Talking, through Supabase's Send SMS hook |
| Tests | Vitest for unit tests, Playwright for browser tests |
| CI | GitHub Actions |

## Getting started

You need Node 22, which is what CI uses.

```bash
npm ci
npm start        # http://localhost:4200
```

| Command | What it does |
| --- | --- |
| `npm start` | Serve the app locally |
| `npm test -- --watch=false` | Run the unit tests once (Vitest) |
| `npx ng lint` | Lint the workspace |
| `npm run build` | Production build |
| `npm run e2e` | Browser tests (Playwright, phone-sized Chromium) |

Before the first browser test run, install the browser with
`npx playwright install chromium`. The browser tests cover the signed-out paths
and block every call to the backend.

### Database

The schema and rules are the numbered files in `supabase/migrations`. To apply
all of them to an empty local database (needs Docker):

```bash
npx supabase db start
npx supabase db reset --no-seed
```

To apply new migrations to the hosted project:

```bash
npx supabase db push --remote
```

Without `--remote` the CLI targets the local Docker stack.

## Project layout

```
projects/web/          the PWA
supabase/migrations/   database schema and rules
supabase/functions/    Edge Functions: send-sms, send-push, giphy, pexels, file-reports
e2e/                   Playwright browser tests
redirect/              the page that forwards the old GitHub Pages address
tools/eslint/          the project's own lint rules
.github/workflows/     CI and scheduled jobs
```

Code layout, layer boundaries and naming are defined in
[ARCHITECTURE.md](./ARCHITECTURE.md), which is binding. [CLAUDE.md](./CLAUDE.md)
is the short form that AI agents load automatically. Read the first before
adding code.

A Chrome extension (`projects/extension`) is planned as a second front end on
the same backend.

## Deployment

The app is served from **[oopsfines.pages.dev](https://oopsfines.pages.dev)** on
Cloudflare Pages. The tests run in the Cloudflare build command, so a failing
test blocks the deploy.

The old address, `sjayjay005.github.io/oops-pwa/`, redirects to the new one. The
URL is the app's identity: the service worker, the stored session and the
installed icon all belong to an origin, so anyone who installed the app from the
old address has to reinstall and sign in again.

GitHub Actions runs these workflows:

| Workflow | When | What it does |
| --- | --- | --- |
| `ci.yml` | Pushes to `master` and every pull request | Lint, unit tests, build, migrations against an empty database, browser tests |
| `deploy.yml` | Push to `master` | Publishes the redirect page to GitHub Pages |
| `send-push.yml` | Every 5 minutes | Sends queued push notifications |
| `file-reports.yml` | Every 15 minutes | Files problem reports as issues |
| `keep-awake.yml` | Daily | Keeps the free-tier Supabase project from pausing |
| `ai-fix.yml` | Hourly, or run by hand | Lets a coding agent attempt one triaged bug and opens a pull request for review |

## Configuration

Nothing secret belongs in this repo. The Supabase URL, the publishable key and
the public VAPID key in `projects/web/src/environments` are designed to ship in
the browser. Everything else is a Supabase secret or a GitHub repository secret.
Bank details and each team's Giphy key live in the database.

### Push notifications

The `send-push` function needs `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`VAPID_SUBJECT` and `PUSH_CRON_SECRET` as Supabase secrets. The workflow that
calls it needs `SUPABASE_FUNCTIONS_URL` and `PUSH_CRON_SECRET` as repository
secrets.

### Team background photos

An admin can set a photograph as the team's background instead of the woven
pattern, from Theme and seasons > Background.

Photos come from Pexels through the `pexels` Edge Function, which keeps the API
key on the server. Set it once:

```bash
npx supabase secrets set PEXELS_API_KEY=<key from pexels.com/api>
```

Without it the picker reports that no key is set up and nothing else breaks.

Two things are enforced and not left to trust:

- **The URL host is pinned** to `images.pexels.com` by a check constraint and
  again in `set_team_background`. Otherwise an admin could point every member's
  background at any URL on the internet, which would work as a tracking pixel.
- **A photo cannot be stored without its photographer**, because the Pexels
  licence requires the credit wherever the photo appears.

### House style: workplace or mates

Two of the fair-play limits are the team's own, under Team > Settings > House
style, with a preset for each kind of team:

| | Workplace | Mates |
| --- | --- | --- |
| Times you may fine the same person per week | 2 | 6 |
| Most of a month's fines one person may take | 40% | off |

Either can be turned off by leaving it empty. The monthly cap is separate and
is also set per team.

**Reporting content, raising a dispute and the data rights are not
configurable.** They are how someone says "this has gone too far", and the other
limits exist to back them up.

### Problem reports

Profile > Something not working? files a report. The words stay in the
`problem_report` table. The ticket carries only the reference, the area and the
browser details, because a report written in a hurry names people and quotes
fines.

To set it up:

1. Create a **private** repository for the tickets, for example `oops-issues`.
2. Make a fine-grained token with **Issues: read and write** on it.
3. Tell the function about both:

   ```bash
   npx supabase secrets set GITHUB_TOKEN=<token>
   npx supabase secrets set GITHUB_ISSUE_REPO=sjayjay005/oops-issues
   npx supabase secrets set REPORTS_CRON_SECRET=$(openssl rand -hex 32)
   ```

4. Add the repository secrets `SUPABASE_FUNCTIONS_URL` and `REPORTS_CRON_SECRET`
   so that `.github/workflows/file-reports.yml` can call the function.

Reports stay in the table until the tracker is configured.

## Running the drains from the database

`send-push` and `file-reports` are scheduled by pg_cron inside Postgres
(`0060`), not only by GitHub Actions. GitHub delays newly added crons and skips
`*/5` schedules on free runners, so a notification could sit unsent for hours.
pg_cron runs on the minute.

The database needs the same shared secrets the functions check. They live in
Supabase Vault, never in a migration — this repository is public. Until they
are installed the jobs do nothing, quietly and on purpose.

Run this once, in your own terminal, so no secret passes through anything else:

```sh
PUSH=$(openssl rand -hex 32)
REPORTS=$(openssl rand -hex 32)

npx supabase secrets set PUSH_CRON_SECRET="$PUSH" --yes
npx supabase secrets set REPORTS_CRON_SECRET="$REPORTS" --yes

cat <<SQL
-- paste into the Supabase SQL editor
select vault.create_secret('https://elrqzxrkosvgndeajogx.functions.supabase.co', 'functions_url');
select vault.create_secret('$PUSH', 'push_cron_secret');
select vault.create_secret('$REPORTS', 'reports_cron_secret');
SQL
```

Then put the same two values in the repository secrets, so the GitHub
workflows keep working as a second way in:
`PUSH_CRON_SECRET` and `REPORTS_CRON_SECRET` at
Settings → Secrets and variables → Actions.

To check the schedule is alive:

```sql
select jobname, schedule, active from cron.job;
select jobname, status, start_time from cron.job_run_details
 order by start_time desc limit 10;
```

## AI fix

`.github/workflows/ai-fix.yml` takes one triaged bug from the tracker, lets a
coding agent ([aider](https://aider.chat)) attempt a fix, and opens a pull
request. It never merges anything. The Tests workflow runs on the pull request
and a person reviews it.

To use it on a bug:

1. Write what is wrong and how to reproduce it in the tracker issue, as a
   comment or in the description. The agent sees only that text, so leave out
   names, phone numbers and fine reasons.
2. Add the `ai-fix` label. The next hourly run picks up the oldest labelled
   issue. To start at once, run the workflow by hand with the issue number.
3. The issue is relabelled `ai-pr-open` with a link to the pull request, or
   `ai-no-fix` with a link to the run.

Merging the pull request closes the tracker issue.

To set it up:

1. Create an [OpenRouter](https://openrouter.ai) account and an API key. Free
   models need no payment details, and are limited to a small number of
   requests a day.
2. Make a fine-grained token with **Issues: read and write** on the tracker
   repository, and **Contents: read and write** and **Pull requests: read and
   write** on this one.
3. Add both as repository secrets, `OPENROUTER_API_KEY` and `AI_FIX_TOKEN`.

Until both secrets exist the workflow does nothing.

The model is `openrouter/openrouter/free`, which lets OpenRouter choose among
its free models. To use another, set the repository variable `AI_FIX_MODEL` to
any model name aider accepts.

Two limits are enforced and not left to the model: a run that changes anything
under `.github/`, or edits an existing migration, is not pushed.

## Documentation

| Document | What it covers |
| --- | --- |
| [Requirements](https://github.com/sjayjay005/oops-pwa/wiki/Requirements) | What the app should do. The source of truth for what to build |
| [Plan](https://github.com/sjayjay005/oops-pwa/wiki/Plan) | What is built, what is missing and the order of work |
| [Design](https://github.com/sjayjay005/oops-pwa/wiki/Design) | The reference design for every screen |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Code layout and conventions |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | How to make a change |
| [SECURITY.md](./SECURITY.md) | How to report a vulnerability |

## Project status

The app is live and most of it is built: phone sign-in, teams, issuing and
seconding, the tab, disputes, the meeting, themes and seasons, comments with
GIFs, mug shots, photo and video proof, stats, EFT payment and the pot ledger.

Nothing has yet been used by a signed-in person. See
[the plan](https://github.com/sjayjay005/oops-pwa/wiki/Plan) for what is built,
what is missing, the order of work, and the open questions that need a person to
answer them.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](./CONTRIBUTING.md) and the
[code of conduct](./CODE_OF_CONDUCT.md) first. For anything larger than a small
fix, open an issue so that the approach is agreed before you write code.

## Security

Report vulnerabilities privately, as described in [SECURITY.md](./SECURITY.md).
Do not open a public issue.

## Licence

[MIT](./LICENSE) © 2026 Jay Ntshwenyese