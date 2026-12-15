# Plan: services, jobs and places are data leaders change

**Status: agreed 2026-12-14; all nine steps shipped 2026-12-14.** Each step updates this line when it ships.

## 1. The idea in plain words

Today the rota is built around one shape: every Sunday has exactly two services (Traditional and
Contemporary), the AV Team has six fixed jobs stored as six columns, rooms are a constant, and a
special service borrows one of the two services' job lists. Changing any of that needs a developer.

The church keeps trying new things: a third service, a joint service in another room, an event that
needs one camera or five, a job that is renamed or retired. The hub should let a leader do all of
that in the hub, safely, without touching code, and without losing a single past rota.

The aim is the same as the rota master plan: move one piece at a time, keep Sunday working at every
step, and stop when a step does not earn its place.

## 2. What leaders will be able to do

- **Places:** keep a list of rooms (Main Sanctuary, Middle Sanctuary, Fellowship Hall...), rename or
  retire one. Any service or event can be in any of them, or "somewhere else" typed once.
- **Jobs:** each team keeps its own job list (AV: Stream, Sound, ProPresenter, Camera...; Creative:
  Photo, Video; Worship: the band seats). Add a job, rename it, set how early it arrives, retire it.
  Past rotas keep showing the job as it was.
- **Service types:** a type is the template: name, usual day and time, usual place, livestreamed or
  not, and its jobs with how many of each are needed. Traditional and Contemporary become two types.
  "Christmas Eve" or "Funeral" can be a type that does not repeat.
- **Regular dates:** a type repeats (every week, every other week, the first Sunday of the month).
  The hub creates the dates about a year ahead. A summer time change is "from this date, 10:00".
- **One date is its own:** any date can change its time, place or jobs ("one camera this week",
  "add a second camera"), and is then marked "Changed". Editing a type asks "This date only" or
  "This and every later one", never "all": past rotas are history.
- **One-off services and events:** start from a type, a past one, or blank. Jobs and counts are
  copied, people never are.
- **Open places stay visible:** every date reads like "Sound 1 of 1, Camera 1 of 3", gaps feed
  "Needs you", and a leader can open a place for people to take.
- **Retire, never delete:** a job, type or place that stops being used leaves the pickers and stays
  on every past date. "Bring back" undoes it.

## 3. The model

Patterns borrowed from Planning Center Services (type, plan, needed positions, archived types),
ChurchTools (a template copies jobs and counts; lowering a count never drops a filled place) and
calendar practice (a skipped week is a cancelled row; a moved week keeps its original date). Research
notes and screen references: the session notes of 2026-12-14 (patterns, data models, code map).

**Catalogue (changes rarely; retired, never deleted)**

| Table           | What it holds                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `places`        | name, order, retired                                                                                                                  |
| `jobs`          | team, `key` (permanent, internal), name (the words people see), order, colour, icon, minutes before the start, day-wide flag, retired |
| `service_types` | `key` (permanent), name, usual place, streamed, order, retired                                                                        |
| `type_jobs`     | for a type: which jobs, how many needed                                                                                               |
| `series`        | for a type: weekday, every N weeks, which weeks of the month, from, until                                                             |
| `series_times`  | for a series: service, call and rehearsal times, by team, with a place                                                                |

**Real dates (made from the catalogue, then the truth)**

| Table               | What it holds                                                                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `av_sundays` (kept) | the DAY: date, note, standby, learning, away. Its `service_id` stays the id every stored thing points at                           |
| `occurrences`       | one per service on a day: day id, type, name, time, place, streamed, status (planned, cancelled), which parts were changed by hand |
| `needs`             | for an occurrence: job, how many, job name as it was                                                                               |
| `assignments`       | for an occurrence and job: seat, person, version, who and when                                                                     |

**Two choices that keep the live rota safe**

1. **The day row stays.** About ten stored tables (confirmations, declines, swaps, offers, cover
   requests, cascades, live runs, band services, away) point at `service_id`, which is a Sunday.
   Keeping that id as the day, and hanging occurrences off it, means none of that history moves.
2. **The six old slot keys become permanent ids.** `tradSound` means "Traditional, Sound, seat 1"
   forever, so every stored slot key still resolves. New jobs and seats get keys of the same kind
   (`<type>:<job>:<seat>`). Readers stop importing the fixed lists and ask the catalogue instead.

**Rules**

- Making dates copies the type into occurrences, needs and times. After that the date is the truth.
- "This and every later one" changes the type, then later planned dates, skipping anything changed
  by hand unless the leader says to include them ("3 later dates were changed by hand").
- Lowering a count or removing a job never drops a person silently: the screen names who is affected
  and offers to tell them.
- Past dates never change when a template does.
- Every write still goes through `callAction` (new actions in `av-rota.ts`), with history rows.
- Times stay local church times, never UTC.
- Everyone rostered on a date's AV jobs is invited to that date's rehearsals (Nathan, 2026-12-14).

## 4. The order (one PR each, each one live and checked before the next)

| #   | PR                              | What leaders get                                                                                                                                                                           | Risk                                                                           |
| --- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| 1   | Places and service labels       | Places list in Rota setup; each service's place, name and "livestreamed" become settings; readers of `ROOMS`, the service words and `streamed` use them. Fixes today's half-working rename | Low                                                                            |
| 2   | Job catalogue                   | AV, Creative jobs as rows seeded with today's keys; rename, reorder, arrive minutes; every screen reads names from it                                                                      | Low                                                                            |
| 3   | Service types                   | Traditional and Contemporary as types with their jobs and counts; Rota setup shows type cards (`SettingsGroup` rows opening a `Sheet`)                                                     | Low                                                                            |
| 4   | Assignments as rows             | AV slots move from six columns to `assignments` (like `creative_slots`), the columns kept as a read-only projection for one release; `Slots` becomes any key                               | High: the write path. Backup first, dry run on a copy, compare both for a week |
| 5   | Any number of jobs and seats    | Add a job to a type or a date, counts above one, "Camera 1 of 3"; boards, emails, swaps, cover and search take the dynamic list                                                            | Medium                                                                         |
| 6   | Occurrences and a third service | Occurrence rows per day; a new regular type; specials become one-off occurrences with their own place and jobs (no more borrowing); housekeeping and the draft generate from types         | High                                                                           |
| 7   | Repeats and "this or later"     | Series, the year-ahead dates, skip and move a week, the summer change as a new series                                                                                                      | Medium                                                                         |
| 8   | Events join                     | The events rota uses the same jobs, places and needs (it already has free roles and counts)                                                                                                | Medium                                                                         |
| 9   | Band joins                      | Band kinds become service types (waits for the band work now in progress)                                                                                                                  | Medium                                                                         |

**Shipped, step 1 (2026-12-14).** `places` and `service_types` tables (migration 0219), edited in
Rota setup by any team's leaders (`services.edit`); a special service picks a saved place or types
one; every screen reads the names and places from the catalogue (docs/REFERENCE.md "Places and
services"). The words `Traditional` and `Contemporary` stay as the stored ids. Still showing the
original words: stored checklist titles, lesson and guide prose, and the worship AI prompt. Times
and the swap date stay where they are until step 7.

**Shipped, step 2 (2026-12-14).** A `jobs` table (migration 0220) seeded with the AV and Creative
jobs; each team's leaders rename, reorder and retime theirs at Rota setup > Jobs, and can add new
ones (not on the Sunday rota until service types). Screens, emails, search and calendar read the
names from it (docs/REFERENCE.md "Jobs"). The six first jobs could not be stopped or recoloured
at first (both came later the same day, below). The band's seats stay in `band_positions` (already edited in Band setup).

**Shipped, step 3 (2026-12-14).** A `type_jobs` table (migration 0221): for each service type, which
jobs and how many, edited per team in Rota setup > Service types. New Sundays and special services
open their jobs from it; dates already on the rota do not change. The rota still holds one person
per column, so a higher number, or a job with no column, is stored and said so until step 4
(docs/REFERENCE.md "Service types").

**Shipped, step 4 (2026-12-14).** An \`assignments\` table (migration 0222): one row per job per
service, filled from the six AV columns and read instead of them (docs/REFERENCE.md "AV rota in the
hub"). Nothing on screen changed. The columns are kept in step both ways by database triggers for one
release; the release after drops both. Before the deploy the migration ran on a copy of the live
tables: 110 Sundays gave 660 rows, and the old and new reads matched on every one. Photo and Video
already had their own rows and stayed there.

Left for step 5: \`Slots\` taking any key, somewhere for extra seats in the \`services\` mirror and in the
draft, and dropping the column triggers.

**Shipped, step 5 part 1 (2026-12-14).** Any number of jobs and seats (docs/REFERENCE.md "Seats"):
type counts above one and new jobs are now on the rota, a leader adds a job to one date on the
Schedule, a new job has its own "Who can do it" list, and screens, emails, search, calendar, cover
and swaps read any seat (migration 0223, additions only). The old six columns and their triggers
are **kept**: step 4's one-release safety net had not run its week. Part 2 is volunteers taking an
open place and asking to learn a job on a date.

**Shipped, step 5 part 2 (2026-12-14).** A volunteer takes an open place themselves ("I'll do it",
with a ten-minute Undo; no more offers for a leader to accept), and asks to learn a job on a Sunday
from the Academy, which that job's team leader approves (migration 0224, `learn_requests`).

**The end of step 4 (2026-12-14).** The six job columns of `av_sundays` and their four triggers are
dropped (migration 0225). Nathan asked for it the same day step 4 shipped, so the planned week of
comparing did not run; instead all 110 dates on the live tables matched just before, and the
migration was first run on an export of them with every row unchanged.
docs/REFERENCE.md "Finding cover" and "Asking to learn a job".

**Step 6 part 1 (2026-12-14): a third regular service.** Add a service in Rota setup and it is on
every Sunday from the date chosen (docs/REFERENCE.md "A service added in the hub", migration 0226).
No `occurrences` table yet: a date has an added service when it has its seats, and time and place
come from the type. Occurrences arrive with step 7, when one date first needs a time or place of its
own. Still the first two only: live runs, gear faults by service, order of service, worship
documents, song log, built-in checklists.

**Step 6 part 2 (2026-12-14): specials with their own jobs.** "Add a special service" sets how many
each job needs, starting from Traditional or Contemporary; the place was already its own (step 1).
The special keeps that service's type underneath, so its checklists and live run work. A special
with no service type at all waits for occurrences (step 7).

**Step 7 part 1 (2026-12-14): repeating dates.** A service added in the hub can be every Sunday,
every other Sunday or some Sundays of the month, and a special can repeat weekly, fortnightly, by
week of the month or yearly, with skip and stop (docs/REFERENCE.md "Repeating services",
migration 0227). No `series` or `occurrences` tables: a repeating special makes the same rows a
special always has, and a regular service's rule decides which Sundays get its seats. The first
two services stay every Sunday. Part 2 is "This date only" or "this and every later date".

**Step 7 part 2 (2026-12-14): this date or every later one.** A service's time, place or numbers
change for one Sunday or from one on (docs/REFERENCE.md "This date or every later one", migration
0228). Two small tables hold dated values; a date's own numbers are its seats, so no `occurrences`
table was needed. Still open: a running repeat's own time, place and numbers.

**Retiring the first jobs (2026-12-14).** The six first jobs (Sound, ProPresenter, Stream, Camera,
Photo, Video) can be stopped and brought back like any job added since step 2, so Camera and Stream
can be folded into ProPresenter when Nathan decides. Stopping changes nothing stored: the job's seats
read as not needed on every date after the day it was stopped, only in the rota mirror, and it
leaves the pickers, public pages, Academy paths and rota health; past dates keep it, and "Bring
back" restores every seat with the same people (docs/REFERENCE.md "Retiring a job"). No migration.
Their colour and icon are picked in the same sheet (2026-12-14, migration 0230), from the team's
palette and the job icons; the whole-day rule stays in code.

Steps 1 to 3 are worth doing even if the rest waits: they make every label, room and job name
editable without touching the rota's storage. Step 4 is the one hard move; after it, 5 to 9 are
mostly screens and readers.

**Step 8 part 1 (2026-12-14): events use the job lists and places.** An event's jobs come from any
team's list in Rota setup (a hub-added job included), its place is a saved one or typed once, and a
new event can start from a service, an earlier event or blank (docs/REFERENCE.md "Events rota",
migration 0229, additions only). An event still belongs to one team; part 2 shares it between the
teams whose jobs are on it (decision 3).

**Step 8 part 2 (2026-12-14): an event is shared between teams.** It shows on the rota of every team with a job on it; any leader edits its name, day, time, place and notes, and each team's leaders keep and fill their own jobs. No migration: a role's team comes from its job.

**Step 9 part 1 (2026-12-14): band seats are the Worship team's jobs.** Each position is a `jobs` row
under its old id (migration 0231), edited in Rota setup > Jobs; Band setup's Positions card is gone.
Seats, skills, offers and history point at the same ids as before.

**Step 9 part 2 (2026-12-14): the band's numbers are on the service types.** Each old kind template is
`type_jobs` rows (migration 0232), edited in a service's sheet in Rota setup, with "This date only" or
"This and every later one"; special services have their own "Band" sheet. The Band setup page is gone.

**Step 9 part 3 (2026-12-14): the band's dates follow the rota.** The third service, specials and
repeating dates reach the band desk from the same rows as the Sunday rota; a date that goes leaves
the desk unless somebody holds a seat on it; band pages and the calendar say where each service meets.
Not done: one special's own band numbers (a special uses the special services' band, and "needs a
band" is chosen on the desk).

## 5. Decisions (Nathan, 2026-12-14)

1. **The model and the order above are agreed**, all nine steps, built one after another, each
   tested, merged and checked live before the next.
2. **Standby and learning stay per Sunday** (one standby, learners per day, as now): day-wide jobs
   (`jobs.day_wide`) on the day row, and a learner is a seat that never counts towards "needed".
3. **Every team's leaders shape the templates.** A service type, a special or an event is shared by
   all the teams (AV, Creative, Worship, and more later). Any leader may edit the shared parts
   (name, day, time, place) and each team's leaders change their own team's jobs and counts on it.
   A new team needs no code: it gets jobs in the catalogue and appears on every type.
4. **Volunteers act on Sundays as they do on events:** take an open place, ask for a swap or cover,
   and ask to learn a job on a date (a learner seat). All of it through `callAction`, with the
   rules the hub already has (training level, away dates, one place per person per service).
5. **Design:** Planning Center Services is the main reference (the session gallery of 2026-12-14 plus
   screens collected from Nathan's Chrome), with Mobbin patterns for the type editor, the job rows
   with a count, "this date or this and later", open places, and retiring. Patterns, never a copy.

## 6. Safety

- Each PR has a D1 backup before its migration, a dry run on a copy of live data, and a compare.
- Old backups keep restoring: `restore-backup.mjs` gets a test for the new tables.
- Calendar feed ids stay stable across renames (they use keys, not names).
- Chat crew room ids, checklist slugs and worship document links keep their old keys.
- CHECK constraints that pin the two service words (worship docs, gear faults, live runs) are
  widened by table rebuilds in the PR that first needs them, never earlier.

## 7. Done means

A leader adds a third regular service with its own place, time and jobs, gives one event a single
job and another five cameras, renames a job and retires a room, all in the hub, and every past
rota, confirmation, swap and email still reads correctly.
