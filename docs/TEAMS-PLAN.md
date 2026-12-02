# Teams and levels: plan

Status: plan only (2026-12-02). Nothing here is built. Building starts after Nathan approves,
in the sessions listed under "Build order".

## The idea in one paragraph

Today the hub has one team workspace for every volunteer, one worship workspace, and seven
one-off grants (Editor, Church staff, Worship team, Worship leader, Creative lead, Youth creator,
Youth approver). A photo volunteer, a social poster and a sound volunteer all see the same
sidebar, led by the AV schedule. This plan gives the hub **teams** (AV, Creative, Social, Youth
social, Worship), each with two **levels** (member and lead), and splits two questions that are
mixed up today:

- **Permission**: may this person see or do this at all? Still answered only by the one map,
  `CAPABILITIES` in `src/lib/capabilities.ts`, and only where privacy, safety or the rota is at
  stake. Locked pages 404 or redirect exactly as now.
- **Focus**: what does this person see first? Answered by their teams. Focus only orders and
  hides navigation and home cards; anything hidden by focus stays reachable from More, "Other
  teams". Focus never opens or closes a page.

Planning Center is the yardstick (the church does not use it): people belong to teams, a team
has positions, and a person's permission level is set per team (viewer, scheduled viewer,
editor, administrator). We take the shape, not the four levels: two levels are enough for a
team of this size, and the capability map already holds the fine detail.

## What the code says today

- **Base roles** (`Role`): `guest`, `volunteer`, `coordinator`, `admin`, from the Roster (On
  rota), Setup C10 and `ADMIN_EMAILS` (`accessFor` in `src/lib/server/access.ts`).
- **Grants** (`role_grants`, migrations 0012, 0034, 0112, 0117): `editor`, `viewer`, `worship`,
  `worshipLead`, `creativeLead`, `youthCreator`, `youthApprover`. Grants only add. Off the Roster
  a grant makes someone a `guest`.
- **Jobs**: `JOBS` in `src/lib/team.ts` has eight slots. Four are AV (Sound, ProPresenter,
  Stream, Camera) and two are Creative (Photo, Video, optional since contract 1.7). The Training
  tab (`Training`: `camera`, `sound`, `pro`, `stream`, optional `photo`, `video`) says who is
  Training or Trained per job. The Roster says nothing about jobs.
- **Courses** already carry a team (`CourseTeam`: `tech`, `creative`, `worship`; social courses
  sit with `creative`).
- **Navigation**: `teamWorkspace` (three sections, Schedule, Academy, Team), `guestWorkspace`
  (Guides, Social, Youth social, each with a `cap`), `worshipWorkspace`, and the coordinator
  `DESTINATIONS` in `src/lib/admin-nav.ts` (Today, Schedule, People, Academy, Content, Insights,
  Setup; tabs with `cap` and `hideFrom`).
- **Guests** reach only an allow list in `src/routes/(team)/+layout.server.ts`: `/welcome`,
  guides, search, the social desk (Creative lead, youth grants), the Academy (worship grants
  only) and For you (`notices.read`).

Things the inventory turned up that matter for this plan:

1. `social.read` and `shoots.read` include every `volunteer`. Every AV volunteer can open the
   social desk and the shoot board today, and a social-only person sees the AV schedule. Neither
   is a privacy leak (both pages already follow the minors and release rules), so this is a
   focus problem first.
2. A Creative lead or youth grant holder **off the rota** cannot open the Academy (the guest
   allow list lets in worship grants only), cannot open the shoot board (`shoots.read` has no
   grant), and gets no bell (`notices.read` has no Creative or youth grant). A teen youth creator
   off the rota cannot take the youth social courses that were written for them.
3. A Creative lead cannot post a shoot (`shoots.manage` is coordinators and admins); the social
   desk's "Ask for a shoot" (`draftShoot`, `social.manage`) is the only way in.
4. Social has no source of truth for membership: the Sheet has no Social column. AV and Creative
   do (Training tab, rota slots). Worship and Youth social are grants.

## Teams and levels

| Team         | Member comes from                                                                                                                   | Lead comes from                                     | Course team                  |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ---------------------------- |
| AV           | Derived: Training tab `Training` or `Trained` in Sound, ProPresenter, Stream or Camera, or an AV slot in the last 26 weeks or ahead | Stored (new; nobody at first)                       | `tech`                       |
| Creative     | Derived: Training tab Photo or Video, or a Photo or Video slot in the last 26 weeks or ahead                                        | Stored; today's `creativeLead` grant moves here     | `creative`                   |
| Social       | Stored (the Sheet has no Social column); seeded once from the social desk's own rows                                                | Stored; today's `creativeLead` grant moves here too | `creative` (social-\*)       |
| Youth social | Stored; today's `youthCreator` grant                                                                                                | Stored; today's `youthApprover` grant               | `creative` (youth-social-\*) |
| Worship      | Stored; today's `worship` grant                                                                                                     | Stored; today's `worshipLead` grant                 | `worship`                    |

Not teams: **coordinators** and **admins** (they see every team, as now), **Church staff**
(`viewer`) and **Editor** (both stay grants: they are jobs across the hub, not a team someone
serves on Sunday). The code suggests no other team: gear, faults, live runs and recaps are all
parts of AV Sunday work, and the document library is shared.

A lead is always also a member. Derived membership can be added to (a stored "member" row for
someone not yet on the Training tab) but never taken away by a stored row: to take someone off
AV, change the Sheet, which stays the master.

## Where membership lives

**One new app-owned table, `team_members`** (migration 0118 or the next free number), shaped
like `role_grants` so the Roles screen, the audit and backups work the same way:

```
team_members (
  id, subject, kind ('rota' | 'email'), team ('av'|'creative'|'social'|'youth'|'worship'),
  level ('member' | 'lead'), source ('grant' | 'seed' | 'migrated'),
  granted_by, granted_at, revoked_by, revoked_at
)
unique live row per (kind, subject, team)
```

- Archive style: revoke sets `revoked_at`, nothing is deleted. Backed up automatically as an
  app-owned table (`docs/BACKUPS.md`). The rota sync never touches it.
- Off the Roster, rows match by email only, exactly as grants do, so a name never borrows a
  Roster person's team.
- Derived membership (AV, Creative) is computed on each request from the D1 mirror, in one pure
  function, `teamsFor(person, training, services)` in a new `src/lib/teams.ts`, next to
  `accessFor`. It never writes.

**How teams reach the capability map** without a second map: `rolesOf` gains a third input and
returns team roles beside the base and grant roles, as strings of the form `team:level`
(`'social:member'`, `'social:lead'`, `'av:member'` and so on). `AnyRole` grows by those ten
strings. `CAPABILITIES` stays the only place that says who may do what; a row that should be
team-scoped lists the team role instead of a broad one. `can()` does not change.

**Old grants keep working** through a translation in `accessFor` during the change, then a data
migration:

| Old grant          | Becomes                               | Capabilities on day one                                         |
| ------------------ | ------------------------------------- | --------------------------------------------------------------- |
| `worship`          | `worship:member`                      | exactly today's `worship` rows                                  |
| `worshipLead`      | `worship:lead`                        | exactly today's `worshipLead` rows                              |
| `creativeLead`     | `creative:lead` **and** `social:lead` | exactly today's `creativeLead` rows (all held by `social:lead`) |
| `youthCreator`     | `youth:member`                        | exactly today's `youthCreator` rows                             |
| `youthApprover`    | `youth:lead`                          | exactly today's `youthApprover` rows                            |
| `editor`, `viewer` | stay grants                           | unchanged                                                       |

The rule for the swap: in `CAPABILITIES`, replace each old grant string with its new team role,
one for one, in the same commit that makes `accessFor` hand out the new strings. A spec
(`teams.spec.ts`) walks every capability and asserts that, for every old grant, the set of
capabilities before and after is identical. That is the "no loss, no surprise gain" proof. New
powers for a level (for example `shoots.manage` for `creative:lead`) come later, one row at a
time, each on Nathan's yes and each with its `roles.spec.ts` row.

The youth switch keeps its meaning: `youth:*` rows exist in the table whatever the switch says,
but `rolesOf` drops them while the hub setting "Youth account" is off, the same way
`YOUTH_GRANT_ROLES` work today.

## Permission changes the teams allow (each one stricter or equal, never looser)

These are proposals, each its own row change with tests. None ships in the first build.

| Capability                       | Today                                                | Proposed                                                 | Why                                                                                                  |
| -------------------------------- | ---------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `social.read`                    | every volunteer, coordinators, admins, Creative lead | `social:member`, `creative:member`, coordinators, admins | Narrows who sees drafts with people's pictures. Stricter. Needs the Social seed first.               |
| `social.manage`                  | coordinators, admins, Creative lead                  | `social:lead`, coordinators, admins                      | Same people on day one (Creative lead migrates to `social:lead`).                                    |
| `social.youth.make`              | youth grants, coordinators, admins                   | `youth:member`, `youth:lead`, coordinators, admins       | One for one.                                                                                         |
| `social.youth.approve`           | `youthApprover`, admins                              | `youth:lead`, admins                                     | One for one.                                                                                         |
| `shoots.read`                    | every volunteer, coordinators, admins                | `creative:member`, `social:member`, coordinators, admins | Stricter for AV-only volunteers; looser for the off-rota Creative lead (see question 3).             |
| `worship.news`, `worship.guides` | `worshipLead`, coordinators, admins, editors         | `worship:lead`, coordinators, admins, editors            | One for one. The item checks in `worship-access.ts` stay.                                            |
| `notices.read`, `tours.use`      | no Creative or youth grants                          | add `social:member`, `youth:member`                      | A guest with a team gets their own bell and tours. Each notice kind still checks its own capability. |

Nothing touching people's privacy moves: `minors.*`, `rota.read`, `enquiries.read`,
`team.directory`, `health.read`, contact details, away dates, the worship cut-down view
(`worship-view.ts`) and the social safety gate (`safetyOf`, the under-18 hold) stay exactly as
they are. A team lead never gets `rota.read` by being a lead.

## Focus: how nav and home read teams

**Nav items gain a `teams` field** beside `cap`, in `teamWorkspace` (`src/lib/team.ts`):

```
{ href: '/my/social', label: 'Social', cap: 'social.read', teams: ['social', 'youth'] }
```

- `cap` decides if the item exists for this person at all (permission). Unchanged rule.
- `teams` decides whether it sits in the sidebar and phone bar (focus). No `teams` = everyone.
- An item the person may open but that belongs to none of their teams moves to More, under a
  heading "Other teams". It is never removed.
- A **"Show everything"** switch in Settings (stored per person in D1, like the tour off switch,
  never localStorage) puts every permitted item back in the sidebar. Coordinators and admins
  have it on by default.

**The phone bar** (three places plus More) takes its three places from a fixed priority list
filtered by the person's teams:

1. AV: My Sundays, This Sunday, Academy.
2. Creative (no AV): My Sundays, Shoots, Academy.
3. Social (no AV, no Creative): Social, Shoots, Academy.
4. Youth social only: Youth social, Academy, For you.
5. Two teams or more: the first team's two places, then Academy; the second team's places sit at
   the top of More.

The sidebar keeps its three sections (Schedule, Academy, Team); team-focused items just appear
or move to More. No second menu, no pill strip, no per-team switcher in the frame: one
navigation stays one navigation (`docs/REDESIGN.md`).

**Home (`/my`)** becomes a stack of team blocks, in the person's team order, built from the
cards that exist today (no new card types needed for the first build):

- AV: "Your next Sundays", This Sunday link, "Something's wrong?", the AV path.
- Creative: next Sundays for Photo and Video, open shoots, the Creative path.
- Social: "This week on the desk" (posts the person is making, posts waiting on a check), Social
  courses.
- Youth social: the youth board summary (switch on only), youth courses.
- Everyone: Get set up, For you, news.

A person with no Sundays and no AV team never sees "No Sundays for you just yet". The worship
workspace (`/worship`) is already team focused and stays as it is. `landingFor` sends a guest
with only `social:*` to `/my/social`, as today.

**Academy**: levels and teams suggest, never gate. "My jobs" and the Home "Start here" pick
courses whose `CourseTeam` matches a team the person is in; Library still lists every course
the person may open (`courseVisibleTo` unchanged). The guest allow list in the team layout opens
the Academy pages to `social:*` and `youth:*` guests as well as worship guests.

**Coordinator area**: unchanged for coordinators and admins. A `social:lead` or `youth:lead`
who enters `/admin` (today through `admin.enter`) keeps seeing only the tabs their capabilities
allow; the Content destination already hides the rest.

UI references (local catalogue, `03 Projects/_UI-Reference`): Height's team dialog (a team is
visible to "all workspace members" or private) is the pattern for focus versus lock; Attio's
invite step (a role picker per person) is the pattern for the Roles screen; Notion's and
Height's sidebars show workspace items with personal ordering, which is what "Other teams" in
More borrows. Patterns only, no copy of any one product.

## The Roles screen

`/admin/people/roles` (`roles.manage`, admins) gets a Teams section beside the grants:

- One row per person: their derived teams shown as plain chips with the source ("from the
  Training tab"), and stored teams with a level picker (Member, Lead) and "Remove" (archive).
- Adding: pick a person (Roster name, or an email off the Roster as now), a team, a level.
- A "What this person sees" preview: the sidebar, phone bar and home blocks this person would
  get, drawn from the same functions the real frame uses, plus the list of capabilities their
  roles give them. Read only, nothing is sent. This is the safety net for every change.
- The old grant rows for Worship, Creative lead and the youth grants disappear from the grant
  picker once the migration has run; Editor and Church staff stay.

Coordinators may see team membership on `/admin/people/<name>` (read only) since they already
hold `rota.read`; only admins change it, as with grants today. Open question 2 asks whether team
leads may add members to their own team.

## Inventory: routes and nav items

Key: **Lock** = a capability gate (permission). **Focus** = hidden from a person's sidebar when
their teams do not include it, but reachable from More. "Everyone" = no team focus.

### Team area (`/my`, `/wiki`, `/search`)

| Route                                                       | Team(s)                         | Lock or focus                             | Capability today                     |
| ----------------------------------------------------------- | ------------------------------- | ----------------------------------------- | ------------------------------------ |
| `/my` (My Sundays)                                          | AV, Creative                    | Focus (home is per team)                  | `team.enter`                         |
| `/my/first-sunday`, `/my/swap`, `/my/availability`          | AV, Creative                    | Focus                                     | `team.enter`, `swaps.use`            |
| `/my/cant-make-it`, `/my/check-in`, `/my/calendar`          | AV, Creative                    | Focus                                     | `team.enter` (+ `FORMS_IN_APP`)      |
| `/my/this-sunday`, `/my/this-sunday/order`, `/my/checklist` | AV (Creative sees its own jobs) | Focus                                     | `team.enter`, `live.follow`          |
| `/my/here`                                                  | AV, Creative                    | Lock (switch `ARRIVALS`)                  | `team.enter`                         |
| `/my/recap/[date]`                                          | AV, Creative                    | Lock (own part only)                      | `recap.own`                          |
| `/my/for-you`                                               | Everyone                        | Lock                                      | `notices.read`                       |
| `/my/learn` and tabs (paths, library, progress)             | Everyone                        | Lock (team order is focus)                | `team.enter`; worship guests by list |
| `/my/learn/c/[course]...`                                   | Per `CourseTeam`                | Lock by `courseVisibleTo`, else focus     | course checks                        |
| `/my/learn/practice...`                                     | AV, Creative                    | Focus                                     | `practice.play`                      |
| `/my/learn/desk`, `/slides`, `/stream`                      | AV                              | Focus                                     | `team.enter`                         |
| `/my/team` (directory)                                      | Everyone on a team              | Lock                                      | `team.directory`                     |
| `/my/news`                                                  | Everyone                        | Lock                                      | `team.enter`                         |
| `/my/shoots`                                                | Creative, Social                | Lock (stricter, proposed) and focus       | `shoots.read`                        |
| `/my/social` and tabs, `/my/social/[id]`                    | Social, Creative                | Lock (stricter, proposed) and focus       | `social.read`, `social.manage`       |
| `/my/social?account=youth`                                  | Youth social                    | Lock (switch + capability)                | `social.youth.make`                  |
| `/my/gear`, `/my/gear/[id]`, `/my/help`, `/my/problem`      | AV                              | Focus (keep `/my/help` reachable for all) | `gear.read`, `faults.report`         |
| `/my/details`, `/my/settings`                               | Everyone                        | Lock                                      | signed in                            |
| `/welcome`                                                  | Everyone                        | Open                                      | signed in                            |
| `/wiki`, `/wiki/[...slug]`                                  | Everyone (area focus)           | Lock                                      | `guides.read`                        |
| `/wiki/library...`                                          | Everyone                        | Lock (coordinator-only items stay locked) | `library.read`                       |
| `/search`                                                   | Everyone                        | Lock (`visibleUnit` unchanged)            | signed in                            |

### Worship workspace

| Route                        | Team(s) | Lock or focus | Capability today                |
| ---------------------------- | ------- | ------------- | ------------------------------- |
| `/worship`, `/worship/order` | Worship | Lock          | `worship.enter`, `worship.read` |
| `/worship/news`              | Worship | Lock          | `worship.enter`                 |

### Coordinator area (`/admin`)

All of these stay as they are: coordinators and admins see everything, and the tabs already hide
by capability. The team column says who the page is about, which the "Needs you" queue and a
future lead view could use.

| Route                                                                             | Team(s)         | Lock | Capability today                                                 |
| --------------------------------------------------------------------------------- | --------------- | ---- | ---------------------------------------------------------------- |
| `/admin` (Overview), `/admin/live`, `/admin/recap`                                | AV, Creative    | Lock | `rota.read`, `live.call`, `recap.manage`                         |
| `/admin/staff`                                                                    | Everyone        | Lock | `staff.overview`                                                 |
| `/admin/schedule`, `/admin/draft`, `/admin/roster`, `/admin/setup`, `/admin/logs` | AV, Creative    | Lock | `rota.read`                                                      |
| `/admin/training`, `/admin/people`, `/admin/people/[name]`                        | AV, Creative    | Lock | `rota.read`                                                      |
| `/admin/people/under-18`                                                          | Everyone        | Lock | `minors.read`                                                    |
| `/admin/people/roles`                                                             | Everyone        | Lock | `roles.manage`                                                   |
| `/admin/enquiries`, `/admin/new-people`, `/admin/first-sunday`                    | Everyone        | Lock | `enquiries.read`, `newcomers.manage`, `firstSunday.edit`         |
| `/admin/worship`                                                                  | Worship, AV     | Lock | `staff.overview` (+ `worship.manage`)                            |
| `/admin/shoots`                                                                   | Creative        | Lock | `shoots.manage`                                                  |
| `/admin/meetings`                                                                 | Everyone        | Lock | `meetings.edit`                                                  |
| `/admin/paths`, `/admin/courses`, `/admin/content/links`                          | Everyone        | Lock | `training.edit`                                                  |
| `/admin/courses/review`                                                           | Per course team | Lock | `courses.review`                                                 |
| `/admin/checklists`                                                               | AV, Creative    | Lock | `checklists.edit`                                                |
| `/admin/wiki`, `/admin/wiki/library`                                              | Everyone        | Lock | `worship.guides`, `library.manage`                               |
| `/admin/content`, `/admin/pages`, `/admin/media`                                  | Everyone        | Lock | `content.list`, `pages.edit`, `media.upload`                     |
| `/admin/news`, `/admin/emails`                                                    | Everyone        | Lock | `worship.news`, `emails.edit`                                    |
| `/admin/content/social`, `/admin/content/social/clips`                            | Social          | Lock | `social.manage`, `clips.approve`                                 |
| `/admin/content/settings`, `/admin/content/jobs`, `/admin/content/order`          | Everyone        | Lock | `settings.edit`, `pages.edit`, `order.edit`                      |
| `/admin/report`, `/admin/health`, `/admin/feedback`, `/admin/search`              | Everyone        | Lock | `report.read`, `health.read`, `feedback.triage`, `search.manage` |
| `/admin/gear`, `/admin/faults`, `/admin/panic`, `/admin/setup/booth-code`         | AV              | Lock | `gear.manage`, `faults.manage`, `panic.edit`, `rota.read`        |

## Personas, before and after

"Phone bar" is the three places plus More; "sidebar" is the desktop frame from 1024px.

| Person                                     | Today (sidebar and phone bar; home)                                                                | After                                                                                                   | Loses today, needs                             |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| AV-only volunteer                          | Everything in `teamWorkspace`, Social and Shoots included; phone: My Sundays, This Sunday, Academy | Same phone bar; Social and Shoots move to More, "Other teams"; home AV blocks only                      | Nothing                                        |
| Creative-only (photo)                      | Same as AV; home leads with Sundays and AV help cards; Gear and desk trainers in view              | Phone: My Sundays, Shoots, Academy; home: photo Sundays, open shoots, Creative path; Gear in More       | Shoots is buried in Team today                 |
| Social-only poster (on rota, no jobs)      | AV frame; home says "No Sundays for you just yet"; Social is a Team item, not on the phone bar     | Phone: Social, Shoots, Academy; home: this week on the desk, social courses; no AV schedule in view     | Today their one job is two taps deep           |
| Social poster off the rota (Creative lead) | Guides and Social only; no Academy, no Shoots, no bell                                             | Social, Shoots, Academy, For you; `/admin` Content tabs as today                                        | Academy courses, shoot board and notifications |
| AV plus Creative                           | Everything                                                                                         | Phone: My Sundays, This Sunday, Academy; Shoots at the top of More; home AV then Creative blocks        | Nothing                                        |
| Teen youth creator (switch on, off rota)   | Youth social only; no guides, no Academy, no bell                                                  | Youth social, Academy (youth social courses), For you; nothing else, no directory, no AV, no adult desk | The youth courses written for them             |
| Worship band member                        | Worship workspace: Overview, Order, Academy, News                                                  | Unchanged                                                                                               | Nothing                                        |
| Worship leader                             | Worship workspace plus `/admin` news and Band and booth guides                                     | Unchanged (grant becomes `worship:lead`)                                                                | Nothing                                        |
| Church staff                               | Lands on `/admin/staff`; Report, guides, clip approvals                                            | Unchanged (not a team)                                                                                  | Nothing                                        |
| Coordinator                                | Everything, team and coordinator areas                                                             | Unchanged; "Show everything" on by default; Roles preview read only                                     | Nothing                                        |
| Admin                                      | Everything plus Roles                                                                              | Unchanged plus the Teams section and "What this person sees" on Roles                                   | Nothing                                        |

## Build order

Each session works on its own files. S is under half a day, M about a day, L two days.

1. **Teams model (M).** `src/lib/teams.ts` (team ids, levels, `teamsFor`, team roles),
   migration `team_members`, `src/lib/server/team-members.ts` (read, add, archive, audited),
   `rolesOf` third input, `accessFor` translation of old grants, `teams.spec.ts` (every old
   grant's capability set unchanged), the backups list check. No capability row changes, no UI.
   Ships dark: nothing reads team roles yet.
2. **Roles screen and preview (M).** `/admin/people/roles` Teams section and "What this person
   sees" (reads functions from step 1 and the nav functions as they stand). Files:
   `src/routes/(admin)/admin/people/roles/*`, a `TeamPicker` component. Needs step 1 merged.
3. **Focus in the frame (L).** `teams` on nav items in `src/lib/team.ts`, the phone bar
   priority, "Other teams" in More, the "Show everything" setting (`/my/settings`, one small
   table or a `first_run`-style row), behind a hub setting `teamFocus` (off). Files:
   `src/lib/team.ts`, the team layout's nav components, `/my/settings`. Tours: raise the
   version of any tour whose anchor moves to More (`src/lib/tours/data/`); `registry.spec.ts`
   keeps the keys.
4. **Team home blocks (M).** `/my` built from team blocks, Social block from the desk's own
   queries. Files: `src/routes/(team)/my/+page.*`, a `home-blocks.ts`. Can run beside step 3
   (different files), both behind `teamFocus`.
5. **Guest reach (S).** The team layout's allow list opens the Academy, For you and (after
   question 3) Shoots to `social:*` and `youth:*` guests; `notices.read` and `tours.use` rows.
   Files: `src/routes/(team)/+layout.server.ts`, `capabilities.ts`, `roles.spec.ts`.
6. **Grant migration (S).** Data migration copying live `worship`, `worshipLead`,
   `creativeLead`, `youthCreator`, `youthApprover` grants into `team_members` (source
   `migrated`), old rows archived, the grant picker drops them, the `accessFor` translation
   stays one release as a fallback, then goes. Social seed: everyone who made, checked or
   posted a social card or claimed a shoot in the last 26 weeks becomes `social:member` (source
   `seed`), listed on the Roles screen for Nathan to check before step 7.
7. **Stricter rows (S each).** `social.read`, `shoots.read`, `social.manage` and the youth rows
   swapped to team roles, one PR each, each with its spec rows. Only after the seed is checked.

Steps 3 and 4 can run in parallel; 2 and 5 can run in parallel after 1. Docs in the same
commits: CLAUDE.md (Roles, One navigation), README "Accounts", DESIGN.md (nav focus, home
blocks), SWITCH.md (`teamFocus`).

## Risks and how to ship safely

- **Lock-out.** Step 1 to 6 change no capability row, so nobody can lose a page. Step 7 can,
  which is why it waits for the seed and the preview. Each stricter row is its own PR, merged
  on a weekday, with the Roles preview checked for the people it touches.
- **Surprise access.** `teams.spec.ts` proves the old grant to team role swap is one for one. A
  new power for a level always needs its own row and spec, and Nathan's yes.
- **Sunday morning.** Nothing merges or switches on between Saturday noon and Sunday 1pm. The
  frame change (step 3) and the home change (step 4) sit behind `teamFocus`, off by default;
  Nathan turns it on after checking the preview for the ten personas, and can turn it off from
  Hub settings in one tap. This Sunday, the checklist, live follow and `/my/help` never move
  behind More for anyone on AV.
- **Derived teams wobble.** A Training tab edit can add or drop AV or Creative membership on the
  next pull. That only changes focus, never permission, and "Show everything" or More always
  reach the page.
- **Under 18s.** Teen youth creators gain the Academy and a bell, nothing else. No team role
  ever reaches `minors.*`, the directory or contact details; guardians and the under-18 hold
  stay in `minors.ts` and `safetyOf`.
- **Game layer.** XP and badges stay per person. Teams never produce a team leaderboard or a
  "your team did X" comparison.

## Open questions for Nathan (each with a default)

1. **Is Social its own team, or part of Creative?** Default: its own team, because posters and
   photographers are often different people; today's Creative lead becomes lead of both.
2. **May a team lead add or remove members of their own team?** Default: no, admins only for
   now (as grants are today); revisit once the Roles screen is in use.
3. **Should the Creative lead get `shoots.manage` (post shoots directly) and the off-rota
   Creative lead get `shoots.read`?** Default: yes to both, as a separate row change after the
   migration.
4. **Should an AV lead exist, and get anything?** Default: the level exists so it can be shown,
   but it adds no capability (no `rota.read`, no live calling) until you name one.
5. **Social desk for AV-only volunteers: lock or focus?** Default: focus first (step 3), then
   lock (`social.read` to Social and Creative only) once the seed is checked, since drafts carry
   people's pictures.
6. **Derived window.** Default: 26 weeks of slots back plus anything ahead, and any Training or
   Trained mark, count as membership.
