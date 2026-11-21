# Crestview Media hub

**What:** the Crestview Media Team's phone app and public hub. Anyone can look around (this Sunday, the jobs, how a Sunday comes together, how to get involved); team members will sign in to see their own Sundays, checklists and swaps.
**Status:** active, early build. The public hub (home, the jobs, a Sunday, get involved) is live with real photos in six slots and labelled placeholders in the rest (camera, team, gear); the team app is next.
**Record:** roadmap in `crestview-church/AV Rota/TEAM-SITE-PLAN.md`; decisions in the vault note `crestview-church`.

## Stack

SvelteKit 3 (Svelte 5) on Cloudflare Workers via `@sveltejs/adapter-cloudflare`. The public pages under `src/routes/(public)` are prerendered. D1 (`crestview-media-hub`, binding `DB`) holds a synced copy of the rota; the sidecar Worker `crestview-hub-realtime` (`workers/realtime/`) pushes "rota changed" to every open screen and runs a 5-minute fallback pull. Accounts come next. The Google Sheet stays the master for the rota, and the Apps Script keeps sending the emails, so Sundays still run if this site is down.

## Commands

```sh
npm install
npm run dev        # local dev server
npm run check      # wrangler types + svelte-check
npm test           # unit tests (Vitest)
npm run lint       # Prettier check
npm run build      # production build into .svelte-kit/cloudflare
npx wrangler deploy  # deploy to Cloudflare Workers
npm run deploy:realtime  # deploy the sidecar Worker
npm run check:realtime   # type-check the sidecar
npm run db:migrate       # apply D1 migrations (remote)
```

## Layout

- `src/app.css`: design tokens (light default, deep navy dark mode) matching the Design canvas "Media Team app mockup".
- `src/lib/content/hub.ts`: public hub content and small helpers (calendar file, streamed service). Static for now; moves to the synced rota and the Sheet's Hub tab later.
- `src/lib/content/jobs.ts`, `sunday.ts`, `involved.ts`: copy for the three inner hub pages (tested in `pages.spec.ts`). Photos come from `photos.ts` (web copies in `static/photos`, 1200 and 2400 px); slots without one show a labelled placeholder.
- `src/lib/components/`: phone header and bottom tab bar, wide-screen sidebar (dashboard layout from 1024px), page intro, photo placeholder, call-to-action pill, icons.
- `src/routes/(public)/`: home, jobs, a Sunday, get involved, team (placeholder), `this-sunday.ics`.

## Rota sync (live)

The Sheet and the app talk through `docs/sheet-contract.md` (contract v1, HMAC-signed both ways).

1. Someone edits the Sheet, a form lands, or the app sends an action. The Apps Script posts a signed `changed` hook to `/api/hook` (content type `application/json`).
2. The app checks the signature (5-minute window), answers 204, then pulls the snapshot, replaces the mirrored D1 tables in one batch (checklist ticks and audit are kept) and writes a `sync` audit row with what changed.
3. It tells `crestview-hub-realtime` through the `REALTIME` service binding (`/notify`, Bearer `NOTIFY_SECRET`). The `RotaRoom` Durable Object sends `{"type":"changed","version"}` to every WebSocket on `/ws`, and `src/lib/live.svelte.ts` re-runs loads that depend on `rota:data`.
4. Every 5 minutes the realtime Worker's cron calls `/api/pull` (same Bearer), which syncs only if the Sheet's version moved.

A hook with reason `manual` always syncs and broadcasts, even when the version is the same. Until the Apps Script web app is deployed, `SHEET_URL` is unset and the app reads `fixtures/snapshot.json` (placeholder names only); actions then answer `forbidden`.

| Piece                                  | Where                                                                               |
| -------------------------------------- | ----------------------------------------------------------------------------------- |
| Schema                                 | `migrations/0001_rota.sql` (`npm run db:migrate` applies it to the remote database) |
| Signing, snapshot pull, actions        | `src/lib/server/sheet.ts`                                                           |
| D1 writes, and reads for later screens | `src/lib/server/db.ts` (services in a range, a person's Sundays, open slots, ticks) |
| Hook and fallback pull                 | `src/lib/server/sync.ts`, `src/routes/api/hook`, `src/routes/api/pull`              |
| Realtime Worker                        | `workers/realtime/` (own `wrangler.jsonc`, types and tsconfig)                      |
| Browser side                           | `src/lib/live.svelte.ts` (`LiveRota`)                                               |

Secrets (set with `wrangler secret put`, never in the repo): `SHEET_SECRET` (same value as the Script property `SITE_SECRET`), `NOTIFY_SECRET` (on both Workers), and later `SHEET_URL` (the web app's /exec URL). Deploy the realtime Worker first (`npm run deploy:realtime`), then the app.

## Design rules

Readers are mostly 60 to 80: 18px body text, buttons at least 52px tall, plain words, no eyebrow labels, nothing that only works by swiping, motion stops when the phone asks for reduced motion. Each job has a colour (Sound green, ProPresenter blue, Stream clay, Camera violet) and each service has one (Contemporary sky, Traditional navy), always next to the name. Merriweather for titles and dates only; Figtree for everything else.
