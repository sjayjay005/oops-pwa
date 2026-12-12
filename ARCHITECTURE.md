# Architecture and code conventions

**Read this before writing any code in this repository.** It is written for AI
agents and for people, and it is binding on both. Where it conflicts with what
you see in existing code, this document wins and the existing code is wrong —
see [Migration status](#12-migration-status) for what that means in practice.

---

## 1. One concern per file

Every component is **four files**. No exceptions, no inline templates, no
inline styles.

```
fine-card/
  fine-card.ts        the class
  fine-card.html      the template
  fine-card.scss      the styles
  fine-card.spec.ts   the tests
```

```ts
@Component({
  selector: 'oops-ui-fine-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fine-card.html',
  styleUrl: './fine-card.scss',
})
export class FineCard { /* ... */ }
```

Services, pipes, guards and types follow the same split minus the markup:
`phone.ts` + `phone.spec.ts`.

**A file without a `.spec.ts` beside it is incomplete work.** Not "to be added
later" — incomplete.

Styles are **SCSS**, not CSS. Set the default so the generators stop producing
the wrong thing:

```jsonc
// angular.json
"schematics": {
  "@schematics/angular:component": {
    "style": "scss",
    "changeDetection": "OnPush"
  }
}
```

---

## 2. The layers

Everything shared lives under `libs/`. Six layers, and the dependency
direction is one-way.

```
libs/
  types/             shapes only. No logic, no Angular, no imports.
  infrastructure/    cross-cutting plumbing: JWT, logging, interceptors,
                     config, storage. Everything leans on it; it leans
                     on nothing but types.
  data-access/       HTTP calls. Nothing else.
  ui-core/           buttons, inputs, theme. The design system.
  ui-feature/        dumb components. Props in, events out.
  implementations/   the orchestration. The only layer that knows both
                     where data comes from and what the screen looks like.
bff/
  api/               HTTP surface
  server/            wiring and lifecycle
  services/          business logic
  integration/       outbound calls to everything that is not us
```

### Who may import whom

| Layer | May import | May **never** import |
|---|---|---|
| `types` | nothing | anything at all |
| `infrastructure` | `types` | `data-access`, any `ui-*`, `implementations` |
| `data-access` | `types`, `infrastructure` | any `ui-*`, `implementations` |
| `ui-core` | `types` | `infrastructure`, `data-access`, `ui-feature`, `implementations` |
| `ui-feature` | `types`, `ui-core` | `infrastructure`, `data-access`, `implementations` |
| `implementations` | `types`, `infrastructure`, `data-access`, `ui-core`, `ui-feature` | — |
| app / routes | `implementations`, `types` | `data-access` directly |

The rule that matters most, stated plainly: **no `ui-*` layer may import
`data-access`.** A dumb component that fetches is not a dumb component. If you
find yourself wanting an HTTP call inside `ui-feature`, the component needs an
input instead, and the call belongs one layer up.

The same applies to `infrastructure`, and it surprises people: **a dumb
component may not inject the logger either.** Not the logger, not the auth
service, not storage. The moment a `ui-*` component injects anything, rule 5 of
[Dumb components](#4-dumb-components) breaks — its spec needs a provider, and
the layer stops being free to test. A dumb component that wants something
recorded emits an output and lets `implementations` record it.

### Path aliases

```jsonc
// tsconfig.json → compilerOptions
"paths": {
  "@oops/types":           ["libs/types/src/index.ts"],
  "@oops/infrastructure":  ["libs/infrastructure/src/index.ts"],
  "@oops/data-access":     ["libs/data-access/src/index.ts"],
  "@oops/ui-core":         ["libs/ui-core/src/index.ts"],
  "@oops/ui-feature":      ["libs/ui-feature/src/index.ts"],
  "@oops/implementations": ["libs/implementations/src/index.ts"]
}
```

Import through the alias, never by relative path across a library boundary.
`../../../ui-core/button/button` is a boundary violation wearing a disguise.
Each library has one `index.ts` barrel, and **anything not exported from the
barrel is private to that library.**

---

## 3. Tags and selectors

Two prefixes, and they are load-bearing — you can tell from a template which
layer a tag belongs to, and therefore whether it is allowed to be there.

| Layer | Selector prefix | Example |
|---|---|---|
| `ui-core`, `ui-feature` | `oops-ui-` | `<oops-ui-button>`, `<oops-ui-fine-card>` |
| `implementations` | `oops-implementations-` | `<oops-implementations-feed>` |

A template inside `ui-feature` containing an `oops-implementations-*` tag is
inverted: the dumb layer is reaching up into the smart one. That is a bug, not
a shortcut.

Enforce it rather than hoping. There is **no ESLint config in this repo yet** —
adding one is part of adopting this document:

```js
// eslint.config.js
{
  files: ['libs/ui-core/**/*.ts', 'libs/ui-feature/**/*.ts'],
  rules: {
    '@angular-eslint/component-selector': [
      'error', { type: 'element', prefix: 'oops-ui', style: 'kebab-case' },
    ],
    'no-restricted-imports': [
      'error',
      { patterns: ['@oops/infrastructure', '@oops/data-access', '@oops/implementations'] },
    ],
  },
},
{
  files: ['libs/implementations/**/*.ts'],
  rules: {
    '@angular-eslint/component-selector': [
      'error', { type: 'element', prefix: 'oops-implementations', style: 'kebab-case' },
    ],
  },
}
```

A convention a linter does not check is a convention that lasts about three
weeks.

---

## 4. Dumb components

Data flows one way down and events one way up, and that is the whole contract:

```
implementations  --- input ------->  ui-feature  --- input ------->  ui-core
                 <-- output -------              <-- output -------
```

**A parent talks to a child through inputs. A child talks to its parent by
emitting an event.** A dumb component never reaches sideways to a sibling,
never reaches down into a grandchild, and never reaches up except by emitting.
It does not know who is listening, which is what makes it reusable: the same
`oops-ui-fine-card` sits in the feed, in a detail screen and in a spec, and
each caller decides what `seconded` means.

A component in `ui-core` or `ui-feature` obeys all five:

1. **Inputs in, outputs out.** `input()`, `input.required()`, `model()`,
   `output()`. Nothing else enters.
2. **No injected services** beyond pure Angular ones. No `HttpClient`, no
   `SupabaseService`, no router, no store — and no `Logger` either.
3. **No navigation.** It emits `selected`; the caller decides that means a
   route change.
4. **No `async`/`await`.** It does not wait for anything, because it does not
   start anything.
5. **Renderable from literals alone.** If a spec cannot mount it with plain
   objects and no mocks, it is not dumb.

```ts
// libs/ui-feature/fine-card/fine-card.ts
@Component({
  selector: 'oops-ui-fine-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fine-card.html',
  styleUrl: './fine-card.scss',
  imports: [ButtonComponent],
})
export class FineCard {
  readonly fine = input.required<Fine>();
  readonly canSecond = input(false);
  readonly seconded = output<string>();
}
```

The spec needs no `TestBed` providers, no HTTP mock, no Supabase stub. That
property *is* the point of the layer — it is what makes these components fast
to test and safe to reuse.

### ui-core vs ui-feature

**`ui-core`** knows nothing about fines. Buttons, inputs, dialogs, the theme
tokens, the typography scale. Drop it into an unrelated product and it works.

**`ui-feature`** knows the domain but not the application. A fine card, a
member chip, a tab row. It understands what a `Fine` is; it has no idea where
one comes from or what happens when you tap it.

Theme tokens live in `libs/ui-core/styles/` and are the single source for
colour, spacing and type. A hard-coded hex outside `ui-core` is a defect.

---

## 5. Data access: calls, and only calls

A `data-access` library contains HTTP calls. Not caching, not mapping to view
models, not business rules, not state. Calls.

**The base URL never escapes this layer.** Callers do not know the host, the
version segment, or the path. They pass parameters; they receive data.

So where the real endpoint is:

```
http://source/my-url/param1
```

`data-access` exposes:

```ts
// libs/data-access/fines/fines.data-access.ts
@Injectable({ providedIn: 'root' })
export class FinesDataAccess {
  private readonly http = inject(HttpClient);
  /** Injected, never hard-coded: the host differs per environment. */
  private readonly base = inject(DATA_ACCESS_URL);

  /** GET {base}/my-url/{param1} */
  getFine(param1: string): Observable<Fine> {
    return this.http.get<Fine>(`${this.base}/my-url/${encodeURIComponent(param1)}`);
  }
}
```

and the caller writes `finesDataAccess.getFine(param1)` — one parameter, no
URL. When the backend moves, renames a segment, or gains a version prefix,
**exactly one file changes** and nothing above it notices. That is the whole
reason this layer exists.

Rules:

- One file per resource: `fines.data-access.ts`, `members.data-access.ts`.
- Return the wire shape from `@oops/types`. Do not reshape here.
- No `catchError` that swallows. Let failures propagate; `implementations`
  decides what the user is told.
- No `subscribe()`. This layer returns observables, it does not consume them.
- `encodeURIComponent` every interpolated parameter. Always.

---

## 6. Infrastructure: the plumbing

Cross-cutting machinery that every layer leans on and no layer owns. JWT and
the session, logging, HTTP interceptors, configuration tokens, storage, and the
normalised error shape.

It sits just above `types` and depends on nothing else, which is what makes it
safe for everything above to use. **`ui-core` and `ui-feature` are the
exception and may not touch it** — see §2.

```
libs/infrastructure/
  auth/      token storage, claim decoding, expiry, the auth interceptor
  logging/   the Logger, levels, correlation ids, redaction
  http/      interceptors: auth header, correlation id, retry, error shaping
  config/    injection tokens for environment values (DATA_ACCESS_URL lives here)
  storage/   a localStorage wrapper that cannot throw
  errors/    AppError, and the mapping from a transport failure to one
```

### JWT and the session

One place decodes a token, and one place decides whether it is still good.
Nothing else parses a JWT — not a guard, not a component, not `data-access`.

```ts
// libs/infrastructure/auth/token.ts
export function claimsOf(jwt: string): Claims | null { /* decode, never verify */ }
export function isExpired(claims: Claims, skewSeconds = 30): boolean { /* ... */ }
```

**Decoding is not verifying.** The browser can read a token's claims to decide
whether to bother sending it; it cannot establish that the token is genuine.
Only the server does that. Never gate anything that matters on a client-side
claim — a claim says what the holder *wants* to be true. Authorisation lives in
row-level security and in the BFF, and a client-side check is a convenience for
the user interface, nothing more.

The auth interceptor attaches the token. No `data-access` method sets an
`Authorization` header by hand.

### Logging

```ts
// libs/infrastructure/logging/logger.ts
@Injectable({ providedIn: 'root' })
export class Logger {
  debug(msg: string, ctx?: LogContext): void { /* ... */ }
  info(msg: string, ctx?: LogContext): void { /* ... */ }
  warn(msg: string, ctx?: LogContext): void { /* ... */ }
  error(msg: string, ctx?: LogContext): void { /* ... */ }
}
```

**The logger redacts before it emits, and that is not optional here.** This app
handles phone numbers, which are personal information under POPIA and the
GDPR, and it holds who fined whom — which is exactly the material the fair-play
rules exist to keep from spreading. A log line is a place that data leaks to
without anyone deciding it should.

So, never logged, in any form, at any level:

- phone numbers, whole or partial
- JWTs, API keys, the service role key, hook secrets, VAPID private keys
- push endpoints (they identify a device)
- fine reasons and comment bodies (free text, written by people, about people)
- bank details

Redaction belongs **inside** the logger, not at each call site: a rule applied
by the caller is a rule that gets forgotten at 2am. Pass an id where you are
tempted to pass a person, and give every request a correlation id so a trail
can be followed without naming anyone.

### Storage

A wrapper, because every raw `localStorage` access is three bugs waiting:
private browsing throws, blocked site data throws, and a quota failure throws
on write. There is already a hand-rolled version of this in
`projects/web/src/app/core/install.service.ts` — that try/catch pattern is
correct, and it is exactly the kind of thing that should exist once rather than
in every service that needs a key.

### Config

`DATA_ACCESS_URL` from §5 is declared here, as an `InjectionToken` provided at
bootstrap from the environment. The same goes for anything else environmental.
A layer that reads `environment.ts` directly has hard-coded its environment;
inject a token instead.

### The BFF has its own

`libs/infrastructure` runs in a browser. The BFF runs somewhere else, and
server-side JWT **verification** (signature, issuer, audience, expiry against
real keys) is a different job from the browser's decoding. Keep them apart:
shared *shapes* — claim types, the log record's fields — belong in
`@oops/types`; the implementations do not cross the runtime boundary.

---

## 7. Implementations: the orchestration

The only layer allowed to know both halves. It injects `data-access`, holds
state, maps wire shapes to what the screen needs, handles errors, and composes
dumb components into something usable.

```ts
// libs/implementations/feed/feed.ts
@Component({
  selector: 'oops-implementations-feed',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './feed.html',
  styleUrl: './feed.scss',
  imports: [FineCard, ButtonComponent],
})
export class Feed {
  private readonly fines = inject(FinesDataAccess);
  protected readonly rows = signal<Fine[]>([]);
  protected readonly error = signal<string | null>(null);
  // ...
}
```

Routes point here. Routes never point at `ui-feature`.

### A feature may have its own services folder

```
libs/implementations/feed/
  feed.ts  feed.html  feed.scss  feed.spec.ts
  services/
    feed.facade.ts
    feed.facade.spec.ts
```

**More than seven injected services in one class is the signal.** At that point
the class is coordinating rather than doing, and the related dependencies
should be grouped behind a facade in this feature's `services/` folder, with
the component injecting the facade instead.

A facade belongs to one feature. It is not a shared bag of helpers, and it does
not reach into another feature's folder. If two features want the same thing,
it belongs in `data-access` or `infrastructure`, not in a facade.

This is enforced: `oops/max-injected-services` in `eslint.config.js`, a local
rule in `tools/eslint/oops-rules.js`.

---

## 8. The BFF

Four layers, same one-way rule: `api → services → integration`, with `server`
wiring them together.

```
bff/
  api/           routes, request/response shapes, validation, auth checks
  server/        bootstrap, middleware, config, health, graceful shutdown
  services/      business logic. Pure, testable, no HTTP objects.
  integration/   outbound: Supabase, Africa's Talking, Giphy, web-push
```

| Layer | Responsibility | Must not |
|---|---|---|
| `api` | Parse, validate, authorise, delegate, serialise | Contain business rules or call a vendor |
| `server` | Wire it up and keep it running | Contain anything domain-specific |
| `services` | Decide things | Touch `Request`/`Response`, or call a vendor directly |
| `integration` | Talk to the outside world | Decide anything |

`services` is where the rules live and it must be testable without a server
running. If a service function takes a `Request`, the layering has collapsed —
pass the parsed values instead.

`integration` is the mirror of `data-access` on the client: one file per
upstream, the base URL and the credentials confined to it, and nothing above it
knows which vendor is behind the call. Swapping an SMS provider should touch
`integration/sms/` and nothing else.

**Secrets live in `integration` configuration and nowhere else** — never in
`api`, never in a repo file, never in a client bundle. This is already the
rule for this project and it does not bend.

---

## 9. Testing

**Every component has a spec. Every service has a spec.** A file shipped
without one is unfinished, not "covered later".

### Test the public surface, never the private one

A spec exercises what a caller can reach. It never reaches inside to call a
private method, and it never widens a method to `public` so a test can get at
it — a test that forces a design change to run is testing the wrong thing.

Private behaviour is tested **through** the public call that uses it. If a
private method cannot be reached that way, it is dead code: delete it.

### What counts as public

For a component the line is sharp, and it is the only rule you need:

> **If the template uses it, it is public. Everything else is private by design.**

```ts
export class FineCard {
  readonly fine = input.required<Fine>();      // template binds it  -> public
  readonly seconded = output<string>();        // template emits it  -> public
  protected readonly label = computed(...);    // template reads it  -> test via the DOM
  private tally(...): number { ... }           // template cannot    -> private, test through label
}
```

Inputs, outputs and anything the template binds are the contract. Mark the rest
`private`, and prefer `protected` for members a template reads — the template
can see `protected`, the outside world cannot.

So a component spec drives the component the way the application does: set
inputs, render, read the DOM, assert the outputs. Not by poking at fields.

```ts
it('names both people when a fine has two offenders', () => {
  const fixture = TestBed.createComponent(FineCard);
  fixture.componentRef.setInput('fine', fineWith(['Thabo', 'Mo']));
  fixture.detectChanges();
  expect(text(fixture)).toContain('Thabo and Mo');
});
```

### A test must be seen to fail

Write the test, **break the behaviour, watch it go red**, then restore. A test
that passes against the bug it was written for is worse than no test: it
reports safety that is not there. This repo has shipped exactly that — a spec
asserting "does not throw" against an async call, which passed with the bug
present because the throw became a rejected promise.

---

## 9a. Every control must be reached by a style rule

**Every control must be reached by a rule.** A `<button>` or `<input>` that no
selector matches renders as the browser's own grey box, which on a dark theme
reads as a white rectangle somebody forgot about. Shipped three times here: the
house-style number boxes, the invite-link buttons, and a report form whose
background token did not exist.

A rule can reach it by its own class or by an ancestor — `.add button` and
`.ft button` style plenty of class-less buttons perfectly well. **The trap is a
new container**: put a button inside a new `<fieldset>` or `<div>` and nothing
reaches it. Either give it a class, or add a rule for the new container.

The shapes the app uses:

| Shape | Looks like | Tokens |
|---|---|---|
| Primary action | solid accent block | `background: var(--acc); color: var(--on); border: 0` |
| Secondary | outlined, transparent | `background: none; color: var(--ink); border: 1.5px solid var(--line)` |
| Destructive | solid hot | `background: var(--hot); color: #fff; border: 0` |
| Disabled, any shape | flat and obviously dead | `background: var(--line); color: var(--mut); cursor: default` |

All of them: `min-height` at least 44px, `font-family: var(--font-display)`,
and a `:focus-visible` outline in `var(--hot)`.

Two rules that follow from it:

- **Never use a class that is not defined in that component.** `.ghost` exists
  in `fine-detail.ts` and nowhere else; writing `class="ghost"` on the team
  screen silently produces an unstyled button. Component styles are scoped, so
  a class from another file reaches nothing.
- **Never use a token that is not defined.** `var(--panel)` was used by two
  components and defined in no stylesheet, so both drew a transparent
  background over whatever was behind them. If a token is new, define it in
  `styles.css` first.

The check before committing any screen: open it, and look for a control that
looks like it belongs to a different website. If a control sits in a container
you just introduced, assume nothing styles it until you have written the rule.

---

## 10. No comments

**Code says what it does. Names say what it means. Tests say what it must do.**
A comment says what someone believed at the time, and nothing keeps it honest —
it survives the refactor that invalidates it and then misleads with authority.

Instead of a comment:

- rename the thing
- extract the condition into a named function
- write the test that states the rule

```ts
// no
// check if the fine is still waiting for a second second
if (f.state === 'proposed' && f.seconds.length < 2 && !expired(f)) { }

// yes
if (needsSecondFrom(f, me)) { }
```

No block comments on classes, no `/** */` on obvious members, no commented-out
code — delete it, git remembers.

**The exception, and it is narrow:** a fact imposed from outside that the code
cannot state, where a reader would otherwise reasonably undo the line. "This
project's auto-grant re-grants EXECUTE after DDL, so the revoke lives in its
own migration" is not derivable from the SQL and has already been rediscovered
the hard way. Those live in `supabase/migrations/*.sql`, which is a different
medium with no names to rename and no tests to write. **TypeScript gets no
such exemption.**

---

## 11. Types and state

`strict` and `noUncheckedIndexedAccess` are on in `tsconfig.json` and the
project compiles clean under both. Keep it that way.

### Banned outright

| Smell | Why | Instead |
|---|---|---|
| `any` | Switches off type checking wherever it spreads | A real type, or a generic |
| `as Foo` | Silences the compiler without checking reality | A type guard, or parse and validate |
| `x!` | Hides a crash rather than handling it | `?.`, `??`, or a guard clause that returns early |
| `enum` | Emits runtime JS and reverse-maps numerically | `as const` object plus a union of its values |

```ts
const FineState = { Proposed: 'proposed', Valid: 'valid', Buried: 'buried' } as const;
type FineState = (typeof FineState)[keyof typeof FineState];
```

### `unknown` is a doorway, not a destination

`unknown` is the right type for a value that has genuinely not been checked
yet — a `JSON.parse` result, a caught error. It is **not** allowed to rest
anywhere: not in an exported signature, not on a field, not as a return type.
It appears, gets narrowed in the next few lines, and is gone.

```ts
// yes: narrowed immediately
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

// no: unknown as a contract
export function load(): Promise<unknown> { }
```

### No impossible states

Three booleans describe eight states when only three exist, and nothing stops
`isLoading && isError` being true at once. Use a discriminated union, and the
compiler will force every branch to be handled.

```ts
type Load<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; error: AppError }
  | { status: 'ready'; data: T };
```

### Name the domain, not the primitive

`issueFine(a: string, b: string)` accepts the arguments in the wrong order
without complaint. Brand the ids so the compiler catches it.

```ts
export type MemberId = string & { readonly __brand: 'MemberId' };
export type TeamId = string & { readonly __brand: 'TeamId' };
```

Branded types and any other type-level machinery live in `@oops/types`. Keep
business logic to plain interfaces and unions: conditional types, nested
ternaries and `infer` chains in a component are a readability problem wearing a
cleverness costume.

### Boundaries are annotated, not inferred

Every exported function and every network call states its return type. Leaving
it to inference means a change inside quietly changes the contract outside, and
nothing fails until something far away does.

### Arguments

More than three positional parameters becomes an options object with an
interface. `issueFine(typeId, memberIds, reason, amount, proof)` has an order
nobody remembers; `issueFine(details: IssueFine)` has none to remember.

### Enforcement

`tsconfig.json` carries `strict` and `noUncheckedIndexedAccess` today.
**The ESLint half is not installed yet** — adding it is still outstanding:

```js
rules: {
  '@typescript-eslint/no-explicit-any': 'error',
  '@typescript-eslint/no-non-null-assertion': 'error',
  '@typescript-eslint/explicit-module-boundary-types': 'error',
  '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
  '@typescript-eslint/no-unsafe-assignment': 'error',
  '@typescript-eslint/no-unsafe-return': 'error',
}
```

---

## 12. Migration status

**Be honest about where this repo actually is.** As of this document:

| | State |
|---|---|
| Components with inline templates | **18** — all violate §1 |
| Components with no `.spec.ts` | **17 of 19** — all violate §9 |
| Comment lines in app TypeScript | **413** — all violate §10 |
| Non-null `!` assertions | **23** — all violate §11 |
| `as` type assertions | **17** — all violate §11 |
| `any` in app code | **0** — already clean |
| Components with `templateUrl` | 1 |
| `.scss` files | **0** — the project is on plain CSS |
| `libs/` directory | does not exist |
| `infrastructure` equivalents | none as a layer. No `Logger` class and no redaction anywhere; **17** raw `console.*` calls in `supabase/functions` (app code has none); **8** direct `localStorage` accesses across 3 services, each with its own try/catch |
| `bff/` directory | does not exist; the backend is Supabase Edge Functions |
| `strict` + `noUncheckedIndexedAccess` | **on, and the project compiles clean** — turned on with this document, which surfaced 8 real unchecked-index bugs, all fixed |
| ESLint config | **installed and passing.** `npx ng lint` runs in CI and locally; the rules in §3, §11 and the facade limit are enforced |
| Comments | **not enforced.** No lint rule bans them; §10 is honour-system |

So this document describes the target, not the present. The stance:

- **New code follows it from now on.** A new component is four files in the
  right library with the right prefix.
- **Existing code migrates when you touch it**, feature by feature. Moving a
  screen means splitting it into four files and placing its pieces in the right
  layers.
- **No big-bang rewrite** without the repo owner asking for one. Nineteen
  components moved in one commit is a change nobody can review, in an app whose
  features have never been exercised end to end by a second person.

Adopting this fully is roughly: add the ESLint config and schematic defaults,
create `libs/` with the six barrels and path aliases, then migrate screens as
they come up. The BFF is a larger decision — the app currently talks to
Supabase directly from the browser, protected by row-level security, and
introducing a BFF means deciding what moves behind it.

---

## 13. Checklist before you call it done

- [ ] Four files per component: `.ts`, `.html`, `.scss`, `.spec.ts`
- [ ] Styles are SCSS and use `ui-core` tokens — no hard-coded colours
- [ ] Selector prefix matches the layer (`oops-ui-` / `oops-implementations-`)
- [ ] `ChangeDetectionStrategy.OnPush`
- [ ] Nothing in `ui-core` or `ui-feature` injects a service or awaits anything
- [ ] `data-access` exposes parameters, never URLs; base URL injected
- [ ] Nothing logged that could name a person: no phone numbers, tokens,
      fine reasons or comment bodies
- [ ] JWTs decoded only in `infrastructure/auth`, and never trusted for
      authorisation
- [ ] Imports cross boundaries through `@oops/*`, never relative paths
- [ ] Every component and service has a `.spec.ts` beside it
- [ ] The spec drives the public surface only — inputs, outputs, the DOM.
      Nothing private is called directly, nothing was widened to let a test in
- [ ] No comments. The name, the extracted function or the test says it instead
- [ ] No `any`, no `as`, no `!`, no `enum`. `unknown` narrowed on the spot,
      never left in a signature
- [ ] State is a discriminated union, not a pile of booleans
- [ ] Exported functions and network boundaries annotate their return type
- [ ] More than three positional arguments became an options object
- [ ] The spec fails when the behaviour is broken — verify by breaking it

That last one is not rhetorical. A test written after the fact that passes
against the bug it was meant to catch is worse than no test, because it
reports safety that does not exist. **Break the code, watch the test go red,
then fix it.** This repo has shipped a vacuous test before; do not add another.
