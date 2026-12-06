# Linked children and guardians (plan, 2026-12-06)

Some young people who want to serve have no email address or phone of their own yet. Their
guardian uses the hub and gets the emails for them. Sometimes the guardian is already on the team
(a leader whose son wants to join AV), sometimes not on the hub at all. Either way the child has
their own jobs, rota, checklists and learning, kept apart from the guardian's.

Built 2026-12-06 (REFERENCE.md "Linked children"). Decided by Nathan on 2026-12-06:

- Child emails go through a new Roster column (Sheet contract 1.12), not the hub alone.
- A guardian who is not on the team may sign in with guardian-only access.
- Acting for a child covers rota things only: no chat, no exams, none of the guardian's own powers.
- A guardian asks ("Add my child"), a leader OKs it.

## Words

- **Linked child**: a Roster person (their own row, their own rota name) who signs in through a
  guardian. Usually under 18 (the `minors` record), with no email of their own.
- **Guardian**: the adult who signs in for them. Either a Roster person (a team member) or an
  email address only (guardian-only access).
- **Looking at Sam's hub**: the guardian's session switched to the child. Always shown in a bar
  that says so, with "Back to my hub" (or nothing to go back to, for a guardian-only account).

## 1. The link (D1, app-owned)

Table `guardian_links` (new migration): `id`, `child` (rota name), `guardian_rota` (rota name or
`''`), `guardian_email` (lower-case, only when `guardian_rota` is `''`), `state` (`asked`,
`linked`, `ended`), `asked_by`, `asked_at`, `ok_by`, `ok_at`, `ended_by`, `ended_at`.
App-owned (survives the sync, backed up automatically), archive-style: ended, never deleted.
One live link per child and guardian pair (unique partial index); a child may have two guardians.

- `src/lib/server/guardians.ts` is the only module that touches the table (a spec scans for it).
- Audit rows carry ids only, never a name or an address.
- Under-18 rules unchanged: guardian details still come only from `getMinor`. The link stores who
  signs in, not the guardian contact on the under-18 record (that stays where it is).

### Asking and the OK

- **A team member** (`team.enter`) taps "Add my child" on My details. They give the child's first
  and last name and, if they want, the jobs the child is interested in. It stores an `asked` row
  and nothing else: no Roster row, no email, no Sheet write.
- **A guardian not on the team** comes in through `/try` like anyone else (the enquiry form gets a
  "This is for my child, who has no email of their own" tick and the child's first name). The
  leader's OK then creates the link with the enquiry's email as `guardian_email`.
- **Leaders** see one "Needs you" row per ask (`guardian`, new capability `guardians.manage`:
  coordinators and admins; `private` in `capability-words.ts`). The decision sheet:
  pick the child's Roster row (or "Add someone" through the existing `addRosterPerson`, no email),
  then OK or Not now. OK sets `linked`, writes the Roster's Guardian column (below) and asks the
  leader to mark the child under 18 and record consent if that is not done yet (a calm prompt,
  never a block).
- Ending a link: a leader on the child's person page, or the guardian from My details. Ended
  links stay for the record.
- At 18 (`sweepAdults`) a link is not cut off, but a "Needs you" row asks the leaders whether the
  person now has their own email (so a family is never locked out the morning of a birthday).

## 2. Sign-in and the switch

- `accessByEmail` also reads the live links for the address (`guardianOf(db, email)`): the
  guardian's Roster rota name if they have one, else the email itself. It returns the guardian's
  own access plus `children: string[]`.
- `accessFor` gains one branch: no Roster row, no grant, no team row, but live links means base
  role `guardian` (new, below `guest`): no Sundays of their own, no team role, lands on the first
  child's hub. Never a second sign-in rule outside `accessFor`.
- The sign-in email still goes only to an address the hub knows: `sendSignIn` already refuses an
  address that is not an On rota Roster email, so guardian-only addresses need the script to
  accept "a Guardian column address of an On rota row" too (contract 1.12, below). The sign-in
  form keeps saying the same thing for any address.
- The session gets one column, `acting_for` (a rota name, or null). Only a POST to
  `/my/acting` sets or clears it, and only for a name in the session's own live `children`.
- `viewer.ts` is the one place it bites: when `acting_for` is set and still a live link, the
  viewer's `rota`, `role`, `roles` and `myRoles` are the CHILD's (computed by `accessFor` from the
  child's Roster row, as if they had signed in), and `locals.actor` keeps the guardian's rota name
  or `guardian:<id>`. Every existing "the person is always `locals.rota`" rule then holds without
  change, and none of the guardian's own capabilities (a leader's above all) can reach the child's
  view.
- A new capability set `ACTING_ALLOWED` (in `capabilities.ts`) trims the child's roles while
  acting to rota things: Sundays, confirmations, can't make it, swaps, away dates, cover answers,
  checklists, reading guides and lessons, For you. Off while acting: every `chat.*`, the final
  exam and lesson checks (`courses` submit; reading still counts), profile editing beyond
  My details, practice scores, video review, social, shoot claims. A refused page reads "Sam can
  do this when they sign in themselves", never an error.
- Audit: every write made while acting stores the child as the person and the actor beside it
  (`audit.actor`, ids only), so leaders can tell "Pat (by guardian)" from Pat.
- Push: the guardian's device gets the child's pushes too, worded "Sam: ..." (only the child's
  first name, still the narrow `push-rules.ts` words). Quiet hours and the daily cap count per
  device owner.

### What the guardian sees

- A switcher in the account menu, the phone's "More" sheet and Settings: "My hub" and one row per
  child. One switcher, never a second menu.
- While acting: a bar under the top rail, "You're looking at Sam's hub" with the switch back. It
  never hides, scrolls with nothing and uses the existing tokens (no new colour: neutral, with an
  icon from `semantics.ts`).
- Home, This Sunday, My Sundays, the rota, checklists and the Academy show the child's own
  numbers. Leaders see the child as a normal volunteer everywhere; a line on the child's person
  page says "Signs in through a guardian".

## 3. Emails through the Sheet (contract 1.12)

- New Roster column T "Guardian": a rota name from the Roster, or an email address for a guardian
  who is not on the team. Found by header like the Creative columns; older snapshots omit it.
- The script sends a child's emails (reminders, swap and cover emails, the short emails) to
  Roster H when it is set, else to the Guardian column's address (the guardian's own H for a rota
  name). The subject and opening name the child ("Sam is on Sound this Sunday").
- `isEligible` stops needing an email when the Guardian column is set, so a child can be On rota
  with H blank.
- Written only through `setRosterField` field `guardian` (a leader's OK in the hub), with
  `expected`. Never a phone, never the under-18 record, never notes.
- The snapshot carries `guardian` per `people[]` row. Volunteers never see it; the full rota and
  the directory leave it out.
- `docs/sheet-contract.md` and `AV Rota/SHEET-CONTRACT.md` change together, plus the script push
  and a test with `SITE_ENQUIRY_TEST`-style redirect so no real family is emailed while testing.

## 4. Never cross

- A guardian sees only their own linked children, never anyone else's child, and never learns
  who else is under 18.
- Chat: never while acting. An under-18's DMs stay impossible whatever the link says.
- No new place shows a guardian's email or phone; leaders see "Signs in through a guardian" and
  the guardian's first name, the contact stays on the under-18 card.
- Placeholder names only in fixtures and tests. No real family in code, commits or the PR.

## Build order

1. Migration, `guardians.ts`, capability `guardians.manage`, the ask and the leaders' OK (no
   sign-in change yet). Specs: one live link, ended never deleted, ids-only audit.
2. `accessFor` branch, `acting_for`, `viewer.ts` swap, `ACTING_ALLOWED`, the bar and switcher.
   Specs: a leader acting for a child holds no leader capability; a refused POST cannot set a
   name that is not their child; chat 404s while acting.
3. Contract 1.12: Roster column T, `setRosterField guardian`, script emails and `sendSignIn`.
4. Enquiry tick for outside guardians; push wording; the 18th-birthday row.
5. Docs: REFERENCE.md "Linked children", DESIGN.md "Looking at a child's hub", SWITCH.md for the
   script push, CLAUDE.md rule.

## Built 2026-12-06: what differs from the plan

- Guardian-only access is a `guardianOnly` flag on role `guest` (no new `Role` value).
- The leaders' decision is a page (`/admin/people/children`) the Needs you row opens, not an in-place sheet.
- A Roster cell holds one guardian; further guardians live in the hub only. "Close this ask" ends an ask; closing the page is "Not now".
- `addRosterPerson` is sent with `guardian` and no `email` (the script side accepts it, `docs/sheet-contract.md` "Guardian").
- Push words (built 2026-12-06): a guardian's devices carry the child's pushable notices worded "<first name>: ..." (REFERENCE.md "Linked children"), under the guardian's quiet hours and daily cap.
- The 18th-birthday row (built 2026-12-06): a "Needs you" row per live link once the child's under-18 month has passed, with "Keep the link" or "End the link" on `/admin/people/children` (migration 0182). Nothing ends by itself.
- A child signs in themselves (built 2026-12-06, contract 1.13): "My guardian gets my emails" on the sign-in page, a synthetic per-link address, the one email to the guardian saying "Sam is signing in", the child's own session, "Sam's devices" with "Sign out everywhere", and a live link counts as under 18 for chat. REFERENCE.md "Signing in through a guardian".
