# Plan

Where Oops stands, and what happens next. Companion to `requirements.md`, which
says what the app should do; this says what it does today and in what order the
gap closes.

As of 11 December 2026.

## The state in one line

Fourteen features are built and deployed, the database holds 23 migrations, and
**not one feature has been exercised by a signed-in person.**

## What exists

| Area | State |
| --- | --- |
| Sign-in by phone and PIN | Built. SMS goes out through Africa's Talking |
| Teams, members, roles | Built. A team is started from the app |
| Issue, second, validate | Built. Rules enforced in the database |
| The tab, settling | Built. Treasurer or admin marks a share paid |
| Disputes and voting | Built. 48 hours, majority, ties to the offender |
| Fines meeting | Built. Schedule, countdown on Home, mark done |
| Feed, Graveyard | Built. Needs you / In play / Graveyard |
| Themes and seasons | Built. Six animals, four seasons, colour layer only |
| Comments and GIFs | Built. Needs a Giphy key to switch on |
| Mug shots | Built. Private bucket, signed links |
| Photo and video proof | Built. 30 second cap, team-only |
| Stats and the pot | Built. Balance, Most Wanted, personal record |
| Pay by EFT | Built. Bank details and a per-member reference |
| Pot ledger | Built. Running balance, second approver on spending |
| Push notifications | Built. To the people involved in a fine, never the team |
| Multiple teams | Built. One number, several teams, with a switcher |
| Fair play limits | Built. Caps, pile-on limits and reporting, enforced in issue_fine |
| Privacy and data rights | Built. Download, leave, sit out; no cookies |
| Landing page | Built. The public face, with invite sharing |

## What does not exist

| Gap | Why it is not trivial |
| --- | --- |
| Awards and certificates | Needs period closing, award rules per the catalogue, and certificate generation |
| Reminders | The sending path now exists. What is missing is the schedule and the 18:00-08:00 and weekend rule |
| Email confirmation (PR-5) | Needs an email sender and a confirmation link flow |
| Proof expiry (EV-9) | A scheduled delete, 90 days after a fine closes |
| Chat posting (RM-4) | WhatsApp or Teams integration, and RM-5's rules about what never goes out |
| Seasonal artwork and sounds | Santa hats, sleigh bells, the vuvuzela. The colour layer is live; the decorations are not |
| Monthly cap | `monthly_cap_cents` is set and read by nothing. The semantics were never specified |
| Easter's dates | Easter moves. Its date range is null, so it is picked by hand |

## Order of work

### 1. Run it once. Before anything else.

Fourteen features verified at the database boundary, none with a real session.
These can only fail with a signed-in person:

- the phone-to-member link trigger, which decides whether signing in finds you
- signed URLs for mug shots and proof
- the Giphy proxy's handling of a real token
- the storage path policies

Ten minutes: sign in, start a team, add two people, issue a fine, have them
second it, settle it on the tab. That sequence touches nearly every rule at
once. Whatever it turns up is worth more than the next feature.

### 2. Close the loop that is already half built

- **Awards.** The data is there: valid fines per period, seconds given,
  disputes won and lost. The catalogue in `requirements.md` is a set of
  queries. Certificates can wait; the awards themselves cannot.
- **Reminders.** RM-1 and RM-2. The meeting date exists, the tab exists, the
  SMS path exists. What is missing is a schedule and the quiet-hours rule.

### 3. Fill in what people will ask for

- Email confirmation, so certificates and recaps have somewhere to go
- Proof expiry, which is a promise already made in the requirements
- Seasonal decoration, which is the part people will actually notice

### 4. Leave alone until asked

- Chat posting. RM-5's constraints make it easy to leak something
- The monthly cap, until someone says what it caps

## Open questions

These need a person, not a decision from the code.

1. **What does `monthly_cap_cents` cap?** Per member per month, or per team?
   Fines issued, or fines owed? It is set and enforced nowhere.
2. **Should a WTF above R50 need a third second?** Raised in
   `requirements.md` and never settled.
3. **Easter.** Pick it by hand each year, or compute it?
4. **Who is the treasurer?** The role exists and gates settling and the
   ledger. Nobody holds it.

## Standing hazards

Things that will bite whoever works on this next.

- **A revoke must live in its own migration.** This project has "Grant API
  access to new tables automatically" switched on, which re-grants `EXECUTE`
  after a migration's DDL. A revoke beside a create is silently undone. This
  happened once (`0008`, repaired by `0009`) and every migration since keeps
  its revoke separate.
- **PostgREST returns 404 for a parameter-shape mismatch**, not only for a
  missing function. Probing an RPC with `{}` when it has a required argument
  proves nothing about permissions. Call it with a real shape.
- **A wrong foreign key name returns 400 PGRST200 even on a table the caller
  cannot read.** That is how an embedded select can be verified without
  access to the rows.
- **`security_invoker` on views.** `member_tab` has it. Without it a view runs
  as its owner and hands every team's data to anyone who asks.
