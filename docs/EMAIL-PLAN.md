| Worship "no documents yet" | Thu | leaders' summary row (`worship.manage`) | `MAIL_LEADERS` | || Check-in request and reminder | by hand | "Ask everyone" button in the hub, one reminder to those who have not answered | `MAIL_AWAY` | || Housekeeping, send-failed and error alerts | as needed | hub send failures go in the leaders' summary | `MAIL_LEADERS` | the script's own fault alerts last as long as the script does || Swap, away, check-in, join, training, problem form alerts | on submit | leaders' summary; problems and "can't make it" also instant | `MAIL_LEADERS` | the Google Forms are closed at switch-over, so hub forms are the only way in || "Said no to an invite" alert | daily | "I can't make it" in the hub, already in the leaders' queue | `MAIL_LEADERS` | || Calendar invites (`syncCalendar`) | daily | a calendar file (`.ics`) on your Sunday emails and rota changes, plus the hub calendar feed | `MAIL_ROTA` | no Google invites; see "Calendar without invites" || Monthly poster PDF (`sendMonthlyPoster`) | 25th | link to a printable month page in the hub (print or save as PDF); no attachment | `MAIL_POSTER` | new page; the booth page carries no phone list |# Member emails: the plan

Asked for on 2026-12-08: every email the Sheet script still sends moves into the hub, and the hub
gains emails for rota changes, cover, Academy, news, gear, shoots, events, meetings and welcomes,
with settings per person. That includes emailing news, gear fault fixes, settled cover and
meetings, which earlier rules kept in the hub only.

Everything here is built switched **off**. This is the plan; docs/SWITCH.md will hold the steps.

## Rules for every email

- **Sender:** `sendMail` (`server/mail.ts`), drawn with `email-kit.ts`. No tracking pixel.
- **Switch:** each kind has its own Worker secret `MAIL_<KIND>`, exactly `on`, and needs the mail
  service (never the script relay). Off writes nothing and sends nothing.
- **When:** only from the 5-minute pull, or from the action that causes it (`waitUntil`). Never from
  a page load or a public request.
- **Once:** a guarded insert in `member_mail` (kind, ref, person) before sending, as `creative_mail`
  does. A failed send is retried at most 3 times.
- **Logs:** counts only. Never an address, subject or body.
- **Who:** the same function and capability the hub screen uses. If a person cannot open it in the
  hub, they are not emailed about it. No second list of who may see what.
- **Footer:** why you got this, "Manage email settings", and one-click unsubscribe.
- **Test:** `MAIL_TEST_TO` sends everything to one address, claimed apart from real sends.

### Never in an email

Anyone else's email or phone; away dates; anything about who is under 18; guardian details; who
declined, who was asked, or who has not answered; thanks written to someone else; private notes;
fault reporters (except to the leaders' fault screen, which the email only links to); chat words;
prayer requests. Other people appear by first name only, and only where the hub page already shows
them (a crew list for your own Sunday).

## Settings per person (`email_prefs`)

`email_prefs(person, kind, choice, updated_at)`, person = `personKey(locals)`, choice `instant`,
`weekly` or `off`. No row means the default below. Edited at `/my/settings#email` and by the
unsubscribe link. It replaces the stored-only "Also email me" switches, which never sent anything.

**Always on** (no switch, no unsubscribe link, only "why you got this"): sign-in, and cover asks.

| Setting           | Covers                                       | Choices                              | Default                                          |
| ----------------- | -------------------------------------------- | ------------------------------------ | ------------------------------------------------ |
| Your Sunday       | Friday reminder, special service reminder    | Instant, Off                         | Instant                                          |
| The week ahead    | Wednesday email                              | Weekly, Off                          | Weekly                                           |
| Your next months  | 3-month dates, year-end thank-you            | Instant, Off                         | Instant                                          |
| Rota changes      | your own jobs moved; cover found; swap news  | Instant, Weekly, Off                 | Instant                                          |
| Team news         | news items                                   | As it happens, Off (sent posts only) | As it happens                                    |
| Academy           | given to you, passed, badge, waiting lessons | Instant, Weekly, Off                 | Weekly                                           |
| Shoots and events | new, spot opened, day before                 | Instant, Weekly, Off                 | Weekly (day-before is always instant unless Off) |
| Gear              | your fault fixed, kit due back               | Instant, Off                         | Instant                                          |
| Meetings          | new or moved meeting                         | Instant, Off                         | Instant                                          |
| Leaders' summary  | leaders only                                 | Daily, Weekly, Off                   | Daily                                            |

**Weekly digest:** one email, Monday from 9 am church time, holding every kind set to Weekly. Empty
digest, no email.

### One-click unsubscribe

Built on the email redesign's stop link: a token signed with `LINK_SECRET` (`stop1.`) naming one
person and one setting, `/go/stop/<token>` as the page that asks (a GET never writes), and for the
mail app's one-click POST, the sidecar Worker passing the token to `/api/unsubscribe`, because
SvelteKit refuses a cross-site form POST. A child's email carries the child's own setting, so a
guardian turning it off turns it off for that child.

### Quiet hours and the daily cap

Quiet hours are push's (`QUIET_FROM` 21 to `QUIET_TO` 8): nothing non-essential is sent then; it
waits for the next pull. `DAILY_CAP` (4) is shared: pushes and instant emails to a person in one
church day count together. Over the cap, an instant email folds into the weekly digest. Sign-in,
cover asks and the Friday reminder ignore the cap.

The mail service's free plan also limits the whole hub (check the current figure before switching
on several kinds). The hub keeps its own daily ceiling below it, with room reserved for sign-in.

## Under 18s and guardians

- Recipient rule as today (`fridayRecipient`): their own address, else the guardian. Subject starts
  "For <first name>:" with one line saying why.
- A child with a live guardian link and their own Roster address: email goes to them, and the
  Sunday, cover and rota-change emails also go to the guardian.
- Cover asks for a child go to the guardian, who answers.
- A child with no address and no guardian: nothing sent, counted, and the leaders' summary says
  "1 person could not be emailed" without naming why.
- Settings belong to the person the email is about, so a guardian's choice for a child does not
  change their own.

## The script's emails today, and where each goes

Switch-over is one email at a time, always in this order: test with `MAIL_TEST_TO`, delete the
script's trigger (or stop its call), then set the hub switch. Never both.

| Script email                                                | When                      | Hub version                                                 | Switch                        | Notes                                                                                 |
| ----------------------------------------------------------- | ------------------------- | ----------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------- |
| Wednesday team email (`sendWeeklyEmail`)                    | Wed 9                     | one per person: their Sunday, then who is on (first names)  | `MAIL_WEEK`                   | "Gets rota = Yes" must reach the snapshot                                             |
| Friday reminder with checklist link (`sendFridayReminders`) | Fri 9                     | built already; add standby and learning notes               | `MAIL_FRIDAY` (exists)        |                                                                                       |
| Special service reminder (`sendSpecialReminders`)           | 2 days before             | same as Friday for that row                                 | `MAIL_SPECIAL`                |                                                                                       |
| Your next 3 months (`sendMyDates`)                          | 25th                      | own dates plus calendar feed link                           | `MAIL_DATES`                  |                                                                                       |
| Year-end thank-you (`sendThankYous`)                        | 20 Dec                    | own counts                                                  | `MAIL_YEAR`                   |                                                                                       |
| Away dates request (`sendAvailabilityRequest`)              | 1st of Mar, Jun, Sep, Dec | link to the hub's away dates                                | `MAIL_AWAY`                   | needs `AWAY_HUB` on                                                                   |
| Monthly summary (`sendMonthlyDigest`)                       | 1st                       | leaders' summary, first of month section                    | `MAIL_LEADERS`                | C12 extra addresses are typed into `/admin/emails`                                    |
| Monthly poster PDF (`sendMonthlyPoster`)                    | 25th                      | **stays in the script**                                     | none                          | needs Drive and a PDF; later                                                          |
| Calendar invites (`syncCalendar`)                           | daily                     | **stays in the script** for now                             | none                          | see open question 1                                                                   |
| "Said no to an invite" alert                                | daily                     | stays with invites                                          | none                          |                                                                                       |
| Swap, away, check-in, join, training, problem form alerts   | on submit                 | leaders' summary; problems and "can't make it" also instant | `MAIL_LEADERS`                | only for hub forms; Google Form answers stay the script's until the forms are retired |
| Housekeeping, send-failed and error alerts                  | as needed                 | **stays in the script**                                     | none                          | they report the script itself                                                         |
| Check-in request and reminder                               | by hand                   | stays by hand                                               | none                          | one-off                                                                               |
| Worship "no documents yet"                                  | Thu                       | stays                                                       | none                          | goes to Nathan only                                                                   |
| Sign-in, enquiry                                            | on demand                 | done / built                                                | `MAIL_SIGNIN`, `MAIL_ENQUIRY` |                                                                                       |
| Creative week and alerts                                    | Wed, on demand            | built                                                       | `CREATIVE_EMAILS` (exists)    | joins `email_prefs`                                                                   |
| Worship band week, Friday reminder and leader alerts        | Wed, Fri, on demand       | built (dark)                                                | `BAND_EMAILS`                 | `band` setting (instant or off); alerts under `leaders`                               |

## New emails

Words are the subject and the first line. Calm throughout: no "overdue", streaks or countdowns.

| Email                  | Switch          | Trigger                                                                                       | Who                              | Pace                             | Words                                                                | Reads through                |
| ---------------------- | --------------- | --------------------------------------------------------------------------------------------- | -------------------------------- | -------------------------------- | -------------------------------------------------------------------- | ---------------------------- |
| Rota changed           | `MAIL_ROTA`     | `schedule-notices.ts` rows from the pull, held 15 minutes so several edits make one email     | the person whose own job changed | Rota changes                     | "Your Sunday <date> changed" / what you are on now                   | `team.enter`, own rows only  |
| Cover ask              | `MAIL_COVER`    | `askToCover`, including each cascade step                                                     | the person asked                 | always                           | "Can you cover <job> on <date>?" / Yes and No buttons                | the ask itself, `team.enter` |
| Cover found            | `MAIL_COVER`    | your declined job is filled                                                                   | the person who could not make it | Rota changes                     | "<date> is covered" / nothing to do (never who)                      | `covered` source             |
| Swap news              | `MAIL_ROTA`     | swap asked of you, approved or kept                                                           | the people in the swap           | Rota changes (an ask is instant) | "Your swap for <date>"                                               | `swaps.use`                  |
| Given to you           | `MAIL_ACADEMY`  | `learning.assign`                                                                             | that person                      | Academy                          | "Something to learn: <title>"                                        | `assignedFor`                |
| Passed                 | `MAIL_ACADEMY`  | exam passed or leader sign-off                                                                | that person                      | Academy                          | "You passed <course>" with the badge                                 | own progress                 |
| Waiting lessons        | `MAIL_ACADEMY`  | only inside the Monday digest, only for things given to you and still open                    | that person                      | weekly only                      | "Still here when you have time"                                      | `assignedFor`                |
| Team news              | `MAIL_NEWS`     | a leader's "Email and push this to the team" tick or "Send to the team" button, once per post | `readerFor` + `fitsReader`       | Team news                        | the item's title / its text                                          | `notices.read`               |
| Fault fixed            | `MAIL_GEAR`     | fault marked Fixed                                                                            | its reporter                     | Gear                             | "Fixed: <gear or area>" (never who fixed it)                         | `myFaultFixed`               |
| Kit due back           | `MAIL_GEAR`     | the day before and the day it is due                                                          | the borrower                     | Gear                             | "<item> is due back <day>"                                           | `kit-due` source             |
| Upkeep due             | `MAIL_LEADERS`  | upkeep falls due                                                                              | `gear.manage`                    | leaders' summary                 | "Upkeep due" and the jobs                                            | `upkeepForQueue`             |
| New shoot, spot opened | `MAIL_SHOOTS`   | shoot posted; a claim given back                                                              | `shoots.read`                    | Shoots and events                | "New shoot: <title>, <date>"                                         | `shoots.read`                |
| Shoot day before       | `MAIL_SHOOTS`   | `runShootReminders`                                                                           | live claims                      | instant                          | "Tomorrow: <title>, <time>, <place>"                                 | `shoot-reminder` source      |
| New event, spot opened | `MAIL_EVENTS`   | event published (never a draft); a place freed                                                | the event team's readers         | Shoots and events                | "New event: <title>, <date>"                                         | `readableTeams`              |
| Event day before       | `MAIL_EVENTS`   | the pull                                                                                      | people with a place              | instant                          | "Tomorrow: <your role> at <title>"                                   | own places                   |
| Meeting                | `MAIL_MEETINGS` | meeting published or its time or place changed                                                | the meeting's audience           | Meetings                         | "Meeting: <title>, <date>" with a `.ics`                             | `notices.read` + audience    |
| Welcome                | `MAIL_WELCOME`  | first time a person is on a rota (Add someone, or an enquiry joined)                          | that person, once ever           | instant                          | "Welcome to the team" / sign in, your first steps                    | `team.enter`                 |
| First Sunday           | `MAIL_WELCOME`  | the Wednesday before their first Sunday                                                       | that person, once                | instant                          | "Your first Sunday" / when to arrive, who is your buddy (first name) | first-Sunday pack            |

**Cover answers without signing in:** two new `/go` kinds, `ask-yes` and `ask-no`, naming one ask
and expiring with it. A GET shows a page with one button and never writes (mail scanners open
links); the POST goes through the same answer path as `/my`, so the claim, `expected ''` and the
48-hour expiry hold.

## The leaders' summary

One email a day, from 8 am, only when there is something: the "Needs you" queue as counts and
short rows with links (`admin-queue.ts`, so each leader sees only their desk), plus upkeep due and
sends that failed. No contacts, no who-declined, no under-18 detail. On the 1st it adds the month
ahead (open jobs per Sunday, jobs with few trained people). Instant and outside the summary: a
"can't make it" on a service within 7 days, and a problem report.

## Order of building

1. `email_prefs`, `member_mail`, the shared sender (recipient rule, quiet hours, cap, footer
   links), `/my/settings` email section, one-click unsubscribe.
2. Sunday set: Friday extras, Wednesday, special, rota changed, cover ask and found, swaps.
3. Digest, news, Academy, meetings.
4. Gear, shoots, events, welcome.
5. Leaders' summary, dates, away, year-end.

Each batch: specs per kind with privacy cases, docs (REFERENCE, SWITCH, CLAUDE.md), test sends to
the test address only.

## Hub only (decided 2026-12-08)

Every email to a person comes from the hub. Nothing is kept in the script on purpose. What is left
in the script after switch-over is its own fault alerts, which end when the Sheet stops being the
rota master (docs/ROTA-MASTER-PLAN.md). The monthly summary's extra addresses (Setup C12) become a
hub setting that a leader types in.

### Calendar without invites

The hub sends no invitations with Yes and No. Each Sunday email and rota change carries a calendar
file for the person's own jobs, with the same event id each time so it updates in place, and the
calendar feed keeps subscribers current. "I'll be there" and "I can't make it" replace the answer.
At switch-over the script's `syncCalendar` trigger is deleted; events already on people's calendars
are left alone (deleting them would email everyone a cancellation), so they should be told once
that old invites no longer update.
