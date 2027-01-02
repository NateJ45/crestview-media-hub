# Performance

How fast the hub is, how to measure it, and the budgets it keeps.

## Reading Server-Timing

Every response the Worker renders for a signed-in person carries a `Server-Timing` header
(`src/lib/server/timing.ts`, `timingFor`, set in `hooks.server.ts`). Signed out there is none
(2026-12-04): on the sign-in pages the query count would differ between an address on the Roster
and one that is not. To measure a public page, open it while signed in:

```
server-timing: db;dur=41;desc="7 queries, 2 shared, 58ms summed", total;dur=63
```

- `db;dur`: wall time with at least one D1 call in flight, what the request really waited.
  Calls that overlap count once, so it is never more than `total`.
- `queries`: D1 round trips made (a `batch` counts once); `shared`: identical reads answered
  from the request's read cache instead.
- `summed`: every call's time added up. Far above `db;dur` means the calls already overlap;
  close to it means they run one after another and are worth starting together.
- `total`: the whole request inside the Worker, from the hook to the response.

Open DevTools, Network, pick the document or its `__data.json`, Timing tab. Or from a console:
`(await fetch(location.pathname, { cache: 'no-store' })).headers.get('server-timing')`.

Counts and times only: no SQL, values, person or query string is ever in the header or the log.

## Logs and traces

Workers Logs is on (`observability` in `wrangler.jsonc`). The hook logs two kinds of line:

- `{"slow": "<route id>", "method", "ms", "queries", "dbMs"}` for a request over 1 second.
- `{"error": "<route id>", "status", "message"}` for a crash or a 500 and up.

Read them in the Cloudflare dashboard: Workers, `crestview-media-hub`, Logs.

Automatic traces are on for both Workers (`observability.traces`, since 2026-12-03): every
request gets a trace with a span per D1 query, R2 call, service binding and `fetch`, in the
dashboard under Workers, the Worker, Traces. Use it to see which calls in a slow request ran one
after another. Sampling is 100% (`head_sampling_rate: 1`). Traces and logs share the paid
plan's included observability allowance (50 GB ingested a billing cycle, then $0.25 a GB);
the two hub Workers made about 34,000 requests a week in December 2026, a few GB a month at
most. If traffic grows a lot, lower `head_sampling_rate` before it nears the allowance.

Source maps go up with every deploy (`upload_source_maps: true` in both `wrangler.jsonc`
files). The Worker's map chains through the SvelteKit server build, so a stack line in Logs or
a trace names the real file (`src/lib/...`, `src/routes/...`), not `_worker.js`.

## The per-request read cache

`instrumentD1` (`src/lib/server/timing.ts`) also shares identical reads inside one request:
the same SQL with the same bound values, sent by `first`, `all` or `raw`, goes to D1 once and
every caller gets its own copy (`structuredClone`), so mutating a result never leaks. Any write
(`run`, `batch`, an `INSERT ... RETURNING` or anything that is not a plain `SELECT`/`WITH`)
empties the cache before and after it runs, so a read after a write is always fresh. Nothing
survives the request. The header's `shared` count is how many reads it saved.

Housekeeping writes that several loaders call (closing expired swaps) go through
`oncePerRequest(key, fn)`: one sweep a request.

## Audit, 2026-12-03

Method: production `Server-Timing` for the public pages (5 runs each, median); a local build
(`wrangler dev`, fixture rota, `scripts/dev-session.mjs` coordinator, `npm run dev:seed`)
crawled every static page route with a session for the D1 call counts. Local time is SQLite on
disk, so the counts, not the milliseconds, are what carry over to production, where each call
is a network round trip.

Findings and fixes:

1. **Public home: 176 D1 calls, 3.0 to 3.7 s.** `loadPage` looked up every `media:` ref with its
   own `getMedia`, one after another (two or more calls each). Now `pageMedia` reads them all with
   `getMediaMany` (one `IN` query plus one holds check) and posters in a second.
   `public-pages.perf.spec.ts` pins it.
2. **About 150 schema calls on every fresh Worker.** Better Auth checked every table's columns
   and indexes on its first session lookup. Off (`advanced.database.validateSchema: false` in
   `auth.ts`): our migrations own the schema.
3. **The same reads many times a page.** Layouts and loaders each read settings, links, people,
   training, services and published documents on their own (one team page sent "published
   documents of a kind" 32 times). The read cache above shares them.
4. **Writes on every page view.** `expireSwaps` ran three times per request; now once.

D1 calls per page, averaged per area (local crawl, 109 routes):

| Area                    | Routes | Before | After | Heaviest                       |
| ----------------------- | -----: | -----: | ----: | ------------------------------ |
| Team (`/my`, `/wiki`)   |     41 |     72 |    54 | `/my/for-you` 193 to 130       |
| Coordinator (`/admin`)  |     56 |     35 |    30 | `/admin` 109 to 93             |
| Worship                 |      3 |     35 |    29 | `/worship-team/order` 40 to 30 |
| Public pages, signed in |      9 |     17 |    15 | `/` 25 to 22                   |

Production, public pages, median of 5 (whole request as the browser saw it):

| Page        | Before   | After  | D1 calls  |
| ----------- | -------- | ------ | --------- |
| `/`         | 3,687 ms | 283 ms | 176 to 17 |
| `/creative` | 1,445 ms | 211 ms | to 11     |
| `/watch`    | 203 ms   | 169 ms | 10 to 9   |
| `/sign-in`  | 268 ms   | 163 ms | 10 to 6   |

Home at phone size after: TTFB 257 ms, LCP 1.27 s (was about 7.5 s), CLS 0.

Client JavaScript: public blocks, `pwa` and the root layout imported ui components through the
barrel (`#lib/components/ui/index.js`); a Svelte component with styles counts as a side effect,
so the whole signed-in kit came along. Direct imports cut the home's static JS from 745 KB to
586 KB (uncompressed); `public-imports.spec.ts` keeps it so. Still on the home: the block
renderers (185 KB, every block type) and `marked` (49 KB, inline text).

What is left (the reads are now all distinct; the cost is breadth):

- Every team page derived the game layer in its layout: done in round two (below).
- `/my` and `/my/for-you` gather every notice source on each view (`FOR_YOU_SOURCES`).
- Most loaders already run their reads together (`Promise.all`), so waiting time is the number
  of sequential steps, not the call count. Check `total` in the header before optimising a
  page with many calls.

## Measuring locally

Local D1 is SQLite on disk: a call takes about a millisecond and the miniflare runtime queues
calls that would overlap in production, so local times hide the round trips. Add
`D1_SIM_MS=30` to `.dev.vars` and every D1 call in a request to `127.0.0.1` or `localhost`
waits that long first (`simulateD1Latency` in `timing.ts`, 0 to 500, ignored for every other
host and unset in production). Then a page's local `total` tracks how many waits it makes in a
row, which is what production pays. Remove the line when done.

## Round two, 2026-12-03

With `D1_SIM_MS=30`, a local build, a fixture coordinator and every GET page route (102):
average server time from 573 ms to 272 ms. Biggest moves: `/my` 1253 to about 500 ms,
`/admin/enquiries?view=weeks` 1159 to 384, `/admin` 845 to about 470, `/my/gear` 652 to about 250.

1. **The game layer loads only where it shows.** The team layout no longer derives XP (about
   15 reads) on every page. It sends `xpLazy`; after the page draws, `xpRailStore`
   (`src/lib/xp-rail.svelte.ts`) fetches `GET /my/learn/xp` once (the rail menu's level
   and any moment), again on entering or leaving `/my/learn` and at most every 3 minutes.
   The Progress page and the Academy still derive their own.
2. **Session cookie cache.** Better Auth keeps the signed-in session in a sealed cookie for
   60 seconds (`session.cookieCache`, `SESSION_CACHE_SECONDS` in `auth.ts`), so most
   requests skip the session and user reads. The cost: "Sign out other devices" reaches a
   device that is open right now within a minute rather than at once. Every request still
   checks who may sign in (`accessFor`).
3. **Chains cut into one step.** Loaders that read one thing, then another that did not need
   it: the team, admin and worship layouts, `/my` (the home base's reads start beside the
   Sunday chain, and only while `teamFocus` is on), `/my/this-sunday`, `/worship-team`,
   `/admin`, the rail (`confirmationsOfFrom`), My Sundays (`ticksFrom`), This Sunday
   (`confirmationsBetween`), `withAway`, `currentRun`, `newPeople`, the coordinator
   week checks and the home data.

What is left: `/my/for-you` and the bell gather every notice source on each view
(`FOR_YOU_SOURCES`, about 20 reads in parallel); the signed-in public home is about 450 ms
locally.

## Instant revisits, 2026-12-04

Going back to a page waited for its data every time. Now the last copy shows at once and the
fresh data replaces it in place (rules: docs/REFERENCE.md "Install and push", "Instant revisits").

What is kept where:

- **In the tab, memory only** (`src/lib/instant.ts`, wired in `src/hooks.client.ts`): the
  `__data.json` of plain list and report pages (`isInstantMemory`; never an editor, detail or form page, so a refresh cannot re-seed fields while someone types), up to 5 minutes old, 30 entries, 1 MB each.
  Gone on reload; emptied by any write, any sign in or out, and a change of `x-cv-who`.
  It includes a few `/admin` reports and lists, since nothing touches disk.
- **In the service worker, on disk**: only `isInstantSaved` (guides, `/my/help`), which were
  already saved for offline. The saved copy answers first (`x-cv-stale`), the worker fetches the
  network copy behind it, saves it and posts `cv-fresh` only if it differs.
- **Never stale**: `/my`, This Sunday and its order, the checklist, "I'm here", cover, swaps,
  availability, check-in, problems, details, settings, For you, quizzes and exams, the live
  run; in `/admin` Today, Schedule, Roster, Setup, People, Enquiries, Faults, Shoots, Events,
  Training, Away, Draft, Live. `instant.spec.ts` lists them.

The swap is `invalidateAll` once the visit has settled on the page: the same components with new
values, no animation, so there is no jump and nothing for reduced motion to change. If the fresh
data equals what was shown, nothing happens.

Measured with a local build (`wrangler dev`, fixture Sam), headless Chromium, click to the
target page's content, milliseconds; three revisits each (`/my/rota`, `/my/team`,
`/my/learn/library`). The data request was delayed 200 ms to stand in for production latency
(local D1 answers in about a millisecond):

| Size                  | Before (revisit) | After (revisit) |
| --------------------- | ---------------- | --------------- |
| Phone 390 px, +200 ms | 246 to 265       | 12 to 20        |
| Desktop 1440, +200 ms | 249 to 263       | 12 to 18        |
| Phone, no delay       | 41 to 54         | 6 to 18         |
| Desktop, no delay     | 34 to 57         | 8 to 20         |

First visits are unchanged (about 250 ms with the delay). Checked in a built app:
`scripts/pwa-check.mjs` passes, and a guide's data came from the worker marked stale, in the
same tab and after a reload, with the fresh copy fetched behind it.

## Shared cache, 2026-12-04

The per-request cache forgets everything when the response leaves, so a Worker asked for the
same settings, published documents (links, glossary, order, job wording, staff...) and rota
mirror rows on every request. These change rarely: the mirror only when the 5-minute pull finds
a new Sheet version, documents when a person saves or publishes.

Design (all in `src/lib/server/timing.ts`, inside the existing D1 wrapper, so no call site changed):

- **What is kept.** A plain `SELECT` whose every table is in `SHARED_TABLES`: `documents`,
  `people`, `services`, `away`, `draft`, `training`, `checklists`, `meta`, and the sign-in list
  and switch `av_leaders`, `av_access` (AV rota step A4), the teams' own words `teams`, and the
  guides `wiki_pages` (2026-12-19). The result is kept in
  the Worker's memory, keyed by SQL plus bound values, handed out as a copy. A read that joins
  or selects from any other table (a person's confirmations, ticks, progress, roles, `role_grants`)
  is never kept, so nothing about one person's own rows crosses to another. Limits: 300 entries,
  4,000,000 characters an entry and 12,000,000 in all (2026-12-05, "The course list"), and a
  30-minute age as a safety net only (5 minutes until 2026-12-05: with requests spread over many
  Workers, most found their copy expired, so pages ran about 107 queries instead of about 70).
- **How it stays right.** `data_version` (migration 0138) has one counter per shared table. A
  request that wants a kept read first reads all counters (one tiny D1 call, shared by every
  cacheable read in that request), and a kept copy is used only if its table counters equal the
  current ones. So it works across many Workers: there is no timer to wait out.
- **Every write bumps.** A `batch` that writes a shared table carries the bump statements in the
  same batch (data and counter change together, no extra round trip), which covers `upsertSnapshot`
  (the pull and every `callAction` re-sync). A single `run`, or an `INSERT ... RETURNING` read as
  `first`/`all`, bumps right after it succeeds. Writes are found by parsing the SQL
  (`INSERT`, `REPLACE`, `UPDATE`, `DELETE` of a shared table), so settings saves, document save and
  publish, page schedules and roster/setup edits are covered without each one knowing.
- **Order matters.** A reader takes the counters first, then the data, and stores the copy under
  the counters it saw; a write racing it can only leave a copy stored under an old counter, which
  the next request discards.
- **Rules for new code.** Never add a table to `SHARED_TABLES` that holds one person's own rows.
  A write that does not go through `env.DB` (a migration that changes `documents`, `wrangler d1
execute`, `scripts/restore-backup.mjs`, which now does it itself) must also run
  `INSERT INTO data_version (name, v) VALUES ('documents', 1) ON CONFLICT (name) DO UPDATE SET v = v + 1`.
  `data_version` itself is left out of backups.
- **Reading it.** `Server-Timing` gains `N cached`: reads answered from memory. `queries` still
  counts the stamp read. `SHARED_CACHE=off` in `.dev.vars` (localhost only) turns it off to compare.
- **Tests.** `shared-cache.spec.ts` (over `d1-sqlite.testutil.ts`): a second request is served from
  memory with only the stamp read; a single write, a batched write, an `INSERT ... RETURNING`, a
  write through another Worker's binding and a write inside the same request are all seen by
  the next read; a table that is not shared is never kept.

Production before the change (median of 7, `Server-Timing` as a browser sees it, this PC at CMH):

| Page        | D1 calls |  total |
| ----------- | -------: | -----: |
| `/`         |       19 | 167 ms |
| `/creative` |       13 | 122 ms |
| `/watch`    |       12 | 131 ms |
| `/learn`    |       12 | 138 ms |
| `/try`      |       12 | 127 ms |
| `/sign-in`  |        9 | 139 ms |

After (deployed 2026-12-04, PR 385): not measured with the same method, because `Server-Timing`
is now sent only to signed-in requests (the "Moving between pages" change), so a signed-out
fetch no longer shows the call count. All public pages answer 200 on the live site (median of 9
wall-clock fetches from this PC: `/` 341 ms, `/creative` 269, `/watch` 277, `/learn` 335,
`/try` 278, `/sign-in` 260, against 167 for `/api/health`, which is the network floor here).
To read the saving, open a signed-in page twice and compare `queries` and `cached` in the
`Server-Timing` header: the second view should show `cached` above 0 and fewer `queries` than
the first. Not measured: signed-in pages, with `D1_SIM_MS` (the local setup was not available in
this session).

## Moving between pages, 2026-12-04

What a click inside the signed-in areas costs, read from the `__data.json` requests SvelteKit
makes (local dev, a fixture person, `/my` to `/my/rota` to `/my/this-sunday` to `/my`):

- **The layouts do not re-run on a click.** Each request asked for the page only
  (`x-sveltekit-invalidated=001`). The root, team and admin layouts read `url` only inside a
  guard's refusal (`guard` in `access.ts` builds `next` from it) or as `url.origin`, so
  SvelteKit does not count it as a dependency. Keep it that way: reading `url.pathname` or
  `url.search` in a layout load outside a refusal makes every click re-run the whole frame.
  The guest gate in `(team)/+layout.server.ts` is the one place that does, and only for
  someone off the rota.
- **The bell re-ran the whole frame after a click.** `NoticeBell` called
  `invalidate('hub:notices')` after every navigation (at most every 15 seconds), which
  re-runs the team or admin layout load: a second request (`...=010`) with the rail, faces,
  tours and the rest, racing the person's next click. Now a navigation refreshes it at most
  once a minute and only in an idle moment (`requestIdleCallback`); coming back to the window
  still refreshes after 15 seconds, and the live connection still reloads it on a rota change.
- **Page code is fetched before the tap.** The top bar, the phone bar and every
  `ui/Tabs` strip carry `data-sveltekit-preload-code="viewport"`: a destination's JavaScript
  downloads once its link is on screen, so a tap waits only for the data. Data still preloads
  on hover or touch start only (`app.html`): preloading it for every visible link would
  multiply the D1 reads on each view.

## Streaming, 2026-12-04

A loader awaits what the first screen needs and returns a secondary card as a promise; the page
draws it with `ui/Streamed` (2026-12-20, before that a bare `{#await}`; DESIGN.md "Waiting") and a `Skeleton` (the repo's calm stand-in: `delay={0}`, same card, no
shimmer, still under reduced motion) so the card keeps its place. `streamed()`
(`src/lib/server/stream.ts`) starts the read at once and turns any failure into a safe empty
value, so a streamed promise can never reject unhandled; every `requireCan` still runs before
it starts.

Measured with `D1_SIM_MS=30`, a local build, a fixture admin, median of 5 after a warm-up.
`total` is the Server-Timing header (the loader, until the response starts), `first byte` is
what the browser waits for, `all bytes` includes the streamed parts:

| Page                                | `total` before | `total` after | first byte before to after | all bytes before to after |
| ----------------------------------- | -------------: | ------------: | -------------------------: | ------------------------: |
| `/my/for-you`                       |            802 |           569 |                 812 to 576 |                821 to 582 |
| `/admin/people/<name>`              |            934 |           504 |                 943 to 510 |                951 to 546 |
| `/admin/people/<name>?tab=learning` |           1035 |           515 |                1052 to 522 |               1059 to 558 |

(`/my/settings`, which streams nothing, was 448 before and 425 after: that is the noise.)

- `/my/for-you`: the "Coming up" card (meetings, your Sundays and shoots) streams. Its three
  chains now start together and beside the inbox list instead of after it.
- `/admin/people/<name>`: the Academy level card (about 15 reads) and "What they see" with its
  teams stream. The first-Sunday, under-18, interests and thanks reads were one after another;
  they are awaited now, but together. A failed streamed read says so with "Try again"
  (or hides the level card) and never a 500.

Looked at and left alone, with the reason (the fix there is not streaming):

- `/admin`: with per-read timings, `overviewOnce` (about 210 ms, four steps) is the long pole
  and every other read finishes inside it, and the "Needs you" queue (the lead) is built from
  all of them, so there is no tail to stream. Making it faster means fewer steps in
  `overviewData`, or reusing the rail's copy.
- `/my`: the ticket (the lead) needs the Sunday chain; the other reads already run beside it.
  The page sits about 90 ms above the layout floor, and what is left is the order-arrived read
  after the Sunday chain, which feeds the ticket's own note.
- `/admin/report`, `/my/this-sunday`, `/admin/recap` and the other pages over 300 ms: read, not timed read by read. Their secondary reads already run beside the lead read, so streaming them would not shorten the wait; most of the time is the frame (layouts), which is the navigation work above.

## Live check, 2026-12-04

After all four parts were deployed: a coordinator signed in on the live hub, Chrome on this PC
(requests entered at CMH), 16 signed-in pages, the full `__data.json` of each (every layout
plus the page, what a first visit or reload costs), 5 rounds. Pages that mark things read on
load (For you, news) were left out. Fetched from a blank iframe so the tab's instant cache
did not answer. `srv` is the `Server-Timing` total, `q` D1 queries, `c` reads answered from
the shared cache.

- **Typical request (57 of 75, all pages but `/my`):** median 245 ms on the server, 384 ms as
  the browser saw it, 29 queries plus 15 shared-cache reads. About a third of every page's reads
  now come from Worker memory.
- **Instant revisits work live.** Fetched through the page's own `fetch`, repeat requests for
  `/my/rota`, `/my/team`, `/my/gear`, `/my/learn` and `/my/learn/library` answered in 0 to 1
  ms from the tab's memory; This Sunday and `/my` still went to the server, as they must.
- **Page code is already there.** After a reload of `/my`, 18 page chunks had downloaded
  before any tap (`preload-code="viewport"`). A tap on This Sunday (never stale) took 507 ms to
  the new page.
- **`/my` is the heaviest page:** median 679 ms on the server, 90 to 100 queries warm.
- **One request in four is slow for a reason not yet found.** 18 of 75 requests, on any page,
  ran about 130 queries and 40 shared reads instead of about 29 and 15, and took a median 613
  ms on the server (848 ms in the browser). The extra is about the same size whatever the page,
  so it is something in the frame or the hooks that runs now and then (a cold Worker, a
  throttled housekeeping step or the session cache running out), not the page itself. Two of
  the five `/my` requests had it too (about 200 queries). Found and fixed the same night: see
  "The slow request in four".

| Page                                  | 1st `srv` / q / c | warm median `srv` / q / c |
| ------------------------------------- | ----------------: | ------------------------: |
| `/my`                                 |    977 / 200 / 73 |             679 / 96 / 41 |
| `/my/rota`                            |     219 / 25 / 13 |             261 / 25 / 13 |
| `/my/this-sunday`                     |     395 / 41 / 16 |             315 / 39 / 18 |
| `/my/gear`                            |     322 / 25 / 11 |             439 / 25 / 11 |
| `/admin`                              |     493 / 79 / 25 |             427 / 79 / 27 |
| `/my/team/people?team=av&view=roster` |    630 / 128 / 47 |             211 / 21 / 18 |
| `/admin/roster`                       |    590 / 124 / 40 |             153 / 20 / 11 |
| `/admin/enquiries`                    |     170 / 22 / 11 |             167 / 22 / 11 |

There is no signed-in production baseline from before 2026-12-04 to compare with: the earlier
audits measured signed-in pages locally only.

## Chat room switching, 2026-12-05

Nathan: switching rooms felt slow next to Discord. Rules and files: docs/REFERENCE.md "Team chat", "Instant room switching".

**Before** (production, a warm Worker, this PC, one switch read from `performance.getEntriesByType('resource')` and each entry's `serverTiming`):

| Step                                           | Starts | Takes         | Server-Timing         |
| ---------------------------------------------- | ------ | ------------- | --------------------- |
| `__data.json` for the room page (mask `0001`)  | 3 ms   | 343 ms        | 277 ms, 17 queries    |
| the old room stays on screen until it lands    |        |               | URL changed at 377 ms |
| `/my/chat/api?room=` (the messages)            | 371 ms | 257 ms        | 186 ms, 16 queries    |
| people, pins, hub, voice (beside the messages) | 371 ms | 195 to 552 ms |                       |

So nothing changed for about 380 ms after a click and the messages arrived at about 630 ms, on a warm Worker and a desktop; a cold Worker or a phone stretches both. The mask `0001` shows the layouts were already skipped: the whole wait was the page's own server load, then a second request for the messages.

**After.** The page has no server load; its details come with the messages in one request, and the tab keeps each room's last answer. Local production build (`wrangler dev`, seeded placeholder rooms), with every hub request held back 400 ms to stand in for the network, click to messages on screen:

| Switch                                  | Before (same 400 ms lag)              | After                                                    |
| --------------------------------------- | ------------------------------------- | -------------------------------------------------------- |
| to a room got ready ahead               | two requests in a row, 800 ms or more | 20 ms                                                    |
| back to a room seen before              | 800 ms or more                        | 20 to 40 ms                                              |
| the first click from the list of rooms  | 800 ms or more                        | about 200 ms before the room screen's code was preloaded |
| a room the tab has never seen or warmed | 800 ms or more                        | one request (400 ms)                                     |

Sixteen switches in a row at 300 to 1300 ms apart, same lag: slowest 29 ms, and no room-list refresh ran during them. Before that was fixed, a click that landed while the list was re-reading its unread counts (an invalidation started by the read marker) waited the full 400 ms: the list is now read again only once the person has settled (`chat-seen.svelte.ts`). The first click from the list of rooms is still 150 to 250 ms in a headless browser on a busy PC with no request in the way: the browser building the room screen for the first time.

Requests per switch: one `api?room=&info=1` (it was `__data.json` plus `api?room=`), then the same people, pins and hub reads as before, after the room is on screen. Opening Chat adds up to six warm-up requests, one at a time, 250 ms apart. On the live site after the deploy (2026-12-05, desktop, warm, twelve switches between two rooms the tab had ready): the address changed 9 to 14 ms after the click with the messages already on screen, no "Loading messages" state, and no `__data.json` request (it was 377 ms to the address change and about 630 ms to the messages).

### What moved after a switch (same day)

Nathan: the chat window flashed and moved slightly on every change of room. Measured with a
layout-shift observer over the first 1.5 s after a press (local build, 300 ms added to every
chat request):

| After a press                                 | Before                              | After |
| --------------------------------------------- | ----------------------------------- | ----- |
| Page transition over the pane                 | a cross-fade on every switch        | none  |
| Messages pushed down by the tool strip (48px) | at about 420 to 450 ms, every visit | none  |
| People column rows growing as cards arrive    | at about 750 to 920 ms, first visit | none  |
| A room opened before in this tab              | the strip shift again               | none  |

Cost: three more GETs per room got ready (strip, people, pins) and the cards for people not
seen yet.

On the live site the same evening: a room opened before in the tab switched in 30 to 42 ms with
no shift, but a room the tab had not got ready (290 to 440 ms to open) still showed the strip
arrive late (48px, about 200px in a room with a welcome card). So the strip now comes inside
the room's own answer (`strip` in `roomPageData`, one request instead of two): locally, with the
strip's own door blocked, the message area is at its final place on the first frame of a room
and the observer records no shift.

Live after that deploy: a room opened before, 36 to 46 ms; a room never opened in the tab, 350
to 1,000 ms; no shift in either. The slow case was only that the tab got six rooms ready. It
now gets every room in the list ready (up to 36, 250 ms apart, again every 20 minutes), three
GETs a room, so a first open is the same as a revisit. (Since 2026-12-19 one GET a room, and spread
out after the first dozen: "Full pass, 2026-12-19".)

## The slow request in four, 2026-12-05

Cause: `short-cache.ts` holds the rail's "Needs you" count and the overview behind it for 20
seconds per Worker. When an entry ran out, the next request rebuilt it inline: about 86 extra
queries before the page could answer. Locally (built app, `wrangler dev`, one Worker) it was
every request at 20-second intervals, whatever the request rate (22 queries and about 25 ms,
then 108 queries and 100 to 250 ms). Live, every Worker keeps its own 20-second clock, so about
one request in four paid it.

Fix: an entry past its 20 seconds but under 5 minutes old is answered at once and rebuilt in
the background, once. Inside a request the rebuild waits until the response is built
(`deferAfter` in `short-cache.ts`, started with `waitUntil` in `hooks.server.ts`): D1 runs one
database's queries one at a time, so a rebuild started beside the page's own reads still held
them up (tried first: 102 queries counted and 100 to 220 ms). Any write still clears the cache
and the next request waits for a fresh count, so the person who changed something sees it at
once; other Workers see it within about 20 seconds, as before. The first request on a fresh
Worker still builds it inline. Tests in `short-cache.spec.ts`.

After, same local test: 29 requests in a row at 22 queries and 20 to 66 ms, no spike. Live,
16 page-only reads of `/admin/schedule` held at about 200 ms (one 458 ms outlier), with no
pattern of one in four.

## Shared reads with `json_each(?)`, 2026-12-05

The shared cache skipped any read with `json_each(?)` in it, because the parser took
`json_each` for a table outside `SHARED_TABLES`. That was every away lookup for a list of rows
(`withAway`) and My Sundays' own services read, on every request. `sharedReadTables` now skips
`json_each(...)` and `json_tree(...)`: they read only the bound value, which is already part of
the cache key. A real table with one of those names still counts as a table. Locally, `/my`
went from 44 queries and about 80 ms to 36 queries and about 40 ms (warm, whole request).

## Public pages, 2026-12-05

Three changes for signed-out visitors, each measured on the live hub from this PC (requests
enter at CMH).

1. **Edge cache** (PR 405, docs/REFERENCE.md "Edge cache"): Workers Caching answers a signed-out public
   page and its `__data.json` before the Worker runs, for up to 300 s, purged by a leaders'
   write, a changed pull and a planned publish. Signed-in requests show `cf-cache-status: BYPASS`.
2. **First screen bytes** (PR 407): the Google Fonts stylesheet no longer holds up the first
   paint (loads as `print`, switches to `all` on load); the film hero's video has no `poster`
   while a still sits under it (the still is the LCP; the poster was a second 300 KB picture
   at high priority); the job clip has no poster (its photo is under it); the Moments strip's
   clip posters wait in `data-poster` until near or idle.
3. **Fewer stylesheets** (this PR): `inlineStyleThreshold: 4096` puts every stylesheet under
   4 KB into the page's `<style>`. `/try` went from 25 render-blocking stylesheets to 8 (the HTML
   grew from 73 KB to 94 KB before compression, and it is edge cached).

Wall clock, median of 9 `curl` fetches (`time_total`, new connection each time). After: the
first fetch was a MISS, the other 8 were HITs.

| Page          | before | after (edge cache) |
| ------------- | -----: | -----------------: |
| `/`           | 404 ms |             170 ms |
| `/creative`   |    330 |                146 |
| `/watch`      |    286 |                137 |
| `/learn`      |    302 |                175 |
| `/try`        |    268 |                156 |
| `/sign-in`    |    269 |                148 |
| `/api/health` |    152 |                153 |

`/api/health` (never cached) is the network floor here, so a kept page now costs about as much
as the connection itself.

Lighthouse 12, mobile (simulated slow 4G and a 4x slower CPU), one run per page. These numbers
move by a second or more from run to run on this PC (other sessions were building at the same
time, and several runs failed with `NO_NAVSTART` and had to be repeated), so read the page
weight and the LCP element as the firm part.

| Page        | LCP before | LCP after 1 | LCP after 2 | weight before | weight after 2 | LCP element after  |
| ----------- | ---------: | ----------: | ----------: | ------------: | -------------: | ------------------ |
| `/`         |     12.2 s |      11.3 s |      10.3 s |    2.2-5.6 MB |         1.4 MB | hero still (`img`) |
| `/creative` |      8.4 s |      11.0 s |       9.5 s |    3.8-7.2 MB |         4.6 MB | headline           |
| `/watch`    |     failed |       7.0 s |       4.1 s |        487 KB |         469 KB | "off air" line     |
| `/learn`    |     failed |      failed |       6.4 s |             - |         775 KB | lede               |
| `/try`      |     failed |       6.4 s |       4.1 s |        487 KB |         470 KB | lede               |
| `/sign-in`  |      6.1 s |       3.6 s |       5.6 s |        2.2 MB |         2.3 MB | a paragraph        |

"after 1" is the edge cache alone, "after 2" adds the first-screen change. TBT stayed under 200
ms and CLS at or under 0.014 on every page throughout. Before the first-screen change the home
LCP element was the video poster; now it is the still, as designed. Home's weight swings
because the hero video (about 0.5 MB) is sometimes fetched inside the test window.

What is left, with the reason it was not done here:

- **Smaller picture widths.** The media library makes only 1200 and 2400 px wide copies
  (`MEDIA_WIDTHS`), so a phone downloads the 1200 copy of the hero (218 KB) where an 800 copy
  would be about a third of that. Adding a width means re-making every library picture.
- **Self-hosted Figtree and Newsreader.** Geist is already in `static/fonts`; the public faces
  still come from Google, a second origin for the CSS and a third for the files. Moving them
  means adding the font files (OFL) to the repo: left for Nathan to approve.
- **The Turnstile check on `/sign-in`** fetches about 1.8 MB from `challenges.cloudflare.com`
  in the test window. It is Cloudflare's own widget; loading it on the first focus of the
  email field instead of at once would take it out of the first paint.
- **Splitting the block renderers** (`PageBlocks` imports all 27 statically) needs a universal
  load that imports the page's renderers before hydration; it was not tried, because with
  the edge cache and the bytes above the JS is no longer what the first screen waits on
  (TBT is low on every page).
- `PageBlocks.css` (160 KB raw, 31 KB on the wire) is one render-blocking file for every
  public page, 93% unused on `/creative`; splitting it follows the renderer split.

## Batching reads started together (tried 2026-12-05, off)

Live, `/my` (with the home modules on, as the hub runs) made about 78 D1 calls for the page
alone and took 470 to 670 ms. The idea: D1 answers one database's statements one at a time and
each call from the Worker is a round trip, so sending the reads a page starts together as one
`batch` should save most of the trips.

`timing.ts` can gather plain reads (`all`, `first`) asked for within three microtasks of each
other in one request and send them as one `batch` (up to 50 statements). Only reads inside a
request; writes, `raw` and anything outside a request run alone. A write sends the waiting reads
first, so they still reach D1 before it. If a batch fails, each read runs again alone. With it
on, Server-Timing counts a batch as one query and adds "N batched". Tests in
`timing-batch.spec.ts`.

Locally (`D1_SIM_MS=6`) `/my` went from 63 round trips to 18. Live it showed no gain: with it on,
`/my` page-only had a median of 792 ms (26 trips carrying about 94 statements) and
`/admin/schedule` 352 ms; with it off again an hour later, 857 ms and 396 ms. Both runs were
slower than the 599 ms and 206 ms measured before it, because other work had landed in between
and most requests reached a Worker whose shared cache was cold (about 107 queries and 10 cached,
against about 70 queries and 47 cached on a warm one). So the comparison says "no measurable
gain", and D1 Insights agrees that per-statement SQL time is tiny (about 0.3 ms) for most reads:
the cost is how many statements a page sends and how big their results are.

So it is off: `setBatching` in `hooks.server.ts` runs only with `D1_BATCH=on` (in `.dev.vars`
locally, a Worker secret live), to measure again without a deploy.

## The course list, 2026-12-05

D1 Insights (`npx wrangler d1 insights crestview-media-hub --sort-by time`) put one statement far
ahead of the rest: `listDocuments` for courses, about 2,600 runs a day at 13 ms each (34 s of D1
time a day). The 31 course rows hold about 2.2 MB (the published copy and the working copy, 1.1
MB each), so every call moved it all, and it was over the shared cache's 200,000-character limit
for one result, so it was never kept.

- `liveCourses` (readers) now selects only `slug`, `published_title` and `published_meta` of
  published rows: half the size, the same courses.
- The home's "what's new" reads `publishedCourseStamps` (slug, title, when), not the whole list.
- The shared cache keeps a result of up to 4,000,000 characters, under a budget of 12,000,000 for
  the whole cache per Worker: the oldest entries go first when either the count or the size is
  over (`putEntry` in `timing.ts`, test in `shared-cache.spec.ts`). The course list is now read
  from D1 once per change per Worker.

## Academy and guides, 2026-12-05

What a tap inside the Academy (`/my/learn`) waits for, and what was changed. Two ways of
measuring, both of the page's own data request (`__data.json?x-sveltekit-invalidated=001`, the
request a click makes while the frame is still good):

- **Live**, signed in, from this PC: five fetches each through a fetch the tab's store and the
  service worker do not answer (an `about:blank` iframe's `fetch`, `x-cv-fresh: 1`). Wall clock
  median and the request's `Server-Timing`.
- **Local**, a production build under `wrangler dev --local` with `D1_SIM_MS=30`, the fixture
  volunteer, and a Playwright script that clicks and logs every request with its time from the
  click.

### Before (live, 2026-12-05)

| Data request                      |       wall clock | Server-Timing `total` | D1 round trips |
| --------------------------------- | ---------------: | --------------------: | -------------: |
| `/my/learn/terms` (no page reads) |            96 ms |                 55 ms |              3 |
| Academy home                      |              222 |                   138 |             17 |
| Library                           |              242 |                   130 |             10 |
| Library, a kind or job chip       |              237 |                   161 |             10 |
| Progress                          |              220 |                    94 |             18 |
| A course                          |              150 |                   135 |              6 |
| A lesson                          | 237 (177 to 448) |                   125 |              8 |

The first row is the floor: the hook and the session lookup with a page that reads nothing.

### What was found and changed

1. **A Library chip went to the server.** The Library's load read `url.pathname` (to ask which
   workspace the page sits in), and SvelteKit counts any read of `url` as "run me again when
   the address changes", so every `?kind=` and `?job=` chip, which only re-slices the list the
   page already holds, cost a full data request (237 ms live). The path is now written out
   (`HERE`), the load depends on nothing in the address, and a chip is drawn from what is held:
   **no request, 30 to 70 ms** (Playwright, local). Rule: an Academy or guide load never reads
   `url.pathname`, `url.href` or `url.search` outside a guard's refusal; ask for one parameter
   with `url.searchParams.get(...)` when the page really depends on it (the lesson's `done`,
   the paths' `job`).
2. **Reads in a row.** The lesson load made six rounds one after another (course, guide,
   your place, your ticks, titles and tries, picture sizes); it now makes three (the course
   with your ticks, tries and titles; the guide; your place with the picture sizes). The exam
   load read tries, ticks and the draw in a row: now together. The Library's "your jobs" and
   workspace reads, and the home's trouble guide and assigned list, each run together. Every
   guard is where it was: nothing is returned before `requireAcademy` and `liveCourseFor`
   (`courseVisibleTo`) pass, and the exam's answers still come back only from its submit.
3. **Home, Library and Progress are warm.** They are the Academy's read-only places the tab
   may keep a copy of (`isInstantMemory`). Any Academy page (`AcademyHeader`) now asks for the
   other places' data once, 1.5 s after it mounts and in an idle moment
   (`warmAcademy`, `src/lib/learn-preload.ts`): GET only, one at a time, at most once every
   five minutes per place, not on Save-Data or 2g, not in a hidden tab. The tab's store keeps
   the copy, so the first tap on one draws at once and the fresh data follows in the same visit,
   as on any revisit. It fetches the page-only request by its address (`placeDataUrl`) instead
   of `preloadData`, which holds one page at a time and, while the frame is being reloaded,
   asks for all three parts (a copy no tap would match).
4. **The next lesson is fetched ahead, once this one is done.** The lesson page preloads the
   lead button's own address (`nextLessonHref`, shared with `LessonFoot`) in an idle moment.
   Never before the tick, because "Mark done, next lesson" is a form post and the copy would
   miss the tick; never the exam, whose load opens the person's draw (a write).

### After (local build, `D1_SIM_MS=30`, median of five)

| Data request              | `total` before | after | rounds of D1 saved   |
| ------------------------- | -------------: | ----: | -------------------- |
| `/my/learn/terms` (floor) |            180 |   174 | -                    |
| A course                  |            270 |   224 | 1                    |
| A lesson                  |            414 |   317 | 3                    |
| The exam                  |            336 |   219 | 2 to 3               |
| Library                   |            289 |   282 | 1                    |
| Academy home              |            337 |   340 | 1 (inside the noise) |

Clicks (Playwright, the same build; "drawn" is the new heading on screen, "data" is when the
data request finished, both from the click):

| Click                           | before                 | after                            |
| ------------------------------- | ---------------------- | -------------------------------- |
| Library chip                    | a data request, 300 ms | no request, 30 to 70 ms          |
| Home to Library, first time     | drawn after the data   | drawn 199 ms, data 274 ms (warm) |
| Library to Progress, first time | 257 ms, after the data | drawn 170 ms, data 217 ms (warm) |
| Lesson to lesson (outline link) | 310 ms                 | 288 ms                           |

The warm rows show the page on screen before its request returns. What is left is drawing
time on this PC and, for everything not warm, the floor above.

### Guides (`/wiki`)

One thing was wrong, and it was most of the wait: the guide page's load began with
`await parent()` to take the guide tree from the guides layout. On the server that runs
every layout load above the page again (root, team frame and guides tree) on each click from
guide to guide, and the browser then throws their data away because it only asked for the
page. Live, a guide's data request was **592 and 630 ms with 39 D1 round trips** (two guides,
median of five) against 105 ms and 4 for the guides home.

The guide page now reads the tree itself (`guideTree` in `server/wiki.ts`, one read, shared with
the layout's on a full page load) beside the guide, and reads the picture sizes, the source
documents and your place together after its checks. `getPageBySlug` (published only), the
archived rule, the course-lesson rule (`courseVisibleTo`) and `seesPrivate` are unchanged.

| Guide data request (local, `D1_SIM_MS=30`) | before | after |
| ------------------------------------------ | -----: | ----: |
| D1 round trips                             |     30 |     9 |
| `Server-Timing` `total`                    | 818 ms |   276 |
| Click, guides home to a guide (Playwright) |    722 |   357 |
| Click, guide to guide                      |    815 |   228 |

A guide someone has opened before is still answered first from the service worker's copy
(`isInstantSaved`); these numbers are the first visit and the fresh copy behind a revisit.
`src/lib/learn-loads.spec.ts` keeps `parent()` and whole-address reads out of every Academy
and guide load.

### What still holds the Academy back (not in this area's files)

- **Background posts empty the tab's store.** `createInstantFetch` drops every copy on any
  non-GET, and three fire-and-forget posts now run all the time: the chat presence heartbeat
  (every page load, then every 60 s), `markResume` and the reading tracker (every lesson and
  guide), and a moment marked seen. So a kept copy rarely lives a minute. Letting those
  beacons skip the clear would make every revisit in the hub instant again.
- **A whole-frame reload about 50 ms after every full page load** (`...invalidated=111` right
  after hydration): about 30 D1 reads, and it throws away SvelteKit's preloaded data.
- **`GET /my/learn/xp` after every click** (the XP rail).
- **The floor**: the hook's own D1 reads run one after another and are now the larger half of
  an Academy click.
- "Mark done, next lesson" is two trips by design (the post, then the next lesson's data).

## The frame answers the press, 2026-12-05

Nathan's test for the hub is a native app: a press should show at once. This pass covers the
pieces every page pays for (the root, team and leaders layouts, the sidebar, phone bar, tab
strips, the page transition, the in-tab store, the service worker and the asset headers).

### Before

Live hub, a leader signed in, Chrome on this PC, link clicks read with
`performance.getEntriesByType('resource')` and each entry's `serverTiming`. Only links were
pressed; nothing was submitted and no chat room was opened. `mask` is the
`x-sveltekit-invalidated` value: one digit per load (root layout, team or leaders layout, page),
`1` means it ran again.

| Click (no hover first)                          | mask         |       data request / server | press to new URL |
| ----------------------------------------------- | ------------ | --------------------------: | ---------------: |
| `/my` sidebar, 9 items, warm                    | `001`        |      123 to 194 / 64 to 147 |       140 to 390 |
| `/my/gear`, `/my/rota` (in the tab's store)     | `001`        |                      0 to 7 |         18 to 60 |
| `/admin` sidebar and tabs, 17 clicks            | `001`        |     91 to 1,254 / 44 to 452 |     220 to 1,387 |
| A press while the bell was re-reading the frame | `010`, `011` | 1,136 to 1,700 / 785 to 842 |   1,165 to 2,135 |

What that showed:

- **The layouts do not re-run on a click** (`001` everywhere): still true, and
  `frame-loads.spec.ts` now fails if a frame load starts reading the path.
- **Nothing on screen changed until the data was in.** The current item in the sidebar, phone
  bar and tab strips only moved when the new page was drawn, so a press looked ignored for
  the whole request (and then 50 to 80 ms more for the View Transition to take its picture).
- **A background refresh of the frame turned a 150 ms click into a second or two.** The bell
  re-read itself with `invalidate('hub:notices')` whenever the window came back (and a minute
  after moving around). That re-runs the whole team layout: 300 to 340 ms on the server warm
  with 32 queries, 800 to 1,060 ms when the request also did housekeeping. A press that lands
  while it is in flight makes SvelteKit ask for the layout and the page together (`011`). Coming
  back to the hub and tapping straight away, the commonest thing a phone does, hit it every
  time. The rail's service clock did the same on a service day (`invalidate('live:data')`).
- **Hover preloading marks Team news as read.** `/my/news` and `/worship-team/news` call `markSeen`
  in their load, and a hover or touch start fetches a link's data. The exam page
  (`/my/learn/c/<course>/quiz`) makes its draw the same way (harmless: the same draw is used
  when the person opens it). `/go/confirm` is safe: `isAutomatic` treats a data fetch as
  automatic. No other load writes on a GET.
- **The two web fonts were asked for again on every page load**: `/fonts/*.woff2` came back
  `max-age=0, must-revalidate` (Workers assets' default for a file with no hash). Hashed build
  files were already `immutable` for a year, the worker precaches the build, and navigation
  preload is on.

### What changed

- **The pressed item is current at once.** `PlaceBar`, `HubNav` and `ui/Tabs` light the item
  being opened from `navigating.to` (`src/lib/nav-pending.ts`: `shownPath`, `shownTab`), and
  the marker slides there (`slideMark` in `motion.ts`, transform only, nothing under reduced
  motion). A change of workspace (My Sundays to Leaders) waits for its data, because that
  frame is drawn from the other layout. The page's own content still waits for its data.
- **A frame refresh never rides on a press** (`src/lib/quiet.ts`, `whenQuiet`): the bell and
  the service clock wait for two (clock: one and a half) still seconds, counted from the ask,
  put off by any press, key or touch and by a page on its way, and give up after 30 seconds of
  someone who keeps going (each page they open brings fresh data anyway). After moving between
  pages the bell waits four still seconds, at most once a minute as before.
- **A page that kept the person waiting arrives sooner.** Once the loading bar is up
  (`NavProgress`, 150 ms) the root layout marks the transition `data-waited` and the old page
  leaves in 60 ms instead of 100 (`--dur-page-out-waited`). An in-place refresh
  (`invalidate`) is not a navigation, so it starts no transition and replays nothing.
- **Frame links to a page that records the visit do not preload data** (`RECORDS_ON_OPEN` in
  `nav-pending.ts`, `data-sveltekit-preload-data="off"` on that link in the sidebar and the
  phone bar). The proper fix belongs to the pages: mark news seen from a POST after the page
  is on screen, then take them off the list.
- **Fonts are cached for a month** (`_headers`, `/fonts/*`, with
  `stale-while-revalidate`). A changed font needs a new file name.
- **Three more read-only pages show their last copy first** (`isInstantMemory`):
  `/my/series`, `/my/brand`, `/admin/all`.

Preload policy, unchanged and now written down: data on hover or touch start for every link
(`app.html`), code for every frame link and tab on screen (`preload-code="viewport"`). Data
for every visible link was looked at again and left off: SvelteKit keeps one preloaded
result, so it would be twenty requests of about 30 queries each to have one of them ready.

### After

Local build (`wrangler dev --local`, fixture leader, headless Chromium, the data request
delayed 200 ms to stand in for production), milliseconds from the click, medians. `current`
is the pressed item wearing `aria-current`, `content` the new page's heading on screen.

| Run                               | current before | current after | content before | content after |
| --------------------------------- | -------------: | ------------: | -------------: | ------------: |
| Desktop `/my`, no hover           |            310 |            11 |            310 |           303 |
| Desktop `/my`, 120 ms hover first |            207 |            32 |            207 |           199 |
| Phone 390 px `/my`, no hover      |            323 |            11 |            323 |           307 |
| Desktop `/admin`, no hover        |            311 |             7 |            311 |           325 |

Back to the window, then a press 300 ms later (phone, data delayed 400 ms): before, the press
asked for `/my` `010` and then the page as `011`; after, the page alone as `001` and the bell's
refresh two seconds after the last press.

### Left for the pages

The frame cannot shorten the data request itself, and that is now the whole wait. For the
page sessions:

- **Pages people act on, shown from memory first (designed, not built).** The risk the rule
  names is a refresh re-seeding a field or a button's state under someone's hands. A first
  paint from the tab's copy would be safe if (1) the copy is marked stale in the page
  (`page.data` carries a flag set by the store), (2) every control that writes is disabled
  until the fresh data lands, with the docked `ActionBar` showing "Checking" in place of its
  button, (3) the fresh data replaces the copy before any press is accepted, and (4) the copy
  is at most a minute old and dropped by any write, as now. That needs each page's forms to
  read the flag, so it is a page change, not a frame one, and it stays off.
- **Stream the slow part.** `/admin/report`, `/admin/gear`, `/admin/recap` and
  `/admin/requests` took 270 to 450 ms on the server for the page alone; "Streaming" above has
  the pattern.
- **News:** move `markSeen` out of the two loads (see above).

**The page answers too (2026-12-10).** When the data is not back within 100ms, `#main` shows the
pressed page's title and a skeleton of its template (`ui/PageShell`, `src/lib/nav-shell.ts`;
docs/DESIGN.md "Page shell while a page loads"), so a slow first visit or a move between
workspaces never looks frozen. It hides the wait; it does not shorten it.

## Team pages, 2026-12-05

Every page under `/my` (not chat or the Academy) and `/worship-team`, measured as a click: the
page-only data request (`__data.json?x-sveltekit-invalidated=001`), its `Server-Timing` `total`
and query count, median of 5, on a local production build (`wrangler dev --local`) with
`D1_SIM_MS=30` and a fixture leader. With the simulation a number tracks how many D1 rounds run
one after another, which is what the Worker pays live. The machine was busy, so read differences
under about 30 ms as noise.

Two things were slow. Views of one page (a tab, a filter) asked the server for data the page
already held, and several loads read in steps what could be read together.

**A view of one page makes no request.** `viewParam` (`src/lib/view-param.ts`) reads `?tab=`,
`?view=`, `?who=` and `?range=` in the page, and the load no longer reads them, so SvelteKit has
nothing to re-run. The address still changes, so a link to a view and the Back button work as
before. Checked in a headless browser at 1280 and 320px: 0 data requests and the new view drawn
in 30 to 125 ms, where each click used to cost the whole request below.

| View switch                                         | Before (request)   | After                               |
| --------------------------------------------------- | ------------------ | ----------------------------------- |
| To-dos: Mine, Open, Everyone, Month, Done, Routines | 310 to 406 ms      | no request                          |
| Shoots: Upcoming, Mine, Past                        | 320 ms             | no request                          |
| Shoots: Pipeline                                    | 465 ms, 17 queries | no request (streamed with the page) |
| Events: Upcoming, Mine, Past                        | 274 ms             | no request                          |
| Services: List, By person, a person                 | 190 ms             | no request                          |
| Your story: Month, Year                             | 190 ms             | no request                          |

The shoots Pipeline needs five more reads than the other tabs, so the load streams it
(`streamed`): the page never waits for it, and the tab shows a row skeleton only if it is opened
before the rows land. `?when=past` on Services still goes to the server: it is different data. Many weeks reads its dates when it is
opened (`/my/schedule/weeks`, eight service days at a time): the same number of reads for two dates as for
twelve, proved in `weeks-grid.spec.ts`.

**Loads read in one step.** A read that needs another's answer is chained onto its promise inside
the one `Promise.all`, and three per-item loops became one query each.

| Page                      | Before     | After      | What changed                                                                                             |
| ------------------------- | ---------- | ---------- | -------------------------------------------------------------------------------------------------------- |
| `/my/settings`            | 457 ms, 11 | 272 ms, 11 | seven reads in steps became one step                                                                     |
| `/my/shoots`              | 320 ms, 12 | 274 ms, 12 | list, kit, spots and chat together                                                                       |
| `/my/shoots?tab=pipeline` | 465 ms, 17 | 283 ms, 12 | pipeline streamed, never awaited                                                                         |
| `/my/todos`               | 406 ms, 10 | 367 ms, 9  | `runRoutines` beside the list; one read for what routines already made, and no write when nothing is due |
| `/my/details`             | 319 ms     | 277 ms     | profile, lock and under-18 view together                                                                 |
| `/my/events`              | 274 ms     | 252 ms     | youth setting, list, guests, chat in one step                                                            |
| `/my/gear/upkeep`         | 281 ms, 12 | 280 ms, 9  | one query for every job's log (`upkeepLogs`), was one per job                                            |
| `/my/brand`               | 235 ms     | 228 ms     | files in one `IN (...)` read (`getBrandFilesMany`)                                                       |
| `/my/this-sunday`         | 477 ms, 19 | 469 ms, 19 | upkeep and crew start early; no step removed                                                             |
| `/my/story`               | 190 ms     | 177 ms     | both ranges from the one read                                                                            |

Also put in one step, with no change outside the noise: this Sunday's order, news, calendar, swap,
the social desk, the recap, gear and the gear map. Unchanged: `/my` (846 ms, 71 queries: already
one step, the cost is breadth), `/my/for-you` (660 ms, 86), the checklist (232), the team
directory (240), galleries (366), series (316), `/worship-team` (270). Pages with no reads of their own
(`/my/check-in`, `/my/problem`) cost about 176 ms: that is the hook.

What is left, in order of size:

- **The hook is the floor**: 5 D1 rounds (about 175 ms with the simulation) before any team
  page's load starts, now the larger half of most clicks in `/my`.
- **`/my` and For you are broad, not deep**: 71 and 86 queries in one or two steps. The win there
  is fewer sources per view or the layout's copy shared with the page, not ordering.
- **Instant revisits**: `/my/story`, `/my/series`, the `/my/galleries` list, `/my/brand`,
  `/my/social/formats` and `/my/social/playbook` are read only and could join `isInstantMemory`.

Rule (CLAUDE.md): a param that only re-slices what the page holds is read with `viewParam` in the
page, never in the load; a layout load must not read those params either, or every tab click goes
back to the server.

## Leaders area, 2026-12-05

Every page under `/admin` except chat, measured as a click inside the area costs it: the
page-only data request (`__data.json?x-sveltekit-invalidated=001`), a signed-in leader.

**How.** Locally: a production build under `wrangler dev` with `D1_SIM_MS=30`, the fixture
snapshot, 75 routes, the median of five runs each (the machine was busy, so a page nobody touched
moves by 20 to 40 ms between runs; read small differences as noise). Live: the same request from
a signed-in tab, reading only, median of three.

**What the pages were doing.** No page had a D1 call per item in a loop on its list. The cost was
rounds: reads awaited one after another that did not need each other, each one a round trip.
Today (`/admin`) was already one round of about 30 reads and is unchanged. Two view switches went
to the server only to re-slice what the page already had.

Local, before and after (ms on the server; D1 calls):

| Page                        | Before   | After    | What changed                                                                                         |
| --------------------------- | -------- | -------- | ---------------------------------------------------------------------------------------------------- |
| Recap                       | 802 (16) | 362 (16) | five rounds became one (`daysP.then`)                                                                |
| Schedule                    | 401 (17) | 312 (16) | swaps, the ask-in-turn switch, confirmations and gaps join earlier rounds (`scheduleData`)           |
| Worship                     | 379 (13) | 236 (13) | documents, alerts and the two switches together                                                      |
| Staff                       | 364 (12) | 305 (12) | one round                                                                                            |
| Media                       | 363 (12) | 257 (10) | one round; video posters looked up from the list already read; filters and search cost nothing after |
| Hub settings                | 328 (9)  | 239 (9)  | revisions beside the document                                                                        |
| Prep (series, loop)         | 320, 316 | 264, 280 | one round each                                                                                       |
| Requests                    | 308 (8)  | 260 (8)  | one round                                                                                            |
| Outside services            | 280 (7)  | 194 (7)  | one round                                                                                            |
| Enquiries                   | 269 (7)  | 220 (7)  | the Roster and shadow plans beside the enquiries (still only with `rota.read`)                       |
| People                      | 265 (7)  | 224 (7)  | one round                                                                                            |
| Meetings                    | 262 (7)  | 230 (7)  | one round                                                                                            |
| Shoots                      | 258 (8)  | 229 (8)  | one round                                                                                            |
| Training (table)            | 177 (5)  | 222 (6)  | now carries the board's progress too, so the first load is one read heavier                          |
| Training, Table to Board    | 170 (6)  | 0        | picked in the browser                                                                                |
| Media, a filter or a search | 364 (12) | 0        | picked in the browser                                                                                |
| Roster, Setup (untouched)   | 181, 177 | 195, 180 | the floor: see below                                                                                 |

Record pages got the same treatment and were not in the run (they need a real id): a picture
(`/admin/media/<id>`, the under-18 reads joined the main round), a meeting, a job path, a gear
map (`getViewMap` reads the map and the open faults together; `impactLinesFor` reads its maps
together, not one by one).

Live, before (server ms, D1 calls): Today 369 (87), Worship 504 (25, cold), Recap 318 (30),
Events 249 (25), Schedule 190 (17), Staff 177 (15), Media 119 (9), People 116 (12), Shoots 114
(6), Enquiries 90 (5), Faults 83 (6), Training board 77 (11), Training 60 (3), Roster 58 (3).

Live, after the deploy the same evening (server ms, D1 calls): Today 399 (66, unchanged code),
Worship 215 (14), Schedule 206 (16), Recap 182 (22), Staff 135 (15), Hub settings 124 (7),
Media 115 (8), Training 105 (4), Requests 86 (5), Meetings 85, People 81 (5), Shoots 81 (6),
Enquiries 81 (5), Roster 44 (3). Recap, Worship, Staff, People and Shoots moved; Schedule,
Media and Today are within the run-to-run spread; Training's first load is heavier, as locally,
and Table to Board made no request.

**Rules this leaves** (CLAUDE.md "Platform rules", Speed):

- Start a load's independent reads together. A read that needs another's answer is chained
  (`docP.then((d) => listRevisions(db, d.id))`) inside the same `Promise.all`, never awaited on
  its own line after it. Capability checks stay exactly where they were: a read someone may not
  have is `can(...) ? read() : null` inside the round.
- A view switch that only re-slices loaded data is picked in the browser from the address
  (`src/lib/admin-views.ts`: `trainingView`, `mediaPick`, `mediaShown`, pure and tested), and the
  page's load does not read that query param, so SvelteKit finishes the navigation with no
  request. Where one view needs data the others do not (Training's course grid), the load reads
  the param inside `untrack`, loads it only when the address asked at load time, and the page
  calls `invalidate('training:grid')` in the rare case it is wanted and missing.
- Report, Rota health and Schedule already switched their views this way.

**The floor is the hook.** The cheapest leaders pages (Roster, Setup: one read of their own, from
the shared cache) still take about 180 ms locally. Timing each D1 call inside one request shows
four reads strictly one after another before the page's load starts: the session, then
`accessByEmail` and what follows it (`resolveViewer`). Live, the session cookie cache answers the
first of them for 60 seconds, so the floor there is about 50 ms. Left for the frame work; noted
in its hand-over.

**Left alone on purpose.** Today's tail is `loadOrderAlerts` (several steps in turn, mostly reads
the shared cache answers). `/admin/faults` (420 ms locally, 14 calls, but 83 ms live) was not taken apart.
No page here was added to `isInstantMemory`: Today, Schedule, Roster, People, Enquiries,
Training, Media and the rest are acted on, so a stale first paint is not allowed
("Instant revisits"); `/admin/all` and `/admin/enquiries?view=weeks` are read-only and could join.

## Warm ahead, 2026-12-05

Measured on the live site first (desktop, warm, real sidebar presses): a revisit to a kept page
(`isInstantMemory`) changed in 8 to 140 ms with no request in front of it, but the first press on
the same pages after a reload took 140 to 575 ms, and 800 to 1,400 ms when the route's code had
to come too. The hook's own share is small: `/api/health` answers in 61 to 76 ms on the server
with 4 D1 calls, 103 to 137 ms in the browser, so the wait is the network trip and the page's
own reads, not the sign-in check.

Three changes in `src/lib/instant.ts` and `src/hooks.client.ts`:

- **Warm ahead.** The frame's read places (`WARM_PATHS`) are got ready, code and data, 1.5 s
  after a page loads: only those this person's page links to, one at a time, stopping for a
  press. REFERENCE.md "Instant revisits" has the rules.
- **Background posts no longer empty the copies** (`isQuietWrite`). Leaving My Sundays posts a
  home mark, and reading, tours, chat and presence post all the time; each used to drop every
  copy, so most revisits were not instant after all.
- **A refresh skips only its own page's copy.** One page refreshing in place used to make every
  other page load from the network for four seconds.

Local production build, placeholder data, every data request held back 400 ms, service worker
blocked, ms from the press to the page:

| Press                                                      |     Before |    After |
| ---------------------------------------------------------- | ---------: | -------: |
| First press on Full rota (before: not yet got ready)       | 456 to 473 | 14 to 22 |
| First press on the Academy, got ready ahead                |          - | 12 to 21 |
| First press on Something's wrong, got ready ahead          |          - |  7 to 11 |
| Back to Full rota when its copy was kept under another key | 425 to 446 |  8 to 14 |
| Back to the Academy after a background mark                |          - |  8 to 22 |

"Before" is a press that found no copy; a dash means that case was only timed after the change.

A press inside the first second and a half, or on a page that is not kept (anything a person
acts on), still waits for its data as before. Cost: one data request per warm place per round
(three to six for most people), each the same GET a press makes. Not yet measured on the live
site.

## Public pages, second pass, 2026-12-05

Measured on the live hub, signed out, before changing anything.

**The edge cache mostly missed.** A kept page was fresh for 300 s and then the next visitor
waited for the Worker. On a quiet site that is most visitors. One pass over the six pages with
`curl` (first byte, new connection each time):

| Page        | edge said | first byte |
| ----------- | --------- | ---------: |
| `/`         | HIT       |     115 ms |
| `/creative` | MISS      |        681 |
| `/watch`    | MISS      |        623 |
| `/learn`    | MISS      |       1031 |
| `/try`      | MISS      |        859 |
| `/sign-in`  | MISS      |        596 |

**Change:** the page rule moved from `s-maxage=300` to
`CDN-Cache-Control: max-age=300, stale-while-revalidate=86400` (`EDGE_PAGE_RULE`,
docs/REFERENCE.md "Edge cache"). After the 300 s the edge answers with the copy it has
(`cf-cache-status: UPDATING`) and asks the Worker for a new one in the background, so a visitor
after a quiet spell gets the HIT cost (about 0.1 s) instead of the MISS cost (0.6 to 1.0 s).
Cloudflare ignores `stale-while-revalidate` beside `s-maxage`, which is why the rule is in its
own header. A purge still empties the copy, so a leaders' change is never held back; the clock
(the Sunday card after a Sunday has passed) can show the older copy to one visitor.

**Lab numbers** (Playwright, phone size, 1.6 Mbps down, 150 ms, CPU 4x slower, median of 3;
harsher than Lighthouse's simulated run, so compare only with itself):

| Page        | FCP   | LCP   | TBT     | weight  | LCP element    |
| ----------- | ----- | ----- | ------- | ------- | -------------- |
| `/`         | 5.8 s | 9.0 s | 987 ms  | 1.4 MB  | hero still     |
| `/creative` |       | 4.0 s | 1716 ms | 1.96 MB | headline       |
| `/watch`    |       | 3.1 s |         |         | "off air" line |
| `/learn`    |       | 2.9 s | 1275 ms |         | lede           |
| `/try`      | 2.5 s | 3.0 s |         |         | lede           |
| `/sign-in`  |       | 2.8 s |         |         | a paragraph    |

CLS was at or under 0.016 everywhere. The `/try` dialog opens with no request at all (the form
is already in the page's scripts): 160 to 610 ms from tap to drawn at CPU 4x.

**What holds the first paint, and why it was not changed here.** Every public page's head has
about 67 `modulepreload` links (about 300 KB on the wire) and 8 render-blocking stylesheets
(58 KB; `PageBlocks.css` is 31 KB of it). Replaying the live HTML three ways:

| `/try` head as                        | first contentful paint |
| ------------------------------------- | ---------------------: |
| served                                |                2488 ms |
| preloads marked `fetchpriority="low"` |                   2424 |
| no `modulepreload` links              |                    912 |

Home went from 3372 ms to 1660 ms the same way, but its scripts finished about 2 s later
(6.9 s to 8.9 s), so the menu and dock would answer later. Two cautions before acting: DevTools
throttling shares the line without honouring HTTP priority, so a real phone may already get
the stylesheets first; and both fixes sit in shared ground (the `preload` option of `resolve`
in `hooks.server.ts`, or a higher `inlineStyleThreshold`, which also makes every signed-in full
load carry its styles). Left for one check on a real slow connection.

Still open from the first pass and unchanged: an 800 px picture width (the phone hero is the
1200 copy, 219 KB, and is the home LCP), self-hosted public fonts, and splitting `PageBlocks`.

## D1 rows read, 2026-12-09

A static audit of full-table scans, checked against the code and with EXPLAIN QUERY PLAN (node:sqlite over the real migrations).

- **Search by meaning no longer reads every vector per search** (`search/ai/meaning.ts`). The decoded vectors for the model are kept in the Worker for 5 minutes (`VECTOR_TTL_MS`, per D1 binding, memory only, never persisted). A search compares in memory, keeps the closest `CANDIDATES` (200), and asks D1 only which of those the viewer may see (`visibleUnit`, uids passed as one JSON parameter because D1 allows 100 bound values). Visibility is still decided in SQL on every search, and the cache holds only kinds that may be sent to a model. A new embedding shows within 5 minutes.
- **Migration 0198** adds indexes only: `search_reads (state, updated_at)`, partial `chat_messages` indexes on `hidden_at` and `taken_down_at`, `push_items (at)`, `push_sends (sent_at)`, `notifications (created_at)`, `notification_reads (at)`, `signin_limits (window_start)`, `member_mail (state, created_at)`, `push_subscriptions (session_id)` and `confirmations (at)`. Each turns a SCAN into a SEARCH for its clean-up or count.
- Still a scan: the oversight count in `chat.ts` that ORs `taken_down_at` with `hidden_at` (leaders only, rarely opened).

## Back and Forward, 2026-12-10

Nathan, on his phone: switching pages, and above all going back, took "multiple seconds" where
other apps switch at once. Read from the code and the live hub (not timed on a phone):

- **The service worker saved before it answered.** For the saved pages (`/my`, This Sunday and
  its order, the checklist, guides, the next Sunday, the booth map, field cards) `teamRequest`
  wrote two copies to Cache Storage and only then gave the page its data. `cache.put` reads the
  whole body before it resolves, so the page waited for the full response, streamed parts
  included, and then for a phone disk write. Every other data request waited for a Cache
  Storage read (the owner check) too. Now the response goes back at once and the owner check
  and copies are written behind it, in one ordered queue so a sign-out's wipe can never be
  overtaken (REFERENCE.md "Install and push").
- **Back always went to the server.** SvelteKit keeps no data for the page you came from, and
  the in-tab store answered only the read pages in `isInstantMemory`, so Back to `/my`, the
  commonest Back on a phone, was a full request (about 680 ms on the server warm, plus the
  phone's network and the worker above). Now Back and Forward answer from the tab's last copy
  of any signed-in page and check it behind; on a page people act on, its controls wait for
  that check (well under a second). The page the app opened on is fetched once, whole, 2.5
  seconds after load, so the first Back has a copy too. REFERENCE.md "Install and push",
  instant revisits (3).
- **Left as it is, with the reason:** a cold Worker is part of the stack (a small team means
  many requests find no warm isolate; the live `/api/health`, one `SELECT 1`, took 170 ms warm
  and about 600 ms on the first tries from this PC). Smart Placement made it worse (below).

Live check the same evening (Chrome on this PC, Nathan signed in, `/my` to This Sunday by a
tap, then `history.back()`, time to the page title changing): Back to `/my` drew in 73 to 94 ms
from the copy, where a tap to a page takes 1 to 2 seconds. The check behind it took about 650 ms.
It always found the data "changed": the calendar feed link on `/my` was signed afresh on every
request (an expiry to the second), so every Back also reloaded the whole frame (mask `111`,
about 770 ms) and held the page's presses for about 1.4 seconds. The link's expiry now counts
from the start of the day (`feedLinks`), so it is the same all day and an unchanged page lets go
as soon as the check lands. A page with any other value that changes on every request has the
same cost: keep page data stable between requests.

Not yet measured on a phone: the next live check should time a Back to `/my` on Nathan's phone
(remote debugging, `performance.getEntriesByType('resource')`).

## Instant taps, 2026-12-10

Nathan asked the same evening for nobody ever to feel they wait for a page. Measured live in his
Chrome after the Back work (a tap on each menu place, time to the page title changing, with the
data request's Server-Timing):

| Where                                                               | Wait                        | Server                                                                     |
| ------------------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------- |
| Opening the app on `/my`                                            | about 2 s to the first byte | 1.1 s                                                                      |
| Crossing My Sundays and Leaders (`/my`, `/admin`, `/my/learn/team`) | 1.5 to 3 s                  | 0.8 to 1.5 s, 200 to 300 D1 queries (the whole frame re-loads)             |
| A first tap on another page                                         | 0.5 to 1.1 s                | 0.15 to 0.4 s, plus a gap of 0 to 0.5 s that comes and goes (cold Workers) |
| A read page already held, Back                                      | about 0.1 s                 |                                                                            |

So a press was only instant where the tab already held a copy and the page was on a short list.
Now (`instant.ts`, `hooks.client.ts`):

- **Every visit draws from the page copy**, not only Back and Forward: a tap, a link, a preload.
  The check behind it runs every time, and a page people act on holds its presses until that
  check lands, as Back already did. The hold is kept per page, so a preload or a warm-up of
  another page never holds the one on screen. (Replaced on 2026-12-11: presses work at once and
  only a write waits for the check; see the end of this section.)
- **Warm ahead covers the whole menu**, not just the read pages: up to ten places this person's
  frame links to, in menu order, one at a time, again every eight minutes while the tab is in
  front. Crossing to the other workspace (`/admin` from `/my`) is one of them, so that crossing
  draws from a copy too.
- **Copies last ten minutes** (was five).
- **The check ignores the answer's own time.** Two values changed on every request, so every copy
  read as "changed" and reloaded the whole frame: the leaders' frame's `loadedAt` (every `/admin`
  page) and This Sunday's `now`. `sameData` leaves out fields named `now` and `loadedAt`. A copy
  shown with an old `now` keeps it until the next real change: at most ten minutes, for relative
  times only.

The same evening, in their own PRs: a skeleton of the destination when there is no copy yet
(761), a lighter frame load (760, "The frame load") and a faster Worker start (758, 132 to
59 ms), plus the app opening on its saved screen (759, 762; REFERENCE.md "Opening the app shows
the saved screen").

Live, once all of it was deployed (Nathan's Chrome on this PC, with the CPU about half busy from
other sessions' builds, so drawing is slower than on a quiet machine):

| Where                                                             | Before                      | After                                                                       |
| ----------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------- |
| Opening the app on `/my` (a reload)                               | about 2 s to the first byte | 11 ms to the first byte, page ready at 61 ms, then the data refresh (`111`) |
| A tap to a page (Rota, To-dos, Details, Insights, Settings, Team) | 0.5 to 1.5 s                | 0.25 to 0.46 s drawn                                                        |
| This Sunday                                                       | 0.5 to 1 s                  | 0.18 s drawn, presses free at 0.5 s                                         |
| `/admin` from `/my`                                               | 1.5 to 3 s                  | 0.13 s drawn, presses free at 2 s (the copy read as changed)                |
| `/my` from `/admin`                                               | about 1.5 s                 | 1.1 s, then 62 to 76 ms after PRs 766 and 767 (below)                       |
| The data behind a held copy                                       |                             | about 1 ms                                                                  |

With the data answered from memory, what is left of a tap is drawing the page.

The crossing back to `/my` was fixed the same night in two steps. PR 766 keeps one copy per
invalidated pattern, so a visit inside the team area no longer pushes out the wider copy a
crossing asks for. PR 767 found the real thief: the sidebar clock's `HEAD /robots.txt` on every
page counted as a write and emptied every copy. Live after both (quiet machine):

| Where                    | Drawn        | Presses free (the check behind the copy) |
| ------------------------ | ------------ | ---------------------------------------- |
| `/admin` from `/my`      | 73 to 139 ms | 0.9 to 3.2 s                             |
| `/my` from `/admin`      | 62 to 76 ms  | 0.7 to 3.9 s                             |
| A tap inside a workspace | 91 to 332 ms | at once on read pages                    |

Render cost was measured too: on a quiet machine a warmed tap draws in 50 to 70 ms and the full
rota costs about 150 ms of script, so no render work was needed (the 4.7-second layout earlier was
a starved CPU). What still waits is the press hold on pages people act on: buttons wait for the
check behind the copy, which is the page's whole server load (0.5 to 1.5 s, longer when it reads
as changed and reloads).

On 2026-12-11 the hold went: presses work at once on every page, and only a write (a save, a
tick, a form) waits for the check behind the copy, at most 6 seconds, with its button showing it
is working. A changed copy still reloads in place, but waits while someone is typing in a field.

After a deploy the first opening goes to the network: the old worker never shows a saved screen
from the newer build (`builtBy`). The app takes the new worker on the next quiet moment or link
press, and openings are instant again from then on.

## Home page, 2026-12-10

`/my` was the heaviest page (live: about 96 D1 queries warm, 680 ms on the server). Measured as in
"Team pages": local production build, `wrangler dev --local`, `D1_SIM_MS=30`, fixture leader with
the seed (`teamFocus` on, so the home base runs), page-only data request, median of 5.

| `/my`  | Before | After  |
| ------ | ------ | ------ |
| Server | 719 ms | 463 ms |
| D1     | 81     | 76     |

A per-query trace showed three things on the critical path, none of them the number of reads:

- **The home's reads started late.** News, chat, faith, invitations, shoots and the rest waited for
  the whole Sunday block (and its order-of-worship step) before starting. `startHomeReads`
  (`home-data.ts`) now begins them as soon as the teams and the live run are known, and the job
  path's resume read (`loadResume`) as soon as the path is. `loadHomeData` takes what was started.
- **The chat card was six rounds deep.** `listRooms` read the made rooms, then the asks, then the
  unread counts, then the direct messages, then the places in turn; the made rooms, asks, direct
  messages and places now start together. `isMinorNow` read the record and the linked children one
  after the other (now together), and `entry` starts it beside the settings. `chatHomeFor` asks
  for the newest announcement as soon as the room list is known. Every chat page gains the first two.
- **The job path waited for the workspace.** `nextLearningStep` read the paths, then the passed
  courses, and only started once the workspace answered. `learningPaths` reads all of it at once
  and `/my` picks the step (`nextStepFrom`) when the workspace is known.

Also `liveAway` (`away-store.ts`) is one statement filtered in code, so the five different away
spans a page asks for share one read (the live rows are few).

Left: the hook's five rounds before the load (about 280 ms with the simulation) are now more than
half of `/my`; the home reads still wait for the teams and live run before starting (one round).

## The frame load, 2026-12-10

Crossing workspaces (My Sundays to Leaders and back) was the biggest wait left: 1.5 to 3 s,
because the team or leaders' layout load re-runs whole. Live Server-Timing before this pass:
`/admin` 237 queries and 1,454 ms, `/my` 299 queries and 808 ms, `/my/learn/team` 218 queries,
of which the frame was 200 to 300 queries and 0.8 to 1.5 s.

### What the frame read

Measured over the real migrations with the fixture seed (`src/lib/server/frame-load.spec.ts` runs
the same loads), the repo's own `instrumentD1` and `withTiming`, `simulateD1Latency(30)`, the short
cache emptied before each run (a workspace change usually lands after it has aged out). Round trips
are Server-Timing's `queries` (shared reads not counted):

| Read (leader)                                   | Round trips |
| ----------------------------------------------- | ----------: |
| The bell's list and count (`forYou`)            |          75 |
| The Needs you count (`needsItems`, overview 15) |          53 |
| Both together (they share the overview)         |         103 |
| The chip's next Sunday (`railSunday`)           |           4 |
| Navigation (`loadFrameNav`)                     |          10 |
| Faces, tours, courses, thanks, meta             | 1 to 4 each |

So the rail was nearly all of it, and none of it draws the frame.

### What changed

- **The frame awaits only what draws it**: who, the navigation (focus, team switch, folded groups,
  whether chat is open, the Band item), the Courses tab, tours, the hub switches (leaders) and the
  chip's next Sunday (`railSundayFor`: it decides whether the chip and "I can't make it" are drawn,
  so streaming it would move the bar).
- **The rest streams** (`streamedLater`, `src/lib/server/stream.ts`): the rail (bell list and
  number, Needs you, live clock), `forYou`, `navCounts`, thanks, faces, chat unread and the sidebar
  card. They start once the response is built (`afterResponse` in `short-cache.ts`, the same queue
  as the short cache's rebuilds), so they never queue in front of the page's own reads, and on
  `/admin` the rail reuses the page's overview. A safety net starts them after 3 s whatever happens.
  A failed one resolves to its empty value, never a 500.
- **The frame draws them in place** (`frameValue`, `railNow`, `src/lib/frame-stream.svelte.ts`):
  no number until a count arrives (never 0, never red), the bell's sheet says "Checking" instead of
  "all caught up", avatars draw the initial, the sidebar card appears in its own place, and a tour
  waits for the rail before deciding whether a live run is on. A refresh (the bell's
  `invalidate`) keeps the last value until the new one is in. Nothing is kept on the server.
- **Fewer writes on every look.** The swap sweep (`expireSwaps`) and the cover-ask sweep
  (`expireRequests`) ran two UPDATEs on every bell and Needs you read, and any write empties the
  request's read cache, so the reads after them went to D1 again. Each now asks with one plain read
  whether anything is due and writes only then (bell 75 to 67, Needs you 53 to 47).

### Before and after (same measure)

| Frame load      | Before: awaited | After: awaited | After: streamed behind the response |
| --------------- | --------------: | -------------: | ----------------------------------: |
| Team, leader    |      113 to 144 |       11 to 16 |                           91 to 116 |
| Team, volunteer |              43 |             10 |                                  33 |
| Leaders, leader |             113 |             12 |                                  91 |

The awaited part's time in the same run went from 217 to 344 ms to 45 to 97 ms for a leader (in
process, so overlapping reads overlap fully; the live numbers are below).

Live, after the deploy (Nathan's leader account in Chrome, data requests with the frame forced to
re-run as on a change of workspace, three each, Server-Timing `queries` and `total`; a cache-buster
on each, since the service worker now answers a repeated `__data.json` from its copy):

| Data request                     | Queries before | Queries after | Server `total` after |
| -------------------------------- | -------------: | ------------: | -------------------: |
| Leaders frame alone (`/admin`)   |      about 200 |      17 to 19 |        192 to 279 ms |
| Team frame alone (`/my`)         |      about 200 |      15 to 25 |        249 to 366 ms |
| `/admin`, frame and page         |            237 |     78 to 110 |        483 to 776 ms |
| `/my`, frame and page            |            299 |    107 to 130 |      622 to 1,698 ms |
| `/my/learn/team`, frame and page |            218 |      18 to 37 |        181 to 475 ms |

The frame is now a small part of a workspace change; what is left is each page's own load
(`/admin` alone was 71 to 101 queries, `/my` alone 79 to 127), which the page sessions own. The
streamed rail's reads (about 100 for a leader) still run after each of these responses, so
back-to-back requests like these load D1 more than a person moving around does.

Left: the streamed rail still costs about 100 round trips a leader each time the frame re-runs
(the bell's 15+ sources and the Needs you queue's 25). It no longer holds up the page, but it
still loads D1; the next cut is sharing the bell's and the queue's rota reads (`services` and
`away` over different spans, six to seven times each) and the settings documents.

## Worker startup, 2026-12-10

A cold isolate runs every top-level import before it answers, so the first tap after a quiet
spell waited on it (deploy log: 132 ms startup, upload 17,762 KiB / 3,775 KiB gzip). Measured
locally with `npx wrangler check startup` (a CPU profile of the built Worker; the figure differs
from Cloudflare's, so compare only like with like).

Finding: `hooks.server.ts` imported Better Auth (2.2 MB of the bundle with kysely, zod,
simplewebauthn and the certificate readers) for every request. Three.js and the Anthropic SDK
were already behind dynamic `import()`.

Change: `src/lib/server/auth-lazy.ts` loads `auth-instance.ts` only for `/api/auth` routes and for
a request that carries a `better-auth.` cookie; a signed-out request has no viewer and never
loads it. `shared-session.ts` holds the two shared-computer helpers `viewer.ts` needs, so the
hook's static imports no longer reach `better-auth`. Keep `auth-lazy.ts` and `hooks.server.ts`
free of static imports of `auth.ts`, `auth-instance.ts` and `better-auth`.

| Local profile                       | Before                 | After                  |
| ----------------------------------- | ---------------------- | ---------------------- |
| Active startup                      | 163 ms                 | 58 ms                  |
| Server code loaded at start (hooks) | 3.17 MB                | 0.63 MB                |
| Upload / gzip                       | 17,783 KiB / 3,804 KiB | 17,783 KiB / 3,803 KiB |

The upload size does not change (the code is still shipped); only what runs at start does. A
signed-in first request still loads Better Auth during that request. Still loaded at start: `marked`
(about 8 ms), the rota and chat modules the hook reads.

## Read replication, 2026-12-11

D1 keeps a read copy of the hub's database in every region, and a request reads from the nearest
copy. It is a setting on the database (`read_replication.mode` = `auto`, turned on 2026-12-11 with
the D1 API; `npx wrangler d1 info crestview-media-hub --json` reads it back), not on the Worker,
and it costs nothing extra: D1 bills the same rows read and written with or without copies. The
primary stays in `ENAM` (eastern North America); writes always go there.

Copies are used only through the Sessions API, so the hub opens one session per request:

- **One place.** `startSession` in `src/lib/server/timing.ts`, called from `hooks.server.ts`
  right after `instrumentD1`. The wrapped `env.DB.prepare` and `env.DB.batch` hand every
  statement of the request to its session, so no call site changed. Outside a request (the cron,
  scripts) statements go to the binding as before, which means the primary.
- **Where a session starts** (`src/lib/server/d1-session.ts`): from the person's bookmark when
  the request carries one; at the primary (`first-primary`) for a signed-in request without one;
  anywhere (`first-unconstrained`) for a signed-out visitor.
- **Reading your own writes.** The bookmark travels in `cv_db`, a first-party cookie (HttpOnly,
  Secure, SameSite=Lax, a day) that holds only the D1 bookmark. A signed-in response stores the
  session's bookmark when it is newer than the cookie's (bookmarks sort oldest to newest, so a
  slower request in another tab never winds it back), so the next request reads from a copy at
  least that new. A request with no sign-in cookie never gets one, and one left over after signing
  out is removed: the edge cache keeps only cookie-free public pages (`edge-cache.ts`).
- **The shared cache stays honest.** Its entries are still keyed by the binding, not the session,
  so every request shares them. The `data_version` stamps are read through the request's own
  session, like the data they guard: a request on a copy that has not yet seen a write reads the
  old stamp and gets the old value, which is what that copy would have given anyway, and a
  request that has seen the write (its bookmark says so) reads the new stamp and reads D1 again.
- **Tests.** `memoryD1Sessions` in `d1-sqlite.testutil.ts` is a binding with `withSession` that
  notes where every statement ran; `d1-session.spec.ts` checks that a request's reads, writes and
  batches run on its session, that the shared cache still hits across two sessions, and the
  cookie rules.

Live, Nathan's Chrome from Columbus, signed in, five runs each straight after each other with a
cache-buster, Server-Timing `db` (wall time with a D1 call in flight), median in ms:

| Request              | Before | After |
| -------------------- | -----: | ----: |
| `/my`                |    587 |   483 |
| `/admin`             |    843 |   645 |
| `/my/__data.json`    |    937 |   555 |
| `/admin/__data.json` |    524 |   520 |

Before: replication already on, no sessions; after: PR #772 live, same tab, about 20 minutes
later. Query counts did not change (83 to 134 on `/my`, 76 to 114 on `/admin`). Medians are lower on three of the four, but the spread inside each set of five is wider
than the gap (one `/my` run took 297 ms, another 1309 ms), so read it as no clear change: from
Columbus the Worker already runs next to the primary in `ENAM`, so the nearest copy is no closer
than the primary was. Replication pays off for people away from eastern North America and takes
reads off the primary when many arrive at once (a Sunday morning); it is kept on because it costs
nothing and changes no answer. What is left for speed here is still the number of D1 calls per
page, not where they go.

## Smart Placement (tried 2026-12-03, off)

Smart Placement (`placement: { mode: "smart" }`) lets Cloudflare run the Worker somewhere other
than where the request came in, near its back ends. It was tried on the hub Worker and taken
off the same day. Once its analysis reached `SUCCESS`, requests entering at Columbus (CMH,
where the team is) ran in Madrid (`cf-placement: remote-MAD`), and every D1 call crossed the
Atlantic. Same machine, same hour, median of 10, Server-Timing `total` in ms:

| Route          | Off, at CMH | On, sent to MAD |
| -------------- | ----------: | --------------: |
| `/`            |         213 |             952 |
| `/creative`    |         117 |             650 |
| `/watch`       |          87 |             385 |
| `/learn`       |          83 |             384 |
| `/try`         |          89 |             383 |
| `/sign-in`     |          84 |             386 |
| `/api/health`  |          20 |             125 |
| `/__data.json` |         183 |             922 |

The `cf-placement` response header says where a request ran (`local-XXX` or `remote-XXX`);
none means placement is off. Do not turn it back on without measuring the same way: from a US
connection, check `cf-ray` and `cf-placement`, and compare by colo.

## Uptime

`GET /api/health` answers `{ "ok": true }` when the Worker runs and D1 can be read (one
`SELECT 1`, no data, never cached) and 503 when it cannot. `.github/workflows/health.yml`
calls `/` and `/api/health` every 15 minutes on Sunday morning (12:00 to 18:59 UTC, which covers
both services in summer and winter time) and every 3 hours otherwise, three tries each, and fails
when either does not answer 200. A failed run opens an issue labelled `health` with the failing
URL and status (or comments on the open one), and GitHub emails the repo owner; the next passing
run closes the issue. Test the issue path with the "Pretend /api/health failed" box on a manual run. It reads the
address from `PUBLIC_ORIGIN` in `wrangler.jsonc`, so the domain move needs no change here. Run
it by hand from the Actions tab (`workflow_dispatch`). It is not a required check.

Cloudflare also watches from the inside: an Observability monitor, "Crestview Media hub: Worker 5xx
errors" (Workers Invocations, `scriptName` = `crestview-media-hub`, `httpResponseStatus` >= 500,
5 or more averaged over 5 minutes, repeats at most hourly), emails the maintainer. Set up
2026-12-03 in the dashboard (Observability, Monitors); it is not in the repo.

## Public pages before the tap, pictures and bundles, 2026-12-11

Three smaller wins beside the signed-in work. No paid service (no Cloudflare Images).

### Public pages loaded before the tap

A signed-out public page names a speculation rules file in a header (docs/REFERENCE.md
"Security headers", Speculation rules): Chrome and Edge prerender one of the six content pages
when a link to it is hovered (desktop) or pressed (phone), and a pointer press opens that copy as a
whole-page load. Checked locally (`wrangler dev`, fixture build): the rules file is accepted, a
hover on "Meet the AV Team" on home starts a prerender of `/av` (`Sec-Purpose: prefetch;prerender`)
and nothing else, and the press leaves the router for a page load. Chromium refuses to prerender
while any DevTools session is attached (`PrerenderingDisabledByDevTools`, Playwright and the
in-app browser included), so the instant open itself is checked by hand in an ordinary Chrome:
hover a team link for a moment, then press it. A prerendered page that is never opened costs one
page request, served by the edge copy for the pages the edge keeps, and is never counted
(Web Analytics starts only when a page is shown).

### Pictures

Every picture was served at 1200 px or wider, even in a 120 px tile, because the library only had
1200 and 2400 px JPEGs. The browser now also makes 480 and 800 px WebP copies at upload, listed
first in `srcset`, and `scripts/media-small.mjs` made them for the pictures already in the
library (REFERENCE.md "Media library", Small sizes). The `sizes` attributes were already right, so
no component changed except the media grid, which had no `srcset` at all.

Picture bytes on the live public pages, 2026-12-11, after `scripts/media-small.mjs` gave all 137
library pictures their copies (the library's first JPEGs came to 14.9 MB, the 800 px WebPs to
5.5 MB). Measured with Playwright, reduced motion, scrolled to the bottom so every lazy picture
loads; video files and posters not counted. "Before" is the same run with the WebP entries taken
out of each `srcset`, which is what the pages served until today (a first pass in the in-app
browser gave home 2,872 KB, but its count of pictures moved between runs, so it is not used).

| Page        | Phone 375 px, 2x: before | After  | Desktop 1280 px: before | After    |
| ----------- | ------------------------ | ------ | ----------------------- | -------- |
| Home        | 1,815 KB                 | 538 KB | 4,570 KB                | 2,503 KB |
| `/av`       | 1,648 KB                 | 722 KB | 4,037 KB                | 1,870 KB |
| `/creative` | 1,208 KB                 | 498 KB | 2,842 KB                | 1,601 KB |
| `/worship`  | 579 KB                   | 224 KB | 1,300 KB                | 807 KB   |
| `/learn`    | 219 KB                   | 219 KB | 219 KB                  | 219 KB   |

`/learn`'s three pictures are not library pictures, so they did not change; `/watch` has none.
The 800 px copy of the home hero is 60 KB (its 1200 px JPEG 218 KB).

Video posters were then the biggest picture cost: each had one JPEG and no small copy. Since
2026-12-11 a video's own poster gets the same 480 and 800 px WebP copies (REFERENCE.md "Media
library", Poster small sizes), and the browser picks one (`src/lib/poster.ts`), counting device
pixels only up to 2: a poster shows for a moment before the clip plays over it, and at 3x every
phone would otherwise fall back to the JPEG. Live poster bytes before, every poster a page names:
home 508 KB, `/creative` 1,013 KB, `/worship` 307 KB. After `scripts/media-small.mjs` gave all 43 own
posters their copies (their JPEGs came to 6,059 KB, the 800 px WebPs to 1,729 KB), the posters a
375 px phone at 2x picks: home 269 KB, `/creative` 358 KB, `/worship` 129 KB. The stained-glass
poster went from 326 KB to 55 KB. The emails keep the JPEGs on purpose.

### Bundles

The biggest client chunks after `npm run build` (raw / gzipped): three.js 575 / 141 KB and GSAP
70 / 27 KB were already loaded on demand (the 3D desk and the motion layer). The next one,
ProseMirror's core (205 / 64 KB), was in the first download of every page with the guide editor
(guides, Recap, First Sunday, meetings, checklists, the page editor, the privacy page, paths, news)
even though the editor's view already loaded on demand: the toolbar and `RichBody` imported the
commands, the schema and the Markdown round trip directly, which pulled the rest in with them. All
of it now comes through one module loaded when the editor starts (`src/lib/editor/rich/kit.ts`):
toolbars name a command as `(k) => k.toggleBold`, never by importing it. First download of
`/admin/wiki/<id>` is 239 KB gzipped after (about 300 before); `/admin/recap` 231, the page editor 255. Left as they are, on purpose: the public pages' block renderer (203 / 61 KB, every public
page needs it), chat's room view (187 KB, the page itself) and the shared signed-in chunk (139 KB). `marked`
(55 / 16 KB) was in every public page for block copy's links, _em_ and **strong**; since
2026-12-11 block copy is read by the hub's own `src/lib/blocks/inline-parse.ts`, which follows
marked's inline rules and is tested against marked's own output (`inline-parse.spec.ts`; all
4,812 strings of live page copy read the same), so marked loads only with the guide editor and
the guides. No charting,
PDF or Word library is bundled: charts are the hub's own components and the file viewer uses the
browser's.

## Budgets

- Server time under 400 ms for any page, public or signed in, on a warm Worker.
- No D1 call inside a loop over items: fetch the set in one query (`IN (...)`) or run the
  calls together with `Promise.all`. D1 is a network round trip from the Worker, so ten
  sequential calls cost ten round trips.
- Start every read the moment what it needs is known: chain a dependent read onto its own
  promise (`aP.then((a) => read(a))`) inside one `Promise.all`, never `await a` and then
  start the rest. Check with `D1_SIM_MS` (above).
- A page load that reads D1 calls its own guard (`requireRole`, `requireCan`) first: SvelteKit
  runs the layout's guard beside the page load, not before it, so an unguarded load still made
  every read for a signed-out visit (`/my` made 47 before its redirect; `route-guards.spec.ts`).

## Measured on real devices, 2026-12-11

Every number above this section was taken on Nathan's PC. The team uses phones, so the hub now
times itself on the devices people actually use and shows leaders the result in Hub upkeep, Speed
(`/admin/feedback?show=speed`; docs/REFERENCE.md "Speed on real devices" has the routes, table and rules).

- **What is timed**, in one browser session out of four (`SAMPLE_RATE` in `src/lib/vitals.ts`),
  signed-in pages only: **tap to page drawn** (`beforeNavigate` to two animation frames after
  `afterNavigate`, the same moment the page is painted), **the slowest press on a page** (Event
  Timing entries with an `interactionId`, the page's Interaction to Next Paint; Safari before 18.2
  has none, so phones on older iOS add taps and opens only) and **opening the hub** (first page
  drawn, counted from the navigation start). A press that starts a navigation can land on the page
  it opened, because Event Timing reports a little late; the numbers are for trends, not one press.
- **What is kept**: day counts in fixed time buckets (25 ms up to 30 s) per route pattern, phone or
  computer, measure and connection (`4g`, `3g`, `2g`, or not said: Safari never says). Percentiles
  are read from the buckets, spreading each bucket evenly, so a median is good to about one
  bucket's width. Nothing names a person; the sender's daily allowance is a hash ("Daily caps").
- **Reading it**: the verdicts use the three-in-four time, as Core Web Vitals do. Tap: Quick under
  400 ms, Fine under 1 s. Slowest press: Quick under 200 ms, Fine under 500 ms (the Web Vitals INP
  limits). Opening: Quick under 2 s, Fine under 4 s. Fewer than five timings say "Too few to judge".
- **Cost**: one `sendBeacon` when a page is hidden; no request while someone is using the hub, a
  bare 204 back (signed in, so the usual Server-Timing only), and no read on any other page.
- **Next**: compare phones with these PC numbers once two weeks are in, and chase the slowest pages
  on phones first (the per-page tables sort by any column).

## A rota write rebuilds the mirror, 2026-12-11

Flow audit package 2 (`docs/flow-audit/PLAN.md`): screens read the rota mirror, and a hub write
only asked the realtime room to rebuild it. Live the room's pull landed about 12 s after a Photo
slot save (the audit log, the two saves in the ten days to 2026-12-11); in local dev, with no
sidecar, it never landed. So a leader's Needs you and Schedule, a member's away tiles and the
Creative grid showed the old rota on the next load.

`requestPull` (`src/lib/server/sync.ts`) now rebuilds the mirror inside the write's own request
(`pullNow`: `refreshMirror` without telling open screens), then asks the room as before. No read
path changed and no per-item query was added: the rebuild is the same handful of reads and one
batched write the pull always made. It writes through `env.DB`, so `data_version` moves and the
shared cache drops its copy of the mirror by itself.

Measured locally (`wrangler dev`, fixture hub, one request each): "I can't make it" 134 to 141 ms
before, 148 ms after, and the rebuild's own `sync` audit row lands about 40 ms after the write's.
An away save went from 58 ms to 126 ms and a Creative slot save from 51 ms to 118 ms (those two
never rebuilt before). Live D1 round trips are slower than local, so expect a few hundred ms on a
write, never on a read.

## Full pass, 2026-12-19

Nathan asked for every page to be fast again. Everything was measured first: 190 addresses on a local
build with `D1_SIM_MS=30`, the live site gently from a signed-in browser, 14 days of real phones and
computers, and Cloudflare's own figures. What had made it slower since the 11 December pass:

- **The guide list went to the database on every page.** `listTraining` was changed on 14 December to
  one `db.batch`. A batch skips the shared cache, and it also emptied the request's own read cache, so
  everything read before it was read again. Two plain reads in a `Promise.all` are kept; a read-only
  batch no longer clears anything (`timing.ts`).
- **The sign-in check was a chain in front of every page**: the counters, the session, the account, the
  Roster row, then roles, teams and linked children, four to six waits. It is one now (below).
- **Opening chat asked for about 100 things at once**, and those bursts are what made D1 answer
  "overloaded" (328 error lines on 19 December).

### Rules that came out of it

- **`keptWhile(db, key, tables, load)`** (`timing.ts`) keeps something BUILT from several tables (the
  list of people chat may draw, everyone's chosen faces, the open places on the Services list) until one of `tables` changes. Every table it
  reads must be in `SHARED_TABLES` or `STAMPED_TABLES`, or it throws. `STAMPED_TABLES` hold people's
  own rows: their counter moves on every write, but a read of them is never kept by itself. The value
  is for everyone, so cut it to what a viewer may see on the way out, never inside `load`.
- **The sign-in check starts with the page** (`expectViewer`, `sessionOf` in `viewer.ts`). A Worker
  remembers only which address and rota name a sign-in had, and uses that to START the access reads
  beside the session check. What those reads say NOW is what decides, on every request; signing out, a
  role taken away and a paused person count at the next request (`viewer-early.spec.ts`).
- **Never `await parent()` in a page load.** It runs the whole frame again on every tap: Tools and
  settings took 388 ms, 138 without. Read the one thing you need (`frameSwitches`, `getHubSettings`,
  `listRooms`); the request shares it with the layout anyway.
- **Never `db.batch` for reads.** Use `Promise.all`.
- **Look before a housekeeping write in a load.** Closing shoot asks nobody answered ran an UPDATE on
  every open of For you; the write emptied the request's read cache, so the page asked again. It now
  looks first, as swaps and slot requests did (`expireAsks`).
- **One wait, not a chain.** Search asked 17 questions one after another and now 7 (the index check,
  who may see what, the synonyms, the pinned rows and the counts need nothing from each other);
  Chat's own settings start beside the room list. The visibility rules are the same code.
- **An index must not tie everything it names together.** Every page imports from
  `components/ui/index.ts`, so the bundler put every chart, table and board into one 50 KB file that
  every signed-in page downloaded. `indexByPiece` in `vite.config.ts` marks that index, and since
  2027-01-02 the block editor's (`lib/editor/index.ts`), as having no effects of its own, so a page
  takes the pieces it uses. A new index that passes heavy components on goes on the same list. The
  search window loads just after the page is up (`AppShell.svelte`), not before it.
- **Getting chat rooms ready is spread out**: still every room (Nathan, 2026-12-05), but one request a
  room instead of three, the first dozen 250 ms apart and the rest 1.2 s apart.

### Checks that keep it this way

- `npm run ui:weight` (CI, after the build): the script each page sends on a first open, against
  `scripts/page-weight.json`; `-- --list` prints every page. Over the limit, look for what can load
  late before you think of raising it. Two pages have a line of their own: a service date and a chat
  room.
- **Code only some people press for comes late** (2027-01-02): `new Late(() => import(...))`
  (`src/lib/late.svelte.ts`) asks for it with `soon()` once the page is idle and with `now()` when
  something opens; `LatePart` draws it, grey lines first and "Try again" if it does not come, and
  drawing it asks for it, so what opens it has nothing to remember. Ask with `soon()` only where this
  person can use it: the People section's leader panels follow the leader part, and the pick-a-person
  list is asked for only where the page shows a place they may fill. What a service date opens is in
  `components/service/late-parts.ts`, one of each for the whole page: "Your part" for the people on
  that day, the leaders' panels, a shoot's shot list, the planner's document.
- **What only some people see first comes with the page, for them alone**: the order's editor is
  brought by the service date's own load (`[date]/+page.ts`) for somebody who may change the order, so
  the server still draws it filled in and it works at once. Everybody else's page never carries it.
- **A small helper in a big file brings the whole file.** A link to a spot map took the map's drawing
  code along, and a month of dates took all of My Schedule's helpers: they are `spot-links.ts` and
  `month-grid.ts` now. Every page that can underline a glossary word took all the words and their
  meanings, about 10 KB: finding them is `glossary-match.ts`, which a page imports, and `glossary.ts`
  (the words, the editor's fields and checks) is for the server and the editor
  (`glossary.spec.ts` fails if a reading page imports it again).
- **wrangler stays at 4.176.0** (2027-01-01): 4.176.2 and 4.177 send the same files less compressed from
  `wrangler dev`, which the Lighthouse job measures (`/try` 372 KB to 470 KB, score 0.76, floor 0.79).
  The live site is compressed by Cloudflare, not by this.
- **marked stays at 18.4.4** (2027-01-01): 18.4.5 puts five pages about 3 KB over their limits.
- `npm run ui:queries` (CI, the walk shard): how many database reads a tap on each page makes, against
  `scripts/page-queries.json`. Lines only go down by themselves (`-- --update`); raising one is an edit
  by hand, with a reason in the pull request.

### What a page sends, and a slow phone

Script a first open sends (compressed), before > after the UI kit by the piece and the later search
window: `/my` 344 > 279 KB, a service date 432 > 386, a chat room 486 > 424, the live page 507 > 457.
Styles on `/my` 67 > about 45 KB. The public home sends about 5 KB more script than before.

Four more, 2027-01-02:

- **A service date** (`/my/schedule/[date]`) opens with what everybody reads. What only a leader opens (the
  order's editor, the side panels, moving a file, the shot list), "I can't make it" and the week's
  planning pages come once the page is idle (`service/late-parts.ts`, `service/day-panels.ts`, the page's
  own `+page.ts`), each with "Try again" where it does not come: 397 > 327 KB. Its limit followed it down,
  395 > 335.
- **The editor stays home.** A page that only reads (a guide's words, a canvas card) took the whole
  block editor with it through its index: My details 342 > 286 KB, a course in admin 319 > 263, an
  email in admin 322 > 268, Paths 346 > 310, a news post 310 > 273, First Sunday 317 > 302, a chat room
  433 > 418.
- **The live page's crew chat** brings its room in only when there is a crew room to open
  (`components/live/LiveChat.svelte`): 465 > 337 KB, on the phone somebody holds backstage.
- **The page editor** (`/admin/pages/[slug]`) opens on a list of sections, so the box for formatted
  words and the QR code come after it: 335 > 278 KB. The box is fetched as soon as the page is up, so the
  first section opened usually finds it there (`FieldForm.svelte`).

Simulated phone (CPU 4x slower, 1.6 Mbit/s, 150 ms, local build, middle of three), first paint:

| Page              | Before | After  |
| ----------------- | ------ | ------ |
| `/my`             | 1.74 s | 1.27 s |
| `/my/schedule`    | 1.66 s | 1.35 s |
| A service date    | 2.10 s | 1.66 s |
| `/my/learn`       | 1.76 s | 1.23 s |
| `/my/team/people` | 1.63 s | 1.17 s |
| `/my/chat`        | 1.72 s | 1.26 s |
| `/admin`          | 1.86 s | 1.42 s |
| `/sign-in`        | 1.44 s | 0.95 s |
| `/`               | 1.94 s | 1.90 s |

The signed-in pages move nothing after paint (layout shift 0). The public home's film starts at about
5.8 s on this phone, as before; its still picture is up at about 3 s on the live site.

### Tried and dropped, and left as it is

- A smaller (minified) server build: no gain, taken out.
- Loading the help tours after the page: the "?" button needs their words at first draw.
- The five-minute pull (25 jobs) and its schedule: unchanged, except that the search index is compared
  only when a part of it was rebuilt.
- For you reads about 50 separate sources for a leader; it was the slowest weekly page left
  ("The last three, 2026-12-20" below).

### Live, before and after

The live site from a signed-in leader's browser, a few gentle asks each, 2026-12-19 before and
2026-12-20 after both parts were out. Server milliseconds for a whole load (frame and page), the middle
value:

| Page                         | Before | After |
| ---------------------------- | ------ | ----- |
| `/my`                        | 444    | 249   |
| `/my/schedule`               | 251    | 248   |
| A service date (20 December) | 719    | 501   |
| A service date (24 December) | 645    | 459   |
| `/my/team/people`            | 456    | 160   |
| `/my/learn`                  | 689    | 160   |
| `/my/learn/library`          | 247    | 91    |
| `/my/tools`                  | 340    | 79    |
| `/my/chat`                   | 1,528  | 282   |
| `/my/for-you`                | 903    | 489   |
| `/my/todos`                  | 143    | 125   |
| `/admin` (before is one ask) | 986    | 285   |
| `/admin/wiki`                | 281    | 234   |

A tap asks for the page without the frame. Live, the time to the answer, with nothing got ready
beforehand (the middle of five; the server's part in brackets): To-dos 138 ms (47), People 244 (89),
Services 284 (157), Academy 310 (164), Chat 335 (203), a service date 460 to 618 (233 to 315), My
Schedule 489 (203), For you 631 (405). There is no "before" for this one.

**What still missed 400 ms of server time** that day: For you for a leader, and the whole load (not the
tap) of a service date (what came next: "The last three, 2026-12-20"). Locally also `/worship-team/band`, at 401.

Reading live numbers: the first minutes after a deploy are slower, because every copy of the Worker
starts empty; wait about ten minutes. And time a tap with `?x-sveltekit-invalidated=001`: a plain
`__data.json` sends the whole frame, whose last parts are streamed after the page has drawn.

Taps on the simulated phone (CPU 4x, 1.6 Mbit/s): Services 426 > 389 ms, Academy 271 > 273, People
245 > 249, Back 157 > 170; the slowest press 80 ms both times. They were already quick, because a
touch starts the load.

### Every page, before and after

Local build, 30 ms added to each database read, the middle of three, 2026-12-19. Server milliseconds and
reads, before > after. "Tap" is a move inside the hub, "open" a first load. Signed-out pages show the
time to the first byte.

- Taps, 182 pages: typical 283 > 162 ms; over 400 ms: 36 > 7 pages.
- First loads, 182 pages: typical 347 > 217 ms; over 400 ms: 50 > 14 pages.

| Page                                            | As         | Tap ms     | Tap reads | Open ms    | Open reads |
| ----------------------------------------------- | ---------- | ---------- | --------- | ---------- | ---------- |
| `/my`                                           | leader     | 465 > 257  | 65 > 45   | 515 > 270  | 77 > 52    |
| `/my/schedule`                                  | leader     | 276 > 179  | 8 > 8     | 330 > 218  | 27 > 24    |
| `/my/chat`                                      | leader     | 497 > 273  | 29 > 30   | 533 > 373  | 44 > 45    |
| `/my/chat/threads`                              | leader     | 475 > 263  | 29 > 30   | 424 > 318  | 42 > 43    |
| `/my/learn`                                     | leader     | 331 > 215  | 27 > 21   | 443 > 250  | 39 > 31    |
| `/my/team/people`                               | leader     | 394 > 159  | 41 > 21   | 407 > 190  | 55 > 32    |
| `/my/tools`                                     | leader     | 375 > 142  | 23 > 14   | 283 > 234  | 23 > 23    |
| `/admin/wiki`                                   | leader     | 296 > 232  | 11 > 9    | 344 > 293  | 25 > 23    |
| `/admin/content`                                | leader     | 192 > 125  | 9 > 8     | 313 > 228  | 28 > 27    |
| `/admin/media`                                  | leader     | 235 > 162  | 10 > 10   | 315 > 196  | 23 > 23    |
| `/admin/worship`                                | leader     | 157 > 61   | 5 > 5     | 303 > 214  | 19 > 19    |
| `/wiki`                                         | leader     | 222 > 72   | 6 > 5     | 298 > 199  | 19 > 18    |
| `/my/settings`                                  | leader     | 233 > 149  | 12 > 12   | 304 > 215  | 24 > 24    |
| `/my/details`                                   | leader     | 285 > 123  | 14 > 10   | 410 > 201  | 27 > 20    |
| `/my/todos`                                     | leader     | 342 > 220  | 10 > 10   | 352 > 280  | 22 > 22    |
| `/my/news`                                      | leader     | 281 > 228  | 8 > 8     | 315 > 273  | 20 > 20    |
| `/my/for-you`                                   | leader     | 823 > 502  | 165 > 113 | 890 > 525  | 176 > 122  |
| `/my/schedule/2027-01-03`                       | leader     | 608 > 389  | 80 > 65   | 587 > 451  | 91 > 76    |
| `/my/schedule/2027-01-03?tab=people`            | leader     | 577 > 408  | 80 > 65   | 627 > 436  | 91 > 76    |
| `/my/schedule/2027-01-03/print`                 | leader     | 391 > 289  | 25 > 25   | 347 > 248  | 36 > 36    |
| `/worship-team`                                 | leader     | 331 > 239  | 41 > 41   | 500 > 298  | 59 > 59    |
| `/worship-team/band`                            | leader     | 467 > 401  | 24 > 24   | 466 > 356  | 44 > 44    |
| `/worship-team/band/sets`                       | leader     | 404 > 334  | 28 > 28   | 431 > 339  | 49 > 49    |
| `/worship-team/band/me`                         | leader     | 189 > 96   | 7 > 7     | 340 > 264  | 28 > 28    |
| `/admin`                                        | leader     | 657 > 382  | 118 > 79  | 1214 > 434 | 129 > 89   |
| `/admin/all`                                    | leader     | 534 > 146  | 22 > 9    | 403 > 195  | 22 > 22    |
| `/my/schedule?edit=1`                           | leader     | 272 > 158  | 8 > 8     | 312 > 211  | 27 > 24    |
| `/my/schedule?view=weeks`                       | leader     | 298 > 169  | 8 > 8     | 323 > 208  | 27 > 24    |
| `/my/schedule/month`                            | leader     | 212 > 114  | 6 > 6     | 291 > 197  | 17 > 17    |
| `/my/team/people?team=av&view=roster`           | leader     | 389 > 155  | 41 > 21   | 412 > 196  | 55 > 32    |
| `/admin/people/Pat`                             | leader     | 274 > 116  | 11 > 8    | 659 > 448  | 52 > 34    |
| `/admin/people/roles`                           | leader     | 280 > 127  | 13 > 10   | 423 > 229  | 27 > 23    |
| `/admin/enquiries`                              | leader     | 534 > 373  | 30 > 24   | 461 > 332  | 30 > 24    |
| `/my/learn/team?view=levels`                    | leader     | 267 > 187  | 19 > 11   | 356 > 235  | 32 > 23    |
| `/my/learn/team?view=board`                     | leader     | 288 > 180  | 19 > 11   | 410 > 231  | 32 > 23    |
| `/my/learn/team?view=passed`                    | leader     | 276 > 163  | 21 > 11   | 420 > 196  | 34 > 23    |
| `/my/news?manage=1`                             | leader     | 310 > 207  | 8 > 8     | 330 > 260  | 20 > 20    |
| `/admin/setup`                                  | leader     | 202 > 134  | 9 > 9     | 287 > 222  | 23 > 23    |
| `/admin/setup?show=jobs`                        | leader     | 192 > 117  | 6 > 6     | 326 > 196  | 24 > 20    |
| `/admin/feedback?show=logs`                     | leader     | 256 > 196  | 16 > 16   | 296 > 221  | 28 > 28    |
| `/admin/report`                                 | leader     | 403 > 304  | 29 > 24   | 396 > 256  | 43 > 37    |
| `/admin/report?show=health`                     | leader     | 283 > 159  | 13 > 7    | 359 > 191  | 28 > 20    |
| `/my/gear/faults`                               | leader     | 377 > 339  | 14 > 14   | 409 > 410  | 26 > 26    |
| `/my/gear`                                      | leader     | 288 > 210  | 16 > 15   | 292 > 217  | 27 > 26    |
| `/my/events?tab=meetings`                       | leader     | 320 > 201  | 22 > 18   | 380 > 205  | 33 > 27    |
| `/admin/feedback`                               | leader     | 313 > 210  | 10 > 10   | 316 > 237  | 22 > 22    |
| `/admin/wiki?kind=documents`                    | leader     | 310 > 213  | 11 > 9    | 368 > 259  | 25 > 23    |
| `/admin/wiki?kind=courses`                      | leader     | 321 > 250  | 11 > 9    | 372 > 238  | 25 > 23    |
| `/admin/wiki?kind=paths`                        | leader     | 307 > 209  | 11 > 9    | 381 > 259  | 25 > 23    |
| `/admin/wiki?kind=links`                        | leader     | 299 > 223  | 11 > 9    | 364 > 266  | 25 > 23    |
| `/admin/wiki?kind=questions`                    | leader     | 346 > 224  | 11 > 9    | 375 > 251  | 25 > 23    |
| `/admin/wiki/library/add`                       | leader     | 223 > 120  | 8 > 7     | 331 > 208  | 22 > 21    |
| `/admin/live`                                   | leader     | 277 > 165  | 7 > 7     | 349 > 208  | 21 > 21    |
| `/admin/recap`                                  | leader     | 549 > 275  | 29 > 17   | 576 > 291  | 44 > 30    |
| `/admin/stream`                                 | leader     | 236 > 173  | 7 > 7     | 271 > 204  | 21 > 21    |
| `/my/schedule?view=weeks&suggest=1`             | leader     | 260 > 186  | 8 > 8     | 282 > 213  | 27 > 24    |
| `/my/events?tab=manage`                         | leader     | 297 > 187  | 22 > 18   | 338 > 232  | 33 > 27    |
| `/admin/wiki?kind=checklists`                   | leader     | 301 > 231  | 11 > 9    | 329 > 241  | 25 > 23    |
| `/admin/staff`                                  | leader     | 329 > 241  | 24 > 13   | 380 > 197  | 39 > 26    |
| `/admin/feedback?show=search`                   | leader     | 254 > 163  | 14 > 13   | 289 > 184  | 26 > 25    |
| `/admin/feedback?show=speed`                    | leader     | 235 > 159  | 10 > 10   | 280 > 183  | 22 > 22    |
| `/admin/people/safeguarding?view=under-18`      | leader     | 233 > 131  | 12 > 12   | 273 > 196  | 26 > 26    |
| `/admin/people/safeguarding?view=children`      | leader     | 234 > 157  | 12 > 12   | 285 > 209  | 26 > 26    |
| `/admin/people/roles?view=team`                 | leader     | 238 > 112  | 13 > 10   | 363 > 194  | 27 > 23    |
| `/admin/people/roles?view=teams`                | leader     | 240 > 116  | 13 > 10   | 372 > 206  | 27 > 23    |
| `/admin/enquiries?view=weeks`                   | leader     | 501 > 354  | 30 > 24   | 441 > 319  | 30 > 24    |
| `/admin/first-sunday`                           | leader     | 177 > 121  | 6 > 6     | 270 > 210  | 20 > 20    |
| `/admin/emails`                                 | leader     | 421 > 237  | 15 > 10   | 427 > 258  | 28 > 23    |
| `/admin/switches`                               | leader     | 257 > 208  | 21 > 21   | 282 > 247  | 34 > 34    |
| `/admin/switches?show=links`                    | leader     | 237 > 177  | 9 > 9     | 281 > 210  | 22 > 22    |
| `/my/chat/r/leaders`                            | leader     | 424 > 273  | 29 > 30   | 833 > 871  | 39 > 40    |
| `/my/chat/settings/rooms`                       | leader     | 406 > 257  | 29 > 30   | 554 > 490  | 44 > 45    |
| `/my/brand`                                     | leader     | 178 > 111  | 6 > 6     | 263 > 200  | 18 > 18    |
| `/my/galleries/5eed0000000a11e1/edit`           | leader     | 283 > 205  | 10 > 10   | 283 > 186  | 21 > 21    |
| `/my/shoots`                                    | leader     | 302 > 222  | 19 > 19   | 366 > 240  | 29 > 29    |
| `/my/shoots/spots/shtmap`                       | leader     | 366 > 284  | 11 > 11   | 334 > 269  | 22 > 22    |
| `/my/shoots/card/photo?shoot=seed-shoot-picnic` | leader     | 283 > 193  | 8 > 8     | 316 > 242  | 20 > 20    |
| `/my/social/reviews`                            | leader     | 195 > 116  | 8 > 8     | 270 > 196  | 20 > 20    |
| `/my/social/reviews/rv5eed00000001`             | leader     | 332 > 248  | 10 > 10   | 336 > 251  | 22 > 22    |
| `/admin/feedback?show=chat`                     | leader     | 290 > 192  | 13 > 13   | 311 > 223  | 25 > 25    |
| `/my/requests?view=board`                       | leader     | 237 > 156  | 10 > 10   | 371 > 185  | 22 > 22    |
| `/my/series?view=manage`                        | leader     | 342 > 191  | 11 > 11   | 365 > 224  | 22 > 22    |
| `/admin/prep/loop`                              | leader     | 246 > 139  | 8 > 8     | 305 > 193  | 21 > 21    |
| `/admin/report?show=songs`                      | leader     | 290 > 133  | 9 > 9     | 316 > 186  | 23 > 23    |
| `/admin/licences`                               | leader     | 217 > 98   | 7 > 7     | 284 > 175  | 21 > 21    |
| `/admin/people/safeguarding`                    | leader     | 248 > 144  | 12 > 12   | 347 > 209  | 26 > 26    |
| `/my/learn/team?view=assigned`                  | leader     | 320 > 162  | 19 > 11   | 380 > 203  | 32 > 23    |
| `/my/gear/map?view=manage`                      | leader     | 196 > 114  | 10 > 10   | 283 > 208  | 22 > 22    |
| `/my/help?view=manage`                          | leader     | 250 > 161  | 9 > 8     | 300 > 163  | 20 > 19    |
| `/admin/gear/map/sgnmap`                        | leader     | 561 > 331  | 17 > 17   | 463 > 356  | 31 > 31    |
| `/admin/gear/plans/seedplan2`                   | leader     | 374 > 285  | 12 > 12   | 484 > 330  | 26 > 26    |
| `/admin/gear/plans/seedplan2/sheet`             | leader     | 392 > 285  | 12 > 12   | 441 > 325  | 26 > 26    |
| `/admin/shoots/spots/shtmap`                    | leader     | 323 > 238  | 13 > 13   | 384 > 285  | 26 > 26    |
| `/admin/content/brand/logos`                    | leader     | 214 > 114  | 9 > 8     | 301 > 193  | 26 > 25    |
| `/admin/content?show=pages`                     | leader     | 196 > 114  | 9 > 8     | 355 > 179  | 28 > 27    |
| `/admin/emails?view=history`                    | leader     | 189 > 85   | 6 > 6     | 271 > 190  | 20 > 20    |
| `/admin/content/field-cards`                    | leader     | 189 > 115  | 9 > 8     | 285 > 179  | 23 > 22    |
| `/admin/switches?show=booth`                    | leader     | 189 > 108  | 7 > 7     | 277 > 180  | 21 > 21    |
| `/my/team/people?team=creative&view=roster`     | leader     | 362 > 134  | 41 > 21   | 385 > 160  | 55 > 32    |
| `/admin/report?show=health&team=creative`       | leader     | 238 > 148  | 9 > 7     | 376 > 204  | 25 > 20    |
| `/admin/emails?view=creative`                   | leader     | 297 > 220  | 18 > 18   | 372 > 247  | 31 > 31    |
| `/my/schedule/2027-01-03?tab=files`             | leader     | 618 > 407  | 80 > 65   | 674 > 494  | 91 > 76    |
| `/my/schedule/2027-01-03?tab=shoots`            | leader     | 577 > 468  | 80 > 65   | 604 > 460  | 91 > 76    |
| `/my/schedule/2027-01-03?tab=times`             | leader     | 603 > 459  | 80 > 65   | 547 > 480  | 91 > 76    |
| `/my/help/creative`                             | leader     | 230 > 119  | 6 > 6     | 352 > 209  | 18 > 18    |
| `/my/team/people?team=worship&view=band`        | leader     | 325 > 170  | 41 > 21   | 383 > 207  | 55 > 32    |
| `/my/team/people?team=worship&view=choir`       | leader     | 328 > 201  | 41 > 21   | 382 > 197  | 55 > 32    |
| `/admin/enquiries?view=band`                    | leader     | 548 > 375  | 30 > 24   | 442 > 332  | 30 > 24    |
| `/my`                                           | volunteer  | 437 > 252  | 71 > 47   | 484 > 305  | 84 > 55    |
| `/my/for-you`                                   | volunteer  | 521 > 428  | 101 > 73  | 585 > 384  | 113 > 83   |
| `/my/news`                                      | volunteer  | 373 > 263  | 12 > 9    | 449 > 252  | 26 > 21    |
| `/my/details`                                   | volunteer  | 270 > 144  | 14 > 10   | 386 > 254  | 28 > 21    |
| `/my/settings`                                  | volunteer  | 216 > 135  | 11 > 11   | 304 > 218  | 24 > 24    |
| `/my/tools`                                     | volunteer  | 456 > 127  | 21 > 11   | 297 > 208  | 21 > 21    |
| `/my/team/people`                               | volunteer  | 253 > 133  | 14 > 11   | 375 > 213  | 27 > 23    |
| `/my/team/people?team=creative`                 | volunteer  | 271 > 132  | 14 > 11   | 373 > 207  | 27 > 23    |
| `/my/gear`                                      | volunteer  | 196 > 115  | 9 > 9     | 283 > 226  | 22 > 22    |
| `/my/schedule/2027-01-03`                       | volunteer  | 400 > 277  | 49 > 42   | 400 > 298  | 61 > 54    |
| `/my/schedule`                                  | volunteer  | 213 > 123  | 7 > 7     | 307 > 206  | 19 > 19    |
| `/my/schedule?view=weeks`                       | volunteer  | 218 > 115  | 7 > 7     | 303 > 189  | 19 > 19    |
| `/my/schedule?view=person`                      | volunteer  | 219 > 140  | 7 > 7     | 307 > 201  | 19 > 19    |
| `/my/schedule/2027-01-03?tab=people`            | volunteer  | 407 > 265  | 49 > 42   | 400 > 296  | 61 > 54    |
| `/my/schedule/2027-01-03/print`                 | volunteer  | 351 > 274  | 19 > 19   | 386 > 260  | 31 > 31    |
| `/my/next-sunday`                               | volunteer  | 231 > 122  | 6 > 6     | 429 > 198  | 18 > 18    |
| `/my/learn`                                     | volunteer  | 440 > 256  | 34 > 22   | 408 > 288  | 48 > 34    |
| `/my/learn/progress`                            | volunteer  | 284 > 166  | 30 > 19   | 415 > 269  | 45 > 31    |
| `/wiki/library`                                 | volunteer  | 222 > 89   | 6 > 5     | 357 > 220  | 21 > 20    |
| `/wiki/library/record`                          | volunteer  | 266 > 64   | 6 > 5     | 281 > 223  | 22 > 21    |
| `/my/learn/practice`                            | volunteer  | 177 > 116  | 6 > 6     | 279 > 195  | 19 > 19    |
| `/my/learn/practice/signal-path`                | volunteer  | 189 > 119  | 7 > 6     | 284 > 207  | 20 > 19    |
| `/my/learn/practice/on-cue`                     | volunteer  | 188 > 115  | 7 > 6     | 282 > 187  | 20 > 19    |
| `/my/learn/practice/frame-it`                   | volunteer  | 192 > 114  | 7 > 6     | 322 > 181  | 20 > 19    |
| `/my/learn/practice/find-the-fault`             | volunteer  | 190 > 121  | 7 > 6     | 311 > 186  | 20 > 19    |
| `/my/learn/practice/which-first`                | volunteer  | 230 > 118  | 7 > 6     | 283 > 217  | 20 > 19    |
| `/my/learn/desk`                                | volunteer  | 222 > 118  | 6 > 6     | 306 > 206  | 19 > 19    |
| `/my/learn/desk?mode=try`                       | volunteer  | 237 > 111  | 6 > 6     | 306 > 217  | 19 > 19    |
| `/my/learn/desk?mode=check`                     | volunteer  | 212 > 117  | 6 > 6     | 288 > 187  | 19 > 19    |
| `/my/learn/slides`                              | volunteer  | 146 > 61   | 5 > 5     | 319 > 185  | 18 > 18    |
| `/my/learn/slides?mode=try`                     | volunteer  | 152 > 70   | 5 > 5     | 327 > 196  | 18 > 18    |
| `/my/learn/slides?mode=check`                   | volunteer  | 144 > 58   | 5 > 5     | 313 > 183  | 18 > 18    |
| `/my/learn/stream`                              | volunteer  | 154 > 55   | 5 > 5     | 356 > 187  | 18 > 18    |
| `/my/learn/stream?mode=try`                     | volunteer  | 178 > 59   | 5 > 5     | 328 > 185  | 18 > 18    |
| `/my/learn/stream?mode=check`                   | volunteer  | 174 > 55   | 5 > 5     | 346 > 172  | 18 > 18    |
| `/my/learn/practice/screens-on-cue`             | volunteer  | 222 > 120  | 7 > 6     | 332 > 188  | 20 > 19    |
| `/my/learn/practice/stream-check`               | volunteer  | 259 > 108  | 7 > 6     | 317 > 170  | 20 > 19    |
| `/my/swap`                                      | volunteer  | 386 > 161  | 16 > 13   | 336 > 156  | 27 > 24    |
| `/my/open-jobs`                                 | volunteer  | 214 > 85   | 8 > 6     | 302 > 161  | 23 > 18    |
| `/search?q=microphone`                          | volunteer  | 1664 > 285 | 51 > 21   | 1828 > 303 | 64 > 31    |
| `/my/chat`                                      | volunteer  | 545 > 235  | 33 > 31   | 597 > 334  | 51 > 46    |
| `/my/chat/r/team%3Aav`                          | volunteer  | 614 > 230  | 33 > 31   | 993 > 801  | 44 > 41    |
| `/my/chat/r/room%3Aseedplanning2`               | volunteer  | 607 > 239  | 33 > 31   | 1135 > 884 | 44 > 41    |
| `/my/chat/mentions`                             | volunteer  | 585 > 245  | 33 > 31   | 596 > 316  | 51 > 46    |
| `/my/chat/ask`                                  | volunteer  | 616 > 235  | 33 > 31   | 682 > 256  | 45 > 42    |
| `/my/todos`                                     | volunteer  | 223 > 146  | 8 > 8     | 333 > 188  | 21 > 21    |
| `/my/requests`                                  | volunteer  | 287 > 132  | 8 > 8     | 359 > 177  | 21 > 21    |
| `/my/series`                                    | volunteer  | 329 > 192  | 8 > 8     | 333 > 239  | 21 > 21    |
| `/my/galleries`                                 | volunteer  | 379 > 230  | 9 > 9     | 301 > 220  | 21 > 21    |
| `/my/galleries/5eed0000000a11e1`                | volunteer  | 355 > 240  | 9 > 9     | 297 > 222  | 21 > 21    |
| `/my/gear/map/sgnmap`                           | volunteer  | 325 > 267  | 12 > 12   | 355 > 290  | 25 > 25    |
| `/my/gear/map/sgnmap/cables`                    | volunteer  | 325 > 239  | 10 > 10   | 352 > 364  | 23 > 23    |
| `/my/gear/upkeep`                               | volunteer  | 259 > 145  | 8 > 7     | 288 > 173  | 21 > 20    |
| `/my/gear/wishlist`                             | volunteer  | 229 > 105  | 6 > 6     | 331 > 195  | 19 > 19    |
| `/loop`                                         | volunteer  | 154 > 53   | 5 > 5     | 622 > 441  | 16 > 16    |
| `/my/chat/threads`                              | volunteer  | 591 > 232  | 33 > 31   | 607 > 297  | 49 > 44    |
| `/my/chat/saved`                                | volunteer  | 568 > 231  | 33 > 31   | 552 > 283  | 45 > 42    |
| `/my/learn/library`                             | volunteer  | 330 > 145  | 14 > 10   | 356 > 186  | 27 > 23    |
| `/my/learn/paths`                               | volunteer  | 417 > 144  | 15 > 9    | 426 > 174  | 28 > 21    |
| `/my/learn/terms`                               | volunteer  | 175 > 60   | 5 > 5     | 295 > 181  | 18 > 18    |
| `/wiki`                                         | volunteer  | 180 > 57   | 6 > 5     | 307 > 193  | 20 > 19    |
| `/my/help`                                      | volunteer  | 236 > 169  | 9 > 8     | 344 > 172  | 21 > 20    |
| `/my/checklist`                                 | volunteer  | 267 > 167  | 8 > 7     | 318 > 179  | 20 > 19    |
| `/my/cant-make-it`                              | volunteer  | 344 > 262  | 21 > 16   | 362 > 251  | 32 > 27    |
| `/my/check-in`                                  | volunteer  | 145 > 67   | 5 > 5     | 285 > 182  | 18 > 18    |
| `/my/calendar`                                  | volunteer  | 197 > 118  | 9 > 9     | 265 > 223  | 20 > 20    |
| `/my/events`                                    | volunteer  | 188 > 159  | 10 > 10   | 291 > 179  | 21 > 21    |
| `/my/insights`                                  | volunteer  | 276 > 148  | 19 > 15   | 450 > 226  | 33 > 25    |
| `/my/problem`                                   | volunteer  | 145 > 67   | 5 > 5     | 299 > 250  | 18 > 18    |
| `/my/faith`                                     | volunteer  | 338 > 258  | 9 > 9     | 363 > 300  | 22 > 22    |
| `/my/schedule/month`                            | volunteer  | 194 > 116  | 6 > 6     | 310 > 179  | 18 > 18    |
| `/my/first-sunday`                              | volunteer  | 205 > 126  | 7 > 7     | 274 > 200  | 19 > 19    |
| `/my/here`                                      | volunteer  | 145 > 54   | 5 > 5     | 284 > 189  | 18 > 18    |
| `/my/story`                                     | volunteer  | 189 > 113  | 6 > 6     | 283 > 203  | 18 > 18    |
| `/`                                             | signed out |            |           | 143 > 162  |            |
| `/av`                                           | signed out |            |           | 283 > 160  |            |
| `/creative`                                     | signed out |            |           | 150 > 166  |            |
| `/worship`                                      | signed out |            |           | 151 > 162  |            |
| `/watch`                                        | signed out |            |           | 193 > 170  |            |
| `/learn`                                        | signed out |            |           | 194 > 154  |            |
| `/try`                                          | signed out |            |           | 149 > 172  |            |
| `/sign-in`                                      | signed out |            |           | 193 > 152  |            |

## Two lists that went to pages with no use for them, 2026-12-20

`/worship-team` sat at 299.7 KB of its 300, and the waiting parts and the drawings together took it over:

- The drawings' addresses go to every page that can be empty. The small cut, which no page draws yet,
  now has its own list (`sketches-small.ts`).
- `GapCover` (who could cover) is fetched when a gap is opened in Needs you, inside `ui/Streamed`. Worship
  home draws that list and never has a gap. `/worship-team`: 302.8 > 296.8 KB. `SignupAnswer` (a new
  sign-up) goes the same way since 2027-01-02, asked for while the page is idle when somebody waits.
- `NeedsYou` itself comes to Worship home with a worship leader's page alone since 2027-01-02: the
  page's own load (`+page.ts`) asks for it, so it is in the first paint and nobody else carries it.

## The last three, 2026-12-20

Local build, 30 ms added to each database read, the middle of nine before and seven after, server
milliseconds. The fixture rota is small, so read the change, not the figure.

| Page                       | Load before | Load after | Tap before | Tap after |
| -------------------------- | ----------- | ---------- | ---------- | --------- |
| `/my/for-you`, a leader    | 629         | 412        | 593        | 423       |
| `/my/for-you`, a volunteer | 416         | 322        | 443        | 288       |

**For you** waited seven or eight times in a row: what was read before the sources, the sweeps before
their lists, the leaders' desks one after another, the overview's second round, and the chat rooms,
their counts and the person's settings in turn. Now:

- `besideSweep` (`sweep.ts`): a list is read beside the sweep that closes what is past its time, and read
  again only when the sweep wrote. A sweep used this way returns true when it wrote.
- `coverData` is the part of `overviewData` that For you needs; `nextDayStates` is the part of
  `scheduleData` the "can't make it" rows need. Use them instead of the whole page's load.
- `listRooms(..., { counted: false })` gives the same rooms without unread counts, for a reader that only
  asks which rooms a person may open.

**Home's "Needs you"** (streamed): no dependable gain in time. Its reads went out behind the bell's
hundred; `streamedLater(..., { first: true })` now puts a card of the page itself ahead of the frame's
counts, and `creativeDesk` reads in one wait, not three. From the ask to the rows, the middle of several:
841 ms before, then 721 in one run and 946 in another on a busy PC (main measured 1,047 that hour). What
you see is better: the waiting card was a bare bar until the scripts ran, and `Skeleton delay={0}` is now
in the server's HTML, five rows (360 px). Five real rows with a second line are taller (462 px at 390 px
wide), so the card still grows.

### Not done

- **`scheduleData` stays in two rounds.** Starting its answers and cover reads with the first round brought
  "Needs you" to 511 ms, but on the Schedule's edit and weeks views six reads then started before the
  answer instead of after it. The page makes the same 47 reads either way; the count in `Server-Timing`,
  which `ui:queries` checks, holds only those started before the answer, so it went from 24 to 31.
- **A service date** was traced and not changed. The wait is a chain: the people part (added team seats,
  then settings, then the band's services, then their answers) and the order part (the day's team, then
  the order, then what each person has read), each step behind the last. The order of service editor
  then waits on its mail state. Start there.
- **The public film** was not measured again or changed. On a first look the video is `preload="metadata"`
  and plays from `onMount`, so it cannot start before the page's scripts have run.

## Needs you costs the same whatever day it is, 2026-12-20

`/admin` went over its line on a Sunday afternoon with no change to the code (96 reads against 89).
Once the day's services are over the next service can be a special one, and the order check then
read the documents twice: once to see whether the special has its own, once for the Sunday after.
`loadOrderAlerts` now reads the fortnight's documents once and works out the day from them, and
the band's answers are read only for services still to come (`bandForQueue`). That took CI to 94,
still over, so two more went: the chat's room choices are one read for both the notification
levels and the rail's pins (`prefRows` in `chat.ts`), and the Swap Log and Change Log are one
query, each kept to its own limit (`swapEntries`).

Three more save reads on other pages but not on this count: the frame's rail starts after the
response is built (`streamedLater`), so its reads are not in `Server-Timing`. Both desks and the
rail ask for the same list of new sign-ups (`newEnquiries`), and the current live run
(`currentRun`) is one read, not two, with the stale check made only when the run it read has
passed its end.

Counted in a spec over the fixture rota with the rail left out, as the header counts it: 83 reads
for the page and its frame on Sunday the 20th after the services, from 89 before. CI adds the
sign-in reads on top. A count that depends on the day needs measuring on more than one, and a test
that counts reads must leave out what the response does not wait for.
