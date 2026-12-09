# Teams and levels: plan

Status: approved and building (2026-12-02). Nathan answered the open questions (see "Answers"
at the end); the plan below is written to those answers. Steps 1 to 6 are built behind the hub
setting `teamFocus` (off live); step 7 waits for Nathan to check the Creative seed and the
preview. "Build order" marks each step as it merges.

Emails and rota audiences per team (the script side, sign-in emails, Photo and Video pick
lists) are planned separately in `docs/TEAM-AUDIENCES-PLAN.md` (approved 2026-12-03). The
next step, separate AV and Creative leaders' desks, rotas, emails and training, is
`docs/CREATIVE-SPLIT-PLAN.md` (draft, 2026-12-06).

## The idea in one paragraph

Today the hub has one team workspace for every volunteer, one worship workspace, and seven
one-off grants (Editor, Church staff, Worship team, Worship leader, Creative lead, Youth creator,
Youth approver). A photo volunteer, a social poster and a sound volunteer all see the same
sidebar, led by the AV schedule. This plan gives the hub **teams** (AV, Creative, Youth social,
Worship; Creative covers photo, video and social), each with two **levels** (member and lead;
AV's leads are the coordinators), and splits two questions that are mixed up today:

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

| Team         | Member comes from                                                                                                                                                            | Lead comes from                                 | Course team                  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------- |
| AV           | Derived: Training tab `Training` or `Trained` in Sound, ProPresenter, Stream or Camera, or an AV slot in the last 26 weeks or ahead                                          | None stored: the coordinators are AV's leads    | `tech`                       |
| Creative     | Derived: Training tab Photo or Video, or a Photo or Video slot in the last 26 weeks or ahead; plus stored rows (social posters, seeded once from the social desk's own rows) | Stored; today's `creativeLead` grant moves here | `creative` (social-\* too)   |
| Youth social | Stored; today's `youthCreator` grant                                                                                                                                         | Stored; today's `youthApprover` grant           | `creative` (youth-social-\*) |
| Worship      | Stored; today's `worship` grant                                                                                                                                              | Stored; today's `worshipLead` grant             | `worship`                    |

Social is part of Creative (Nathan, 2026-12-02): the social desk, shoots and photo and video
are one team, and the Creative lead leads all of it. AV has no lead level that does anything:
the coordinators are AV's leads, so there is no `av:lead` role and the table refuses one.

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
  id, subject, kind ('rota' | 'email'), team ('av'|'creative'|'youth'|'worship'),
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
(`'creative:member'`, `'creative:lead'`, `'av:member'` and so on). `AnyRole` grows by those
seven strings (`av:member`, `creative:member`, `creative:lead`, `youth:member`, `youth:lead`,
`worship:member`, `worship:lead`). `CAPABILITIES` stays the only place that says who may do what; a row that should be
team-scoped lists the team role instead of a broad one. `can()` does not change.

**Old grants keep working** through a translation in `accessFor` during the change, then a data
migration:

| Old grant          | Becomes          | Capabilities on day one              |
| ------------------ | ---------------- | ------------------------------------ |
| `worship`          | `worship:member` | exactly today's `worship` rows       |
| `worshipLead`      | `worship:lead`   | exactly today's `worshipLead` rows   |
| `creativeLead`     | `creative:lead`  | exactly today's `creativeLead` rows  |
| `youthCreator`     | `youth:member`   | exactly today's `youthCreator` rows  |
| `youthApprover`    | `youth:lead`     | exactly today's `youthApprover` rows |
| `editor`, `viewer` | stay grants      | unchanged                            |

The rule for the swap: in `CAPABILITIES`, each old grant string gets its new team role beside
it, one for one, in the same commit that makes `accessFor` hand out the new strings (step 1);
the old strings come out of the map in step 6, once the rows have moved. A spec
(`teams.spec.ts`) walks every capability and asserts that, for every old grant, the set of
capabilities before and after is identical. That is the "no loss, no surprise gain" proof. New
powers for a level (for example `shoots.manage` for `creative:lead`) come later, one row at a
time, each on Nathan's yes and each with its `roles.spec.ts` row.

The youth switch keeps its meaning: `youth:*` rows exist in the table whatever the switch says,
but `rolesOf` drops them while the hub setting "Youth account" is off, the same way
`YOUTH_GRANT_ROLES` work today.

## Permission changes the teams allow (each one stricter or equal, never looser)

Each is its own row change with tests. None ships in step 1. Two are decided and come right
after the grant migration (step 6): `shoots.manage` for `creative:lead`, and `shoots.read` for
the off-rota Creative lead (through `creative:lead`). The stricter ones are step 7.

| Capability                       | Today                                                                    | Proposed                                                 | Why                                                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `social.read`                    | `creative:member`, `creative:lead`, coordinators, admins (built, step 7) | `creative:member`, coordinators, admins                  | Narrows who sees drafts with people's pictures. Stricter. Built 2026-12-02; Nathan waived the seed check (the live seed was empty). |
| `social.manage`                  | coordinators, admins, Creative lead                                      | `creative:lead`, coordinators, admins                    | Same people on day one (Creative lead migrates to `creative:lead`).                                                                 |
| `social.youth.make`              | youth grants, coordinators, admins                                       | `youth:member`, `youth:lead`, coordinators, admins       | One for one.                                                                                                                        |
| `social.youth.approve`           | `youthApprover`, admins                                                  | `youth:lead`, admins                                     | One for one.                                                                                                                        |
| `shoots.read`                    | `creative:member`, `creative:lead`, coordinators, admins (built, step 7) | `creative:member`, `creative:lead`, coordinators, admins | Stricter for AV-only volunteers (step 7); the off-rota Creative lead already has it.                                                |
| `shoots.manage`                  | coordinators, admins, `creative:lead` (built, step 5)                    | add `creative:lead`                                      | Answer 3: the Creative lead posts shoots directly. Done.                                                                            |
| `worship.news`, `worship.guides` | `worshipLead`, coordinators, admins, editors                             | `worship:lead`, coordinators, admins, editors            | One for one. The item checks in `worship-access.ts` stay.                                                                           |
| `notices.read`, `tours.use`      | Creative and youth roles added (built, step 5)                           | add `creative:member`, `youth:member` and the leads      | A guest with a team gets their own bell and tours. Each notice kind still checks its own capability.                                |
| `teams.lead` (new)               | nobody                                                                   | `creative:lead`, `youth:lead`, `worship:lead`, admins    | Answer 2: a lead adds and removes members of their own team only (see "Team leads").                                                |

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
3. Creative with no Sundays (a social poster: a stored Creative row, no Photo or Video slot or
   Training mark): Social, Shoots, Academy.
4. Youth social only: Youth social, Academy, For you.
5. Two teams or more: the first team's two places, then Academy; the second team's places sit at
   the top of More.

The sidebar keeps its three sections (Schedule, Academy, Team); team-focused items just appear
or move to More. No second menu and no pill strip: one navigation stays one navigation
(`docs/REDESIGN.md`).

**Changed 2026-12-05 (Nathan):** the line here used to add "no per-team switcher in the frame".
People on two teams, and leaders, were reading one long list, so AV Team and Creative are now
each a workspace in the existing switcher beside Worship and Leaders, and the frame shows one
team's places at a time (rule 5 above no longer applies to them: the second team is a switch
away, not at the top of More). Home, the Library and Team news follow the same choice.
DESIGN.md "Team workspaces" has the rules.

**Home (`/my`)** grows into the home base described in its own section below: modules chosen
and ordered by the person's teams. A person with no Sundays and no AV team never sees "No
Sundays for you just yet". The worship workspace (`/worship-team`) is already team focused and stays
as it is. `landingFor` sends a guest whose only team is a stored Creative row (a social poster) to `/my/social`, as today.

**Academy**: levels and teams suggest, never gate. "My jobs" and the Home "Start here" pick
courses whose `CourseTeam` matches a team the person is in; Library still lists every course
the person may open (`courseVisibleTo` unchanged). The guest allow list in the team layout opens
the Academy pages to `creative:*` and `youth:*` guests as well as worship guests.

**Coordinator area**: unchanged for coordinators and admins. A `creative:lead`, `worship:lead` or `youth:lead`
who enters `/admin` (today through `admin.enter`) keeps seeing only the tabs their capabilities
allow; the Content destination already hides the rest.

UI references (local catalogue, `03 Projects/_UI-Reference`): Height's team dialog (a team is
visible to "all workspace members" or private) is the pattern for focus versus lock; Attio's
invite step (a role picker per person) is the pattern for the Roles screen; Notion's and
Height's sidebars show workspace items with personal ordering, which is what "Other teams" in
More borrows. Patterns only, no copy of any one product.

## Home base (`/my`)

Nathan's aim (2026-12-02): My Sundays grows into a home for the whole hub that people want to
open every week, that keeps them up to date on the team, and that invites them, gently, to try
something new. The reference is the archived West Chester Preschool Family Hub
(`archive/wcp-website/site/docs/FAMILY_HUB.md`): a greeting hero, live widgets that degrade to a
calm empty state, a leader's note that shows once, a "what we've raised together" band, "new
since your last visit" and the bell. We take those ideas, not its look or code.

### Modules

Every module is a headed `Card` on the dashboard grid (`.dash`), one lead element per screen,
built from the components we have. A module with nothing to say is not drawn (no empty boxes on
home). Order comes from the persona table below; the person's teams decide which modules exist.

| #   | Module                          | Shows                                                                                                                                                                                                                                           | Reads (existing)                                                                                                                                   | New                                                                                                              | Who edits                                                        |
| --- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | Greeting                        | Time-of-day hello and first name, one line of where things stand ("You're on Sound this Sunday, 9:30" or "Nothing on for you this week"), the rail's sync state stays in the rail                                                               | `locals.rota`, the person's services (as `/my` today), `service-day.ts`                                                                            | Nothing                                                                                                          | Code                                                             |
| 2   | Your next Sunday and what to do | The next Sunday's job, time, room, "I'll be there", the checklist and This Sunday links; on Sunday morning it becomes the This Sunday shortcut                                                                                                  | `confirmations`, `isConfirmed`, checklists, `arrivals` (when on)                                                                                   | Nothing (today's cards, regrouped)                                                                               | Code                                                             |
| 3   | Pick up where you left off      | One calm card: resume the last unfinished lesson, lesson check, final exam, drill or trainer, then one or two next suggestions (details below)                                                                                                  | `course_progress`, `course_attempts`, `course_draws`, `practice_results`, `training_progress`, path steps (`training-paths.ts`), `xp.ts`           | `home_marks` row `resume` (below)                                                                                | Code                                                             |
| 4   | A note from the coordinators    | A short note that shows once per version, then folds to a one-line "Read the note again"                                                                                                                                                        | `documents`                                                                                                                                        | `documents` kind `note` (one row, version stamp); `home_marks` `note`                                            | Coordinators (`news.edit`), via the content registry             |
| 5   | New since your last visit       | Up to five lines: new news, a new recap, new guides or courses, new team members (first names), new shoots or posts, each linking on; "All caught up" is one quiet line, then hidden next time                                                  | `newsFor`, `lastSeen`, `sunday_recaps`, `wiki_pages`, course documents, `shoots`, `social_posts`, For you sources (`FOR_YOU_SOURCES`)              | `home_marks` `visit` (moves forward only)                                                                        | Code                                                             |
| 6   | Your team this week             | Team-wide news and life, per team: last Sunday's recap (the reader's own part plus team words), new people welcomed by first name, posts that went out this week (title and a cleared picture), photos cleared for public use, shoots coming up | `newsCard`, recap (`recap.own`), `newcomer_welcome`, `social_posts` (Posted), `media` via `isPublicReady`, `shoots`                                | Nothing                                                                                                          | Code; news by `news.edit`                                        |
| 7   | What we did together            | A band of team counts for the month (Sundays covered, posts out, lessons finished, shoots done): counts only, never who, never a ranking                                                                                                        | `daily_stats`, services, `social_posts`, `course_progress` counts                                                                                  | Nothing                                                                                                          | Code                                                             |
| 8   | Try something new               | At most one invitation (two on desktop) for a job or team the person is not on, where the team is short (details below)                                                                                                                         | Job wording (`documents` kind `job`: what it is, time, need, why, learn), open slots in the next 8 weeks (`SERVICE_SLOT_KEYS`), the person's teams | `documents` kind `invite` (team pitches for Social and Creative); `interests` table; `home_marks` `invite:<key>` | Coordinators: job wording (`pages.edit`), invites (`pages.edit`) |
| 9   | Something's wrong?              | Today's help card, for AV people                                                                                                                                                                                                                | panic cards                                                                                                                                        | Nothing                                                                                                          | `panic.edit`                                                     |
| 10  | Get set up                      | As today, until done or "Not now"                                                                                                                                                                                                               | `first_run`                                                                                                                                        | Nothing                                                                                                          | Code                                                             |

**Never cross on home** (all existing hub rules, repeated so the builders keep them):

- Volunteers see first names only, never contact details, away dates, or anything that says
  who is under 18. New people are welcomed only if they appear in the team directory
  (`team.directory`, not hidden); pictures only if `isPublicReady` (which holds the under-18
  hold), and posts show no maker.
- No leaderboard, ranking, comparison or "who did most". Team counts only.
- Nothing red for what someone has not done. "Not yet" is neutral. No streaks, countdowns or
  expiries on anything about learning.
- During a live run (`currentRun` in `server/live.ts`) home shows only modules 1, 2 and 9: no
  invitation, no resume card, no note.
- The tours off switch also stops invitations and the note's first-visit fold-out (the note
  stays readable, folded).
- One overlay at a time: the note is a card on the page, never a modal over it.

### Pick up where you left off (module 3)

One card near the top. Two parts:

1. **Resume.** The last thing the person had open and did not finish: a lesson, a lesson check,
   a final exam they started (an unused `course_draws` row), a practice drill, or a trainer
   (`/my/learn/desk`, `/slides`, `/stream`). `course_progress` records only finished lessons,
   so we need a small marker: a `home_marks` row with key `resume` holding the kind and the
   reference (for example `lesson:sound-basics/2`), written by a small signed-in `POST
/my/learn/mark` from the page's `onMount` (the same shape as `/tours/mark`, `requireCan`,
   person from `personKey(locals)`), never by a GET load and never in localStorage. The card
   shows it only while the thing is unfinished, checked against the progress tables on load.
2. **Next.** One or two suggestions, in this order, from the person's teams, jobs and level:
   the next step in their job path, the next lesson or course level in a course they started, a
   drill for one of their jobs, a course for a job they said "I'm interested" in (module 8).
   Worded as offers ("Next in your path: Mic check"), never "You haven't...".

Hidden when there is nothing to resume and nothing to suggest, and during a live run. No
countdown, no expiry, no XP shown as a loss. Worship-only readers get worship courses only, as
`courseVisibleTo` already says.

### Try something new (module 8)

An invitation to a job or team the person is not on yet:

- **Chosen** only from jobs and teams where the team is short: a job with open slots in the
  next 8 weeks (counts only), or a team a coordinator marked "Looking for people" on its invite
  document. Never a job the person already does (team membership or Training tab), never a
  youth team, never Worship (a different ministry; ask the worship leader instead).
- **Words** come from content, not code: job wording (`documents` kind `job`: what it is, the
  honest time ask, the need, why it helps, what you learn) for AV, Photo and Video; a new
  `documents` kind `invite` for teams with no job (Social), with a code default for each.
  Confidence lines are part of those words ("Someone sits beside you the first two times", "No
  experience needed") and live values as tokens ("You'd help fill {openSundays} open Sundays").
- **One press** says "I'm interested". The training request form (`trainingUpdate`) is dormant
  behind `FORMS_IN_APP` and enquiries are for people outside the team, so this is a new calm
  flow: an `interests` row (app-owned: person, job or team, `at`, `withdrawn_at`; one live row
  per person and key; nothing deleted, nothing emailed, nothing to the Sheet). It adds a "Needs
  you" row on `/admin` (`src/lib/admin-queue.ts`): "Sam would like to try Photo". The person
  sees "Thanks, a coordinator will be in touch" and can take it back.
- **Calm**: at most one card on a phone, two on desktop; "Not now" hides that invitation for 12
  weeks (`home_marks` `invite:<key>`); never during a live run; the tours off switch stops all
  of them; never shown in the first two weeks of someone's first Sunday (`newcomer_welcome`).

### What is new, in one list

- `home_marks` (app-owned): `person`, `key` (`visit`, `note`, `resume`, `invite:<key>`), `value`,
  `at`. Rows only move forward or are replaced for the same key; person is always
  `personKey(locals)`.
- `interests` (app-owned), as above, read by `admin-queue.ts` and `/admin/people/<name>`.
- `documents` kinds `note` and `invite`, each with a line in `src/lib/content-registry.ts` so
  they appear in All content with `EditThis`, and a code default.
- A `src/lib/home/` folder: one pure function per module deciding whether it shows and what it
  says (`modulesFor(person, teams, now)`), so the persona previews and tests read the same code.

### Sunday mode (the home on a service day)

On a day with a service the home changes and looks different: the console feel of the team
area (`CueTile` faces, station lamps, the rail's service clock) takes over the top of the page,
and everything about the person's work that morning comes first. Nothing here is new UI: it
puts existing pieces in front.

**Decided only by `src/lib/service-day.ts`.** A new pure function there,
`homePhase(now, services)` returning `none`, `eve`, `arrive`, `during` or `after`, built from
`serviceState`, `currentServiceDay` and `finishedToday`, with its tests beside the others. No
page or module compares a time itself. A live run (`currentRun`) also counts as `during`,
whatever the clock says.

| Phase    | When (from `homePhase`)                                          | Top of home                                                                                                                                                                | Reuses                                                                               |
| -------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `eve`    | The evening before a service day                                 | A calm "Tomorrow" card: your job, arrival time and room, "I'll be there" if not answered, the order once it is in. No other change to home                                 | `confirmations`, `worship_docs` order, job wording                                   |
| `arrive` | Service day, before the person's service starts                  | On duty: your station tile (job, time, room), arrival time, the checklist, "I'm here" (switch on); then the order. Off duty: who's on today by first name, the stream link | `CueTile`, `/my/checklist`, `arrivals` (`imHere`), This Sunday's boards, `watchPill` |
| `during` | A service is on, or a live run is going                          | On duty: "Follow the run" (the live order, current item), panic cards one press away, "I have a problem". Everything else folds away. Off duty: watch the stream, who's on | Live Sunday mode (`live.follow`), `PanicCards` in a sheet, `StatusLamp` (Live)       |
| `after`  | Service day, after the person's last service, until the day ends | Thanks received, your part of the recap when it is made, "Back to the week" (the usual home)                                                                               | `thanksFor`, `sunday_recaps` (`recap.own`)                                           |

**Different for each person on the day:**

- **On duty** (a slot today): their job is front and centre in every phase. Two jobs: the next
  one first.
- **On a team, not on duty**: who's on today by first name only, the stream, the order; no
  checklist, no "I'm here".
- **Creative on duty**: today's shot list (the shoot board's shoot for today, else the job's
  shot list) and the order, so they know when to be where.
- **Social**: posts planned from today's sermon (the desk's cards for today) and sermon clips
  to mark later; nothing to do during the service itself.
- **Coordinator**: gaps and confirmations for today, arrivals (switch on), the live run
  controls (`live.call`), then their own job if they have one. This is the coordinator's
  existing Today destination brought to the home, not a copy: home links into `/admin` and
  `/admin/live` for the work itself.

**Rules on the day**: lamps always carry a word and only live things pulse; "Not here yet" and
"Not yet" are neutral, never red; reduced motion gets fades or nothing; no GSAP (team area).
While on duty, and in every `during` phase, home shows no Academy card, no "Try something
new", no coordinators' note fold-out and no "New since" list; the tour engine already holds
every prompt during a live run. "How was it?" stays a coordinator tool for newcomers
(`newcomers.manage`): volunteers get no survey after a Sunday.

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
hold `rota.read`; admins change any team.

### Team leads (answer 2)

A team lead (`creative:lead`, `youth:lead`, `worship:lead`; capability `teams.lead`) may add
and remove **members** of their own team, and only their own team: never a lead, never another
team, never a grant. The server re-checks the team on every action (`requireCan` plus "is this
person a lead of this team", in `team-members.ts`), every change is audited, and removing
archives the row (nothing is deleted). Adding a member gives exactly what that team's member
level already gives, nothing more. A lead's screen shows names and the team only: never contact
details, away dates, or whether anyone is under 18, beyond what the hub already lets that lead
see. Youth social stays adults-approve: only the Youth social lead (an adult) or an admin adds
youth creators. Derived members (from the Training tab) show read only, as on the Roles screen.

By design, a lead's add picker lists people On rota as first name and last initial with no
under-18 marker: the lead's screens never say who is under 18, and the picker is no exception.
An off-Roster member with no stored name shows as "Team member", never an address, and a lead's
rows carry no "Not on the Roster" tag. Admin power in `mayManageTeamMember` is the capability
`roles.manage`; `leadTeamsOf` is the one helper that reads lead teams from team roles (data, not a
role-name permission check).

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
| `/my/shoots`                                                | Creative                        | Lock (stricter, proposed) and focus       | `shoots.read`                        |
| `/my/social` and tabs, `/my/social/[id]`                    | Social, Creative                | Lock (stricter, proposed) and focus       | `social.read`, `social.manage`       |
| `/my/social?account=youth`                                  | Youth social                    | Lock (switch + capability)                | `social.youth.make`                  |
| `/my/gear`, `/my/gear/[id]`, `/my/help`, `/my/problem`      | AV                              | Focus (keep `/my/help` reachable for all) | `gear.read`, `faults.report`         |
| `/my/details`, `/my/settings`                               | Everyone                        | Lock                                      | signed in                            |
| `/welcome`                                                  | Everyone                        | Open                                      | signed in                            |
| `/wiki`, `/wiki/[...slug]`                                  | Everyone (area focus)           | Lock                                      | `guides.read`                        |
| `/wiki/library...`                                          | Everyone                        | Lock (coordinator-only items stay locked) | `library.read`                       |
| `/search`                                                   | Everyone                        | Lock (`visibleUnit` unchanged)            | signed in                            |

### Worship workspace

| Route                                  | Team(s) | Lock or focus | Capability today                |
| -------------------------------------- | ------- | ------------- | ------------------------------- |
| `/worship-team`, `/worship-team/order` | Worship | Lock          | `worship.enter`, `worship.read` |
| `/worship-team/news`                   | Worship | Lock          | `worship.enter`                 |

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
| `/admin/content/social`, `/admin/content/social/clips`                            | Creative        | Lock | `social.manage`, `clips.approve`                                 |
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

### Each persona's home, top to bottom

Numbers are the modules above. Phone shows them in this order in one column; desktop puts the
first two side by side and the rest in the grid. Modules with nothing to say are skipped.

| Person                              | Home (phone order)                                                                                                               | Sunday morning (Sunday mode)                                                                                    | Try something new might offer             |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| AV-only volunteer                   | 1 Greeting, 2 Next Sunday, 3 Pick up (desk trainer, next path step), 5 New since, 6 Team week, 9 Help, 8 Try, 4 Note, 7 Together | On duty: your station tile, arrival time, room, checklist, "I'm here", then follow the run, help one press away | Photo or Video if short; Social           |
| Creative-only (photo)               | 1, 2 (photo Sundays), 6 (shoots coming up, cleared photos first), 3 (photo courses), 5, 8, 4, 7                                  | On duty: today's shot list and the order (when to be where); off duty: who's on, watch the stream               | Social; Camera if short                   |
| Social-only poster                  | 1 ("3 posts on the desk this week"), 6 (posts out, sermon clips waiting, shoots), 3 (social courses), 5, 8, 4, 7                 | Today's posts from the sermon and the desk's "today" column, who's on by first name, watch the stream           | Photo; Video                              |
| AV plus Creative                    | 1, 2 (both jobs), 3, 5, 6 (AV then Creative), 9, 8, 4, 7                                                                         | Today's job front and centre (the one on the rota today), the other team below the fold                         | Social                                    |
| Teen youth creator (switch on)      | 1, youth board summary, 3 (youth social courses), 5 (youth items only), 4                                                        | Unchanged (no youth Sunday duty today); the stream link                                                         | Nothing (no invitations to or from youth) |
| Worship band member, worship leader | `/worship-team` stays their home; it may later take modules 1, 3, 4 and 5 from the same code                                     | `/worship-team` already leads with this Sunday's order; it may take the "during" follow card from the same code | Nothing                                   |
| Church staff                        | `/admin/staff` stays their home                                                                                                  | Unchanged                                                                                                       | Nothing                                   |
| Coordinator                         | 1, 2 if on the rota, "Needs you" (with new `interests` rows), 5, 6, 7, 3                                                         | Gaps, confirmations, arrivals (switch on), live run controls (`live.call`), then their own job if on the rota   | Nothing (they already see everything)     |
| Admin                               | Same as coordinator                                                                                                              | Same as coordinator                                                                                             | Nothing                                   |

## Build order

Each session works on its own files. S is under half a day, M about a day, L two days.

1. **Teams model (M). Built 2026-12-02.** `src/lib/teams.ts` (team ids, levels, `teamsFor`, team roles),
   migration `team_members`, `src/lib/server/team-members.ts` (read, add, archive, audited),
   `rolesOf` third input, `accessFor` translation of old grants, `teams.spec.ts` (every old
   grant's capability set unchanged), the backups list check. No capability row changes, no UI.
   Ships dark: nothing reads team roles yet.
2. **Roles screen and preview (M). Built 2026-12-02.** `/admin/people/roles` Teams section and "What this person
   sees" (reads functions from step 1 and the nav functions as they stand). Files:
   `src/routes/(admin)/admin/people/roles/*`, a `TeamPicker` component, `previewFor` in
   `src/lib/team-preview.ts` (built on `focusNav` from step 3: two frames, "Today (Team focus off)" and
   "With Team focus on", and the persona's home modules in order from step 4a; read only), and the team lead's "Your team"
   (`/admin/people/team`, capability `teams.lead`, answer 2). Needs step 1 merged.
3. **Focus in the frame (L). Built 2026-12-02.** `teams` on nav items in `src/lib/team.ts`, the phone bar
   priority, "Other teams" in More, the "Show everything" setting (`/my/settings`, one small
   table or a `first_run`-style row), behind a hub setting `teamFocus` (off). Files:
   `src/lib/team.ts`, the team layout's nav components, `/my/settings`. Tours: raise the
   version of any tour whose anchor moves to More (`src/lib/tours/data/`); `registry.spec.ts`
   keeps the keys.
4. **Home base (L, three sessions in order).** All behind `teamFocus`, beside step 3
   (different files).
   - 4a **Home frame and team modules (M). Built 2026-12-02.** `src/lib/home/` (`modulesFor`, one file per
     module), `/my` rebuilt from modules 1, 2, 5, 6, 7, 9, 10 using existing reads, plus the
     `home_marks` migration (`visit` only). Files: `src/routes/(team)/my/+page.*`,
     `src/lib/home/*`, `src/lib/server/home-marks.ts`.
   - 4b **Pick up where you left off (S). Built 2026-12-02.** `home_marks` `resume`, `POST /my/learn/mark`, the
     mark call in the lesson, check, exam, drill and trainer pages, module 3 and its tests.
     Files: `src/lib/home/resume.ts`, `src/routes/(team)/my/learn/mark/*`, one `onMount` line
     in each Academy page.
   - 4c **Note and invitations (M). Built 2026-12-02.** `documents` kinds `note` and `invite` in the content
     registry with editors and code defaults, the `interests` migration and
     `src/lib/server/interests.ts`, the "Needs you" row in `admin-queue.ts`, modules 4 and 8.
     Files: `src/lib/home/note.ts`, `src/lib/home/invite.ts`, `content-registry.ts`,
     `admin-queue.ts`, `/admin/content/*` for the two kinds.
   - 4d **Sunday mode (M). Built 2026-12-02.** `homePhase` in `src/lib/service-day.ts` with its tests, the four
     phase blocks in `src/lib/home/sunday/*` reusing `CueTile`, the checklist, `imHere`,
     `live.follow` and `PanicCards`, and the rule that hides modules 3, 4, 5 and 8 on duty.
     Needs 4a. Ship it on a weekday and try it with the preview (a "Show this home as of"
     date and time for coordinators, read only) before the first real Sunday.
5. **Guest reach (S). Built 2026-12-02.** The team layout's allow list opens the Academy, For you and (after
   answer 3) Shoots to `creative:*` and `youth:*` guests; `notices.read` and `tours.use` rows.
   Files: `src/routes/(team)/+layout.server.ts`, `capabilities.ts`, `roles.spec.ts`.
   As built: new capabilities `academy.guest` (worship and Creative roles) and `courses.creative`;
   a teen's Academy opens through `social.youth.make` and only while the youth switch is on;
   `requireAcademy` replaces `guides.read` on the Academy course pages; `courseVisibleTo` filters
   by team (Creative guests: photo, video and social courses, not youth social; teens: youth
   social only; worship unchanged); the Library lists no guide titles without `guides.read`.
   `shoots.read` and `shoots.manage` gained `creative:lead` (and `creativeLead`, so the grant
   equivalence holds). `guest-reach.spec.ts` holds a hand-written table of what every team role
   holds. Permission only, so none of it sits behind `teamFocus`.
6. **Grant migration (S). Built 2026-12-02 (code); the data run is the lead session's.** The five old strings
   are out of every `CAPABILITIES` row (team roles stay); `teams.spec.ts` keeps a frozen copy of the old
   rows (`capabilities.frozen.testutil.ts`) and proves each old grant reaches the same set through
   `accessFor`; the Roles screen offers only Editor and Church staff and points at the Teams card;
   `accessFor` keeps the grant translation for one release (remove it, `GRANT_TEAM_ROLE` and the old
   `GrantRole` strings in the release after the grants are archived). `scripts/teams-migrate.mjs`
   (`grants`, `seed`, `check`; dry run by default, `--apply` writes, `--archive` only after a
   verify) with its pure logic in `scripts/teams-migrate-lib.mjs`, tested in
   `src/lib/server/teams-migrate.spec.ts`. Plan as written: data migration copying live `worship`, `worshipLead`,
   `creativeLead`, `youthCreator`, `youthApprover` grants into `team_members` (source
   `migrated`), old rows archived, the grant picker drops them, the `accessFor` translation
   stays one release as a fallback, then goes. Creative seed: everyone who made, checked or
   posted a social card or claimed a shoot in the last 26 weeks and is not already a derived
   Creative member becomes a stored `creative:member` (source `seed`), listed on the Roles screen for Nathan to check before step 7.
7. **Stricter rows (S each).** `social.read`, `shoots.read`, `social.manage` and the youth rows
   swapped to team roles, one PR each, each with its spec rows. Only after the seed is checked.
   - `social.read` **Built 2026-12-02** (branch `claude/teams-step7-social`): `creative:member`,
     `creative:lead`, coordinators, admins. The Social nav item carries `cap: 'social.read'` (sidebar, phone
     More, Other teams, search screens and index), the home reads, For you and the tour were already
     gated. `teams.spec.ts` keeps the frozen rows and lists `social.read` as narrowed on purpose.
   - `shoots.read` **Built 2026-12-02** (branch `claude/teams-step7-shoots`): `creative:member`,
     `creative:lead`, coordinators, admins. The Shoots nav item carries `cap: 'shoots.read'` (sidebar, phone
     More, Other teams, search screens and index); the home reads, For you and search source were already
     gated. XP for uploaded shoots now keys on `team.enter` (rota name), not `shoots.read`, so narrowing
     the board never lowers XP already earned. A Creative member off the rota can now read the board
     (never claim: `canClaim` needs `team.enter`).

Steps 3 and 4 can run in parallel; 2 and 5 can run in parallel after 1; 4b, 4c and 4d each need
4a merged (they share `home_marks` and `src/lib/home/`). Tours: the My Sundays tour
(`src/lib/tours/data/`) is rewritten for the new home and its `version` raised in 4a. Docs in
the same commits: CLAUDE.md (Roles, One navigation, a short "Home base" rule block), docs/REFERENCE.md
"Accounts" and a new "Home base" section, DESIGN.md (nav focus, home modules), SWITCH.md
(`teamFocus`).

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

## Answers (Nathan, 2026-12-02)

1. Social is part of Creative, not its own team. Teams: AV, Creative (photo, video, social),
   Youth social, Worship. The Creative lead leads all of Creative.
2. Team leads may add and remove members of their own team (only their own, audited, archive
   never delete). It grants nothing beyond the member level; a lead sees no contacts, away dates
   or under-18 detail beyond what the hub already allows. Youth members are added only by the
   Youth social lead or an admin.
3. Yes: `shoots.manage` for `creative:lead`, and `shoots.read` for the off-rota Creative lead,
   as a row change with spec rows after the migration.
4. No AV lead level: the coordinators are AV's leads.
5. Focus first, then lock (step 7).
6. to 8. The defaults below stand.

## Open questions for Nathan (each with a default, kept for the record)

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
6. **"I'm interested": a new calm flow, or wait for the training form?** Default: the new
   `interests` row and a "Needs you" line, no email; the training form stays for later.
7. **Who writes the coordinators' note?** Default: anyone with `news.edit`, shown to everyone
   with a team; one note at a time.
8. **Derived window.** Default: 26 weeks of slots back plus anything ahead, and any Training or
   Trained mark, count as membership.
