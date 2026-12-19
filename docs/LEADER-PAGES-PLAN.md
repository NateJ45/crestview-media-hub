# Leader pages plan

Fewer leader pages, so a leader finds the thing they came for in one or two steps. Started
2026-12-11 after the visual consistency audit (PRs 782 and 783). The rules this plan works inside
are `docs/DESIGN.md` "Leader tabs and More" and "Lead group and Hub settings": one navigation,
five tabs at most per destination at desktop (more go behind "More"), never a page with no way
back, and "leader" (never "coordinator") in anything people see. This file is the plan, the map
and the status.

This plan owns the structure of the leaders area: which leader pages exist, which merge or become
views, and where each sits in `src/lib/admin-nav.ts` and `src/lib/lead-nav.ts`. It also carries
the structural items of the flow audit's package 8 (`docs/flow-audit/PLAN.md`, decided by Nathan
on 2026-12-11; see "From the flow audit" below). How a strip draws on a phone (package 3) and the
Needs you ranking and landing (package 5) belong to the flow audit's own work and follow this
plan.

## Why

The leaders area grew one feature at a time, and each feature brought its own page. Today
`adminPages` in `src/lib/admin-nav.ts` holds 80 addresses. An admin with no workspace set can
open 79 of them (73 in the AV workspace, 50 in Creative, 44 in Worship; All leader pages itself
is the 80th). Sixteen of those are the content editors that already open beside All content's
list (PR 782), so All leader pages lists 63 rows. Many of those rows are one job split in two
(Live runs and the recap, Gear and its faults, Feedback and Search) or one team's copy of
another's page (three enquiry boards).

The goal Nathan approved is about 25. Usage is not measured yet, so the grouping below goes by
what each page is for, not by traffic; the flow audit's tap counts (`docs/flow-audit/*.md`) back
up where weekly work should live.

## How we count

A **place** is a tab or a "More" item in a destination: something a leader sees in the menus.
Views of one page (`children`) and the editors beside All content are part of their page, not
places of their own. Sub-pages reached from a button on their parent (with a back link) are
listed separately below, because they add no menu entry.

| Workspace (admin)  | Addresses today |      Places after |
| ------------------ | --------------: | ----------------: |
| AV Team            |              73 |                25 |
| Creative           |              50 |                18 |
| Worship            |              44 |                17 |
| No workspace (all) |              79 | about 30 (note 1) |

Note 1: someone with no workspace of their own (church staff, an editor off the rota) keeps one
frame of everything; they see the AV places plus the Creative and Worship ones, each per-team row
named for its team.

Sub-pages after (no menu entry, each opened from its parent with a back link): Assigned learning
(from Training), Questions to check (from Courses), Booth links (from Switches), Church overview
(church staff's landing page only) and the Sunday record (shelved, opens by address).

## The ways a page goes

- **Keep**: it stays a place.
- **View of X**: it keeps its address and its own `requireCan`, and becomes a view of X
  (`children` in `GROUPS`). Nothing redirects. Per DESIGN.md, a page that has a view switch of
  its own never gets `children`; it becomes a sub-page of X instead (`also` plus `parents`).
  Whether a page's views draw as a chip row or join the strip on a phone is a drawing rule in
  `ui/Tabs` (the flow audit's package 3: a page with only two views puts them in the strip), not
  a structure change.
- **Merge into X**: its route answers 308 to X with the query kept, so emails, bookmarks and
  links in stored pages still land. X does the job for every team the old pages covered.
- **Remove**: the page and its entry points go (only where Nathan decided it).

## Weekly work in the team, once-a-year work in Hub settings

Nathan, 2026-12-11 (flow audit package 8), partly reversing the 2026-12-09 split: work a leader
does every week lives in their team's Lead group; Hub settings (Content and Setup) keeps what
changes once a year. So Team news, Gear, Faults and Help cards move to the AV Lead group; Creative
news and Creative emails to the Creative one; this Sunday's worship documents, the usual order
and the song log to Worship's.

## The target, destination by destination

Counts are places in the AV workspace, with Creative and Worship after a slash where they differ.

### Today (4 / 5 / 3)

| Place     | What it holds                                                                              |
| --------- | ------------------------------------------------------------------------------------------ |
| Needs you | `/admin` (AV) or `/admin/creative` (Creative): one per workspace, as now                   |
| Prep      | Views: Needed, Series, Loop                                                                |
| Requests  | As now                                                                                     |
| Team news | Moves in from Content (the page itself is unchanged: who reads a post is its own audience) |
| Emails    | Creative only: the Creative emails (shoot week, leader alerts), out of Content             |

Live runs and the Sunday recap are both shelved (`sunday-shelf.ts`); they become one page with two
views and drop out of All leader pages while shelved, as they already have no tab.

### Schedule (2 / 1 / 1)

| Place      | What it holds                                       |
| ---------- | --------------------------------------------------- |
| Draft rota | As now                                              |
| Events     | Views: Events, Shoots, Meetings (Meetings moves in) |

The AV Schedule desk and the Creative one already draw the same `ScheduleDesk` as the full rota's
Edit switch (`/my/rota?edit=1`, which the Lead group's Plan Sundays opens since 2026-12-09). Both
merge into it (308). The Creative desk's "Coming up" list is the shoots and Creative events, which
Events and its Shoots view already show. Meetings are team meetings and rehearsals: events with a
yes or no, so they join Events. Away check is removed (Nathan, flow audit), with its Needs you
row, once the two away stores are settled.

### People (4 / 3 / 2)

| Place           | What it holds                                                                |
| --------------- | ---------------------------------------------------------------------------- |
| People          | AV: views Everyone, New people. Creative: the Creative rota, as now          |
| Enquiries       | One board for all three teams (AV, Creative, Worship), filtered by workspace |
| Roles and teams | Views: Roles, Your team (Your team stays a team lead's door)                 |
| Safeguarding    | Views: Training dates, Under 18s, Linked children                            |

The three enquiry boards (`/admin/enquiries`, `/admin/creative/enquiries`,
`/admin/worship/band/enquiries`) already share `enquiry-board.ts` and the `enquiries` table. They
merge into `/admin/enquiries`, which becomes hub-wide (no `teams`): the workspace picks the desk
(`workspaceFor`), and each move still checks `enquiries.read` or `band.enquiries` for its own
desk. The other two addresses answer 308 with `?team=` so a leaders' email still opens the right
board. Linked children (guardians of under 18s) joins Safeguarding. The First Sunday pack is words
a newcomer reads, so it becomes an editor in All content.

### Academy (3 / 2 / 2)

| Place    | What it holds                                                     |
| -------- | ----------------------------------------------------------------- |
| Training | As now, with Assigned learning as its sub-page                    |
| Courses  | Views: Courses, Job paths (Questions to check stays its sub-page) |
| Guides   | Views: Guides, Checklists                                         |

Job paths and courses are the lessons someone works through; guides and checklists are what they
read on the day.

### Booth, AV workspace only (1)

| Place | What it holds                                                    |
| ----- | ---------------------------------------------------------------- |
| Gear  | Views: Gear, Faults, Help cards (out of Setup, into the AV Lead) |

Faults are gear that is broken; Help cards are what an operator opens when it breaks. The help
cards get one name everywhere (flow audit package 8); the rename rides with this step.

### Band and Sundays, Worship workspace only (3)

| Place           | What it holds                                                         |
| --------------- | --------------------------------------------------------------------- |
| Band rota       | Views: Schedule, Setup                                                |
| Band people     | Views: People, Choir                                                  |
| Order and songs | Views: This Sunday's order (Worship documents), Usual order, Song log |

Sign-ups leaves the band desk for the one Enquiries board. Worship documents leaves AV's Plan
Sundays, the usual order editor leaves All content and the song log leaves Licensing: all three
are the worship side's weekly work. Their capabilities do not change, so the AV crew can still
open the order (a link from This Sunday). Band leaves the destinations of a Creative-only leader
(flow audit).

### Content (4 / 3 / 3), Hub settings

| Place        | What it holds                                   |
| ------------ | ----------------------------------------------- |
| All content  | As now, its editors plus First Sunday           |
| Public pages | As now                                          |
| Pictures     | As now                                          |
| Email words  | As now (AV's emails; Creative's moved to Today) |

The sidebar's "Hub settings" link and the editor called "Hub settings" stop sharing a name (flow
audit): the editor is renamed for what it holds (the links people are sent to and the "Being
checked" marks).

### Insights (4 / 3 / 2)

| Place       | What it holds                                                       |
| ----------- | ------------------------------------------------------------------- |
| Report      | Views: Team, Stream                                                 |
| Rota health | `/admin/health` (AV) or `/admin/creative/health` (Creative), as now |
| Logs        | As now (AV)                                                         |
| Hub use     | Views: Feedback, Search, Speed, Chat oversight                      |

The stream report is a report. Feedback, Search, Speed and Chat oversight are all "how the hub is
working for people", read now and then; together they empty the "More" menu. "Team health" in the
Creative workspace opens Creative's own numbers (flow audit).

### Setup (3 / 1 / 1), Hub settings

| Place      | What it holds                            |
| ---------- | ---------------------------------------- |
| Rota setup | As now                                   |
| Switches   | As now, with Booth links as its sub-page |
| Licences   | As now, out of "More"                    |

## Every address

| Address                                                    | Today                   | After                                         |
| ---------------------------------------------------------- | ----------------------- | --------------------------------------------- |
| `/admin`                                                   | Today tab (AV)          | Keep: Needs you                               |
| `/admin/creative`                                          | Today tab (Creative)    | Keep: Needs you (Creative)                    |
| `/admin/staff`                                             | Today, staff only       | Sub-page: church staff's landing only         |
| `/admin/live`                                              | Today, shelved          | View of the Sunday record (shelved)           |
| `/admin/recap`                                             | Today, shelved          | Keep as the Sunday record (shelved)           |
| `/admin/requests`                                          | Today tab               | Keep: Requests                                |
| `/admin/prep`                                              | Today tab               | Keep: Prep                                    |
| `/admin/prep/series`                                       | View of Prep            | View of Prep                                  |
| `/admin/prep/loop`                                         | View of Prep            | View of Prep                                  |
| `/admin/news`                                              | Content tab             | Keep: Team news, in Today                     |
| `/admin/creative/emails`                                   | Content, More           | Keep: Emails, in Creative's Today             |
| `/admin/all`                                               | Index                   | Keep (the index, not counted)                 |
| `/admin/schedule`                                          | Schedule tab (AV)       | Merge into `/my/rota?edit=1`                  |
| `/admin/creative/schedule`                                 | Schedule tab (Creative) | Merge into `/my/rota?edit=1`                  |
| `/admin/draft`                                             | Schedule tab            | Keep: Draft rota                              |
| `/admin/away`                                              | Schedule, More          | Remove, with its Needs you row                |
| `/admin/events`                                            | Schedule tab            | Keep: Events                                  |
| `/admin/shoots`                                            | View of Events          | View of Events                                |
| `/admin/meetings`                                          | Schedule, More          | View of Events                                |
| `/admin/worship`                                           | Schedule tab            | View of Order and songs (Worship)             |
| `/admin/people`                                            | People tab              | Keep: People                                  |
| `/admin/new-people`                                        | People tab              | View of People                                |
| `/admin/creative/people`                                   | People tab (Creative)   | Keep: People (Creative)                       |
| `/admin/enquiries`                                         | People tab (AV)         | Keep: Enquiries, all three teams              |
| `/admin/creative/enquiries`                                | People tab (Creative)   | Merge into `/admin/enquiries?team=creative`   |
| `/admin/worship/band/enquiries`                            | Band tab                | Merge into `/admin/enquiries?team=worship`    |
| `/admin/people/roles`                                      | People tab              | Keep: Roles and teams                         |
| `/admin/people/team`                                       | View of Roles, door     | View of Roles and teams, door                 |
| `/admin/people/safeguarding`                               | People, More            | Keep: Safeguarding                            |
| `/admin/people/under-18`                                   | View of Safeguarding    | View of Safeguarding                          |
| `/admin/people/children`                                   | Sub-page of People      | View of Safeguarding                          |
| `/admin/first-sunday`                                      | Sub-page of New people  | Editor in All content                         |
| `/admin/training`                                          | Academy tab             | Keep: Training                                |
| `/admin/training/assigned`                                 | Sub-page of Training    | Sub-page of Training                          |
| `/admin/courses`                                           | Academy tab             | Keep: Courses                                 |
| `/admin/paths`                                             | Academy tab             | View of Courses                               |
| `/admin/courses/review`                                    | Sub-page of Courses     | Sub-page of Courses                           |
| `/admin/wiki`                                              | Academy tab             | Keep: Guides                                  |
| `/admin/checklists`                                        | Academy tab             | View of Guides                                |
| `/admin/gear`                                              | Setup tab               | Keep: Gear, in the AV Lead group              |
| `/admin/faults`                                            | Setup tab               | View of Gear                                  |
| `/admin/panic`                                             | Setup tab               | View of Gear                                  |
| `/admin/worship/band`                                      | Band tab                | Keep: Band rota                               |
| `/admin/worship/band/setup`                                | Band tab                | View of Band rota                             |
| `/admin/worship/band/people`                               | Band tab                | Keep: Band people                             |
| `/admin/worship/band/choir`                                | Band tab                | View of Band people                           |
| `/admin/content/order`                                     | Editor in All content   | View of Order and songs (Usual order)         |
| `/admin/songs`                                             | Setup, More             | View of Order and songs (Song log)            |
| `/admin/content`                                           | Content tab             | Keep: All content                             |
| `/admin/content/*` (the other 15 editors, `CONTENT_PAGES`) | Editors in All content  | Editors in All content (Hub settings renamed) |
| `/admin/pages`                                             | Content tab             | Keep: Public pages                            |
| `/admin/media`                                             | Content tab             | Keep: Pictures                                |
| `/admin/emails`                                            | Content tab             | Keep: Email words                             |
| `/admin/report`                                            | Insights tab            | Keep: Report                                  |
| `/admin/stream`                                            | Insights tab            | View of Report                                |
| `/admin/health`                                            | Insights tab (AV)       | Keep: Rota health                             |
| `/admin/creative/health`                                   | Insights tab (Creative) | Keep: Rota health (Creative)                  |
| `/admin/logs`                                              | Insights tab            | Keep: Logs                                    |
| `/admin/feedback`                                          | Insights, More          | Keep: Hub use                                 |
| `/admin/search`                                            | Insights, More          | View of Hub use                               |
| `/admin/speed`                                             | Insights, More          | View of Hub use                               |
| `/admin/chat`                                              | Insights tab            | View of Hub use                               |
| `/admin/setup`                                             | Setup tab               | Keep: Rota setup                              |
| `/admin/switches`                                          | Setup tab               | Keep: Switches                                |
| `/admin/setup/integrations`                                | Sub-page of Switches    | Sub-page of Switches                          |
| `/admin/licences`                                          | View of Licensing       | Keep: Licences                                |

The other 15 content editors: Hub settings (to be renamed), Training links, Glossary terms, Daily
verse, Field cards, Church staff, Shoot templates, Shoot reminders, Social lists, Clip approvals,
Brand kit, Job wording, Leaders note, Under-18 consent words and Invitations.

## Nav code changes the steps need

- **All leader pages follows the workspace.** `/admin/all` passes `adminFlags` without the desk,
  so an admin sees both teams' copies (the two "Overview" rows). It should pass `flagsWithDesk`,
  like every tab strip, and leave out shelved pages (`SHELVED_ADMIN`) and tabs hidden from the
  person (`hideFrom`). Where someone with no workspace still sees per-team rows, each row names
  its team (flow audit).
- **A tab opens the first view the person may open** (step 5, with Hub use). Today a tab needs
  its first view's capability, so Hub use would vanish for a worship leader who may open Chat
  oversight but not Feedback. Only the tabs that need it opt in: a blanket fallback would give a
  team lead a second way to Your team (Roles and teams already offers it as the door).
- **One row per place on All leader pages.** A tab and its views are one row, its views named in
  the line under it.
- **Lead groups by workspace.** Team news, Gear (AV), Creative emails (Creative) and Order and
  songs (Worship) sit in their team's Lead group, not in `HUB_GROUPS`; a destination can be
  limited to workspaces (Band and Order and songs to Worship, Gear to AV), so Band leaves a
  Creative-only leader's list.

## From the flow audit (package 8, structural items)

Taken into this plan from `docs/flow-audit/PLAN.md` (Nathan, 2026-12-11), with where each lands:

| Item                                                                                      | Step                  |
| ----------------------------------------------------------------------------------------- | --------------------- |
| Shelved Live runs and Sunday recap out of All leader pages                                | 1                     |
| Team names on per-team rows of All leader pages                                           | 1                     |
| Band out of a Creative-only leader's destinations                                         | 1                     |
| Creative's "Team health" opens Creative's numbers                                         | 1                     |
| Team news and Creative emails into the team's Today                                       | 1                     |
| Away check removed, with its Needs you row                                                | 2                     |
| Worship documents, usual order and song log into Worship's Lead                           | 4                     |
| Gear, Faults and Help cards into the AV Lead group                                        | 5                     |
| "Hub settings" link and editor stop sharing a name                                        | 5                     |
| Two-view rows join the strip on a phone (Events and Shoots, Training dates and Under 18s) | package 3 (`ui/Tabs`) |

Events gains Meetings and Safeguarding gains Linked children here, so both have three views; the
two-view rule then applies to pages such as Courses, Guides and Report.

## Steps (one PR each, one destination at a time)

Each PR updates `admin-nav.ts` and `lead-nav.ts` and their specs, `docs/REFERENCE.md` (the
feature's section and "Coordinator area"), `docs/DESIGN.md` "Leader tabs and More" and "Lead group
and Hub settings", and the feature's section in `docs/FEATURE-RULES.md`, adds the 308s for merged
addresses, and runs the gates in `CLAUDE.md` before pushing. Merging deploys; check the live hub
after each one.

1. **Plumbing and Today.** All leader pages (workspace, team names, one row per place, no shelved
   rows); Team news and Creative emails into Today; Live runs and the recap one shelved page; Band
   out of a Creative-only leader's destinations; Team health on each desk's own numbers.
2. **Schedule.** The two Schedule desks merge into the rota's Edit switch; Meetings a view of
   Events; Away check removed with its Needs you row (after checking the two away stores agree).
3. **People.** One Enquiries board for all three teams (the biggest code change: one load, the
   desk from the workspace, two 308s, the leaders' email links checked); New people a view of
   People; Linked children into Safeguarding; First Sunday into All content.
4. **Academy and Worship.** Courses (with Job paths), Guides (with Checklists); Band rota, Band
   people and Order and songs.
5. **Booth, Content, Insights and Setup.** Gear with Faults and Help cards into the AV Lead group;
   Report with Stream; Hub use; Licences out of "More"; the Hub settings editor renamed.

## Overnight summary for Nathan (2026-12-11)

All five steps are built: PRs 789 (Today), 793 (Schedule), 796 (People), 799 (Academy and Band)
and the step 5 PR (Booth, Insights, Setup). An AV leader now sees about 26 places instead of 73:
Today 4, Schedule 3, People 4, Academy 3, Booth 1, Content 4, Insights 4, Setup 3. Old addresses
answer 308 to their new home.

Decided by Claude overnight, please check:

- **Order of worship built 2026-12-12** (flow audit round 2 follow-up). Worship documents is its own
  destination in the Worship Lead group, with a "Usual order" button to the editor (which stays an
  All content editor, so editors keep it). Church staff, who have no Worship workspace, keep the page
  in their own sidebar. The song log stays in Licensing.
- **Band sign-ups stay on the band desk** (now a view of Band people) instead of joining the one
  Enquiries board, so a worship leader still reaches them from the Worship Lead group.
- **The old Schedule pages still draw the desk for someone `/my/rota` turns away** (a pastor who may
  read the rota), so that view stays reachable; everyone else is redirected.
- **A `?team=creative` link** (the Creative leaders' email) opens Creative's cards inside whatever
  frame the person is in.

## Status

- 2026-12-19: step 11 (Nathan's yes to the reviewed list), in five parts. Part 1, services and shoots, live (PR 995). Part 2, people: ten pages became views of People, Sign-ups, Roles and teams and Safeguarding. Live (PR 996). Part 3, Academy and gear: one "Academy editing" list, one training page, and gear, faults, maps and help cards on the team's own pages. What moved where: docs/REFERENCE.md "Forwards and the live page". Live (PR 997). Part 4, website and words: Public pages, Job wording, Social lists and the Brand kit became rows of one list called Website and words; brand files sit beside the Logos list; Send history and the Creative emails are views of Emails; the daily verse, leaders note and invitations editors went (words kept). Live (PR 1000). Part 5, reports and settings: Reports (report, rota health, song log), Hub upkeep (feedback, search, speed, chat oversight, logs), Rota setup with Jobs, Switches with Links and checks and Booth links; Stream numbers and Licences put away; the menu is four lines and All leader pages became Hub settings, nine pages with a search. PR 1001.

- 2026-12-11: plan written; flow audit package 8's structural items folded in (PR 787).
- 2026-12-11: step 1 built (Today and the index), PR 789; the first-openable-view fallback moved to step 5.
- 2026-12-11: step 2 built (Schedule). Nathan confirmed the rota's Edit switch covers `/admin/schedule`. Until the flow audit's package 1 lets someone off the Roster open `/my/rota`, the two Schedule pages still draw the desk for them (no `team.enter`); drop that fallback when package 1 lands. Step 2 merged as PR 793 and deployed.
- 2026-12-11 (overnight, Nathan asleep): step 3 built (People). Decided by Claude overnight, check: the band Sign-ups board stays on the band desk instead of joining the one Enquiries board, because a worship leader reaches the band desk only through the Worship Lead group, which does not show People; step 4 makes Sign-ups a view of Band people so the Worship count still drops. A `?team=creative` link opens Creative's cards inside whatever frame the person is in (the frame follows the workspace, not the address).
- 2026-12-11 (overnight): step 4 built (Academy and Band). Academy is Training, Courses (with Job paths) and Guides (with Checklists); Band is Band rota (Schedule, Setup) and Band people (People, Choir, Sign-ups). Decided by Claude overnight, check: Order and songs is not built. Worship documents, the usual order and the song log stay where they are (Schedule, All content, Licensing), because church staff (the `viewer` role) and editors open them but have no Worship workspace, so a Worship-only destination would take them out of their menus. Moving them needs a way to show one destination in two workspaces; left for a later step.
- 2026-12-11 (overnight): step 5 built. Booth (Gear, Faults, Help cards) is the AV desk's own destination in the AV Lead group; Report holds Stream; Hub use holds Feedback, Search, Speed and Chat oversight and opens on the first view a person may open (`firstOpenable`, opt-in on that tab only); Setup is Rota setup, Switches and Licensing, with nothing behind "More"; the "Hub settings" editor is now "Links and checks" (the stored document's own title is unchanged). Decided by Claude overnight, check: Licensing keeps the song log beside the licences because Order and songs was not built (step 4 note), and the help cards keep the name "Help cards" (the name they already had in the nav). The flow audit's package 1 merged (PR 794), so the old Schedule pages now redirect everyone `/my/rota` opens for (`opensScheduleDesk`); they draw the desk only for someone the rota turns away (a pastor who may read the rota), which keeps that view reachable.
