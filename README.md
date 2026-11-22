# Crestview Media hub

**What:** the Crestview Media Team's phone app and public hub. Anyone can look around (this Sunday, the jobs, how a Sunday comes together, free training on the Learn page, how to get involved); team members sign in to see their own Sundays, checklists and swaps, and coordinators run the rota from `/admin`.
**Status:** active, all six plan phases live (2026-11-21, end-to-end check passed). The public hub (home, the jobs, a Sunday, get involved) has real photos in six slots and drawn panels in the rest (camera, team, gear), and a "Try a Sunday" sign-up form at `/try`; the team area (`/my`) and the coordinator area (`/admin`) read the live rota and write back to the Sheet.
**Record:** roadmap in `crestview-church/AV Rota/TEAM-SITE-PLAN.md`; decisions in the vault note `crestview-church`.

## Stack

SvelteKit 3 (Svelte 5) on Cloudflare Workers via `@sveltejs/adapter-cloudflare`. The public pages under `src/routes/(public)` render on each request, so This Sunday comes from the rota copy (`src/lib/server/public-sunday.ts`). D1 (`crestview-media-hub`, binding `DB`) holds a synced copy of the rota; the sidecar Worker `crestview-hub-realtime` (`workers/realtime/`) pushes "rota changed" to every open screen and runs a 5-minute fallback pull. Volunteers sign in with an emailed link, then a passkey if they like (Better Auth on the same D1). The Google Sheet stays the master for the rota, and the Apps Script keeps sending the emails, so Sundays still run if this site is down.

## Address

The hub's address is one setting, `PUBLIC_ORIGIN` in `wrangler.jsonc` `vars` (with `EXTRA_ORIGINS` for an old address kept alive and `REALTIME_URL` for the sidecar). Links, canonical and Open Graph tags (`Seo.svelte`), `/robots.txt`, `/sitemap.xml` and trusted sign-in origins all read it (`src/lib/server/origin.ts`). `docs/DOMAIN.md` has the steps to move to a church subdomain. Home-screen icons, the share image and `manifest.webmanifest` are in `static/`; `node scripts/render-brand-assets.mjs` redraws the images.

## Commands

```sh
npm install
npm run dev        # local dev server
npm run check      # svelte-check, then the service worker's own tsc
npm test           # unit tests (Vitest)
npm run lint       # Prettier check
npm run build      # production build into .svelte-kit/cloudflare
npx wrangler deploy  # deploy to Cloudflare Workers
npm run deploy:realtime  # deploy the sidecar Worker
npm run check:realtime   # type-check the sidecar
npm run db:migrate       # apply D1 migrations (remote)
```

## Layout

- `src/app.css`: design tokens (light default, deep navy dark mode); `src/lib/components/ui/`: the shared component kit. Both are specified in `docs/DESIGN.md`.
- `src/lib/content/hub.ts`: public hub content and small helpers (calendar file, streamed service). `thisSunday` there is only the fallback; the live card comes from D1. News and the verse are still static.
- `src/lib/content/jobs.ts`, `sunday.ts`, `involved.ts`: copy for the inner hub pages (tested in `pages.spec.ts`); `involved.ts` also holds `joinFacts` and `tryHref`, the join prompt every public page ends with (`src/lib/components/public/JoinPrompt.svelte`). `desk-tour.ts`: the "tour of the desk" drawings on `/learn` (`DeskTour.svelte`, generic facts only, marked "Being checked" until `deskTourChecked` is true; tested in `desk-tour.spec.ts`). `learn.ts`: the free guides on `/learn` and the jobs page, link-out only (never re-host Churchfront content; their Premium videos stay out until checked on a free account), tested in `learn.spec.ts`. Photos come from `photos.ts` (web copies in `static/photos`, 1200 and 2400 px); slots without one show a drawn panel in the job's colour (no placeholder wording). The sign-up form is `src/routes/(public)/try` with `src/lib/components/public/TryForm.svelte`; it stores enquiries in the app-owned D1 table `enquiries` (`src/lib/server/enquiries.ts`, migration `0004`), limited to 3 an hour per sender and 40 a day, with a trap field for bots. After a new row is stored the form asks the rota Sheet's script, in the background, to email the three coordinators (`src/lib/server/enquiry-notify.ts`, contract action `notifyEnquiry`, migration `0005` records `sent` or `failed`; the script allows 6 an hour). The hub holds no email addresses and never emails the person who asked. With `SHEET_URL` unset nothing is sent.
- `src/lib/components/`: the frame (`AppShell`; `TopNav` and `SiteFooter` for public pages, `Sidebar` for the signed-in areas from 1024px, `SiteHeader` and the `HubNav` tab bar on phones), photo slot, call-to-action pill, icons.
- `src/routes/(public)/`: home, jobs (`/jobs#tab-sound` opens a job), a Sunday, learn (sidebar only; the phone tab bar keeps four tabs), get involved (`#step-2` opens the shadowing step), watch, team (sign-in prompt), `this-sunday.ics`, and the dynamic `sign-in`, `sign-in/check-email` and `sign-out` pages.
- `src/routes/(team)/` (the team area, below, plus `/welcome`) and `src/routes/(admin)/` (`/admin`): signed-in areas behind server guards, both in `AppShell.svelte`. `src/routes/+error.svelte` is the hub-style error and 403 page.

## Rota sync (live)

The Sheet and the app talk through `docs/sheet-contract.md` (contract v1, revision 1.3, HMAC-signed both ways).

The later switch to "the hub is the front door" (short emails with one-tap links, hub forms instead of Google Forms) is prepared but off: `docs/SWITCH.md` lists every switch, the order to turn them on and the way back. `docs/OWNERSHIP.md` lists every account and secret by name and how each moves to church-owned accounts; `docs/ROTA-MASTER-PLAN.md` is the plan (no code) for the hub owning the rota one day.

1. Someone edits the Sheet, a form lands, or the app sends an action. The Apps Script posts a signed `changed` hook to `/api/hook` (content type `application/json`).
2. The app checks the signature (5-minute window), answers 204 and asks the realtime room to pull (`/pull`). The `RotaRoom` alarm calls `/api/pull`, which fetches the snapshot (10 to 20 s from Apps Script), replaces the mirrored D1 tables in one batch (checklist ticks and audit are kept) and writes a `sync` audit row with what changed. Alarms, not `waitUntil`, because `waitUntil` only has about 30 s and a burst of hooks should become one pull.
3. It tells `crestview-hub-realtime` through the `REALTIME` service binding (`/notify`, Bearer `NOTIFY_SECRET`). The `RotaRoom` Durable Object sends `{"type":"changed","version"}` to every WebSocket on `/ws`, and `src/lib/live.svelte.ts` re-runs loads that depend on `rota:data`.
4. Every 5 minutes the realtime Worker's cron queues the same pull, in case a hook was missed. A pull writes D1 only if the data hash (the part of `version` after `#`) moved.

A hook with reason `manual` always syncs and broadcasts, even when the data is the same. `SHEET_URL` is set (Apps Script web app live 2026-11-21); without it the app reads `fixtures/snapshot.json` (placeholder names only) and actions answer `forbidden`.

| Piece                                  | Where                                                                               |
| -------------------------------------- | ----------------------------------------------------------------------------------- |
| Schema                                 | `migrations/0001_rota.sql` (`npm run db:migrate` applies it to the remote database) |
| Signing, snapshot pull, actions        | `src/lib/server/sheet.ts`                                                           |
| D1 writes, and reads for later screens | `src/lib/server/db.ts` (services in a range, a person's Sundays, open slots, ticks) |
| Hook and fallback pull                 | `src/lib/server/sync.ts`, `src/routes/api/hook`, `src/routes/api/pull`              |
| Realtime Worker                        | `workers/realtime/` (own `wrangler.jsonc`, types and tsconfig)                      |
| Browser side                           | `src/lib/live.svelte.ts` (`LiveRota`)                                               |

Secrets (set with `wrangler secret put`, never in the repo): `SHEET_SECRET` (same value as the Script property `SITE_SECRET`), `NOTIFY_SECRET` (on both Workers), `SHEET_URL` (the web app's /exec URL), plus `BETTER_AUTH_SECRET` and `ADMIN_EMAILS` for accounts (below) `LINK_SECRET` for the one-tap email links (below; unset = off) and `FORMS_IN_APP` for the in-app forms (below; unset = off). Values live in 1Password (Church vault, "Crestview Media hub" items). For local dev put dummy values in `.dev.vars` (gitignored). Deploy the realtime Worker first (`npm run deploy:realtime`), then the app.

## Accounts (sign-in)

Better Auth 1.7 on the D1 binding `DB` (tables in `migrations/0002_auth.sql`, regenerate with `node scripts/auth-schema.mjs` after an upgrade), with the `magicLink` and `passkey` plugins.

1. `/sign-in` takes an email (plain form post, works without scripts). Better Auth makes a one-time link (20 minutes, token stored hashed) and `sendMagicLink` asks the Sheet to email it with the contract action `sendSignIn`, from Nathan's Gmail. With `SHEET_URL` unset, the link is printed in the dev server log only.
2. Only a Roster person with status "On rota" gets a link, an account or a session (checked in `sendMagicLink`, the user-create hook and the session-create hook). Everyone sees the same "check your email" page, so nobody learns whether an email is on the rota; refusals go in `audit` as `sign-in refused`.
3. The link lands on `/welcome`, which offers "Use face or fingerprint next time" (passkey, bound to the host name) and can be skipped. Next time the sign-in page offers "Sign in with face or fingerprint".
4. Sessions last 180 days and slide forward daily. `src/hooks.server.ts` serves `/api/auth/*`, then puts `user`, `rota` and `role` on `locals`, checking the Roster again on every request (pausing someone signs them out). It also keeps a readable `cv_team=1` cookie, so the public header pill and sidebar link go to `/my` when signed in.
5. Roles come from data (`src/lib/server/access.ts`): `admin` = email in the `ADMIN_EMAILS` secret, `coordinator` = rota name listed in Setup C10, else `volunteer`. `(team)` needs any role; `(admin)` needs coordinator or admin, others get the 403 page.

Tests: `access.spec.ts` (eligibility, roles, guards) and `auth.spec.ts` (real Better Auth over node:sqlite and the real migrations: link flow, refusals, roles, sessions).

## Team area (signed in)

Ported from the Design canvas artboards. Phones get the team tab bar (My Sundays, This Sunday, Checklist, My details); from 1024px the sidebar's first group holds the same four, with the signed-in person and Sign out at its foot. Every page loads from D1 with `depends('rota:data')`, so a Sheet edit shows on an open page within seconds.

| Route                   | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/my`                   | My Sundays: get-ready card for the next Sunday with a job (on the rota, time and arrival from the role's checklist minutes, calendar, checklist progress), its details, everything coming up, "I'll be there" with "Change my mind" (stored in D1 only, nothing sent; a Confirmed badge on the rows below), and "I can't make it" (the shared `Sheet`: bottom sheet on phones, dialog from 1024px). On a day you serve (church time) it leads with the Sunday-morning layout instead (`SundayMorning.svelte`, `src/lib/team-morning.ts`): arrive by, your job, where, the live/next lamp, your yes, then checklist progress, your team and "Something's wrong?" (your job's troubleshooting guides, all of them, and search). |
| `/my/this-sunday`       | The whole team for the next service day: both services (or each special service), job colours beside job names, "Someone needed" for empty jobs, learning, standby and away.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `/my/this-sunday/order` | The usual order (booth piece C): a fixed template per service (`src/lib/content/order.ts`, not weekly data, badged "Usual order, not this week's" and "Being checked" until `orderChecked`), a running order, tiles with a coloured label bar per kind of item and the cue for the job you pick, and this Sunday's team as job-coloured strips. Opens and taps are counted (no names) for `/admin/report`.                                                                                                                                                                                                                                                                                                                    |
| `/my/cant-make-it?id=`  | Where the sheet posts (`cantMakeIt` with `by` = the signed-in rota name), and the same form without scripts. A refusal shows what the rota says now.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `/my/checklist?id=`     | My checklist: each job's steps from the Checklists tab, ticks in D1 `checklist_ticks` (app-owned). Works offline (below). Beside it, short "Brush up" training links per role (`src/lib/content/brush-up.ts`, links only). Progress is a segmented one-colour meter (`SegMeter`) and every step has a numbered label in the job colour.                                                                                                                                                                                                                                                                                                                                                                                       |
| `/my/checklist/ticks`   | JSON `POST {ops:[{serviceId, step, ticked, at}]}`: saves tick changes for the signed-in person's own jobs only; the newest change per step wins (`0003_checklist_tick_state.sql` keeps unticks).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `/my/details`           | Wishes (`setMyWishes`: service, how often, contact, Sundays of the month, not two in a row, with and not with, favourite job) and away dates (`setAway`, confirmed in a `Sheet`; a day with a job sends you to "I can't make it").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `/my/calendar.ics?id=`  | A calendar file for one of my Sundays, arrival to after the service.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `/wiki`, `/wiki/<slug>` | Guides (see "Guides (the team wiki)" below): reached from the Search buttons, the sidebar and a "Something not working?" card on `/my`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

Logic lives in `src/lib/server/team-sundays.ts`, `team-ticks.ts` and `team-actions.ts` (tested in `team.spec.ts` with a fake Apps Script); shared words and times in `src/lib/team.ts`; the get-ready steps in `src/lib/team-ready.ts`. Pages follow `docs/DESIGN.md` (Dashboard, Detail and Form templates). Writes always go through `callAction`; after a yes the app asks the realtime room for a fresh pull (`team-env.ts`), and a just-saved away date stays on screen until it lands.

**Offline checklist:** `src/service-worker/` keeps the built files (cache first) and pages under `/my` and `/wiki` (network first, last good copy offline), and empties the saved pages on sign-in or sign-out. Ticks made offline wait in `localStorage` (`src/lib/tick-queue.ts`) and are sent when the phone is back online.

**Signed-in local dev (never production):** fixture mode, a local session for a placeholder volunteer.

```sh
npm run build
npx wrangler dev .svelte-kit/cloudflare/_worker.js --port 4391 --ip 127.0.0.1   # a port of its own
npm run dev:session -- sam@example.com --url http://127.0.0.1:4391            # migrations, fixture sync, session
```

It needs a `.dev.vars` with `SHEET_SECRET`, `NOTIFY_SECRET` and `BETTER_AUTH_SECRET` (random local values, no `SHEET_URL`) and prints the `better-auth.session_token` cookie to set in the browser. Writes only to the local D1. Use `127.0.0.1` and a port nobody else uses: another session's server on `localhost:4173` answers instead, without your routes or session.

## In-app forms (`/my/check-in`, `/my/training`, `/my/problem`; dormant)

Three screens that replace three Google Forms by calling the Sheet actions `checkIn`, `trainingUpdate` and `reportProblem` (`docs/sheet-contract.md`, "Form actions"). They are **off** until two switches are on: the Worker secret `FORMS_IN_APP` = `on` (`wrangler secret put FORMS_IN_APP`; not in `wrangler.jsonc`; anything but exactly `on` is off) and the Sheet's Script property `SITE_FORMS` = `on` (until then it answers `forbidden` / `off` and the page says "This isn't switched on yet" with the Google Form link).

- Off: the three routes answer 404, no link to them appears, and every Google Form link stays as it was.
- On: the routes exist, "Report a problem" on `/my` and the checklist opens `/my/problem` instead of the Google Form (which stays as a quiet link on that page), and `/my` gains "Check in" and "My training" rows. The check-in and training Google Form addresses are not in this repo, so those two pages have no form link.
- `by` is always the signed-in rota name; the app never sends `name` or `silent`. Values are checked here first (`src/lib/server/forms.ts`: lengths, allowed lists, dates), then the Sheet checks again. A refusal keeps what was typed.
- Check-in away dates: every Sunday from today to `CHECK_IN_LAST_DAY` (2027-03-31, the Sheet's `CI_FORM_LAST_DAY_`; change both together) plus special services on other weekdays from D1. Problem days: rows from 5 weeks back to 6 days ahead, or "Another day".
- Tests: `src/lib/server/forms.spec.ts`.

## One-tap email links (`/go`, dormant)

Built for future emails; nobody is sent these links yet. A signed, expiring link does exactly one thing without signing in, then offers sign-in. It never creates a session.

- Routes: `/go/confirm/<token>` ("I'll be there"), `/go/cant/<token>` (shows the Sunday; only the POST button acts), `/go/checklist/<token>` (tick steps), `/go/sunday/<token>` (who is on, read-only). Pages are `noindex`, `no-store`, `Referrer-Policy: no-referrer`, and `/robots.txt` disallows `/go/`.
- Token: `base64url(payload) + "." + base64url(HMAC-SHA256(LINK_SECRET, "go1." + base64url(payload)))`, payload `[1, kind, person, serviceRowId, expiryUnixSeconds]`. The kind in the path must equal the kind in the payload. Expiry is the end of the day after the service (church time), at most 21 days from issue. `confirm`, `cant` and `checklist` work only while the person still holds a job on that row and the row is not in the past; otherwise the page says what the rota says now. An expired or tampered link shows "This link has run out".
- Scanners: email scanners and previewers fetch links. `isAutomatic` (`go-links.ts`) treats HEAD and any non-GET, `Purpose`/`Sec-Purpose` prefetch, `X-Purpose: preview`, a `Sec-Fetch-Dest` other than `document`, an empty user agent and a short list of scanner user agents as automatic. They get the confirm page with a big "Yes, I'll be there" button and nothing is recorded.
- `LINK_SECRET` (Worker secret, 1Password "Crestview Media hub"): unset means every `/go` route answers a plain 404 "This link is not switched on yet" (`hooks.server.ts`) and `/api/links` builds nothing.
- `POST /api/links` builds links for the Apps Script, signed like `/api/hook` (see `docs/sheet-contract.md`, "links"). Code: `src/lib/server/go-links.ts`, `go-pages.ts`, `go-api.ts`; audit actions `go:confirm`, `go:unconfirm`, `go:cant`, `go:ticks`.

## Coordinator area (`/admin`)

Coordinators and admins only (the `(admin)` layout guard, and every form action checks the role again in `src/lib/server/admin-route.ts`). The sidebar shows them a "Coordinators" link. Every page follows the Sheet live (`LiveRota` in the admin layout).

| Route               | What it shows                                                                                                                                                                                                                                                           | Writes (contract action)                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `/admin`            | Gaps with who could fill each (`admin-fill.ts`), "Who has confirmed" for the next service day (Not yet, Confirmed, Can't make it; read-only, nothing is sent), new "Try a Sunday" enquiries (each says "Coordinators emailed" or "Email not sent"), sign-ins            |                                                              |
| `/admin/schedule`   | One row per Sunday, a Confirmed / Not yet / "Sam can't make it" word under each job, extras in a drawer; one Sunday at a time below 1280px                                                                                                                              | `setSlot`, `setStandby`, `setLearning`, `setNote`, `setAway` |
| `/admin/roster`     | Roster table with filter and search, email and wishes (no phone numbers)                                                                                                                                                                                                |                                                              |
| `/admin/training`   | Training matrix                                                                                                                                                                                                                                                         | `setTraining`                                                |
| `/admin/checklists` | Checklists tab by service and job                                                                                                                                                                                                                                       |                                                              |
| `/admin/setup`      | Service times, swap date, coordinators, special services                                                                                                                                                                                                                |                                                              |
| `/admin/draft`      | Draft Rota tab, read-only                                                                                                                                                                                                                                               |                                                              |
| `/admin/report`     | Report: five headline numbers with the change since the period start, charts (30 days, 90 days, 1 year), a data table, "Print this report" (one US Letter page) and `/admin/report/csv` (one row per day). Counts only                                                  |                                                              |
| `/admin/emails`     | Previews of three future shorter emails (Wednesday, Friday reminder, monthly update) for a chosen person, from the real rota copy: subject, preview text, the email in a sandboxed frame, and the plain text. Nothing is sent. Real one-tap links only for your own row |                                                              |
| `/admin/logs`       | Problem, Join, Swap and Change logs, last 50 each                                                                                                                                                                                                                       |                                                              |
| `/admin/wiki`       | Guides editor, history and picture upload (see "Guides (the team wiki)" below)                                                                                                                                                                                          | D1 `wiki_*` tables only                                      |

Editing: a cell shows a Save button once changed, so the keyboard never writes by accident; Enter saves a changed cell, Esc puts it back, and the page header counts picks not saved yet. Each write sends `by` (the coordinator's rota name) and `expected` (what they saw when they started) through `callAction`, then asks the realtime room for a fresh pull (`requestPull`); the cell keeps showing the saved value until the copy catches up (a real snapshot takes 10 to 20 s). A live update never wipes a cell being edited (`src/lib/admin-cells.svelte.ts`); if the Sheet refuses (`stale`), the cell keeps the coordinator's choice, says what the Sheet has now, and offers "Save mine again" or "Use theirs". Code: `src/lib/server/admin-data.ts` (loads), `admin-fill.ts` (who could fill a gap: on rota, trained, free that Sunday, happy with the service; standby first, backups last, lightest load first), `admin-actions.ts` (actions), tests in `admin.spec.ts` and `admin-fill.spec.ts`. Each page starts with `AdminHeader` (title, live badge, sub-nav).

### Measurement

Counts only, no names. `computeStats` (`src/lib/server/stats.ts`) reads the figures the coordinator pages already use (jobs filled over the next 8 weeks and for the next service day, people on the rota, trained and learning per job, sign-ins ever and in 30 days, confirmations for the next service day, enquiries, Swap Log entries in 30 days, checklist use on the last past Sunday) into one versioned JSON object. `/api/pull` (called by the realtime Worker's 5-minute cron, after its bearer check) runs `maybeRecordDailyStats` in `waitUntil`: it upserts today's row in `daily_stats` (migration `0007`, app-owned, kept by every sync) unless that row is under 60 minutes old, so about 24 writes a day at most, and it never throws. Collection starts the day the migration is applied; nothing is back-filled, so the report shows today's numbers and a calm line until two days exist. Enquiries and swaps per month come straight from their own tables. The words and maths of the report (period change, the plain sentences for leadership, the CSV) are pure code in `src/lib/report.ts`, tested in `report.spec.ts` and `stats.spec.ts`.

Feature use (2026-11-22): `usage_counts` (migration `0009`, app-owned) holds one counter per day and key, nothing else: no person, session or name. `/my/this-sunday/order/use` takes `{ key }` from a signed-in volunteer and adds one (`recordUse` in `src/lib/server/usage.ts` accepts only the keys in `USAGE_KEYS`: `order.view`, `order.service`, `order.job`, `order.jump`). The report's "The usual order" card sums them for the chosen period and by week (`orderUse` in `src/lib/order-use.ts`), so Nathan can see whether the page is used.

Local sign-in as a coordinator (fixture mode, no bypass): put `ADMIN_EMAILS=sam@example.com`, `NOTIFY_SECRET=local-dev-notify` and any `BETTER_AUTH_SECRET` in `.dev.vars`, run `npx wrangler d1 migrations apply crestview-media-hub --local` and `npm run dev`, load the fixture with `curl -X POST -H "authorization: Bearer local-dev-notify" -H "content-type: application/json" http://localhost:5173/api/pull`, then sign in at `/sign-in` with `sam@example.com` and open the link the dev server prints. Saving shows "No rota Sheet is connected" in fixture mode, which exercises the refusal path. Move `.dev.vars` aside before `npm run gen` or `types:check`.

## Guides (the team wiki)

Written guides for the Media Team, called "Guides" on screen (the word "wiki" stays in URLs and code). Everyone on the team can read them; coordinators write and tidy them. The text lives in D1, not in this repo.

| Route                      | What it does                                                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/wiki`                    | Guides home (team role): a search field, "Something's wrong?" (the `troubleshooting` guides), one card per top-level guide, recently updated.                                                              |
| `/wiki/<slug>`             | One guide: breadcrumb, summary, badges, last edited line, the body, "Who to ask", child guides, Previous and Next. Unknown or archived slugs are a 404 (coordinators see an archived guide with a notice). |
| `/wiki/search.json`        | The search entries (one per guide and per h2/h3 section), `cache-control: private, max-age=60`.                                                                                                            |
| `/wiki/asset/<id>`         | An uploaded picture's bytes: long private cache, `nosniff`, and a sandboxing CSP on SVG.                                                                                                                   |
| `/admin/wiki`              | Coordinators: every guide as a tree with "Edit", "Move", "Archive" and "New guide"; an "Archived guides" list with "Bring back".                                                                           |
| `/admin/wiki/<id>`         | The editor (`/admin/wiki/new?parent=<id>` for a new guide): fields, toolbar, Write and Preview, a sticky save bar with "What did you change?".                                                             |
| `/admin/wiki/<id>/history` | Every saved version, newest first, with "View" (rendered, plus a line diff against the current text) and "Restore this version" (makes a new version).                                                     |
| `/admin/wiki/upload`       | Picture upload (POST, same origin, coordinator only). Answers JSON `{ok, url}` or `{ok:false, message}`. png, jpeg, webp, gif and svg, 700 KB at most; the editor shrinks big photos in the browser first. |

**Where the content lives.** D1 tables `wiki_pages`, `wiki_revisions` and `wiki_assets` (`migrations/0008_wiki.sql`), app-owned like `enquiries`: the rota sync never touches them. No guide text is committed to the repo; fixtures and tests use invented placeholder content. A guide's `slug` (for example `sound/desk-basics`) is set when it is created and never changes on rename or move, because emails link to it. The tree is `parent_id` plus `position`. Archiving sets `archived_at`; nothing is deleted. Every save adds a row to `wiki_revisions`, and a save made on an out-of-date copy is refused (`stale`) so nobody overwrites someone else's work. Every write action checks the coordinator role again. Code: `src/lib/server/wiki.ts`, `src/lib/wiki/` (parser, search, diff), `src/lib/components/wiki/`.

**What authors can write** (Markdown, parsed by `src/lib/wiki/markdown.ts`):

- `##`, `###`, `####` headings (each gets a copy-link button), paragraphs, bulleted and numbered lists, tables, code, quotes, rules, bold and italic.
- A callout: `> [!tip]`, `> [!note]`, `> [!warning]` or `> [!fix]`, with an optional title after the tag. They show as Tip, Good to know, Careful and If this goes wrong.
- Steps: a top-level numbered list becomes big tickable rows (ticks stay on that device only).
- An expandable section: `<details><summary>Title</summary>` ... `</details>`, with Markdown inside.
- A picture: `![describe it](/wiki/asset/<id>)` (or an `https:` address). Click to enlarge.
- A video: a bare YouTube link alone on its own line. It plays through `youtube-nocookie.com` only after "Play video" is pressed.
- Links: `https:`, `http:`, `mailto:`, `tel:`, `/...` and `#...`. Any other HTML is shown as plain text.

**Search.** `/wiki/search.json` is fetched once when the palette first opens (Ctrl or Cmd+K, "/" outside a field, or a Search button), then `searchWiki` runs in the browser on every keystroke. It matches whole words, word starts and small typos (no library); symptoms ("what people might type when it goes wrong") weigh most, then titles, headings and text. The last copy is kept for offline use.

**Seeding from local drafts** (a one-off import; the drafts stay outside the repo):

```sh
node scripts/wiki-seed.mjs <draftsDir> <out.sql>
npx wrangler d1 execute crestview-media-hub --remote --file <out.sql>
npx wrangler d1 execute crestview-media-hub --remote --command "SELECT id, size, length(bytes) FROM wiki_assets WHERE size != length(bytes)"
```

The check query should return no rows. The script upserts by slug and only overwrites a page whose last editor is still `Import`, so coordinators' edits survive a re-run (`--force` overrides that). It prints counts and the drafts' `check:` flags, never page text. Back up D1 first if the guides already hold edits.

**One new dependency:** `marked`, used for its lexer only. Its HTML output is never used and guide content is never rendered with `{@html}`: `WikiBody` draws the parsed tree with Svelte elements.

**Offline and print:** pages, search data and pictures under `/wiki` use the same network-first, last-good-copy rule as `/my` and are emptied on sign-out. Printing hides the frame, opens every expander and shows steps as empty boxes.

## Design rules

Readers are mostly 60 to 80: 18px body text, buttons at least 52px tall, plain words, no eyebrow labels, nothing that only works by swiping, full motion (page transitions, hover and press feedback, sheets) that stops completely when the phone asks for reduced motion. Each job has a colour (Sound teal, ProPresenter blue, Stream plum, Camera violet; red and green are kept for the Live and Next status lamps) and each service has one (Contemporary sky, Traditional navy), always next to the name. Newsreader for page titles and story headlines only; Figtree for everything else. The full system (tokens, frame, motion, components, page templates) is in `docs/DESIGN.md`.
