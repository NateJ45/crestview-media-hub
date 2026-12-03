# Performance

How fast the hub is, how to measure it, and the budgets it keeps.

## Reading Server-Timing

Every response the Worker renders carries a `Server-Timing` header
(`src/lib/server/timing.ts`, set in `hooks.server.ts`):

```
server-timing: db;dur=41;desc="7 queries", total;dur=63
```

- `db`: time spent waiting on D1 and how many D1 calls the request made (a `batch` counts once).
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

| Area                    | Routes | Before | After | Heaviest                  |
| ----------------------- | -----: | -----: | ----: | ------------------------- |
| Team (`/my`, `/wiki`)   |     41 |     72 |    54 | `/my/for-you` 193 to 130  |
| Coordinator (`/admin`)  |     56 |     35 |    30 | `/admin` 109 to 93        |
| Worship                 |      3 |     35 |    29 | `/worship/order` 40 to 30 |
| Public pages, signed in |      9 |     17 |    15 | `/` 25 to 22              |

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

- Every team page derives the game layer (XP, level, badges: courses, practice, thanks,
  reading, shoots) in its layout, about 15 reads. Candidates: load it only where it shows, or
  stream it after the page.
- `/my` and `/my/for-you` gather every notice source on each view (`FOR_YOU_SOURCES`).
- Most loaders already run their reads together (`Promise.all`), so waiting time is the number
  of sequential steps, not the call count. Check `total` in the header before optimising a
  page with many calls.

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

## Budgets

- Server time under 400 ms for any page, public or signed in, on a warm Worker.
- No D1 call inside a loop over items: fetch the set in one query (`IN (...)`) or run the
  calls together with `Promise.all`. D1 is a network round trip from the Worker, so ten
  sequential calls cost ten round trips.
