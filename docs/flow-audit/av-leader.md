# Flow audit: the AV leader

Audited 2026-12-11 on a local fixture hub (`http://127.0.0.1:4391`, placeholder people only, nothing emailed), phone 375x812 and desktop 1440x900. Screenshots: `e2e-output/flow-audit/av-leader/` (file names below are relative to that folder).

## Verdict

1. The leader's everyday core is good: "Needs you" opens each item in a sheet (phone) or a side pane (desktop) where it can be settled, and settling a drop-out took 3 taps for the leader and 2 for the person who covered. "Fill the next gap" and the Sunday panel on the Schedule are the best screens in the hub for this job.
2. The new-person path breaks. An enquiry can be moved to "Joined", but the hand-off to the Roster means retyping the name and email, "Set their first Sunday" lands on a tab without the first-Sunday controls, and the card still says it "can also be done in the Sheet's Roster tab".
3. Weekly leader work lives in "Hub settings" (Team news, Gear, Faults, Help cards), which on the phone opens another frame with only Content, Setup and More at the bottom and no visible way back. Posting team news from a phone took 9 taps plus typing.
4. On the phone every leader tab strip folds to "this tab + More", so Draft rota, Events, Away check, Safeguarding, Rota health and Logs are all behind a dropdown, and a few pages then stack two more rows of chips under it.
5. "Is Sunday covered?" has three answers with three different numbers, none above the fold on where a leader lands (`/my`, which says "Nothing on the rota for you right now"). And leader screens show a volunteer's change up to 5 minutes late: a cover that was already settled showed "Find cover" again until the next sync.

## People used

| Person                                        | What they are                        | How they were made                                                                                                           |
| --------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Quinn (`quinn@example.com`)                   | AV leader, not an admin: the persona | Pat, People > Add someone (on rota), then Roles > AV "Leader". The Roles row also said "Worship member", which I did not set |
| Pat (fixture)                                 | admin                                | unchanged; used only to create Quinn (Roles is admin only)                                                                   |
| Sam (fixture)                                 | AV volunteer                         | unchanged; said "I can't make it" for Sun, Jan 17 and read the news                                                          |
| Riley (fixture)                               | AV volunteer                         | unchanged; answered Quinn's cover ask with "Yes, I can"                                                                      |
| Avery Flowtest (`avery.flowtest@example.com`) | visitor, then a new AV volunteer     | the public Try form (signed out), then Quinn's Add someone                                                                   |

Taps and clicks are counted from where a leader lands after opening the hub (`/my`, My Sundays). Scroll is in screen heights to the thing you need (0 = visible without scrolling). Glance: clear, needs reading, or lost.

## Every job

| Job                                               | How often    | Taps phone                                                                                 | Clicks desktop      | Scroll                                    | Glance        | Problem                                                                                          |
| ------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------ | ------------------- | ----------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------ |
| See what needs me today                           | every visit  | 1 (Lead tab)                                                                               | 1 (Needs you)       | 0 (first row at 0.4)                      | clear         | Lands on My Sundays, not Needs you                                                               |
| Settle one Needs you item where it sits           | every visit  | 2 + scroll                                                                                 | 2                   | 1.0 phone, 0.8 desktop for a cover row    | clear         | Rows past the fifth fold behind "Show N more under Later" on phone                               |
| Is this Sunday covered?                           | every visit  | 1 + scroll, or 2 (More > Plan Sundays)                                                     | 1 + scroll, or 1    | 1.5 phone, 1.1 desktop on Overview        | needs reading | Three places, three numbers (5/5, "6 not yet", "5 serving")                                      |
| Jump between my own Sundays and leader pages      | every visit  | 1                                                                                          | 1                   | 0                                         | clear         | Desktop top rail says "No Sundays coming up" for a leader with no Sundays of their own           |
| Find a leader page without knowing its home       | now and then | 2 + type                                                                                   | 1 + type (Ctrl K)   | 0                                         | clear         | none: search found "Safeguarding dates" by name                                                  |
| A volunteer can't make it: find cover             | weekly       | 3 (Lead, row, Ask) + 1.0 scroll                                                            | 3                   | 1.0 / 0.8                                 | clear         | Screens lag up to 5 minutes; a settled cover shows "Find cover" again until the sync             |
| The person asked says yes                         | weekly       | 2 (cover link, "Yes, I can")                                                               | 2                   | 0.5 to the link                           | clear         | none                                                                                             |
| Late drop-out on Saturday night                   | weekly       | 3                                                                                          | 3                   | 0 to 0.4 (This Sunday group)              | clear         | Same 5-minute lag, worst on a Saturday night                                                     |
| Fill the next open job                            | weekly       | 4 (More, Plan Sundays, Fill the next gap, Put in)                                          | 3                   | 0                                         | clear         | none                                                                                             |
| Move a person or change a slot                    | weekly       | 5 to 6 (Sundays past the fourth need "Show 4 more Sundays")                                | 4                   | 0 to 1                                    | clear         | none worth a finding                                                                             |
| Who hasn't said "I'll be there"                   | weekly       | 1 + scroll ("Confirmations, See who")                                                      | 1 + scroll          | 1.6 / 1.1                                 | needs reading | Below Needs you on Overview                                                                      |
| This Sunday: who is on, order, run of service     | weekly       | 1 (This Sunday)                                                                            | 1                   | 0                                         | clear         | Live runs and arrivals are shelved or switched off here, so running the service was not testable |
| Media requests                                    | weekly       | 2 (Lead, Requests tab)                                                                     | 2                   | 0                                         | clear         | none                                                                                             |
| Post team news (Sam then sees it)                 | weekly       | 9 + typing                                                                                 | 6 + typing          | editor is 2.5 screens on phone            | needs reading | Lives in Hub settings; Publish emails 22 people by default, the box is under the body            |
| Gear due, a fault reported                        | weekly       | 2 from the Needs you row; 5 cold (More, Hub settings, Setup, More, Faults)                 | 2; 3 cold           | 0                                         | needs reading | Gear, Faults and Help cards sit in Hub settings                                                  |
| A new enquiry: first reply                        | weekly       | 4 to 5 (Lead, Show more, row, Open the board, card)                                        | 4                   | 1.0 desktop, folded on phone              | clear         | Filed under "Later", 8th of 9 rows                                                               |
| Enquiry to Roster to first Sunday                 | monthly      | about 14 + retyping name and email                                                         | about 12 + retyping | 0                                         | lost          | Retyping, a dead-end link, Sheet wording (finding 1)                                             |
| Draft next month's rota                           | monthly      | 4 (More, Plan Sundays, More, Draft rota) + 1 per Accept                                    | 2 + 1 per Accept    | 0.5 to the first suggestion               | clear         | Draft rota hidden behind More on phone                                                           |
| Away dates across the team                        | monthly      | 4 (More, Plan Sundays, More, Away check)                                                   | 3                   | 0                                         | lost          | No team view; "Away check" compares "the hub" with "the rota"                                    |
| Rota health and the report                        | monthly      | 2 (Report); 4 for Rota health                                                              | 1; 2                | 0                                         | clear         | Rota health behind More on phone                                                                 |
| Give someone learning                             | monthly      | 6 (More, Training, Assigned learning, Give learning, pick, Give it)                        | 5                   | 0                                         | clear         | none                                                                                             |
| Check learning progress                           | monthly      | 2                                                                                          | 1                   | 0; Training table is 3.8 screens on phone | clear         | none                                                                                             |
| Add or renew a safeguarding date                  | monthly      | 2 from the Needs you row; 5 cold (More, People, More, Safeguarding, Add a date) + 3 fields | 4 cold              | 0                                         | clear         | Three rows of navigation on phone                                                                |
| Feedback, logs, search words                      | monthly      | 4                                                                                          | 2 to 3              | 0                                         | clear         | Behind More                                                                                      |
| Add a person                                      | monthly      | 4 + 2 fields (More, People, Add someone, Add)                                              | 3 + 2 fields        | 0                                         | clear         | "Phone numbers stay in the Sheet" under the title                                                |
| Edit a person's jobs and training                 | monthly      | 3 (More, People, person) then Learning tab                                                 | 2 then tab          | 0                                         | clear         | none                                                                                             |
| Retire a person                                   | yearly       | 3 (People, row status menu)                                                                | 2                   | 0                                         | clear         | Not done: I changed no one else's status                                                         |
| Mark someone under 18                             | yearly       | 4 (More, People, person, Care)                                                             | 3                   | 0.5                                       | needs reading | "Care" does not say what is in it                                                                |
| Events rota                                       | monthly      | 5 (More, Plan Sundays, More, Events, Add an event)                                         | 3                   | 0                                         | needs reading | "Events" twice in the strip; rows say "From the Sheet"                                           |
| Thanks and milestones                             | monthly      | 3 (People, person, Say thanks)                                                             | 3                   | 0                                         | clear         | Seen, not sent                                                                                   |
| Rota setup: services, swap date, special services | yearly       | 3 (More, Hub settings, Setup)                                                              | 2                   | 0                                         | clear         | none                                                                                             |
| Switches                                          | once         | 4+                                                                                         | 3                   | 0                                         | needs reading | Says two switches are "switched on in the rota Sheet"                                            |
| Help cards, First Sunday pack                     | yearly       | 5; 4                                                                                       | 3; 3                | 0                                         | clear         | none                                                                                             |

## Findings, worst first

### 1. A new person can't get from the enquiry board onto the rota without retyping and a dead end

What happens now. Avery filled in the public Try form. Quinn saw "Avery Flowtest asked to try a Sunday" in Needs you, opened the board and moved the card New, Contacted, Tried a Sunday, Joined. At "Tried a Sunday" the card shows "3 to do by hand: On the Roster, Day set, Buddy picked" and says to add them "on the Roster page... It can also be done in the Sheet's Roster tab. This ticks itself after the next sync". The only button, "Add them on the Roster page", opens `/admin/people?from=3` with nothing filled in, so the leader opens Add someone and retypes the name and email the card already holds. After adding, New people offers "Set their first Sunday", which goes to `/admin/people/Avery#first-sunday`. That anchor doesn't exist: the page opens on Overview, and the first-Sunday controls (day, job to watch, buddy) are on the Care tab, which the link never opens.

Evidence: `quinn-enquiry-card-desk.jpg`, `quinn-enquiry-joined-desk.jpg`, `quinn-enquiry-to-roster-desk.jpg` (People, no form, nothing filled), `quinn-first-sunday-set-desk.jpg` (Overview, no first-Sunday control), `quinn-person-sam-care-phone.jpg` (where the controls really are). About 14 taps on phone, two fields retyped, one link to the wrong tab.

Suggestions:

- Change "Add them on the Roster page" to "Add Avery to the Roster", opening Add someone already filled with the name, email and the job they ticked.
- Add the first Sunday to the card itself: once Avery is on the Roster, "Day set" and "Buddy picked" open the same day, job and buddy pickers that the Care tab has.
- Change the "Set their first Sunday" link to open the Care tab (`?tab=care#first-sunday`), and give that block a heading that says "First Sunday" in the tab's name or the Overview.
- Remove the "Sheet's Roster tab" sentence.

### 2. Weekly leader jobs are filed under "Hub settings", a separate frame on the phone

What happens now. Hub settings is described as "Content and Setup for the whole hub", but it holds Team news (weekly), Gear and Faults (weekly) and Help cards. On the phone it opens a frame whose bottom bar is only Content, Setup and More, with no visible link back to the AV Team (the logo is the only way out). Posting news from the phone: More, Hub settings (lands on All content), the strip's More, Team news, Write news, title, Start writing, body, Publish. 9 taps plus typing. A fault cold from the phone is 5 taps.

Evidence: `quinn-phone-more-sheet.jpg`, `quinn-hub-settings-phone.jpg`, `q3-admin_news-phone.jpg` (bar: Content, Setup, More), `quinn-news-editor-phone.jpg`.

Suggestions:

- Move Team news into the Lead group (or give People or Needs you a "Post news" action), so it opens in the AV frame.
- Move Gear, Faults and Help cards to a Lead destination for kit (the member side already has a "Kit" group with Gear). Keep Hub settings for things a leader changes once a year (rota setup, switches, public pages, wording).
- Add a visible "Back to AV Team" at the top of the Hub settings frame on the phone, as desktop has in the sidebar.

### 3. On the phone, every leader tab strip folds to "current tab + More"

What happens now. Overview's strip scrolls sideways, but Schedule, People, Training, Report and Setup show only the current tab and a "More" dropdown on a 375px phone. Draft rota, Worship documents, Events, New people, Enquiries, Safeguarding, Rota health, Stream, Logs, Switches, Gear and Faults are all one hidden tap away, and you have to know they exist. Some pages then add two more rows: Events has tab, then "Events / Shoots" chips, then "Coming up / Past / Archived"; Safeguarding has "More: Safeguarding", then "Training dates / Under 18s", then "All / To renew / Up to date".

Evidence: `q1-admin_schedule-phone.jpg` ("Sundays" + More), `q3-admin_events-phone.jpg`, `q3-admin_people_safeguarding-phone.jpg`. Desktop shows the same strips in full (`q1-admin-desk.jpg`).

Suggestions:

- Change the folded strip to the scrolling strip Overview already uses, so the next tab's name peeks in at the edge.
- Merge the second chip row into the strip where a tab's children are only two (Events/Shoots, Training dates/Under 18s), so a phone page has at most two rows of navigation.

### 4. Leader screens show a volunteer's change up to five minutes late, and a settled cover looks unsettled

What happens now. Sam pressed "I can't make it" for Sun, Jan 17. The database changed at once (Sound, Contemporary empty, Sam away) and Sam was told the leaders "have it", but Quinn's Schedule still showed Sam on that job and Needs you had no row until the rota sync ran (the 5-minute cron in production; triggered by hand here). Then Quinn asked Riley, and Riley said yes. Until the next sync Quinn's row went back to "Sam can't make Sun, Jan 17. Find cover" with no "Riley asked" or "Riley said yes", and the Schedule still said "Needed". A leader on Saturday night would ask a second person or put someone in by hand.

Evidence: `sam-cant-make-done-phone.jpg`, `quinn-cover-sheet-phone.jpg`, `quinn-cover-asked-phone.jpg`, `riley-cover-ask-phone.jpg`; audit rows `cantMakeIt` 00:55:45, `askToCover` 00:59:43, `requestYes` 01:00:51, the `sync` 01:01:02 after which the row cleared and the Schedule read "Riley Confirmed".

Suggestions:

- Change the rota write path to refresh the mirror for that Sunday right after any hub rota write (the overlay already exists), so leader screens follow at once.
- Until then, keep a row's last action on it ("Riley said yes, the rota catches up in a few minutes") instead of dropping back to "Find cover".

### 5. Pages still tell leaders to go to the Sheet, or compare "the hub" with "the rota"

What happens now. The Sheet was retired on 2026-12-09, but leader pages still point at it: People ("Phone numbers stay in the Sheet"), Add someone ("Phone numbers are added in the Sheet"), Roles warnings ("once the Roster and Setup tabs of the Sheet are fixed"), Switches ("switched on in the rota Sheet, not here, because the Sheet does the sending"), Events ("From the Sheet", "Nothing here goes to the Sheet"), Logs, the enquiry card, and the person Care tab ("the Sheet does not change"). Needs you has a row "3 away dates differ between the hub and the rota", which opens "Away check" with "Only in the rota 3, Copy into the hub". With one rota, a leader can't tell what "the rota" means here or where to act.

Evidence: `pat-add-person-desk.jpg`, `q4-admin_switches-phone.jpg`, `q3-admin_events-phone.jpg`, `q2-admin_away-desk.jpg`, `quinn-enquiry-joined-desk.jpg`.

Suggestions:

- Change every leader-facing "Sheet" line to say what is true now (phone numbers are not kept; the hub sends the emails).
- Merge or remove Away check: if the two away stores still differ, settle them once in a migration, then drop the Needs you row and the page.

### 6. "Is Sunday covered?" has three answers, none where the leader lands

What happens now. A leader lands on My Sundays (`/my`), which for Quinn says "Nothing on the rota for you right now" and a list of links. On Overview the answer is the "Coverage, Sun, Dec 13: 5/5, Every job filled" card at 1.5 screens down on the phone (1.1 on desktop), under all of Needs you. The Schedule's first row says "All filled, 6 not yet, 2 to check". This Sunday says "5 serving" with a "Not yet" on each person. The 6 includes the Photo job, the 5 doesn't, and "2 to check" isn't explained there.

Evidence: `quinn-my-phone.jpg`, `q1-admin-phone.jpg`, `q1-admin_schedule-phone.jpg`, `q2-my_this-sunday-phone.jpg`.

Suggestions:

- Add a one-line "This Sunday" readout at the top of Needs you, the same words everywhere: "Sun, Dec 13: every job filled, 0 of 6 said yes, See who".
- Change a leader's landing to Needs you, or put that one line at the top of My Sundays for anyone who leads.
- Change the three counts to use the same set of jobs, and say "AV and Photo" when Photo is included.

### 7. Needs you puts people who are waiting below system checks

What happens now. The list is grouped "This Sunday" then "Later". Under This Sunday came "2 things to check on the order of worship" and a prep item. A drop-out for next Sunday (Alex, Dec 20) and the new enquiry sat under Later, the enquiry 8th of 9 rows. On the phone about five rows show before "Show N more under Later", so the enquiry was folded away entirely.

Evidence: `q1-admin-phone.jpg`, `q1-admin-desk.jpg`; enquiry row at 1.02 screens on desktop, not visible on phone without "Show more".

Suggestions:

- Change the ranking inside each group so a person waiting on a leader (a drop-out, a new enquiry, a cover ask that ran out) comes before a check (order of worship, upkeep, training dates).
- Change the phone fold to show every row of the "people waiting" kind and fold only checks.

### 8. Publishing team news emails the whole team by default, and the box is out of sight

What happens now. "Email and push this to the team" is ticked by default and sits under the body, near the end of a 2.5-screen editor on the phone; the Publish button is at the top. Publishing "Flow audit test news" answered "Published. The team sees this now. Sending to 22 people." (nothing went out here: no mail sender locally). Sam saw it in the bell and under "New since your last visit" (2.9 screens down on `/my`).

Evidence: `quinn-news-editor-phone.jpg`, `quinn-news-published-phone.jpg`, `sam-my-after-news-phone.jpg`.

Suggestion: Change the Publish button to say what it will do ("Publish and email 22", or "Publish, no email" when unticked), or move the box beside the button.

### 9. There is no view of who is away across the team

What happens now. The More sheet describes Plan Sundays as "Sundays, the draft and away dates", but the only away page is Away check (a comparison, finding 5), behind the strip's More. Away shows per Sunday inside the Sunday panel ("Jordan, away") and on each person, but a leader planning a month can't see "who's away when" in one place.

Evidence: `q2-admin_away-desk.jpg`, `quinn-open-sunday-desk.jpg`.

Suggestion: Add a "Who's away" view to Plan Sundays (Sundays down, names across, from the same away data the pickers use), in place of Away check.

### 10. Smaller things

- Change: the Events strip shows "Events" twice (the tab and its first child), `q3-admin_events-phone.jpg`.
- Change: the desktop top rail says "No Sundays coming up" for a leader with none of their own; for a leader it could name the team's next Sunday, `q1-admin-desk.jpg`.
- Remove: `/admin/all` lists Live runs and Sunday recap under Today though both are shelved and have no tab, `q2-admin_all-phone.jpg` (6 screens long on the phone). Search already does its job better.
- Change: the cover ask Riley got reads "After Sun, Dec 13, Quinn will ask someone else" for an ask about Jan 17; "If you haven't answered by Sun, Dec 13" would read more easily, `riley-cover-ask-phone.jpg`.

## What works, keep it

- The Needs you decision sheet and pane: a drop-out opens with each possible cover's training, whether they're free, when they last served and how many Sundays this makes against what they asked for, then Ask or Put in. Three taps from the bottom bar (`quinn-cover-sheet-phone.jpg`).
- The whole cover round trip once synced: Sam told the leaders in 2 taps, Riley answered in 2, Sam's For you then said the job "is covered".
- "Fill the next gap" and the Sunday panel on the Schedule: reasons beside every name ("already on", "away", "over their limit", "not trained yet"), Earlier and Later Sunday buttons (`quinn-fill-gap-phone.jpg`, `quinn-open-sunday-desk.jpg`).
- The phone More sheet lists the Lead group in plain words with a one-line description each (`quinn-phone-more-sheet.jpg`).
- Search finds leader pages by name, so `/admin/all` is not needed as a crutch (`quinn-search-safeguarding-phone.jpg`).
- One tap between your own Sundays and the leader pages, both widths, and the frame stays in AV Team.
- Short dialogs: Add someone (name, email, on rota), Give learning, Add a date (`pat-add-person-desk.jpg`, `quinn-give-learning-phone.jpg`, `quinn-safeguarding-add-phone.jpg`).
- The person page with its siblings list beside it on desktop, and Previous / Next person on the phone.
- The Draft rota's suggestions with a reason for each and one-tap Accept (`q1-admin_draft-phone.jpg`).

## What I could not reach, and why

- Running a live service (Live runs, the cue tiles, arrivals, "I'm here") and the Sunday recap: Live Sunday mode is shelved in code and the arrivals switch is off locally, so those pages only show their empty or shelved state.
- Email and push: no mail sender locally, so the leader alert for a drop-out, the enquiry email and the news email were not seen; the enquiry card said "Email to leaders: Not tried".
- The production sync timing: the 5-minute lag in finding 4 is from the code (sidecar cron) and a local `sync` run, not timed live.
- Roles (making someone a leader) is admin only, so I used Pat for that one step; a plain leader sees "Your team" instead.
- Retiring a person and sending thanks: counted from the screens, not done, so no one else's row changed.
- The Church overview is hidden from leaders by design (a tab only for church staff).
