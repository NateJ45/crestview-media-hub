# Plan: the hub becomes the rota master

Written 2026-11-21. A plan only: no code, and nothing here is decided. Section 9 lists what
the maintainer needs to choose first.

## 1. The idea in plain words

Today the Google Sheet is the master and the hub keeps a synced copy in D1 (contract v1,
signed both ways). Volunteers already use the hub for the screens; the Sheet and its emails
do the heavy lifting behind it. Later, the hub could own the rota data itself, and the Sheet
would become a copy people can still open.

The aim is not to be clever. It is to move one piece at a time, keep the Sheet working while
we do, and stop whenever a step does not earn its place. A rota that runs on Sunday matters
more than a tidy architecture.

## 2. What the Sheet does today that the app would have to own

Module names are in `AV Rota/modules/` unless a file is named. `Code.gs` is the generated
deploy file; the source is `weekly_email.gs` plus the modules.

### Editing and data

| Job the Sheet does                                                                               | Where (module, function)                                                                                    | Hub today                                                                                      |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Schedule editing: one row per service, six job slots, note, Standby, Learning                    | The Schedule tab; `onEdit` and `hk_logChange_` log each change                                              | Coordinators edit B to K through `setSlot`, `setNote`, `setStandby`, `setLearning` (`site.gs`) |
| Away dates per service row                                                                       | Schedule H; `swap_addAway_`, `hk_awayWarnings_`, `hk_awayToast_`                                            | `setAway` for a person or a coordinator                                                        |
| Roster: who is On rota, services, max a month, wishes, contact                                   | Roster A to R; `setupRosterWishes_`, `hk_maxChoices_`                                                       | `setMyWishes` writes K to R only                                                               |
| Training states per job                                                                          | Training tab; `syncTrainingRows`, `af_readTraining_`                                                        | `setTraining` writes B to E                                                                    |
| Setup: service names, times before and after the swap date, coordinators (C10), extra recipients | Setup tab; `serviceTime` equivalents in the hub (`src/lib/team.ts`)                                         | Read only                                                                                      |
| Special services (Christmas Eve, Maundy Thursday and so on), yearly table                        | `sp_plan_`, `sp_parseTimes_`, `sp_easter_`, `syncSpecialServices_`, `addSpecialService` (`housekeeping.gs`) | Read only                                                                                      |
| Adding Sundays up to the end of next year; hiding past rows                                      | `mondayHousekeeping_`, `hidePastScheduleRows_`                                                              | Not needed (no rows to hide)                                                                   |
| Retiring leavers after their last Sunday                                                         | `retirePastLeavers_`, `keepOnRotaUntil_`                                                                    | Read only                                                                                      |
| Checklists per job and service, arrive-by minute                                                 | Checklists tab; `ck_find_`, `ck_arrivalMinute_`, `ck_parseChecklist_` (`extras.gs`)                         | Read only; ticks are app-owned already                                                         |
| Named ranges and the dropdown lists                                                              | `ranges.gs` (`nr_ensure_`), `setupRolePickLists_`                                                           | Not needed                                                                                     |
| Styling, colour keys, protections                                                                | `style.gs` (`styleAllTabs`, `ST_KEYS_`)                                                                     | Not needed (the hub has its own design system)                                                 |

### Planning logic

| Job                                                                                                                                                                                                                       | Where                                                                                           | Notes for a move                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Draft rota generation                                                                                                                                                                                                     | `fillDraftRota`, `applyDraftRota`, `af_plan_` (`planning.gs`)                                   | Pure function of roster, training and weeks. Best candidate to port and test side by side |
| Fairness rules: fewest assignments, longest since last served, monthly cap (Roster L), services allowed (K), never-on Sundays (N), not two weeks running (O), serve with / not with (P, Q), learning at most once a month | `af_plan_`, `af_unmetWishes_`, `AF_LEARN_PER_MONTH_`                                            | Every rule must be written down as a test before porting                                  |
| Job alternation between two people trained on the same jobs                                                                                                                                                               | `af_balanceJobs_`                                                                               | Easy to forget; needs its own test                                                        |
| Swap and cover suggestions                                                                                                                                                                                                | `swap_candidates_` (sorts: backups last, at-limit, fewest in eight weeks, longest since served) | Also pure; port with `af_plan_`                                                           |
| "Can't make it"                                                                                                                                                                                                           | `swap_cantMakeIt_`, `onSwapSubmit_`                                                             | App already runs it through `cantMakeIt`                                                  |
| Capacity and shortage counts                                                                                                                                                                                              | `hk_capacity_`, `dg_summary_`                                                                   | Becomes a query                                                                           |
| Invite replies counting as a "no"                                                                                                                                                                                         | `cal_syncReplies_`, `cal_rsvpAlert_`                                                            | Depends on Google Calendar (see below)                                                    |

### Emails (all sent by Apps Script `MailApp`)

| Email                                                              | Trigger                             | Function                                                                                 |
| ------------------------------------------------------------------ | ----------------------------------- | ---------------------------------------------------------------------------------------- |
| Team email, with "Also this week" and "Later on Sunday"            | Wed 9 am                            | `sendWeeklyEmail_` (`weekly_email.gs`)                                                   |
| Personal Friday reminder with the job checklist                    | Fri 9 am                            | `sendFridayReminders_`                                                                   |
| Special-service reminder, two days before                          | Daily 9 am                          | `sendSpecialReminders_`                                                                  |
| Monthly summary to coordinators, with the shortage box             | 1st, 8 am                           | `sendMonthlyDigest_`, `dg_buildHtml_`                                                    |
| Quarterly away-dates request                                       | 1st, 9 am (acts Dec, Mar, Jun, Sep) | `sendAvailabilityRequest_`                                                               |
| Monthly PDF poster, with booth cards                               | 25th                                | `sendMonthlyPoster_`, `pst_buildHtml_`                                                   |
| "Your next 3 months" per person                                    | 25th, 10 am                         | `sendMyDates_`, `md_html_`                                                               |
| December thank-yous                                                | 20th                                | `sendThankYous_`, `ty_counts_`                                                           |
| Monday housekeeping report                                         | Mon 7 am                            | `hk_problems_`, `hk_problemsHtml_`                                                       |
| Coordinator alerts: cover needed, form answers, problems, failures | On submit or on error               | `swap_cantMakeIt_`, `onJoinSubmit`, `onTrainingSubmit`, `onProblemSubmit`, `sendFailed_` |
| Sign-in link and "Try a Sunday" notice                             | On request from the hub             | `sendSignIn`, `notifyEnquiry` (`site.gs`)                                                |

### Forms, calendar, logs

| Job                                                                                       | Where                                                                                               | Notes                                                                         |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Six Google Forms: swap, away, check-in, join, training, problem                           | `forms.gs`, `checkin.gs`, `join.gs`, `training.gs`, `problems.gs`                                   | Each writes a log tab and may change Roster, Training or Schedule             |
| Form lists refreshed weekly                                                               | `swap_refreshChoices_`, `refreshFormTexts`, `refreshAwayForm`, `jn_refreshDates`, `tf_refreshNames` | Disappear once the app has its own forms                                      |
| Calendar invites, with an 8-week window                                                   | `syncCalendar_`, `cal_buildDesired_`, `cal_diff_` (`extras.gs`)                                     | Needs a Google identity and Calendar; a hub feed (`.ics`) is a partial answer |
| Change Log, Swap Log, Join Log, Training Log, Problem Log, Check-in Log, Availability Log | `hk_logChange_`, the form handlers                                                                  | D1 `logs` and `audit` already carry a mirror                                  |
| Weekly backup (newest 8 kept)                                                             | `weeklyBackup_`                                                                                     | Replace with D1 exports on a schedule                                         |
| Formula tabs: This Sunday, By Person, Dashboard, Tally                                    | `hk_comingUpFormula_`, `hk_byPersonIndexFormula_`, `ranges.gs`                                      | People rely on these views; see risks                                         |

## 3. What moves, and in what order

Each stage is small, reversible, and has a way to run the old and the new together.
Do not start a stage until the one before has run clean for at least a month, and not
within three weeks of a special service.

| Stage                             | What changes                                                                                                                                                                                                   | Old and new side by side                                                                                            | How to undo                                                   |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 0. Measure                        | Write each rule in section 2 as a plain-language test, using real past rotas (names replaced). No behaviour change                                                                                             | The Sheet only                                                                                                      | Nothing to undo                                               |
| 1. Read parity                    | The hub shows everything the Sheet's views show (This Sunday, By Person, Tally, Dashboard) from D1. Coordinators stop needing the Sheet to look things up                                                      | A "diff" page compares hub numbers to the Sheet's numbers each night                                                | Turn the page off                                             |
| 2. Move the sending, not the data | The hub builds each email's content from D1 and asks the Sheet to send it, one email at a time, starting with the monthly summary (coordinators only)                                                          | For one month the Sheet and the hub both prepare the email; only the Sheet sends. A coordinator compares them       | Switch that email back to the Sheet's own builder             |
| 3. Planning in the hub            | `af_plan_` and `swap_candidates_` run in the hub on the copy and show a draft and cover suggestions beside the Sheet's. Coordinators still apply from the Sheet                                                | Same inputs, two outputs, a diff of who differs and why                                                             | Stop showing the hub's draft                                  |
| 4. Away dates and swaps           | Away, "Can't make it" and wishes become hub-first: saved in D1, then written to the Sheet by the existing actions (hub leads, Sheet follows)                                                                   | Writes go to both; a nightly check finds any difference                                                             | Flip the lead back to the Sheet; D1 is rebuilt from the Sheet |
| 5. Schedule edits                 | Coordinators edit slots in the hub first. The Sheet cell is written by an action as today. The hub is the master for Schedule columns B to K only                                                              | Sheet hand-edits still arrive through `siteEditNotify`; conflicts show in `audit` and are resolved by a coordinator | Back to Sheet-first: stop accepting hub edits                 |
| 6. Forms in the hub               | Check-in, away, join, training and problem forms become hub pages that write to D1; the Google Forms stay open for one quarter                                                                                 | Both open; answers from the old form are copied in by the existing handlers                                         | Re-open the form links; they never closed                     |
|                                   | (Started early: check-in, training update and problem report already exist as hub screens that write through the Sheet's own form code, dormant behind `FORMS_IN_APP` and `SITE_FORMS`; see `docs/SWITCH.md`.) |                                                                                                                     |                                                               |
| 7. Own the emails                 | The hub sends through a church-owned sending path (decision needed, section 9), starting with sign-in emails                                                                                                   | Sheet sender stays as the fallback for each email until the new one has delivered cleanly for a month               | Switch a single email type back                               |
| 8. Sheet becomes a mirror         | The hub is master for everything; a nightly job writes a copy to the Sheet for coordinators who like it                                                                                                        | Hub master, Sheet a write-only copy                                                                                 | Re-enable Sheet-first (data comes back from the copy)         |
| 9. Archive or read-only report    | The Sheet stays as a read-only report or is archived with its backups                                                                                                                                          | Not needed                                                                                                          | Restore from the last copy                                    |

Stages 1 to 3 change nothing a volunteer would notice. Stages 4 and 5 are the first ones
that change who is "right" when two people disagree. Stages 6 to 9 are optional and can
stop anywhere.

## 4. What the Sheet is at each stage

| After stage | The Sheet is                                                                          | The hub is                                      |
| ----------- | ------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Today       | Master; sends every email; owns the forms and calendar                                | A synced copy plus a few write-backs            |
| 1           | Master                                                                                | Master for nothing, but readable for everything |
| 3           | Master                                                                                | Shows a second opinion on drafts and cover      |
| 5           | Master for the edit history and for hand-edits; hub-first for Schedule columns B to K | Master for Schedule B to K, away, wishes        |
| 7           | Master only of what the hub has not taken                                             | Master of data, sender of mail                  |
| 8           | A mirror, rebuilt nightly. Hand-edits are discouraged and flagged                     | Master                                          |
| 9           | A read-only report or an archive                                                      | Master                                          |

## 5. Data model changes in D1 (described, not written)

Today the rota tables are replaced on every sync, and only `checklist_ticks`, `audit`,
`enquiries`, `confirmations`, `daily_stats` and the Better Auth tables survive. A master app needs durable rota tables, so
the first change is that the sync stops replacing them.

- **Durable people, services, away, training, checklists.** Stop treating them as a copy.
  Add created, updated, and "changed by" columns, and an integer version per row so two
  edits cannot silently overwrite each other (the Sheet's `expected` check already works
  this way).
- **Change history table.** One append-only table for every edit: who, when, which
  field, old value, new value, source (hub, Sheet, form, system). Replaces the Change Log
  tab and `audit` for rota edits. Needed for undo.
- **Draft rota table.** Draft suggestions with the rule notes (why this person), plus the
  date a draft was made and a status (draft, applied, discarded).
- **Rules as data.** Per person: services allowed, max a month, never-on Sundays,
  not two weeks running, serve with and not with. Today these are Roster columns K to R;
  they become typed columns, not free text.
- **Email outbox.** Every email the system means to send: kind, recipients, subject, body,
  status, attempts, sent time. Gives retries and a "what did we send" record. Stage 7 needs it.
- **Forms answers.** One table per form or one generic table with a kind: submitted
  time, answers as JSON, how it was applied.
- **Special services table.** The yearly list with a named-day rule (an Easter-based
  rule needs a computed date) plus the times.
- **Settings table.** Setup values: service names, times, swap date, coordinators.
- **Calendar link table.** Person, service, external event ID, last hash. Only if
  invites stay in the picture.
- **Snapshots.** A dated full export, so a bad week can be rolled back. D1 time travel
  exists on the platform; do not rely on it as the only safety net (its retention is
  not confirmed here).

D1 limits to check before stage 5 (not confirmed against current docs): the size of one
database, rows read and written per query, and the CPU time per request. The rota is
small (a few dozen people, a few hundred rows a year), so size should be fine; the pull
that takes 10 to 20 seconds from Apps Script is the thing that goes away.

## 6. Risks and how each is reduced

| Risk                                                                     | How it is reduced                                                                                                                                                                         |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Coordinators lose the habit of hand-editing a cell                       | Keep the Sheet editable until stage 8. In the hub, make the grid editor feel like the Sheet: tap a cell, pick a name. Offer a bulk-paste box. Never remove a way to fix a mistake quickly |
| The wrong person is scheduled because a rule was lost in the port        | Stage 0 writes every rule as a test first. Stage 3 runs old and new together on real data and shows each difference. Nothing is applied from the hub until two rotas in a row match       |
| Email deliverability from a new sender (spam folder, daily limits)       | Move one email type at a time. Use a church domain with proper sender records. Keep the Sheet sending as a fallback. Count what bounces                                                   |
| The 60 to 80 year old audience gets lost                                 | No new habit is forced. The Wednesday email stays. Big type, big buttons, plain words, no swipe. Test each change with a real volunteer in that group before it ships                     |
| One maintainer                                                           | Write the rules and the runbook as the work goes. Give the church a second person who can deploy and read logs. Keep the stack small. Prefer boring parts                                 |
| Data loss                                                                | The history table, nightly D1 export to church storage, and the Sheet mirror give three copies. Test a restore once before stage 5                                                        |
| D1 limits or an outage                                                   | Keep the Sheet as an emergency copy until stage 9. The hub already falls back to its last good copy; keep that behaviour                                                                  |
| Formulas other people rely on (This Sunday, By Person, Dashboard, Tally) | List who uses each tab and how. Rebuild the views in the hub (stage 1) before anything else. Leave the formula tabs working on the mirror at stage 8                                      |
| Two masters disagree during stages 4 and 5                               | Name one lead per field at each stage. Log every conflict. A coordinator settles it in one tap                                                                                            |
| Google changes something (Apps Script limits, form behaviour)            | Stages that reduce Google dependency also reduce this risk; do not rush them for that reason alone                                                                                        |
| A bug ships on a Saturday                                                | No rota-changing releases between Thursday and Monday. Every change flag-gated and off by default                                                                                         |

## 7. What should not move (and why)

- **Google Calendar invites, at first.** Volunteers use the invite replies and their
  phone calendars. A feed file can supplement but not replace the reply behaviour.
- **The Wednesday email as a habit.** Even when the hub builds it, it stays an email.
  Many readers do not open an app.
- **The master data for any field before the hub can edit it well.** Do not take over
  a column just because the hub can show it.
- **Form-based entry for people who do not sign in.** The Google Forms stay until the
  hub forms are proven (stage 6).
- **The backup copies.** A second place that holds the rota matters more than where it lives.
- **Church-owned email addresses and people's contact details.** The hub should not
  become a contact book that is easy to export. Keep contact data in one place with
  narrow access.
- **Anything that would need sending as another person.** The hub never signs or sends
  for a coordinator; it drafts, a person approves.

## 8. Go/no-go checklist per stage

Common to every stage:

- [ ] The last four weeks ran with no rota-related support request caused by the system.
- [ ] A rollback was rehearsed once and took under an hour.
- [ ] The church-owned accounts in `OWNERSHIP.md` are in place for this stage.
- [ ] A coordinator, not only the maintainer, has used the new path and said it works.
- [ ] No special service in the next three weeks.
- [ ] The change is flag-gated and off by default.

Per stage:

| Stage | Go only if                                                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 0     | Every rule in section 2 has a test with an example from a real past rota                                                             |
| 1     | The nightly diff shows no difference for four weeks running                                                                          |
| 2     | Hub-built and Sheet-built emails match in content for a full month; coordinators agree                                               |
| 3     | The hub's draft equals the Sheet's draft, or every difference has a reason a coordinator accepts                                     |
| 4     | Writes to both sides never diverged for a month; away and swap flows have been used live with real volunteers                        |
| 5     | Conflict handling is tested with two people editing at once; history table can undo an edit; a D1 restore has been tested            |
| 6     | Hub forms work on a phone for a volunteer in the 60 to 80 group without help                                                         |
| 7     | The new sender passes inbox tests on the common mail providers; a bounce report exists; sign-in emails delivered cleanly for a month |
| 8     | Two quarters at stage 7 with no hand-edit conflicts; coordinators say they no longer open the Sheet to edit                          |
| 9     | One full year of rota has run from the hub; an archive copy exists in church storage                                                 |

## 9. Open questions for the maintainer

1. Who are the coordinators who will decide each stage, and how much of their time can
   each stage ask for?
2. Should the hub stay a front door only, with the Sheet kept as the master for good?
   Stages 1 to 3 are worth doing either way. Is that the right place to pause?
3. Where would the church want email to come from (a Workspace address, a dedicated
   Gmail, or a church domain with a sending service)? Who holds the login?
4. Who is the second person who can deploy and read logs if the maintainer is away?
5. Which of the Sheet's formula tabs does anyone besides the coordinators use today?
6. Will the Google Forms keep running in parallel, and for how long?
7. Calendar invites: keep the Google Calendar path, or move to a feed file and drop
   the reply-based "no" alerts?
8. How long does the church want the old rota history kept, and where?
9. Is a rota change allowed to take effect without a coordinator tapping a button?
   (Today the draft never applies itself.)
10. What does "done" look like: Sheet archived, or Sheet kept as a mirror for good?
11. Is it acceptable that the hub is the only place to edit during stage 5 and 8, even
    when it is down? What is the manual fallback on the Saturday before a service?
12. Which volunteers in the 60 to 80 group can test each stage before it ships?
