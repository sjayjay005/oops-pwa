# Oops

Team fines, seconded by your mates. A progressive web app where anyone on a team can fine a colleague, and the fine only counts once at least two other people second it. Unseconded fines go to the Graveyard.

Open source under the MIT licence. Built to run on free tiers.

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

## Layout

```
projects/web/          the PWA
supabase/migrations/   database schema and rules
.github/workflows/     build, test and deploy to GitHub Pages
```

A Chrome extension (`projects/extension`) is planned as a second front end on the same backend.

## Setup

The app builds and the deploy pipeline is in place. The backend is not connected yet.

| Step | State |
| --- | --- |
| Angular workspace builds and tests | done |
| GitHub Pages workflow | in the repo, needs Pages switched on |
| Supabase project | not created |
| Database migrations run | never run against a database |
| Phone sign-in and SMS hook | not started |
| App wired to Supabase | not started |

### Manual steps

1. **Turn on Pages.** Settings > Pages > Source: *GitHub Actions*. Without this the
   deploy job fails even when the build passes.
2. **Create a Supabase project** on the free tier, region nearest South Africa, then
   run `supabase link --project-ref <ref>` and `supabase db push`.

Verified on this machine: `npm ci`, `npm test -- --watch=false` (1 test), `npx ng build web`.

## Status

Skeleton only: design tokens, the six animal themes, the wordmark screen, the phase 1 schema and the deploy pipeline. Sign-in and the issue, second and feed screens come next.

## Secrets

Nothing secret belongs in this repo. Supabase keys, the SMS vendor's credentials and the Giphy key go in Supabase and GitHub secrets. Bank details live in the database.
