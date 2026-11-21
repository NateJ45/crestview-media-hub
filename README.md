# Crestview Media hub

**What:** the Crestview Media Team's phone app and public hub. Anyone can look around (this Sunday, the jobs, how a Sunday comes together, how to get involved); team members will sign in to see their own Sundays, checklists and swaps.
**Status:** active, early build. The public hub (home, the jobs, a Sunday, get involved) is live with real photos in six slots and labelled placeholders in the rest (camera, team, gear); the team app is next.
**Record:** roadmap in `crestview-church/AV Rota/TEAM-SITE-PLAN.md`; decisions in the vault note `crestview-church`.

## Stack

SvelteKit 3 (Svelte 5) on Cloudflare Workers via `@sveltejs/adapter-cloudflare`. The public pages under `src/routes/(public)` are prerendered. Later: D1 for people, accounts and a synced copy of the rota; a small sidecar Worker for cron and Durable Objects. The Google Sheet stays the master for the rota, and the Apps Script keeps sending the emails, so Sundays still run if this site is down.

## Commands

```sh
npm install
npm run dev        # local dev server
npm run check      # wrangler types + svelte-check
npm test           # unit tests (Vitest)
npm run lint       # Prettier check
npm run build      # production build into .svelte-kit/cloudflare
npx wrangler deploy  # deploy to Cloudflare Workers
```

## Layout

- `src/app.css`: design tokens (light default, deep navy dark mode) matching the Design canvas "Media Team app mockup".
- `src/lib/content/hub.ts`: public hub content and small helpers (calendar file, streamed service). Static for now; moves to the synced rota and the Sheet's Hub tab later.
- `src/lib/content/jobs.ts`, `sunday.ts`, `involved.ts`: copy for the three inner hub pages (tested in `pages.spec.ts`). Photos come from `photos.ts` (web copies in `static/photos`, 1200 and 2400 px); slots without one show a labelled placeholder.
- `src/lib/components/`: phone header and bottom tab bar, wide-screen sidebar (dashboard layout from 1024px), page intro, photo placeholder, call-to-action pill, icons.
- `src/routes/(public)/`: home, jobs, a Sunday, get involved, team (placeholder), `this-sunday.ics`.

## Design rules

Readers are mostly 60 to 80: 18px body text, buttons at least 52px tall, plain words, no eyebrow labels, nothing that only works by swiping, motion stops when the phone asks for reduced motion. Each job has a colour (Sound green, ProPresenter blue, Stream clay, Camera violet) and each service has one (Contemporary sky, Traditional navy), always next to the name. Merriweather for titles and dates only; Figtree for everything else.
