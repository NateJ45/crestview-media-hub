# Creative split: two team hubs inside one Media hub (plan)

Status: **draft for Nathan, 2026-12-06. Nothing is built from this until he answers the
questions at the end.** Written from `main` at `ef9608ad` and the rota script as committed in
`crestview-church/AV Rota` at `1f179c9`. No Sheet cells, script properties or triggers were
read or changed, and no email was sent.

Nathan's words: "it's the same hub for media and can cross over for stuff but they should be
separate hubs and dashboards and emails and rotas etc."

This builds on two plans and does not repeat them:

- `docs/TEAMS-PLAN.md`: teams (`av`, `creative`, `youth`, `worship`), levels, nav focus, home
  modules, and since 2026-12-05 the team workspaces (`workspaceTeams`, `currentTeam`,
  `workspaceFor`).
- `docs/TEAM-AUDIENCES-PLAN.md`: Roster S "Creative rota", the script's `onAnyRota_` /
  `onAvRota_`, Photo and Video pick lists, capabilities by team (`av:member`).

And on one fix that is in progress in another session: **a person with Creative rota = Yes
gets a Training tab row**, so `setTraining` stops answering `not_found` for Photo and Video.
That fix is the first step below (step 0); this plan does not redo it.

## The problem in one paragraph

The team member's side of the hub is already split (two workspaces, Creative courses, a shoot
board, a social desk). Everything a **leader** touches is still one AV desk. "Coordinator" is a
global rank above volunteer, decided by Setup C10, and every rota-shaped capability
(`rota.read`, `rota.edit`, `roster.edit`, `health.read`, `training` sign-off) belongs to that
rank only. The Creative lead is a team role with `shoots.manage` and the social desk, and
nothing else: they cannot see the Photo and Video rota, put someone on it, add someone to the
Creative rota, or sign off Photo training. "On rota" in the Sheet, the script and `locals.onRota`
still means the AV rota; the Creative rota is a Yes column bolted beside it (Roster S), so
Creative people fall through every place that was written before 2026-12-03, which is how
today's Training-row gap happened. And every email Creative people get is an AV email with a
Photo or Video line in it.

## The model: one shell, two team hubs

**The rule: every rota-shaped thing names its team.** A function, table, email, queue row or
page that is about Sundays, cover, training or leading takes a `team` (`av` or `creative`).
One that takes none is AV by accident, and that is the bug class this plan removes.

| Layer                                         | Shared by both teams (the Media hub)                                       | Each team's own                                                                                               |
| --------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Sign-in, accounts, capability map             | One sign-in, one `accessFor`, one `CAPABILITIES`                           | Team-scoped capabilities: a leader leads a team, not "the rota"                                               |
| Frame                                         | One switcher, one sidebar and phone bar (`focusNav`)                       | Team workspace (built) **and a team Leaders workspace** (new: Leaders, AV and Leaders, Creative)              |
| Team home (dashboard)                         | The home module system (`src/lib/home`)                                    | AV: next Sunday station. Creative: next slot, shoots to claim, posts due, videos to review, kit out           |
| Leaders' desk (`/admin`)                      | Content, Setup switches, People roles, Insights for the whole hub (admins) | Today and Needs you, Schedule, roster, sign-offs, rota health, cover asks: per team                           |
| Rota                                          | Events rota (team per event, built), calendar feed                         | AV: the Sheet's six service jobs. Creative: Photo and Video Sundays plus shoots (question 1: where)           |
| Membership ("on the rota")                    | `teamsFor`, `team_members`                                                 | AV rota (Roster C) and Creative rota (Roster S), equal words, equal treatment                                 |
| Training                                      | Academy shell, courses, paths engine, XP                                   | AV: Training tab B:E, signed off by AV leaders. Creative: Photo and Video marks, signed off by Creative leads |
| Emails                                        | One sender (the script today), one look                                    | AV emails to the AV rota; Creative emails to the Creative rota; leader alerts to that team's leaders          |
| Cover, swaps, "I'll be there"                 | One engine (`setSlot` guarded writes, claims, cascades)                    | Cover lists and asks stay inside the team                                                                     |
| Chat                                          | One chat, Everyone room, DMs                                               | Team channels (built), and question 7 on leaders' rooms                                                       |
| Media library, releases, galleries, brand kit | Shared, one release rule                                                   | none                                                                                                          |
| Search, For you, push, tours                  | Shared                                                                     | Items tagged by team so the workspace can order them                                                          |
| Public site                                   | One landing page, `/creative` already its own                              | Enquiries routed to the team whose jobs were picked                                                           |

Crossover stays easy: a person can be on both rotas and switches workspace; a leader can lead
one team or both; AV coordinators keep reach into Creative (question 3); an event can need
both teams; Requests already route by kind (AV to an event, photos to a shoot).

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
  workspace gets its own module set instead of the AV set minus a few: next Photo or Video
  Sunday (with "I'll be there"), shoots open to claim, posts due this week (social desk),
  videos waiting for review, kit bag items you hold, the Creative field card for Sunday.
  A Creative person with no Sundays (a social poster) leads with Social and Shoots, as the phone
  bar already does.
- **This Sunday for Creative.** Today a Creative-only person sees the AV board. They get a
  "Sunday brief" instead: both services' times, the shot list and spots for the day (shot spots,
  built), the field card, where to upload and by when. No AV checklist, no station tiles.
- **Leaders, per team.** The Leaders workspace gets the same team switch as the team workspace:
  "Leaders, AV" and "Leaders, Creative" in the one switcher (never a second switcher; DESIGN.md
  "Team workspaces"). `admin-nav.ts` tabs gain `teams` like `NavItem.teams`; a tab with no
  `teams` (Content, Setup switches, Roles) is hub-wide. Under Creative:
  - **Today**: Needs you rows for Creative only (cover for Photo or Video, a Creative "can't make
    it", shoots with no one, sign-offs waiting for Photo or Video, enquiries that picked Photo or
    Video, review videos waiting, posts waiting for the preacher's OK).
  - **Schedule**: the Photo and Video grid plus shoots and Creative events on one calendar.
  - **People**: the Creative rota (add, remove, Creative status, services, limits) and Creative
    profiles.
  - **Academy**: Photo, Video and Social sign-offs, Creative assigned learning.
  - **Insights**: Creative rota health (load per person, open Sundays, bench), shoot pipeline
    counts, social look-back for `social.manage`.
- **AV leaders' Today** stops showing Creative rows (they move under the Creative switch), so
  each desk is one team's work.

### Rota

- Membership: Roster S changes from "Yes or blank" to the same words as C ("On rota", "Not on
  rota", blank), read as "Creative status". Screens say "AV rota" and "Creative rota", never a
  bare "On rota". `locals.onRota` becomes `locals.rotas` (`{ av, creative }`); every reader of
  `onRota` is moved and the old name removed so nothing keeps reading it as "any rota".
- The Creative Sunday rota: Photo and Video, one person each for both services (unchanged
  shape). Where it lives is question 1. The plan's default is that it **moves into the hub**
  (D1, app-owned) in step 5, after the hub side is split, because:
  - the Sheet is "Crestview AV Rota" and its draft builder, fairness rules, Lists tab, forms
    and 20 triggers are all AV (`planning.gs` has no Photo or Video at all);
  - Creative leads are not Sheet users, and the script is at Google's trigger limit;
  - the hub already owns the other Creative schedules (shoot board, events rota) and the
    guarded-write engine (`setSlot`-style `expected`, claims, unique indexes);
  - two slots a Sunday and a handful of people is the smallest possible first rota for the hub
    to own, which is the trial `docs/ROTA-MASTER-PLAN.md` asks for before the AV rota ever moves.
- Cover, swaps, "I can't make it", "Ask in turn", "I'll be there" and "I can make it after all"
  stay one engine with a team-aware slot store: AV slots go to the Sheet through `setSlot`,
  Creative slots go to D1 through the same guarded shape. Cover lists for a Creative slot list
  only Creative rota people marked for that job.

### Emails

| Email                            | AV (unchanged)                      | Creative (new or changed)                                                                     |
| -------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------- |
| Weekly (Wednesday)               | AV rota and staff readers, AV first | Creative rota: your next slot, shoots open this week, posts due. No AV gap counts, no AV line |
| Friday reminder                  | Their AV jobs                       | Their Photo or Video slot, with the Sunday brief link (no AV checklist)                       |
| Quarterly away request           | AV rota                             | Creative rota (or the hub away screen only, question 4)                                       |
| My dates (25th), December thanks | AV slots                            | Creative slots and shoots                                                                     |
| Monthly summary                  | Setup C10 and C12                   | Creative leads: Creative numbers only                                                         |
| "Can't make it", away clash      | AV leaders                          | Creative leads (and AV leaders only if question 3 says so)                                    |
| Try a Sunday enquiry             | AV leaders when an AV job is picked | Creative leads when Photo or Video is picked; "Not sure yet" goes to both                     |
| Sign-in, calendar invites        | Shared                              | Shared (calendar: question 10)                                                                |

Every Creative email is built by the hub (as the short emails already are, `/api/emails`) and
names itself "Crestview Media, Creative team" (question 8). Who receives Creative leader email
is a list the hub holds (question 2), never Setup C10 or C12, and nobody who has asked not to
get rota email.

### Training

- AV keeps the Training tab B:E and its sign-off (`setTraining`, `matrixAfterSignOff`, up only).
- Creative marks (Photo, Video) are signed off by Creative leads. Step 0 keeps them in the
  Training tab (G:H) so today's sign-off works; step 6 moves them into the hub with the rota
  (D1, same "up only" rule, same audit), and the Sheet's G:H freeze as a read-only copy.
- The training form (`trainingUpdate`, the Google Form) asks only the four AV jobs; Creative
  people get the hub's training sheet with Photo, Video and Social instead.
- Learning paths, courses and assigned learning are already per job; the defaults that say
  `sound` when no job is given take the workspace's first job instead.

## What stays shared

Sign-in and accounts, the capability map, the frame and switcher, the Academy shell (courses,
paths, drills, XP, Library with "Other teams"), the media library and release rule, galleries,
brand kit, chat, search, For you and push, tours, the events rota, gear (with the kit bag
already Creative-only), Requests, the public site, Hub settings and switches, backups, and
admins (an admin sees both teams).

## Sheet contract changes

Revision numbers are a guess at the order; each lands with its hub mirror in one pair of PRs,
both copies of the contract changed together, `contract` bumped.

| Rev  | When (step) | Change                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.12 | 0           | `setRosterField creativeRota` (and `addRosterPerson` with Creative rota) make the Training row, as `status = On rota` already does (the in-progress fix). `setTraining` keeps refusing a name with no row.                                                                                                                                                                                                            |
| 1.13 | 1           | Roster S takes `On rota` / `Not on rota` / blank. `Yes` is read as `On rota` for one release, then the one-off `setupCreativeStatus` rewrites the column (Nathan runs it). Snapshot `people[].creativeRota` becomes `creativeStatus`; `checkContract` keeps reading the old boolean.                                                                                                                                  |
| 1.14 | 4           | `notifyEnquiry` takes `team` (`av`, `creative`, `both`) and sends to that team's leaders; the hub sends the Creative leader list it holds (addresses only from Roster rows, never typed). New `sendTeamMail` (`"app"`): one hub-built email to one Roster person or one Creative lead, capped per hour and per day, for Creative weekly, Friday, monthly and leader alerts while the script is still the only sender. |
| 1.15 | 5           | Script property `CREATIVE_IN_HUB` = `on`: the script stops reading Schedule L:M and Training G:H for any email, reminder, invite, digest, thank-you or pick list; `setSlot` for `photo` / `video` answers `moved`. The snapshot still sends L:M for one quarter so the hub can check its copy; then the columns are frozen with a header note.                                                                        |

The script keeps no team model beyond `onAvRota_` / `onAnyRota_`; after 1.15 `onAnyRota_`
only remains where staff readers and sign-in need it.

## Migration order (each its own PR, each shippable alone)

0. **Training row for the Creative rota** (in progress in the starting session). Nathan can
   record Photo training today.
1. **Words and identity, hub only.** `locals.rotas`, Creative status on `/admin/roster` (a
   status choice, not a Yes), "AV rota" and "Creative rota" in every screen, contract 1.13.
   A spec that fails when a new reader of the old `onRota` appears.
2. **Creative leaders get a desk.** Team-scoped capabilities: `mayLeadTeam(locals, team)` in
   one place, `rota.read`, `rota.edit`, `roster.edit`, `training.signoff`, `health.read`,
   `cover.ask` checked with a team; `creative:lead` holds them for `creative`, coordinators for
   `av` (and for `creative` if question 3 says yes). Leaders switch per team, `admin-nav.ts`
   `teams`, queue rows carry `team`, AV Today drops Creative rows. Rows in `roles.spec.ts` and
   `guest-reach.spec.ts` for each scoped capability.
3. **Creative home and Sunday brief.** Home module set for the Creative workspace, the Sunday
   brief, For you and push items tagged by team, the Wednesday "jobs filled" line per team
   (the follow-up TEAM-AUDIENCES-PLAN left open).
4. **Emails split.** Contract 1.14; the hub builds Creative weekly, Friday, monthly and leader
   alerts; the script sends them through `sendTeamMail`; the script's AV emails stop carrying
   the Creative line. Previews only (`/admin/emails`, `sendPreviewToMe`) until Nathan reads them;
   test sends to Nathan only.
5. **The Creative rota moves into the hub** (if question 1 says so). App-owned tables (a
   Creative Sunday per service date, Photo and Video holders, change log), a one-off import
   from the snapshot, the hub becomes the only writer, contract 1.15, one quarter of overlap
   where the pull compares the Sheet's frozen L:M with D1 and shows any difference on the
   Creative Today. Backups pick the new tables up by themselves (`docs/BACKUPS.md`).
6. **Creative training moves into the hub** with the rota; Training G:H freeze.
7. **Clean-up.** Remove AV defaults (job `sound` fallbacks, `SERVICE_SLOT_KEYS` used as "all
   jobs"), and add a spec per area that runs its main function for a Creative-only person and
   expects Creative output.

Steps 1 to 4 change nothing for an AV-only volunteer. Steps 5 and 6 are the only ones that
move data, and both keep the Sheet's copy until Nathan says the hub's has been right for a
quarter.

## Questions for Nathan (each with a default)

1. **Where does the Creative Sunday rota live?** (a) Stay in the AV Sheet (Schedule L:M,
   Training G:H, Roster S), with every email and screen split by team; or (b) move into the hub
   (D1) after steps 1 to 4. **Default: (b)**, for the reasons under "Rota". (a) is less work and
   keeps Google Calendar invites; (b) gives Creative leads a rota they can run without the
   Sheet.
2. **Who are the Creative leads, and what may they do?** **Default:** whoever holds the
   `creative:lead` team role (set on Roles, as today; `creativeLeads` in Hub settings stays the
   public wording only). They get, for Creative only: the Schedule, the Creative rota on the
   Roster, Photo and Video sign-off, Creative health and Needs you, cover asks, and the contact
   details of Creative rota people (needed to chase cover). Never AV data, under-18 detail beyond
   what coordinators see, or anything in Setup.
3. **Do AV coordinators keep full reach into Creative?** **Default: yes**, they lead the Media
   team overall: they can switch to Leaders, Creative and do everything there, but Creative
   rows leave their AV Today and Creative leader emails go to Creative leads only.
4. **Away dates for Creative people:** the script's quarterly email, or the hub away screen
   only? **Default: the hub only** once the Creative rota is in the hub (step 5); until then
   the script email as today.
5. **A Creative weekly email at all, or only the Friday reminder?** **Default: yes, a short
   Creative weekly**, set by Roster D like everyone else, with the shoots and posts in it.
6. **Monthly summary for Creative leads?** **Default: yes**, Creative numbers only.
7. **Chat: one Leaders room or one per team?** **Default: keep one Leaders room** (crossover
   lives there) and let Creative leads into it; no new room.
8. **Email name:** "Crestview Media, Creative team" or something else? **Default: that.**
9. **Social in the Creative hub:** the social desk, review videos and posts due on the Creative
   home and Today. **Default: yes** (Social is part of Creative, TEAMS-PLAN answer 1).
10. **Calendar for Creative Sundays** once they leave the Sheet: Google invites stop and the
    hub's calendar feed carries them. **Default: yes**; invites are AV only from step 5.
11. **Media head and Creative lead emails:** the hub rule is that the Media head gets no rota
    email. Should Creative leader alerts (cover, enquiries, monthly) go to the Media head if they are a
    Creative lead in the hub? **Default: no**, a person on a "no rota email" list is skipped
    even as a Creative lead, until Nathan says otherwise.
12. **Enquiries:** route by the jobs picked, "Not sure yet" to both. **Default: yes.**
