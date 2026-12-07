# Team audiences: who gets which email and which screen (audit and plan)

Status: **approved and building (Nathan, 2026-12-03: "do all", so every question takes its
default).** Slice 6 (moving people) is Nathan's, in the hub or the Sheet. Written 2026-12-03 from `main` at
`28d51799` and the rota script as committed in `crestview-church/AV Rota` at `4f2a927`.
No Sheet cells, script properties or triggers were read or changed, and no email was sent.

This is the email and rota half of the team work. `docs/TEAMS-PLAN.md` already covers team
membership, levels, nav focus and the home page; this doc uses its words (`team_members`,
`teamsFor`, `av`, `creative`, `worship`) and does not repeat it. What comes after it (team
leaders' desks, a Creative rota of its own, Creative emails) is `docs/CREATIVE-SPLIT-PLAN.md`.

## The problem in one paragraph

The script has one idea of a person: Roster C "On rota" means "send me everything AV", and
Roster D "Gets rota" means "send me the Wednesday rota". There is no team anywhere in the
script. So a Creative person who should be scheduled for Photo or Video has two bad choices:
be On rota and get the AV away request, check-in, December thanks and "my dates" emails, or be
Not on rota and be impossible to pick in the hub's Photo and Video lists (and, see finding 1,
unable to get a sign-in email). The hub is further along (it has teams), but several surfaces
still treat "On rota" as "AV".

## Findings to act on first

1. **People who are Not on rota cannot get a sign-in email.** The hub sends sign-in emails
   through the script's `sendSignIn` action (`src/lib/server/auth-instance.ts:24`). The script
   only sends if the address matches a Roster row that is **On rota**
   (`Code.gs:9591`), and the hub swallows the `not_found` answer on purpose
   (`auth-instance.ts:25`). So the hub decides someone may sign in (a `team_members` row, a
   grant, Setup C10), the sign-in screen moves on as usual, and no email arrives. This hits
   the two Creative members added today, both pastors, the Worship Director's row if it is
   ever Not on rota and not in C10, and every worship-team member off the Roster. Found by
   reading the code; not tried live. Fix: slice 1 below.
2. **The Creative "tell us what you can do" nag.** `trainingAsked` (`for-you.ts:470`) only
   looks at Camera, Sound, ProPresenter and Stream, so a Photo or Video person with only
   Creative marks gets "Tell us what you can do" in For you on every visit, and `training`
   is a push kind.
3. **The directory groups Photo and Video slot holders as AV.** `loadDirectory` passes
   `services: []` to `teamsFor` (`profiles.ts:510`), so Creative is derived from Training
   marks only, and anyone On rota with no derived team is put in AV (`profiles.ts:513`).
   Separately, `teamInputsFor` looks up Training by rota name only (`team-members.ts:~245`)
   while `trainingRow` matches full name first (`training-paths.ts:241`); check live whether
   derived membership is silently missing.
4. **Staff who receive the rota are a real audience, not a leak.** Two pastors and the
   Worship Director are Not on rota with Gets rota = Yes on purpose (Roster notes say so),
   and they use their church staff addresses. Keep that.

## Audit 1: every email the script sends

Line numbers are `Code.gs` (built from `weekly_email.gs` and `modules/*.gs` by
`build_code.py`). "On rota" = Roster C, "Gets rota" = Roster D = `Yes`, "email" = Roster H.
Every send goes through `send_` (`Code.gs:914`); `TEST_MODE` is false.

| #        | Email                                                                                | When                                                 | Who gets it today (the rule)                                                  | Team issue                                                                              |
| -------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1        | Wednesday rota (`sendWeeklyEmail_`, :1101)                                           | Wed 9am                                              | Gets rota and an email (:1076), any status                                    | Whole-team rota with a Photo/Video line. Creative people get it only if D = Yes.        |
| 1b       | Wednesday, short (`slim_sendEachSet_`, :9789)                                        | Same, `SLIM_EMAILS` on (it is)                       | Same list; the hub builds one email each                                      | Content is shaped by the hub, not by team                                               |
| 2        | Friday reminder (`main_fridayOne_`, :1249)                                           | Fri 9am                                              | Anyone named in that Sunday's job cells, Photo and Video included, any status | Fine for Creative: it follows the slot                                                  |
| 3        | Friday standby / learning (:1225)                                                    | Fri 9am                                              | Names in Schedule J and K                                                     | AV only by nature                                                                       |
| 3b       | Friday, short (:1144)                                                                | Same, `SLIM_EMAILS` on                               | Everyone with a job, learners, standby                                        | Hub-built                                                                               |
| 4        | Monthly coordinators' summary (`sendMonthlyDigest_`, :2469)                          | 1st, 8am                                             | Setup C10 coordinators plus Setup C12 extras                                  | Job-cover table ignores Photo/Video                                                     |
| 5        | Away request, next quarter (`sendAvailabilityRequest_`, :3017)                       | 1st, 9am, quarter starts only                        | On rota and an email (:3016)                                                  | Goes to anyone On rota, so to Creative people if they are On rota                       |
| 6        | "I can't make it" alert (`swap_cantMakeIt_`, :3105)                                  | Swap form or hub `cantMakeIt`                        | Coordinators                                                                  | Handles Photo/Video ("cover by hand", :3098)                                            |
| 7        | Away-clash alert (`onAvailSubmit_`, :3153)                                           | Availability form                                    | Coordinators                                                                  | Reads Schedule columns 2 to 7 only, so a Photo/Video clash is missed                    |
| 8        | Calendar invites (`syncCalendar_`, :3415, :3431)                                     | Daily 5am, real guests only with `CALENDAR_LIVE=yes` | People in job cells, learners too                                             | Photo/Video get one whole-Sunday event. Title says "Crestview AV" on purpose.           |
| 8b, 8c   | Calendar problems, "said no to an invite" (:3449, :4261)                             | During the sync                                      | Coordinators                                                                  | none                                                                                    |
| 9        | Monthly poster PDF (`pst_sendWithAttachment_`, :4040)                                | 25th, 9am                                            | Coordinators plus Setup C12                                                   | Not checked for Photo/Video                                                             |
| 10       | "My dates" (`sendMyDates_`, :4379)                                                   | 25th, 10am                                           | On rota, email, a job in the next 3 months (`md_people_`, :4331)              | `personJobs_` (:4301) reads service slots only, so a Photo/Video-only person is skipped |
| 11       | December thank-you (`sendThankYous_`, :4124)                                         | 20th, 10am, December                                 | On rota, email, at least one slot this year                                   | `ty_counts_` (:4291) ignores Photo/Video, so Creative Sundays are not thanked           |
| 12, 13   | Team check-in and reminder (`sendTeamCheckIn`, :4750; :4771)                         | Manual                                               | On rota, email, serving the coming Sunday (`servingOn_`)                      | Goes to Creative people if On rota                                                      |
| 14       | Check-in summary (`ci_apply_`, :4720)                                                | Check-in form or hub `checkIn`                       | Coordinators                                                                  | Clash check misses Photo/Video                                                          |
| 15       | New volunteer (`jn_handle_`, :5159)                                                  | Join form                                            | Coordinators                                                                  | none                                                                                    |
| 16       | Training answers (`tf_handle_`, :5423)                                               | Training form or hub `trainingUpdate`                | Coordinators                                                                  | The form only asks about the four AV jobs                                               |
| 17       | Problem report (`pr_handle_`, :5700)                                                 | Problem form or hub `reportProblem`                  | Coordinators                                                                  | none                                                                                    |
| 18       | Monday housekeeping (:6048)                                                          | Mon 7am, only when there is news                     | Coordinators                                                                  | none                                                                                    |
| 19       | Special-service reminder (`hk_remindOne_`, :6407)                                    | Daily 9am, 2 days before                             | People in that special's job cells                                            | Service slots only                                                                      |
| 20       | Hub sign-in link and code (`sendSignIn`, :9595)                                      | Hub, per request                                     | The address, **only if it is an On rota Roster email** (:9591)                | Finding 1                                                                               |
| 21       | "Try a Sunday" enquiry (`notifyEnquiry`, :9629)                                      | Hub, capped                                          | Coordinators (`SITE_ENQUIRY_TEST` sends to Nathan only)                       | none                                                                                    |
| 22 to 27 | Failures, nothing scheduled, form linked, no worship documents, previews, test sends | Various                                              | Coordinators or Nathan only                                                   | none                                                                                    |

Not emails, but they decide audiences:

- **Hub Photo and Video pick lists are "everyone On rota"** (`Code.gs:8733`, the `choices`
  the hub's Schedule offers). This is what stops a Not-on-rota Creative person being picked
  in the hub.
- **The Sheet's own Photo and Video dropdowns** read Lists column A (`creative_setup_`,
  `Code.gs:1541`). As built by `build_rota.py:267` that column is every Roster name, any
  status, and the rule allows other values, so the Sheet itself is not the blocker. Not
  checked against the live Lists tab.
- The AV job dropdowns are On rota people marked "Train..." for that job (`hk_listFormula_`,
  `Code.gs:6161`).
- Training Photo and Video marks (Training G:H) are read by the hub's snapshot only; no email
  logic reads them.
- The script has no team concept: no team column, no team filter. Setup C10 (coordinators)
  and C12 (summary extras) are the only hand-set lists.

## Audit 2: hub surfaces

"Creative-only" below means a person whose jobs are Photo or Video only. "Worship-only" means a
worship grant with no rota row or Not on rota.

| Surface                            | Who sees it today, and what decides                                                                                      | Gap                                                                                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in                            | `accessFor`: On rota, Setup C10, `ADMIN_EMAILS`, a live grant or `team_members` row (`access.ts:139`)                    | Hub allows it, script email refuses it (finding 1)                                                                                                                                     |
| Base role                          | `volunteer` = On rota (`access.ts`); off the rota = `guest` plus team roles                                              | `volunteer` carries every AV-era capability (`gear.read`, `library.read`, `live.follow`, `swaps.use`, `recap.own`, `events.read`), so a Creative person who is On rota gets the AV kit |
| Nav and home                       | `cap` per item, plus `NavItem.teams` and `focusNav` when `teamFocus` is on (on live since 2026-12-03)                    | Items with no `teams` list still show to everyone; This Sunday and Gear are AV-only content                                                                                            |
| My Sundays                         | `jobsOf` and `wholeSundayJob` include Photo and Video                                                                    | Open-job offers cover the six service jobs only (`slot-offers.ts:104`); Creative never sees "open jobs you can do"                                                                     |
| This Sunday, checklists, live mode | `live.follow` (volunteers, worship roles)                                                                                | Checklists exist for Sound, ProPresenter, Stream, Camera only (`checklists.ts:20`). Creative-only sees the AV board.                                                                   |
| For you                            | Per-source capability (`FOR_YOU_SOURCES`)                                                                                | Training nag (finding 2). New-Sunday notice to everyone says "Open jobs show on My Sundays" (AV wording). `meeting` audiences have no Creative value.                                  |
| Push                               | Follows For you (`push-rules.ts:60`)                                                                                     | Inherits the training nag; a new shoot is not pushed                                                                                                                                   |
| Team news                          | `readerFor` + `fitsReader`; audiences are everyone, jobs, services, worship (`announcements.ts:11`)                      | No Creative, Photo or Video audience, and a Creative lead cannot post                                                                                                                  |
| Courses                            | `courseVisibleTo`: anyone with `team.enter` sees every course (`server/courses.ts:73`); off-rota people filtered by team | On rota people see every team's courses unsorted                                                                                                                                       |
| Learning paths                     | `guides.read`; default job `sound`                                                                                       | `creative:member` lacks `guides.read`, so an off-rota Creative member cannot open guides or paths                                                                                      |
| Directory `/my/team`               | `team.directory` (volunteers, coordinators, admins)                                                                      | Finding 3; off-rota Creative members cannot open it                                                                                                                                    |
| Shoot board                        | `shoots.read` (Creative roles, coordinators, admins); claim needs `team.enter`                                           | An off-rota Creative member can read but not claim                                                                                                                                     |
| Gear, help cards                   | `gear.read`, `faults.report` (volunteers)                                                                                | Not filtered by the viewer's jobs though gear rows carry a `job`                                                                                                                       |
| Recap, XP, calendar feed           | Own slots, Photo and Video included                                                                                      | XP calls Photo/Video "Trained" when the path is done even without a Sheet mark (`xp.ts:217`)                                                                                           |
| Email previews and `/api/emails`   | Wednesday and monthly to everyone On rota, Friday to people with a job                                                   | Monthly "jobs filled/open" tiles are AV numbers sent to Creative people                                                                                                                |
| Worship workspace                  | `worship.enter`; `/worship` shows the AV crew by first name through `worship-view.ts`                                    | Already separate and right; worship-only people get no rota email, which is correct                                                                                                    |

What already exists to build on: `src/lib/teams.ts` (`TEAM_IDS`, `teamsFor`, derived
membership from Training marks and slots), `team_members`, `CREATIVE_SLOT_KEYS` and
`isCreativeSlot` (`rota-types.ts`), the job-to-team map in `content/hub.ts`, `team-focus.ts`,
`home/persona.ts`, `courseTeam()`, `GEAR_JOBS`, and `readableTeams` in `events.ts`.

## The model: audiences instead of "On rota means everything"

Five audiences, each decided in one place, used by both the script and the hub.

| Audience          | Who                                                                      | Decided by                                                           |
| ----------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| **AV rota**       | People who can be scheduled for the six service jobs                     | Roster C = On rota (unchanged meaning, now read as "on the AV rota") |
| **Creative rota** | People who can be scheduled for Photo or Video                           | New Roster column S "Creative rota" = Yes                            |
| **Rota readers**  | Anyone who gets the Wednesday rota: both rotas plus staff who receive it | Roster D "Gets rota" = Yes (unchanged)                               |
| **Coordinators**  | Setup C10 (and C12 extras for the summaries)                             | Unchanged                                                            |
| **Worship team**  | Worship roles in the hub                                                 | Hub grants only; no rota emails, no Roster row needed                |

Why a Roster column and not the hub's `team_members`: the script must keep working on its own,
and the Sheet is the master for anything rota-shaped. The hub mirrors column S (contract
bump), treats it as a derived Creative membership in `teamsFor` (like Training marks), and
edits it through the existing Roster editing (`setRosterField`). Creative membership that is
not about Sundays (social, shoots only) stays in `team_members` as today.

A person can be on both rotas (C = On rota and S = Yes). Someone on neither but with D = Yes is
a staff reader. Someone with only S = Yes is Creative-only.

### Each email's audience after the change

| Email                            | AV rota                                                   | Creative rota                                     | Staff readers (D only) | Coordinators |
| -------------------------------- | --------------------------------------------------------- | ------------------------------------------------- | ---------------------- | ------------ |
| Wednesday (short, hub-built)     | Yes, AV first, Creative line                              | Yes, their slot and the Creative line, no AV gaps | Yes, the whole rota    | Yes          |
| Friday reminder                  | Their jobs                                                | Their slot                                        | no                     | no           |
| Away request (quarterly)         | Yes                                                       | Yes, if on S (they have Sundays too)              | no                     | no           |
| Team check-in                    | Yes                                                       | Only if serving that Sunday, Creative wording     | no                     | no           |
| "My dates" (25th)                | Yes                                                       | Yes, once `personJobs_` reads Photo/Video         | no                     | no           |
| December thank-you               | Yes                                                       | Yes, once `ty_counts_` counts Photo/Video         | no                     | no           |
| Special-service reminder         | Their jobs                                                | Their slot if the special has one                 | no                     | no           |
| Calendar invites                 | As today                                                  | As today                                          | no                     | no           |
| Coordinator alerts and summaries | no                                                        | no                                                | no                     | Yes          |
| Sign-in email                    | Any address the hub has decided may sign in (see slice 1) |                                                   |                        |              |

The rule for the script becomes: "On rota" filters change to "on either rota" where the email
is about Sundays (away request, my dates, thank-you, check-in), and stay AV-only where the
content is AV-only (Friday standby and learning). Each place uses one helper,
`onAnyRota_(p)` or `onAvRota_(p)`, instead of the 15 inline `p.status === 'On rota'` filters.

### Hub changes the model needs

- **Pick lists:** Photo and Video `choices` = Creative rota (S = Yes) plus anyone with a
  Photo/Video Training mark, regardless of C. AV choices unchanged.
- **Base role:** `volunteer` for anyone on either rota. AV-only capabilities (`gear.read`,
  `faults.report`, `live.follow`, `checklists`, the This Sunday AV board, AV swaps) move from
  "base volunteer" to "volunteer on the AV team". This is the "stricter or equal" rule in
  TEAMS-PLAN "Permission changes"; a Creative-only person loses nothing they use.
- **For you and push:** training nag reads Photo/Video marks; new-Sunday wording per team;
  `meeting` and news audiences gain `creative` (and `photo`, `video` jobs); a Creative lead may
  post news to the Creative audience only, re-checked like the worship limits.
- **Directory:** pass slots to `teamsFor`; match Training by full name then rota name, in one
  helper used by both `team-members.ts` and `training-paths.ts`.
- **Courses:** your team's courses first, other teams' under "Other teams" (not hidden).
- **Guides:** give `creative:member` `guides.read` for the Creative area, or a narrower
  `guides.creative`.
- **Monthly and Wednesday emails:** per-team tiles; Creative people never get AV gap counts.

## Build order (small slices, each its own PR, each shippable alone)

1. **Sign-in email for everyone the hub admits.** **LIVE 2026-12-03** (script commit `ebfd126`, web app Version 13; hub logs `not_found` as a warning). The cap is 40 sign-in emails an hour across all addresses, not per address (the hub already limits each address). Not done: counting `not_found` in `usage_counts`. Script: `sendSignIn` accepts any
   well-formed address on a signed `app` request (the hub has already run `accessFor`), greets
   by first name if the address is on the Roster in any status, else "Hello", and adds a
   per-address daily cap in script properties. Hub: log `not_found` as a warning, count it in
   `usage_counts`. Needs a clasp push and a new web app version (Nathan deploys). Test with
   Nathan's own address only.
2. **Hub fixes that need no Sheet change:** training nag (finding 2), directory slots and the
   Training name match (finding 3), monthly tiles, new-Sunday wording. **Built 2026-12-03:**
   `trainingAsked` counts Photo and Video; `loadDirectory` passes the schedule to `teamsFor`;
   one Training-row rule (`src/lib/training-row.ts`, full name then rota name, trimmed, any
   case) used by `teamInputsFor` and `training-paths.ts`; the monthly update gives a
   Creative-only reader a Photo and Video line instead of the AV tiles (`emailTeamOf`,
   `creativeCover`); the new special service notice has Creative words (`noticeDetailFor`).
   The Wednesday email's "jobs filled" line is still AV numbers (a follow-up).
3. **Roster S "Creative rota".** **LIVE 2026-12-03** (script commit `272ced1`, contract 1.10, web app Version 14; hub: mirror column 0131, `teamsFor`, volunteer base role, `/admin/roster` control). Column S was set up in the live Sheet through the connector after a backup, so no `setupAll` step. Photo/Video pick lists = On rota, Creative rota, or a Training mark for that job; the swap, availability and check-in forms list either rota. Script: a one-off `setupCreativeRotaColumn` (Nathan runs it),
   `readData_` reads it, contract bump to mirror it, `setRosterField` may write it. Hub: mirror
   column, `teamsFor` derives Creative from it, Photo/Video pick lists use it, `/admin/people`
   shows it.
4. **Script audiences.** **LIVE 2026-12-03** with slice 3 (Version 14). `onAnyRota_` / `onAvRota_` helpers; my dates, thank-you, check-in,
   special reminders and the away-clash check learn Photo/Video. Preview with
   `previewSlim*` and `sendPreviewToMe` only.
5. **Capabilities by team.** Move AV-only caps behind the AV team, rows in `roles.spec.ts`,
   Creative news audience and lead posting, courses grouping, guides for Creative members.
   **Built 2026-12-03** (docs/REFERENCE.md "Capabilities by team"): `gear.read`, `faults.report`,
   `live.follow`, `swaps.use` and the new `checklists.use` name `av:member` (derived from
   Roster C = On rota as well as AV marks and slots; never for a guest); `creative`, `Photo`
   and `Video` news and meeting audiences, `creative.news` for the Creative lead (item checked in
   every action), `news.write` opens the editor; Library "Other teams"; `creative:member` has
   `guides.read`.
6. **Move the two Creative members** (S = Yes done 2026-12-03) to C = Not on rota (Nathan, in the hub or the
   Sheet) once slices 1 to 4 are live, and watch the next Wednesday and Friday.

## Questions for Nathan (each with a default)

1. Column S on the Roster, or a team value in Roster C (`On rota`, `Creative`, `Both`)?
   **Default: column S**, because C is read in about 15 places and by people.
2. Should Creative people get the quarterly away request? **Default: yes**, they have Sundays.
3. Should Creative-only people get the Wednesday email at all, or only Friday reminders for
   their own slot? **Default: yes, the short one**, set by D like everyone else.
4. Should `AWAY_HUB` (away dates hub-first, on since 2026-12-03) replace the script's away
   request for everyone? **Default: leave the script email on until the hub away screen has
   been used for one quarter.**
5. Worship team: anything by email at all? **Default: no**, the hub only, as today.
6. Sign-in for addresses not on the Roster at all (worship band added by grant): send from the
   script as in slice 1, or move sign-in email to Cloudflare Email Sending later?
   **Default: the script now**, revisit when the switch work in `docs/SWITCH.md` happens.
