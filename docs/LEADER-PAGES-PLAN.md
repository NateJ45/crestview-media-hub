# Leader pages plan

Fewer leader pages, so a leader finds the thing they came for in one or two steps. Started
2026-12-11 after the visual consistency audit (PRs 782 and 783). The rules this plan works inside
are `docs/DESIGN.md` "Leader tabs and More" and "Lead group and Hub settings": one navigation,
five tabs at most per destination (more go behind "More"), never a page with no way back, and
"leader" (never "coordinator") in anything people see. This file is the plan, the map and the
status.

## Why

The leaders area grew one feature at a time, and each feature brought its own page. Today
`adminPages` in `src/lib/admin-nav.ts` holds 80 addresses. An admin with no workspace set can
open 79 of them (73 in the AV workspace, 50 in Creative, 44 in Worship; All leader pages itself
is the 80th). Sixteen of those are the content editors that already open beside All content's
list (PR 782), so All leader pages lists 63 rows. Many of those rows are one job split in two
(Live runs and the recap, Gear and its faults, Feedback and Search) or one team's copy of
another's page (three enquiry boards).

The goal Nathan approved is about 25. Usage is not measured yet, so the grouping below goes by
what each page is for, not by traffic.

## How we count

A **place** is a tab or a "More" item in a destination: something a leader sees in the menus.
Views of one page (the quiet chip row under the tab, `children`) and the editors beside All
content are part of their page, not places of their own. Sub-pages reached from a button on
their parent (with a back link) are listed separately below, because they add no menu entry.

| Workspace (admin)  | Addresses today | Places after |
| ------------------ | --------------: | -----------: |
| AV Team            |              73 |           25 |
| Creative           |              50 |           18 |
| Worship            |              44 |           17 |
| No workspace (all) |              79 |  28 (note 1) |

Note 1: someone with no workspace of their own (church staff, an editor off the rota) keeps one
frame of everything; they see the AV places plus the Creative copies of Needs you, People and
Rota health.

Sub-pages after (no menu entry, each opened from its parent with a back link): Assigned learning
(from Training), Questions to check (from Courses), Booth links (from Switches), Church overview
(church staff's landing page only) and the Sunday record (shelved, opens by address).

## The three ways a page goes

- **Keep**: it stays a place.
- **View of X**: it keeps its address and its own `requireCan`, and becomes a view in X's chip
  row (`children` in `GROUPS`). Nothing redirects. Per DESIGN.md, a page that has a view switch of
  its own never gets `children`; it becomes a sub-page of X instead (`also` plus `parents`).
- **Merge into X**: its route answers 308 to X with the query kept, so emails, bookmarks and
  links in stored pages still land. X does the job for every team the old pages covered.

## The target, destination by destination

Counts are places in the AV workspace, with Creative and Worship after a slash where they differ.

### Today (3 / 3 / 2)

| Place     | What it holds                                                            |
| --------- | ------------------------------------------------------------------------ |
| Needs you | `/admin` (AV) or `/admin/creative` (Creative): one per workspace, as now |
| Prep      | Views: Needed, Orders (Worship documents moves in), Series, Loop         |
| Requests  | As now                                                                   |

Worship documents is the planner's orders of worship per Sunday: the same "what we need for
Sunday" job as Prep, so it becomes Prep's Orders view. Live runs and the Sunday recap are both
shelved (`sunday-shelf.ts`); they become one page with two views and drop out of All leader pages
while shelved, as they already have no tab.

### Schedule (2 / 1 / 1)

| Place      | What it holds                                       |
| ---------- | --------------------------------------------------- |
| Draft rota | Views: Suggestions, Away check                      |
| Events     | Views: Events, Shoots, Meetings (Meetings moves in) |

The AV Schedule desk and the Creative one already draw the same `ScheduleDesk` as the full rota's
Edit switch (`/my/rota?edit=1`, which the Lead group's Plan Sundays opens since 2026-12-09). Both
merge into it (308). The Creative desk's "Coming up" list is the shoots and Creative events, which
Events and its Shoots view already show. Meetings are team meetings and rehearsals: events with a
yes or no, so they join Events.

### People (4 / 3 / 2)

| Place           | What it holds                                                                |
| --------------- | ---------------------------------------------------------------------------- |
| People          | AV: views Everyone, New people. Creative: the Creative rota, as now          |
| Enquiries       | One board for all three teams (AV, Creative, Worship), filtered by workspace |
| Roles and teams | Views: Roles, Your team (Your team stays a team lead's door)                 |
| Safeguarding    | Views: Training dates, Under 18s, Linked children                            |

The three enquiry boards (`/admin/enquiries`, `/admin/creative/enquiries`,
`/admin/worship/band/enquiries`) read the same `enquiries` table. They merge into
`/admin/enquiries`, which becomes hub-wide (no `teams`): the workspace picks the team
(`workspaceFor`), and each card still checks `enquiries.read` or `band.enquiries` for its own
team. The other two addresses answer 308 with `?team=` so a leaders' email still opens the right
column. Linked children (guardians of under 18s) joins Safeguarding. The First Sunday pack is
words a newcomer reads, so it becomes an editor in All content.

### Academy (3 / 2 / 2)

| Place    | What it holds                                                     |
| -------- | ----------------------------------------------------------------- |
| Training | As now, with Assigned learning as its sub-page                    |
| Courses  | Views: Courses, Job paths (Questions to check stays its sub-page) |
| Guides   | Views: Guides, Checklists                                         |

Job paths and courses are the lessons someone works through; guides and checklists are what they
read on the day.

### Band, Worship workspace only (2)

| Place       | What it holds          |
| ----------- | ---------------------- |
| Band rota   | Views: Schedule, Setup |
| Band people | Views: People, Choir   |

Sign-ups leaves the band desk for the one Enquiries board (Worship column).

### Content (5)

| Place        | What it holds                                                            |
| ------------ | ------------------------------------------------------------------------ |
| All content  | As now, its 16 editors plus First Sunday                                 |
| Public pages | As now                                                                   |
| Pictures     | As now                                                                   |
| Team news    | As now                                                                   |
| Emails       | Views: Email words, Creative emails (the Creative previews leave "More") |

### Insights (4 / 3 / 2)

| Place       | What it holds                                                       |
| ----------- | ------------------------------------------------------------------- |
| Report      | Views: Team, Stream                                                 |
| Rota health | `/admin/health` (AV) or `/admin/creative/health` (Creative), as now |
| Logs        | As now (AV)                                                         |
| Hub use     | Views: Feedback, Search, Speed, Chat oversight                      |

The stream report is a report. Feedback, Search, Speed and Chat oversight are all "how the hub is
working for people", read now and then; together they empty the "More" menu.

### Setup (4 / 1 / 1)

| Place      | What it holds                             |
| ---------- | ----------------------------------------- |
| Rota setup | As now                                    |
| Switches   | As now, with Booth links as its sub-page  |
| Gear       | Views: Gear, Faults, Help cards           |
| Licensing  | Views: Song log, Licences (out of "More") |

Faults are gear that is broken; Help cards are what an operator opens when it breaks.

## Every address

| Address                                                  | Today                   | After                                       |
| -------------------------------------------------------- | ----------------------- | ------------------------------------------- |
| `/admin`                                                 | Today tab (AV)          | Keep: Needs you                             |
| `/admin/creative`                                        | Today tab (Creative)    | Keep: Needs you (Creative)                  |
| `/admin/staff`                                           | Today, staff only       | Sub-page: church staff's landing only       |
| `/admin/live`                                            | Today, shelved          | View of the Sunday record (shelved)         |
| `/admin/recap`                                           | Today, shelved          | Keep as the Sunday record (shelved)         |
| `/admin/requests`                                        | Today tab               | Keep: Requests                              |
| `/admin/prep`                                            | Today tab               | Keep: Prep                                  |
| `/admin/prep/series`                                     | View of Prep            | View of Prep                                |
| `/admin/prep/loop`                                       | View of Prep            | View of Prep                                |
| `/admin/worship`                                         | Schedule tab            | View of Prep (Orders)                       |
| `/admin/all`                                             | Index                   | Keep (the index, not counted)               |
| `/admin/schedule`                                        | Schedule tab (AV)       | Merge into `/my/rota?edit=1`                |
| `/admin/creative/schedule`                               | Schedule tab (Creative) | Merge into `/my/rota?edit=1`                |
| `/admin/draft`                                           | Schedule tab            | Keep: Draft rota                            |
| `/admin/away`                                            | Schedule, More          | View of Draft rota                          |
| `/admin/events`                                          | Schedule tab            | Keep: Events                                |
| `/admin/shoots`                                          | View of Events          | View of Events                              |
| `/admin/meetings`                                        | Schedule, More          | View of Events                              |
| `/admin/people`                                          | People tab              | Keep: People                                |
| `/admin/new-people`                                      | People tab              | View of People                              |
| `/admin/creative/people`                                 | People tab (Creative)   | Keep: People (Creative)                     |
| `/admin/enquiries`                                       | People tab (AV)         | Keep: Enquiries, all three teams            |
| `/admin/creative/enquiries`                              | People tab (Creative)   | Merge into `/admin/enquiries?team=creative` |
| `/admin/worship/band/enquiries`                          | Band tab                | Merge into `/admin/enquiries?team=worship`  |
| `/admin/people/roles`                                    | People tab              | Keep: Roles and teams                       |
| `/admin/people/team`                                     | View of Roles, door     | View of Roles and teams, door               |
| `/admin/people/safeguarding`                             | People, More            | Keep: Safeguarding                          |
| `/admin/people/under-18`                                 | View of Safeguarding    | View of Safeguarding                        |
| `/admin/people/children`                                 | Sub-page of People      | View of Safeguarding                        |
| `/admin/first-sunday`                                    | Sub-page of New people  | Editor in All content                       |
| `/admin/training`                                        | Academy tab             | Keep: Training                              |
| `/admin/training/assigned`                               | Sub-page of Training    | Sub-page of Training                        |
| `/admin/courses`                                         | Academy tab             | Keep: Courses                               |
| `/admin/paths`                                           | Academy tab             | View of Courses                             |
| `/admin/courses/review`                                  | Sub-page of Courses     | Sub-page of Courses                         |
| `/admin/wiki`                                            | Academy tab             | Keep: Guides                                |
| `/admin/checklists`                                      | Academy tab             | View of Guides                              |
| `/admin/worship/band`                                    | Band tab                | Keep: Band rota                             |
| `/admin/worship/band/setup`                              | Band tab                | View of Band rota                           |
| `/admin/worship/band/people`                             | Band tab                | Keep: Band people                           |
| `/admin/worship/band/choir`                              | Band tab                | View of Band people                         |
| `/admin/content`                                         | Content tab             | Keep: All content                           |
| `/admin/content/*` (16 editors, list in `CONTENT_PAGES`) | Editors in All content  | Editors in All content (no change)          |
| `/admin/pages`                                           | Content tab             | Keep: Public pages                          |
| `/admin/media`                                           | Content tab             | Keep: Pictures                              |
| `/admin/news`                                            | Content tab             | Keep: Team news                             |
| `/admin/emails`                                          | Content tab             | Keep: Emails                                |
| `/admin/creative/emails`                                 | Content, More           | View of Emails                              |
| `/admin/report`                                          | Insights tab            | Keep: Report                                |
| `/admin/stream`                                          | Insights tab            | View of Report                              |
| `/admin/health`                                          | Insights tab (AV)       | Keep: Rota health                           |
| `/admin/creative/health`                                 | Insights tab (Creative) | Keep: Rota health (Creative)                |
| `/admin/logs`                                            | Insights tab            | Keep: Logs                                  |
| `/admin/feedback`                                        | Insights, More          | Keep: Hub use                               |
| `/admin/search`                                          | Insights, More          | View of Hub use                             |
| `/admin/speed`                                           | Insights, More          | View of Hub use                             |
| `/admin/chat`                                            | Insights tab            | View of Hub use                             |
| `/admin/setup`                                           | Setup tab               | Keep: Rota setup                            |
| `/admin/switches`                                        | Setup tab               | Keep: Switches                              |
| `/admin/setup/integrations`                              | Sub-page of Switches    | Sub-page of Switches                        |
| `/admin/gear`                                            | Setup tab               | Keep: Gear                                  |
| `/admin/faults`                                          | Setup tab               | View of Gear                                |
| `/admin/panic`                                           | Setup tab               | View of Gear                                |
| `/admin/songs`                                           | Setup, More             | Keep: Licensing                             |
| `/admin/licences`                                        | View of Licensing       | View of Licensing                           |

The 16 content editors: Hub settings, Training links, Glossary terms, Daily verse, Field cards,
Church staff, Shoot templates, Shoot reminders, Social lists, Clip approvals, Brand kit, Usual
order, Job wording, Leaders note, Under-18 consent words and Invitations.

## Nav code changes the steps need

- **All leader pages follows the workspace.** `/admin/all` passes `adminFlags` without the desk,
  so an admin sees both teams' copies (the two "Overview" rows). It should pass `flagsWithDesk`,
  like every tab strip, and leave out shelved pages (`SHELVED_ADMIN`) and tabs hidden from the
  person (`hideFrom`).
- **A tab opens the first view the person may open.** Today a tab needs its first view's
  capability, so Hub use would vanish for a worship leader who may open Chat oversight but not
  Feedback. `openable` should fall back to the first openable child.
- **One row per place on All leader pages.** A tab and its views are one row, its views named in
  the line under it.

## Steps (one PR each, one destination at a time)

Each PR updates `admin-nav.ts` and its spec, `docs/REFERENCE.md` (the feature's section and
"Coordinator area"), `docs/DESIGN.md` "Leader tabs and More" and the feature's section in
`docs/FEATURE-RULES.md`, adds the 308s for merged addresses, and runs the gates in `CLAUDE.md`
before pushing. Merging deploys; check the live hub after each one.

1. **Plumbing and Today.** The three nav code changes above; Worship documents becomes Prep's
   Orders view; Live runs and the recap become one shelved page.
2. **Schedule.** The two Schedule desks merge into the rota's Edit switch; Away check becomes a
   view of Draft rota; Meetings a view of Events.
3. **People.** One Enquiries board for all three teams (the biggest code change: one load, the
   team from the workspace, two 308s, the leaders' email links checked); New people a view of
   People; Linked children into Safeguarding; First Sunday into All content.
4. **Academy and Band.** Courses (with Job paths), Guides (with Checklists); Band rota and Band
   people.
5. **Content, Insights and Setup.** Emails with its Creative view; Report with Stream; Hub use;
   Gear with Faults and Help cards; Licensing out of "More".

## Open questions for Nathan

- The two Schedule desks merge into the full rota's Edit switch: is there anything on
  `/admin/schedule` you still use that `/my/rota?edit=1` does not show?
- Away check compares the hub's away dates with the rota's own away record. Since the Sheet
  retired (2026-12-09) both live in the hub: keep it as a view of Draft rota, or retire it?

## Status

- 2026-12-11: plan written. No page moved yet.
