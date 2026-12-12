# Oops — working agreement

**[ARCHITECTURE.md](./ARCHITECTURE.md) is binding. Read it before writing code.**
It defines the layer structure (`libs/types`, `infrastructure`, `data-access`,
`ui-core`, `ui-feature`, `implementations`, and the `bff/`), the `oops-ui-` /
`oops-implementations-` selector prefixes, and the four-file rule.

The short version, so there is no excuse for getting it wrong:

- **Four files per component**: `name.ts`, `name.html`, `name.scss`,
  `name.spec.ts`. No inline templates. No inline styles. SCSS, not CSS.
- **Dumb components** (`ui-core`, `ui-feature`) take inputs and emit outputs.
  They inject no services, await nothing, and navigate nowhere.
- **Data down, events up.** A parent talks to a child through inputs; a child
  talks to its parent by emitting an output. Never sideways to a sibling,
  never down past a child, never up except by emitting.
- **`data-access` holds calls and only calls.** The base URL never leaves that
  layer; callers pass parameters, never URLs.
- **`infrastructure` holds the plumbing** — JWT, logging, interceptors,
  config, storage. The logger **redacts**: no phone numbers, tokens, fine
  reasons or comment bodies reach a log line, ever.
- **`implementations` orchestrates.** It is the only layer that knows both
  where data comes from and what the screen looks like. Routes point here.
- **Every component and service has a `.spec.ts`.** Test the public surface
  only. For a component, public means *what the template uses* — everything
  else is private by design and is tested through the public call that uses it.
  Never widen a member so a test can reach it.
- **Every control carries a class.** A bare `<button>` or `<input>` inherits
  nothing and renders as the browser's grey default — a white box on a dark
  theme. Primary is `var(--acc)` on `var(--on)`; secondary is transparent with
  a `var(--line)` border; destructive is `var(--hot)`. Never reference a class
  or a token that is not defined in that file — `.ghost` and `--panel` both
  shipped undefined. See ARCHITECTURE.md §9a.
- **No comments.** Rename the thing, extract a named function, or write the
  test. A comment is the one part of the file nothing keeps honest.
- **No `any`, no `as`, no `!`, no `enum`.** `unknown` only as a doorway,
  narrowed within a few lines — never resting in a signature or a field.
  Impossible states are impossible: discriminated unions, not loose booleans.
  `strict` and `noUncheckedIndexedAccess` are on; keep the build clean.

## Project rules that predate the architecture and still hold

- **No secrets, phone numbers, bank details or employer names in the repo.**
  The service role key must never reach the repo or a browser bundle.
- **No paid services.** Everything runs on free tiers except SMS, which the
  owner pays Africa's Talking for directly.
- **Ask before anything destructive** — dropping tables, deleting branches,
  resetting the database. Applying a migration to production needs explicit
  consent each time.
- **Small commits, clear messages. Update README.md as setup changes.**
- **Open a fresh branch for follow-up work.** Pushing to a branch whose PR is
  already merged strands the commits; it has happened three times here.

## Database conventions

- Migrations live in `supabase/migrations/NNNN_name.sql`, applied in order.
- **Every revoke goes in its own migration, separate from the create.** This
  project's auto-grant re-grants `EXECUTE` after a migration's DDL, so a
  revoke sitting beside its `create function` is silently undone. `0008` →
  `0009` is the scar; `projects/web/src/app/core/migrations.spec.ts` guards it.
- **Membership lookups must name the team**: `where user_id = auth.uid() and
  active and team_id = private.my_team_id()`. A bare `limit 1` picks an
  arbitrary team for anyone on two, which shipped once as fines filed against
  the wrong group. Also guarded in `migrations.spec.ts`.

## Verifying against the live database

- PostgREST returns **404 for a parameter-shape mismatch**, not "no such
  function" — probe RPCs with their real argument shapes or the result means
  nothing.
- A revoke shows up as **401 with Postgres code `42501`**. A bare 401 can also
  mean no credentials were sent, so **calibrate**: confirm a known-readable
  table returns 200 before trusting any 401.
- **curl ignores CORS.** A passing curl says nothing about whether a browser
  can call the endpoint.

## Linting

`npx ng lint` must pass. It enforces: no `any`, no `as`, no `!`, no `enum`,
explicit return types on exported functions, cyclomatic **complexity 10**,
max depth 3, max 4 params, no nested ternaries, and **at most 7 injected
services per class** — past that, group them behind a facade in the feature's
`services/` folder (`tools/eslint/oops-rules.js`).

## Testing

- Vitest via `@angular/build:unit-test`. **Not Jest**, despite the name people
  reach for. `npm test -- --watch=false`.
- Tests run in `.github/workflows/ci.yml` on every PR and in the Cloudflare
  build command, where a failure blocks the deploy.
- **A regression test must be seen to fail against the bug it describes.**
  Reintroduce the fault, watch it go red, then fix it. A test asserting
  "doesn't throw" against async code passes with the bug still present — that
  has already happened here once.
