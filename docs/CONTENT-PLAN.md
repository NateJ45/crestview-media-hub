# Content plan: coordinators change the words, not developers

Status: plan, waiting for Nathan's yes (2026-12-01). Nothing here is built yet.

## The problem

Too much of what the team reads still needs a developer to change. Replacing one coordinator
took a 13-file code change (`992dfaa`), even though the Sheet's Setup C10 already had the new
name. The aim: anyone with the right role (coordinator, editor, worship leader for their own
area) changes words, lists, links and documents in the hub, and a developer is needed only for
new features.

## The decision: extend the admin, no CMS

The hub already is a content system: `documents` gives every kind drafts, publish, revisions,
restore, archive and "who changed it", the shared editor and `EditorFrame` give one way of
editing, and `CAPABILITIES` says who may do what. A separate CMS would add a second login and
a second permission model, keep content outside the privacy rules (minors, contacts, own
numbers only), and still need a developer for every new kind of content. So: move the
remaining content into `documents`, and make editing easy to find.

The line, as in Planning Center and similar tools: **content** is editable (words, lists,
links, files, times, flags); **structure** stays in code (screens, rules, how things behave).

## Already editable (no work)

Public pages, guides, checklists, learning paths, courses, email words, team news, panic cards,
the First Sunday pack, the document library, pictures, meetings, gear, glossary terms (2026-12-02,
`/admin/content/terms`). Service times, swap date
and specials are in the Sheet's Setup tab, which coordinators already edit.

## Rules for everything below

- One `documents` kind per thing, following DESIGN.md "How to add a new editable thing". No
  new tables unless it is truly not a document.
- **Code defaults stay** as the fallback (the `loadPage` pattern): an unsaved or invalid
  document never empties a screen. Fixture mode keeps working.
- Validation on the server, problems shown beside the field (`fieldProblems`), limits on
  length, links only `/`, `#`, `https://`, `http://`, `mailto:`.
- Each screen uses `EditorFrame`: Status, Who sees it, "What did you change?", history with
  Restore. Archive, never delete.
- A capability per kind in `CAPABILITIES` with a row in `roles.spec.ts`; never a role name.
- Plain words on every field (a one-line hint), usable on a phone, in Large text and both
  themes. No Markdown needed for anything except guide bodies.
- Readers that used a sync constant get the value through load data. Search indexers re-read
  the published copy, and `INDEX_VERSION` goes up where a row shape changes.
- Placeholder content only in tests and fixtures.

## Phase 1: find it, and the small settings (one PR)

1. **Coordinator names from the Sheet.** Public copy, the Churchfront guide and the Try form
   read Setup C10 through `splitCoordinators` (D1 mirror), with `coordinators` in
   `content/involved.ts` kept only as the fixture fallback. Block copy gets a `{coordinators}`
   token like `{streamTimes}`. Next time a coordinator changes, only the Sheet changes.
2. **Hub settings** (kind `settings`, slug `hub`, meta only): the join, training and problem
   form links (now `team.ts`), and the "Being checked" marks for the desk, slides and stream
   trainers and the usual order (now `TRAINER_CHECKED` and `orderChecked`). One plain form at
   `/admin/content/settings`; Save publishes at once (a setting has no draft), with the note
   and history. `getHubSettings(db)` merges the published meta over the code defaults; the root
   layout returns it. Capability `settings.edit` (coordinators, editors, admins) covers the
   trainer marks too.
3. **All content** (`/admin/content`): one list of everything editable, grouped by where
   people see it (Public site, Sundays in the booth, Academy, Emails, Settings). Each row: the
   plain name, one line on what it is, last edited by and when, "Unpublished changes" if any,
   and Edit. Rows the reader cannot edit are hidden. It reads one registry,
   `src/lib/content-registry.ts` (name, hint, admin URL, capability, how to read its status),
   which later kinds add a line to.
4. **"Edit this" on the thing itself**: a small `EditThis` link (pencil and the word "Edit"),
   shown only to people who may edit it, on guides, checklists, courses, learning paths, panic
   cards, team news, the First Sunday pack, the trainers (to Settings) and, for signed-in
   editors, the public pages (in the `TopLine` corner beside "Back to the hub", never a second
   lead element). It takes its URL and capability from the same registry.
5. **"Suggest a fix"** for what stays in code: on the trainers, practice drills and tours, a
   link that opens the Feedback form with the page filled in (`feedback.path` exists). The
   request lands on `/admin/feedback` instead of in a chat with a developer.

6. **`ListEditor`** (shared, in `src/lib/editor` or `components/content`): add, edit, move up
   and down by buttons, archive an item; typed fields per item; used by phase 2's links and
   order of service. Built and tested here so phase 2 can run in parallel.

Navigation: "Site and news" becomes **Content** with tabs All content, Public pages, Pictures,
Team news, Email words (five at most). First Sunday needs a new home (question 1).

## Phase 2: the lists (three PRs, any order)

1. **Training links (built 2026-12-01: `/admin/content/links`, four lists, `training.edit`)** (kind `links`, one document per list: the Learn lists in
   `content/learn.ts`, the "Brush up" lists in `content/brush-up.ts`, the Churchfront picks in
   `content/churchfront.ts`). Items: title, link, one-line note, job. Edited with a new shared
   `ListEditor` (add, move up and down by buttons, archive an item; no drag needed, WCAG 2.5.7).
   Capability `training.edit`.
2. **Job wording** (built 2026-12-01; kind `job`, slug = job key): description, time, "when", "what you
   need", button words, "why" and "learn". The key, name, colour, icon, team and photo stay in code
   (`hub.ts`, `semantics.ts`). The published document beats the job text inside a page's `jobCards`
   blocks, field by field (`loadPage`). Academy job pages and search show none of these words, so
   nothing else reads them. Capability `pages.edit`.
3. **The usual order of service** (built 2026-12-01: `/admin/content/order`, `order.edit`) (kind `order`, slug per service): items with a kind and cues,
   edited with `ListEditor`. Items get permanent ids on save (the checklist `assignStepIds`
   rule), because a live run names the item it is leaving: a live run keeps the order it
   started with, and an edit applies from the next run. Readers (`cue-grid`, `live-plan`,
   `team-order`, `OrderSheet`, search) move from the import to load data. The weekly Word and
   PDF orders still win over the usual order, as now. Capability: question 2.

## Phase 3: many pictures at once (one PR)

Drop or pick many files in `/admin/media`; they upload one after another with a progress line
each, then wait in a "Needs details" filter for alt text, the release tick and who approved it.
Nothing reaches a public page until `isPublicReady`, as now. This retires
`creative-media-import.mjs` for everyday shoots.

## Stays in code, and why

| What                                                    | Why                                                                          |
| ------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Screen headings, help text and empty states (113 pages) | Interface, rarely changes, a wrong edit breaks layouts. Use "Suggest a fix". |
| Tours                                                   | Tied to elements and their version numbers.                                  |
| Badges, XP, thanks reasons                              | The rules are code; names would drift from what they test.                   |
| Practice drills and trainer control maps                | Tied to control ids and picture positions. Words get "Suggest a fix".        |
| Menus, icons, colours                                   | The design system.                                                           |
| Desk renders and 3D model                               | Made in Blender, imported by script.                                         |
| First load of guides and courses                        | One-off seed scripts; everything after is in-app.                            |

## Nathan's answers (2026-12-01)

1. First Sunday goes under **People**. People already has five tabs, so it is reached from New
   people (and All content) with People lit in the sidebar, not a sixth tab.
2. The usual order of service: **coordinators and the worship leader** (`worshipLead`).
3. The trainer "Being checked" marks: **every coordinator** (one capability, `settings.edit`;
   no separate `settings.check`).
4. **Editors** (the `editor` grant) see All content and may edit everything on it that is not
   people data: settings, training links, job wording, the order of service.

Approved: all three phases, built in parallel sessions (2026-12-01).

## Done means

Each phase: gates green, DESIGN.md "How to add a new editable thing" and docs/REFERENCE.md updated, the
CLAUDE.md lines that say "dev changes X" corrected, a 320px and Large text check, and the
vault note updated.
