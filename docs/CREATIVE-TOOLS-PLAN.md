# Creative team tools plan (drafted 2026-12-04, not started)

Four pieces for the Photo and Video jobs, the Creative team's version of the Booth map
(`docs/BOOTH-MAP-PLAN.md`). Build parts 1 to 3 after Booth map slices 1 to 3 have merged:
shot spots reuse its drawing engine, and the kit bag touches Gear. Part 4 (field cards)
depends on none of it and can ship first.

Who: `shoots.read` (Creative members and leads, leaders, admins) reads all three; writes
as each part says. Never an AV-only volunteer, worship-only reader or church staff, the
same line as the shoot board and the social desk. First names only. Nothing goes to the
Sheet, nothing is emailed or pushed, archive never delete, audit rows hold ids only.

## 1. Shot spots (a "shots" map per room)

- Booth map slice 1 carries `gear_maps.kind` ('signal' | 'shots') and one live map per
  (room, kind). This adds the 'shots' kind: same viewer, editor, text version, offline
  saving and phone sheet.
- A box on a shots map is a **spot**, never a gear item: name ("Back left, wide of the
  chancel"), job (photo, video or both), lens and settings that work (short text), light
  notes, a "keep clear" note, and up to three sample pictures from the library.
- Sample pictures are library items only and only `isPublicReady` ones (release, approver,
  no under-18 hold), so a sample never shows someone the hub must not show. A spot with no
  sample draws `PhotoPlaceholder`'s panel.
- **Keep-clear areas** are a box type with a hatched fill and the word "Keep clear" plus a
  reason ("communion route", "children's corner: no pictures"). They name places, never
  people, and never say who is under 18.
- Lines on a shots map are optional "walk" paths between spots (no ports or tags).
- **Shoots use them:** a shoot gets optional spots (`shoot_spots`: shoot_id, box_id,
  archive-only), chosen by `shoots.manage`. The shoot page shows "Where to stand" with the
  map opened on those spots. A new volunteer claims, opens the map, walks there.
- **Event kinds:** spots can carry tags (baptism, communion, VBS, Christmas Eve, concert)
  and the viewer has "Spots for..." to light only those. The social desk's format shot
  lists stay the shot lists; a spot links to them, never copies them.
- Editing: `shoots.manage`. Volunteers get "Suggest a change" through Feedback, same as
  the Booth map ("this spot has a pillar in the way now").

## 2. Shoot pipeline (where is that shoot stuck?)

The path from camera to post already exists on four screens. This joins them, read only.

Steps per shoot, each worked out from existing rows (no new state):

1. **Shot**: the shoot's date has passed and it has live claims.
2. **Uploaded**: claims marked uploaded (`shoot_claims.uploaded_at`), or library items
   linked to the shoot.
3. **Details added**: linked library items not in "Needs details" (no draft, alt present).
4. **Released**: linked items `isPublicReady`, or held (a held picture shows "Held",
   neutral, never why or who).
5. **On the desk**: social posts with this `shoot_id` (made from "Ask for a shoot" or picked
   on the card), by state (idea, making, ready).
6. **Posted**: those posts' `posted_at`.

- **One schema addition:** `media.shoot_id` (optional). "Add many at once"
  (`BulkUpload.svelte`) gets "From which shoot?" (recent shoots, default the one the
  person claimed most recently); the media item edit form can set or change it. Older
  pictures stay unlinked, and step 2 then falls back to the claims' "uploaded" marks.
- **Where it shows:** a "Pipeline" view on the shoot board (`shoots.read`): one row per
  recent shoot, six step lamps with words and counts ("12 uploaded, 9 with details, 4
  released"), the furthest step reached, and what is waiting ("Waiting on releases").
  Lamps are word plus shape, never red, "Not yet" neutral, no who-did-what counts and no
  ranking of people.
- **Needs you:** for `shoots.manage` only, one row per shoot that has waited on the same
  step more than 7 days after the shoot date ("VBS pictures: 30 waiting for a release").
  Never pushed or emailed.
- Pure function `pipelineOf(shoot, claims, media, posts)` in `src/lib/shoot-pipeline.ts`
  with specs: no linked media, held pictures, a post with no shoot, an archived claim.
  One query per table with `IN (...)`, never a query per shoot.

## 3. Kit bag (who has the church camera?)

- Creative gear is already Gear with job `photo` or `video` (bodies, lenses, cards,
  batteries, gimbal, mics), with gear photos from Booth map slice 1.
- **Checkout:** `gear_loans` (id, gear_id, person, shoot_id optional, taken_at, due_on,
  returned_at, returned_by, note, archive-only). One open loan per item (unique partial
  index); taking is one guarded INSERT (keep a race test). The person is always
  `locals.rota`. "Take it" and "Bring it back" on the gear item page and, for a claimed
  shoot, "Take kit for this shoot" picks several items at once.
- Who: taking and returning need `shoots.read` plus `team.enter` for photo and video gear
  only; a leader (`gear.manage`) can mark anything returned. AV gear is never loaned here.
- **What people see:** on the gear item, "With Sam, back by Tue 9 Dec" (first name), and
  "In the cupboard" when free. The Gear list gets a "Kit out" strip for Creative items.
  Overdue is neutral words ("Due back Tuesday"), never red, never a nag; one For you item
  to the borrower the day after it is due (hub only, `push: false`).
- **My kit:** "What I have" on `/my/shoots`. A leader sees all open loans.
- Creative upgrades ("a second lens", "a wireless mic for interviews") use Booth map
  Plans unchanged; no new work.

## 4. Field cards (a recipe card for people who have never held a camera)

One card per job, Photo and Video: settings to copy, what to do on every shot, an "if this,
do that" fix list, the Sunday shot list, the room rules and a before and after checklist.
Instructions, never theory. Draft words: `docs/FIELD-CARDS.md`.

- **Content:** `documents` kind `field-card`, slug `photo` or `video`, with the code default
  in `src/lib/content/field-cards.ts` (from the draft). Shape: `glance` (settings rows
  `{set, to}`, steps, fix rows `{if, do}`) and `more` (titled sections of lines or ticks).
  A line in `content-registry.ts` (All content, `EditThis`); lists use `ListEditor`.
- **Who:** read with `shoots.read`; edit with a new `fieldcards.edit` (leaders, admins,
  `creative:lead`), with its `roles.spec.ts` row and `capability-words.ts` entry.
- **Where:** `/my/shoots/card/[job]`, no new nav item. Opened from the shoot page ("Before
  you go"), from This Sunday for a person holding the Photo or Video slot, and from the
  Academy Library. Never on public pages.
- **Glance first:** the `glance` part fits one phone screen (390 by 844, Standard text) with
  no scroll; Large text may scroll. `more` sits below in folds (`transition:expand`), shut
  by default. Big type for settings values; the fix list is a two-column table that stacks
  under 480px.
- **Offline:** add the two card paths to `isSavedPath` with a test (no contact details on
  them, so they are safe to keep).
- **Camera words:** a Hub setting `cameraMake` (canon, nikon, sony) fills the tokens
  `{shutterMode}`, `{trackingFocus}`, `{expComp}` and `{battery}`. It defaults to `canon`
  with the EOS R6 Mark II's words, the church camera (Nathan, 2026-12-04); the other makes
  stay for a second camera later. An
  optional dial picture comes from the media library (gear photos), never `static/`.
- **Being checked:** the card shows "Being checked" until a leader ticks
  `settings.checked.fieldcards`, as the desk trainer does, because the numbers need trying
  in the room first.
- **Ticks:** the before and after lists are checklist items stored per person and per
  shoot when opened from a claimed shoot (an app-owned `field_card_ticks`, archive-only),
  and not stored at all when opened from the Library. Never shown to anyone else.
- **Print:** a print stylesheet (`?print`) lays the glance part out as an A6 pocket card
  for the camera bag.
- **Rules it keeps:** the room rules name places and actions only, never people or who may
  not appear; "Nothing goes on your own phone" points to "Add many at once".
- Not in search, notices or push for now.

## Slices

1. Field cards: document kind, default words, `fieldcards.edit`, the card page, entry
   points, offline saving, camera words, Being checked, ticks, print. Ships first.
2. Shot spots map kind, spot fields, keep-clear boxes, samples, tags, viewer and editor.
3. Spots on shoots, "Where to stand", Suggest a change. The field card's room rules link to
   the shot map once it exists.
4. `media.shoot_id`, the BulkUpload picker, `pipelineOf`, the Pipeline view, the Needs you row.
5. Kit bag loans, gear page actions, Kit out strip, My kit, the due-back For you item.

Each slice: the repo gates, a 320px sweep, both themes, Standard and Large text, a tour
step for each new view, README and DESIGN.md updated in the same PR, placeholder spots,
shoots and kit in tests (never the real rooms, people or pictures).

## Design references

- Field cards: recipe and quick-reference cards (cooking app step cards, airline safety
  cards, camera makers' quick start sheets for the layout only, never their words); search
  the local UI library and Mobbin before building.

- Shot spots: the Booth map's references (Fly Delta and Woolworths indoor maps for the
  phone sheet) plus hiking and photo-spot apps that pin a spot with a sample picture and
  notes; take the pin-with-photo sheet, not a map product's look.
- Pipeline: delivery and order tracking step rows (a horizontal run of steps with the
  current one marked and a count under each); search Mobbin before building.
- Kit bag: library and equipment checkout patterns (item, who has it, due date, one
  button); search the local UI library and Mobbin before building.
