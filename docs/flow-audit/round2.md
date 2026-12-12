# Flow audit round 2: the flows round 1 missed

Walked 2026-12-11 on a local fixture hub (placeholder people only), with arrivals and in-app forms switched on (`ARRIVALS=on`, `FORMS_IN_APP=on`). People: Sam and Lee (seeded AV volunteers), Pat (seeded leader and admin), Alex and Robin (fixture volunteers), and three people made for this audit through Roles, "Add someone not on the rota": Parker (Pastor), Vic (Church staff) and Yara (Youth social member). A child, Jamie, was linked to Sam for the guardian walk. Phone 375x812, tablet 768x1024, desktop 1440x900 and a 1920x1080 booth screen. Screenshots are in `e2e-output/flow-audit/round2/`; "screens" means how far down the page, in screen heights (0 = visible without scrolling).

The server clock cannot be faked, so "Sunday morning" was played on a real special service added for that evening ("Late carol service (test)", Friday 10:30 pm) with Lee on Sound and Sam on Stream. Live run, the problem report on the Sunday page and the recap are shelved in code (`src/lib/sunday-shelf.ts`), so what they would add was judged from what is left.

## Verdict

1. Starting outside the hub mostly works: every email link, signed out, goes through sign-in and comes back to the page it named, and the one-tap `/go` links need no sign-in at all. But most member emails point at the bare landing page instead of the thing they are about (a swap ask, a rota change, a meeting), and calendar events carry no link back.
2. Three flows dead-end: the "preacher's OK" on sermon clips (staff are sent to a page that says "Not open to you", and the pastor cannot open it either), a parent looking at their child's Sunday ("For leaders only"), and a church member with no team who wants to ask the media team for something (they cannot sign in at all).
3. Taking someone off the rota is one tap and silent: they are signed out at once, but their future Sundays still show them as on, the schedule says "All filled" and nobody is told there is a gap.
4. On the day, a volunteer is fine ("I'm here" is one tap from the landing page, the checklist works offline) but the leader's view of who has arrived sits two and a half screens down on a phone, the booth screen waits for a live run that is shelved, and the problem form makes you pick the day and service by hand.
5. Recovery is better than expected: two leaders on the same Sunday get a clear "someone changed this" message, a double-tapped form stores one row, ticks made with no signal are kept and sent later. The gap is a session that ends mid-form, which throws the typed words away.

## Every job

Taps count from where the person lands (their workspace home, an email, or the screen named), to the end of the job. "Glance" is whether a first-timer knows where they are and what to do within about three seconds.

| Job                                                             | How often        | Taps phone                                                     | Clicks desktop | Scroll                          | Glance        | Problem                                                                                                 |
| --------------------------------------------------------------- | ---------------- | -------------------------------------------------------------- | -------------- | ------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------- |
| **Starting outside the hub**                                    |                  |                                                                |                |                                 |               |                                                                                                         |
| Open a swap ask from the email (as Lee)                         | Monthly          | 2 (button, then find it in For you or Swap)                    | 2              | 0                               | Needs reading | Opens bare `/my`; the ask is not on the landing page body (finding 3)                                   |
| Open a rota change email                                        | Monthly          | 1, then find the Sunday                                        | 1              | 0 to 1                          | Needs reading | Opens bare `/my` (finding 3)                                                                            |
| Open the Wednesday "open jobs" email                            | Weekly           | 1                                                              | 1              | lands at top                    | Lost          | `#open-jobs` anchor does not exist; sign-in drops it (finding 3)                                        |
| Open "kit due" as an AV member                                  | Rare             | 1                                                              | 1              | 0                               | Lost          | Ends at "For leaders only" (finding 3)                                                                  |
| Open "fault fixed"                                              | Rare             | 1                                                              | 1              | 0                               | Clear         | None, opens Help                                                                                        |
| Leader opens an enquiry, Creative or band alert                 | Weekly           | 1                                                              | 1              | 0                               | Clear         | None, each opens its own desk                                                                           |
| Any email link while signed out                                 | Weekly           | +1 (sign in)                                                   | +1             | 0                               | Clear         | None, comes back to the page it named                                                                   |
| Confirm a Sunday from a one-tap link                            | Weekly           | 1                                                              | 1              | 0                               | Clear         | None, no sign-in needed                                                                                 |
| Tick the checklist from a one-tap link                          | Weekly           | 1 per item                                                     | 1 per item     | 0                               | Clear         | None                                                                                                    |
| "I can't make it" from a one-tap link                           | Monthly          | 2 (Tell the leaders, confirm)                                  | 2              | 0                               | Clear         | None; "Keep my Sunday" is the safe default                                                              |
| Answer a cover ask from the email                               | Monthly          | 1                                                              | 1              | 0                               | Clear         | None                                                                                                    |
| Tap a calendar event to reach the hub                           | Weekly           | not possible                                                   | not possible   | n/a                             | Lost          | No link in the event (finding 4)                                                                        |
| Share a public page (card preview)                              | Rare             | n/a                                                            | n/a            | n/a                             | Clear         | None, every public page has a title, picture and large card                                             |
| Sign in and come back to the page                               | Weekly           | 2 + code                                                       | 2 + code       | 0                               | Clear         | None                                                                                                    |
| **Sunday morning (special service played live)**                |                  |                                                                |                |                                 |               |                                                                                                         |
| See today's job on arrival (volunteer)                          | Weekly           | 0                                                              | 0              | 0                               | Clear         | None, TODAY card first                                                                                  |
| "I'm here"                                                      | Weekly           | 1                                                              | 1              | 0.4                             | Clear         | Rail chip still "Not yet" until reload (finding 15)                                                     |
| Undo "I'm here"                                                 | Rare             | 1                                                              | 1              | 0                               | Clear         | None                                                                                                    |
| Tick and untick the checklist                                   | Weekly           | 1 + 1 per item                                                 | same           | 0 to 1                          | Clear         | None                                                                                                    |
| Read the order for today                                        | Weekly           | 1                                                              | 1              | 0                               | Needs reading | Special service shows the regular Sunday's order (finding 11)                                           |
| See who is on today                                             | Weekly           | 0                                                              | 0              | 0                               | Clear         | Empty jobs show "?" on the booth chips (finding 11)                                                     |
| Open a help card mid-service                                    | Monthly          | 2 (More, Help)                                                 | 1              | 0                               | Clear         | Not on This Sunday itself (round 1 package 4)                                                           |
| Report a problem on the day                                     | Monthly          | 2 + 2 picks + text                                             | same           | 2.4                             | Needs reading | Day and service not picked for you (finding 7)                                                          |
| Report a gear fault mid-service                                 | Rare             | 7 + text (More, Gear, item, Report a fault, two choices, Send) | 5 + text       | 0 (button docked by the thumb)  | Clear         | Service choices are Traditional, Contemporary, Another time: no "today", no special service (finding 7) |
| Leader sees who has arrived                                     | Weekly           | 0                                                              | 0              | 2.5 phone, 1.5 desk, 1.8 tablet | Needs reading | Below Needs you rows that can wait (finding 6)                                                          |
| Booth screen during the service                                 | Weekly           | 0                                                              | 0              | 0                               | Lost          | Waits for a live run that is shelved (finding 6)                                                        |
| Same day on a 768 tablet                                        | Weekly           | same as phone                                                  | n/a            | fits                            | Clear         | None                                                                                                    |
| **Shared and booth devices**                                    |                  |                                                                |                |                                 |               |                                                                                                         |
| Sign in on a shared computer                                    | Weekly           | 2 + code + tick                                                | same           | 0                               | Clear         | None, "This is a shared computer" ends with the browser or 12 hours                                     |
| Put the booth screen up                                         | Weekly           | sign in, then 1                                                | same           | 0                               | Needs reading | Needs a person's own sign-in (finding 6)                                                                |
| Session ends mid-form                                           | Rare             | +2 + retype                                                    | same           | n/a                             | Lost          | Typed words lost (finding 8)                                                                            |
| Tick the checklist with no signal                               | Weekly           | 1                                                              | 1              | 0                               | Clear         | None, kept and sent on reconnect                                                                        |
| Open the next Sunday with no signal                             | Weekly           | 1                                                              | 1              | 0                               | Clear         | None, "Saved copy from ..."                                                                             |
| Open the landing page with no signal                            | Weekly           | 0                                                              | 0              | 0                               | Needs reading | "No signal" page says My Sundays still work, but it is itself the stand-in                              |
| **People round 1 did not play**                                 |                  |                                                                |                |                                 |               |                                                                                                         |
| Staff opens "clips waiting for the preacher's OK"               | Weekly           | 1                                                              | 1              | 0                               | Lost          | "Not open to you" (finding 1)                                                                           |
| Pastor gives the OK on a clip                                   | Weekly           | not possible                                                   | not possible   | n/a                             | Lost          | No way in (finding 1)                                                                                   |
| Staff asks the media team for something                         | Monthly          | 2                                                              | 2              | 0                               | Clear         | None                                                                                                    |
| Church member off every team asks for media help                | Rare             | not possible                                                   | not possible   | n/a                             | Lost          | Cannot sign in (finding 10)                                                                             |
| Youth member adds an idea                                       | Weekly           | 2 (Add an idea, Add)                                           | 2              | 0                               | Clear         | None                                                                                                    |
| Youth member changes text size or theme                         | Rare             | not possible                                                   | not possible   | n/a                             | Lost          | Settings bounced to `/welcome`; package 1 should have fixed it, check (finding 13)                      |
| Parent asks to add their child                                  | Once             | 3                                                              | 3              | 2.8                             | Needs reading | Deep in My details                                                                                      |
| Leader says yes to a child link                                 | Rare             | 2                                                              | 2              | 0                               | Clear         | None                                                                                                    |
| Parent looks at the child's hub and answers                     | Monthly          | 2 (More, child) + 1                                            | 2 + 1          | 0                               | Clear         | Tour starts again in the child's hub (finding 5)                                                        |
| Parent opens the child's Sunday                                 | Monthly          | 3                                                              | 3              | n/a                             | Lost          | "For leaders only" (finding 5)                                                                          |
| Leader takes someone off the rota                               | Rare             | 3 (row, status, Save)                                          | 3              | 0                               | Clear         | Their future jobs stay filled, nobody told (finding 2)                                                  |
| Person in all three teams finds each team                       | Weekly           | 2 per switch                                                   | 2 per switch   | 0                               | Clear         | Landing page shows AV only (round 1 package 5)                                                          |
| Leader adds a person to a second team                           | Rare             | 2 (Roles row, choose)                                          | 2              | 0                               | Clear         | None, instant, with Undo                                                                                |
| **Rare leader jobs**                                            |                  |                                                                |                |                                 |               |                                                                                                         |
| Add a special service                                           | Yearly           | 2 + 3 fields                                                   | same           | 0                               | Clear         | None; "Nobody is emailed" is said plainly                                                               |
| Fill a special service's jobs                                   | Yearly           | 2 per job                                                      | 2 per job      | 0                               | Clear         | None                                                                                                    |
| Check or change the swap date                                   | Yearly           | 1 to read, 3 to change                                         | same           | not measured                    | Needs reading | One date, one way; button says "Save to the Sheet" (finding 14)                                         |
| Check the next licence renewal                                  | Yearly           | 2                                                              | 1              | 0                               | Clear         | None; a Needs you row appears 30 days before                                                            |
| Check the last backup                                           | Monthly          | 3 (Insights, Logs, System)                                     | 2              | 0                               | Needs reading | Runbook says `/admin` (finding 12)                                                                      |
| Restore a backup (runbook read only)                            | Never, hopefully | n/a                                                            | n/a            | n/a                             | Needs reading | Broken command in the runbook (finding 12)                                                              |
| Export the year's numbers                                       | Yearly           | 3 (Report, More, CSV)                                          | 2              | 0                               | Clear         | "Counting since" the start date is said plainly                                                         |
| Look back at last year                                          | Yearly           | not possible                                                   | not possible   | n/a                             | Lost          | Insights is this year only (finding 15)                                                                 |
| Read and edit the privacy page (not published)                  | Rare             | 1 to open                                                      | 1              | 9.2                             | Clear         | Long, but Preview, Save draft and Publish sit at the top                                                |
| Year turnover of rota rows                                      | Yearly           | 0                                                              | 0              | n/a                             | Clear         | Automatic on Monday housekeeping                                                                        |
| **Recovery**                                                    |                  |                                                                |                |                                 |               |                                                                                                         |
| Take back a swap ask                                            | Rare             | 1                                                              | 1              | 0                               | Clear         | None                                                                                                    |
| Two leaders change the same Sunday                              | Rare             | 1 to resolve                                                   | 1              | 0                               | Clear         | None, says who changed it and offers both                                                               |
| Double-tap a form                                               | Rare             | n/a                                                            | n/a            | n/a                             | Clear         | None, one row stored                                                                                    |
| Pick someone already on that Sunday                             | Monthly          | n/a                                                            | n/a            | 0                               | Clear         | None, marked "already on"                                                                               |
| **Keyboard, Large text, dark theme, reduced motion**            |                  |                                                                |                |                                 |               |                                                                                                         |
| Member: checklist, help, swap, availability by keyboard         | Weekly           | Tab presses: 10, 7, 9, 30                                      | same           | same as standard                | Clear         | Availability Save is 30 Tab presses away                                                                |
| Leader: Catch up, schedule, enquiries, people, news by keyboard | Weekly           | Tab presses: 18, 8, 6, 8, 6                                    | same           | same                            | Clear         | Large text cuts phone bar, stage strip and chips (finding 15)                                           |
| **Hand-offs between teams**                                     |                  |                                                                |                |                                 |               |                                                                                                         |
| Worship leader changes the order, AV sees it                    | Weekly           | 0 for AV                                                       | 0              | 0                               | Needs reading | No "changed" note (finding 16)                                                                          |
| Series prep reaches Creative and the loop                       | Monthly          | 1 to 2                                                         | 1              | 0                               | Clear         | None; loop opens full screen                                                                            |
| Watch viewer reports a broken stream                            | Weekly           | not possible                                                   | not possible   | n/a                             | Lost          | No path (finding 9)                                                                                     |

## Findings, worst first

### 1. The preacher's OK on a sermon clip has no way in

What happens: a sermon clip waits for "the preacher's OK" before it can be posted. Church staff see "Waiting for you: 2 sermon clips are waiting for the preacher's OK" with "Open the list" on their overview; the list says "Not open to you" and tells them to ask a leader. The pastor (Parker) gets the same "Not open to you" on that page. Only AV, Creative and hub leaders can give the OK, so the person whose OK it is cannot give it.

Evidence: `p-staff-landing`, `p-staff-clips`, `p-pastor-_admin_content_social_clips`. In code, `clips.approve` in `src/lib/capabilities.ts` is `coordinator`, `admin`, `creative:lead` and `viewer` (church staff), with no `pastor`; the clips page sits under `/admin/content`, whose layout asks for `content.list` (no `viewer`, no `pastor`), so even staff, who hold `clips.approve`, bounce. The link is in `src/routes/(admin)/admin/staff/+page.svelte`.

Suggestion: **Add** `clips.approve` to the pastor role and **Move** the OK out of `/admin/content` into a small page of its own that only needs `clips.approve`: the clip, the words, "Looks good" and "Not this one" with an optional note. **Change** the staff overview line to open that page. Pattern: Medium's "Send for review" shows the reviewer only the item and the checks it must pass, then one decision (Mobbin, [Medium, publication review](https://mobbin.com/flows/3548c1b7-25bc-4236-aafe-6f2919f2eb5f)).

### 2. Taking someone off the rota leaves their Sundays looking covered

What happens: Pat edits Alex on the Roster and sets "Not on rota". Alex is signed out at once (good), but Alex's two future jobs (13 Dec Traditional Stream, 20 Dec Contemporary Sound) still show Alex as on. Schedule still says "All filled", nothing lands in Needs you, and nobody is told. The first sign of the gap would be an empty seat on the day.

Evidence: `lv-roster`, `lv-after`, `lv-alex-landing`; `av_sundays` still held Alex on both dates after the save. The edit sheet also still says "Phone numbers stay in the Sheet" and "Saved to the Roster".

Suggestion: **Add** a step to "Not on rota" (and to "Last Sunday on the rota" when the date passes): "Alex is on 2 Sundays after this. Open them up for cover?" with the dates listed, then open those jobs and put a Needs you row up for each. **Change** the edit sheet's words to drop the Sheet. Pattern: Jobber's deactivate dialog says it will unassign the person from upcoming visits and keep their past record, then the list keeps them with a "Deactivated" label (Mobbin, [Jobber, deactivating a user](https://mobbin.com/flows/b5372408-f181-4a69-b373-e47eb69cc254); similar in [Faire](https://mobbin.com/flows/9503dac5-acb8-4d5b-865f-267d9087e97b)).

### 3. Emails land on the landing page, not on the thing they are about

What happens: rendered all 37 email kinds and followed every button. Signed out, every one goes to sign-in and comes back to the page it named (good). But the swap ask, rota change, "you're covered", meeting, digest and year-end emails all open bare `/my`. A swap ask then has to be found: Lee's landing page body does not show it; it is the top item in For you and first on `/my/swap`. The Wednesday "open jobs" button opens `/my#open-jobs`, an anchor that does not exist on Lee's landing page, and sign-in drops the `#` part anyway. "Kit due" opens `/my/kit`, which redirects to `/my/shoots`, where an AV-only member reads "For leaders only".

Evidence: `a1-lee-swap_email`, `a1-lee-rota_change`, `a1-lee-meeting`, `a1-lee-wednesday_open_jobs`, `a1-lee-kit_due`, `swap-lee-home`, `swap-lee-foryou`, `swap-lee-swap`. Swap button: `button('Open my Sundays', hub(i.origin, '/my'))` in `src/lib/server/sunday-mail.ts`.

Suggestion: **Change** each email's button to the page that answers it: the swap ask to `/my/swap` (or a signed one-tap Yes or No, like the cover ask already has), a rota change to that Sunday, a meeting to the meeting, open jobs to the open jobs list as a real page or query rather than an anchor. **Change** "Kit due" to open the kit page for people who can see it and the member's own job otherwise. **Add** a test that every email button's path loads for the person it is sent to.

### 4. Calendar events have no way back to the hub

What happens: the personal calendar feed (`/cal/<token>.ics`, seven events for Lee) and `/this-sunday.ics` give a title, time and room, but no link and no description, so tapping the event in a phone calendar leads nowhere. There is no reminder either.

Evidence: `src/lib/server/calendar-feed.ts` writes UID, start, end, summary and location only.

Suggestion: **Add** `URL` and a one-line `DESCRIPTION` with the link to that Sunday's page (signed out it goes through sign-in and comes back, which already works), and **Add** an optional reminder the evening before, set from Settings.

### 5. A parent cannot see their child's Sunday

What happens: Sam asked to add Jamie (My details, 2.8 screens down), Pat said yes on People, Children (two taps), and Sam's More sheet now lists Jamie. Looking at Jamie's hub works: "Good evening, Jamie", Jamie's 27 Dec ProPresenter job with "I'll be there" and "I can't make it". But opening that Sunday (`/my/this-sunday?date=2026-12-27`) while looking as Jamie says "For leaders only". The welcome tour also starts again inside the child's hub.

Evidence: `ch-sam-ask`, `ch-pat-ask`, `ch-sam-more`, `ch-sam-acting`, `ch-sam-acting-dec27`.

Suggestion: **Change** the Sunday page's check so a guardian looking as their child is treated as the child for that child's own Sundays. **Remove** the tour from a guardian's view of a child's hub.

### 6. On the day, the leader's arrivals list is low and the booth screen waits for nothing

What happens: on the day, Pat's `/admin` puts "Here at the booth 1 of 2" 2.5 screens down on a phone (1.5 at a desk, 1.8 on a tablet), under Needs you rows about band services and training that can wait until Monday. The booth screen (`/booth`) says "Not started, waiting for a leader to call it", but calling it is the live run, which is shelved, so it never changes. It also needs a person's own sign-in, which lasts 12 hours on a shared computer.

Evidence: `L-pre-phone-admin`, `L-pre-desk-admin`, `L-pre-tab-admin`, `L-pre-booth-tv`, `L-pre-booth-signedout`, and the same screens with the service running: `L-live-phone-admin` (2.4 screens on a phone, 1.6 at a desk), `L-live-booth-tv` (one minute into the service it still says "Not started" and "Time to come"). Lee's screens did not change at all when the service began (`d-live-phone-home`, `d-live-phone-thissunday`): nothing says it has started.

Suggestion: **Move** "Here at the booth" to the top of `/admin` on a service day, above Needs you, and **Change** Needs you on the day to show only rows about today. **Change** the booth screen while live run is shelved to show the order, who is on and who has arrived, with no "waiting for a leader to call it". Booth sign-in is a later question (a device link for the booth screen); leave it until live run comes back.

### 7. The problem form makes you say what the hub already knows

What happens: with in-app forms on, `/my/problem` asks for the day (a list of seven dates back to 22 Nov, none picked) and the service (five choices, none picked) even when you are on today's only service, then a stream question; 2.4 screens on a phone. The day already implies the service. A double tap stored one row (good).

The gear fault form has the same gap: "Which service?" offers Traditional, Contemporary and Another time, with nothing picked and no choice for the special service that is running.

Evidence: `d-pre-phone-problem`, `r-problem-sent`, `f-form`.

Suggestion: **Change** the form to pick today and today's service when there is one, so a report on the day is: what went wrong, Send. Do the same in the gear fault form, and offer a special service by name when one is running. Keep the lists for a report about an earlier Sunday.

### 8. A session that ends mid-form throws the words away

What happens: with the session cookie cleared in the middle of the problem form, Send lands on `/sign-in?next=/my/problem` and comes back to an empty form. Sessions slide for 180 days, so this is rare for a phone, but a shared computer's sign-in ends after 12 hours or when the browser closes, which is exactly the booth.

Evidence: `r-expired-send`.

Suggestion: **Add** a local draft for the long free-text forms (problem, feedback, request, help card) that is put back after signing in again, and cleared on a successful send.

### 9. Watch viewers have no way to say the stream is broken

What happens: the public Watch page offers "No sound? Check the volume" and nothing else. A viewer at home who sees a frozen or silent stream cannot tell the booth; Feedback needs a sign-in.

Evidence: `x-watch-phone`.

Suggestion: **Add** a small "Stream not working?" link under the player that opens three choices (no sound, frozen, will not start) and sends one anonymous, rate-limited, Turnstile-checked note to the booth's fault list during a live window only. Pattern: Twitch and Tubi put "Report playback issue" in the player menu with a short fixed list and a one-line thank you (Mobbin, [Twitch](https://mobbin.com/flows/e92596d3-6d00-4351-b9a2-05fcde296632), [Tubi](https://mobbin.com/flows/126674c2-65c1-4b01-b6e9-634992de9a51)). Public endpoints must not write before the caller is verified, so the Turnstile check comes first.

### 10. A church member with no team cannot ask for media help

What happens: media requests (`requests.send`) are for volunteers, leaders, editors, staff and Creative leads. A church member who is not on any team cannot sign in at all (there is no door for them, and the check-email page says the same thing either way), so the request form is out of reach. Staff can send one ("Ask for something" works for Vic).

Evidence: `p-staff-requests`; `src/lib/capabilities.ts`.

Suggestion: a decision for Nathan: either **Add** a public "Ask the media team" form (like Try: Turnstile, rate limit, stored as a request) or say on the public pages that requests go through church staff. Not a code change until that is decided.

### 11. A special service uses the regular Sunday's order

What happens: the special service ("Late carol service", Friday) shows the Traditional usual order with "Still being checked by the leaders". This Sunday says "Special service, Friday, not Sunday worship" and links "Sunday's order". The booth chips for the cue person show "L ? ? S", with "?" for every empty job.

Evidence: `d-pre-phone-order`, `d-pre-phone-thissunday`, `L-pre-tab-order`.

Suggestion: **Change** a special service to start with an empty order of its own (or "No order for this service" with a link for a leader to add one), never the regular Sunday's. **Change** the empty job chip to a dash with the word "Open" for screen readers.

### 12. Restoring a backup: the runbook has a broken command and points to the wrong page

What happens: read only, nothing run. In `docs/BACKUPS.md` the restore steps show `--persist-to $env:TEMP` followed by a line break and `estore-scratch`: the `\r` of `\restore-scratch` was turned into a new line, so copying it breaks. Step 1 says `/admin` shows the last backup date; it is only in Logs, System ("Last backup 30 minutes ago").

Evidence: `docs/BACKUPS.md` around lines 162 to 169; `y-_admin_logs`.

Suggestion: **Change** the command back to `$env:TEMP\restore-scratch` and step 1 to "Logs, System". Docs only.

### 13. Youth social: settings bounce and the role has two names

What happens: Yara (Youth social member) lands on `/welcome` with a passkey prompt, and the nav offers Youth social, Academy and For you. Settings and My details both bounced back to `/welcome` on this walk, so text size and theme could not be changed; package 1 (PR 794, merged while this walk ran) now opens Settings to everyone signed in, so this needs one check on the merged code. The board works: Add an idea is one sheet (title, format, day, platform). The Roles menu says "Youth social leader" but the chip on the person says "Youth approver".

Evidence: `p-youth-landing`, `p-youth-_my_settings`, `p-youth-_my_details`, `p-youth-idea-sheet`, `p-youth-card`.

Suggestion: Check Settings and My details for a youth member on the merged package 1. **Change** the chip to "Youth social leader" to match the menu.

### 14. Swap date is one date and one way

What happens: Setup holds a single swap date (Sun 29 Nov) and service times switch on it for good (`src/lib/team.ts`: `date >= setup.swapDate ? s.after : s.before`). Times are worked out, not stored, so editing them changes past Sundays too. The edit button still says "Save to the Sheet".

Evidence: `y-setup-phone`.

Suggestion: **Change** the button to "Save". The swap date itself works for one change a year; a second (summer and back) would need a list of dates. File it as a question for Nathan, not a change.

### 15. Small things on the day and in Large text

What happens: the top rail still says "Not yet" after "I'm here" until a reload. Insights only shows this year, so in January the year is empty with no way to see last year. In Large text, the leader's phone bar labels are cut ("My Sund...", "This Sun..."), as are the enquiry stage strip and the news filter chips; the enquiry "What happens" tip covers the description.

Evidence: `d2-here-tapped`, `y-insights-member`, `acc-pat-_admin`, `acc-pat-_admin_enquiries`, `acc-pat-_admin_news`.

Suggestion: **Change** the rail to update with "I'm here". **Add** a year choice to Insights once there is a second year. **Change** the leader phone bar to wrap to two lines in Large text, as the member bar does.

### 16. AV is not told when the order changes

What happens: Pat moved Welcome up in the Traditional usual order and published it (the publish asks "What did you change?" with quick picks, good). Lee's order page showed the new order at once, but nothing on it says it changed or what changed, though the leader wrote it down.

Evidence: `x-order-editor`, `x-lee-order-after`.

Suggestion: **Add** a "Changed: Welcome moved up" line at the top of the AV order page for that Sunday, from the words the leader gave on publish.

## What works, keep it

- One-tap `/go` links: confirm, checklist, "I can't make it" and the read-only Sunday all work signed out, with "Keep my Sunday" as the safe default and an offer to sign in for the rest.
- Every email link, signed out, goes through sign-in and comes back to the page it named (`next` survives the emailed code).
- Share cards: every public page (home, the three team pages, Watch, Try) has a title, a picture and a large card.
- "I'm here" from the landing page in one tap, with the time and Undo on the next screen.
- Offline: checklist ticks are kept and sent on reconnect, and the next Sunday opens from a saved copy that says when it was saved.
- Two leaders on one Sunday: the second save says who changed it to what, and offers to keep theirs or replace it.
- A double-tapped problem form stores one row; pickers mark people "already on".
- Adding a special service: one sheet, three fields, and it says plainly that nobody is emailed.
- Adding someone to a second team on Roles is one choice, instant, with Undo.
- The order publish asks "What did you change?" with quick picks, and AV sees the new order at once.
- Keyboard: every job in the keyboard sweep could be finished by Tab and Enter with a visible focus ring, and Large text, dark theme and reduced motion kept every control in the same place.
- The "shared computer" tick on sign-in, which ends the session with the browser.

## Could not reach, and why

- **Live run, the problem report on the Sunday page and the recap**: shelved in code (`src/lib/sunday-shelf.ts`). The booth screen was judged without them.
- **After the service** (thanks, the recap, the screens once the service is over): the test service ran until about 11:45 pm, after this walk ended, and the recap is shelved anyway. Needs one look on a real Sunday afternoon.
- **A real Sunday morning**: the server clock cannot be faked, so the day was played on a special service added for Friday evening. Sunday-only wording (Traditional then Contemporary, the gap between them) was not seen.
- **Email and push delivery**: there is no mail sender or push key locally. All 37 email kinds were rendered from the samples and every link followed; push was judged from where each kind's tap goes (docs/REFERENCE.md "Push").
- **Booth bridge pages**: the bridge is off locally, so its live state could not be shown.
- **Restoring a backup**: read `docs/BACKUPS.md` only, as asked. Nothing was restored.
- **The privacy page**: opened and judged in the editor; nothing was published.
- **A church member with no team**: cannot sign in, so there was nothing to walk past the sign-in page.
- **The live hub**: everything here is from a local copy with placeholder data and people made for this audit.
