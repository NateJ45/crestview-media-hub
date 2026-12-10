<a href="https://media.crestviewchurch.com"><img src="https://raw.githubusercontent.com/NateJ45/NateJ45/main/assets/cards/crestview-media-hub.png" alt="Crestview Media Hub, a volunteer project by Nixon Creative Studio" width="100%"></a>

<p align="center"><a href="https://media.crestviewchurch.com">Visit the hub</a> · <a href="https://nixoncreativestudio.com/journal/church-av-rota-that-fills-its-own-gaps/">How the rota came about</a></p>

# Crestview Media Hub

The app a church's AV and creative team runs its Sundays on: a public page that recruits new volunteers, and a signed-in app where each person sees their Sundays, swaps, checklists and training, and coordinators run the rota.

[![CI](https://github.com/NateJ45/crestview-media-hub/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/NateJ45/crestview-media-hub/actions/workflows/ci.yml)
[![Live hub](https://img.shields.io/badge/live-the%20hub-1c2a4a)](https://media.crestviewchurch.com)
![SvelteKit](https://img.shields.io/badge/SvelteKit-FF3E00?logo=svelte&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare%20Workers-F6821F?logo=cloudflare&logoColor=white)
![D1 and R2](https://img.shields.io/badge/D1%20%2B%20R2-F38020?logo=cloudflare&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white)

![The public home page at desktop width: a stained-glass reel behind the words "Help Sunday happen"](docs/screenshots/home-desktop.webp)

<p>
  <img src="docs/screenshots/home-mobile.webp" alt="The public home page at phone width" width="240">
  <img src="docs/screenshots/my-mobile.webp" alt="My Sundays at phone width: the next Sunday, the job, I'll be there and I can't make it" width="240">
  <img src="docs/screenshots/learn-mobile.webp" alt="The Academy at phone width: the next lesson and each job's progress" width="240">
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/my-desktop.webp" alt="My Sundays at desktop width"><br><b>My Sundays.</b> The next Sunday, the job and the time to arrive, with one tap to confirm, swap or ask for cover.</td>
    <td width="50%"><img src="docs/screenshots/sunday-desktop.webp" alt="This Sunday's team at desktop width"><br><b>This Sunday.</b> Both services as station tiles, who has confirmed, and the order of service as cues.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/admin-desktop.webp" alt="The coordinators' Today page at desktop width"><br><b>Coordinators.</b> What needs a person first, then sync, coverage, confirmations and backups at a glance.</td>
    <td width="50%"><img src="docs/screenshots/learn-desktop.webp" alt="The Academy home at desktop width"><br><b>Academy.</b> The next lesson, every job's path, and a library of courses, guides and practice.</td>
  </tr>
</table>

## What it is

I run the Media Team at Crestview Presbyterian Church, a volunteer crew of teens and adults who run sound, slides, cameras and the livestream every Sunday, with a creative team beside them that takes the photos, cuts the videos and looks after the church's social posts. The rota lived in a Google Sheet and a stream of emails, and most of the rest lived in people's heads.

The hub started as a phone-friendly view of that rota. It has grown into the place the whole team works from: who is on, what to do when you get there, how to learn the next job, what to do when something goes wrong mid-service, and the work that happens between Sundays. The Sheet is still the master for the rota, so Sundays run from it and its emails even if the hub is down.

The screenshots of the signed-in areas use the app's fixture data, so every name in them is a placeholder.

## What it does

**For someone thinking about joining**

- A public front door for three teams, Crestview Media & Worship: the AV Team, the Creative team and Worship side by side, each with its own page, pictures and clips, and one "Try a Sunday" form that asks which team and lands on that team's leaders.
- Watch and Learn pages, with free training anyone can read before they sign up.

**For a volunteer**

- My Sundays: the next Sunday, the job and the time to arrive, with "I'll be there", "I can't make it", swaps, availability and a personal calendar feed.
- An events rota for what the Sunday grid cannot hold, such as Christmas Eve, a wedding or a shoot day.
- A checklist for each job and service that works offline, and an "I'm here" tap at the booth.
- Notifications, team news, a team directory, to-dos for the small jobs between Sundays, and thanks from the coordinators.
- A worship band rota (seats, setlists, confirm or decline), off until it is switched on.
- A guardian can add a child with no email of their own and look at their rota, checklists and swaps in the hub; a leader OKs it first.

**On the day**

- This Sunday: your job first. When to arrive, your checklist, that week's worship documents and a short guide to doing the job well, with the whole team and the order of service underneath.
- A wall page for the booth screen showing what is on now, what is next and who is on.
- A read-only link to OBS, ProPresenter and the sound desk, so the hub can show booth status without ever changing anything.
- A gear list with a QR sticker for each item, a fault log, and "Something's wrong" cards for when a thing breaks mid-service.

**For learning**

- The Academy: a path for each job, courses with checks and final exams marked on the server, a wiki of guides and a library of documents and manuals.
- Hands-on trainers for the sound desk (with a 3D view), the slides computer and the stream, plus short practice drills.
- Reading progress, learning a leader can assign, and a game layer of XP, badges and serving milestones where people only ever see their own numbers.

**For the creative team**

- A shoot board to claim photo and video jobs, pocket field cards for someone new to the camera, and room maps of where to stand.
- A social desk that plans the week's posts by stage or by day, and video review with comments pinned to a moment.
- A brand kit, shared galleries, and a media library that only lets a picture go public once its release is ticked.
- Media requests from church staff on a board, sermon series and slide prep, an announcement loop, and a song and licence log.
- Faith on home, automatically: a Spurgeon reading, the week's Westminster Shorter Catechism question and a crew prayer from public-domain texts, with opt-in M'Cheyne chapters, a Heidelberg Lord's Day and a full-screen Daily Office reader. Scripture is the NIV through API.Bible. It also shows the readings the week’s order of worship names. No streaks and no one writes any of it ([docs/REFERENCE.md](docs/REFERENCE.md) "Faith on home").
- Insights at `/my/insights`: your own Sundays, jobs, training and milestones as charts, and the team's year as counts with nobody named ([docs/REFERENCE.md](docs/REFERENCE.md) "Insights").
- Your month and your year as a short story of your own Sundays, at `/my/story`: only your numbers, never ranked or counted against anyone ([docs/REFERENCE.md](docs/REFERENCE.md) "Your story").

**For coordinators**

- A Today page that leads with what needs a person, then sync, coverage and confirmations.
- Finding cover: the hub lists who is trained and free, a coordinator asks one person, and a yes fills the slot.
- Roster and setup edits, a draft rota helper, rota health and a stream report.
- A newcomer path from first enquiry to first Sunday, training sign-offs, and care for under-18s (supervision prompts, guardian details kept to coordinators, safeguarding training dates).
- Every word, link, checklist and public page editable in the hub, with preview, history and scheduled publishing.

Some things are built and waiting for a yes before they are switched on: live captions, team chat, Planning Center and Subsplash feeds, and one-tap links in the rota emails. [docs/SWITCH.md](docs/SWITCH.md) lists each switch and what turning it on involves.

## How it is built

- **The hub is the rota master.** The rota lives in D1; a copy for screens is rebuilt every five minutes, and every write goes through a guarded action that names the value it expects to replace, so two coordinators can never overwrite each other. The old Google Sheet and its script were retired on 2026-12-09.
- **Live updates.** A Durable Object sidecar tells every open screen when the rota changes, with a five-minute pull as the fallback.
- **One capability table.** Roles map to capabilities in a single file, checked on every load, action and endpoint. Contact details, away dates and anything about under-18s stay with the coordinators who need them.
- **Content as data.** Public pages are typed blocks, and words, links and checklists are documents in the database with code defaults behind them. The wiki editor formats as you type and still saves untouched Markdown byte for byte.
- **Search that respects privacy.** One FTS5 index with a visibility check on every read, golden-query ranking tests and a privacy test for each kind of result ([docs/SEARCH.md](docs/SEARCH.md)).
- **Installable, phone first.** A PWA with offline checklists, opt-in push with quiet hours, light and dark themes and a Large text mode.
- **Accessible and checked.** Built to WCAG 2.2 AA. CI walks every page at seven widths and runs an axe scan in five views, as two signed-in placeholder people.
- **A design system of its own.** A broadcast-console look of station lamps and readouts for the team, and a quieter landing page for the public ([docs/DESIGN.md](docs/DESIGN.md)).
- **Nothing is deleted.** Records are archived, changes are audited, and backups and restore are written down ([docs/BACKUPS.md](docs/BACKUPS.md)).

As of December 2026 that is about 200 screens, 110 database migrations and 440 test files.

## Stack

SvelteKit and Svelte 5, TypeScript, Cloudflare Workers, D1, R2 and Durable Objects, Better Auth (email link, code and passkeys), ProseMirror, GSAP on the public pages only, three.js loaded on demand, Vitest, Playwright and axe-core in CI, and Google Apps Script on the Sheet side.

## Reading the code

- **It runs without the church's data.** In dev and CI (`ROTA_SEED=fixture`) the app seeds from `fixtures/snapshot.json`, where every person is a placeholder (Sam, Pat, Jordan). The repo and its tests hold no volunteer's name, contact details, photos or documents.
- **Where to look.** `src/routes` has the public pages, the team area (`/my`) and the coordinator area (`/admin`). `src/lib/capabilities.ts` is who may do what, `src/lib/server` is the data layer, `migrations` is the schema, and `workers/realtime` is the sidecar.
- **The working reference** is [docs/REFERENCE.md](docs/REFERENCE.md): one section per feature, written for the people (and the AI sessions) who build the hub. It is long and detailed on purpose.
- **Licence.** The code is public to read and learn from under the [PolyForm Strict licence](LICENSE), which allows noncommercial use but not changes or redistribution.
- **Security.** Please report a problem privately: [SECURITY.md](SECURITY.md).

Built by [Nixon Creative Studio](https://nixoncreativestudio.com) as a volunteer project.

---

## Developing

**What:** the Crestview Media & Worship hub, the phone app and public site for the church's AV, Creative and Worship teams. Anyone can look around (this Sunday, the jobs, what a Sunday is like, free training on the Learn page, how to try a Sunday); team members sign in to see their own Sundays, checklists and swaps, and coordinators run the rota from `/admin`.
**Status:** active, all six plan phases live (2026-11-21, end-to-end check passed). The public side (one landing page plus Creative, Watch and Learn) has real photos in six slots and drawn panels in the rest (camera, team, gear), and a "Try a Sunday" sign-up form at `/try`; the team area (`/my`) and the coordinator area (`/admin`) read the live rota and write back to the Sheet.
**Record:** roadmap in `crestview-church/AV Rota/TEAM-SITE-PLAN.md`; decisions in the vault note `crestview-church`.

```sh
npm install
npm run dev        # local dev server, fixture mode (`ROTA_SEED=fixture` in `.dev.vars`)
npm run check      # svelte-check, then the service worker's own tsc
npm test           # unit tests (Vitest)
npm run lint       # Prettier check
npm run build      # production build
```

Merging to `main` deploys. Everything else (signed-in local dev, the browser checks, deploy and rollback, and each feature's routes, tables and rules) is in [docs/REFERENCE.md](docs/REFERENCE.md). The design system is [docs/DESIGN.md](docs/DESIGN.md), and the rules for anyone changing the code, person or AI, are in [CLAUDE.md](CLAUDE.md).
