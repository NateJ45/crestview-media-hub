# Creative split: two team hubs inside one Media hub (plan)

Status: **every question answered 2026-12-06 (see "Decisions" and "Second round"). Nothing is
built until Nathan says go on the build.** Written from `main` at `ef9608ad` and the rota script as
committed in `crestview-church/AV Rota` at `1f179c9`. No Sheet cells, script properties or
triggers were read or changed, and no email was sent.

Nathan's words: "it's the same hub for media and can cross over for stuff but they should be
separate hubs and dashboards and emails and rotas etc."

This builds on two plans and does not repeat them:

- `docs/TEAMS-PLAN.md`: teams (`av`, `creative`, `youth`, `worship`), levels, nav focus, home
  modules, and since 2026-12-05 the team workspaces (`workspaceTeams`, `currentTeam`,
  `workspaceFor`).
- `docs/TEAM-AUDIENCES-PLAN.md`: Roster S "Creative rota", the script's `onAnyRota_` /
  `onAvRota_`, Photo and Video pick lists, capabilities by team (`av:member`).

And on one fix in progress in another session: **a person with Creative rota = Yes gets a
Training tab row**, so `setTraining` stops answering `not_found` for Photo and Video. That is
step 0 below. It keeps Photo training working until the Creative rota moves into the hub.

## The problem in one paragraph

The team member's side of the hub is already split (two workspaces, Creative courses, a shoot
board, a social desk). Everything a **leader** touches is still one AV desk. "Coordinator" is a
global rank above volunteer, decided by Setup C10, and every rota-shaped capability
(`rota.read`, `rota.edit`, `roster.edit`, `health.read`, training sign-off) belongs to that
rank only. The Creative lead is a team role with `shoots.manage` and the social desk, and
nothing else: they cannot see the Photo and Video rota, put someone on it, add someone to the
Creative rota, or sign off Photo training. "On rota" in the Sheet, the script and `locals.onRota`
still means the AV rota; the Creative rota is a Yes column bolted beside it (Roster S), so
Creative people fall through every place written before 2026-12-03, which is how today's
Training-row gap happened. And every email Creative people get is an AV email with a Photo or
Video line in it.

## Decisions (Nathan, 2026-12-06)

His words, then what they mean here.

1. "Move all into hub." **The whole Creative rota moves into the hub**: membership, Photo and
   Video Sundays, training marks. The Sheet goes back to being the AV rota only.
2. "Creative leads are equivalent of AV leads but for creative jobs."
3. "You can be a leader of either or both and have full permissions for either or both so
   someone who is only av doesn't get bigger down by creative stuff or other future teams but if
   aember of both teams can switch between." (Read as "bogged down" and "a member".) **Leadership is per team** ("The leader model"
   below): full leader powers for each team you lead, nothing of a team you do not lead, built
   so a future team needs no new model.
4. "We are trying to move as much to hub native as possible, explore options for non sheet
   emails and things it currently is doing." **New section, "Moving off the Sheet script"**:
   options, not a decision.
5. "Only when there is a shoot which won't be every week." **A Creative weekly email goes only
   in a week with a shoot.**
6. "Not needed." **No monthly summary for Creative leads.**
7. "One per team." **One Leaders chat room per team.**
8. "Sure." The email name is **"Crestview Media, Creative team"**.
9. "Yes." **Social is on the Creative home and the Creative Today.**
10. "See above." **Creative Sundays leave Google Calendar invites for the hub's calendar
    feed**; invites as a whole are in the Q4 review.
11. "Yes." **The Media head gets Creative leader alerts when they are a Creative lead.** (This
    replaces the old "never email the Media head about the rota" rule for Creative leader
    alerts only; the repo's CLAUDE.md changes with the build that sends them.)
12. "Yes." **Enquiries go to a team by the jobs picked; "Not sure yet" goes to both.**

## The model: one shell, team hubs inside it

**The rule: every rota-shaped thing names its team.** A function, table, email, queue row,
chat room or page that is about Sundays, cover, training or leading takes a `team`. One that
takes none is AV by accident, and that is the bug class this plan removes.

| Layer                                         | Shared by every team (the Media hub)                          | Each team's own                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Sign-in, accounts, capability map             | One sign-in, one `accessFor`, one `CAPABILITIES`              | Team-scoped leader capabilities (below)                                                             |
| Frame                                         | One switcher, one sidebar and phone bar (`focusNav`)          | Team workspace (built) and a Leaders workspace per team you lead (new)                              |
| Team home (dashboard)                         | The home module system (`src/lib/home`)                       | AV: next Sunday station. Creative: next slot, shoots to claim, posts due, videos to review, kit out |
| Leaders' desk (`/admin`)                      | Admin-only pages (Hub settings, switches, Roles, logs)        | Today and Needs you, Schedule, roster, sign-offs, health, cover asks                                |
| Rota                                          | Events rota (team per event, built), the calendar feed        | AV: the Sheet's six service jobs. Creative: Photo and Video Sundays and shoots, in the hub          |
| Membership                                    | `teamsFor`, `team_members`                                    | AV rota (Roster C); Creative rota (hub, from step 5)                                                |
| Training                                      | Academy shell, courses, paths engine, XP                      | AV: Training tab B:E. Creative: hub marks. Each signed off by its own leads                         |
| Emails                                        | One sender, one look                                          | Each team's emails to its own people; leader alerts to that team's leads                            |
| Cover, swaps, "I'll be there"                 | One engine (guarded writes with `expected`, claims, cascades) | Cover lists and asks stay inside the team                                                           |
| Chat                                          | One chat, Everyone room, DMs                                  | Team channel (built) and a Leaders room per team                                                    |
| Media library, releases, galleries, brand kit | Shared, one release rule                                      | none                                                                                                |
| Search, For you, push, tours                  | Shared                                                        | Items carry a team so the workspace can order them                                                  |
| Public site                                   | One landing page, `/creative` already its own                 | Enquiries routed by jobs picked                                                                     |

Crossover stays easy: a person can be on both rotas and switches workspace; a leader can lead
one team or both; an event can need both teams; Requests already route by kind (AV to an
event, photos to a shoot).

## The leader model (decisions 2 and 3)

Today: one global rank, `coordinator`, from Setup C10, above every volunteer, with every
leader capability for everything. The new model:

- **A lead is per team.** Each team has a lead level (`av:lead`, `creative:lead`, and later
  any `<team>:lead`), held as a team role like today's `creative:lead`. The `team_members`
  table refuses `av:lead` today ("coordinators lead AV"); that rule goes. While the Sheet is
  the AV master, **Setup C10 makes a person `av:lead`** (derived, like Training marks make a
  member), so nothing changes for the current AV leaders. Creative leads are set on Roles by an
  admin, as today. A team lead may still add and remove their own team's members
  (TEAMS-PLAN answer 2).
- **Leader capabilities take a team.** The rota-shaped capabilities (`rota.read`, `rota.edit`,
  `roster.edit`, `rota.draft`, `health.read`, `enquiries.read`, `training.edit`,
  `learning.assign`, `newcomers.manage`, `thanks.give`, cover asks, `minors.read` for the
  team's own people) are checked as "lead of this team": one function,
  `mayLead(locals, team)`, beside `can`, and `requireLead(locals, team, url)` beside
  `requireCan`. In `CAPABILITIES` these rows name `lead` instead of `coordinator`, and the
  page or action supplies the team (from the slot, the person's team, the queue row, or the
  Leaders workspace it sits in). Never a role-name compare, as now.
- **You see only the teams you lead.** The Leaders workspace switcher shows "Leaders, AV" and
  "Leaders, Creative" only for the teams a person leads; someone who leads one sees no switch
  and nothing of the other team (no tabs, no queue rows, no Needs you count, no leader emails,
  no Leaders chat room). A lead of both switches, like a member of both teams does today.
  Admins (`ADMIN_EMAILS`) lead every team.
- **Hub-wide pages stay hub-wide.** Content, Hub settings and switches, Roles, logs, Search
  insights and backups are not team pages. Who may open them is answer 15.
- **Words.** "AV leader" and "Creative leader" (`roleLabel`); never "coordinator" on screen
  (unchanged rule). The code name `coordinator` stays as the derived "leads at least one team"
  rank only for the frame (`admin.enter`), never for data.
- **Specs.** A Creative-only lead reading any AV leader page gets the same 404 as anyone else;
  an AV-only lead reading any Creative leader page likewise; `roles.spec.ts` gets a row per
  scoped capability per team; `guest-reach.spec.ts` keeps its lists.

## Audit: where AV is still the default

"Creative-only" means a person whose jobs are Photo or Video only (Roster S = Yes, Roster C
Not on rota). Lines are from `main` at `ef9608ad`; script lines are `modules/*.gs` and
`weekly_email.gs` at `1f179c9`. The slot plumbing is mostly Creative-aware already
(`SLOT_KEYS`, `SLOT_INFO`, `JOBS`, contract 1.7 and 1.10, `slot-warnings.ts`, `arrival.ts`,
`coverFor` with `alsoOpen`). The gaps are who counts as "on the rota", who may lead, and
AV-only fallbacks.

**Who is on the rota**

| Where                                                                                                                                                 | AV default                                                           | What happens to Creative                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `access.ts:34-38, 163-179`; `hooks.server.ts:156`                                                                                                     | `onRota` = Roster C On rota; `creativeRota` only lifts the base role | `locals.onRota` stays false; To-dos (`TodoDesk`) and anything else reading it treat a Creative-only person as off the rota                        |
| `admin-data.ts:54` (`onRota`), `:393`; `email-preview-data.ts:265`                                                                                    | Schedule, draft and preview name lists = Roster C                    | Not in the hub's own name lists; no fill facts, so no slot warnings for them                                                                      |
| `training-paths.ts:413`, `people-profile.ts:172`, `my/learn/paths/+page.server.ts:69`, `for-you.ts:597`, `rota-health.ts:296`, `profiles.ts:529, 536` | Status filter only                                                   | No sign-off queue, no profile rows, no "have been told" line, not current in health, left out of the directory unless they hold a stored team row |
| `site.gs:699, 982` (`site_ensureTraining_`)                                                                                                           | A Training row is made only on "status = On rota"                    | No Training row, so `setTraining` answers `not_found` (today's gap; step 0)                                                                       |
| `site.gs:269, 296`, `weekly_email.gs:532`                                                                                                             | Standby, learning and AV pick lists = Roster C                       | Right for AV jobs; Photo and Video use `site_creativeChoices_`, which does read Roster S                                                          |

**Training**

| Where                                                             | AV default                                                                                                             | What happens to Creative                                                                                                    |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `server/training-paths.ts:308-309`                                | A path sign-off writes the Sheet only for the four AV jobs ("Photo and Video are not on the Sheet's Training tab yet") | A Photo or Video sign-off stays in D1 even now the Sheet has Training G:H (`admin-actions.ts:153` does pass the extra jobs) |
| `admin-info.ts:39-52`, `admin-data.ts:256, 274`                   | `SHEET_TRAINING_JOBS` = four AV jobs                                                                                   | Photo and Video missing from the Trained, Learning and "trained on any job" counts                                          |
| `rota-types.ts:290`, `server/forms.ts:39-44`, `training.gs:13-26` | `trainingUpdate` and the Google training form carry the four AV jobs                                                   | A Creative person cannot tell the leaders what they can do                                                                  |
| `rota-health.ts:41-47, 463`, `public-sunday.ts:132-145`           | The bench is the four AV jobs                                                                                          | No Creative bench                                                                                                           |
| `my/learn/paths/+page.server.ts` (about line 70)                  | Default job `sound`                                                                                                    | A Creative person opens on the Sound path                                                                                   |

**Leading (the deepest default)**

| Where                                                                            | AV default                                                                                                                                                                                            | What happens to Creative                                                                                                                                  |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `access.ts:56-62`, `capabilities.ts:89-106, 142-144`                             | `coordinator` (Setup C10) is a global rank; `rota.read`, `rota.edit`, `roster.edit`, `rota.draft`, `health.read`, `enquiries.read`, `training.edit`, `learning.assign` are coordinator and admin only | The Creative lead cannot see the Photo and Video rota, fill a slot, add someone to the Creative rota, sign off Photo or Video, or read a Creative enquiry |
| `(admin)/admin/+page.server.ts:51-60`, `admin-nav.ts:22-24`, `access.ts:200-202` | Today needs `rota.read`                                                                                                                                                                               | A Creative lead has `admin.enter` but no Today, and lands on `/my/social`                                                                                 |
| `admin-nav.ts` (no `teams` on any tab)                                           | One Leaders desk                                                                                                                                                                                      | Coordinators see AV and Creative work mixed; there is no Creative desk to switch to                                                                       |
| `back-after-all.ts:77`, `server/enquiry-notify.ts:41-52`, `hub-settings.ts:17`   | "The leader" is the first Setup C10 name; enquiries email the coordinators; `creativeLeads` is public wording only                                                                                    | A Creative write is attributed to an AV leader; a Photo or Video enquiry goes to the AV leaders; Creative leads get no alert of any kind                  |

**Rota, cover and swaps**

| Where                                                                                     | AV default                                                               | What happens to Creative                                                                                                    |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `admin-data.ts:207-240`, `staff-data.ts:38, 63`, `slot-offers.ts:122`, `stats.ts:202-206` | Gaps, week totals, open offers and stored stats loop `SERVICE_SLOT_KEYS` | An empty Photo or Video is never open, offered or counted (right for an AV desk by the 1.7 rule, wrong for a Creative desk) |
| `admin-fill.ts:101`, `admin-data.ts:89` (`askableFor`), `cover-cascade.ts:144`            | Candidates need Roster C; `askableFor` passes no `alsoOpen`              | "Ask" and "Ask in turn" on a Photo or Video slot find nobody                                                                |
| `swaps.ts:117, 150`, `capabilities.ts:389`                                                | `swaps.use` is `av:member`; both people need Roster C                    | A Creative holder cannot swap                                                                                               |
| `rota-draft.ts:36-43, 174`, `planning.gs` (no Photo or Video anywhere)                    | The draft helper and the Sheet's Draft Rota are six jobs                 | Photo and Video are never drafted                                                                                           |

**Home, This Sunday and emails**

| Where                                                                          | AV default                                                                                       | What happens to Creative                                                                     |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `my/this-sunday/+page.server.ts`, `team.ts:150-158`, `team-sundays.ts:387-391` | This Sunday needs `live.follow` (`av:member`); the team group knows only the two service columns | A Creative-only holder cannot open This Sunday; a "both services" job sits in neither column |
| `team.ts` (`/my/help` has no `teams`), `capabilities.ts:329`                   | Help is gear help (`gear.read`, AV)                                                              | A Creative person's "Something's wrong?" is about AV kit                                     |
| `email-previews.ts:544-575`, `server/email-api.ts:89`                          | Friday links: checklist, order of service, This Sunday, gear help                                | Every Friday link but "I'll be there" is a page a Creative holder cannot open                |
| `email-previews.ts` (about line 710), `email-preview-data.ts:93`               | Monthly jump links include "Swap a Sunday"; filled counts are AV                                 | A Creative reader is sent to a page they cannot use; their own slots are not counted         |
| `weekly_email.gs:1206, 1266`, `slim_email.gs:143-158`                          | One Wednesday email with a Creative line, "you're on the Media Team", AV figures                 | Creative people get an AV email with their line in it                                        |
| `team-focus.ts:131`                                                            | No team yet = AV                                                                                 | Fine as a default; it is the one place that should keep guessing                             |

## What each team gets of its own

### Workspaces and dashboards

- **Team home.** `/my` already draws home modules per workspace (`workspaceFor`). The Creative
  workspace gets its own module set: next Photo or Video Sunday (with "I'll be there"), shoots
  open to claim, posts due this week and videos waiting for review (decision 9), kit bag items
  you hold, the field card for Sunday. A Creative person with no Sundays (a social poster)
  leads with Social and Shoots, as the phone bar already does.
- **This Sunday for Creative.** Today a Creative-only person cannot open This Sunday. They get
  a "Sunday brief": both services' times, the shot list and spots for the day (shot spots,
  built), the field card, where to upload and by when. No AV checklist, no station tiles.
  "Something's wrong?" for Creative goes to the kit bag and Creative help, not booth gear.
- **Leaders, Creative.** Under the Creative switch:
  - **Today**: Needs you rows for Creative only (cover for Photo or Video, a Creative "can't
    make it", shoots with no one, Photo and Video sign-offs, enquiries that picked Photo or
    Video, videos waiting for review, posts waiting for the preacher's OK).
  - **Schedule**: the Photo and Video grid plus shoots and Creative events on one calendar.
  - **People**: the Creative rota (add, remove, services, limits) and Creative profiles,
    contact details included for their own team.
  - **Academy**: Photo, Video and Social sign-offs, Creative assigned learning.
  - **Insights**: Creative rota health, shoot pipeline counts, social look-back.
- **Leaders, AV** stops showing Creative rows, so each desk is one team's work.
- **Chat**: today's Leaders room becomes the AV Leaders room (history kept); a Creative
  Leaders room is added (decision 7). Both follow `accessForRoom` through `mayLead`. Admins
  are in both.

### Rota (decision 1)

- **Everything Creative moves into the hub** in step 5: who is on the Creative rota, the Photo
  and Video Sundays, the training marks, and a contact record for Creative-only people who
  have no AV Roster row (answer 16; one shared team directory). App-owned D1 tables, archive never delete, audit
  ids only, backed up by themselves (`docs/BACKUPS.md`).
- Why it is safe to do first: the hub already owns the other Creative schedules (shoot board,
  events rota) and the guarded-write engine; two slots a Sunday and a handful of people is the
  smallest first rota for the hub to own, which is the trial `docs/ROTA-MASTER-PLAN.md` asks
  for before the AV rota could ever move; and nothing in the Sheet's draft builder, fairness
  rules or forms knows Photo or Video (`planning.gs` has neither).
- Cover, swaps, "I can't make it", "Ask in turn", "I'll be there" and "I can make it after all"
  stay one engine with a team-aware slot store: AV slots go to the Sheet through `setSlot`,
  Creative slots go to D1 through the same guarded shape (`expected`, one write, a claim).
  Cover lists for a Creative slot list only Creative rota people marked for that job.
- The calendar feed carries Creative Sundays and shoots; Google invites stop for them
  (decision 10).

### Emails

| Email                | AV (as today until "Moving off the Sheet script") | Creative (hub-built)                                                                                |
| -------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Weekly               | Wednesday, AV rota and staff readers              | Only in a week with a shoot (decision 5): the shoot, how to claim, your Sunday slot if you have one |
| Friday reminder      | Their AV jobs                                     | None (answer 14): the slot shows on the home card and in the calendar feed                          |
| Away request         | Quarterly script email                            | None: the hub away screen                                                                           |
| My dates, thank-you  | AV slots                                          | Folded into the shoot-week email and the hub; no separate send                                      |
| Monthly summary      | Setup C10 and C12                                 | None (decision 6)                                                                                   |
| Leader alerts        | AV leads                                          | Creative leads, the Media head included when a lead (decision 11)                                   |
| Try a Sunday enquiry | AV leads when an AV job is picked                 | Creative leads when Photo or Video is picked; "Not sure yet" to both (decision 12)                  |

Every Creative email is named "Crestview Media, Creative team" (decision 8). Creative emails
never go through the Sheet once step 5 is done; how they are sent is the next section.

### Training

- AV keeps the Training tab B:E and its sign-off (`setTraining`, `matrixAfterSignOff`, up only),
  signed off by AV leads.
- Creative marks (Photo, Video, and Social if wanted) are signed off by Creative leads. Step 0
  keeps them in Training G:H so today's sign-off works; step 5 moves them into the hub with
  the same "up only" rule and audit, and G:H freeze.
- The Google training form and `trainingUpdate` stay AV; Creative people tell their leads
  through the hub's training sheet with the Creative jobs.
- Defaults that say `sound` when no job is given take the workspace's first job.

## Moving off the Sheet script (decision 4: options, not a decision)

The script does more than the rota: it is the hub's only way to send email, and it runs 18 to
20 scheduled jobs, Google's limit (`AV Rota/RUNBOOK.md`). Everything it sends goes from
Nathan's Gmail under that account's daily quota (100 a day, RUNBOOK "ownership"). This section
lists what it does, a hub-native home for each, and an order. The AV rota itself (Schedule,
Roster, draft builder, fairness rules, Sunday rows) stays in the Sheet: whether the hub ever
becomes its master is `docs/ROTA-MASTER-PLAN.md`, not this plan.

### How the hub would send email

| Option                                                   | What it needs                                                                                                                                                                                                                                                                                                             | Cost                                                                                                    | For and against                                                                                                                                                                                                               |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Cloudflare Email Sending** (a `send_email` binding) | A sending domain that is a zone in the hub's Cloudflare account (the onboarding picks "a domain from your Cloudflare account"); the Workers Paid plan to send to anyone (the Free plan sends only to verified addresses). Docs: developers.cloudflare.com/email-service (pricing, limits, domains pages, read 2026-12-06) | 3,000 emails a month included on Workers Paid, then $0.35 per 1,000                                     | No key, no new vendor, bounces and complaints suppressed by itself, inside the hub's own account. **Beta**; new accounts start on "a conservative daily quota"; needs the church's DNS (or a sending subdomain) on Cloudflare |
| **B. A mail service by API** (for example Resend)        | An API key as a Worker secret; DNS records for the sending domain at whoever holds it                                                                                                                                                                                                                                     | Resend free: 3,000 a month, 100 a day, 3 domains; Pro $20 a month (resend.com/pricing, read 2026-12-06) | Works if the church's DNS stays where it is; a new vendor and key to own (`docs/OWNERSHIP.md`); the 100-a-day cap is tight on a Wednesday plus sign-ins                                                                       |
| **C. The script as a relay** (`sendTeamMail`)            | One new signed contract action: the hub builds, the script sends                                                                                                                                                                                                                                                          | Free                                                                                                    | Works next week with no DNS change; still Nathan's Gmail and its quota; does not reduce the script, only stops it deciding what to send                                                                                       |

Volume today is small: roughly 30 people on a Wednesday, 10 to 15 on a Friday, a few sign-ins,
alerts and monthly sends, a few hundred a month in all, inside every option's allowance.

**Decided (second round, answer 13): option B.** The church's DNS is at SiteGround, run by an outside agency,
and a CNAME request for `media.<church-domain>` is already open with them through the Media
head (`docs/DOMAIN.md` case B). So the domain will not be a zone in the hub's Cloudflare
account and option A is out for now. A mail service by API (Resend or similar) is the
sender; its SPF and DKIM records go to the agency with that same open DNS request, so the
church's DNS changes once. C stays a stopgap only if the Creative emails are ready before
the records are live. The From address becomes the church's domain, not Nathan's Gmail,
which also fixes the hand-over problem `docs/OWNERSHIP.md` lists (triggers and mail stay with
whoever made them). Option A comes back only if the church's DNS ever moves to Cloudflare.

### Each job and its hub-native home

| What the script does today                                                                  | Hub-native home                                                                                                                                               | When                        |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Sign-in link and code (`sendSignIn`)                                                        | The hub sends it itself: no Roster lookup needed, the hub already decided who may sign in                                                                     | First, once a sender exists |
| Try a Sunday enquiry (`notifyEnquiry`)                                                      | The hub sends to the picked team's leads (decision 12); the retry logic already lives in the hub                                                              | With sign-in                |
| Creative emails (shoot week, leader alerts)                                                 | Hub-built and hub-sent from the start                                                                                                                         | Step 6                      |
| Leader alerts: "can't make it", away clash, new volunteer, training answers, problem report | The hub forms already exist (`FORMS_IN_APP` on); the hub sends the alert to that team's leads                                                                 | After Creative              |
| Wednesday and Friday (slim, hub-built already)                                              | The hub sends them on its own schedule (the realtime Worker's cron, or a scheduled handler); the script's two triggers go                                     | After alerts                |
| Special-service reminder, my dates, December thanks, check-in, quarterly away request       | Hub schedule, hub words; away requests become the hub away screen (`AWAY_HUB` is on)                                                                          | Then                        |
| Monthly leaders' summary and poster PDF                                                     | Summary from the hub's own report; the poster PDF stays in the script longest (it needs a PDF render)                                                         | Late                        |
| Calendar invites and reading "said no"                                                      | The hub's calendar feed (`/cal/<token>.ics`, built) instead of invites; "I can't make it" replaces the "no" reading                                           | Answer 17                   |
| Six Google Forms                                                                            | Hub check-in, training and problem (built), swaps and away (built), Try a Sunday (built); retire each form after a quarter of no use                          | Alongside                   |
| Worship import (reads the planner's Gmail)                                                  | Either stays in the script, or Cloudflare Email Routing: an address on a Cloudflare domain the planner sends or forwards to, read by the Worker (`importDoc`) | Answer 18: stays            |
| Weekly backup                                                                               | The hub's daily backups already cover D1; the Sheet backup stays while the Sheet is the AV master                                                             | Stays                       |
| Draft builder, Sunday rows, special services, Monday housekeeping, the Sheet's views        | Stay: they are the AV rota master                                                                                                                             | Stays                       |

Each move is one PR with its own switch, the script side turned off only after the hub side
has sent correctly for a few weeks, and every test send to Nathan only. Each one frees a
trigger, which the script needs anyway (it is at the limit).

## What stays shared

Sign-in and accounts, the capability map, the frame and switcher, the Academy shell (courses,
paths, drills, XP, Library with "Other teams"), the media library and release rule, galleries,
brand kit, chat (one Leaders room per team), search, For you and push, tours, the events rota,
gear (the kit bag is already Creative-only), Requests, the public site, Hub settings and
switches, backups, and admins (an admin leads every team).

## Sheet contract changes

Revision numbers are a guess at the order; each lands with its hub mirror, both copies of the
contract changed together, `contract` bumped.

| Rev  | Step | Change                                                                                                                                                                                                                                                                                                                                                                      |
| ---- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.12 | 0    | `setRosterField creativeRota` (and `addRosterPerson` with Creative rota) make the Training row, as `status = On rota` already does (the in-progress fix).                                                                                                                                                                                                                   |
| 1.13 | 5    | Script property `CREATIVE_IN_HUB` = `on`: the script stops reading Roster S, Schedule L:M and Training G:H for every email, reminder, invite, digest, thank-you and pick list; `setSlot`, `setTraining` and `setRosterField` for Creative answer `moved`. The snapshot keeps sending L:M and G:H read only for the overlap, then the columns are frozen with a header note. |
| 1.14 | 7+   | One revision per job that leaves the script ("Moving off the Sheet script"): the hub stops asking for `sendSignIn` and `notifyEnquiry`, then each scheduled email is switched off by its own Script property.                                                                                                                                                               |

If the Creative emails are ready before a sender is, a stopgap `sendTeamMail` (`"app"`, one
hub-built email to one address the hub holds, capped per hour and day) comes in its own
revision and goes again once the hub sends.

## Migration order (each its own PR, each shippable alone)

0. **Training row for the Creative rota** (in progress in the starting session). Nathan can
   record Photo training today.
1. **Per-team leaders** (built 2026-12-06, docs/REFERENCE.md "Leaders desks"). `av:lead` (from Setup C10) and `creative:lead`, `mayLead` and
   `requireLead`, the scoped capabilities, the Leaders switcher showing only teams you lead,
   `admin-nav.ts` tabs with `teams`, queue rows with `team`, AV Today without Creative rows,
   a Leaders chat room per team. Nothing changes for an AV-only leader except that Creative
   rows leave their desk.
2. **The Creative leaders' desk** (built 2026-12-06, docs/REFERENCE.md "Creative leaders' desk"), still on today's data (Sheet L:M and G:H): Creative
   Schedule, Creative rota on People, Photo and Video sign-off (fixing
   `server/training-paths.ts:308`), cover asks that find Creative people (`askableFor` with
   `alsoOpen`, candidates from the Creative rota), Creative health.
3. **Creative home and Sunday brief** (built 2026-12-06, docs/REFERENCE.md "Creative home and Sunday brief"), social on the home and Today, For you and push items
   tagged by team, Creative help.
4. **A sender** (option B, answer 13; hub half built 2026-12-06, all off: docs/REFERENCE.md "Hub mail", docs/SWITCH.md "Hub mail"). Nathan makes the mail service account and puts its key
   straight into a Worker secret (never chat); the SPF and DKIM records ride with the open DNS
   request to the agency. Then sign-in and enquiry emails move to the hub, enquiries routed by
   team. Until the records are live, nothing in steps 1 to 3 waits on this.
5. **The Creative rota moves into the hub** (built 2026-12-06, dark: Worker secret and Script property `CREATIVE_IN_HUB` both off until Nathan's yes, switched on 2026-12-08; contract 1.15 instead of 1.13, docs/REFERENCE.md "Creative rota in the hub", docs/SWITCH.md "Creative rota in the hub"). App-owned tables for Creative membership, the
   contact record, Photo and Video Sundays and training marks; a one-off import from the
   snapshot; the hub becomes the only writer; contract 1.13; an overlap in which the pull
   compares the Sheet's frozen columns with D1 and shows any difference on the Creative Today;
   the calendar feed carries Creative Sundays.
6. **Creative emails from the hub** (built 2026-12-06, off: Worker secret `CREATIVE_EMAILS`, docs/REFERENCE.md "Creative emails", docs/SWITCH.md "Creative emails"): shoot-week email and Creative leader
   alerts. Previews on `/admin/emails` first; test sends to Nathan only.
7. **The rest of "Moving off the Sheet script"**, one job at a time. Built so far (2026-12-06,
   off): the Friday reminder to job holders (`MAIL_FRIDAY`). Not built: the leader alerts (the
   Sheet actions email by themselves, or the Join form does), Wednesday (the snapshot lacks
   Roster D), standby and learning notes and the later emails (no hub words, or a PDF). Reasons
   in docs/SWITCH.md "Still sent by the script".
8. **Clean-up** (built 2026-12-06, `src/lib/server/creative-cleanup.spec.ts`). Remove AV defaults
   (`sound` fallbacks, `SERVICE_SLOT_KEYS` used as "all jobs", `onRota` readers), and add a spec
   per area that runs its main function for a Creative-only person and expects Creative output.
   Also the cutover gap: with `CREATIVE_IN_HUB` on, a Creative-only person's check-in and training
   answers stay in the hub for the Creative leads (`creative-forms.ts`, migration 0186; docs/REFERENCE.md
   "Creative rota in the hub"). Where each audit row ended up:

   | Audit row                                                                             | Outcome                                                                                                                                                                                                              |
   | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `access.ts` / `hooks.server.ts` `onRota`, To-dos                                      | Fixed: `Access.onRota` is either rota (search scope); To-dos already used `team.enter`.                                                                                                                              |
   | `admin-data.ts` names, `email-preview-data.ts`                                        | Already fixed for the Creative desk (`creativeRotaNames`); the AV Schedule, Draft and AV email previews keep Roster C on purpose.                                                                                    |
   | `training-paths.ts`, `people-profile.ts`, paths page, `for-you.ts`, health, directory | Sign-off queue, directory and health already fixed (steps 2, 3); the paths page's "have been told" line fixed; AV People keeps the AV rota (Creative People exists); the check-in reminder stays an AV Roster round. |
   | `site.gs` Training rows and pick lists, `weekly_email.gs`                             | Left: the script's side (step 0, contract 1.15 and `overlayCreative` cover it).                                                                                                                                      |
   | Sign-off writes the Sheet only for AV                                                 | Already fixed (step 2).                                                                                                                                                                                              |
   | `SHEET_TRAINING_JOBS` counts                                                          | Fixed on the church staff overview (both rotas, Photo and Video); the AV Today and the stored daily stats keep the AV four on purpose (a desk's own counts; the stored series keeps its meaning).                    |
   | `trainingUpdate` with four AV jobs                                                    | Fixed while `CREATIVE_IN_HUB` is on (Photo and Video, kept in the hub); off, unchanged (the script takes four jobs).                                                                                                 |
   | Rota health and public bench                                                          | Creative bench already on Creative health (step 2); the public "This Sunday" card stays about AV jobs.                                                                                                               |
   | Default job `sound`                                                                   | Already fixed on the paths page (step 3); the Creative home's "Next up" now offers only Photo and Video paths (`nextStepFrom` `prefer`).                                                                             |
   | Leading rows (`coordinator` rank, Today, desk, enquiries, alerts)                     | Already fixed (steps 1, 2, 4, 6). Left: "I can make it after all" writes as the first Setup C10 name (the Sheet needs one; the audit keeps the person).                                                              |
   | `SERVICE_SLOT_KEYS` loops (staff weeks, offers, stats)                                | Left on purpose (the 1.7 rule: an empty Photo or Video is not a gap there); the Creative desk counts its own gaps (step 2).                                                                                          |
   | Cover candidates, `askableFor`, cascade, swaps                                        | Already fixed (step 2).                                                                                                                                                                                              |
   | Draft helper and the Sheet's Draft Rota                                               | Left: both are AV; the Creative rota is filled on its own Schedule.                                                                                                                                                  |
   | This Sunday, help, Friday links, monthly links                                        | Already fixed (steps 3, 7, decision 14); the brief now lists services earliest first with service and job icons. Monthly AV figures stay the script's.                                                               |
   | `team-focus.ts` no team = AV                                                          | Kept by design.                                                                                                                                                                                                      |

Steps 1 to 3 move no data. Step 5 is the only step that moves rota data, and the Sheet's copy
stays until Nathan says the hub's has been right.

## Second round (Nathan, 2026-12-06)

Nathan's answers to the six questions left after the first round, in his words, numbered on
from the first round: "1. dns is on sitegrounds i believe and currently controlled by an
external agency who we'd need to ask to set up any new entries. 2. no 3. default 4. team
directory can still be all together with filters and sort 5. default 6. default"

13. **Sender and domain: option B** (a mail service by API). The church's DNS is at SiteGround
    (Nathan believes), run by an outside agency, and any new record means asking them. A CNAME
    request for `media.<church-domain>` is already open with them through the Media head, so
    the SPF and DKIM records go in that same request. See "How the hub would send email".
14. **No Friday reminder for a Creative Sunday slot.** Creative people get the shoot-week email
    only (decision 5); their Sunday slot shows in the hub, the home card and the calendar feed.
15. **Hub-wide pages (default):** every team lead keeps the hub-wide pages AV leads have today
    (so no AV leader loses anything), with the enquiry board, news and under-18 detail filtered
    to their own team's people; Hub settings, switches and Roles stay admin only.
16. **One team directory for everyone**, with filters and sort (team, job), not a directory per
    team. Behind it, a Creative-only person with no AV Roster row gets a hub contact record
    (rota name, full name, email; never a phone unless they share it); the directory's sharing
    switches decide what other members see, as now, and their leads and admins see the rest.
    The AV Roster stays the record for AV people until the AV rota moves.
17. **Calendar invites:** Creative leaves Google invites in step 5; AV keeps them until its
    Wednesday and Friday emails move to the hub.
18. **Worship import:** stays in the script (reading the planner's Gmail). Cloudflare Email
    Routing would need a domain in the hub's Cloudflare account, which answer 13 rules out.

Nothing is still open. Two things wait on Nathan's hand rather than his word: go on the build,
and making the mail service account (step 4).
