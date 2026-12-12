# Oops

Team fines, seconded by your mates. A progressive web app where anyone on a team can fine a colleague, and the fine only counts once at least two other people second it. Unseconded fines go to the Graveyard.

Open source under the MIT licence. Built to run on free tiers.

## Architecture

Code layout, layer boundaries and naming are defined in
[ARCHITECTURE.md](./ARCHITECTURE.md). [CLAUDE.md](./CLAUDE.md) is the short
form that AI agents load automatically. Read the first before adding code.

## Stack

| Part | Tool |
| --- | --- |
| App | Angular 22, installable PWA (`projects/web`) |
| Backend | Supabase: Postgres, phone sign-in, real-time, storage (`supabase/`) |
| Hosting | GitHub Pages, deployed by GitHub Actions |
| SMS | Your own vendor, through Supabase's Send SMS hook |

The rules that matter (who may second, when a fine becomes valid, when it is buried) are enforced in the database, in `supabase/migrations`.

## Run it locally

```bash
npm install
npm start        # http://localhost:4200
npm test
npm run build
```

Pull requests also run the `migrations` job in `.github/workflows/ci.yml`, which applies every file in `supabase/migrations` to an empty local database. To do the same on your machine (needs Docker): `npx supabase db start && npx supabase db reset --no-seed`.

Browser tests live in `e2e/` and run with `npm run e2e` (Playwright, phone-sized Chromium; first run `npx playwright install chromium`). They cover the signed-out paths and block every call to the backend.

## Layout

```
projects/web/          the PWA
supabase/migrations/   database schema and rules
.github/workflows/     build, test and deploy to GitHub Pages
```

A Chrome extension (`projects/extension`) is planned as a second front end on the same backend.

## Where it lives

**[oopsfines.pages.dev](https://oopsfines.pages.dev)** — the app, and the page to
send colleagues.

Also served from GitHub Pages at `sjayjay005.github.io/oops-pwa/`, from the same
build and the same tests. The only difference is the base href: `/` on
Cloudflare, `/oops-pwa/` on GitHub. The URL is the app's identity -- the service
worker, the stored session and the installed icon all belong to an origin -- so
moving between them means reinstalling and signing in again.

## Setup

The app builds and the deploy pipeline is in place. The backend is not connected yet.

| Step | State |
| --- | --- |
| Angular workspace builds and tests | done |
| GitHub Pages workflow | in the repo, needs Pages switched on |
| Supabase project | created, linked |
| Database migrations run | 0001-0023 applied |
| Phone sign-in and SMS hook | working, through Africa's Talking |
| App wired to Supabase | done |
| Seed data | superseded: a team is started from the app |

### Manual steps

1. **Turn on Pages.** Settings > Pages > Source: *GitHub Actions*. Without this the
   deploy job fails even when the build passes.
2. **Enable phone sign-in.** Authentication > Sign In / Providers > Phone.
   Sending a PIN also needs the Send SMS hook, which is not built yet.
3. **Seed the database.** Paste `supabase/seed.sql` into the SQL Editor, replace
   the three `REPLACE_ME` values there (not in the file), and run it.

Migrations go up with `npx supabase db push --remote`. Without `--remote` the
CLI targets a local Docker stack instead, and silently does nothing useful.

Verified on this machine: `npm ci`, `npm test -- --watch=false` (1 test), `npx ng build web`.

## Status

The app is live and most of it is built: phone sign-in, teams, issuing and
seconding, the tab, disputes, the meeting, themes and seasons, comments with
GIFs, mug shots, photo and video proof, stats, EFT payment and the pot ledger.

Nothing has yet been used by a signed-in person. See [docs/PLAN.md](docs/PLAN.md)
for what is built, what is missing, what order it goes in, and the open
questions that need answering by a person rather than by code.

## Secrets

Nothing secret belongs in this repo. Supabase keys, the SMS vendor's credentials and the Giphy key go in Supabase and GitHub secrets. Bank details live in the database.

## Team background photos

An admin can set a photograph as the team's background instead of the woven
pattern, from Theme and seasons -> Background.

Photos come from Pexels through the `pexels` Edge Function, which keeps the API
key server-side. Set it once:

```
npx supabase secrets set PEXELS_API_KEY=<key from pexels.com/api>
```

Without it the picker reports that no key is set up and nothing else breaks.

Two things are enforced rather than trusted:

- **The URL host is pinned** to `images.pexels.com` by a check constraint and
  again in `set_team_background`. Otherwise an admin could point every member's
  background at any URL on the internet, which is a tracking pixel installed by
  someone whose only right is naming the team.
- **A photo cannot be stored without its photographer**, because the Pexels
  licence requires the credit wherever the photo appears.

## House style: workplace or mates

Two of the fair-play limits are the team's own, under Team -> Settings -> House
style, with a preset for each kind of room:

| | Workplace | Mates |
|---|---|---|
| Times you may fine the same person per week | 2 | 6 |
| Most of a month's fines one person may take | 40% | off |

Either can be turned off by leaving it empty. The monthly cap is separate and
was always per-team.

**Reporting content, raising a dispute and the data rights are not
configurable.** A team that can switch off the way someone says "this has gone
too far" has removed the thing the other guardrails exist to back up.

## Reporting a problem

Profile -> Something not working? files a report. The words stay in the
`problem_report` table; the ticket carries only the reference, the area and the
browser details, because a report written in a hurry names people and quotes
fines, and a tracker is somewhere else run by somebody else.

Setup, once:

1. Create a **private** repository for the tickets, e.g. `oops-issues`.
2. Make a fine-grained token with **Issues: read and write** on it.
3. Tell the function about both:

```
npx supabase secrets set GITHUB_TOKEN=<token>
npx supabase secrets set GITHUB_ISSUE_REPO=sjayjay005/oops-issues
npx supabase secrets set REPORTS_CRON_SECRET=$(openssl rand -hex 32)
```

4. Add repository secrets `SUPABASE_FUNCTIONS_URL` and `REPORTS_CRON_SECRET`
   so `.github/workflows/file-reports.yml` can call it.

Reports pile up safely in the table until the tracker is configured.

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
