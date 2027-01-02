# Plan: the hub becomes the rota master

**Status: the Sheet is retired (2026-12-09).** The AV cutover happened on 2026-12-08 (A5 and A7): the hub is the master, the six Google Forms are closed. On 2026-12-09 A9 was finished in code: nothing fetches the Sheet and nothing calls the script, the switches `SHEET_URL`, `SHEET_PULL`, `AV_IN_HUB`, `CREATIVE_IN_HUB`, `MAIL_RELAY`, `MAIL_SIGNIN` and `MAIL_ENQUIRY` are gone, and the pull starts from the hub's own mirror. Nathan's remaining steps are in section 3a under A9. A6 and A8 are live. Calendar invites the script made earlier are left as they are and no longer update.

Written 2026-11-21 and refreshed to 2026-12-08; the sections below are the plan as it was written.

## 1. The idea in plain words

Today the Google Sheet is the AV master and the hub keeps a synced copy in D1 (contract v1,
revision 1.16, signed both ways). Volunteers and coordinators already do most things in the
hub: drafting, cover, swaps, availability, sign-offs. Each of those writes back to the Sheet
through a contract action, and the Sheet's script still sends every email, runs the forms and
calendar invites, and does the weekly housekeeping. Later, the hub could own the rota data
itself, and the Sheet would become a copy people can still open.

The aim is not to be clever. It is to move one piece at a time, keep the Sheet working while
we do, and stop whenever a step does not earn its place. A rota that runs on Sunday matters
more than a tidy architecture.

## 2. What the Sheet does today, and how far the hub has got

Module names are in `AV Rota/modules/` unless a file is named. `Code.gs` is the generated
deploy file; the source is `weekly_email.gs` plus the modules. "Hub today" is as of
2026-12-02 (emails and away dates 2026-12-08); docs/REFERENCE.md section names are in quotes.

### Editing and data

| Job the Sheet does                                                                                 | Where (module, function)                                                                                    | Hub today                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schedule editing: one row per service, six job slots plus Photo and Video, note, Standby, Learning | The Schedule tab; `onEdit` and `hk_logChange_` log each change                                              | Coordinators edit on `/admin/schedule` (grid, board, side panel) through `setSlot`, `setNote`, `setStandby`, `setLearning`. The Sheet holds the result                                                                                                   |
| Away dates per service row                                                                         | Schedule H; `swap_addAway_`, `hk_awayWarnings_`, `hk_awayToast_`                                            | **Hub-first** since 2026-12-03 (`AWAY_HUB` on): `away_dates` in D1, then `setAway` / `setMyWishes`; `/admin/away` lists differences                                                                                                                      |
| Roster: who is On rota, services, max a month, wishes, contact                                     | Roster A to R; `setupRosterWishes_`, `hk_maxChoices_`                                                       | `setMyWishes` writes K to R of the person's own row. Coordinators also add people and edit status, last date, email, services and max a month (`addRosterPerson`, `setRosterField`, contract 1.8, `/admin/roster`). Never phones, notes or a deleted row |
| Training states per job                                                                            | Training tab; `syncTrainingRows`, `af_readTraining_`                                                        | Sign-offs and the Training board write `setTraining`, up only                                                                                                                                                                                            |
| Setup: service names, times before and after the swap date, coordinators (C10), extra recipients   | Setup tab                                                                                                   | `/admin/setup` edits service names, times and the swap date (`setSetupValue`, contract 1.8). Coordinators (C10) and extra recipients (C12) stay in the Sheet                                                                                             |
| Special services (Christmas Eve, Maundy Thursday and so on), yearly table                          | `sp_plan_`, `sp_parseTimes_`, `sp_easter_`, `syncSpecialServices_`, `addSpecialService` (`housekeeping.gs`) | "Add a special service" on `/admin/setup` calls the Sheet's own `addSpecialService` (contract 1.8). The yearly table stays in the Sheet; its planning rule is ported (`special-services.ts`, tested) for A6                                              |
| Adding Sundays up to the end of next year; hiding past rows                                        | `mondayHousekeeping_`, `hidePastScheduleRows_`                                                              | Hub job built (step A6, report only until `AV_IN_HUB`); hiding is not needed                                                                                                                                                                             |
| Retiring leavers after their last Sunday                                                           | `retirePastLeavers_`, `keepOnRotaUntil_`                                                                    | Read only; the draft helper leaves out anyone past their last date. The rule for who to retire is `pastLeavers` (`leavers.ts`, tested); the A6 job runs it                                                                                               |
| Checklists per job and service, arrive-by minute                                                   | Checklists tab; `ck_find_`, `ck_arrivalMinute_`, `ck_parseChecklist_` (`extras.gs`)                         | **Moved.** Checklists are hub documents ("Checklists"); the Sheet tab is a copy and is never written                                                                                                                                                     |
| Named ranges and the dropdown lists                                                                | `ranges.gs` (`nr_ensure_`), `setupRolePickLists_`                                                           | Not needed                                                                                                                                                                                                                                               |
| Styling, colour keys, protections                                                                  | `style.gs` (`styleAllTabs`, `ST_KEYS_`)                                                                     | Not needed (the hub has its own design system)                                                                                                                                                                                                           |

### Planning logic

| Job                                                                                                                                                                                                                       | Where                                                                                           | Hub today                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Draft rota generation                                                                                                                                                                                                     | `fillDraftRota`, `applyDraftRota`, `af_plan_` (`planning.gs`)                                   | **Built.** `/admin/draft` and `src/lib/rota-draft.ts` (pure, tested): suggestions for 4, 8 or 12 weeks with reasons and a runner-up; "Accept" and "Accept all" go live as `setSlot` calls                                                                     |
| Fairness rules: fewest assignments, longest since last served, monthly cap (Roster L), services allowed (K), never-on Sundays (N), not two weeks running (O), serve with / not with (P, Q), learning at most once a month | `af_plan_`, `af_unmetWishes_`, `AF_LEARN_PER_MONTH_`                                            | Mostly ported into `rota-draft.ts` with tests, plus buddy pairing for newcomers. The draft fills open jobs only, so "learning at most once a month" has no hub rule yet. Not yet compared side by side with the Sheet's draft on real weeks (stage 3's check) |
| Job alternation between two people trained on the same jobs                                                                                                                                                               | `af_balanceJobs_`                                                                               | **Built** 2026-12-08 in `rota-draft.ts` (the Sheet's rule), with tests                                                                                                                                                                                        |
| Swap and cover suggestions                                                                                                                                                                                                | `swap_candidates_` (sorts: backups last, at-limit, fewest in eight weeks, longest since served) | **Built.** `CoverPicker` (`/my`, `/go/cant`), "Ask <name>" on `/admin`, and swaps (`/my/swap`) that change nothing until a coordinator approves                                                                                                               |
| "Can't make it"                                                                                                                                                                                                           | `swap_cantMakeIt_`, `onSwapSubmit_`                                                             | Hub runs it through `cantMakeIt`; the Sheet still sends the coordinator email. Not yet used live on purpose                                                                                                                                                   |
| Capacity and shortage counts                                                                                                                                                                                              | `hk_capacity_`, `dg_summary_`                                                                   | **Built** as queries: `/admin/health`, `/admin/report`, the "Needs you" queue                                                                                                                                                                                 |
| Invite replies counting as a "no"                                                                                                                                                                                         | `cal_syncReplies_`, `cal_rsvpAlert_`                                                            | Not built; depends on Google Calendar (see below). The hub has "I'll be there" instead, and "Not yet" is not a no                                                                                                                                             |

### Emails (refreshed 2026-12-08)

Since 2026-12-08 the hub has its own sender (Resend, the church's media address, docs/SWITCH.md
"Hub mail") and builds almost every email kind, with leader controls on `/admin/emails`. Only the
sign-in email is switched on. Every other `MAIL_*` switch is off, so the script still sends
everything below except sign-in. The rule for each switch is the one in docs/EMAIL-PLAN.md:
test with `MAIL_TEST_TO`, delete the script's trigger, then set the hub switch. Never both.

| Email                                                                   | Script trigger (function)                                         | Hub today (2026-12-08)                                                                                                                         | Hub switch                         |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Sign-in link and code                                                   | on request (`sendSignIn`)                                         | **Hub sends** (on since 2026-12-08); the script is the fallback if a send fails                                                                | `MAIL_SIGNIN` on                   |
| "Try a Sunday" enquiry to the leads                                     | on request (`notifyEnquiry`)                                      | Built, off; the script sends, and stays the fallback                                                                                           | `MAIL_ENQUIRY`                     |
| Friday reminder with the checklist link                                 | Fri 9 (`sendFridayReminders`)                                     | Built, off, with the script's standby and learning lines and notes                                                                             | `MAIL_FRIDAY`                      |
| Wednesday team email                                                    | Wed 9 (`sendWeeklyEmail`)                                         | Built, off; follows Roster D once the contract 1.17 script push is live                                                                        | `MAIL_WEEK`                        |
| Special-service reminder, two days before                               | daily 9 (`sendSpecialReminders`)                                  | Built, off                                                                                                                                     | `MAIL_SPECIAL`                     |
| Your next 3 months                                                      | 25th (`sendMyDates`)                                              | Built, off; carries the calendar file and feed link                                                                                            | `MAIL_DATES`                       |
| Monthly poster PDF                                                      | 25th (`sendMonthlyPoster`)                                        | Built, off: a printable hub page instead of a PDF (Nathan, 2026-12-08)                                                                         | `MAIL_POSTER`                      |
| Quarterly away-dates request                                            | 1st (`sendAvailabilityRequest`, acts Mar, Jun, Sep, Dec)          | Built, off; points at My Schedule, `/my`                                                                                                       | `MAIL_AWAY`                        |
| December thank-yous                                                     | 20th (`sendThankYous`)                                            | Built, off                                                                                                                                     | `MAIL_YEAR`                        |
| Monthly summary to leaders                                              | 1st 8 (`sendMonthlyDigest`)                                       | Built, off; Setup C12's addresses are typed into `/admin/emails`                                                                               | `MAIL_LEADERS`                     |
| Rota changed, cover ask and cover found, swap news                      | none (the script never sent these)                                | Built, off; new emails, no trigger to remove                                                                                                   | `MAIL_ROTA`, `MAIL_COVER`          |
| News, learning, meetings, Monday summary; gear, shoots, events, welcome | none                                                              | Built, off; new emails, no trigger to remove                                                                                                   | `MAIL_DIGEST` and the seven others |
| Creative shoot week and Creative leader alerts                          | none                                                              | Built, off                                                                                                                                     | `CREATIVE_EMAILS`                  |
| "I can't make it" alert to leaders                                      | inside the action (`cantMakeIt`)                                  | Built, off (contract 1.17), the script as fallback                                                                                             | `MAIL_ALERTS`                      |
| Check-in clash, training answers, problem report alerts                 | inside the actions (`checkIn`, `trainingUpdate`, `reportProblem`) | Built, off (contract 1.17), the script as fallback                                                                                             | `MAIL_ALERTS`                      |
| New volunteer (Join form)                                               | the Join Google Form's trigger                                    | Not moved; the hub never sees it. Ends when the Join form closes (`/try` replaces it)                                                          | none                               |
| Calendar invites and the "said no" alert                                | daily (`syncCalendar`, `cal_syncReplies_`)                        | Replaced by calendar files in the dated emails plus the feed (Nathan, 2026-12-08, hub only). Trigger deleted at cutover, old events left alone | none                               |
| Monday housekeeping report, send-failed and error alerts                | Mon 7 and on error (`hk_problems_`, `sendFailed_`, `runSafely_`)  | Stays with the script while it runs anything; ends with it                                                                                     | none                               |
| Worship "no documents yet"                                              | Thu (`worshipTick`)                                               | Stays: it reports the worship import, which stays in the script                                                                                | none                               |

**Order to switch them, one kind at a time** (each: test with `MAIL_TEST_TO` on its real day,
delete the trigger, set the switch, delete `MAIL_TEST_TO`, watch `/admin/emails?view=history` for
the next send; way back is deleting the switch and recreating the trigger). Nothing that
touches a Sunday email moves within three weeks of a special service, so after `MAIL_ENQUIRY`
the rest waits for January, after Christmas Eve.

1. `MAIL_ENQUIRY` (now is fine: no trigger, the script stays the fallback).
2. `MAIL_COVER`, then `MAIL_ROTA` (new emails; turning them on first means volunteers already
   know hub email before anything they rely on moves).
3. `MAIL_FRIDAY` (trigger `sendFridayReminders`).
4. `MAIL_SPECIAL` before the first 2027 special service (Ash Wednesday), with a Friday behind it
   (trigger `sendSpecialReminders`).
5. `MAIL_WEEK`, after the contract 1.17 script push (trigger
   `sendWeeklyEmail`). This is the one volunteers notice most, so it goes after two clean
   Fridays.
6. `MAIL_DATES` and `MAIL_POSTER` on a 25th (triggers `sendMyDates`, `sendMonthlyPoster`).
   With them the calendar files reach everyone, which is the condition for deleting
   `syncCalendar` at cutover.
7. `MAIL_LEADERS` on a 1st, with C12's addresses typed in (trigger `sendMonthlyDigest`).
8. `MAIL_AWAY` on 1 March (trigger `sendAvailabilityRequest`).
9. The leader alerts ("I can't make it", check-in, training, problem): one contract revision
   that lets the hub send them, with the script sending only when the hub says it failed.
10. `MAIL_YEAR` for December 2027 (trigger `sendThankYous`; December 2026 stays with the script,
    it is 12 days away).
11. The news, learning, gear, shoots, events and welcome emails whenever wanted: they replace
    nothing in the script, so they are not on the retirement path.

Push to phones is on for everyone (docs/REFERENCE.md "Install and push") and carries the
urgent alerts too, but it does not replace email.

### Forms, calendar, logs

| Job                                                                                       | Where                                                                                               | Hub today                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Six Google Forms: swap, away, check-in, join, training, problem                           | `forms.gs`, `checkin.gs`, `join.gs`, `training.gs`, `problems.gs`                                   | Check-in, training and problem are hub screens, on since 2026-12-02 (`FORMS_IN_APP`, `SITE_FORMS`); away is `/my/availability`; swap is `/my/swap`; join is the public `/try` form (D1 `enquiries`). All except swap and join still go through the Sheet's form code |
| Form lists refreshed weekly                                                               | `swap_refreshChoices_`, `refreshFormTexts`, `refreshAwayForm`, `jn_refreshDates`, `tf_refreshNames` | Disappear once the Google Forms close                                                                                                                                                                                                                                |
| Calendar invites, with an 8-week window                                                   | `syncCalendar_`, `cal_buildDesired_`, `cal_diff_` (`extras.gs`)                                     | Per-person `.ics` feed built and working (`LINK_SECRET` is set; docs/REFERENCE.md "Calendar feed"), and calendar files in the dated emails. No replies, by decision (hub only, 2026-12-08)                                                                           |
| Change Log, Swap Log, Join Log, Training Log, Problem Log, Check-in Log, Availability Log | `hk_logChange_`, the form handlers                                                                  | `/admin/logs` mirrors four; `audit` records every hub write                                                                                                                                                                                                          |
| Weekly backup (newest 8 kept)                                                             | `weeklyBackup_`                                                                                     | Daily D1 backup of app-owned tables to R2 (`docs/BACKUPS.md`). The rota mirror is rebuilt from the Sheet, so it is not the safety net yet                                                                                                                            |
| Formula tabs: This Sunday, By Person, Dashboard, Tally                                    | `hk_comingUpFormula_`, `hk_byPersonIndexFormula_`, `ranges.gs`                                      | Mostly covered: `/admin`, `/admin/schedule`, `/admin/people/<name>`, `/admin/health`, `/admin/report`. Ask coordinators which tab they still open, and why                                                                                                           |

## 3. What moves, and in what order

Each stage is small, reversible, and has a way to run the old and the new together.
Do not start a stage until the one before has run clean for at least a month, and not
within three weeks of a special service.

| Stage                                 | What changes                                                                                                                                                        | Old and new side by side                                                                                         | How to undo                                                   | Status (2026-12-08)                                                                                                                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Measure                            | Write each rule in section 2 as a plain-language test, using real past rotas (names replaced). No behaviour change                                                  | The Sheet only                                                                                                   | Nothing to undo                                               | Done 2026-12-08 (A0): the draft (`rota-draft.spec.ts`), job alternation, special services with the Easter rule (`special-services.ts`) and leavers (`leavers.ts`). Written with placeholder rotas, not real past ones |
| 1. Read parity                        | The hub shows everything the Sheet's views show from D1. Coordinators stop needing the Sheet to look things up                                                      | A "diff" page compares hub numbers to the Sheet's numbers each night                                             | Turn the page off                                             | Views built; the nightly diff is not. It becomes step A3 (the Schedule check), which also serves the overlap                                                                                                          |
| 2. Move the building, not the sending | The hub builds each email from D1 and the Sheet sends it, one email at a time                                                                                       | For a month both prepare it; only the Sheet sends. A coordinator compares them                                   | Switch that email back to the Sheet's own builder             | Overtaken: the hub builds and can send nearly every kind (section 2, Emails). The Sheet sends all but sign-in until each switch moves                                                                                 |
| 3. Planning in the hub                | Drafts and cover suggestions come from the hub                                                                                                                      | Same inputs, two outputs, a diff of who differs and why                                                          | Stop showing the hub's draft                                  | Done in practice: coordinators apply drafts from the hub. The side-by-side diff was skipped; job alternation has a hub rule since 2026-12-08                                                                          |
| 4. Away dates and swaps               | Away, "Can't make it", swaps and wishes are hub-first, then written to the Sheet by the existing actions                                                            | Writes go to both; a nightly check finds any difference                                                          | Flip the lead back to the Sheet; D1 is rebuilt from the Sheet | Away dates hub-first and ON since 2026-12-03 (`AWAY_HUB`). Swaps and the other wishes still write Sheet-first and move with step A2                                                                                   |
| 5. The hub keeps the rota             | The sync stops replacing the rota tables (section 5). Coordinators edit in the hub; the Sheet cell is written after by an action. Hub is master for Schedule B to K | Sheet hand-edits still arrive through `siteEditNotify`; conflicts show in `audit` and a coordinator settles them | Back to Sheet-first: stop accepting hub edits                 | Not started. Planned as steps A1 to A5 in section 3a (the Creative split's shape)                                                                                                                                     |
| 6. Forms in the hub                   | Check-in, away, training and problem write to D1 first; the Google Forms stay open for one quarter                                                                  | Both open; answers from the old form are copied in by the existing handlers                                      | Re-open the form links; they never closed                     | Hub check-in, training, problem, away and swaps are ON (2026-12-02); they still write through the Sheet. Google Forms still open. Step A7                                                                             |
| 7. Own the emails                     | The hub sends through a church-owned sending path (Resend, decided), starting with sign-in emails                                                                   | Sheet sender stays as the fallback for each email until the new one has delivered cleanly for a month            | Switch a single email type back                               | Sender live 2026-12-08 (Resend, church media address); sign-in ON; every other kind built and off. Switch order in section 2. Step E                                                                                  |
| 8. Housekeeping in the hub            | Adding Sundays, special services (Easter rule), retiring leavers and backups run as Worker scheduled jobs                                                           | Hub job writes a report of what it would change for a month while the Sheet's job still runs                     | Turn the job off; the Sheet's job never stopped               | Built 2026-12-08 (step A6), report only until `AV_IN_HUB`                                                                                                                                                             |
| 9. Sheet becomes a mirror             | Dropped (Nathan, 2026-12-08: archive, not a mirror). The frozen copy after A5 is the only run-in                                                                    | Hub master, Sheet a write-only copy                                                                              | Re-enable Sheet-first (data comes back from the copy)         | Not started. Step A8                                                                                                                                                                                                  |
| 10. Archive or read-only report       | The Sheet stays as a read-only report or is archived with its backups                                                                                               | Not needed                                                                                                       | Restore from the last copy                                    | Not started. Step A9                                                                                                                                                                                                  |

Stages 1 to 3 change nothing a volunteer would notice. Stages 4 and 5 are the first ones
that change who is "right" when two people disagree. Stages 6 to 10 are optional and can
stop anywhere.

The sender question (old question 3) is settled: the hub sends from the church's media address
through Resend. Next step: every blocking decision is made (section 9), so build steps A1 to A3 dark
while the emails move one at a time (section 2). Nothing is switched before January.

## 3a. The AV cutover, step by step (planned 2026-12-08; A0 done, A1 built)

**Done 2026-12-09.** Cutover on 2026-12-08 (`AV_IN_HUB` script property and Worker secret on), housekeeping (A6) and the offline next Sunday (A8, `/my/next-sunday`) are live, the six Google Forms are closed, and the only Apps Script trigger left is `worshipTick` (the Gmail import of worship orders; "Add a file" on `/admin/worship` stays the manual way). A9: Nathan set every other editor of the Sheet to Viewer on 2026-12-09. No archive copy was made (copying would duplicate the linked forms, and the hub keeps the history), and there was no watch period (Nathan: "we can skip the watch entirely, josh and leslie already agreed to everything"). On 2026-12-09 the last two reads moved off the Sheet: checklists are published hub documents only (`listChecklists` has no Sheet fallback) and the Draft Rota is the hub's (`av_draft`, imported once by the first pull, migration 0197). Nothing the Sheet holds is shown anywhere now.

**A9 done 2026-12-09 (in code).** Removed: the Sheet fetch and `SHEET_URL` and `SHEET_PULL`; the `AV_IN_HUB` and `CREATIVE_IN_HUB` switches; mail's relay transport and the script fallbacks for sign-in, enquiry and leader alerts; the Schedule check page and every "Sheet and hub" comparison; the import-once rules (the importers are now seeders for dev, CI and tests, `ROTA_SEED=fixture`); "Make a new draft"; and, in PR #667, the endpoints `/api/hook`, `/api/links`, `/api/emails` and `/api/mail-prefs`. The pull is `refreshMirror`, and a lost database comes back from a backup (docs/BACKUPS.md, which now includes the rota mirror), never from the Sheet. Housekeeping always writes. `POST /api/worship-docs` and `SHEET_SECRET` were removed afterwards (2026-12-09): orders arrive by Resend inbound or "Add a file".

**Left for Nathan (A9):**

1. Set the inbound secrets (`RESEND_INBOUND_SECRET`, `WORSHIP_INBOUND_FROM`), send Josh the forwarder draft, send a test order from your own address and see it import.
2. Delete the `worshipTick` trigger and the web app deployment (then the Apps Script project).
3. Delete the Worker secrets `SHEET_URL` and `SHEET_SECRET` (nothing reads `SHEET_SECRET` now).
4. Archive the Sheet (rename it or move it to an archive folder, view only).

This is stage 5 to stage 10 written the way the Creative split did it
(`docs/CREATIVE-SPLIT-PLAN.md` step 5, docs/REFERENCE.md "Creative rota in the hub"), because
that shape worked: tables built and filled from the Sheet while dark, one writer, an overlay
that readers never notice, a two-switch cutover with the script first, a watch, then a freeze.
The AV rota is bigger (Roster, Training, Setup, sign-in, the draft and the housekeeping all hang
off it), so it is more steps, not a different method.

**Fast track (Nathan, 2026-12-08: "Fast-track it").** The timings below are shortened to days:
A1 to A4 are built back to back, the emails (E) move in parallel with a test send to Nathan
for each instead of two clean sends, and cutover day (A5) comes once the Schedule check and the
sign-in comparison have shown no difference for a few days of pulls, not four weeks. Accepted
with it: the cutover may land within three weeks of Christmas Eve. Kept: everything ships dark
first, cutover is the two switches with the same way back, and the Friday and Wednesday emails
are on the hub (or still on the script) before the script stops reading the rota.

Every step is its own PR, ships dark, and is safe to stop after. Nothing rota-changing ships
Thursday to Monday, and no switch moves within three weeks of a special service.

### The steps at a glance

Size: S is one short PR, M one solid PR with specs, L two or three PRs. "Switch" is what turns
the step on; all are off until Nathan says yes.

| Step                                                       | Size | Switch                                                                                                                                           | Undo                                                                         | Go signal                                                                                                  |
| ---------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| A0. Ready: restore rehearsal and Sheet tests               | S    | none                                                                                                                                             | nothing to undo                                                              | Done 2026-12-08: restore rehearsed (BACKUPS.md), all three rule tests in                                   |
| A1. Durable rota tables (built 2026-12-08)                 | L    | none (the import runs on every pull while `AV_IN_HUB` is off)                                                                                    | stop the import; the tables are unread                                       | The pull's comparison shows zero differences for two weeks                                                 |
| A2. One edit path and the overlay (built 2026-12-08, dark) | L    | Worker secret `AV_IN_HUB` (off: every write goes to the Sheet exactly as today)                                                                  | nothing to undo while off                                                    | Every caller of `setSlot` and friends goes through the one writer, with specs; a rehearsal on fixture data |
| A3. The Schedule check (built 2026-12-08)                  | M    | none (read only, shows on `/admin`)                                                                                                              | turn the card off                                                            | Four clean weeks of the check with the Sheet still master (stage 1's go signal)                            |
| A4. Roster, Training and Setup (C10) in D1                 | L    | same `AV_IN_HUB`                                                                                                                                 | delete the secret; sign-in reads Setup C10 again                             | `accessFor` gives the same answer from D1 and from the snapshot for every Roster row and every C10 name    |
| E. Emails off the script                                   | L    | one `MAIL_*` per kind (section 2)                                                                                                                | delete that switch, recreate that trigger                                    | Every Sunday email the script sends has a hub switch on and two clean sends behind it                      |
| A5. Cutover day                                            | S    | Script property `AV_IN_HUB`, then the Worker secret `AV_IN_HUB`                                                                                  | delete both, then settle what the hub changed (as the Creative "Going back") | A0 to A4 and E done, a weekday, no special service within three weeks, Nathan and one AV leader agree      |
| A6. Housekeeping jobs (built 2026-12-08)                   | M    | runs in report-only mode from A1; writes only once `AV_IN_HUB` is on                                                                             | turn the job off; the Sheet's job never stopped until A5                     | A month of "would add" reports matching what the Sheet's Monday job did, across one special service        |
| A7. Forms                                                  | M    | none new (the hub forms are on); each Google Form closes on its own                                                                              | re-open a form link                                                          | A quarter with no answer on a Google Form                                                                  |
| A8. Next Sunday offline (built 2026-12-08)                 | S    | none (on for leaders once built)                                                                                                                 | remove the page from the saved list                                          | A leader opens it in flight mode on a phone and sees the next Sunday's jobs                                |
| A9. Archive (done in code 2026-12-09)                      | S    | none (Nathan runs the Resend inbound test, deletes `worshipTick` and the deployment, deletes `SHEET_URL` and `SHEET_SECRET`, archives the Sheet) | none: there is no way back to the Sheet; restore from a backup               | Code done 2026-12-09: the hub reads nothing from the Sheet and calls nothing in the script                 |

### What each step does

**A0. Ready (done 2026-12-08).** Rehearse a restore of the daily R2 backup into a scratch D1 database and read a
few rows back (docs/BACKUPS.md). Add the three missing rule tests from stage 0: job alternation
(`af_balanceJobs_`, needs a hub rule too), special services with the Easter rule, and retiring
leavers after their last Sunday.

**A1. Durable rota tables.** New app-owned tables beside the mirror, named for AV so the Creative
tables stay separate: the Sunday rows with their six job slots, note, Standby and Learning; the
Roster fields the hub uses (status, last Sunday, services, max a month, the wishes K to R, gets
rota, guardian, email); Training per job; the Setup values (service names and times, swap date,
the specials table); and an append-only history table (who, when, field, old, new, source).
Each row has a version and "changed by". A one-off import style copy runs on every pull while
the switch is off (`importCreative` is the model) and compares each field, keeping a count.
Phones and the Roster notes (I) are not copied: they stay in the Sheet and its archive, by the
existing rule. Past Sundays are imported too, because milestones and "Your year" read them.
The mirror tables stay as they are; `MIRROR_TABLES` changes only at A5.

**A2. One edit path.** `src/lib/server/av-rota.ts` becomes the only writer, exactly as
`creative-rota.ts` is for Creative. Every hub write that today calls `setSlot`, `setNote`,
`setStandby`, `setLearning`, `setTraining`, `setRosterField`, `addRosterPerson`,
`setSetupValue`, `addSpecialService`, `setDraftCell`, `applyDraft`, `setAway` or `setMyWishes`
goes through it: the schedule grid, "Put them in", swaps (`writeBoth`), cover yes, ask in turn,
"I can make it after all", "I can't make it" clearing a cell, sign-offs and the draft. Off, it
calls the Sheet as today. On, it makes one guarded write with `expected` and the row version,
writes a history row, and answers the same shapes (`hubAvAction`, like `hubCreativeAction`).
`overlayAv` lays the tables over the snapshot before the mirror is written, so no screen reads
the new tables directly. Swaps and wishes, still Sheet-first after stage 4, move here. Built
2026-12-08 (migration 0195 adds Schedule H as `away`; docs/REFERENCE.md "AV rota in the hub"):
the Draft Rota tab's own cells (`setDraftCell`, `fillDraft`) stayed the Sheet's until 2026-12-09 (now `av_draft`), and with the
switch on "I can't make it" emails nobody and adds no Swap Log row, which step E must replace
before A5.

**A3. The Schedule check.** (Built 2026-12-08, read only: the card, `/admin/rota-check` and `av-check.ts`; settling a row is not built yet. docs/REFERENCE.md "AV rota in the hub".) The Away check (`/admin/away`) widened to every slot, Standby,
Learning, the Roster fields and Training: a "Sheet and hub" card on the AV Today, settled one
row at a time. Before the cutover it compares the Sheet with the import (the go signal for A5).
After it, it compares the hub with the Sheet's frozen copy, where a difference is expected and
only matters if someone goes back.

**A4. Roster, Training and Setup.** The parts of the Sheet that decide who may sign in. Setup
C10 (AV leaders) becomes a hub list that only admins change, on the Roles screen, audited, and
`accessFor` reads it once the switch is on; C12 (extra summary recipients) becomes the hub
setting EMAIL-PLAN already names. Roster D ("Gets rota") lands in the hub here too, which is
also what `MAIL_WEEK` needs. The coordinator Roster and Setup pages keep working, now writing
D1. Sign-in is the one place a mistake locks people out, so this step gets its own comparison:
for every Roster row and every C10 name, the D1 answer equals the Sheet's. Built 2026-12-08, the sign-in part: the C10 hub list, `accessFor` reading D1 once the switch is on, the comparison on every pull (docs/REFERENCE.md "AV rota in the hub"); the Roster and Setup pages writing D1 belong with A2.

**E. Emails off the script.** Section 2's order. It has to finish before A5, because once the
script stops reading the AV rota it can no longer build a Wednesday or Friday email. Calendar
invites go at A5 (Nathan's 2026-12-08 decision), once the dated emails carry calendar files.

**A5. Cutover day.** The Creative steps, for AV. Last look at the Sheet and a clean Schedule
check; Script property `AV_IN_HUB` = `on` (the script refuses AV writes with `moved`, stops
reading the rota for anything it still sends, and its `syncCalendar` trigger is deleted); within
minutes, the Worker secret `AV_IN_HUB` = `on`, and the next pull sets the hub's `hub_since` and
stops the import for good. Check by putting yourself on a far Sunday and taking it off: both
save at once, the Sheet does not change, the audit and history have the rows. Then two weeks of
watching cover, swaps, "I can't make it", sign-in and the Sunday emails, and then the script
freezes the AV tabs (warning-only protection, a header note, no values changed). The rule
"The Google Sheet is the master" in CLAUDE.md and the rota rules change in the same PR as the
switch instructions.

**A6. Housekeeping.** Worker jobs from the pull: add Sundays up to the end of next year, the
specials table with the Easter rule (`sp_plan_`, `sp_easter_` ported with A0's tests), retire
leavers after their last Sunday, and the Monday problems report folded into the leaders'
summary. Each runs in report-only mode from A1 ("would add 2 Sundays") so its output can be
compared with the Sheet's Monday job for a month, then writes once `AV_IN_HUB` is on. Built
2026-12-08 (migration 0196, docs/REFERENCE.md "Housekeeping"). The Sheet's own Monday job must
stop adding rows at A5. The capacity table and unmet-wishes list of its email are not ported.

**A7. Forms.** The hub screens are already on. After A5 they write D1 through the one writer
instead of the Sheet. The remaining Google Forms (swap, away, check-in, training, problem, join)
close one at a time after a quarter with no answers; join is already `/try`. The leader alerts
from them move with step 9 of the email order.

**A8. Saturday safety net.** Decided 2026-12-08: if the hub is down on a Saturday, the
fallback is the emails people already have from the week (the Wednesday email, the Friday and
special reminders, the calendar files in them), which is what tells people to be there anyway.
One small addition: a last-good copy of the next Sunday (services, jobs and first names, the
same as the leaders see on Today, no contacts) that the service worker keeps on a leader's phone
under its saving rules (`isSavedPath`, one person at a time, never anything under `/admin`),
so a leader can open it with no signal or with the hub down. A change made while the hub is down
is passed on by message and entered once it is back. There is no nightly mirror Sheet.
Built 2026-12-08: `/my/next-sunday` (docs/REFERENCE.md "Next Sunday offline"). Still to see:
the go signal on a real phone.

**A9. Archive.** Decided 2026-12-08: the end state is the Sheet archived with its backups, not a
mirror. After A5's two-week watch and the freeze (that frozen copy is the short run-in), take a
final copy into church storage (Drive, owned by the church account in docs/OWNERSHIP.md), set
the Sheet to view only, and delete every trigger except the worship import (`worshipTick`), which
stays until the hub takes the planner's email itself (Resend inbound, built 2026-12-09, docs/SWITCH.md
"Worship orders by email"). Once a test email imports, that last trigger goes too ("Left for Nathan"
above); Creative split answer 18 kept it only until then. The formula tabs (This Sunday, By Person, Dashboard, Tally) stop
updating then; the hub's own pages cover them (section 2). The script's own fault alerts end
here.

### What the Sheet is during all this

Until A5 the Sheet is the master and nothing a volunteer sees changes: steps A1 to A4 only add
tables, comparisons and a switch that is off. From A5 the hub is the master and the Sheet is a
frozen copy for a short run-in, then an archive (A9). There is no way back to the Sheet since A9 (2026-12-09): the switches and the comparison page are gone, and a lost database comes back from a backup.

## 4. What the Sheet is at each stage

| After stage | The Sheet is                                                                                        | The hub is                                                                                                                    |
| ----------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Today       | AV master; sends every email but sign-in; owns the forms' writes, calendar invites and housekeeping | The everyday screen for edits, drafts and cover, writing through the Sheet; owns checklists, away dates and the Creative rota |
| 3           | Master                                                                                              | Where drafts and cover come from                                                                                              |
| 5           | Master for the edit history and for hand-edits; hub-first for Schedule columns B to K               | Master for Schedule B to K, away, wishes                                                                                      |
| 7           | Master only of what the hub has not taken                                                           | Master of data, sender of mail                                                                                                |
| 9           | Frozen read-only copy (the run-in after A5); no nightly rebuild                                     | Master                                                                                                                        |
| 10          | A read-only report or an archive                                                                    | Master                                                                                                                        |

## 5. Data model changes in D1 (described, not written)

Today the rota mirror tables (`MIRROR_TABLES`, `src/lib/backup-format.ts`) are replaced on
every sync. Everything else is app-owned and survives it (docs/REFERENCE.md "Rota sync" has the list,
which has grown a lot since this plan was first written). A master app needs durable rota
tables, so the first change is that the sync stops replacing them.

- **Durable people, services, away, training.** Stop treating them as a copy. Add created,
  updated and "changed by" columns, and an integer version per row so two edits cannot
  silently overwrite each other (the Sheet's `expected` check already works this way).
  Checklists are already durable documents.
- **Change history table.** One append-only table for every edit: who, when, which field,
  old value, new value, source (hub, Sheet, form, system). Replaces the Change Log tab for
  rota edits. Needed for undo.
- **Draft rota table.** Only if drafts need saving between visits. Today a draft is computed
  on demand and nothing is stored until accepted, which is simpler; keep that unless
  coordinators ask.
- **Rules as data.** Per person: services allowed, max a month, never-on Sundays, not two
  weeks running, serve with and not with. Today these are Roster columns K to R; they
  become typed columns, not free text.
- **Away dates.** Decided 2026-12-03, built and on since that day: `away_dates` (migration 0126) holds single
  days, stretches and "never the Nth Sunday" patterns with who set them, ended never deleted,
  behind the Worker secret `AWAY_HUB` (docs/REFERENCE.md "Away dates in the hub").
- **Email outbox.** Built differently (2026-12-08): `member_mail` is the once-only claim per
  person and kind, `email_sends` holds counts, and `/admin/emails?view=history` shows what went.
  No recipient list is kept beyond the claim.
- **Forms answers.** One generic table with a kind: submitted time, answers as JSON, how
  it was applied.
- **Special services table.** The yearly list with a named-day rule (an Easter-based rule
  needs a computed date) plus the times.
- **Settings table.** Setup values: service names, times, swap date, coordinators. Hub
  settings (`documents`) already hold some app-side settings.
- **Snapshots.** The daily R2 backup already covers app-owned tables; once the rota is
  durable it is covered too (`MIRROR_TABLES` moves out). Test a restore before stage 5.

D1 limits to check before stage 5 (not confirmed against current docs): database size,
rows per query, CPU time per request. The rota is small (a few dozen people, a few hundred
rows a year), so size should be fine.

## 6. Risks and how each is reduced

| Risk                                                                     | How it is reduced                                                                                                                                                        |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Coordinators lose the habit of hand-editing a cell                       | Keep the Sheet editable until stage 9. The hub's schedule grid already works like the Sheet (tap a cell, pick a name, Save). Never remove a way to fix a mistake quickly |
| The wrong person is scheduled because a rule was lost in the port        | Stage 0 tests. Run the hub's draft against the Sheet's draft on real weeks and explain each difference before the Sheet's own draft is retired                           |
| Email deliverability from a new sender (spam folder, daily limits)       | Move one email type at a time. Use a church domain with proper sender records. Keep the Sheet sending as a fallback. Count what bounces                                  |
| Volunteers miss things when the email changes                            | Audience is 14 to 50, phone first. The Wednesday email stays an email. Test each change with a real volunteer before it ships                                            |
| One maintainer                                                           | Write the rules and the runbook as the work goes. Give the church a second person who can deploy and read logs. Keep the stack small                                     |
| Data loss                                                                | History table, daily D1 backup to R2, and the archived Sheet give three copies. Test a restore once before stage 5                                                       |
| D1 limits or an outage                                                   | Keep the Sheet as an emergency copy until stage 10. The hub already falls back to its last good copy; keep that behaviour                                                |
| Formulas other people rely on (This Sunday, By Person, Dashboard, Tally) | Ask who still opens each tab. They freeze at the archive; the hub pages replace them                                                                                     |
| Two masters disagree during stages 4 and 5                               | Name one lead per field at each stage. Log every conflict. A coordinator settles it in one tap                                                                           |
| Google changes something (Apps Script limits, form behaviour)            | Stages that reduce Google dependency also reduce this risk; do not rush them for that reason alone                                                                       |
| A bug ships on a Saturday                                                | No rota-changing releases between Thursday and Monday. Every change flag-gated and off by default                                                                        |

## 7. What should not move (and why)

- **Google Calendar invites** were on this list; Nathan chose hub only on 2026-12-08, so they
  go at cutover (section 3a, A5) and calendar files plus the feed replace them.
- **The Wednesday email as a habit.** Even when the hub builds it, it stays an email.
- **The master data for any field before the hub can edit it well.** Do not take over a
  column just because the hub can show it.
- **Form-based entry for people who do not sign in.** The Google Forms stay until the hub
  forms are proven (stage 6).
- **The backup copies.** A second place that holds the rota matters more than where it lives.
- **Church-owned email addresses and people's contact details.** The hub should not become a
  contact book that is easy to export. Keep contact data in one place with narrow access.
- **Anything that would need sending as another person.** The hub never signs or sends for a
  coordinator; it drafts, a person approves.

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
| 6     | Hub forms work on a phone for a volunteer without help                                                                               |
| 7     | The new sender passes inbox tests on the common mail providers; a bounce report exists; sign-in emails delivered cleanly for a month |
| 8     | The hub's housekeeping report matched what the Sheet's job did for a month, across one special service                               |
| 9     | Two quarters at stage 8 with no hand-edit conflicts; coordinators say they no longer open the Sheet to edit                          |
| 10    | One full year of rota has run from the hub; an archive copy exists in church storage                                                 |

## 9. Decisions (rewritten 2026-12-08)

### Decided by Nathan, 2026-12-08

1. **The leaders agree.** Josh and Leslie agree to the AV rota moving into the hub ("they
   agree").
2. **Saturday fallback: the week's emails.** "We send out emails throughout the week so people
   know to be there." If the hub is down on the Saturday before a service, people already have
   the Wednesday email, the reminders and the calendar files. Small safety net: a last-good copy
   of the next Sunday leaders can open offline (section 3a, A8).
3. **Archived, not a mirror.** At the end the Sheet is archived with its backups (A9). No
   nightly mirror stage; the frozen copy after cutover is the only run-in.

Also settled earlier: the sender (Resend from the church's media address, 2026-12-08), away
dates in D1 (built and on, 2026-12-03), hub-only email including no Google invites
(2026-12-08), and the worship import staying in the script (Creative split answer 18).

### Recommendations taken (Nathan, 2026-12-08: "Do it")

| #   | Decision                                  | Decided                                                                                                                                                                                                                                                                                                               |
| --- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4   | Who signs off each go?                    | **Nathan plus Josh or Leslie** for the switch-on of `AV_IN_HUB` (A2/A4), cutover day (A5) and the archive (A9). Steps that only add tables or comparisons (A0, A1, A3, A6 report-only, A8) are Nathan's alone. The Media head is told, not asked.                                                                     |
| 5   | Old Google invites at cutover             | **Leave them, say so once.** `syncCalendar` is deleted at A5; events already on people's calendars stay (deleting them emails everyone a cancellation), and one line in the next Wednesday email says old invites no longer update and points to the calendar feed.                                                   |
| 6   | How long is rota history kept, and where? | **All of it, in the hub, for good.** Past Sundays are imported at A1 (milestones and "Your year" read them), the history table keeps every change from A2 on, and the R2 backups follow docs/BACKUPS.md. The archived Sheet, with its Change Log and other log tabs, goes to church storage and is kept, not deleted. |

Not blocking: who the second person is who can deploy and read logs, and whether a rota change
may ever take effect without a leader's tap (today it never does; keep that).
