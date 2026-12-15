# The service page: one page per service date, for every team

Build plan, 2026-12-14. It carries out decisions 2, 4, 5 and 9 of `docs/CALMER-HUB-TAKE.md` ("Decided"). Where the take and `CLAUDE.md` or `docs/DESIGN.md` disagree, the take wins (section 7 lists each one). Every claim about today's hub was checked against the code on `main` at e5142bc7; line numbers move, names should not. Times, names and songs below are placeholders.

**The result:** `/my/schedule/2026-12-20` is the one place for that Sunday. Everyone signed in sees the same page, with their own team open. A leader sees the same page with a few more buttons. The old pages forward to it.

**Rules for whoever builds it**

- Read this file, the section of `docs/FEATURE-RULES.md` your slice names, and `docs/DESIGN.md` "Tokens". The quiet pass wins on looks: labels instead of card headers, hairline rows, two weights, one solid button in view, amber only for "needed", no tinted cards, no card in a card.
- One slice is one pull request. Take the next free migration number on `main` when you start (0231 is the last today), and check it again before you merge.
- Until the slices that forward the old pages (11 and 12), the new page is reachable by address only. Nothing links to it, so there is never a menu with both.
- Never press a real send. Never set a mail secret. Never commit a real order of worship.

## 1. What people can see and do today, and where it goes

"Own page" means the page stays at its address and the service page links to it.

### This Sunday, for the booth

`/my/this-sunday`, capability `live.follow`, `SundayBridge.svelte`, load in `src/routes/(team)/my/this-sunday/+page.server.ts`.

| Today                                           | Comes from                                            | Goes to                                                                                                                |
| ----------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Cover words in the status line ("1 place open") | `loadThisSunday` `cover`                              | People: "10 of 12 places filled" beside each service                                                                   |
| "Looking ahead" and "you are next on..." notes  | `regularDayAfter`, `loadMySundays`                    | The date arrows, and one line under the header when you are not on: "You are next on 10 January" (a link)              |
| Lead card: job, service, time, room, arrive by  | `loadMySundays`                                       | The "You" chip, and the Your part sheet it opens                                                                       |
| Checklist button with its count                 | `loadMySundays`, `checklists.use`                     | Your part, and the day's strip on the day itself. `/my/checklist` stays its own page (it works offline, ticks queue)   |
| Something's wrong?                              | `/my/help`, `gear.read` or `shoots.read`              | Your part. Own page                                                                                                    |
| Save for no signal                              | `/my/next-sunday`, `team.enter`                       | Your part. Own page: the service worker saves that address (`isSavedPath` in `src/lib/sw/cache.ts`)                    |
| My field card (Photo, Video)                    | `/my/shoots/card/...`                                 | Your part. Own page                                                                                                    |
| I'll be there, take back, I can't make it       | `/my?/confirm`, `?/unconfirm`, `/my/cant-make-it?id=` | Your part. The form page stays for email links                                                                         |
| How your job works, the guide, More help        | `loadJobGuides`, `helpFor`, `guides.read`             | Your part, under the answer                                                                                            |
| Worship documents                               | `worshipWeek`, `WorshipDocs.svelte`, `worship.read`   | Notes and files, and the Document view on Order                                                                        |
| The band's songs and playlist                   | `bandSetlistFor`, `BandSetlist.svelte`                | Order (songs, keys); Notes and files (playlist link)                                                                   |
| Your run (timeline)                             | `loadLivePage`, `RunTimeline`                         | The live page (section 2, "Go live")                                                                                   |
| Who's on boards, With you                       | `loadServiceDays`, `ServiceBoard`, `loadThisSunday`   | People. The console tiles stay on the live page                                                                        |
| Is the booth ready, I'm here, pre-flight        | `BoothReady`, `hereState` and `HereButton`            | I'm here: the day's strip on People. Booth lamps and pre-flight: the live page                                         |
| Usual order strip                               | `getUsualOrders`, `ScheduleStrip`                     | Dropped: the Order tab is one tap away and shows the same thing in full                                                |
| Crew chat                                       | `crewLinksFor` (returns nothing: `SHELVED_ROOMS`)     | "Message" opens the team's own room. See section 5                                                                     |
| Standby, learning, how many are away            | `loadThisSunday`; names only with `rota.read`         | People, under the AV card: "Standby: Robin. Learning: Alex with Sam." Away names for leaders only                      |
| Gear upkeep that is due                         | `dueUpkeep`, `gear.read`                              | The live page, beside the booth lamps                                                                                  |
| Recap link                                      | `sundayShelved('recap')`                              | Notes and files on a past date, only when it comes off the shelf. `/my/recap/[date]` and `/admin/recap` stay own pages |
| Start, Go, the dock, live report, booth dim     | `loadLivePage`, `live.call`, shelved as `live-run`    | The live page                                                                                                          |
| A guardian looking at a child's day             | `childDay` (`src/lib/server/child-day.ts`)            | Same rule on the new load: only the child's own days, capability `team.enter`                                          |

"Who's on" is also a card on home (`SundayMode.svelte`), the ticket (`TicketLinks.svelte`), a palette action and the signed page `/go/sunday/[token]`. The first three become links to the People tab. The signed page stays as it is.

### Order, brief, rota, worship, prep

| Today                                                                                         | Loader and capability                                                    | Goes to                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Order page: run of service, cues per job, blocking chart, words under an item, Document view  | `/my/this-sunday/order`, `loadOrder`, `OrderSheet.svelte`, `live.follow` | Order. Keep every state: file came but could not be read, "read by AI, check it", lines left out, usual order changed                                                      |
| Use counts for the order page                                                                 | POST `/my/this-sunday/order/use`, `recordUse`                            | `/my/schedule/[date]/use`, same body                                                                                                                                       |
| Worship order (no booth cues)                                                                 | `/worship-team/order`, `loadWorshipOrder`, `worship.enter`               | Order, worship reading                                                                                                                                                     |
| Creative's Sunday brief: times, Photo and Video, shoots, shot lists, spots, album, upload day | `/my/this-sunday/brief`, `sundayBrief`, `shoots.read`                    | Times; People; and a "Creative" block on Notes and files for the shoots                                                                                                    |
| Full rota, its past view, grid and day list                                                   | `/my/rota`, `fullRota`, `team.enter`                                     | Many weeks, `/my/schedule`                                                                                                                                                 |
| Edit switch on the rota                                                                       | `?edit=1`, `scheduleDesk`, `bothDesksActions`, `rota.edit` per team      | Many weeks, same switch, same actions                                                                                                                                      |
| Printable month                                                                               | `/my/rota/month`, `MonthSheet.svelte`                                    | `/my/schedule/month`, linked from Many weeks                                                                                                                               |
| Worship Overview                                                                              | `/worship-team`, `loadWorshipSunday`, `worship.enter`                    | Own page until the Team page is built (the take's step 6). Its "this Sunday" block becomes a link to People; news, guides, courses and "needs you" do not belong to a date |
| Can you sing?                                                                                 | action `sing`, `setChoirSunday`                                          | Your part, as its own "Choir" line under the Traditional service; also stays on Overview for now                                                                           |
| Setlists: songs, key, tempo, links, notes, my key, learned                                    | `/worship-team/band/practice`, `practiceDays`, `band.read`               | Order: a song row opens to these                                                                                                                                           |
| Rehearsal: when, run order, my answer                                                         | same page, `answerRehearsal`, `RehearsalBlock`                           | Times. The answer is also in Your part                                                                                                                                     |
| Series theme and readings                                                                     | `prep_series`, `prep.read`                                               | Header line (theme) and Notes and files                                                                                                                                    |
| Band rota, eight weeks                                                                        | `/worship-team/band/rota`                                                | Many weeks, Band chosen                                                                                                                                                    |
| Who is in the booth, four days                                                                | `/worship-team/band/crew`                                                | People, and Many weeks                                                                                                                                                     |
| Band "My Sundays" (answer, offer, swap), Me                                                   | `/worship-team/band`, `/band/me`                                         | Own pages. They are about a person, not a date; home's step takes the answers later                                                                                        |
| Plan setlists, rehearsal and run order editor                                                 | `/worship-team/band/sets`, `band.manage`                                 | Own page, opened by "Plan the setlist" on Order                                                                                                                            |
| Band desk                                                                                     | `/admin/worship/band`, `setBandSlot`                                     | Own page for template, people and positions; filling a seat also works on People                                                                                           |
| Order of worship files: add, move, read again, archive, AI and Planning Center switches       | `/admin/worship`, `worship.manage`, `worship.ai`, `worship.planning`     | Own page (it spans weeks). "Add a file" and "Looks right" also appear on Notes and files                                                                                   |
| Usual order editor                                                                            | `/admin/content/order`, `order.edit`                                     | Own page, linked from the order editor as "Change the usual order"                                                                                                         |
| Sunday prep                                                                                   | `/admin/prep`, `listNeeds`, `prep.manage`                                | Notes and files shows that date's list with its ticks, for `prep.manage` only. The weeks-ahead page, series and slides stay                                                |
| Events on that date                                                                           | `/my/events`, `listEvents`, `events.read`                                | A block under the services. Signing up stays on the events page                                                                                                            |
| Draft helper, rota health                                                                     | `/admin/draft`, `/admin/health`                                          | Own pages (many weeks at once)                                                                                                                                             |

## 2. The page

### Addresses

- **`/my/schedule/<YYYY-MM-DD>`**: the service page. `?tab=order`, `times` or `files`; People is the plain address.
- **`/my/schedule/next`**: a 307 to the current day, from `liveTeamDay` (it moves on when today's last service is over). The menu and every undated old address point here.
- **`/my/schedule`**: Many weeks. `/my/schedule/month`: the printable month.
- **`/my/schedule/<date>/live`**: the live run. **`/my/schedule/<date>/print?service=`**: the printed order.

Why under `/my/schedule`: the menu place is called Schedule, "back to Schedule" then has a real parent, the team layout already serves every team (Chat and the directory live there), and no route uses the name. It is a shared page, so opening it never changes someone's team (`pageSpace`, `frameSpace`).

| Old address                                                                    | 308 to                                                      |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| `/my/this-sunday`, also with `?day=sunday` or `?view=booth`                    | `/my/schedule/next`                                         |
| `/my/this-sunday?date=D`                                                       | `/my/schedule/D`                                            |
| `/my/this-sunday/order`, `?date=D`                                             | `/my/schedule/next?tab=order`, `/my/schedule/D?tab=order`   |
| `/my/this-sunday/brief`, `?date=D`                                             | same, with `?tab=files`                                     |
| `/my/rota` with `when`, `who`, `view`, `edit`                                  | `/my/schedule` with the same query                          |
| `/my/rota/month?month=M`                                                       | `/my/schedule/month?month=M`                                |
| `/worship-team/order`, `/worship-team/band/practice`                           | `/my/schedule/next?tab=order` (keep a date if one is given) |
| `/worship-team/band/rota`                                                      | `/my/schedule?team=worship`                                 |
| `/worship-team/band/crew`                                                      | `/my/schedule/next`                                         |
| `/worship/order`, `/admin/schedule`, `/admin/creative/schedule` (308s already) | straight to the final address, never through two hops       |

An undated address must never 308 to a date: browsers keep a permanent redirect for good. It goes to `/my/schedule/next`, whose 307 is `no-store`. `next` must pass `tab` on. A `#hash` survives a redirect in the browser by itself.

### Header

```
< Schedule
Sunday 20 December
(<) (>)  Fourth Sunday of Advent
| You: Sound, 9:00 am   * Yes |
People   Order   Times   Notes and files
```

- **Title**: the day and date. Under it, the arrows and one line: the special service's name, else the prep series theme, else nothing.
- **Arrows** go to the previous and next date that has a service (`services` rows, past dates too). At an end the arrow is disabled and stays in place. They keep the current `?tab=`. Left and right keys work when the arrows have focus. Never a swipe alone.
- **You chip**: job, time, answer in words, with the job's colour down its edge. Two jobs are two chips; more are "and 1 more". It is a button that opens **Your part** (a `Sheet`; beside the page from 1024px). Not on that day: no chip, and the "next on" line.
- **Buttons, desktop**: Many weeks, Message, and Go live (only with `live.call`, on the day, and when `sundayShelved('live-run')` is false, so today nobody sees it). On a phone they are in one menu at the right of the arrows. All are plain buttons: the one solid button in view belongs to the tab (Fill, or Send).

**Your part** holds, in order: your answer (I'll be there / I can't make it, or Take back my yes), arrive by, room and call time, rehearsal answer, "Can you sing?" for the choir, then rows: My checklist (4 of 11), My field card, How Sound works, Save for no signal, Something's wrong? On the day itself People starts with one strip carrying **I'm here** and **My checklist**, so nobody hunts for them on a Sunday morning.

### People

```
* Said yes   o Not answered yet
Contemporary, 9:00 am   Main Sanctuary        10 of 12 places filled
  AV Team  your team            3 of 4  ...
  | Sound           Sam (you)          *
  | ProPresenter    Jordan             o
  | Camera          1 needed        [Fill]
  Band                          5 of 6   >
  Creative                      2 of 2   >
Traditional, 11:00 am   Main Sanctuary        11 of 11 places filled
  AV Team 4 of 4, Band 5 of 5, Creative 2 of 2   Everyone said yes  >
```

- **Services stack** in time order, each under a plain heading, never one card around the lot. A service that is full and where everyone said yes folds to one line, unless it holds your own team's work and it is today.
- **Phone**: your teams open, the others one row each that opens in place (`transition:expand`, `aria-expanded`). **Desktop**: team cards side by side in a grid of equal columns (three from 1024px, four from 1280px), all open, long ones stopping at six rows with "2 more".
- **In several teams** (AV and band, say): all of your teams open, in the fixed order AV, Band, Creative. Yours first, others after. In no team (the pastor): all folded on a phone. No switch between teams on this page.
- **Photo and Video** belong to the whole Sunday. They show in the Creative card of the first service with "all services", and are counted once.
- **Open place**: "1 needed" in amber with the job's name. Someone who said they can't is never named, and their place reads as needed; only that team's leader sees who (`seatsForShort` already counts band seats this way).
- **Names**: first names for everyone, with an initial when two match (`bandShort` for guests). Full rota names only go out to a leader of that team, in the Fill list.
- **Special service**: its own block, headed by its name ("Christmas Eve, 5:00 pm"), from the row's `note` and `special`. On a day with nothing else, the header line says the name too.
- **Added services** appear by themselves: use `servicesOn` and `serviceIds` from the catalogue, and pass the date to `serviceTime` and `roomFor`. Never a list of two names.
- **Events on the date** come last, under their title and time, with their crew rows. A date with only an event has People, Times and Notes and files, and no Order tab.
- **A date with nothing** (a service moved after an email went out): the header, both arrows, and "No service on this date." Not an error page. A malformed date is a 404.

### Order, Times, Notes and files

- **Order.** One service at a time when there are several, chosen with `Segmented` (your own first; read in the page as `?service=`). The order is one; the reading differs: booth cues for AV jobs, songs with keys for worship people, both behind a "Show" choice for someone in both. Song rows open to tempo, links, notes, my key and "I've learned it". "Document" switches to the planner's own words, as now.
- **Times.** Service times with rooms, rehearsals (day, time, place, run order), then "Be there by", one row per team. The booth lamps and clock stay off this page.
- **Notes and files.** A note per team (yours first), then Files: worship documents, playlist, series and readings; then Creative's shoots for `shoots.read`; then the prep list for `prep.manage`. A heading with nothing under it is not drawn.

### Many weeks

Today's Full rota, moved whole: grid on a desktop, day list on a phone, past view, the Edit switch. Three changes: each date is a link to its service page; a choice of AV and Creative, or Band (`?team=`, read in the page, kept behind `bandOn`); and it opens for everyone with the new capability, cut down to first names for people off the rota. The band part is eight weeks from `listBandServices`, as now.

### Go live

`/my/schedule/<date>/live` is `SundayBridge.svelte` and the live panels moved as they are, dark console look included, `live.follow`. It is where the cue tiles, booth lamps, pre-flight and "Your run" live on. While the live run is shelved there is no button to it, only a plain "Booth view" row in Your part for AV jobs, on the day and the day before.

## 3. Data

### Who may open it

A new capability **`service.read`**: `volunteer`, `coordinator`, `admin`, `av:member`, `worship:member`, `worship:lead`, `creative:member`, `creative:lead`, `pastor`. No existing one fits: `team.enter` leaves out guests, `live.follow` leaves out Creative, `band.read` leaves out AV. It needs a row in `capabilities.ts`, `capability-words.ts` and `roles.spec.ts`, and `/my/schedule` (and everything under it) in `guestMayOpen` (`src/lib/server/guest-pages.ts`). `/live` still asks for `live.follow`.

The capability opens the page. Each part still asks its own question on the server, and what a person may not see is **not in the page data**:

| Part                           | Asks for                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------- |
| Who is on, yes or not answered | `service.read`                                                               |
| Standby and learning           | `live.follow`, and never in a worship-only or Creative-only person's data    |
| Away names, who declined       | `rota.read` (AV, Creative), `band.manage` (band)                             |
| Booth cues                     | `live.follow` and not a worship-only person                                  |
| Song links, tempo, notes       | `band.read`; titles and keys with `service.read`                             |
| Rehearsal answers by name      | `band.manage`                                                                |
| Files and their words          | `worship.read` (a Creative-only guest sees that an order exists, not a file) |
| Shoots; prep list; events      | `shoots.read`; `prep.manage`; `events.read` and `readableTeams`              |
| Fill, menus                    | `can(roles, 'rota.edit', 'av' or 'creative')`, `band.manage`                 |
| Order editor and send          | `worship.manage`                                                             |

### One load, part by part

Slice 1 writes the frame so later slices never share a file:

- `src/lib/service-page.ts`: the types, `SERVICE_TABS`, folding and counting (pure, tested).
- `src/lib/server/service-page/people.ts`, `order.ts`, `times.ts`, `files.ts`, `lead.ts`: one function each, `(db, viewer, day) => part`. `viewer` holds roles, rota, person key and the acting flag; `day` holds the date, the service rows and the team.
- `src/lib/server/service-page/own-actions.ts` and `lead-actions.ts`: each exports an object of actions; the route spreads both.
- `src/lib/components/service/`: `ServiceHeader`, `YourPart`, `PeopleTab`, `OrderTab`, `TimesTab`, `FilesTab`.
- `src/routes/(team)/my/schedule/[date]/+page.server.ts`: reads `params.date` and **no search param**. Tabs, service and team choices go through `viewParam(page.url, ...)` in the page, so a tab never goes to the server.

| Tab             | Reads, through functions that exist                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Header          | `servicesInRange` for the day; two small `LIMIT 1` reads of `services` for the neighbours; `listSeries` with `prep.read`      |
| People          | `loadThisSunday`, `listBandServices(date, date)` with `bandSeatStates`, `listEvents`, `hereState` on the day only             |
| Order           | `loadOrder(db, rota, date, team)` (give it the team, or it picks its own day), `listSetlist`, `learnedFor`                    |
| Times           | `serviceTime` and `roomFor`, `band_services.call_time`, the rehearsal functions in `band-rehearsal.ts`, `service_notes` (new) |
| Notes and files | `worshipWeek`, `playlistsFor`, `service_notes`, `listShoots` with `spotsForShoots`, `listNeeds(date, date)`                   |
| Your part       | `loadMySundays` row for the date, `loadJobGuides`, `helpFor`                                                                  |

Performance rules (`docs/PERFORMANCE.md`): start the day's rows, band, events, notes and settings in one `Promise.all`; chain the order and files onto the team with `.then`. Stream only Your part's guides and the leader part. One `IN (...)` query for several services' setlists, never one each (`bandSetlistFor` does one each today: add `listSetlistMany`). `loadThisSunday` reads 62 days of confirmations to find a day; add an option to stop at the given date, and treat a result for another date as "no service". Target: no more D1 calls than `/my/this-sunday` has now for the same person; put both numbers in the slice 1 pull request. `depends('rota:data', 'live:data')` keeps today's live refresh.

### New tables

Four, all additions, none before slice 3, none of them in `SHARED_TABLES` (they hold people, or change by the minute).

- **`service_notes`** (slice 3): `service_id`, `team` (`av`, `creative`, `worship`), `note` (500), `call_time`, `version`, `updated_at`, `updated_by`, primary key `(service_id, team)`. The band's call time stays in `band_services`; this table never copies it. Written only by `src/lib/server/service-notes.ts`.
- **`service_nudges`** (slice 6): `service_id`, `team`, `by_person`, `at`, for "Ask everyone who has not answered", at most one a day per team and service.
- **`service_orders`** (slice 7) and **`service_order_sends`** with **`service_order_people`** (slice 9): section 4.

`av_sundays.id` is the service id everywhere. A date can have more than one row, so never key a table by date alone.

## 4. The Order tab as an editor

### What is stored

`service_orders`, one row per service: `service_id`, `service` (the catalogue id, or `special`), `items` (the working copy, JSON), `shared_items` (what everyone reads, NULL until shared), `source` (`usual`, `document`, `plan`, `copy`), `source_ref`, `version`, `shared_at`, `shared_by`, `updated_at`, `updated_by`, `archived_at`; primary key `(service_id, service)`. One JSON list rather than a row per item, because the live run copies a whole order, `checkOrder` already checks a whole list, and a reorder is then one guarded write. Every write is `UPDATE ... WHERE version = ?`; a stale one changes nothing and says "Pat changed this a minute ago. Load their version."

One item, in `src/lib/service-order.ts` (built on `order-doc.ts`: same ids, same kinds, 40 items, title 80, section 40):

| Field                            | Rule                                                                                                                                                                |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `section`, `title`         | As the usual order                                                                                                                                                  |
| `kind`                           | `song`, `read`, `talk`, `word`, shown as Music, Reading, Sermon, Spoken (`KINDS`)                                                                                   |
| `who`                            | Who leads it, 60 characters, free text with first names suggested from that service's band and pastors                                                              |
| `length`                         | Seconds, 0 to 7200, typed as minutes. The start time of each row is worked out, never stored                                                                        |
| `notes`                          | `av`, `worship`, `creative`, 200 characters, one line each                                                                                                          |
| `cues`                           | Booth cues per job, carried over from the usual order by item id or `cuesFor`. Changed under "Booth cues"                                                           |
| `songId`, `songKey`, `setlistId` | Song from `listSongs` (`songs` table). With a `setlistId` the key is read live from `band_setlist`, so there is one truth; without one, `songKey` passes `cleanKey` |
| `archived`                       | Removed, with Undo. Never deleted                                                                                                                                   |

**Never lyrics.** There is no field that could hold a verse: every field is one line with a limit, the checker drops line breaks, and the help text says so.

A song picked on the order is not put on the band's setlist by itself. With `band.manage` the panel offers "Add to the setlist" (`saveSetlistRow`, the only writer). Without it, the row says "Not on the band's setlist yet".

### Starting one

Nothing is created by opening a page. "Plan this order" makes the row, filled from the first of these that exists: the file that came in (`loadOrder` `week` with `from: 'document'`), the Planning Center plan, the usual order for that service type. The sheet says which, and lets the person choose another, including "Copy another date". From a file, it says "Filled from the file that came on 12 December. 2 lines could not be placed, check them." A service type with no usual order (an added one, a special) starts from "Copy another date" or empty; slice 7 also lets `/admin/content/order` hold a usual order for any service type by its key (`ORDER_SERVICES` is a fixed pair today).

### Beside the file and the Planning Center link

`loadOrder` decides for the whole hub, in this order: **shared hub order, then the Planning Center plan, then the file, then the usual order.** `from` gains `'hub'`. A working copy that is not shared changes nothing for anyone but editors. The file is never hidden: the Document view and Notes and files show it as now, and importing, the AI reader, the switches and the Planning Center link are untouched. If a file arrives after the order was shared, the shared order stays and the editor sees "A newer file came in. Look at it. Fill from it." Never a merge by itself.

Because the change is inside `loadOrder`, these follow with no work of their own: the order page, `/booth`, `plannedService` in `live-plan.ts` (the live run), `choir-mail.ts`, `pp-checks.ts`, `worship-view.ts`. These need a line each: `faith.ts` (readings from `docsForSunday`), `my-dashboard.ts` ("the order is in"), `worship-watch.ts` (a shared order counts as arrived), `licensing.ts` `orderSource` (songs used), and `band-mail.ts`, whose weekly email does not carry the order today and gains a short one (titles and keys).

`OrderPageData` is typed for the first two services only. Slice 7 adds `hub`, keyed by service id and service, for added and special services, and gives live and choir readers nothing new for those.

### How it looks

Rows like a table: start time, length, title with its key, who leads. Section names are plain labels between rows. A handle at the left drags; every row also has Move up and Move down in its menu, and the keyboard moves a row with Alt and the arrows. A plus between rows adds there. Tapping a row opens the item in a panel beside the list (a full sheet on a phone) with Previous and Next, so a whole order is edited without closing it. The foot shows the total length and the planned end. Saves as you go, in one call a second at most, with "Saved" in words.

- From Mobbin: the panel beside a list that stays visible, with the extra fields folded ([Tripadvisor](https://mobbin.com/screens/13e0064e-e440-4260-b8ac-1753bf09227c)); the handle and plus that appear at a row's left edge ([Fabric](https://mobbin.com/screens/591d24ca-db44-4fb7-969d-1fd218ddaaad), here always visible on touch).
- For the send: "Review (11)" before anything goes ([folk](https://mobbin.com/screens/1f1e03a1-8af5-41a5-a1a8-918761931f50)), and the count in the title and on the button, with a warning above when something is missing ([Calendly](https://mobbin.com/screens/c8ea92b3-186c-4bf0-a25c-dd75ebb65455)). Patterns only, the hub's own colours and type.

### Who may edit

`worship.manage` (coordinators, admins, worship leads) edits, shares and sends. `order.edit` stays the capability for the usual order, so a site editor cannot change a Sunday. The pastor reads. Every share and send is audited with ids only.

### The send

One solid button: **Send to 14 people**. Beside it, plain: "Show on the page only". Sending also shares.

1. It opens a review sheet: the email as it will look, an optional line from the sender (300 characters), and the people in three groups, each with a switch.
2. Press **Send to 14 people**. The action stores a `service_order_sends` row and returns; it sends nothing itself. Until the pull picks the row up, "Cancel" works.
3. The pull sends. The page then says "Sent to 14 people, Thursday 7:40 pm", and after a later edit, "Changed since it was sent. Send the update to 14 people."

**Who is on the list** (`src/lib/server/order-recipients.ts`, people by key, never an address in page data):

| Group                    | Where it comes from                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Everyone on that service | AV, Creative and added seats from the rota rows; band seats from `listBandServices`, leaving out anyone who said they can't                |
| The pastors              | `role_grants` with the role `pastor`, not revoked                                                                                          |
| Band and AV leaders      | `bandLeaders` in `band-mail.ts` (worship leads and admins); AV leaders from Setup (`parseCoordinators`), as `teamLeadAddresses` reads them |

Each person once, by address. The choir is not on it: their weekly email carries the same order. A leader edits it in the sheet: a switch leaves someone out this time; "Always include" and "Never include" are kept in `service_order_people` (`person`, `mode`, `by_person`, `at`, `ended_at`). "Add someone" picks from people the hub already knows (Roster, team members, role grants). Someone with a grant who has never signed in gets a key through `ensureWorshipAccount`, which sends nothing. For someone the hub does not know, the sheet says where to add them; there is no box to type an address into. People with no email on file are listed under the count, not in it.

`service_order_sends`: `id`, `service_id`, `service`, `items` (exactly what was sent), `people` (the keys as reviewed), `note`, `by_person`, `at`, `started_at`, `done_at`, `cancelled_at`. The stored copy is the history; no separate history table.

**Mail code, exactly.** Follow `docs/FEATURE-RULES.md` "Member emails" ("Sends only from the pull; a page action only records the ask, as news 'Email now' does") and "Email design". Copy the shape of `news-send.ts` and `news()` in `roundup-mail.ts`:

- New `src/lib/server/order-mail.ts`, called from the pull beside the other senders, in batches of `BATCH` (25), finishing the row when nobody is left.
- `sendToMember(run, { kind: 'order', ref: <send id>, person, setting: 'order', essential: true, team: 'worship', fromName: WORSHIP_FROM_NAME, ... })`. `essential` because a leader pressed it for a day that is near: it skips quiet hours and the daily cap for extras, and still respects a person's "off", a leader's hold and a complaint. A child's guardian gets it `instead`, as news does.
- `setting: 'order'` is a new row in `email-settings.ts` ("Order of service", at once or off), in `TEAM_EMAILS` for holds, in `EMAIL_CONTROLS` with `defaultOn: true` and secret name `MAIL_ORDER`, checked with `kindOnUnlessOff`. So no secret has to be set; `off` is the master off. Also a sample in `email-samples.ts` and rows in `member-links.spec.ts`.
- **Test mode**: nothing reaches anyone until a leader presses Send. "Send me a test" goes to `MAIL_TEST_TO` only, through the existing test path, and is claimed apart (`order-test`). Builders use specs with a fake sender, never the button.
- **The day's limit**: the mail service allows 100 a day, 10 kept for sign-in. The review sheet reads what is left (a small new reader beside `reserveSend` in `mail.ts`) and, when it is short, says "Only 9 emails are left today. The rest go tomorrow morning." before the press.

**The email** carries the whole order in its body: start time, title and key, who leads, length, and the note for each team, built from `email-kit.ts` blocks, with a plain text version. One button, "Print version". Attachments are calendar files only in this hub (`mail.ts`), so the print version is a page: `/go/order/<token>`, no sign-in, signed like `ask-link.ts` under its own `order1.` domain with `LINK_SECRET`, naming one send. It draws the stored copy with `OrderPrint.svelte` on one sheet of paper, works until 14 days after the service, is `private, no-store` and `noindex`, has no links into the hub, and never writes.

**Names in it.** The order names who leads each item, so this email is the one exception to "never another person's name" in "Member emails". It carries only what a leader typed into the order: never the file's full words, which may hold children's names and stay on signed-in pages. The `who` field says "First name only for a child".

Nothing is scheduled: no day, no reminder, no sending by itself.

## 5. Leaders on the page

A leader sees the same page. For a team they lead, three things are added (`lead.ts`, streamed, so the page never waits for it).

- **Fill** on an open place opens a panel: "Camera, Contemporary, 9:00 am", then free and trained people, longest since they last served first, each with **Ask** and "Put on". Under them, folded, anyone else on the team and why they are not suggested. Candidates come from one `fillCandidates` run for the date (the function behind `askableFor`), not one per place. For the band, from `draftBand` and `slotWarnings`.
- **Change or clear** a filled place: the row's menu, same panel.
- **Team menu** (three dots on the team card, and the same items on right click):
  - **Ask everyone who has not answered (3).** Nothing does this today. It writes one `service_nudges` row; each of those people gets a "Can you be there?" row in For you and a phone notice with fixed words, through the notice kinds that exist (`confirm` for AV and Creative, `band-seat` for the band). No email: Friday's reminder stays the email. Once a day.
  - **Message AV Team.** Opens the team's own room in Chat with the date and the names of the people on already in the message box, not sent. The per-Sunday crew rooms stay shelved (Nathan, 2026-12-06: one channel per team), so this page must not bring them back. The header's Message does the same for anyone with `chat.post`; someone in two teams chooses which.
  - **Suggest people (2 open).** A sheet with a name per open place, each with a switch, and "Put on 2 people". Then a banner that stays until you leave: "Put on 2 people, AV Team. **Undo**".
  - **Note and call time**, and links to that team's own setup pages.

**Every write uses a path that exists:**

| Team            | Write                                                                                                                                                                                                  | Undo                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| AV and Creative | `callAction`, through `bothDesksActions()` (`slot`, `ask`, `askInTurn`, `stopInTurn`, `withdraw`, `fillNow`) and `acceptPicks` for suggestions, always with `expected`                                 | The same `slot` write back, `expected` the person just put on |
| Band            | `setBandSlot` with `expected` and `version`. Band seats are the hub's own tables and have never gone through `callAction`; do not add a path that writes them any other way, or move them in this work | The same call with `undo: true`                               |

Band seat names and their order are Worship jobs now (`Catalog.bandJobs`, pull request 863), and who sits in a seat is still `setBandSlot`. The band's move onto service types is being built in parts by another session (step 9 of `docs/FLEXIBLE-SERVICES-PLAN.md`). If a later part changes how a seat is written, follow it: the page calls the function, never the table. An undo that meets a newer change stops and says who is on now. The server checks the team on every action (`requireDesk`, `band.manage`); hiding a button is never the check. On a past date there are no leader buttons.

## 6. Slices

Each is one Sonnet session and one pull request, with lint, check, tests, build, `ui:budget` and `ui:tokens` clean, its part of "Service page" in `docs/REFERENCE.md` and `docs/FEATURE-RULES.md` (slice 1 adds the section with a heading per tab, so later slices do not collide), 320px and both themes checked, and Large text checked.

| Order | Can run at the same time | Why it is safe                                                                    |
| ----- | ------------------------ | --------------------------------------------------------------------------------- |
| First | 1 alone                  | It fixes the shape the others fill in                                             |
| Then  | 2, 3 and 10              | One part file and one tab component each; 10 is another route                     |
| Then  | 4, 5, 6 and 7            | 4: files. 5: header, own actions. 6: people, lead actions. 7: no page files       |
| Then  | 8 and 11                 | 8: the editor. 11: forwards.                                                      |
| Last  | 12, then 9               | 12 shares the menu files with 11. 9 last: nobody should receive a page half moved |

Migrations: 3, 6, 7 and 9 each take one. With several open, the later one to merge renumbers.

**1. The page and People, read only.** New: the files listed in section 3 (parts for later slices return null and their tabs are not drawn), `/my/schedule/[date]`, `/my/schedule/next`. Changed: `capabilities.ts`, `capability-words.ts`, `guest-pages.ts`, `scripts/ui-routes.mjs`, `team-sundays.ts` (the date option). Tests: `service-page.spec.ts` (counts, folding, team order for one, two and no teams, Photo and Video counted once); `service-page/people.spec.ts` with `seedRota` (an added service, a special, an event-only date, an empty date, a malformed one, a band seat marked can't, the band switch off); a privacy spec that reads the whole payload as AV volunteer, band guest, Creative guest, pastor and acting guardian and finds no away name, decliner or last name. **Done** when all five can open a date by address and the arrows walk past and future dates.

**2. Order, read only.** `order.ts`, `OrderTab.svelte`, the `use` endpoint, and `OrderSheet.svelte` drawn inside the tab with a `bare` option (no page header or back link of its own). Adds `listSetlistMany`. Tests: every state listed in section 1; worship people get no cues in the data; `loadOrder` is given the team. **Done** when the tab and the old order page show the same thing for the same date and person.

**3. Times.** Migration `service_notes`, `service-notes.ts`, `times.ts`, `TimesTab.svelte`, the call time form for leaders. Tests: guarded write, another team's leader refused, the band's call time read from its own table, a date whose times were changed. **Done** when a changed call time shows for that team and nobody else's changes.

**4. Notes and files.** `files.ts`, `FilesTab.svelte`, the note form, "Add a file" through `uploadWorshipDoc`. Tests: each part missing from the data without its capability; empty parts not drawn. **Done** when everything on the old brief is found here for a Creative guest.

**5. Your part.** `ServiceHeader.svelte`, `YourPart.svelte`, `own-actions.ts`: confirm and take back, rehearsal answer, choir answer, my key, learned, I'm here, each calling today's function with the person from the session, never a field. Shows at once and goes back with a message if refused, as the band pages do. Tests: cannot answer for anyone else, cannot answer a past date, guardian limits. **Done** when a volunteer can do from this sheet everything the lead card did.

**6. Leaders.** `lead.ts`, `lead-actions.ts`, changes in `PeopleTab.svelte`, migration `service_nudges`, the For you row. Tests: each action refused for another team's leader; a stale write; suggest then undo leaves the rows as they were; undo over a newer change stops; nudge once a day and only to people who have not answered. **Done** when a leader fills a place in three taps on a phone.

**7. The order's data.** Migration `service_orders`, `src/lib/service-order.ts`, `src/lib/server/service-orders.ts` (the one writer), `loadOrder`, usual orders by service type, and the readers listed in section 4. No screen. Tests: precedence in all combinations, an unshared copy invisible, checker limits and line breaks, a song's key following the setlist, the live run and choir email reading a shared order. **Done** when a row put in by a spec changes the order everywhere and removing it puts the file back.

**8. The order editor.** `src/lib/components/service/order/` (`OrderEditor`, `OrderItemPanel`, `StartOrder`), drawn by `OrderTab.svelte` for `worship.manage`, its actions in `order-actions.ts`. Tests: move by button and by keyboard, stale save, start from each source, no setlist write without `band.manage`. **Done** when a whole order can be planned on a phone with no drag. "Send" is not drawn yet; "Show on the page" is.

**9. The send.** Migration for the two send tables, `order-recipients.ts`, `order-mail.ts`, `SendOrder.svelte`, `OrderPrint.svelte`, `/go/order/[token]`, `/print`, the settings and controls rows, the short order in the band's weekly email. Tests: count on the button equals keys stored equals emails built; one person in three groups gets one; a press twice makes one send; cancel; resume after a full batch; the test address only in test mode; token altered, expired and for a cancelled send; no file text in the email. **Done** when the specs pass and a test email has been drawn in the preview. Nobody presses Send.

**10. Many weeks.** `/my/schedule/+page.*` and `/month` on a shared loader moved out of `/my/rota` (`src/lib/server/many-weeks.ts`), dates linking to the service page, the Band choice. The old route keeps working from the same loader until slice 12. Tests: full-rota specs run against the new address; a guest's payload has first names only. **Done** when both addresses draw the same rota.

**11. This Sunday forwards.** `SundayBridge.svelte` moves to `[date]/live`; `/my/this-sunday`, `/order` and `/brief` become `+server.ts` 308s; `sundayPath` in `hub-paths.ts` and the ways in change (`team.ts`, `SundayMode`, `TicketLinks`, `NextShift`, palette, search, tours, tips, share cards, email samples and blocks, `semantics.ts`, `instant.ts`, `nav-shell.ts`, `scripts/pwa-check.mjs`). Grep `my/this-sunday` in `src` and `scripts`: 71 files name it today; only the redirects and their spec may be left. The menu item becomes "Schedule", to `/my/schedule/next`. Tests: the address table in section 2, with queries; no chain of two. **Done** when every link in every email sample opens the right tab in one hop.

**12. The rota and worship pages forward.** `/my/rota`, `/my/rota/month`, `/worship-team/order`, `/worship-team/band/practice`, `/band/rota`, `/band/crew`, plus the older 308s re-pointed. "Full rota", "Setlists" and "Order" leave the menus; `BandTabs` keeps My Sundays, Me and the leader pages. Update `CLAUDE.md`, the sections named below, and write the Team news post as a draft for a person to publish. **Done** when the menu has one item for all of it.

## 7. Risks, and what this replaces

| Risk                                                              | What we do                                                                                                                               |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| One page for everyone shows someone too much                      | Each part is cut on the server; the privacy spec in slice 1 reads the raw payload for five kinds of person and grows with each slice     |
| The page is slower than the ones it replaces                      | One load, parts together, leader part streamed, the call count in each pull request                                                      |
| A Sunday morning job gets harder to find than on "your job first" | The chip is always in the header, and the day's strip puts I'm here and the checklist first. Do slice 11 on a Monday, never a Saturday   |
| Two orders disagree (the hub's and a newer file)                  | The shared order wins, the file stays in view, the editor is told. Never merged by itself                                                |
| The send reaches the wrong people, or twice                       | The reviewed list is what is stored and sent; one claim per person and send; cancel until the pull starts                                |
| The day's email limit is used up by a send                        | The sheet says how many are left first; sign-in codes keep their own 10                                                                  |
| A permanent redirect to a date that passes                        | Undated addresses only ever go to `/my/schedule/next`                                                                                    |
| Another session changes band seats at the same time               | Use the functions, not the tables; merge `main` right before slices 1 and 6 and read the status line of `docs/FLEXIBLE-SERVICES-PLAN.md` |
| Old tabs and saved pages open during the switch                   | Form posts to old addresses: keep a 303 back to the new page in slices 11 and 12 for a month                                             |

**Earlier decisions this replaces**

In `CLAUDE.md`:

- "Console feel": This Sunday's boards and cue tiles as an everyday page. They stay on the live page and in the booth.
- "One navigation": "Team and worship nav is three areas, Schedule, Learn, Team", for the items This Sunday, Full rota, Setlists and Order, which become one Schedule item. The rest of the menu changes in the take's step 6, not here.
- "Team workspaces": only for this page, which never asks `workspaceFor`. The Creative person's redirect to the brief goes.
- "Security headers", "Edge cache", "A view of one page never goes to the server" and `callAction` as the only rota write all stand.

In `docs/DESIGN.md`:

- "This Sunday: your job first" (2026-12-06): the lead card becomes the chip and Your part. Its order of importance stays inside the sheet.
- "Cue grid and station tiles" and "Home, This Sunday and the day's pages": no longer the everyday page.
- "The usual order (This Sunday)" and "The planner's document": the rules stand, the place changes.
- "Full rota grid" and "Full rota on a phone": now Many weeks, otherwise unchanged.
- "This Sunday: the band's songs", "Band pages" (the Setlists and rota parts) and "Creative home and Sunday brief" (the brief part).

In `docs/FEATURE-RULES.md`:

- "Worship band rota": "One page per Sunday, the choir on Overview" (Setlists is no longer that page; the choir is still asked under the Traditional service only, never under a band service) and band names limited to `band.read`: first names and answers are now on the shared page, for everyone with `service.read`.
- "Worship documents": "This Sunday's order" has a fourth source, the hub's own. "Never invent an item", "never reword" and "Her document is always on the page" stand.
- "Member emails": the order email may name who leads an item.
- "Creative home and Sunday brief": the brief is no longer a page, and Creative guests, who see no names on it today (`names` asks for `team.enter`), now see first names like everyone else.
- "Choir": item titles in the choir's email may come from a shared hub order as well as a file.

**Kept on purpose:** first names only, no away dates to volunteers, one chat channel per team, the Sunday shelf, the planner's file always in view, no lyrics, one open ask per place, and the checklist, offline copy and signed email pages at their own addresses.
