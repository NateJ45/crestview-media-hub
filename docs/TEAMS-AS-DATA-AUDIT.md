# Teams as data: what is still in code, and how to move it

Written 2026-12-14 from `main` at the merge of pull request 862. Nothing here is built and no app
code changed. The aim: a church shapes its own teams, roles, services and events in the hub, with
no developer. It feeds the last step of `docs/CALMER-HUB-TAKE.md`.

## The short version

- Services, service types, places, jobs, seats and repeats are already data
  (`docs/FLEXIBLE-SERVICES-PLAN.md`). **Teams are not.** A new team cannot be added today:
  Rota setup answers "That team has no job list."
- Permissions are decided by team names. Of 140 rows in `CAPABILITIES`
  (`src/lib/capabilities.ts`), 92 name a team: 68 by a team role and 24 by the words `lead` or
  `leader`, which only mean AV and Creative.
- The worst pattern is the quiet one: about 37 lines of the form "if Creative, else AV". A third
  team would be treated as AV without any error.
- The fix is small in shape: a `teams` table, a list of features each team has, and permissions
  from **your place in a team** (member or leader) plus hub-wide roles. `can()` keeps its
  signature and the existing role strings keep their meaning.

**How counts were made.** Lines and files under `src/` (`.ts` and `.svelte`), leaving out specs,
`testutil` files and fixtures, matched with `grep -E`. They size a job; they are not a list of
bugs.

## Part 1: the audit

### Already data (12 findings)

| What                                                    | Where it lives                                            |
| ------------------------------------------------------- | --------------------------------------------------------- |
| Rooms                                                   | `places` (migration 0219)                                 |
| Service names, usual place, livestreamed                | `service_types` (0219)                                    |
| AV and Creative jobs: name, order, colour, icon, arrive | `jobs` (0220, 0230)                                       |
| How many of each job a service needs                    | `type_jobs` (0221)                                        |
| Who is on each seat of a date                           | `assignments` (0222, 0223)                                |
| Times and repeats of services added in the hub          | 0226 to 0228                                              |
| An event's jobs and place, shared between teams         | 0229                                                      |
| Stored Creative, Worship and youth members and leaders  | `team_members` (0119)                                     |
| The AV leaders                                          | `av_leaders` (0194), changed by admins on Roles           |
| Extra chat rooms                                        | `chat_rooms` (only for the four known teams)              |
| Band people, parts, templates and Sundays               | `band_*` (0201). Pull request 863 moves seats into `jobs` |
| Public job words and leader names                       | `job` documents, `{coordinators}` and `{creativeLeads}`   |

### Should become data (18 findings)

**Teams**

| What is fixed in code                                                                                                                       | Size                               | Data it needs                               |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------- |
| The team list and labels: `TEAM_IDS`, `TEAM_LABELS`, `levelsOf` (`src/lib/teams.ts`)                                                        | the root of the rest               | `teams` rows                                |
| `LEADER_TEAMS`, `LeaderTeam`, `LEADER_TEAM_LABELS`, `WORSHIP_TEAM` (`capabilities.ts`)                                                      | `LeaderTeam`: 93 lines, 24 files   | `teams` and `team_features`                 |
| Team roles and `lead`/`leader` rows in `CAPABILITIES`                                                                                       | 92 of 140 rows                     | place in a team plus features (Part 2)      |
| Comparisons with `'av'`, `'creative'`, `'worship'`, for example `admin-nav.ts`, `announcements.ts`, `chat.ts`                               | 185 lines, 103 files               | a field on the team record                  |
| Of those, "if X, else the other" picks, for example `jobTeam`, `slotTeam`, `roster-setup-route.ts`                                          | about 37 lines                     | a lookup that refuses an unknown team       |
| Menus and workspaces: `WORKSPACE_TEAMS`, `teams:` on menu items (`team.ts`), `lead-nav.ts`, `admin-nav.ts`                                  | several hundred lines              | menu built from the person's teams          |
| One leader desk per named team: `/admin/creative`, `leaderLandingFor`, `enquiry-board.ts`, `enquiryTeams`                                   | `'av', 'creative'` pairs: 40 lines | the team of the job asked about             |
| Chat team rooms and Leaders rooms: `ROOM_TEAMS`, room descriptions (`src/lib/chat.ts`)                                                      | one module                         | one room and one Leaders room per team      |
| Team news audiences: `announcements.ts` knows Worship and Creative, and treats the rest as AV                                               | one module                         | audience is a team key                      |
| `CHECK` lists of team ids: `team_members` (0119), `events` (0128), `nav_team` (0201)                                                        | 3 tables                           | no list in SQL; code checks against `teams` |
| Academy shelves and course teams: Worship is a special case and only Photo and Video count as Creative (`academy-library.ts`, `courses.ts`) | two modules                        | the team on the job or course               |

**Jobs**

| What is fixed in code                                                                                      | Size                         | Data it needs                          |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------- |
| Photo and Video as "the Creative seats": `CREATIVE_SLOT_KEYS`, `isCreativeSlot`, `isAvSlot`, `isAvAction`  | `isCreativeSlot`: 43 uses    | the job's `team` and `day_wide`        |
| Who counts as on a team: `AV_SLOTS`, `AV_TRAINING`, `CREATIVE_TRAINING` (`teams.ts`)                       | a new job does not count     | any seat or mark on a job of that team |
| `TRAINING_JOBS` and the fixed slot lists: learning paths, rota health, training CHECKs, checklists, badges | 153 lines, 44 files          | the `jobs` table and `job_marks`       |
| Colours a team may give its jobs: `TEAM_HUES` (`catalog.ts`) lists only AV and Creative                    | why a third team has no jobs | a palette per team                     |

A new job added in the hub today gets a seat, but no learning path or built-in checklist, is not
counted in rota health, and does not make its holder a member of the team. A new **Creative** job
is also not seen as a Creative seat by `isCreativeSlot`: its empty seat counts as an AV gap. That
is read from the code, not run; the first slice pins it with a test.

**Services and the week**

| What is fixed in code                                                                                                                                                                                                                                                    | Size                                                                 | Data it needs                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------- |
| SQL accepts only `Traditional` and `Contemporary`: `worship_docs` (0020), `faults` (0040), `live_runs` (0050). Band kinds only `cont`, `trad`, `special` (0201, 0202)                                                                                                    | 6 tables, none widened                                               | a service type key              |
| Branches on the two: a special must start from `trad` or `cont` (`av-rota.ts`), chat lines skip others (`chat-lines.ts`), `CHECKLIST_SERVICES`, `CHOIR_SERVICE`, 11:00 means Contemporary (`src/lib/worship.ts`)                                                         | quoted names: 132 lines, 55 files; `trad`/`cont`: 88 lines, 24 files | fields on the service type      |
| Sunday only: regular dates are made on Sundays (`rota-housekeeping.ts`), changes start on a Sunday (`catalog.ts`), the Try form takes only Sundays (`enquiries.ts`), worship files are dated to the next Sunday (`worship.ts`), weekly mail and away dates assume Sunday | day-of-week calls: 52 lines, 45 files                                | the weekday of the service type |

### Fine to leave (10 findings)

| What                                                                                       | Why                                                                                                               |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| The public pages `/av`, `/creative`, `/worship` and `content/teams.ts`                     | Three hand-written pages with their own words and pictures. A new team gets a Try form choice, not a crafted page |
| Band and choir code and tables (`band_*`, `choir_*`)                                       | A different kind of rota (parts, keys, setlists, rehearsals). It becomes a feature a team switches on             |
| Table names starting `av_`                                                                 | Internal. `av_sundays` is every team's date and about ten tables point at it                                      |
| Stored ids: `tradSound` and the other slot keys, `team:av`, checklist slugs, `Traditional` | Permanent keys. Past rotas, links and calendar entries depend on them. People see names, never keys               |
| File and address names such as `/worship-team`, `band-mail.ts`, `creative-mail.ts`         | Addresses are in old emails. A rename buys nothing                                                                |
| The youth account rules                                                                    | A safeguarding fence with its own switch. It should stay hard to change                                           |
| Booth features: gear, faults, booth links, captions, live run, panic cards                 | Real features of a tech team. Code stays; which team has them becomes data                                        |
| Lessons, guides and stream training that name Sound or the two services                    | Written teaching, much of it editable content already                                                             |
| Old migrations and old grant strings such as `worshipLead`                                 | History. `scripts/teams-migrate.mjs` retires the strings                                                          |
| Default words and tiles for the first six jobs (`content/jobs.ts`, `semantics.ts`)         | Defaults only: job documents and the `jobs` table (colour, icon) already win in the hub                           |

**Totals: 12 already data, 18 should become data, 10 fine to leave.**

## Part 2: the target

### The model

| Table           | What it holds                                                                                                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `teams`         | `key` (permanent: `av`, `creative`, `worship`, `youth`, then made up once), name, one line, colour, icon, order, listed on the Try form, retired at and by |
| `team_features` | `team`, `feature`: which parts of the hub this team has                                                                                                    |
| `team_members`  | as now, rebuilt without the two `CHECK`s, so AV can have stored leaders                                                                                    |
| `jobs`          | as now: already has a `team` column                                                                                                                        |

A team's Team page and settings are read from these rows: news for the team, its jobs, its
members, its rooms, its switched-on features. Adding a team makes its two rooms (team and
leaders) by rule from the key, with nothing stored. **Retire, never delete:** a retired team
leaves every picker and menu, gives no roles, keeps its rooms read only, and stays on every past
date. "Bring back" undoes it.

**Who may add or retire a team:** admins and hub managers (today's AV leaders). Not a team leader:
making a team you lead would be a way to give yourself more.

### Where permissions come from

Hub-wide roles stay as they are: `admin`, `coordinator`, `editor`, `viewer`, `pastor`, plus
`volunteer` (on any rota) and `guest`. In code `coordinator` stays the name; it means **hub
manager**. Team roles stay `<key>:member` and `<key>:lead`, for any key.

At sign-in, `accessFor` adds one role per feature the person's teams have, for example
`feature:social:lead`. `CAPABILITIES` then names a place or a feature, never a team:

| A row says            | Who holds it                                              |
| --------------------- | --------------------------------------------------------- |
| `any:member`          | a member of any team (youth excluded)                     |
| `any:lead`            | a leader of any team (youth excluded)                     |
| `lead`, `leader`      | as now, for any team with the `seats` feature             |
| `feature:social:lead` | a leader of a team with that feature, today only Creative |

This keeps `can()` a pure function with no database call, so buttons and guards still agree, and a
team that fails to load gives no roles (it fails closed).

### Today's roles mapped, nobody gaining or losing

| Today                                              | After                                        |
| -------------------------------------------------- | -------------------------------------------- |
| `admin`                                            | unchanged                                    |
| `coordinator` (on the AV leader list)              | unchanged, plus `av:lead` as now             |
| `volunteer`, `guest`, `editor`, `viewer`, `pastor` | unchanged                                    |
| `av:member`                                        | unchanged, plus `feature:booth:member`       |
| `creative:member`, `creative:lead`                 | unchanged, plus the Creative features        |
| `worship:member`, `worship:lead`                   | unchanged, plus `band`, `choir` and `orders` |
| `youth:member`, `youth:lead`                       | unchanged                                    |

`coordinator` is really two jobs in one: it leads AV, and it holds 97 of the 140 capabilities,
most of them hub-wide (settings, safeguarding, who is under 18). A new team leader must never get
those. Splitting the two later is question 2.

### The features

| Feature | Has it today         | What it carries                                                               |
| ------- | -------------------- | ----------------------------------------------------------------------------- |
| base    | every team but youth | chat, team rooms, news, events, to-dos, directory, Academy, galleries to view |
| `seats` | AV, Creative         | a seat rota, jobs, training, swaps, rota health, enquiries, the leader desk   |
| booth   | AV                   | gear, faults, checklists, booth links, live run                               |
| social  | Creative             | social desk, video review, sermon clips                                       |
| shoots  | Creative             | shoot board and field cards                                                   |
| studio  | Creative             | brand kit, gallery making, series prep, announcement loop, media requests     |
| band    | Worship              | band rota, band people, band sign-ups                                         |
| choir   | Worship              | the choir list                                                                |
| orders  | Worship              | orders of worship, worship documents and guides, course checking              |

A new team starts with **base and `seats`**. Admins switch other features on. Members get what
Creative and Worship members both hold, plus swaps.

### What a new team's leader can do

**Exactly what the Creative leader can, minus the Creative features.** That is what the code was
built to do ("a future team is one more entry in `LEADER_TEAMS`"). It includes things that reach
past one team: editing and publishing public pages and guides, media upload, and reading and
moderating every chat room. Question 1 asks whether that is wanted. The worship leader has less
today (no publishing) and stays as they are.

### The separate table families

| Family                                                                                       | Do                  | Why                                                                                |
| -------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------- |
| `av_sundays`, `av_people`, `av_setup`, `av_specials`, `av_history`, `av_draft*`, `av_access` | leave               | They are the shared dates, people and history. Only the names say AV               |
| `av_leaders`                                                                                 | migrate             | Into `team_members` as `av` leaders, so leading is stored one way                  |
| `av_training`, `creative_marks`                                                              | migrate             | Into `job_marks` (0223): the fixed `CHECK` lists cannot hold a new job             |
| `creative_slots`                                                                             | migrate             | Into `assignments`, as AV's six columns were, so one rota writer serves every team |
| `creative_members`                                                                           | migrate             | Into `team_members`. Being on a team's rota is membership                          |
| `creative_contacts`                                                                          | leave for now       | Contact records for people off the AV list. Merging people records is its own job  |
| `creative_mail`, `creative_forms`, `creative_overlap`                                        | leave               | Feature data and cutover leftovers. Nothing reads them as a team list              |
| `band_*`, `choir_*`, `worship_*`, `youth_*`                                                  | leave, widen checks | Feature data. Only the service `CHECK`s change                                     |

No views: a view over a table that still takes writes leaves two ways in.

## Part 3: the order to build it

One pull request each, in this order. Merge pull request 863 (band seats as jobs) first.

**For every slice with a migration.** A merge to `main` deploys and applies migrations unattended.
Before merging: (1) check the "Backup" lamp shows today and note the Time Travel bookmark
(`npx wrangler d1 time-travel info crestview-media-hub`); (2) dry run on a copy: restore the
affected tables into a local database with `scripts/restore-backup.mjs <date> --tables ... --apply`,
apply the migration, and compare row counts and reads before and after (`wrangler d1 export` of the
whole database fails because of the search index); (3) add the new tables to the restore tests;
(4) bump `data_version` when a shared table changes. The copy holds real names: it stays outside
the repo and is deleted after. Every existing permission test stays green and unedited, unless the
slice says which expectation changes and why.

**Safe overnight** means: a mistake shows on screen or in CI, loses nothing, and changes nobody's
access, sign-in, rota or email.

| #   | Slice                      | Overnight? |
| --- | -------------------------- | ---------- |
| 1   | Pin today's access         | Yes        |
| 2   | The `teams` table          | Yes        |
| 3   | No silent "else AV"        | Yes        |
| 4   | Features and permissions   | **No**     |
| 5   | Teams in SQL, AV leaders   | **No**     |
| 6   | One rota for any team      | **No**     |
| 7   | Readers take the team list | Partly     |
| 8   | Add and retire a team      | **No**     |
| 9   | Team page and menus        | Yes        |
| 10  | Jobs everywhere            | Yes        |
| 11  | Any service                | **No**     |
| 12  | Any weekday                | **No**     |

**1. Pin today's access.** Files: new `capabilities.matrix.spec.ts`, `access.spec.ts`. No
migration. Tests: every sign-in shape (each base role, grant and team role, alone and in pairs)
against every capability, stored as a snapshot; `mayLead`, `mayManageEvent`, `mayManageRoom` and
`chatTeamsOf` the same way; a test for the Creative seat gap. Done: any change to who can do what
shows as a diff.

**Built 2026-12-15:** `src/lib/capabilities.matrix.spec.ts` writes `src/lib/capabilities.matrix.snap.txt`. Never update that file to make a change pass; a diff means access moved.

**Built 2026-12-15:** `src/lib/capabilities.matrix.spec.ts` writes
`src/lib/capabilities.matrix.snap.txt`. Never update that file to make a change pass; a diff means
access moved.

**2. The `teams` table.** (Built 2026-12-15: migration 0237; `each_service` added 2026-12-19, migration 0251, `src/lib/team-names.ts`,
`src/lib/server/teams-db.ts`; docs/REFERENCE.md "Team names".) Files: a migration, `src/lib/server/teams-db.ts`, `teams.ts`, the label
readers (`TEAM_LABELS`, `WORKSPACE_LABELS`, chat titles). Migration: create `teams`, seed four rows
with today's words. Tests: seeded names equal today's; a missing row falls back to the code default.
Done: renaming a row renames the team on screen, and nothing else changes.

**3. No silent "else AV".** Files: the 37 picks, `rota-teams.ts`, `slots.ts`,
`roster-setup-route.ts`. No migration. Tests: an unknown team is refused, never read as AV; slice
1 unchanged. Done: no two-way team ternary remains.

**Built 2026-12-15 (slice 3):** `src/lib/team-pick.ts` (`byDesk`, `deskOf`, `UnknownTeamError`). A typed
desk picks from a record that names every desk; a team key from outside is refused when it is no
team (Worship and Youth social still read as AV's desk, said out loud in `deskOf`). Left on purpose
because menus and the service page are being rebuilt: `team.ts`, `lead-nav.ts`, `Sidebar`, `HubNav`,
`team-focus.ts`, `service-page/`, `components/service/`; also not changed: `capabilities.ts` (`team ??
'av'` for a `lead` row, pinned by the snapshot), `hub-mail.ts` (mail), `chat.ts` Leaders room id,
`rota-draft.ts` and `for-you.ts` (a condition on a seat's desk, not a default), `JobCardsTabs.svelte`.

**4. Features and permissions.** Files: `capabilities.ts`, `access.ts`, `teams.ts`,
`capability-words.ts`, a migration creating `team_features` with today's sets. `jobs.av` and
`jobs.creative` become `jobs.manage` with a team; `creative.news` and `worship.news` become
`team.news`. Tests: slice 1's snapshot identical apart from the listed renames; a made-up team `x`
with base and `seats`: its leader equals the Creative leader outside Creative features, and gets
nothing scoped to `av` or `creative`; its member likewise. Done: `CAPABILITIES` names no team.
**Not overnight:** a slip opens private data (enquiries, under 18s) the moment it deploys; a
person reads the diff.

**Built 2026-12-15 (slice 4):** `src/lib/team-features.ts`, migration 0239 `team_features`, `jobs.manage` and `team.news`. `CAPABILITIES` still names the four teams' roles (the legacy rows, kept so every existing permission test stays unedited); `can()` adds each team's features, proved equal to those rows in `team-features.spec.ts`. So "CAPABILITIES names no team" is NOT reached yet: the rows go when slice 5 gives other teams real roles.

**Built 2026-12-15 (slice 5):** migration 0240 rebuilds `team_members` (no team list, and AV may hold a stored leader row) and `nav_team` (no team list) and copies the live `av_leaders` rows into `team_members` as `av`/`lead` (source `migrated`), once. `av_leaders` is NOT archived and stays the sign-in source: `av-access.ts` writes both tables and `compareAvLeaders` names any gap. Stored AV lead rows are inert for sign-in (`isValidMembership` still refuses them) and hidden from the Roles lists. PARKED: the `events.team` CHECK rebuild, because the local D1 simulator cannot drop `events` while `event_roles` and `event_assignments` point at it, so it could not be proved safe on a copy; events for a team made later wait for it.

**Built 2026-12-15 (slice 7, screens; mail and push left for their own pull request):** `TeamId` is a plain string now. `src/lib/teams.ts` keeps the list the `teams` table gives (`knownTeamIds`, every team including retired; `activeTeamIds`, without retired; `isRetiredTeam`) and `isTeamId` accepts any known team; `isBuiltInTeam` is the old closed four and is what `deskOf` and `deskOrNull` use, so a team made later is refused a Leaders desk and never read as AV. Readers moved over: the chat room names (`chat.ts`), event pickers and lists (`events.ts`), the Roles screen and its rows (`access-screen.ts`, the Roles page) and the people list (`teams-screen.ts`). Pickers take `activeTeamIds`; anything that reads past rows takes `knownTeamIds`. NOT moved yet: `team-focus.ts` and the other menu files (slice 9), `search-sources.ts`, `for-you.ts`, `announcements.ts`, `enquiry-board.ts`, `enquiries.ts`, insights, `catalog.ts` `TEAM_HUES` and `serviceTypeSheet`, which still name the four; a team made later does not appear in them. `TEAM_ROLES` and `isTeamRole` are still the fixed list, so nobody can hold a role in a team made later until slice 8.

**Built 2026-12-15 (slice 7, mail and push):** news audiences read the team list. A hub-added team is the audience `team:<key>` (`announcements.ts`), kept by a stored post even when the team is retired or the list cannot be read, so it is never shown to everyone by mistake. `readerFor` and `personalReader` give a reader the hub-added teams they are on, which is what the email (`roundup-mail.ts`), the push item (`news-push` in `for-you.ts`), search and meetings already ask. `newsAudiencesFor` lets its leader write for that team only. Replies go to its leaders (`reply-to.ts`), and `teamEmailsOf` says which emails its leader may hold, never more than the Creative leader. Not changed: `enquiry-notify.ts` (an enquiry names jobs, and a hub-added team has none), `LEADER_TEAMS` alerts and the rota emails (seats, slice 6). Proof: `hub-team-mail.spec.ts` with a fake sender; nothing was sent to anyone. The access snapshot did not change.

**Built 2026-12-15 (slice 8, add and retire a team):** `teams.manage` (an admin or an AV leader, never a team's own leader), `src/lib/server/teams-manage.ts` (`createTeam`, `renameTeam`, `retireTeam`, `bringBackTeam`) and the page `/admin/content/teams` (Content). A new team is a `teams` row with the `base` and `seats` features; its leaders and members are added in Roles as for any team; its chat room appears (`ROOM_TEAMS` is live); `isTeamRole` now accepts the roles of any team in use, so `xyz:lead` holds the `lead` rows for THEIR team only (proved in `teams-manage.spec.ts`). Retiring keeps every row and makes the team's roles read as no role and its room and pickers disappear; "Bring back" returns all of it; the four built-in teams cannot be retired. A new team CANNOT yet have rota seats or jobs (slice 6 is parked), a Team page tab or a menu entry of its own (slice 9), a Leaders desk (`deskOf` refuses it), or appear in search, For you, news, enquiries or insights (slice 7 left those on the four). `teams.manage` is the one new line in the access snapshot (admin and AV leader, and their `acting` lines).

**Built 2026-12-15 (slice 9, team page and menus):** a team made in the hub is a tab on `/my/team` for its people (`dataTeamsOf`, `teamLabel`, `dataTeamRows`, `dataLeadRows` in `team-page.ts`); rows appear only with the feature that gives them (Chat, Galleries and People with `base`; Shoots, Social, Brand kit and Gear with `shoots`, `social`, `studio`, `booth`); its leader has Team news, Events, Your team and All leader pages. Two defects found on the walk and fixed here: `teamsFor` dropped a stored row for any team that is not one of the four, so a person added to a hub-made team held no role at sign-in (the team's people got nothing, and a person with no rota landed on /welcome); and the browser never received `team_features`, so its menus hid the Team place from them (now `teamFeatures` in the root layout). Tests: `team-page.data-team.spec.ts`. Not done: the stored tab choice (`nav_team`) still remembers only the four workspaces; To-dos, Events and Requests are not offered to a hub-made team until they are scoped per team; a leader of a hub-made team can open Rota setup and All content by address (the capabilities `services.read`/`services.edit` and `content.list` from their features), which list every team's things: not linked from their Team page, and not changed here because the access snapshot must not move.

**Built 2026-12-15 (the address-bar gap left by slice 9):** `src/lib/team-reach.ts`. `teamReach(roles, capability)` answers `all` for anyone who would hold the capability without a hub-added team (everybody it was open to before, proved over every capability and role shape in `hub-team-pages.spec.ts`), else only the hub-added teams that give it. The pages that hold every team's things ask it on the server: Rota setup sends such a leader to its Jobs page, which holds only their team's list; every Rota setup action (services, places, specials, put back, repeats) answers 403 (`requireShared`); the leaders' Events hold only their team's (`mayEditEvent`, which also closes the event chat rooms and the assistant's event tools); All content reads no "last changed" of another team's; Team news no longer starts a draft for everyone; an event for their own team is refused in words, where it used to fail on the `events.team` check. The access snapshot did not move: `can()` is untouched, only what a page reads and accepts.

**Checked again 2026-12-15 (closing sweep: "their leader can open Rota setup and All content by typing the address, and both list every team's things"):** not so since #919, and now pinned field by field in `hub-team-pages.spec.ts`. `/admin/setup` sends them to its Jobs part (`/admin/setup?show=jobs`, whose data is the Jobs page load), which returns their own jobs, their own team's name and people (and who of them is not yet seen), and empty `marks`, `upcoming` and `people`. `/admin/content` returns one row, Team news (`/my/news?manage=1`), as `id`, `name`, `hint`, `href` and four fields that are always empty for them (`by`, `at`, `unpublished`, `rowState`). Each feature an admin switches on adds the rows of the list it shares with another team: Shoots adds Shoot templates and Shoot reminders, Brand kit adds Brand and Field cards, Social adds Social. Those rows are the same fixed words for everyone and name nobody. Separately, the root layout sends the job catalogue (every team's job names, no people) to every page, public pages too, as it did before.

**Built 2026-12-15 (switching a team's features):** a team's row at `/admin/content/teams` opens one sheet with its name and its features; `switchFeatures` in `teams-manage.ts` is the only writer (`teams.manage`, audited as `team.features`, writes only what the person moved). For a team added in the hub: `seats`, `live`, `booth`, `shoots`, `studio`, `social` (`TEAM_SWITCHES`, `team-feature-words.ts`). Not offered, and refused: `base` (no team area without it), `youth` (safeguarding), `chatmod` (question 1), and `band`, `choir`, `orders` (one set of records behind the Worship team's own menu: a second team would get the power and no way in). The four first teams' features are listed, not switched: their powers are still rows in `CAPABILITIES`, so taking a feature off would hide the menu and leave the power. A person who is not an admin can only switch a part whose every capability they hold (an AV leader: all but `studio`). The leader of a team added in the hub now also holds what its members hold (`booth` named only members). Shoots, the studio and social are one shared board each, so switching one on lets that team's leader change Creative's things there; the sheet says so.

**5. Teams in SQL, AV leaders.** Files: a migration rebuilding `team_members`, `events` and
`nav_team` without team `CHECK`s; `team-members.ts`, `av-access.ts`, the Roles screen. Copies
`av_leaders` into `team_members`; both are read and compared for a week, then `av_leaders` is
archived. The leader list still makes someone a hub manager. Tests: rows survive the rebuild;
sign-in gives the same answer for every row. Done: an AV leader is a `team_members` row.
**Not overnight:** table rebuilds and who may sign in.

**6. One rota for any team.** Files: `creative-rota.ts`, `av-rota.ts`, `rota-types.ts`,
`slots.ts`, `teams.ts`, `restore-backup.mjs`. Three migrations, three pull requests: slots into
`assignments`, marks into `job_marks`, members into `team_members`. Seat keys `photo` and `video`
stay. Tests: old and new reads match on a copy of every date; `callAction` is still the only
writer; calendar ids unchanged; a team `x` leader can fill, swap and train on `x` jobs only.
Done: nothing asks "is this Creative?". **Not overnight:** the live rota's write path.

**Parked 2026-12-15 (slice 6a, slots into `assignments`), with the list the next attempt starts from.** Nothing was migrated. Putting `photo` and `video` rows in `assignments` changes every reader that loads the whole table with no slot filter, and that could not be proved safe on a restored copy:

- `av-rota.ts` `hubRows` (about line 210) and `readAv` (about 369): feed `withSlots` and the AV mirror compare, so two extra slot keys per service would read as drift. Needs a slot filter to the AV keys (or the compare taught the Creative keys).
- `av-rota.ts` stamp (about 390): `count(*)` and `max(changed_at)` over all of `assignments`; a Creative write would move the AV stamp and trigger AV mirror rewrites. Needs the stamp scoped to AV keys.
- `av-rota.ts` `readAvHousekeeping` (about 2010): reads every row to find stale or orphaned seats; it would treat Creative seats as AV ones. Needs the same filter.
- `catalog.ts` (about 212, 519, 546, 717, 763, 801 to 808, 900, 921): job usage counts, rename, retire and put-back all write by slot key and join `av_sundays`; Creative services without an `av_sundays` row would drop out of the join. Each needs a read-compare on a copy.
- `repeats.ts` `HELD_SQL`: already unions `creative_slots`; after the move that branch goes and the `assignments` branch must still match every date.
- `creative-rota.ts` (about 58, 192, 239, 413 to 434, 581, `importCreative`): reads, the import, the stamp and the one guarded write. The guard is today a value check (`person = was`); `assignments` uses `version`, so the write and the stale answer must be re-proved. `assignments` has no `date` column, which `creative_slots` keeps for its date index.
- `av-cells.testutil.ts`: reads every row.

**Built 2026-12-15 (slice 6, part one: no migration, no change in behaviour):** `src/lib/server/av-seats-sql.ts` (`avSeats`) is the one test for "a seat of the AV rota", and every reader in the list above that reads `assignments` has it: `hubRows`, `readAv`, `avStamp`, `readAvHousekeeping`, the one-day read `sundayRow` (not in the list, same shape), the eight statements in `catalog.ts`, the `assignments` part of `HELD_SQL`, and `av-cells.testutil.ts`. `openSeat` (`catalog.ts`) only adds a seat it is handed by key, so it has no filter; `creative-rota.ts` reads `creative_slots` and nothing from `assignments` yet. Three things the next part must know:

- **The table already holds Creative seats.** A second Photo or Video (`day:photo:2`) has always been an `assignments` row, and the AV readers carry it to the mirror. A filter by the job's team would have dropped those, so `avSeats` leaves out only the bare `photo` and `video` keys and the jobs of a team added in the hub.
- **"Is anyone on it?" will need every team.** `HELD_SQL` (taking off a repeat's dates), `setServiceRepeat` and `retireService` refuse while someone is on a seat. They now ask about AV seats (and `creative_slots` in `HELD_SQL`). The day another team's seats arrive, those checks must look at all of them, or a service could be stopped with a person still on it.
- Proof: `av-seats-sql.spec.ts` runs each reader with the filter taken out of its SQL and with it in, on the seeded rota plus an added service, a repeat and the odd rows, and the answers are equal; then puts Photo, Video and a made-up team's seats on every date, and no answer moves.

**Built 2026-12-15 (slice 6, part two: Photo and Video in the one table):** migration 0241 copies every `creative_slots` row into `assignments` with its own time and name, and adds four triggers that keep the old table in step both ways for one release (the old Worker during a deploy, a rollback, an older backup). `creative-rota.ts` reads and writes `assignments` (`creativeSeats()`), still with one write that names who it leaves; `upcomingByJob` and `HELD_SQL` read the one table, and `HELD_SQL` counts every team again. `restore-backup.mjs` brings the two tables back together and fills Photo and Video from a backup made before the move. Proof: `creative-seats.spec.ts` (the stored rota, every calendar feed, every Friday email, the Creative week, the counts and the stamps equal before and after) and a rehearsal on the backup of 2026-12-15 restored to this computer (deleted afterwards), run twice with the same answer: `assignments` 662 to 882 rows, no other table changed, the 662 AV rows identical, all 220 Photo and Video rows with the same service, seat, person, time and name, and 110 stored dates, 19 calendar feeds (359 events) and 571 Friday emails identical. That backup had nobody in a Photo or Video seat, so it was run twice more with 147 of them filled on the copy: 442 events and 675 emails, identical too. No AV, Creative or Worship behaviour changed.

**Followed up 2026-12-15 (migration 0242, from an independent review of 0241):** the date beside a Photo or Video seat comes only from a table that holds one (the day, then the rota mirror), never from the first ten characters of the service id: a repeat service's id is `rep` and hex, and that would have sorted after every real date and counted as upcoming for good. A seat with no real date is never counted and never copied to `creative_slots`. No live row was affected: 220 seats in each table, all matching, none without a day, no date that is not a date. `HELD_SQL` (which dates of a repeat may be taken off) counts every team's seats on purpose, one added in the hub included, so a date with anyone on it is never dropped.

**Built 2026-12-15 (slice 6, part three: a seat for a team added in the hub; no migration).** Its leader puts the team's own people on dates at `/admin/setup/places` ("Who's on", `server/team-seats.ts`).

- **Three answers, not two.** `slotTeam`, `jobTeam` and `jobWordTeam` return `SeatTeam`: `av`, `creative`, or the added team's own key. `isDesk` (`team-pick.ts`) is the test before anything that belongs to a Leaders desk.
- **Who sees the seat: only code that asks for it by name.** An ordinary read of the rota (`servicesInRange`, `getService`) leaves it out of the row altogether, so `slots`, `allSlots`, `slotsHeld` and every other list is AV's and Creative's, as it always was, and no page can send it by accident. `withTeamSeats` (`db.ts`) adds `teamSlots` to rows, and `teamSeats`, `everySeat` and `personIn` (`slots.ts`) read it. Four places do: "Who's on", the service page's People part, the person's own places (`team-part.ts`, for home, the service page and their calendar feed), and the mirror's own sync. A test in SQL over `services.seats` goes through `seatWhere`, and one over `declines` through `notTeamSeat` (`av-seats-sql.ts`).
- **An unknown job is nobody's, never AV's.** `slotTeam`, `jobTeam` and `notTeamSeat` leave out a job the catalogue does not hold. Jobs are retired, not deleted, so that only happens when the catalogue was not read. A failed read keeps the last one the Worker read. Every road into the hub reads it first: requests through `hooks.server.ts`, and the cron too, because the realtime Worker's alarm posts to `/api/pull` (`cron-team-seats.spec.ts`). There is no other cron or queue. One that skips the hook must call `loadCatalog` itself.
- **Its own answer.** `team-part.ts` gives the person a card of their own on home and a block on the service page, under the row's id with `#teams` after it. Yes is kept under that id in `confirmations`, so it never confirms or lapses an AV or Creative yes. "I can't make it" opens that team's places only: the person is not marked away and no AV or Creative leader is told. The team's leaders get a For you line (and the phone notice of the same kind) with what the person wrote, until the place is filled. A retired team's places ask nobody anything.
- **Their own calendar feed has it too** (`teamPlaceEvents` in `calendar-feed.ts`): the person's places and nobody else's. Someone with none gets the same file as before, byte for byte. The entry is named by the row and the job's key, so a rename changes it and never adds another. A retired team's places leave the feed.
- **In SQL:** `rotaSeats` is every seat but the bare Photo and Video, for the rota's general readers and "is anyone on it?" (a repeat, an added service, a job); `avSeats` still leaves the added teams out, for how many of each job a date or service type has.
- **The writer** is the rota's own (`setSlot`, `addSeat` in `av-rota.ts`), with the same stale check. Its pick list is `seatPool`: the team's Roles members on the Roster, not past their last day, marked Training or Trained. Someone on none of the AV, Creative and band rotas needs an email on the Roster to be in it; without one they cannot sign in, so they are left out and named on the page.
- **Seating someone on no rota.** They sign in with the base role `guest` and their team role, as before, and no capability was added. `hasPlacesHome` (`landing.ts`) makes `/my` their home while a team of theirs is in use with Rota, and `placesHome` fills it with that team's dates and nothing else. Who they are is the Roster row that carries the address they signed in with (`rosterName`, `own-place.ts`), never their shown name, which may be typed and somebody else's; `answerer` there lets them answer an id ending `#teams` and refuses every other. Other work they do (Worship, Church overview) is one quiet row on that home. Proof: `places-home.spec.ts`.
- **The place decides whose it is**, never a field. AV, Creative and Worship leaders are refused there, and the team's leader is refused every AV and Creative seat.
- **On the service page** the team has its own card after AV Team, Band and Creative (first for its own people), only where it has a place, with what any other team's card shows: first names, the answer, open places. `people.snap.txt` was written by the code before this, so the three teams' page data is proved unchanged. A retired team's card keeps who was on and asks for nobody. Its leader gets Fill on an open place there, and Change and Leave open on a filled one, for their own team's places only (`teamLeadSeats` in `team-seats.ts`): the people the write would take, with those busy that day under a fold and never why. The page's `?/slot` hands such a place to the same action "Who's on" posts (`teamSeatActions`). No Ask, Suggest, nudge or team menu; places are still added on "Who's on". Proof: `service-page/team-fill.spec.ts`.
- **Left out on purpose:** swaps, cover asks and open-job offers, the weekly and order of worship emails, the Sunday crew chat, the live run's stations, the under-18 two-adult check, a usual number per service type (places are added date by date), the desktop companion, every rota email, search, arrivals, levels, "My year", thanks and recaps. An AV or Creative leader is not told that someone is on another team's place that day; "Who's on" says only that a person is busy that day, never the job or that they are away. An AV leader cannot open these seats when someone leaves the Roster.
- Proof: `hub-team-seats.spec.ts`, `av-seats-sql.spec.ts` and `team-seat-leaks.spec.ts`, which builds the same hub with and without such places and asks every AV, Creative and whole-hub reader for the same answer. A new reader of the rota gets a line in it.

After that, in order: `creative_slots` and its triggers dropped (a release later, once the tables have been compared live), then marks, then members, each its own pull request.

**7. Readers take the team list.** Files: `search-sources.ts`, `for-you.ts`, `announcements.ts`,
`chat.ts`, `enquiry-board.ts`, `enquiries.ts`, `events.ts`, insights, `catalog.ts` (`TEAM_HUES`),
`serviceTypeSheet`. No migration. Tests: each with a team `x`; a retired team vanishes from
pickers and stays on past rows. Screens and search are safe overnight. Anything that sends mail or
push (`enquiry-notify.ts`, team news) is a separate pull request a person checks in mail test mode.

**8. Add and retire a team.** Files: a new admin page under Hub settings, `team-admin.ts`, a
`teams.manage` capability (admin, coordinator). No migration. Tests: a team leader is refused;
retiring removes roles and keeps rows; "Bring back" restores; end to end, add a team, a job, a
member and fill a seat. Done: no developer needed for a new team. **Not overnight:** first new
power, and it needs a live check signed in as a new leader.

**9. Team page and menus.** After step 6 of the calmer hub order (`docs/CALMER-HUB-TAKE.md`), so
the old workspaces are not made into data and then thrown away. Files: the Team page, `team.ts`,
`lead-nav.ts`, `admin-nav.ts`. No migration. Tests: a team `x` member sees its tab; feature items
appear only with the feature. Done: menus come from the person's teams and features.

**10. Jobs everywhere.** Files: `training-paths.ts`, `rota-health.ts`, `badges.ts`,
`checklists.ts`, `admin-info.ts`, `learn` content. Additive migration if a path or checklist needs
a job key. Tests: a hub-added job gets a path, a bench in rota health and can have a checklist.
Done: `TRAINING_JOBS` is gone.

**Not built 2026-12-15 (slice 10, looked at overnight and left): why, and what it needs.** The brief was to build it only if it needed no migration that alters an existing table. Marks need none (`job_marks`, migration 0223, already holds a hub-added job's marks and `db.ts` and `admin-data.ts` already read it), but three other things stop it:

1. **It is not a constant swap.** `TRAINING_JOBS` has 91 lines in 33 files, `TrainingJob` is a closed union in 33 files, and `TRAINING_INFO` (a `Record<TrainingJob, ...>` of names and tones) in 30; the union indexes the fixed columns of the `Training` row, and the public form has a second list of its own (`server/forms.ts`). Every one of them has to read marks through one reader that merges `av_training`, `creative_marks` and `job_marks`, and take a job's words and colour from the jobs catalogue.
2. **It changes what existing people see.** Badge goals such as "N of N jobs Trained" (`badges.ts`), the newcomer pack, XP, learning paths and rota-health benches all count the six jobs today; each count moves when a job is added. That needs a before-and-after pin of the six-job output (the way slice 1 pinned access) before the first edit, and a person reading the diff.
3. **A hub-made team has no jobs to show it on.** (Since 2026-12-15 it has jobs, and seats: slice 6, part three.) And `events.job_key` still has `CHECK (job_key IN (the six))` (migration 0128), so an event cannot carry a hub-added job until the `events` rebuild that slice 5 parked can be proved on a copy (the local D1 simulator cannot drop `events` while `event_roles` and `event_assignments` point at it).

**Built 2026-12-15 (the job list itself).** Point 3 is half gone: a team added in the hub now has jobs and marks ("What a hub-added team can and cannot do today"), with no migration and no change to `capabilities.matrix.snap.txt` (`jobs.manage` already answered for such a team). Three places would have failed on such a job and were closed first: `eventDesk` and `cellTeam` threw for it (they answer null), and "ask to learn" offered it with no leader able to answer. And a role on an event can carry it already: migration 0229 added `event_roles.job`, which takes any key, so (d) is needed only for an event OWNED by such a team. Spec: `hub-team-jobs.spec.ts`.

What it needs, in order: (a) pin today's badge, path, bench and newcomer output for the six jobs in a snapshot test; (b) one `marksFor(job)` reader over the three mark tables, with `TRAINING_INFO` replaced by a catalogue lookup, as its own pull request with no screen changes; (c) the surfaces one pull request each (learning paths, rota health benches, checklists, badges, the public form); (d) the `events` rebuild; (e) slice 6 for a team that is not AV or Creative; (f) only then delete `TRAINING_JOBS`. The table behind the built-in checklists is keyed by service and a free-text role with no list of jobs (migration 0001), so a checklist for a hub-added job may need no migration; a learning path's progress (`training_progress`) has no list of jobs either, so it needs none, though the paths themselves are written in code for the six jobs. Neither was proved.

**11. Any service.** Files: `av-rota.ts`, `chat-lines.ts`, `worship.ts`, gear faults, live runs.
Migration: rebuild `worship_docs`, `faults`, `live_runs` and the band tables so they hold a service
type key; add the choir's service as a field. Tests: a third service has a live run, fault,
document and band list; old rows read the same. **Not overnight:** table rebuilds with history in
them.

**Parked 2026-12-15 (slice 11).** Not built. `worship_docs`, `faults` and `live_runs` each carry a `CHECK (service IN ('Traditional', 'Contemporary'))`, and SQLite cannot change a CHECK, so each must be rebuilt (new table, copy, drop, rename). `live_runs` is the parent of three tables (`live_visits`, `live_flags` and `live_presence`) and holds history. The local D1 simulator cannot drop a table that other tables point at (the same wall that parked the `events` rebuild in slice 5), so the rebuild could not be proved safe on a restored copy. Next attempt: rebuild the child tables first or in one batch with the parent, prove it on a copy that has live runs in it, and do the three tables one pull request each.

**12. Any weekday.** Files: `catalog.ts`, `rota-housekeeping.ts`, `repeats.ts`, `enquiries.ts`,
`away-dates.ts`, weekly mail, push quiet hours. Migration: a weekday on the service type, default
Sunday. Tests: a Wednesday service gets dates, away clashes, reminders and calendar entries; every
Sunday test unchanged. **Not overnight:** it writes rota rows and changes when mail goes. Needs
question 3 first.

**Looked at again 2026-12-15 (slice 12): a regular weekday service already works, without a weekday on the service type.** A repeating service (Rota setup > Special services, "How often: Every Wednesday", migration 0227) takes any weekday, with its own name, time, place and places to fill. `weekday-service.spec.ts` follows one the whole way through the real actions: 52 Wednesdays to the end of next year and no Sunday row changed; a person put on it, with the stale check; away on that day and no other; the date on "When I can't serve"; a calendar entry; one reminder two days before, to the people on it only. One fault came out of it and is fixed: that reminder said "this Sunday" for a service on any other day (Christmas Eve included); it now names the day and links to that date. Nothing about a Sunday email changed. "Add a service" says where a weekday one goes.

What it still does not do: it borrows Traditional's or Contemporary's job list and checklists rather than having its own; its calendar entry is an all-day one with the time in the title, as for every special; it has no live run or order of its own (slice 11); standing wishes ("never the 1st") are about Sundays only; the Wednesday and Friday emails are about the coming Sunday. The weekday column is only worth building if a church needs one of those.

**Looked at again 2026-12-15 (slice 11): still parked, and what is missing exactly.**

- _Orders of service and other files:_ `worship_docs.service` must be rebuilt without its CHECK (0020). No table points at it, so the simulator can prove this one on a restored copy. But every reader pairs a file with one of the two services (`WORSHIP_SERVICES`, `ORDER_SERVICES`: `worship-docs.ts`, `team-order.ts`, `order-docs.ts`, `OrderSheet`, `FilesTab`, `WorshipDocs`), so a third service's file would be stored and shown nowhere. The screens and the rebuild go together.
- _Faults:_ no rebuild needed. `faults.special` (0216) already holds a service by name beside an empty `service`; the form's list (`FaultForm`, `FAULT_SERVICES`) would have to offer the added services.
- _Live runs:_ `live_runs.service` must be rebuilt (0050) with three tables pointing at it (`live_visits`, `live_flags`, `live_presence`). The simulator refuses to drop it, so it cannot be proved here. It needs a throwaway D1 database in the cloud, which holds real names while it exists: a decision for the owner, not for this plan.

The service page, live page and gear screens belong to other work in progress, so none of this was started.

**What must keep reading correctly, in every slice:** past rotas (seats and job names are stored
by permanent key); old emails (addresses that move answer 308 and confirm links keep their
tokens); calendar feeds (event ids come from seat keys, so a rename never duplicates an entry);
chat history (room ids keep `team:av` and the rest).

### What a hub-added team can and cannot do today

Kept up to date in each slice's pull request (last: 2026-12-15, the closing report).

**Can:** be added, renamed, retired and brought back, and have its features switched on and off (Rota, Live run, Gear and checklists, Shoots, Brand kit with series prep and requests, Social), on `/admin/content/teams` by an admin or an AV leader (a team's own leader is refused with the 403 page); have leaders and members given in Roles (the team has its own column), and those people now hold the team's role when they sign in; give its leaders the same `lead` rows as the Creative leader for THEIR team only; have a chat room (team and leaders rooms by rule from the key); appear in the event pickers; keep every row when retired, with its roles reading as no role until it is brought back. **A tab on `/my/team`** for its people, with Chat (while team chat is on), Galleries and People, News for everyone and for the team, and Shoots, Social, Brand kit and Gear only if the team has those features; the tab is remembered (`nav_team`), so `/my/team` opens on it next time, while pages that differ by workspace (the Roster, Learn, News) fall to the person's first workspace, because a hub-added team has none; its leader has "Leading this team": Team news, Events, Your team and All leader pages. **Leader pages hold only their own team's things**, by address too: Jobs, Events, Team news, All content and Your team; another team's row is refused whatever id is sent, and Rota setup's services, places and dates stay with the AV, Creative and Worship leaders. **Jobs of its own** (2026-12-15): while the team has the Rota feature, its leader adds, renames, orders, stops and brings back its jobs on Rota setup > Jobs and marks which of the team's own people on the Roster can do them, the same steps as the Creative leader for Creative; every other team's job is refused by address too, and no other team's leader can touch these (an admin can). A job can go on another team's event (an admin, or a leader of both). **People on dates** (2026-12-15): its leader adds places for those jobs on a date, puts the team's own trained people in them and takes them out, at `/admin/setup/places` (filling and changing a place also on the service page); the person sees the date on their home, calendar and the service page, says yes or hands it back; they are told when they are put on one and asked again in the week before, in For you and on their phone, and by email once a leader turns that email on (off until then; being taken off a date is not told). Seeing and answering the date holds for someone on none of the AV, Creative or band rotas too, if the Roster has an email for them: their home is `/my` with those dates only (they have no calendar feed yet); the For you line and the phone notice reach them too, found by the address they signed in with and never by their shown name. **News of its own**: its leader posts to the team (audience `team:<key>`) and to nobody else, with the same "Email and push this to the team" box; the post reaches the team's people in the hub, search, For you and on the phone, and by email those of them on the Roster (as for Creative: nobody off the Roster gets team news by email), replies go to the team's leaders, and the leader may hold for their own people only the email kinds the team gets. The Team place shows in the sidebar and phone bar for someone whose only team it is.

**Cannot yet.** Sizes are estimates: S is one small pull request, M one full one, L several. "None" means no table limit stands in the way; nothing here has been built or proved.

Left for the owner:

| Cannot                                                                                         | Size | Migration                                                                 |
| ---------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------- |
| Swap a place or ask for cover                                                                  | L    | None                                                                      |
| A usual number of places on a service type, an added service or a special                      | M    | None                                                                      |
| Learning paths and badges for its jobs                                                         | L    | None; the marks are stored (`job_marks`)                                  |
| Checklists for its jobs                                                                        | M    | Probably none                                                             |
| "Ask to learn" for its jobs                                                                    | S    | None                                                                      |
| A bench in rota health                                                                         | M    | None                                                                      |
| A Leaders desk, "Needs you" rows, Plan Sundays and leader alerts (`deskOf` refuses it)         | L    | None expected                                                             |
| To-dos and Requests of its own                                                                 | M    | A team column on each, no rebuild                                         |
| Events of its own (saving one is refused in words)                                             | M    | Rebuild of `events`, which `event_roles` and `event_assignments` point at |
| Enquiries: the Try form asks about the jobs on the public pages, and this team's are not there | M    | None                                                                      |
| Insights, levels, "My year", thanks and recaps count its places                                | M    | None                                                                      |
| Its places found in search                                                                     | S    | None                                                                      |
| Its people counted in the under-18 two-adult check                                             | S    | None                                                                      |
| Its jobs on the live run's stations                                                            | M    | None for the two main services                                            |
| A live run for a third service                                                                 | L    | Rebuild of `live_runs` (slice 11)                                         |
| Orders and files for a third service                                                           | M    | Rebuild of `worship_docs` (slice 11)                                      |
| Faults for a third service                                                                     | S    | None                                                                      |

The `events` and `live_runs` rebuilds cannot be proved on the local copy: they need a throwaway database in the cloud, which holds real names while it exists. Not meant for such a team at all: the band, the choir, orders of worship, youth social, and looking after every chat room.

**Known behaviour: telling a person about their date.**

- A real change of seat after the 15 minutes the hub waits for things to settle can send the same person a second "put on a date" email.
- The reminder counts as essential mail, so it ignores the daily cap and the quiet rules. It only ever goes between 9 am and 8 pm.

**To check on live.**

- The first pull after a team's first seats are filled sends For you lines and phone notices to all of those people at once.

## Part 4: risks and questions

### Risks

- **A page that is scoped by name, not by data.** A leader check that passes the right team must
  also filter the rows to that team. Enquiries, under 18s and rota health need that check page by
  page in slice 4; this audit did not verify each one.
- **Deploy applies migrations by itself.** A bad rebuild is live before anyone looks. Time Travel
  undoes it but also undoes everything written since.
- **Two ways in during a move.** Every migrate step needs a short compare period and then one
  writer, as the AV seats did.
- **The redesign moves the same files.** Slices 7 and 9 touch menus and pages that other work is
  rewriting. Start them after it lands.
- **Colours.** AV jobs use four tokens and Creative two, and red and green are status only, so a
  new team draws from a short palette. It needs a few more tokens in `src/app.css`.
- **Counts.** They come from pattern matching. The named findings were opened and checked; the
  totals are sizes, not work lists.

### Questions for Nathan

1. **Should a new team's leader edit and publish public pages and guides, and moderate every chat
   room, as the Creative leader does?** Suggested: no to publishing and moderating everything,
   yes to their own team. That gives a new leader less than the Creative leader, and is a small
   change to slice 4.
2. **Should leading AV stop meaning running the whole hub?** Suggested: not now. Keep one list
   doing both until a church wants an AV leader who is not a manager.
3. **Do regular services on other weekdays matter?** Events and one-off specials may already
   cover Wednesday. Suggested: skip slice 12 until a weekly one exists.
