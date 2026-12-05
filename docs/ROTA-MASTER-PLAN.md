# Plan: the hub becomes the rota master

Written 2026-11-21, refreshed 2026-12-02 against what is built. A plan only: nothing here is
decided, and the Sheet is still the master (CLAUDE.md, "The Google Sheet is the master").
Section 9 lists what the maintainer needs to choose first.

## 1. The idea in plain words

Today the Google Sheet is the master and the hub keeps a synced copy in D1 (contract v1,
revision 1.7, signed both ways). Volunteers and coordinators already do most things in the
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
2026-12-02; docs/REFERENCE.md section names are in quotes.

### Editing and data

| Job the Sheet does                                                                                 | Where (module, function)                                                                                    | Hub today                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schedule editing: one row per service, six job slots plus Photo and Video, note, Standby, Learning | The Schedule tab; `onEdit` and `hk_logChange_` log each change                                              | Coordinators edit on `/admin/schedule` (grid, board, side panel) through `setSlot`, `setNote`, `setStandby`, `setLearning`. The Sheet holds the result                                                                                                   |
| Away dates per service row                                                                         | Schedule H; `swap_addAway_`, `hk_awayWarnings_`, `hk_awayToast_`                                            | `/my/availability` sends `checkIn` (behind `FORMS_IN_APP`); "Mark away" sends `setAway`. Nothing stored in D1, by rule                                                                                                                                   |
| Roster: who is On rota, services, max a month, wishes, contact                                     | Roster A to R; `setupRosterWishes_`, `hk_maxChoices_`                                                       | `setMyWishes` writes K to R of the person's own row. Coordinators also add people and edit status, last date, email, services and max a month (`addRosterPerson`, `setRosterField`, contract 1.8, `/admin/roster`). Never phones, notes or a deleted row |
| Training states per job                                                                            | Training tab; `syncTrainingRows`, `af_readTraining_`                                                        | Sign-offs and the Training board write `setTraining`, up only                                                                                                                                                                                            |
| Setup: service names, times before and after the swap date, coordinators (C10), extra recipients   | Setup tab                                                                                                   | `/admin/setup` edits service names, times and the swap date (`setSetupValue`, contract 1.8). Coordinators (C10) and extra recipients (C12) stay in the Sheet                                                                                             |
| Special services (Christmas Eve, Maundy Thursday and so on), yearly table                          | `sp_plan_`, `sp_parseTimes_`, `sp_easter_`, `syncSpecialServices_`, `addSpecialService` (`housekeeping.gs`) | "Add a special service" on `/admin/setup` calls the Sheet's own `addSpecialService` (contract 1.8). The yearly table stays in the Sheet                                                                                                                  |
| Adding Sundays up to the end of next year; hiding past rows                                        | `mondayHousekeeping_`, `hidePastScheduleRows_`                                                              | Not built. Adding rows would become a scheduled job; hiding is not needed                                                                                                                                                                                |
| Retiring leavers after their last Sunday                                                           | `retirePastLeavers_`, `keepOnRotaUntil_`                                                                    | Read only; the draft helper already leaves out anyone past their last date                                                                                                                                                                               |
| Checklists per job and service, arrive-by minute                                                   | Checklists tab; `ck_find_`, `ck_arrivalMinute_`, `ck_parseChecklist_` (`extras.gs`)                         | **Moved.** Checklists are hub documents ("Checklists"); the Sheet tab is a copy and is never written                                                                                                                                                     |
| Named ranges and the dropdown lists                                                                | `ranges.gs` (`nr_ensure_`), `setupRolePickLists_`                                                           | Not needed                                                                                                                                                                                                                                               |
| Styling, colour keys, protections                                                                  | `style.gs` (`styleAllTabs`, `ST_KEYS_`)                                                                     | Not needed (the hub has its own design system)                                                                                                                                                                                                           |

### Planning logic

| Job                                                                                                                                                                                                                       | Where                                                                                           | Hub today                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Draft rota generation                                                                                                                                                                                                     | `fillDraftRota`, `applyDraftRota`, `af_plan_` (`planning.gs`)                                   | **Built.** `/admin/draft` and `src/lib/rota-draft.ts` (pure, tested): suggestions for 4, 8 or 12 weeks with reasons and a runner-up; "Accept" and "Accept all" go live as `setSlot` calls                                                                     |
| Fairness rules: fewest assignments, longest since last served, monthly cap (Roster L), services allowed (K), never-on Sundays (N), not two weeks running (O), serve with / not with (P, Q), learning at most once a month | `af_plan_`, `af_unmetWishes_`, `AF_LEARN_PER_MONTH_`                                            | Mostly ported into `rota-draft.ts` with tests, plus buddy pairing for newcomers. The draft fills open jobs only, so "learning at most once a month" has no hub rule yet. Not yet compared side by side with the Sheet's draft on real weeks (stage 3's check) |
| Job alternation between two people trained on the same jobs                                                                                                                                                               | `af_balanceJobs_`                                                                               | Check: no rule in `rota-draft.ts` names it. Needs a test either way                                                                                                                                                                                           |
| Swap and cover suggestions                                                                                                                                                                                                | `swap_candidates_` (sorts: backups last, at-limit, fewest in eight weeks, longest since served) | **Built.** `CoverPicker` (`/my`, `/go/cant`), "Ask <name>" on `/admin`, and swaps (`/my/swap`) that change nothing until a coordinator approves                                                                                                               |
| "Can't make it"                                                                                                                                                                                                           | `swap_cantMakeIt_`, `onSwapSubmit_`                                                             | Hub runs it through `cantMakeIt`; the Sheet still sends the coordinator email. Not yet used live on purpose                                                                                                                                                   |
| Capacity and shortage counts                                                                                                                                                                                              | `hk_capacity_`, `dg_summary_`                                                                   | **Built** as queries: `/admin/health`, `/admin/report`, the "Needs you" queue                                                                                                                                                                                 |
| Invite replies counting as a "no"                                                                                                                                                                                         | `cal_syncReplies_`, `cal_rsvpAlert_`                                                            | Not built; depends on Google Calendar (see below). The hub has "I'll be there" instead, and "Not yet" is not a no                                                                                                                                             |

### Emails (all sent by Apps Script `MailApp`)

The hub sends no email today and has no sending path. It can build the three short emails
(`POST /api/emails`, words edited on `/admin/emails`), but only the script's preview
functions call it.

| Email                                                              | Trigger                             | Function                                                                                 | Hub today                                    |
| ------------------------------------------------------------------ | ----------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------- |
| Team email, with "Also this week" and "Later on Sunday"            | Wed 9 am                            | `sendWeeklyEmail_` (`weekly_email.gs`)                                                   | Built (short version), dormant               |
| Personal Friday reminder with the job checklist                    | Fri 9 am                            | `sendFridayReminders_`                                                                   | Built (short version), dormant               |
| Special-service reminder, two days before                          | Daily 9 am                          | `sendSpecialReminders_`                                                                  | Not built                                    |
| Monthly summary to coordinators, with the shortage box             | 1st, 8 am                           | `sendMonthlyDigest_`, `dg_buildHtml_`                                                    | Built (short version), dormant               |
| Quarterly away-dates request                                       | 1st, 9 am (acts Dec, Mar, Jun, Sep) | `sendAvailabilityRequest_`                                                               | Not built; would point at `/my/availability` |
| Monthly PDF poster, with booth cards                               | 25th                                | `sendMonthlyPoster_`, `pst_buildHtml_`                                                   | Not built                                    |
| "Your next 3 months" per person                                    | 25th, 10 am                         | `sendMyDates_`, `md_html_`                                                               | Not built; the calendar feed covers part     |
| December thank-yous                                                | 20th                                | `sendThankYous_`, `ty_counts_`                                                           | Not built; in-app thanks exist               |
| Monday housekeeping report                                         | Mon 7 am                            | `hk_problems_`, `hk_problemsHtml_`                                                       | Partly: rota health and "Needs you"          |
| Coordinator alerts: cover needed, form answers, problems, failures | On submit or on error               | `swap_cantMakeIt_`, `onJoinSubmit`, `onTrainingSubmit`, `onProblemSubmit`, `sendFailed_` | In-app notices exist; email still the Sheet  |
| Sign-in link and "Try a Sunday" notice                             | On request from the hub             | `sendSignIn`, `notifyEnquiry` (`site.gs`)                                                | The hub asks; the Sheet sends                |

Push to phones is built and off (docs/REFERENCE.md "Install and push"). It can carry some alerts but
does not replace email.

### Forms, calendar, logs

| Job                                                                                       | Where                                                                                               | Hub today                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Six Google Forms: swap, away, check-in, join, training, problem                           | `forms.gs`, `checkin.gs`, `join.gs`, `training.gs`, `problems.gs`                                   | Check-in, training and problem are hub screens, dormant behind `FORMS_IN_APP` and `SITE_FORMS`; away is `/my/availability`; swap is `/my/swap`; join is the public `/try` form (D1 `enquiries`). All except swap and join still go through the Sheet's form code |
| Form lists refreshed weekly                                                               | `swap_refreshChoices_`, `refreshFormTexts`, `refreshAwayForm`, `jn_refreshDates`, `tf_refreshNames` | Disappear once the Google Forms close                                                                                                                                                                                                                            |
| Calendar invites, with an 8-week window                                                   | `syncCalendar_`, `cal_buildDesired_`, `cal_diff_` (`extras.gs`)                                     | Per-person `.ics` feed built (docs/REFERENCE.md "Calendar feed"), off until `LINK_SECRET` is set. No replies                                                                                                                                                     |
| Change Log, Swap Log, Join Log, Training Log, Problem Log, Check-in Log, Availability Log | `hk_logChange_`, the form handlers                                                                  | `/admin/logs` mirrors four; `audit` records every hub write                                                                                                                                                                                                      |
| Weekly backup (newest 8 kept)                                                             | `weeklyBackup_`                                                                                     | Daily D1 backup of app-owned tables to R2 (`docs/BACKUPS.md`). The rota mirror is rebuilt from the Sheet, so it is not the safety net yet                                                                                                                        |
| Formula tabs: This Sunday, By Person, Dashboard, Tally                                    | `hk_comingUpFormula_`, `hk_byPersonIndexFormula_`, `ranges.gs`                                      | Mostly covered: `/admin`, `/admin/schedule`, `/admin/people/<name>`, `/admin/health`, `/admin/report`. Ask coordinators which tab they still open, and why                                                                                                       |

## 3. What moves, and in what order

Each stage is small, reversible, and has a way to run the old and the new together.
Do not start a stage until the one before has run clean for at least a month, and not
within three weeks of a special service.

| Stage                                 | What changes                                                                                                                                                        | Old and new side by side                                                                                         | How to undo                                                   | Status (2026-12-02)                                                                                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0. Measure                            | Write each rule in section 2 as a plain-language test, using real past rotas (names replaced). No behaviour change                                                  | The Sheet only                                                                                                   | Nothing to undo                                               | Mostly done for the draft (`rota-draft.spec.ts`). Missing: job alternation, special services, leavers                                                                          |
| 1. Read parity                        | The hub shows everything the Sheet's views show from D1. Coordinators stop needing the Sheet to look things up                                                      | A "diff" page compares hub numbers to the Sheet's numbers each night                                             | Turn the page off                                             | Views built; the nightly diff page is not                                                                                                                                      |
| 2. Move the building, not the sending | The hub builds each email from D1 and the Sheet sends it, one email at a time                                                                                       | For a month both prepare it; only the Sheet sends. A coordinator compares them                                   | Switch that email back to the Sheet's own builder             | Three short emails built and previewable; none switched over                                                                                                                   |
| 3. Planning in the hub                | Drafts and cover suggestions come from the hub                                                                                                                      | Same inputs, two outputs, a diff of who differs and why                                                          | Stop showing the hub's draft                                  | Further than planned: coordinators already apply drafts from the hub. The side-by-side diff was skipped                                                                        |
| 4. Away dates and swaps               | Away, "Can't make it", swaps and wishes are hub-first, then written to the Sheet by the existing actions                                                            | Writes go to both; a nightly check finds any difference                                                          | Flip the lead back to the Sheet; D1 is rebuilt from the Sheet | Away dates built hub-first behind `AWAY_HUB` (2026-12-03, off): D1 first, then `setAway`; the Away check lists differences. Swaps and the other wishes still write Sheet-first |
| 5. The hub keeps the rota             | The sync stops replacing the rota tables (section 5). Coordinators edit in the hub; the Sheet cell is written after by an action. Hub is master for Schedule B to K | Sheet hand-edits still arrive through `siteEditNotify`; conflicts show in `audit` and a coordinator settles them | Back to Sheet-first: stop accepting hub edits                 | Not started. This is the real switch-over                                                                                                                                      |
| 6. Forms in the hub                   | Check-in, away, training and problem write to D1 first; the Google Forms stay open for one quarter                                                                  | Both open; answers from the old form are copied in by the existing handlers                                      | Re-open the form links; they never closed                     | Screens built and dormant (`docs/SWITCH.md`)                                                                                                                                   |
| 7. Own the emails                     | The hub sends through a church-owned sending path (section 9), starting with sign-in emails                                                                         | Sheet sender stays as the fallback for each email until the new one has delivered cleanly for a month            | Switch a single email type back                               | Not started; needs the sender decision. The longest piece                                                                                                                      |
| 8. Housekeeping in the hub            | Adding Sundays, special services (Easter rule), retiring leavers and backups run as Worker scheduled jobs                                                           | Hub job writes a report of what it would change for a month while the Sheet's job still runs                     | Turn the job off; the Sheet's job never stopped               | Not started                                                                                                                                                                    |
| 9. Sheet becomes a mirror             | The hub is master for everything; a nightly job writes a copy to the Sheet for anyone who likes it                                                                  | Hub master, Sheet a write-only copy                                                                              | Re-enable Sheet-first (data comes back from the copy)         | Not started                                                                                                                                                                    |
| 10. Archive or read-only report       | The Sheet stays as a read-only report or is archived with its backups                                                                                               | Not needed                                                                                                       | Restore from the last copy                                    | Not started                                                                                                                                                                    |

Stages 1 to 3 change nothing a volunteer would notice. Stages 4 and 5 are the first ones
that change who is "right" when two people disagree. Stages 6 to 10 are optional and can
stop anywhere.

Suggested next step: finish stage 1 (the nightly diff), then decide section 9's questions 3
and 11 (the sender and the Saturday fallback), because stages 5 and 7 cannot start without
them.

## 3a. What stage 5 needs (written 2026-12-03, not started)

Stage 4 made away dates hub-first. Stage 5 makes the Schedule itself hub-first. Before it can
start:

- **Durable rota tables.** `services` and its slots stop being replaced by the sync. Each row
  gets a version and "changed by", and `MIRROR_TABLES` loses them (section 5). The backup and a
  tested restore come first.
- **One edit path.** Every hub edit (Schedule grid, "Put them in", swaps, the draft's copy,
  cover) writes D1 in one guarded statement with the expected value, then `setSlot`, recording
  the Sheet's answer on the row: the shape `away_dates` uses now.
- **Sheet hand-edits.** `siteEditNotify` already tells the hub when a cell changes. In stage 5
  that ping becomes a proposed change: applied when the hub row still holds what the Sheet had
  before, otherwise listed as a conflict for a coordinator, like the Away check.
- **A Schedule check.** The nightly comparison, widened from away dates to every slot, with the
  same "settle one at a time" page. Four clean weeks of it is the go signal (section 8).
- **History.** The change history table (section 5), so an edit can be undone without the
  Sheet's Change Log.
- **What stage 4 left.** Swaps and the other wishes (serve with, not with, services) still write
  Sheet-first; move them with the Schedule, not before.

## 4. What the Sheet is at each stage

| After stage | The Sheet is                                                                          | The hub is                                                                                  |
| ----------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Today       | Master; sends every email; owns the forms, calendar and housekeeping                  | The everyday screen for edits, drafts and cover, writing through the Sheet; owns checklists |
| 3           | Master                                                                                | Where drafts and cover come from                                                            |
| 5           | Master for the edit history and for hand-edits; hub-first for Schedule columns B to K | Master for Schedule B to K, away, wishes                                                    |
| 7           | Master only of what the hub has not taken                                             | Master of data, sender of mail                                                              |
| 9           | A mirror, rebuilt nightly. Hand-edits are discouraged and flagged                     | Master                                                                                      |
| 10          | A read-only report or an archive                                                      | Master                                                                                      |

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
- **Away dates.** Decided 2026-12-03 and built: `away_dates` (migration 0126) holds single
  days, stretches and "never the Nth Sunday" patterns with who set them, ended never deleted,
  behind the Worker secret `AWAY_HUB` (docs/REFERENCE.md "Away dates in the hub").
- **Email outbox.** Every email the system means to send: kind, recipients, status,
  attempts, sent time. Gives retries and a "what did we send" record. `email_sends` holds
  counts today, never who; an outbox would hold recipients, so it needs narrow access.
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
| Data loss                                                                | History table, daily D1 backup to R2, and the Sheet mirror give three copies. Test a restore once before stage 5                                                         |
| D1 limits or an outage                                                   | Keep the Sheet as an emergency copy until stage 10. The hub already falls back to its last good copy; keep that behaviour                                                |
| Formulas other people rely on (This Sunday, By Person, Dashboard, Tally) | Ask who still opens each tab. Leave the formula tabs working on the mirror at stage 9                                                                                    |
| Two masters disagree during stages 4 and 5                               | Name one lead per field at each stage. Log every conflict. A coordinator settles it in one tap                                                                           |
| Google changes something (Apps Script limits, form behaviour)            | Stages that reduce Google dependency also reduce this risk; do not rush them for that reason alone                                                                       |
| A bug ships on a Saturday                                                | No rota-changing releases between Thursday and Monday. Every change flag-gated and off by default                                                                        |

## 7. What should not move (and why)

- **Google Calendar invites, at first.** Volunteers use the invite replies and their phone
  calendars. The feed supplements but does not replace the reply behaviour.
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

## 9. Open questions for the maintainer

1. Which coordinators decide each stage, and how much of their time can each stage ask for?
2. Should the hub stay the front door only, with the Sheet kept as the master for good?
   Stages 1 to 4 are worth doing either way. Is that the right place to pause?
3. Where would the church want email to come from (a Workspace address, a dedicated Gmail,
   or a church domain with a sending service)? Who holds the login?
4. Who is the second person who can deploy and read logs if the maintainer is away?
5. Which of the Sheet's formula tabs does anyone still open, and for what?
6. Will the Google Forms keep running in parallel, and for how long?
7. Calendar invites: keep the Google Calendar path, or move to the feed and drop the
   reply-based "no" alerts?
8. How long does the church want the old rota history kept, and where?
9. Is a rota change allowed to take effect without a coordinator tapping a button?
   (Today the draft never applies itself.)
10. What does "done" look like: Sheet archived, or Sheet kept as a mirror for good?
11. Is it acceptable that the hub is the only place to edit from stage 5, even when it is
    down? What is the manual fallback on the Saturday before a service?
12. May away dates live in D1 once the hub is master? Today the rule is Sheet only.
