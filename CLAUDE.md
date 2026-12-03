# Crestview Media hub: rules for Claude

Volunteer work for Crestview Presbyterian Church (Nathan runs its Media Team).
Session guide and business context: `_vault/clients/crestview-church.md` at the
Projects root (read `## Current state` only). Roadmap:
`../crestview-church/AV Rota/TEAM-SITE-PLAN.md`. Rota rules (the Sheet, the Apps
Script, what may never be written): `../crestview-church/AV Rota/CLAUDE.md`.

## Gates (run each as its own command, read the output, then push)

```sh
npm run lint
npm run check
npm test
npm run build
npm run ui:budget
npm run ui:space -- --url http://127.0.0.1:5393   # public spacing, after public UI changes (local preview)
```

Sidecar: `npm run check:realtime` and `npm run types:check:realtime`.

Deploy: `npm run deploy:realtime` (when `workers/realtime` changed), then
`npm run build` from the current `main`, then `npx wrangler deploy`, then open the live URL and
check it yourself. `wrangler deploy` does not build: it ships whatever `.svelte-kit` holds, so a
build made before merging `main` would roll back other people's work.

## Hard rules

- **Public-safe repo.** Placeholder names (Sam, Pat, Jordan...) instead of real volunteers. No emails, phone numbers, away dates or full names of volunteers in code, fixtures or commits. Coordinators' first names are fine.
- **The Google Sheet is the master** for the rota. This app reads a synced copy; any write-back goes through the existing forms (v1) or an Apps Script `doPost` (v2), never straight into Sheet cells a feature owns.
- **Audience 14 to 50, phone first** (Nathan, 2026-11-22; replaces the 60 to 80 rules). 16px body, 14px secondary, 13px (`--t-xs`) for table meta and chips only; controls 40px, 44px under `pointer: coarse`; table rows 44px, `ListRow` 48px. Always AA contrast, visible focus, reduced motion, colour beside a label, keyboard reachable. Icon-only buttons need a label (`IconButton`: aria-label plus tooltip); hover actions also show on focus and touch; drag needs a button or menu alternative (WCAG 2.2, 2.5.7). The "Large" text size (`data-text="large"`: 18px, 52px, 56px) must keep working: read the density tokens, never hard-code those sizes.
- **Full motion** (Nathan, 2026-11-21): hover and press states, page, section and element transitions, phone as rich as desktop, per the motion system in `docs/DESIGN.md`. Fast (UI under about 250ms), no layout shift, and `prefers-reduced-motion` gets fades or nothing. Nothing snaps (2026-12-02): toggled blocks use `transition:expand`, messages `in:rise`, theme and text size `softSwap`, scrolling glides; controls never hop between rows when a choice changes their width (`SlimHeader stackEnd`, changing items last). DESIGN.md "Shared elements, reveal and things appearing".
- **Design references before designing anything** (Nathan, 2026-11-21): search the local UI reference library first (the ui-catalogue clone in the G: library, `03 Projects/_UI-Reference`: filter its `data/*.jsonl`, never run its scripts), then look at Mobbin (mobbin.com, signed in on a free account in Nathan's Chrome: browse only, never upgrade), Details (details.so/inspo, the Details MCP), pixlpin.com and anything else useful in his Chrome. Take patterns from several sources, never a clone of one product, and record the picks in the PR or the session note.
- **Design system: `docs/DESIGN.md`** (tokens, frame, components, page templates, do and don't). Read it before any UI work. Build pages from `src/lib/components/ui/` (`PageHeader`, `Card`, `Button`, `Field`...) and the tokens in `src/app.css`; change DESIGN.md in the same commit.
- **Public pages are one landing page, not a dashboard** (2026-11-28): home plus `/creative`, `/watch`, `/learn`, `/try` and sign in; the old `/jobs`, `/sunday`, `/get-involved` and `/team` are 308s (`moved.ts`) to home's block ids or `/sign-in`: keep the ids. Two corners over the page (`TopLine`), the `Dock` holds Jobs, Path, Sunday and Join, grows into the menu of other pages, the quiet `Closing` footer repeats neither. "Team sign in" is in the corner at every width and never hides. Any `/try` link opens `TryDialog`. One lead element per screen; signed-in people see "Back to the hub" instead (`site/hub-return.ts`: the hub page they came from, else their workspace home). Spacing: only the `--pub-*` tokens, never a hand-written gap. `docs/DESIGN.md` "Public shell" and "Spacing system and the spacing audit".
- **Dashboard feel, edge to edge, in the signed-in areas** (`/my`, `/admin`; benchmark Monarch Money): from 1024px a navy sidebar and the page as an inset rounded panel whose cards fill the width with one `--gutter` (12 to 20px). Dashboards use the 12-column `.dash` grid of headed `Card`s and the chart components; dense through layout, never small text. Below 1024px: navy header, bottom tab bar. Edge to edge is for tables, grids and dashboards; forms, detail and reading pages get a measure (2026-11-22).
- **One navigation** (2026-11-22, `docs/REDESIGN.md`): a workspace-aware sidebar (My Sundays or Coordinators) and a phone bar of three places plus "More" (a `Sheet`). Views of one thing are `ui/Tabs`, defined once in `src/lib/admin-nav.ts` (a `cap` per tab) or, for the Academy, `academyTabs` (`src/lib/team.ts`), which from 1024px, on Academy pages, open as sub-rows under the Academy item in the sidebar instead of a tab strip (2026-12-02, DESIGN.md "Frame"). **Team and worship nav is three areas, Schedule, Academy, Team** (`NAV_SECTIONS`, `teamWorkspace`, `worshipWorkspace`): anything about learning goes in the Academy (`/my/learn`, guides at `/wiki`), never on My Sundays; a page with no item of its own goes in an item's `also`. Coordinator destinations (2026-11-28, Site and news became Content on 2026-12-01): Today, Schedule, People, Academy, Content, Insights, Setup; a new admin page goes in exactly one, as a tab or in the group's `also` list (pages that light the destination but are not tabs: First Sunday under People, Hub settings under Content), at most five tabs, and the first three are the phone bar (wave two: Insights is Report, Rota health, Feedback, Search, Logs; Setup is Rota setup, Switches, Gear, Faults, Help cards, split 2026-12-02 so the Sheet facts and the hub switches are separate tabs; Today is Overview, Live runs, Recap, and Church overview shows as a tab only to people who cannot `rota.read`, via `hideFrom` in `admin-nav.ts`). `/admin` leads with "Needs you" (`src/lib/admin-queue.ts`): new work waiting on a coordinator gets a row there. Never add a second menu or a pill strip inside a page. **Team focus** (2026-12-02, hub setting `teamFocus`, off): `teams` on a nav item in `team.ts` only moves it between the sidebar/phone bar and "Other teams" (`focusNav`, `src/lib/team-focus.ts`, used by `Sidebar` and `HubNav`); `cap` still decides existence and nothing is ever removed; "Show everything" (`nav_prefs`, per person, never localStorage) puts everything back. DESIGN.md "Nav focus and Other teams". A record's siblings may sit beside it in `ui/ListPane` (records only, never page links; DESIGN.md "List pane"). The rota sync state lives in the top rail (`SyncState`). The top rail (`TopRail`, `src/lib/top-rail.ts`) is a utility bar only: status and quick actions, never links that duplicate the sidebar or phone bar.
- **Icons, colour and state changes** (2026-11-29): take icon, hue and word from `src/lib/semantics.ts` (never pick them in a page), and let shared components and `src/lib/motion.ts` animate state changes. DESIGN.md "Icons and semantics", "Colour" and "State transitions".
- **Console feel** (2026-11-29): the signed-in team area is an original broadcast-console look (station lamps, the rail's service clock, readouts, gauges, a press sweep), never a copy of any film or TV interface. Lamps always carry a word, only live things pulse, "Not yet" is never red, sounds are off by default, every animation honours reduced motion, and GSAP stays out of it. Console pages share one tile (`CueTile`: dark face, saturated label bar with icon and word) in the order page's cue grid and This Sunday's boards, fill the window height without page scroll on desktop, and move state with the motion tokens only; DESIGN.md "Console feel" and "Cue grid and station tiles".
- **One overlay at a time** (2026-11-30, `src/lib/overlay-rules.ts`): a toast, a tour step, a tour invitation and a moment (level, badge, thanks) are never on screen together; new overlays claim a place in `overlays` (`overlays.svelte.ts`) instead of checking the others, and a moment draws only inside `MomentDock`. Card headers keep title, figure and action on one line. DESIGN.md "One overlay at a time".
- **Page aside** (2026-11-29): reading pages put page-only info and actions in `ui/PageAside` (never navigation, never an action twice: header copies take `pa-folded-only`); dashboards use the width and get no aside. Charts show a number and a word beside colour, have a text version and keyboard focus, and a volunteer sees only their own numbers. DESIGN.md "Page aside and interactive charts".
- **Content is editable in the hub** (2026-12-01, `docs/CONTENT-PLAN.md`): words, lists, links, files and flags live in `documents`, structure in code. A new editable thing gets a line in `src/lib/content-registry.ts` (All content, `EditThis`), keeps a code default, and lists use `ListEditor`; DESIGN.md "How to add a new editable thing". Training links (Learn guides, Creative lessons, Brush up, Churchfront picks) are `links` documents (`training.edit`, `src/lib/training-links.ts`, readers use `linksOf(page.data)`; the code lists in `content/learn.ts`, `brush-up.ts` and `churchfront.ts` are only defaults, so never read them directly in a screen). Form links and "Being checked" marks are Hub settings (`page.data.settings`), coordinator names come from Setup C10 (`page.data.coordinators`, `{coordinators}` token): never a constant or a name in copy.
- **Job wording** (2026-12-01): job words (what it is, time, when, need, button, why, learn) are `documents` kind `job` (slug = job key, `/admin/content/jobs`, `pages.edit`) and win over the same job's text in page blocks (`withJobWording` in `loadPage`); key, name, colour, icon, team and photo stay in code; `content/jobs.ts` text is the default.
- **No placeholders live**: a slot with no approved photo gets `PhotoPlaceholder`'s drawn panel (job colour, icon, no text). Never "photo to come" wording.
- **Sign-up form** (`/try`, `TryForm`): stores an enquiry in D1 (`enquiries`), limited per sender and per day, with a trap field; coordinators read it on `/admin` and move it across the `/admin/enquiries` board (`stage`: new, contacted, tried, joined, closed; any to any, `moveEnquiry`, `enquiries.read`, audited; a move emails nobody, nothing is deleted). Then, in the background (`waitUntil`, `src/lib/server/enquiry-notify.ts`), the Sheet's script emails the three coordinators (contract action `notifyEnquiry`); the row records `sent` or `failed` and `/admin` says "Coordinators emailed" or "Email not sent". The visitor never waits on it, and only a newly stored row can cause an email. Never put real enquiries in fixtures or tests. To test the email live, set the Script property `SITE_ENQUIRY_TEST` = `yes` first (it then goes to Nathan only) and delete it after: never send Josh or Leslie a test (and never email Jess about the rota at all: she is Media head, not a coordinator, since 2026-12-01).
- **Photos**: only ones Jess has approved with releases in hand. The six in `static/photos` and `src/lib/content/photos.ts` are served from the media library (same ids); the static copies are only the fallback. The job photos show worship, not the booth: never caption them as the team at work. Lazy loading does not fire inside the get-involved accordion, so photos there use `loading="eager"`.
- **Media library** (`/admin/media`, README "Media library"): new pictures and videos (MP4, H.264, 20 MB) go in through it (R2 `MEDIA`, `media.ts`), never into `static/photos`. Public pages may show only `isPublicReady` items (release ticked plus who approved it); a block gets a video only via `resolveVideo` (null = use the stills), never a photo slot. Never put real photos or footage in tests or fixtures (`mp4.testutil.ts` makes placeholders). Every upload path strips location first (`strip-location.ts`, in `createMedia`, `createVideo`, `setPoster` and the import scripts): keep it there and its test. Everyday shoots go in through "Add many at once" (`src/lib/components/content/BulkUpload.svelte`, one at a time, `draft` uploads that wait in the Needs details filter; README "Media library"), not the import script.
- **Colour carries meaning, always beside a label**: job colours and service colours come from the tokens in `src/app.css`; never hard-code new hues. Red and green are status only (`StatusLamp`: Live, Next), driven by the clock in `src/lib/service-status.ts`; AV jobs keep to teal, blue, violet and plum, and the Creative team (Photo, Video) has olive ochre and coral (DESIGN.md "Colour"); never use either for state.
- **Imports** use the `#lib/...` alias (SvelteKit 3 dropped `$lib`); a `.ts` module is imported as `#lib/.../name.js`.
- After `wrangler.jsonc` changes, delete `.svelte-kit`, run `npm run gen` and commit `worker-configuration.d.ts` (sidecar: `npm run gen:realtime`). CI runs `npm run types:check` before building; the file comes out different if build output already exists.
- Check UI changes at 320 to 400px wide (no horizontal scroll), in both themes (Appearance toggle; DESIGN.md "Theme") and in Standard and Large text. New dark styles use the shared switch, never a bare `prefers-color-scheme`. No em-dashes in user-facing copy.

## Public pages from blocks (built 2026-11-22)

- GSAP (pinned, with ScrollTrigger and SplitText) is the motion engine for the PUBLIC pages only: load it through `loadMotion()` (`components/public/gsap.ts`) inside `onMount` or an action, work in `gsap.matchMedia()`, revert on destroy, never import it from the signed-in areas. Staged layouts come from CSS on `html.js:not(.calm)` (set in `app.html`), never at mount. DESIGN.md "Motion".
- The 5 public pages render from `PageMeta` blocks (`src/lib/blocks`, renderers in `src/lib/components/blocks`), loaded only through `loadPage(db, slug)` (`src/lib/server/public-pages.ts`): the published `documents` row (kind `page`, whole `PageMeta` in `meta`) if a person has published it and it is valid, else the code default in `src/lib/content/pages`. Never render an empty page. DESIGN.md "Public pages and blocks" and "How to add a block".
- Blocks are plain data: no markup or CSS, photos as `media:<id>`, inline copy via `InlineText` (never `{@html}`), live values as blocks or tokens (`{streamTimes}`), never frozen words. A new type needs a registry entry and a test. Links only `/...`, `#...`, `https://`, `http://`, `mailto:`. A copy no person has touched (by `document_revisions`, never by `published_by`) counts as absent. Seeding is the `/admin/pages` action, never a script; it refreshes untouched copies and never overwrites a page a person has edited.
- **Creative team** (`/creative`, `gallery` block, built 2026-11-23): its pictures and clips are `media:creative-*`, library only, imported with `scripts/creative-media-import.mjs <manifest>` (the manifest and files stay outside the repo; never `--remote` without Nathan's say-so). Captions never name a person, children's full names never appear anywhere, and a slot with no ready picture draws the panel. DESIGN.md "Gallery block and the Creative page".

## The switch and the address

- The switch (prepared 2026-11-21; hub forms and the short emails ON since 2026-12-02): `docs/SWITCH.md` is the checklist for turning on the short emails and hub forms; `docs/OWNERSHIP.md` (accounts and secrets by name) and `docs/ROTA-MASTER-PLAN.md` (plan only). Update SWITCH.md when a switch changes.
- One address setting, `PUBLIC_ORIGIN` (wrangler `vars`, plus `EXTRA_ORIGINS`, `REALTIME_URL`), via `src/lib/server/origin.ts`. Never hard-code the `workers.dev` address in code; move steps are in `docs/DOMAIN.md`. Page titles and share tags go through `Seo.svelte`.

## Roster and Setup from the hub (built 2026-12-02, contract 1.8)

- Coordinators change the Roster and a few Setup cells without opening the Sheet: `/admin/roster` ("Add someone", and Edit per person: On rota status, last Sunday, email, services, most a month) and `/admin/setup` (service names and times, the swap date, "Add a special service"). Capabilities `roster.edit` and `setup.edit` (coordinators and admins, never editors, church staff or worship roles). README "Roster and Setup edits".
- It is the Sheet's script that writes (`setRosterField`, `addRosterPerson`, `setSetupValue`, `addSpecialService`, `server/roster-setup.ts`), each with `expected`, never D1. **Never send** a phone, the Roster notes, Setup C9, C10 (coordinators: who may sign in) or C12 (extra recipients: who gets coordinator emails): those stay Sheet-only, and the script refuses them too. The person is always `locals.rota`.
- Nothing writes on a keystroke: one Save per sheet, only changed fields are sent, a stale or refused answer shows beside its field and "Save again" expects what the Sheet holds now. The audit log never keeps an email address or a full name. Tests use placeholder names only.

## Rota sync (built 2026-11-21)

- Contract: `docs/sheet-contract.md` (copy in `AV Rota/SHEET-CONTRACT.md`; change both and bump `contract`). README "Rota sync" has the flow.
- Photo and Video (contract 1.7) are OPTIONAL whole-Sunday slots: older snapshots lack them, so read `slots.photo` as possibly undefined, never as a gap (use `SERVICE_SLOT_KEYS` for needed and open), and send `setTraining` for them only when `meta.trainingJobs` lists them. README "Photo and Video".
- D1 is a mirror: each sync replaces it from the Sheet. Only the app-owned tables (list in README "Rota sync"; for example `checklist_ticks`, `confirmations`, `audit`, `usage_counts`, `daily_stats`, `slot_offers`, `enquiries`, `media*`, `wiki_*`) survive it. `usage_counts` is feature counters, never who; `daily_stats` is counts only (written by the 5-minute pull via `stats.ts`): never put a name in either. Rota data reaches D1 only via `upsertSnapshot`; changes go to the Sheet with `callAction`.
- Backups (`docs/BACKUPS.md`): a new app-owned table is backed up automatically; a new mirror table goes in `MIRROR_TABLES` (`src/lib/backup-format.ts`), which the sync also reads. Never commit a backup file.
- Bindings: `import { env, waitUntil } from 'cloudflare:workers'` (SvelteKit 3 has no `platform`). Secret types live in `src/app.d.ts`.
- POSTs from other machines must be `application/json`: SvelteKit forbids cross-site text/plain or untyped POSTs. `trustedOrigins: ['*']` is not the fix.
- Public endpoints never write to D1 before the caller is verified.
- `SHEET_URL` unset = fixture mode (`fixtures/snapshot.json`, placeholder names).
- Tests use `src/lib/server/d1-sqlite.testutil.ts` (node:sqlite running the real migrations), not a Workers test pool.

## Finding cover and "I'll be there" (built 2026-11-21 and 22)

- "I can do this" (/my, open jobs you are Trained for, next 8 weeks) is a D1 offer only; a coordinator's "Put them in" on `/admin` goes through `fillOpenSlot` (setSlot, `expected ''`), never the volunteer. "Your year" shows only the person's own numbers, never red.
- "I can't make it" lists who could cover first; coordinators "Ask <name>" on `/admin`; the person answers on `/my` (`src/lib/server/requests.ts`, `declines` and `slot_requests`, README "Finding cover"). In-app only: no email or text (SWITCH.md says how the Wednesday email would carry it later).
- A yes fills the slot ONLY through `setSlot` with `expected ''` and `by` = the coordinator who asked; keep the claim (`answering`), the one-open-ask unique index and the 48-hour expiry, and their tests. A Sheet-accepted yes also stores "I'll be there" for that slot (`storeConfirmation`). The cover list is one component, `CoverPicker` (`/my` and `/go/cant`). Never test with a real "I can't make it" (it emails the coordinators).
- "I'll be there" is D1 only (`confirmations`, `src/lib/server/confirmations.ts`): nothing goes to the Sheet and no email is sent. A yes counts only while the stored slots equal the person's slots on that row (`isConfirmed`); the person is always `locals.rota`, never a form field. "Not yet" is a calm neutral state, never red: a blank answer is not a no.
- **"I'm here"** (2026-11-30, off unless the Worker secret `ARRIVALS` is exactly `on`; `arrivalsOn`, `src/lib/arrivals.ts`; SWITCH.md): a booth check-in in D1 only (`arrivals`, `src/lib/server/arrivals.ts`), no Sheet write, no email. Person is `locals.rota`, date is the church's today, window and slot re-checked on the server; one live row per person per date, undo marks `undone_at`. It is ONE "I'm here" tap with the station's pre-flight "here" (`imHere` and `stationTap` in `arrivals.ts`; undo clears both; with the switch off only the station part exists); never reword it to "I've arrived".
- Off means a 404 on `/my/here` and `/admin/setup/booth-code` and no button anywhere (`requireArrivalsOn`). A GET (the QR link) never records; only the POST does. Coordinators see names (`rota.read`); `daily_stats.arrivals` holds two counts. "Not here yet" is neutral, never red. README "I'm here".

## Accounts (built 2026-11-21)

- Better Auth on D1 (`src/lib/server/auth.ts`, built per origin in `auth-instance.ts`). README "Accounts" has the flow.
- Eligibility, roles and guards are pure functions in `src/lib/server/access.ts`; `(team)` calls `requireRole(locals, 'volunteer', url)`. Pages read `locals.rota` / layout data `rota`, `role`, `myRoles`.
- Roles (2026-11-22): admins grant Editor and Church staff (`viewer`) on `/admin/people/roles` (`role_grants`, archive-style revoke); the worship, Creative and youth roles are Teams (`team_members`, Teams card, `src/lib/teams.ts`) and `CAPABILITIES` names only the team roles (`worship:lead`, `creative:lead`...), never the five old grant strings, which `accessFor` only translates for one release (step 6, `scripts/teams-migrate.mjs`). Grants only add. Who may do what is ONE map, `CAPABILITIES` in `src/lib/capabilities.ts`: every admin load, action and endpoint calls `requireCan(locals, '<cap>', url)`, components use `can(page.data.myRoles, ...)`, admin pages carry a `cap` in `nav.ts`. Never compare role names in new code; a new capability gets a row in `roles.spec.ts`.
- Who may sign in (2026-11-22) is ONE rule, `accessFor` (via `accessByEmail` in `sign-in-access.ts`, used by `auth.ts` and `viewer.ts`): On rota, Setup C10 coordinators whatever their status, `ADMIN_EMAILS`, or a live grant. Church staff off the rota are base role `guest`: no Sundays (`team.enter`), land on `/admin/staff`, `requireRole` sends them there. Off the Roster, grants match by email only. Never show church staff contact details or away dates; never enter or guess anyone's email for them (Nathan adds pastors on the Roles screen).
- Teams (2026-12-02, `docs/TEAMS-PLAN.md`, `src/lib/teams.ts`, table `team_members`): AV, Creative, Youth social, Worship, each member or lead; no `av:lead` (coordinators lead AV; the table refuses it). Seven team roles (`creative:lead` and so on) ride in `roles` beside the grants; each old grant string in `CAPABILITIES` has its team role next to it, and `teams.spec.ts` proves the sets are identical. AV and Creative members are derived (Training tab, or a slot in the last 26 weeks or ahead); a stored row can add, never remove. `youth:*` roles drop while the Youth account setting is off. Team rows are archived, never deleted, audited; managers go through `mayManageTeamMember`. Nothing reads team roles for focus yet.
- Teams on Roles and "Your team" (step 2): every team write is `src/lib/server/team-admin.ts` (`addMember`, `removeMember`, `setLevel`: `mayManageTeamMember` plus `teams.lead`, re-checked in each action, never trust a page); a lead adds and removes members of their own team only, never a lead, youth only for the youth lead or an admin and refused while the switch is off. A lead's data (`teamsScreen` mode `lead`) carries first names, no email and no other team (its keys are opaque); a lead's add form posts an opaque `personKey` (`personKeyOf`/`resolvePersonKey`), never a Roster name, and the picker shows first name and last initial. "What this person sees" is `previewFor` over `focusNav`, `worshipWorkspace` and `adminGroupsFor`, the same functions the real frame uses (two frames, focus off and on, plus the persona's home modules): change the frame through them, never in Sidebar or HubNav alone.
- New editable content goes in `documents` (`src/lib/server/documents.ts`, migration 0013) using the shared editor (`src/lib/editor`): DESIGN.md "How to add a new editable thing".
- Never reveal whether an email is on the Roster: the sign-in form always goes to the code screen, and every code problem reads the same for any address.
- Sign-in code (2026-11-22): Better Auth's email OTP plugin, made inside `sendMagicLink` so there is ONE email (link plus code). Never log a code. Keep its public routes in `OFF_PATHS`; codes are checked only through `signin-code.ts`, which holds the per-email and per-network limits. "This is a shared computer" = `session.shared` (README "Accounts").
- Imports from SvelteKit 3: `$app/env` (`dev`, `building`), `Handle` from `@sveltejs/kit/hooks`.
- Inputs on pages with a submit-time re-render use `bind:value`, not `value=` (Svelte reset the typed email to the old value).
- A local `.dev.vars` adds its keys to `wrangler types` output: move it aside before `npm run gen` or `types:check`.
- Test sign-in emails go to Nathan's own Roster email only, never to volunteers.
- `vite.config.ts` keeps `@sveltejs/kit` out of the SSR dep optimizer (otherwise `fail()` 500s in dev) and lists the server deps it would otherwise find late in `ssr.optimizeDeps.include` (a late find reloads mid-request: 500s and a second Svelte copy, seen as HeroBlock `state_read_outside_render`). A new server dep that logs "optimized dependencies changed" on a cold start goes in that list.

## Checklists (built 2026-11-22)

- One `documents` row per service and job (kind `checklist`, `src/lib/checklists.ts`, `src/lib/server/checklist-docs.ts`); `listChecklists` prefers the published document over the Sheet row. README "Checklists" has the shape.
- Ticks key on step ids in `meta.stepIds`, never positions: keep `assignStepIds` on every save, and keep imported ids equal to the old positions so old ticks still count. The Sheet tab is a copy now (SWITCH.md); never write hub edits to it.

## Guides (built 2026-11-21)

- The team wiki: pages live in D1 (`wiki_pages`, `wiki_revisions`, `wiki_assets`), never in the repo. Never commit real guide text; tests and fixtures use placeholder content. README "Guides" has routes, Markdown shape, search, the seed command and the editor screen.
- Archive, never delete. Every write action re-checks the coordinator role (layout guards do not cover form actions or `upload`). Slugs are permanent (emails link to them): rename and move leave them alone.
- Render guide content from the parsed AST with Svelte elements (`BlockBody`), never `{@html}`. `marked` is used for its lexer only.
- Glossary terms (2026-12-02, README "Glossary", DESIGN.md "Glossary terms"): the `glossary` document (`glossary.edit`) and `ui/Term`. `BlockBody` marks a term's FIRST use at render time only (never headings, links, code or steps); the stored Markdown never changes. Placeholder terms only in tests and defaults.
- Seeding: `node scripts/wiki-seed.mjs` (README); it only overwrites pages last edited by `Import`.
- The body editor is formatted as you type (ProseMirror, `src/lib/editor/rich/`; the editor is the shared `src/lib/editor`, API and how to add a block in DESIGN.md "Shared editor", and nothing in it imports `#lib/wiki`), but Markdown stays the stored format. Never let it rewrite untouched blocks: `roundtrip.ts` saves them byte for byte; run the live round-trip check (README "The formatted editor") before changing the schema, serializer or `markdown.ts`. A page it cannot show exactly must open in Markdown, never lose content.
- The editor (`/admin/wiki/<id>`) is a focused screen (DESIGN.md "Focused writing"). "Did this guide help?" counts only (`wiki_helpful`, `wiki-helpful.ts`); picture sizes are in `wiki_assets.width`/`height` (`scripts/wiki-asset-sizes.mjs`).

## Learning paths and people (built 2026-11-22)

- One path per job: `documents` kind `path`, slug = job, steps in `meta.steps` (`src/lib/training-paths.ts`, `src/lib/server/training-paths.ts`). Progress is `training_progress` (app-owned, undone never deleted); coordinators sign off the Sunday steps on `/admin/people/<rota name>`. README "Learning paths and people".
- A sign-off writes the Training tab ONLY through `setTraining`, only up (`Training` or `Trained`, never `Not trained`), with `expected`. Keep `matrixAfterSignOff` and its tests when touching this. The Training board (`/admin/training?view=board`) is no second path: `boardMove` picks the step and runs this same `signOff`, up only, and refuses a downward move on the server.
- Profiles show contact details; the page needs `rota.read` (coordinators and admins). `/admin/paths` needs `training.edit`.

## One-tap email links and in-app forms (built 2026-11-21, dormant)

- `/go/<confirm|cant|checklist|sunday>/<token>` (`go-links.ts`, `go-pages.ts`): signed with the Worker secret `LINK_SECRET`, expiring, one action, no sign-in, never a session. Unset secret = plain 404 "not switched on" from `hooks.server.ts`. README "One-tap email links". `confirm` records only for a GET that does not look automatic (`isAutomatic`); `cant` never acts on GET. Keep both rules. Nobody is emailed these links yet; `POST /api/links` (signed like `/api/hook`) is the builder the Apps Script will use.
- `/admin/emails` previews the future slim emails and sends nothing (`email-previews.ts`, `email-preview-data.ts`). It fills real `/go` links only for the viewer's own row (`locals.rota`); anyone else's buttons are `#`.
- `/my/check-in`, the job page's training sheet (`/my/learn/paths` `?/training`; `/my/training` redirects to `?tell=1`) and `/my/problem` call the Sheet actions `checkIn`, `trainingUpdate`, `reportProblem` (`src/lib/server/forms.ts`, `forms-route.ts`). Off unless the Worker secret `FORMS_IN_APP` is exactly `on` (404s, no links; not in `wrangler.jsonc`) and the Sheet's `SITE_FORMS` is on (`forbidden`/`off` shows "not switched on" and the Google Form link).
- `by` is `locals.rota`; never send `name` or `silent`. `often` goes as a number. Away dates end at `CHECK_IN_LAST_DAY` (the Sheet's `CI_FORM_LAST_DAY_`: change both). Google Form links stay as the fallback; the check-in and training form addresses are not in the repo.

## Public page editor (built 2026-11-22)

- `/admin/pages/<slug>` edits the page document's working copy (DESIGN.md "Page editor"); forms come from the block registry, so a new block type needs no editor code. Every save runs `validatePageMeta` and the picture check on the server; problems go back next to their field (`fieldProblems`).
- Publishing needs `pages.publish`, and home also `pages.publish.home` (`publishCapsFor`): check it in every action, never by role name. `/preview/<slug>` (pages.edit, no-store, noindex) is the only place a working copy is drawn.
- "Publish later" (`page_schedule`, `page-schedule.ts`) stores the saved copy as it was; only the 5-minute `/api/pull` publishes it (`runDuePageSchedules`, never throws, re-checks the content and the planner's capability). Public requests never write to D1.

## Team news, email words, shoots (built 2026-11-22 and 23)

- Team news is `documents` kind `announcement` (`src/lib/announcements.ts`, `src/lib/server/announcements.ts`). Who sees an item is `readerFor` + `fitsReader`, never a role-name check; `news_seen` only moves forward. Nothing is emailed or pushed by it.
- Email words are `documents` kind `email` (`src/lib/email-templates.ts`): only subject, opening and closing are editable; the live parts stay fixed in `email-previews.ts`. `POST /api/emails` (contract 1.6) builds emails for the script and never sends; `email_sends` holds counts only, never who. The script side (`slim_rendered_`) is committed, not pushed: SWITCH.md.
- Shoot board: D1 only (`shoots`, `shoot_claims`; `src/lib/shoots.ts`, `src/lib/server/shoots.ts`), nothing to the Sheet, no email. `shoots.manage` (coordinators, admins, Creative lead) posts, edits and archives; `shoots.read` (Creative members and leads, coordinators, admins; not an AV-only volunteer, step 7 of `docs/TEAMS-PLAN.md`) reads the board; claiming, giving back and marking uploaded also need `team.enter`. README "Shoot board". The claimant is always `locals.rota`, never a form field. A claim is one guarded INSERT (open, not past, fewer live claims than `needs`); keep it and the one-live-claim index. Unclaim archives the row; nothing is deleted. Volunteers see first names only. Never put real shoots, names or albums in fixtures or tests.

## Events rota (built 2026-12-03)

- README "Events rota", DESIGN.md "Events rota". `events`, `event_roles`, `event_assignments` (migration 0126) are app-owned: nothing to the Sheet, the Sunday mirror untouched, nothing emailed or pushed; archive, never delete. Special services stay the Sheet's (shown read only beside events, never copied); the shoot board stays as it is.
- Who sees and manages is `readableTeams` and `mayManageEvent` (`src/lib/events.ts`), re-checked on the event's team in every load and action; never a role-name compare. The youth roles hold no events capability. Taking a place is the one guarded INSERT in `server/events.ts` (keep it and its race test); the person is always `locals.rota`, a manager's pick an opaque key resolved and checked against the team. First names (or first name and last initial) only; audit rows ids only; the calendar feed carries only the person's own roles, never the notes.

## Search (rebuilt 2026-11-29)

- `docs/SEARCH.md` first. One index in D1 (`search_units` plus FTS5); only `search/units.ts` writes it, `search/indexers.ts` decides what goes in and who sees it. New content table: an indexer plus a trigger (or `stamp`); new or changed row shape: bump `INDEX_VERSION`.
- **Never cross:** every read goes through `visibleUnit` (results, counts, snippets, answer card, spelling, AI retrieval); no email, phone, away date, private note or fault reporter in a row; rows about a person, Sunday or fault are never sent to a model; no free-form SQL from typed words; never `{@html}`.
- `GET /search.json` (`search-sources.ts`) stays: the instant and offline list, same privacy contract and tests.
- Ranking weights only in `search/weights.ts`. `golden.spec.ts` must stay green; a new kind adds a golden query and a privacy case.
- Misses and opens: words and counts only, Roster names dropped, never who.
- The search AI features are off: each needs its admin switch and a binding or key. The Workers AI binding is in `wrangler.jsonc` since 2026-12-02 for the worship-order reader only ("Worship documents"), so the search switches are now the only thing keeping "Search by meaning" off: never press one, create a key or add another binding without Nathan.

## Worship documents (built 2026-11-22)

- The planner's attachments reach `POST /api/worship-docs` (signed, contract 1.5) from the Apps Script's Gmail import or "Add a file" on `/admin/worship` (`uploadWorshipDoc`), always through `importDoc`; `worship_docs` plus R2 `worship/<id>`; README "Worship documents". Store only the file and its Sunday, service and kind: never the email body, a phone number or the recipients. Never commit a real order of worship; tests build placeholder Word files (`docx.testutil.ts`).
- This Sunday's order (`/my/this-sunday/order`) uses only headings found in the document (`parseOrder` for the 9:30 Word file, `parsePdfOrder` via `pdf-text.ts` for the Contemporary PDF); cues come from the usual order by `cuesFor`. Never invent an item: the readers keep what reads and count the rest (`unplaced`), under four items is no order. Tests build placeholder PDFs (`pdf.testutil.ts`). Archive, never delete (`worship.manage`).
- **Her document is always on the page** (2026-12-02): every file's full words are kept in reading order (`worship_docs.text`, `src/lib/worship-text.ts`) and drawn as text in the Document view (`PlannerDocs`, `pageDocs`; DESIGN.md "The planner's document"), `other` sheets included; no words means the PDF itself. Never show the usual order alone when a file came in, never reword or summarise. A file or its words go to a model in one case only, the AI reader below. `pdf-text.ts` stays dependency-free: ask Nathan before adding a PDF library.
- **AI reader for orders** (Nathan, 2026-12-02; `src/lib/server/worship-ai.ts`, README "Worship documents", SWITCH.md): when the code readers give no run of service for an order, its stored words may go to the Workers AI binding (`AI`, no key, inside Cloudflare) while the admin switch on `/admin/worship` (`worship.ai`) is on. Keep all of it: code readers first; only inside `importDoc`, a move and the re-read paths (never a page request, never before the import's signature is checked); `validateAiOrder` (every heading in the document's own words and in its order, else the whole reply goes; details only from under their heading) and its tests; the `readBy: 'ai'` mark shown as "Read by AI, check it"; the daily and bulk limits; nothing logged. Any other model, a paid key, or sending anything else (the file itself, a blocking chart, another sheet) needs Nathan first. This is not the search AI: those switches and the search rule (no rows about a person, Sunday or fault to a model) are unchanged.
- **Children's names** (Nathan, 2026-12-02): names in the order and its sheets may show on signed-in hub pages, as the planner wrote them. Signed-in pages only: public pages, captions, media and search rules are unchanged.
- **Words under an item** (2026-12-02): an item's words are cut from the stored text by `itemWords` (`src/lib/worship-words.ts`) at page load, exactly as written; never reword, summarise or guess a place for them, and never store a second copy. What cannot be placed stays in the Document view. Draw them with `DocText` inside `ItemWords` (a fold, shut by default): DESIGN.md "Words under an item".
- **Early warning** (2026-12-02, `src/lib/worship-watch.ts`): the "Needs you" row, the `worship-order` notice and the note on `/admin/worship` are in the hub only, for `worship.manage`: never email or push them, never show them to volunteers, never word "not yet" as a fault or draw it red. `loadOrderAlerts` must never throw or write. "Looks right" (`markWorshipChecked`) is cleared by any re-read, move or replace: keep that.

## Notifications (built 2026-11-29)

- `FOR_YOU_SOURCES` (`for-you.ts`, capability per kind) plus `KIND_META` (`#lib/notices.js`) is the one model for the bell, the inbox and the counts. README "Notifications", DESIGN.md "Notifications".
- The viewer is `locals` (`noticeViewer`), never a form field. Rota-based kinds need `team.enter`; off the rota the key is `guest:<id>` and the typed name never reads the rota.
- A volunteer never sees another volunteer's schedule changes, contact details or away dates. Diff rows (`schedule-notices.ts`) are written only by the pull, never throw, and name only the reader's own jobs.
- Meetings (`documents` kind `meeting`, `meetings.edit`) and answers stay in D1. "Also email me" is stored and read by nothing: sending anything needs SWITCH.md and Nathan's yes. Emails the script sends do not carry "View in the hub" yet.

## Install and push (built 2026-11-29, push off)

- README "Install and push"; `docs/SWITCH.md` "Notifications to phones". Push runs only with the VAPID secrets AND the admin switch (`push.manage`); never create, print or commit a key, and never send to a real person while testing.
- The service worker keeps only `isSavedPath` (`src/lib/sw/cache.ts`), one person at a time (`x-cv-who`). A new signed-in page is NOT saved unless it is added there, with a test; never save contact details or anything under `/admin`. Updates wait for Reload: no `skipWaiting` on install (a page already on the new build switches it in quietly; public pages show no notice and take it on the next page change; `UpdateNotice`).
- `sendPush` is the only sender, in `waitUntil`, from the pull and server actions, never a public endpoint; it never throws and never logs an endpoint, key or payload. Subscriptions are the signed-in person's (`personKey`), never a form field.
- A kind pushes only with `push: true` in `KIND_META`, and only for things that need the person. Its words go in `push-rules.ts`: no other person's name, no contacts, no rota detail beyond the reader's own. Keep quiet hours, the daily cap and their tests.
- Workers' `fetch` has no `redirect: 'error'`. Check the worker in a built app (`scripts/pwa-check.mjs`), not only `npm run dev`.

## Rota health, For you, calendar feed, Get set up (built 2026-11-22)

- `/admin/health` (`health.read`, not church staff): definitions only in `src/lib/rota-health.ts` (README "Rota health"). Staff see team numbers on `/admin/staff`, never names. Goal and decisions are `documents` rows, never repo content.
- `/my/for-you`: see "Notifications" above. Seen moves forward only. Enquiries show the job only. Nothing is emailed.
- Calendar feed `/cal/<token>.ics` (`calendar-feed.ts`, README "Calendar feed"): signed with `LINK_SECRET` under its own `cal1.` domain plus a per-person salt (`calendar_feeds`); "Reset the link" swaps the salt. Only the person's own jobs, times and rooms; 404 unless the token is valid; the route never writes.
- "Get set up" on `/my` (`first-run.ts`, README "Get set up"): steps per person in `first_run`, never localStorage; only ever added; gone when done or after "Not now".

## Courses and Churchfront (built 2026-11-23)

- Courses are `documents` kind `course` (`src/lib/courses.ts`, `src/lib/server/courses.ts`); lesson text is a guide with area `course` (`learn/<course>/<lesson>`), kept off the Guides home. README "Courses and Churchfront".
- Quizzes are marked only on the server (`submitQuiz`); the browser gets `publicQuiz` until it submits. Lesson ids are permanent; progress (`course_progress`, `course_attempts`) is app-owned, untick never deletes, the person is always `locals.rota`. A failed quiz is calm, never red.
- Questions (2026-12-01, README "Checks and final exams"): types `one`, `many` (exactly the right set), `order` (choices stored in the right order, shown shuffled, marked by the words); ids unique across the course. Lesson checks (`publicCheck`, `submitCheck`) store no tries and tick the lesson only on all right; a lesson with a check takes no reading tick. The final exam marks only the person's own unused `course_draws` row (`openDraw`), used once; keep `drawFits` and its tests. Answers and why never reach the browser before submit. Unchecked questions show "Some questions are being checked"; `/admin/courses/review` (`courses.review`; worship leaders only worship courses) ticks them through `tickChecked`. No cooldowns, no XP loss: course XP stays on the exam pass, a check pays only through its lesson tick.
- Reading progress (2026-12-02, README "Reading progress"): `reading_progress` holds each person's furthest percent (only up), last block and `read_at` (set once) per guide or lesson, written only by `saveReading` (person from `locals`, `mayTrack` checks the page). Own numbers only; guide XP stays capped per day and lessons never pay twice.
- A path step of kind `course` ticks itself on a pass and never moves the Training tab (`signedOff` is the only kind that does).
- Never copy Churchfront's lessons or text into the hub or the repo: link to them. Course drafts live in `../crestview-church/Media/course-drafts`, seeded with `scripts/course-seed.mjs`; never commit them.

## Worship team (built 2026-11-23)

- Grant roles `worship` and `worshipLead` (migration 0034); off the Roster they are base `guest` and land on `/worship`, the Worship workspace (sidebar and phone bar). Capabilities `worship.enter`, `worship.news`, `worship.guides` in the one map, rows in `roles.spec.ts`. README "Worship team".
- The worship leader writes only news for the `worship` audience and guides in the `worship` area ("Band and booth"): the limits live in `src/lib/worship-access.ts` and are re-checked on the item in EVERY load and action (news, guide editor, list, history, upload). A new news or guide action must call them; never trust the page.
- `/worship` shows the AV side by FIRST NAME only, through `worship-view.ts`, the one place that cuts the rota down. Never add contact details, away dates, standby or learning, the Roster, enquiries, health or anyone's Sundays to a worship page, search item or For you item.
- Someone with only a worship role is keyed `guest:<sign-in id>` for course progress and the news marker (`personKey`), never by their typed name. Worship-only readers see only courses with `team: 'worship'` (`courseVisibleTo`).

## Profiles and team directory

- README "Profiles and team directory". `/my/team` and avatars are signed-in team only (`team.directory`): never public, never in a public page block, never for the worship team or church staff.
- The person edited is always `personKey(locals)`, never a form field (the hide action's `person` is the one moderation target, `profiles.moderate`, audited, nothing deleted: some members are minors).
- Contact switches default off; an unshared email or phone must never reach page data, search or a card. Search items carry no free text and no contacts. Never away dates.
- Only the team and coordinator layouts return `faces`. Bio and the other words are plain text: no `{@html}`, no auto-links.
- Never put a real photo, name or number in a test (`avatar.testutil.ts` makes placeholders). Nothing here writes to the Sheet.

## Newcomer path and Feedback (built 2026-11-29)

- README "Newcomer path" and "Feedback". Tables `newcomer_welcome`, `shadow_plans`, `feedback` are app-owned: nothing goes to the Sheet, nothing is emailed, nothing is deleted. The hub writes the Roster only through the contract 1.8 actions (see "Roster and Setup from the hub").
- The newcomer, buddy and sender are always `locals.rota` (or the person key), never a form field. Volunteers see buddy and coordinator by first name only; "How was it?" is for coordinators (`newcomers.manage`).
- Enquiry-to-Roster matching stays on the server (`enquiryTodos`) and returns only the Roster name; it needs `enquiries.read` and `rota.read`. Never show it to anyone else.
- The pack's starting wording in `src/lib/first-sunday.ts` stays generic (public repo): real directions are typed into `/admin/first-sunday`.
- Feedback stays in the hub (`feedback.send`, `feedback.triage`, 10 a day each). Worship-only readers do not get these surfaces.

## Social desk (built 2026-12-02, part 1 of `docs/SOCIAL-PLAN.md`)

- README "Social desk", DESIGN.md "Social desk". `/my/social` (week board) and `/my/social/<id>` (post card); `social_posts` is app-owned: nothing to the Sheet, nothing emailed or pushed, no Meta API, no AI captions; archive, never delete. The maker and every writer is `locals.rota`; volunteers see first names only.
- `social.read` (Creative members and leads, coordinators, admins; not an AV-only volunteer, step 7 of `docs/TEAMS-PLAN.md`) to add, make and move; `social.manage` (coordinators, admins, the `creativeLead` grant) for Posted, next week and archive; `clips.approve` gives the preacher's OK. Never compare role names.
- Ready to post and Posted only through `safetyOf` (`isPublicReady` plus the under-18 hold for BOTH consents): keep its tests. Refusals never say who is in a picture. "Not yet" is neutral: no red, streaks, countdowns or who-made-what counts.
- Sermon clips (part 2, migration 0114: `social_sermons`, `social_clips`; `src/lib/social-clips.ts`, `server/social-clips.ts`): a clip post cannot be Ready or Posted until the mark has the preacher's OK (`moveCheck` `clipOk`, enforced in `movePost`; keep its tests); taking the OK back drops Ready to Being made, never touches Posted. One mark makes at most one post (guarded `UPDATE`). Church staff give the OK at `/admin/content/social/clips` (static sibling of `[list]`), never through the board.
- "Ask for a shoot" is `social.manage` only and goes through `draftShoot` (shoot board rules, `social_posts.shoot_id` linked once, audited); the brief uses the card's library format shots (`shotListOf` by `format_key`), else `shotListFor`.
- Checklists, hooks, caption formulas, posting rules, the format library (`formats`) and the playbook (`audiences`, `voice`) are `social-list` documents (`src/lib/social-lists.ts`); default item ids are permanent (cards store ticked ids and `format_key`). Formats, Playbook and Look-back are `SocialTabs` on the desk, never sidebar items.
- The look-back (`/my/social/look-back`, `social_months`, `social_highlights`, migration 0115) is `social.manage` on every load and action: numbers never reach the board or anyone else (only highlight TITLES marked "Worth reposting", via `repostIdeas`). Views only, no likes field, no ranking of people, nothing red; archive, never delete.
- Youth account (migration 0117, hub setting `youthAccount`, off): a second account on the desk (`?account=youth`, `account` column, TikTok), grants `youthCreator` and `youthApprover`, capabilities `social.youth.make` and `social.youth.approve`; everything 404s while off. Rules in `social-youth.ts` and `server/social-gate.ts`; UI `YouthStanding`, `YouthStatus`. Calm words, never red; no shoots or clips; Ready, Posted and Taken down are approver-only. README "Youth account".
- Youth OK-to-post list (migration 0124): tables read only in `server/youth-ok.ts` (a spec checks); a first name and the hub reference only, never a surname, contacts or birth date, never a name in an audit row. `social.youth.oversee` reads it and the term review (`youth-term` documents), `social.youth.approve` changes it; never a youth creator, search, notices or exports. A picked entry that ends undoes "People checked" (keep its tests). Approver rows (`youthQueueFor`, For you `youth-check`) are first names, never pushed.

## Gear, faults and panic cards

- README "Gear, faults and panic cards". Gear and faults are app-owned D1 tables; panic cards are `documents` kind `panic` over the drafts in `src/lib/panic.ts`.
- Never add fields for serial numbers, passwords, IP addresses or prices, and never put the real equipment list, names or network details in code, drafts, fixtures or tests. "Who to grab" is a role.
- Capabilities `gear.read`, `faults.report`, `gear.manage`, `faults.manage`, `panic.edit`; never the worship-only roles. Private notes are read only by `listGearPrivate`.
- A fault never touches the Sheet or sends an email; the person is `locals.rota`; keep the per-person limits. Archive, never delete.
- `/g/<id>` ids are printed on stickers: permanent. The route only redirects. The QR holds only the hub URL.
- Gear is a Team nav item (`/my/gear`), not an Academy tab; `/my/help` has its own row pinned to the sidebar foot with My details and Settings (`foot` items, the one card in `side-card.ts`, the church-time clock in `church-clock.ts`: always `CHURCH_TZ`, never hard-coded daylight saving dates; DESIGN.md "Sidebar foot"). The Academy is job-first (2026-11-30, `docs/ACADEMY-PLAN.md`): four places, Home, My jobs, Library, Progress (sidebar sub-rows on desktop, tabs on phones); `/my/help` is the one "Something's wrong?" door. Gear state is never red or green (`GearState`). `PanicCards` stays self-contained (DESIGN.md "Gear and panic cards"): the live Sunday mode opens it in a sheet.

## Live Sunday mode (built 2026-11-29)

README "Live Sunday mode", DESIGN.md "Live Sunday".

- `live.call` to start, advance, jump, take over or end; `live.follow` to read; `team.enter` for pre-flight and "I have a problem". The person is always `locals.rota`.
- D1 is the truth. The sidecar's `/ws` has no sign-in: its live message is a counter only. Never put names, order items or anything else on it.
- Every change of item is one guarded write that names the item it is leaving: keep that and its tests (a retry must never skip). One live run at a time; stale runs end at pack-down.
- The usual order is the `order` document (`getUsualOrders`, `/admin/content/order`, `order.edit`); never read `ORDERS` in a screen. A run copies its order at Start, so an edit applies from the next run (keep that test in `live.spec.ts`). Item ids are permanent (code items are their positions).
- Nothing here writes to the rota, confirmations, training or the Sheet, and nothing is emailed or deleted.
- `lastRunSummary` carries no names. The worship team sees first names and has no flags, help or report.

## Under 18s

- README "Under 18s". Ask `src/lib/minors.ts` and `server/minors.ts`; never read `minors` elsewhere. Only the birth MONTH of turning 18 is held, never a date of birth. Nothing goes to the Sheet or is emailed; rows are ended, never deleted.
- `minors.read` / `minors.manage` (coordinators, admins) on every load and action. Guardian details come only from `getMinor`: never into search, notices, the directory, exports, audit rows or any volunteer, worship, editor or church-staff page. Volunteers never learn who is under 18.
- Anything new that shows a team member's contacts or photo, or puts a picture in public, must honour `contactLocked`, `teamPhotoAllowed` and `isPublicReady` (which includes the hold). Captions never name a minor.
- Supervision is a calm prompt ("Check supervision"), never a block, never red, never worded as church policy. Never a real age, guardian or contact in code, fixtures, tests or commits.

## Rota tools (swaps, availability, draft helper)

- README "Date boundaries", "Swaps", "Availability", "Draft rota helper". "Over" is decided only by `src/lib/service-day.ts`; never compare a service time anywhere else.
- A swap changes nothing until a coordinator approves; approval is two `setSlot` with `expected` the current holders, undone if the second fails (`writeBoth`, keep its tests). The person is always `locals.rota`.
- Away dates live in the Sheet only. The picker saves through `checkIn` behind `FORMS_IN_APP`; never add a D1 store of away dates.
- The draft helper is a preview. Its rules live in `src/lib/rota-draft.ts` (pure, deterministic); accepting is `fillOpenSlot`, one job at a time.
- The Sheet's Draft Rota (contract 1.9, README "Draft rota helper"): a cell edit is `setDraftCell` with `expected` (edit kind `draft`); "Make a new draft" and "Copy into the Schedule" are the named actions `fillDraft` and `applyDraft` (`draft-run.ts`, `rota.draft` plus `rota.edit`). Never add an action that runs a script function by name.
- The full rota (`/my/rota`, `team.enter`) is cut down only in `src/lib/full-rota.ts`: never add away dates, contacts, training or under-18 detail to it.
- "Up to date" means a recent successful check (`pull_checks`), never just a live screen or a recent change.
- Never test any of this against a real Sheet.

## Not built yet

Plan phases 1 to 6 are built and live (team area `/my`, coordinator area `/admin`; README has the routes). Still to do:

- Photos for the camera, team and gear slots (drawn panels stand in for now).
- Photo and Video are live on the Sheet since 2026-11-23 (columns added, script pushed with the pull-back check, web app Version 5, `setupCreativeColumns` run; the same push carried the 1.6 slim-email previews, which only change what the preview functions show). Creative people still need Roster rows (On rota) to appear in the Schedule dropdowns.
- A failed enquiry email is not retried: the row says "Email not sent" on `/admin` and a coordinator picks it up from there.
- The public "This Sunday" card reads the next Sunday from D1 (`src/lib/server/public-sunday.ts`, root `+layout.server.ts`; times from Setup and the swap date). `thisSunday` in `hub.ts` is only the fallback when the mirror is empty.
- Phones reach `/admin` from My Sundays, "Open the coordinator area", or from More ("Switch to Coordinators"); the team tab bar has no Admin tab.
- Not yet run live on purpose (they email the coordinators): "I can't make it" and "Mark away". The first real use proves them.
- Offline checklist ticks are tested in Playwright only (the Chrome extension cannot go offline).

## Home base (built 2026-12-02, behind hub setting teamFocus)

- README "Home base", DESIGN.md "Home modules", `docs/TEAMS-PLAN.md`. `/my` draws `src/lib/home` modules only while `teamFocus` is on; off is today's page. Each module is a pure file that returns null when it has nothing to say; new ones go in `registry.ts`, `ModuleView`, `layout.ts` (`cellsFor`, rows filled to 12, DOM order = visual order, no dense grid) and `HomeModules.svelte`. The greeting is the page header with one true line (never "Nothing on" when a job is ahead); the month band needs two or more counts, worded as phrases.
- Never cross: first names only; new people only from the directory and not hidden; pictures only `isPublicReady`; posts show no maker; counts only, no ranking; nothing red, no zero tile. A live run shows modules 1, 2 and 9 only.
- **Sunday mode** (4d, README "Home base", DESIGN.md "Sunday mode"): the phase comes only from `homePhase` in `service-day.ts` (never compare a time in a page or block); blocks live in `src/lib/home/sunday/`, one registered module per phase; on duty and in every `during` phase modules 3, 4, 5 and 8 fold away by registry key (`HIDDEN_ON_DAY`). "Show this home as of" (`?at=`, `rota.read` only, ignored otherwise) is read only: keep the write refusal in `hooks.server.ts` (`isPreviewWrite`), no marks, no live socket. "Not here yet" is neutral, only live things pulse, no GSAP.
- `home_marks` (migration 0121) moves forward only, by POST `/my/home/mark` from the page, never a GET; the person is `personKey(locals)`.
- Pick up where you left off (module 3): lessons and exams call `markResume` (`src/lib/learn-mark.ts`) once in `onMount`, drills and trainers only after a first press or key (`startsOn`), and any result finishes them; "Not now" hides the item (`resume-hide`); with an item the card ranks under the ticket, with only offers it is "Next up"; `POST /my/learn/mark` is POST only, the person is `personKey(locals)`, and `src/lib/server/home-resume.ts` stores a `resume` mark only for a real, visible, unfinished thing (`courseVisibleTo`, `practice.play`) and shows it only while unfinished (progress tables). Offers, never "You haven't ..."; no expiry, countdown or XP loss; worship-only see worship courses, youth only youth courses; `interest` offers are the 4c hook.

- Note and invitations (step 4c, migration 0125): the coordinators' note is `documents` kind `note` (`news.edit`, read once per version, `home_marks` `note`); invitations (`src/lib/home/invite.ts`) only where short, never a job the person does, youth, worship (not a key), a live run, a newcomer's first two weeks, tours off, or 12 weeks after "Not now"; "I'm interested" is the `interests` table (one live row, withdrawn not deleted, no email, "Needs you" row for `rota.read`). README "Home base".

## Tours and tips (built 2026-11-29)

README "Tours and tips", DESIGN.md "Tours and tips" (never-nag rules and how to add a tour).

- Tours are data in `src/lib/tours/data/`; adding one needs no engine code. Anchors are `data-tour` keys only. Renaming or removing an element: keep its key, or `registry.spec.ts` fails.
- **Never nag:** welcome tour auto-starts once; page tours are only offered; one prompt a view; nothing unasked during a live run, nothing on the checklist, `/go`, sign-in or public pages, or over a moment, toast or dialog; the off switch stops every prompt.
- Coordinator tours (`data/admin.ts`) and the first-week card never invite a press on anything that emails or writes the rota. A new admin page gets a tour there.
- Progress is `tour_marks` (app-owned, rows only added), never localStorage. The person is always `personKey(locals)`; `/tours/mark` calls `requireCan`. Counts only, never who.
- Changed a page a tour points at in a way people should hear about: raise that tour's `version`.

## Game layer (built 2026-11-29)

- XP, levels, badges, quests and moments in the Academy (`src/lib/xp.ts`, `badges.ts`, `rewards.ts`, `src/lib/server/xp.ts`, `components/game/`; DESIGN.md "Game layer"). XP is DERIVED from existing tables, never stored; the only stored thing is `xp_seen` (level and badges already celebrated, reward choice; only raised, never lowered).
- **Never cross:** a volunteer sees only their own numbers (no leaderboard, ranking, comparison or feed of who earned what; do not build an opt-in board unasked). Nothing red for what a person has not done, nothing that expires, shames or counts down, no "you lost XP" (a failed quiz earns nothing and shows no loss). XP never touches the Sheet, the Training tab or who is on the rota: `signedOff` stays the only thing that moves training. Quizzes stay marked on the server.
- Key people with `personKey` (worship-only `guest:<id>` get XP from worship courses and guides read, no rota data; shoots pay through the shoot board's uploaded claims). A new XP source or badge needs a row in `XP_SOURCES` or `BADGES` and a spec. Colours are the `--game-*` tokens beside an icon and a word; red and green stay status. Motion: transform, opacity and stroke only, fades under reduced motion, no GSAP.

## Document library

- README "Document library". Every load, action and file route calls `requireCan`; every read in `server/library.ts` takes `priv`. Coordinator-only documents and their text, titles and ids never reach anyone else; keep the tests in `library.spec.ts`.
- Worship-only readers get no library. Public pages never link to or serve library files. Extracted text and summaries are drawn as text, never `{@html}`. File names are sanitised and never paths. Nothing goes to the Sheet.
- Never put a real document, equipment detail, login, name or number in the repo, fixtures or tests. Manuals are link first; the app never downloads them. Archive, never delete.

## Practice, thanks and the Sunday recap (built 2026-11-29)

- Practice drills (`src/lib/practice`, `/my/learn/practice`) are opt in: no notification, daily goal, streak or "not yet" line may ask anyone to play. Results are app-owned (`practice_results`, `practice_weeks`), only added to; XP is small and capped (`PRACTICE_XP`). Scores come from the browser, so they must never feed anything but the person's own XP. Original drills only, placeholder texts and paths.
- Thanks (`thanks`, `/admin/thanks`): coordinators only, no peer thanks. Private to the receiver and coordinators, never in news or anyone else's page; per-day limit; archive, never delete; audited.
- Recap (`sunday_recaps`): made on demand or by the pull on Monday, never by a public request, no outside API. Team words carry first names and counts, never thanks or who did not confirm; a volunteer reads only their own part. Live Sunday plugs in at `src/lib/server/recap-live.ts` only (a presence check over `live.ts` and `live-summary.ts`). README "Practice", "Thanks", "Sunday recap".
- Sound desk trainer (`/my/learn/desk`, README "Sound desk trainer"): renders and their control map go to R2 `desk/` through `scripts/desk-import.mjs`, never into git or `static/`; words are facts in our own words, never the maker's text, and stay "Being checked" until its mark is ticked in Hub settings (`settings.checked.desk`). The booth desk runs the LATEST firmware (Nathan, 2026-11-30): routing, DCA and mute group words follow the 4.x behaviour (any input to any channel), never the desk as first released. The 3D view (`Desk3D`, `desk3d-scene.ts`, README "The 3D view") is the only place three.js loads, by dynamic import on "Rotate in 3D"; the model goes to R2 `desk/<version>/3d/` through `scripts/desk3d-import.mjs`, never into git, and the pictures stay the default and the fallback.
- Check yourself (`?mode=check`) is the practice drill `find-the-control` (`src/lib/practice/find-control.ts`): original Sunday situations, every answer a taught control, any honest answer accepted, a calm line for any other pick, rounds through the practice tables (no migration). Keep the frames' 44px hit-area spec green when the control map changes.
- Capabilities `practice.play`, `thanks.receive`, `thanks.give`, `recap.own`, `recap.manage`; never the worship-only roles.
