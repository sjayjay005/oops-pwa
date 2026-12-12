# Contributing to Oops

Thanks for helping. Oops is a small open-source project run in spare time, so the process is short.

## Before you start

- Read [ARCHITECTURE.md](./ARCHITECTURE.md). It is binding: the layers, the four files per component and the no-comments rule are checked in review.
- What the app should do is in [the requirements](https://github.com/sjayjay005/oops-pwa/wiki/Requirements). The screens are in [the design pages](https://github.com/sjayjay005/oops-pwa/wiki/Design).
- For anything larger than a small fix, open an issue first so the approach is agreed before you write code.

## Set up

```bash
npm ci
npm start                    # http://localhost:4200
npx ng lint
npm test -- --watch=false
npx ng build web
```

Node 22 is what CI uses.

## Making a change

1. Branch from `master`.
2. Keep the change small and about one thing.
3. Add or update the `.spec.ts` beside whatever you touched.
4. Database changes go in a new file under `supabase/migrations`. Never edit a migration that has already been applied.
5. Open a pull request and fill in the template. The Tests workflow must pass.

## Ground rules

- No secrets, phone numbers, bank details or employer names in the repo, in tests or in screenshots.
- Rules that must hold (who may second, caps, what gets buried) belong in the database.
- Nothing that needs a paid service.
- Fines are for behaviour, never for who someone is. Changes that make it easier to single a person out will not be merged.

## Reporting a security problem

See [SECURITY.md](./SECURITY.md). Do not open a public issue.
