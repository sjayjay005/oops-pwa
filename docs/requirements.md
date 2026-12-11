# Oops: requirements

Exported 11 December 2026 from the working requirements doc. This file is the source of truth for what to build.

## Overview

Oops is a progressive web app where any team member can fine a colleague, and the fine only counts once two other people second it. It replaces ad hoc tracking with one shared, slightly cheeky record of who owes what.

**Goals**

- Issue a fine in under 15 seconds from a phone.
- Make every fine legitimate: two seconds to validate, and a clear way to dispute.
- Show each person what they owe, and show the team who is winning (or losing).
- Keep it fun: playful copy, animation and light competition.

**In scope for the first release**

- Sign-in, issuing, seconding, disputing, a latest-fines feed, a personal fines view, metrics, and manual payment by bank transfer.

**Out of scope for the first release**

- Automated payment collection (planned as a later integration).
- Multiple teams or organisations.
- Native app store releases.

## Users and roles

Everyone on the team is a member; two extra roles keep the money and the rules honest.

| Role | Who | Can do |
| --- | --- | --- |
| Member | Every team member | Issue fines, second fines, dispute own fines, vote on disputes, view feed and metrics, mark own fines as paid |
| Treasurer | One or two trusted members | Everything a member can, plus confirm payments, edit bank details, see the pot balance |
| Admin | The person who runs the app | Everything above, plus invite and remove members, edit the fine catalogue, void a fine in exceptional cases |

On any single fine a person also holds one of four positions: **issuer**, **offender** (the person fined), **seconder**, or **bystander**. The rules below refer to these.

## Fine catalogue

There are five fixed fines, from R5 to the R50 Mellon, plus The WTF, whose amount the issuer sets. Every fine needs a reason.

| Tier | Amount (ZAR) | Suggested use (examples, to be agreed by the team) |
| --- | --- | --- |
| The Eish | R5 | Minor slip: late to stand-up, mic left on mute |
| The Aikona | R10 | Repeat or careless: forgot to update the board |
| The Haibo | R15 | Affects others: missed a review you promised |
| The Yoh | R20 | Serious: broke the build and walked away |
| Mellon fine | R50 | The big one: reserved for legendary offences |

The names escalate with the team's reaction, from a sigh to disbelief, ending in the Mellon. An alternative sports-themed set is Warning (R5), Yellow Card (R10), Sin Bin (R15), Red Card (R20) and The Mellon (R50). The admin can rename any tier.

**The WTF** is the sixth fine, for offences that fit no tier. The issuer sets the amount within a minimum and maximum the admin controls (proposed: R5 to R100, in R5 steps). It is seconded, disputed and paid like any other fine.

**Rules**

- Tier names, amounts and example offences are editable by the admin; changes apply to new fines only.
- The admin keeps a list of common fines, each a reason paired with a fine (for example, Late to stand-up: The Eish). Picking one fills in both; a typed reason is always allowed.
- The Mellon fine gets its own visual treatment and animation, and an optional limit on how many one person can issue per month.

## Fine lifecycle

A fine is only owed once two people have seconded it; until then it is a proposal that expires on its own.

```
Proposed --(at least two seconds)--> Valid (owed) --(offender marks paid)--> Payment pending --(treasurer confirms)--> Paid
Proposed --(48 h pass, or withdrawn)--> The Graveyard
Valid --(offender disputes)--> Disputed (on hold) --(upheld by vote)--> Valid
Disputed --(overturned by vote)--> Overturned
```

A proposed fine either collects two seconds and becomes owed, or lapses. An owed fine ends as paid or, after a successful dispute, overturned.

**Issuing**

- Any member can fine any other member. Nobody can fine themselves.
- The issuer picks the offender, a fine and a reason, and can attach proof: a photo, a short video or a GIF. A fine cannot be submitted without a reason.
- The new fine appears in the feed as *Proposed* and the whole team is notified.

**Seconding**

- A fine needs at least two seconds to become *Valid*.
- The issuer and the offender cannot second. Each member can second a given fine once. Seconding stays open after the fine is valid, so any number of members can pile on; extra seconds do not change the amount.
- A proposed fine that does not get at least two seconds within 48 hours goes to the Graveyard: it becomes *Expired* and is never owed.
- The issuer can withdraw a fine while it is still proposed.

**After validation**

- The offender is notified and the amount is added to what they owe.
- The offender can pay it or dispute it (see Disputes).
- A valid fine is closed when the treasurer confirms payment, or when a dispute overturns it.

**States**

| State | Meaning | Counts toward amount owed |
| --- | --- | --- |
| Proposed | Waiting for two seconds | No |
| Valid | Seconded twice, payable | Yes |
| Disputed | Offender has challenged it, vote in progress | On hold |
| Upheld | Dispute lost, payable again | Yes |
| Overturned | Dispute won, fine cancelled | No |
| Payment pending | Offender has marked it paid, awaiting treasurer | Yes, flagged |
| Paid | Treasurer confirmed | No |
| Expired / Withdrawn | Never validated; buried in the Graveyard | No |

**The Graveyard**

- Every fine that fails to reach two seconds in time is buried in the Graveyard, a list anyone can open from the feed. Withdrawn fines are buried there too, marked as withdrawn.
- Each headstone shows the fine, the reason, who issued it and how many seconds it died with.
- A buried fine is never owed, cannot be seconded or disputed, and cannot be dug up. The issuer can issue a fresh fine for the same offence.
- Comments stay open on buried fines.
- Stats count buried fines per issuer, and an optional award, The Undertaker, goes to whoever buried the most in a period.
- Burial has its own animation: the ticket sinks and a headstone rises in its place.

**Group fines**

- The issuer can pick several offenders for one fine, with one reason and one piece of proof.
- The issuer chooses how the amount applies: *each pays* the full amount, or the amount is *split* between them, rounded up to the next rand.
- A group fine is seconded once: at least two seconds make it valid for everyone on it. None of the offenders can second it.
- If it fails to get two seconds, the whole group fine goes to the Graveyard.
- Once valid, each offender owes their own share, pays it separately, and can dispute their own share without affecting the others.
- The feed shows a group fine as one card with all the mug shots; stats and awards count it once per offender.

## Disputes

Proposed process: a disputed fine goes to a team vote, and a simple majority decides within 48 hours. This is a proposal for the team to confirm, since no process exists yet.

1. **Raise.** The offender taps *Dispute* on a valid fine within 48 hours of it becoming valid, and must give a reason (optional evidence). Each fine can be disputed once.
2. **Hold.** The fine moves to *Disputed*, appears on the dispute list, and is paused: it is not payable while the vote runs.
3. **Vote.** Every member except the offender, the issuer and the two seconders can vote *Uphold* or *Overturn*. Voting stays open for 48 hours, or closes early once a majority of eligible voters is reached.
4. **Decide.** Majority wins. A tie, or fewer than three votes cast, goes to the offender: the fine is overturned.
5. **Close.** An upheld fine becomes payable again. An overturned fine is cancelled and stays in history, marked as overturned.

**Dispute list**

- Open disputes: fine, offender, reason, votes so far, time remaining, and vote buttons for eligible members.
- Closed disputes: outcome and final vote count.

**Optional house rules (off by default)**

- *Frivolous dispute penalty:* losing a dispute adds R5 to the fine.
- *Bad call penalty:* if a fine is overturned, the issuer is automatically proposed for an R5 fine.
- *Judge of the month:* a rotating member breaks ties instead of the offender winning them.

## Fines meeting

The app shows the next fines meeting, with its date and a countdown, on the Home screen. The meeting is where the period is closed, awards are handed out and fines are settled.

| ID | Requirement | Priority |
| --- | --- | --- |
| FM-1 | The admin schedules a meeting: date, time, place or call link, and an optional repeat (for example, last Friday of the month) | M |
| FM-2 | Home shows the next meeting's date, time, place and days remaining; members can add it to their calendar | M |
| FM-3 | Each meeting closes a fines period: every fine validated since the previous meeting belongs to it | M |
| FM-4 | Members get a reminder 3 days and 1 day before, including what they owe | S |
| FM-5 | A meeting view lists the agenda: open disputes to settle, who owes what, and the awards to present | S |
| FM-6 | After the meeting the admin marks it done; the period locks and the next meeting becomes current | M |

## Awards and certificates

The app works out the awards for each period and generates a certificate for every winner before the meeting. Winners download their certificates from their profile.

**Award catalogue (proposed)**

| Award | Goes to |
| --- | --- |
| Most Wanted | Highest total of valid fines in the period |
| The Sheriff | Most fines issued that became valid |
| The Deputy | Most seconds given |
| Mellon Head | Anyone who received a Mellon in the period |
| The Advocate | Most disputes won |
| The Chancer | Most disputes lost |
| Clean Sheet | No valid fines in the period |
| Paid in Full | First to settle everything they owe |

**Rewards for the good guys and the enforcers (proposed)**

| Reward | Goes to | What they get |
| --- | --- | --- |
| Halo streak | Anyone 30, 60 or 90 days without a valid fine | A halo on their mug shot and a badge on their profile |
| Get Out of Jail Free | Clean Sheet winners | One card that cancels a future fine of up to R20; expires after two periods |
| Sharpshooter | The issuer with the highest share of fines that became valid (minimum five issued) | Certificate, and first pick of how the pot is spent that period |
| The Sheriff | Most valid fines issued | Certificate and a sheriff star on their mug shot until the next meeting |
| The Deputy | Most seconds given | Certificate |

Sharpshooter rewards accuracy over volume, and The Undertaker (most buried fines) is the counterweight, so issuing lots of weak fines does not pay.

**Requirements**

| ID | Requirement | Priority |
| --- | --- | --- |
| AW-1 | 24 hours before the meeting the app calculates the winners from the period's data and generates the certificates | M |
| AW-2 | The admin can preview the results, regenerate them, and add a custom award with a title, recipient and citation | M |
| AW-3 | Results stay sealed from members until the admin reveals them at the meeting, with a reveal animation per award | S |
| AW-4 | A certificate shows the team name, award title, recipient, period, meeting date and the statistic that earned it | M |
| AW-5 | Each member's profile lists the awards they have won; each certificate downloads as a PDF and shares as an image | M |
| AW-6 | Ties share the award; an award with no qualifying member is skipped | M |
| AW-7 | The admin can switch individual awards on or off and rename them | S |

## Team administration

The admin sets up and runs the team from a Team settings screen.

| ID | Requirement | Priority |
| --- | --- | --- |
| TA-1 | Set the team name and logo; both appear in the app header and on certificates | M |
| TA-2 | Add members by phone number: the app sends an invite by SMS or WhatsApp with a join link; pending invites are listed and can be revoked | M |
| TA-3 | Deactivate a member: they can no longer sign in or be fined, and their history is kept | M |
| TA-4 | Assign and remove the treasurer and admin roles; there is always at least one admin | M |
| TA-5 | Edit fine names, amounts and preset offences | M |
| TA-6 | Edit bank details for payments | M |
| TA-7 | Schedule and edit fines meetings | M |
| TA-8 | Switch house rules on or off, and set the seconding and dispute windows | S |

These sections add four entities to the data model: Team (name, logo, settings), Meeting (date, place, period start and end, status), AwardType (title, rule, active) and Award (meeting, type, member, citation, certificate file).

## Profile and mug shots

Each member's face appears in a mug shot frame, and members manage their own details, including email, from their profile.

| ID | Requirement | Priority |
| --- | --- | --- |
| PR-1 | A member takes a photo with the camera or uploads one; the app crops it into a mug shot frame with height lines and a placard showing their name and offender number | M |
| PR-2 | The mug shot is the member's avatar everywhere: the feed, the issue flow, leaderboards and certificates | M |
| PR-3 | A member without a photo gets a silhouette in the same frame, and a prompt on Home to add one | S |
| PR-4 | Only the member can set or replace their own photo; the admin can remove an inappropriate one | M |
| PR-5 | A member adds their own email under Profile and confirms it through a link; email is optional | M |
| PR-6 | A confirmed email receives certificates, payment confirmations and the weekly recap, and works as a backup way to sign in | S |
| PR-7 | A member can edit their display name; the phone number is the sign-in identity and is changed by the admin | M |
| PR-8 | The profile lists the member's awards with certificate downloads, and their dark mode and sound settings | M |

## Comments and GIFs

Every fine has a comment thread beneath it, and members can use GIFs on fines and in comments once the admin has connected Giphy.

| ID | Requirement | Priority |
| --- | --- | --- |
| CG-1 | Each fine has a detail view showing the fine, its seconders and a comment thread; any member can comment, including the offender | M |
| CG-2 | A comment is text, a GIF, or both; the author can delete their own comment and the admin can delete any | M |
| CG-3 | The feed shows each fine's seconder count and comment count | M |
| CG-4 | The issuer can attach one GIF to a fine when issuing it | M |
| CG-5 | The GIF picker searches Giphy and shows trending GIFs; it appears only when Giphy is configured | M |
| CG-6 | The admin enters the team's Giphy API key in Team settings, can test it, and sets the content rating allowed (G, PG, PG-13 or R) | M |
| CG-7 | Giphy calls go through the app's API so the key stays on the server; the app stores the GIF's URL, not the file | M |
| CG-8 | Members are notified of comments on fines they received or issued, and can mute a thread | S |
| CG-9 | The admin manages the common fines list: add, edit, reorder and retire entries | M |
| CG-10 | The admin sets the minimum and maximum amount for The WTF | M |

These add a Comment entity (fine, member, text, GIF URL, created time), a GIF URL and custom amount on Fine, and the Giphy key, rating and WTF limits on Team settings. One rule is still open: whether a WTF above R50 should need a third second.

## Photo and video proof

The issuer can attach a photo or a short video while building a fine, to make the case before anyone seconds it.

| ID | Requirement | Priority |
| --- | --- | --- |
| EV-1 | In the issue flow the issuer can take a photo or record a video with the phone camera, or pick one from the gallery | M |
| EV-2 | A fine carries one piece of proof: a photo, a video or a GIF. Proof is optional; the reason stays mandatory | M |
| EV-3 | Video is limited to 30 seconds and compressed on the phone before upload; photos are resized. Uploads show progress and resume on a weak connection | M |
| EV-4 | Proof shows on the fine in the feed and on the fine detail view; video plays inline, muted by default | M |
| EV-5 | Seconders and dispute voters see the proof before they act; a fine with proof is badged in the feed | M |
| EV-6 | In a dispute the offender can attach counter-proof of the same kinds | S |
| EV-7 | Proof is visible to team members only, is never public, and cannot be downloaded or shared from the app | M |
| EV-8 | The offender can ask for proof to be removed; the admin can remove any proof. The fine stands without it | M |
| EV-9 | Proof is deleted automatically a set time after the fine is closed (proposed: 90 days) | S |

Media files go to private file storage with short-lived signed links; the Fine record keeps the media type and file reference. Before launch, confirm that recording colleagues in meetings is acceptable under workplace policy, and keep screens with client or confidential information out of frame.

## Fair play and anti-bullying

The app must make it hard to single someone out, and easy for anyone to step back or raise a concern privately. Fines are for behaviour at work, never for who someone is.

**Taking part is a choice**

| ID | Requirement | Priority |
| --- | --- | --- |
| FP-1 | Nobody is in the game until they accept the team rulebook; declining has no consequence and is not shown to the team | M |
| FP-2 | A member can pause at any time without giving a reason. While paused they cannot be fined and cannot fine; the team sees only that they are sitting out | M |
| FP-3 | A member can leave at any time; unpaid fines are cancelled and their personal data is removed | M |
| FP-4 | Fines are never linked to payroll, performance reviews or any HR record, and the app says so in the rulebook | M |

**Limits that stop pile-ons**

| ID | Requirement | Priority |
| --- | --- | --- |
| FP-5 | Monthly cap per person (proposed R100): once reached, no further fines can be issued against them that month | M |
| FP-6 | One issuer can fine the same person at most twice a week | M |
| FP-7 | One Mellon per issuer per month; The WTF stays within the admin's limits | M |
| FP-8 | If one person receives more than 40% of the team's fines in a period, or one issuer accounts for most of a person's fines, the app pauses new fines against them and privately alerts the moderators | M |
| FP-9 | The offender can turn off comments on their own fine and remove photo or video proof of themselves immediately; review happens afterwards, not before | M |
| FP-10 | Notifications about a fine go to the people involved, not the whole team on every second and comment | S |

**What can never be fined**

- Appearance, body, health, disability, age, race, ethnicity, religion, gender, sexuality, accent or language, family and personal life.
- Work performance, pay, or anything that belongs in a conversation with a manager.
- Anything that happened outside work.

The issue flow shows a one-line reminder of this, and the common fines list keeps people on safe ground. Proof may not be recorded in toilets, changing areas or other private spaces.

**Raising a concern**

| ID | Requirement | Priority |
| --- | --- | --- |
| FP-11 | Any member can report a fine, comment, GIF or piece of proof. Reports are private: only moderators see who reported | M |
| FP-12 | A reported item is hidden from the team until a moderator reviews it | M |
| FP-13 | The team has at least two moderators. A moderator who issued, seconded or is the subject of the item cannot review it | M |
| FP-14 | Moderators can remove content, void a fine, pause a member's ability to issue fines, and remove a member | M |
| FP-15 | Every moderation action is logged with who did it, when and why | M |
| FP-16 | Once a period the app asks every member one anonymous question: is this still fun for you? Moderators see the totals only | S |
| FP-17 | The rulebook and the report screen state plainly that serious concerns go to a manager or HR, and that the app is not a substitute | M |

**Awards and money**

- Awards that tease (Most Wanted, Mellon Head, The Chancer, The Undertaker) are shown to the winner first; they can decline, and a declined award is not announced.
- An unpaid fine triggers reminders and nothing else. There are no late penalties, and non-payers are not listed publicly.
- A moderator can quietly waive what someone owes.

## Pot ledger

Every rand that enters or leaves the pot is recorded where the whole team can see it.

| ID | Requirement | Priority |
| --- | --- | --- |
| PL-1 | The ledger lists money in (confirmed payments) and money out (spending), with date, amount, who recorded it and a running balance | M |
| PL-2 | Spending needs a description and a second approver who is not the person recording it; a receipt photo can be attached | M |
| PL-3 | Members can propose what to spend the pot on and vote; the result is recorded against the spend | S |
| PL-4 | The ledger can be exported as a spreadsheet | S |
| PL-5 | The balance in the app is reconciled by the treasurer against the bank account at each fines meeting | M |

## Reminders and team chat

| ID | Requirement | Priority |
| --- | --- | --- |
| RM-1 | Members who owe money get a private reminder 3 days and 1 day before the fines meeting, with the amount and the payment reference | M |
| RM-2 | Reminders stop as soon as a payment is marked, and never go out between 18:00 and 08:00 or on weekends | M |
| RM-3 | The treasurer gets a list of payments waiting to be confirmed | M |
| RM-4 | Newly valid fines and meeting announcements can be posted to the team's chat group (WhatsApp or Microsoft Teams), with a link back to the app | L |
| RM-5 | Chat posts never include proof, amounts owed by individuals, or disputes in progress | L |

## Team rulebook

One page in the app states the rules everyone agreed to, in plain language.

| ID | Requirement | Priority |
| --- | --- | --- |
| RB-1 | The rulebook covers: what the pot is for, the fines and their amounts, how seconding and the Graveyard work, how to dispute, the fair-play limits, what can never be fined, how to report, and how to pause or leave | M |
| RB-2 | Every member accepts the rulebook before taking part; the admin edits it, and a change asks everyone to accept again | M |
| RB-3 | The limits and windows quoted in the rulebook come from the live settings, so the page is never out of date | S |
| RB-4 | The rulebook is reachable from Home, the issue flow and the report screen | M |

## Functional requirements

Priority: **M** = must have for the first release, **S** = should have, **L** = later.

| ID | Area | Requirement | Priority |
| --- | --- | --- | --- |
| FR-1 | Sign-in | Members sign in with their phone number and a one-time PIN sent by SMS or WhatsApp; only invited numbers get in | M |
| FR-2 | Sign-in | The session persists on the device so the app opens straight to Home | M |
| FR-3 | Home | After sign-in the user sees their amount owed, their open fines, and anything waiting on them (fines to second, disputes to vote on) | M |
| FR-4 | Issue | Issue a fine: pick offender, fine and a mandatory reason (from the common fines list or typed), with optional proof (photo, video or GIF) | M |
| FR-5 | Second | Second a proposed fine in one tap from the feed or a notification | M |
| FR-6 | Second | Enforce seconding rules: not issuer, not offender, once per member, 48-hour expiry | M |
| FR-7 | Feed | Latest fines list, newest first, showing offender, issuer, tier, reason, state and seconds received | M |
| FR-8 | Feed | Filter the feed by state, person and tier | S |
| FR-9 | Feed | React to fines with emoji | S |
| FR-10 | My fines | List of the user's own fines grouped by state, with total owed | M |
| FR-11 | Disputes | Dispute a valid fine with a reason, within 48 hours | M |
| FR-12 | Disputes | Dispute list with open and closed disputes, and voting for eligible members | M |
| FR-13 | Payments | Show the bank details and a unique payment reference per person; copy to clipboard | M |
| FR-14 | Payments | Offender marks one or more fines as paid; treasurer confirms or rejects | M |
| FR-15 | Payments | Pot balance: total collected, total outstanding | M |
| FR-16 | Payments | Pay through an integrated provider with automatic confirmation | L |
| FR-17 | Metrics | Personal metrics: fines received, issued and seconded, total paid, dispute win rate, most common offence | M |
| FR-18 | Metrics | Team metrics: leaderboard of most fined, top issuers, fines per week, split by tier, pot growth | M |
| FR-19 | Metrics | Badges and streaks (for example, 30 days fine-free) | S |
| FR-20 | Notifications | Push notifications: you were fined, your fine needs a second, your fine is now valid, a dispute opened, a vote closed, payment confirmed | M |
| FR-21 | Notifications | Post new and validated fines to the team chat channel | L |
| FR-22 | Admin | Invite and remove members, assign treasurer, edit catalogue and bank details | M |
| FR-23 | Admin | Void a fine with a recorded reason | S |
| FR-24 | Audit | Every state change records who did it and when; fines are never hard-deleted | M |

## UX and engagement

The app should feel like a game the team plays together, not an accounting tool. Tone is playful and never humiliating.

**Visual direction: the ticket book**

- Every fine is drawn as a printed ticket: the amount sits on a stub, a perforated line separates it from the reason, and a rubber stamp marks its state.
- Lists run edge to edge as alternating solid and open bands, so a feed of fines stripes like a zebra. There are no rounded cards and no shadows; structure comes from bands, rules and perforations.
- Type is one family in two widths: Barlow Condensed for amounts and headings, Barlow for reading text. Amounts are set very large.
- Zebra uses true black and true white only. The single colour in the app is the Mellon's pink, which is why a Mellon stands out in any list.
- Corners are square everywhere except headstones in the Graveyard.
- Motion is tied to actions (a tap, a second, a comment); each screen has at most one animation that plays on its own, usually the stamp.

**Navigation**

- Bottom tab bar with four tabs: Home, Feed, Disputes, Stats. A large central *Fine* button opens the issue flow from anywhere.

**Animation moments**

| Moment | Animation |
| --- | --- |
| Fine issued | A ticket slaps onto the screen with a stamp effect |
| Each second received | A stamp lands on the ticket: one of two, then two of two |
| Fine becomes valid | Gavel strike, short haptic buzz, ticket turns from dashed outline to solid |
| Mellon fine | Full-screen takeover: a watermelon drops and splits, with screen shake |
| Dispute opened | The ticket flips over to show the dispute reason |
| Dispute overturned | The ticket tears in half |
| Payment confirmed | Coins drop into the pot and the balance counts up |
| Amount owed changes | The number rolls to its new value |

More motion across the app:

- Tapping a fine or a person makes the tile pop; the submit button pulses once a reason is entered and shakes if it is tapped without one.
- Each new seconder's mug shot drops onto the fine with a small bounce, and the seconder count ticks up.
- New comments slide in from below; GIFs play inline.
- The WTF amount spins like a slot machine as it changes.
- Feed cards stagger in on load, and a new fine pushes the list down in real time.
- Opening an award certificate at the meeting triggers confetti in the theme's colours.

**Rules for motion**

- Animations run under one second, except the Mellon takeover (up to two seconds, skippable by tap).
- Respect the device's reduce-motion setting: fall back to simple fades.
- Sound effects are on by default (see Sound effects below).

**Engagement**

- Leaderboard with titles (for example *Most Wanted*, *The Sheriff* for top issuer, *Clean Sheet* for no fines this month).
- Weekly recap notification on Friday: fines this week, pot total, offender of the week.
- Emoji reactions on feed items.
- Empty states with personality (for example, *No fines today. Suspicious.*).

**Themes**

- The default theme is Zebra: pure black and white, with a striped band as the signature motif.
- Five more themes follow the Big Five: Lion (gold), Leopard (amber), Elephant (slate), Rhino (sage) and Buffalo (rust).
- Every theme has a dark and a light mode; dark is the default, and the app can follow the device setting.
- The admin sets the theme for the whole team in Team settings, so everyone sees the same one. Each member only chooses dark or light mode for themselves.
- A theme changes colours only. Layout, type and the pink Mellon highlight stay the same, and every theme meets the contrast requirement in NFR-10.
- Themes are built as a set of colour tokens (background, card, text, muted text, accent, text on accent, line), so adding a theme means adding one set of values.

**Seasonal sub-themes**

A season is a skin layered on top of the team's animal theme. It changes the highlight colour, decorations, sounds and some copy, and leaves layout and the animal's base colours alone.

| Season | When (default) | What changes |
| --- | --- | --- |
| Christmas | 1 to 26 December | Red highlight, Santa hats on mug shots, sleigh bells on stamps, snow on the Home screen |
| Easter | Easter weekend | Lilac highlight, bunny ears on mug shots, egg confetti on awards |
| Heritage Day | 24 September | Gold highlight, braai smoke on the Mellon, a vuvuzela when a fine goes valid |
| Halloween | 31 October | Orange highlight, a glowing Graveyard, ghosts on buried fines |

- The admin picks the season by hand, or lets seasons switch on and off by date.
- Only one season is active at a time; with none active the app shows the plain animal theme.
- Seasons are data (colours, artwork, sound pack, date range), so new ones can be added without a release.
- Certificates generated during a season carry its decoration.

**Sound effects**

Every animation has a matching sound, so the effect lands the same way it looks.

| Moment | Sound |
| --- | --- |
| Picking a person or a fine | Soft tap |
| Fine issued | Ticket slap |
| Each second | Rubber stamp thud |
| Fine becomes valid | Gavel strike |
| The Mellon | Watermelon splat |
| The WTF amount changing | Slot-machine ticks |
| Fine buried | Church bell and a shovel of soil |
| Dispute opened | Record scratch |
| Dispute overturned | Paper tear |
| Payment confirmed | Coins dropping in a jar |
| Award revealed | Drum roll, then a cheer |
| New comment | Pop |

- Each animal theme has its own call for the fine-becomes-valid moment (a zebra bray, a lion roar, an elephant trumpet), and a season can swap in its own sound pack.
- Sounds are short (under two seconds), play only after the member has interacted with the app, and follow the phone's silent mode.
- The admin can turn sounds off for the team; each member can mute them for themselves.
- Sound files are preloaded and cached with the app so they play offline and in time with the animation.

## Non-functional requirements

| ID | Area | Requirement |
| --- | --- | --- |
| NFR-1 | PWA | Installable to the home screen on Android and iOS, with app icon, splash screen and standalone display |
| NFR-2 | PWA | App shell and last-seen data load offline; actions taken offline queue and sync on reconnect |
| NFR-3 | PWA | Web push notifications; on iOS these require the app to be installed to the home screen, so onboarding prompts for it |
| NFR-4 | Performance | First load under 3 seconds on a mid-range phone on mobile data; repeat loads under 1 second |
| NFR-5 | Performance | Feed updates in real time (a new fine or second appears within 2 seconds, no refresh) |
| NFR-6 | Responsive | Designed mobile-first for 360 px width and up; usable on desktop |
| NFR-7 | Security | All traffic over HTTPS; every seconding, voting and payment rule enforced on the server, never only in the client |
| NFR-8 | Security | Role checks on treasurer and admin actions; bank details editable by treasurer or admin only |
| NFR-9 | Privacy | Store the minimum personal data (name, phone number, mug shot photo, optional email); handle it in line with POPIA; members can be removed with their history anonymised |
| NFR-10 | Accessibility | WCAG 2.1 AA contrast, 44 px minimum touch targets, reduce-motion support, screen-reader labels on all actions |
| NFR-11 | Integrity | Amounts stored as integer cents; full audit trail of state changes |
| NFR-12 | Scale | Sized for one team of up to 50 members; cost should stay within free or near-free hosting tiers |

## Architecture and data model

Three parts: a PWA client, an API that owns every rule, and a database. Payments sit behind an interface so a provider can be plugged in later without touching the fine logic.

**Components**

| Component | Responsibility | Suggested option |
| --- | --- | --- |
| PWA client | Screens, animation, offline cache, push subscription | Angular with its service worker package, since the team already works in Angular |
| API | Fine state machine, seconding and voting rules, roles, audit | .NET minimal API |
| Real-time channel | Push feed updates to open clients | SignalR |
| Database | Members, fines, seconds, disputes, payments | Azure SQL or PostgreSQL |
| Auth | Sign-in and member identity | Phone number with a one-time PIN, sent through an SMS or WhatsApp provider |
| Scheduled jobs | Expire unseconded fines, close dispute votes, weekly recap | Timer-triggered function |
| Payment adapter | `IPaymentProvider`: manual EFT today, a provider later | Manual implementation first |

A lighter alternative is a hosted backend such as Supabase or Firebase, which covers auth, database, real-time and push with far less code. The trade-off is that business rules move into database policies and functions.

**Data model**

| Entity | Key fields |
| --- | --- |
| Member | id, name, phone, email (optional), mugShotUrl, offenderNumber, role, active |
| FineTier | id, name, amountCents, isMellon, active |
| Offence | id, tierId, label (preset reasons) |
| Fine | id, offenderId, issuerId, tierId, amountCents (snapshot), reason, evidenceUrl, state, createdAt, validatedAt, expiresAt |
| Second | fineId, memberId, createdAt (unique per fine and member) |
| Dispute | id, fineId, reason, evidenceUrl, openedAt, closesAt, outcome |
| DisputeVote | disputeId, memberId, vote (unique per dispute and member) |
| Payment | id, memberId, amountCents, reference, method, status, confirmedBy, confirmedAt |
| PaymentFine | paymentId, fineId (one payment can settle several fines) |
| AuditEvent | id, entity, entityId, action, actorId, at |
| Reaction | fineId, memberId, emoji |

## Release plan

The first release covers the full fine loop with manual payment; integrations come after the team is using it.

| Phase | Contents | Done when |
| --- | --- | --- |
| 1. Core loop, played fairly | Phone sign-in, team setup, rulebook and opt-in, issue with common fines and a mandatory reason, group fines, seconding, the Graveyard, feed, comments, fair-play limits, pause and report, manual payment, pot ledger, Zebra theme | The team can issue, second and pay fines from their phones, and anyone can step back or report |
| 2. Disputes and the meeting | Dispute flow and voting, fines meeting and countdown, payment reminders, push notifications, moderation tools and log | A fine can go from issued to paid or overturned in the app, and the first meeting runs from it |
| 3. Proof and personality | Photo and video proof, GIFs through Giphy, mug shots, The WTF, sound effects, the full animation set | A fine can carry proof and the app sounds and moves as designed |
| 4. Awards and themes | Awards, certificates and rewards, stats and leaderboards, Big Five themes, seasonal sub-themes | Awards are generated before a meeting and the admin can change the team theme |
| 5. Integrations | Payment provider with automatic confirmation, team chat posts, ledger export | A fine can be paid in the app and confirmed without the treasurer |

**Payments today**

- The Pay screen shows the account holder, bank, account number, branch code and a unique reference per member (for example `FINE-JAY`).
- The member pays by EFT in their own banking app, then taps *I've paid* and selects the fines covered.
- The treasurer checks the bank account and confirms. Rejected claims return to *Valid* with a note.

**Payments later**

- Candidate integrations are a payment link or QR provider, or a bank API that reads incoming transactions and matches them by reference. The choice is open.
- The payment adapter interface keeps this a contained change.

## Open questions

Several rules in this document are assumptions that the team should confirm before the build starts.

- [ ] Is the proposed dispute process (team vote, 48 hours, ties go to the offender) acceptable, and should any optional house rule be switched on?
- [ ] Are the 48-hour windows for seconding and for raising a dispute right?
- [ ] What is the pot spent on (team lunch, year-end function, charity), and who decides?
- [ ] Whose bank account receives the money, and who is treasurer?
- [ ] Is there a payment deadline, and what happens to overdue fines (reminder only, or an automatic late fine)?
- [ ] Are the proposed fair-play limits right (R100 a month per person, two fines a week from one issuer to the same person, one Mellon per issuer a month)?
- [ ] Which SMS or WhatsApp provider sends the invites and one-time PINs, and who pays for the messages?
- [ ] Does the team's manager or HR need to approve a fines kitty? Participation should be voluntary and kept off payroll.
- [ ] Which stack: the team's own Angular and .NET, or a hosted backend for speed?
- [ ] Which payment integration is preferred for the later phase?
- [ ] Decided: the app is called Oops. Fines can be counted as stripes, and the sign-in line is "Ops, I did it again".
