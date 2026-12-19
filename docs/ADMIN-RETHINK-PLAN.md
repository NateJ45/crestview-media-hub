# Admin rethink plan (2026-12-10)

Brief: rethink the leader pages (`src/routes/(admin)/admin/**`) the way Roles and access
was rethought in PR 731. Worked example: `people/roles/`, `AccessSelect.svelte`,
`server/access-set.ts`, DESIGN.md "Roles and access".

## The Roles pattern, as a checklist

1. Ask what a leader comes to do, then make that the page.
2. One list or board. No stacked cards of unrelated forms.
3. Change a thing where it sits: a select, menu or switch on the row or card.
4. Save at once, say so in a toast with Undo (never a Save bar for a single choice).
5. A phone opens the record in a `Sheet` of `SettingsGroup`s; the row shows a one-line summary.
6. No side form that adds to a different table. Adding is the header's one button.
7. Existing writers only, `requireCan` on every load and action, no new capability or table
   unless needed. Calm words, leader wording, no em-dashes.

## How the audit was scored

Evidence is structural (file size, count of `<form>`, `<Card>`, `<SettingsGroup>`, section
headings, whether the page is a thin wrapper over a shared component) plus the nav lede in
`admin-nav.ts`. It is a first pass: each destination PR starts by reading its pages properly
and may move a score. Use: H = a leader opens it most weeks, M = monthly, L = a few times a year.
Bolted-on: 3 = stacked cards or forms that add to other tables, many Save buttons;
2 = right shape, mixed controls; 1 = already a list with in-place edits.

## Inventory by destination

### People (13 pages) - start here

| Page                                          | Lines        | Use | Bolted                    | What a leader comes to do                            | Rethink                                                                                                                                |
| --------------------------------------------- | ------------ | --- | ------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `roster`                                      | 608          | H   | 2                         | find a person, change their status, services, limits | Keep the table; switch edits (On rota, gets email) become in-row selects/switches with toast and Undo; Edit sheet only for text fields |
| `people` (index)                              | 159          | H   | 1                         | find a person, open their profile                    | Merge with Roster as one People list (decision for Nathan below)                                                                       |
| `people/[name]`                               | 670          | H   | 3                         | see and change one person                            | Profile as sections of in-place controls, same `SettingsGroup`s as the Roles sheet                                                     |
| `enquiries`                                   | 197          | H   | 1                         | move a sign-up along a board                         | Already `StageBoard`; add a card menu for stage, owner                                                                                 |
| `new-people`, `first-sunday`                  | 21, 33       | M   | 1                         | see who is new, edit the pack                        | Fold First Sunday into New people as a view                                                                                            |
| `people/team`                                 | 152          | M   | 2                         | check who is on which team                           | Retire into Roles (it duplicates the team columns); keep the URL as a redirect                                                         |
| `people/under-18`, `safeguarding`, `children` | 111, 273, 16 | M   | 3 (safeguarding: 4 forms) | keep dates and links current                         | One "Care" list: a row per person, expiry and training as in-row date fields                                                           |
| `people/roles`                                | 534          | M   | done                      | -                                                    | Reference implementation                                                                                                               |

### Setup (9 pages)

| Page                                                                | Lines | Use | Bolted | Notes                                                                                                                                                                                                           |
| ------------------------------------------------------------------- | ----- | --- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `switches`                                                          | 177   | L   | 3      | Four `SettingsGroup`s; each switch should save on toggle with Undo, not collect on a page                                                                                                                       |
| `content/settings` (Hub settings)                                   | 804   | L   | 4      | ONE form, 11 groups, one big Save: the worst bolt-on. Becomes a searchable settings list: each row a switch/select/stepper that saves at once; groups as headed sections on desktop, a Sheet per group on phone |
| `setup` (Rota setup)                                                | 28    | L   | 2      | Side sheets already; make the service rows editable in place                                                                                                                                                    |
| `setup/integrations`, `setup/booth-code`, `gear`, `faults`, `panic` | small | L-M | 2      | Check each after Switches lands                                                                                                                                                                                 |
| `logs`                                                              | 222   | L   | 1      | Read-only list; filters only                                                                                                                                                                                    |

### Content (about 25 pages) - largest count, one pattern

`content/*` are 14 edit pages (each with 1 to 4 forms: terms, verses, staff, shoot-templates, shoot-reminders, minor-words, note, invites, privacy, links, jobs, order, brand, social) plus `news`, `pages`, `wiki`, `media`, `meetings`, `emails`.
Common shape today: a list on top and a "new" form below, plus a Save per item. Target: ONE `ContentList` shape for every list-of-items page (row = item, title and summary, inline edit via sheet on phone, switch for published/off, reorder with Move up/down, archive with Undo). `news`, `meetings`, `terms`, `verses`, `staff`, `shoot-templates`, `shoot-reminders` are the same list; do them with one shared component. `wiki` (422), `media` (448), `pages` (89 + 709 editor), `emails` (154 + 386) keep their editors but get list rows that act in place.

### Today (6 pages)

`admin` home (575 + 143 lines, 5 cards): already "Needs you" first. Keep the queue as the one lead; reduce the lower "How the team is doing" cards to a `KpiStrip` and links. `prep` (3 views), `live`, `recap`: thin; leave. Medium effort, high visibility, low risk.

### Schedule (9 pages)

`schedule` (shared ScheduleDesk), `draft` (339, 2 forms, 2 cards), `events` (503, 4 forms), `shoots`, `checklists` (174), `away`. `events` is the bolted one: a create form plus rows. Target: event list with in-row role pickers, same as the Roles select. `draft` and `schedule` share a desk already; leave unless time allows.

### Academy (7 pages)

`training` (237, table/board), `training/assigned`, `paths` (47 + 239), `courses` (313, 2 forms), `courses/review`. `courses` is a list with create form; join the Content list pattern.

### Insights (7 pages)

`report` (847, 14 cards, no forms): read-only, so "rethink" means fewer, better cards, not in-place edit. Lowest priority: no bolted forms. `health`, `search`, `chat`, `feedback` (15, thin), `stream`, `songs`, `licences`.

### Creative and Worship band (about 12 pages)

Mirrors of AV pages (`creative/*` reuse the AV components) so they follow the AV page for free. `worship/band` (576, 6 forms, 4 cards) and `band/people` (185, 5 forms) are bolted; do them after People and Schedule so the same components apply.

## Proposed order (one PR per destination)

1. **People**: biggest daily use, the Roles pattern applies directly (Roster in-row, one People list, profile sections, merge the Care pages). Adds `people/team` retirement.
2. **Setup**: Hub settings and Switches. Highest bolted-on score, low weekly use but the most embarrassing page; the "save on toggle with Undo" component is also reused by Content.
3. **Content**: build `ContentList` once, convert the 14 edit pages and News/Meetings.
4. **Today**: trim the home to the queue plus a KPI strip.
5. **Schedule** (events, draft, checklists, away), then **Academy** (courses, paths).
6. **Insights**: report and health consolidate; mostly deleting cards.
7. **Worship band and Creative** last, reusing the above.

Each PR: Mobbin and local UI catalogue picks named in the description, REFERENCE.md and
DESIGN.md updated in the same PR, every page in `scripts/ui-routes.mjs`.

## Walker gap to close (first PR touching each page)

Pages with no entry in `scripts/ui-routes.mjs` that I could find (verify against the list
at lines 111 to 121 before adding): away, checklists, content (index and 14 edit pages),
courses, courses/review, emails/history, events, first-sunday, gear/stickers, media,
new-people, pages, panic, paths, people/children, people/team, setup/booth-code, shoots,
switches, wiki, worship, worship/band/choir. Add them as part of each destination's PR so
`ui:walk` and `ui:a11y` cover what was rebuilt.

## Open decisions for Nathan

1. **Merge Roster and People into one list?** They overlap (Roster edits rota facts, People opens profiles). Recommended: yes, one People list with the Roster fields as columns.
2. **Hub settings: one Save, or save on every change?** Recommended: save on change with Undo, as Roles does; some settings (a number typed in a field) save on blur with a toast.
3. **Retire `people/team`** as a duplicate of Roles' team columns (keep a redirect)?
4. Is Insights `report` worth rebuilding, or left as a read-only page for now? **Taken (2026-12-10): rebuild lightly** (fewer, better cards).

## Shared pieces to build once

- `SettingRow` (label, help line, control, saved/undo wiring) for Hub settings and Switches.
- `ContentList` (rows with in-place switch, Move up/down, archive with Undo, Sheet edit on phone).
- A generic `saveWithUndo` helper if `AccessSelect`'s toast wiring is not already reusable (check
  first: it may only need lifting out of `AccessSelect.svelte`).

## Status

- 2026-12-10: People shipped (PR 733). Roster and People are one list at `/admin/people`; `/admin/roster` redirects. Decision 3 turned out wrong: `people/team` is the non-admin team leads' page (admins are already redirected to Roles), so it stays. Polish follow-up: services select width, one-line email with ellipsis, a dash for a blank Services on someone not on the rota.
- 2026-12-10: Setup shipped. Hub settings saves each setting on change with a toast and Undo (`?/set`, `src/lib/hub-setting-set.ts`); the form, Save sheet, note and editor bar are gone, and so is `content/ToggleRow`. Switches already saved on the press (search switches with Undo; phone notices keep their confirm because they reach phones), so it needed no change. Both pages are in `scripts/ui-routes.mjs`.
- 2026-12-10: Content, part 1. Reading the pages showed the plan's premise was out of date: `ContentList` already exists (the table template) and Team news and Meetings already use it, and terms, verses, staff, shoot templates and shoot reminders are each ONE draft-and-Publish document whose items sit in the shared `ListEditor` (rows, Move up and down, Archive with Restore). Those keep draft and Publish on purpose (readers see the published copy), so they are not turned into save-on-change. What was missing was acting on a row: News and Meetings rows now Archive and Bring back in place (`RowArchive`, toast with Undo, the item's own actions). Open for a later part: `ListEditor` rows could carry an in-row Off switch for terms, verses and staff, if Nathan wants items to go off without a publish.
- 2026-12-10: PR 739 shipped the row Archive without the `actions` column, so the button never drew (DataTable ignores the snippet without one). PR 740 added the column to News and Meetings and a render spec. Checked live in Chrome on News: Archive took the row out, Undo brought it back Live. Meetings has no rows to try, same code path. Lesson: a `ContentList` `actions` snippet needs a column of type `actions`.
- 2026-12-10: Today shipped. `/admin` keeps Needs you as the one lead (then Sign someone off, the lamps, Later Sundays and the side stack). The collapsible "How the team is doing" fold with four cards (coverage strip, coverage by job, training by job, sign-ins) is now one `KpiStrip` of four figures that each link to their page (Schedule, People, Rota health, Training); `CoverageStrip` and `SignInCard` are deleted. `prep`, `live` and `recap` were left alone (nothing bolted on). `/admin` was already in `scripts/ui-routes.mjs`.
- 2026-12-10: Academy shipped. Courses was already a list with the header button and a Sheet; its rows now Archive and Bring back in place (`RowArchive`, toast with Undo, the course editor's own actions). Training cells save the moment a level is picked, with a toast and Undo (`EditCell autosave`; the Save button stays only for a refusal). Paths, Assigned learning and Question review were already list-shaped with nothing bolted on, so they are left alone. Courses, Question review and Paths are in `scripts/ui-routes.mjs`.
- 2026-12-10: Schedule, part 1. `/admin/events` was already one list with a header Add button and sheets, so the work was the writes: crew (Put someone in, Take off), Publish and Archive now save on the press with a toast and Undo (`events-crew-client.ts`, the page's existing actions; `?/assign` now returns the new place id so Undo can take it back), and each row carries a role picker for its first two open roles. The add and edit sheet keeps its Save. `draft`, `checklists` and `away` were read and left: checklists is a table with the editor on the row, away is one component, and draft's copy-into-Schedule is a deliberate confirm. Left for later: stale "from the Sheet" wording (checklists state, Away check) now that the Sheet is retired. `events`, `checklists` and `away` joined `scripts/ui-routes.mjs`.
- 2026-12-10: Insights shipped. Decision 4 taken: report rebuilt lightly. It already had a KpiStrip; people and training cards merged into one, and each figure card links to where it lives. The other six pages have no forms and no bolted-on cards, so were left alone.
- 2026-12-10: Worship band and Creative shipped, the last step. Band Schedule seats are row selects (level and warning words in the option), band People is one list with an Edit sheet and in-row Most a month, Creative People is the same list shape; all save on the press with a toast and Undo (`band-client.ts`). Creative schedule, health, emails and enquiries already followed the AV pages and were left alone; band Setup and Choir were rebuilt earlier. **The whole plan is done.**
