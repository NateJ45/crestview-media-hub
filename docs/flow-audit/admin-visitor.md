# Flow audit: hub admin, content editor, staff viewer, first-time visitor

Walked 2026-12-11 on a local fixture hub (placeholder people, nothing emailed), at phone 375x812 and desktop 1440x900. Screenshots are in `e2e-output/flow-audit/admin-visitor/` (names given below). Clicks count from the place the person lands after signing in (Pat lands on `/my`, his own Sundays). "Scroll" is in screen heights; 0 means on the first screen.

## Verdict

1. The public side works: a stranger can say "I want to help with sound" in 5 taps on a phone from `/av` (6 from home), the form really sends, and the enquiry reaches the leaders' queue at once.
2. The admin's morning look is the weakest flow: three workspaces, three separate "what needs me" places (AV and Creative queues share items, Worship has no queue at all), and no view across teams for someone who leads all three.
3. Desktop reads as one app; the phone does not quite. Tab strips on the phone show only the current tab plus "More", so most admin jobs cost 4 to 6 taps on a phone against 2 or 3 at a desk.
4. Naming is the main source of "where am I": "Hub settings" is both a sidebar destination (which opens All content) and a page buried in it; All leader pages lists two "Overview", two "Enquiries" and two "Emails" with no team.
5. The editor and the staff viewer land somewhere sensible-ish, but neither is told what they are there for, the viewer's one "Waiting for you" item is a dead end, and neither can open Settings (text size, theme) at all.

## Every job

Clicks are taps or clicks to reach the place and finish the job (typing a field counts as one).

| Job                                                          | How often   | Phone                                       | Desktop         | Scroll                                            | Glance        | Problem                                                                                       |
| ------------------------------------------------------------ | ----------- | ------------------------------------------- | --------------- | ------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------- |
| **Admin (Pat)**                                              |             |                                             |                 |                                                   |               |                                                                                               |
| Land after sign-in                                           | every visit | 0                                           | 0               | 0                                                 | clear         | Lands on his volunteer Sundays; the leader queue is 1 tap away (Lead, with a count). Fine.    |
| Morning look: is anything on fire, all three teams           | daily       | 6                                           | 5               | AV queue 1.1 to 1.4 (phone, behind "Show 5 more") | needs reading | Three places, overlapping items, no all-teams view (finding 1)                                |
| Switch workspace and lead from it                            | daily       | 2                                           | 2               | 0                                                 | clear         | Works and keeps you in lead mode. Creative's "Team health" opens AV numbers (finding 8)       |
| Church overview (what staff see)                             | weekly      | 3                                           | 2               | 0                                                 | clear         | Only reachable through All leader pages for Pat                                               |
| Open Hub settings (Watch player, leaders' faces, chat)       | monthly     | 3                                           | 2               | 2.6 phone, 1.6 desk                               | lost          | "Hub settings" opens All content; the real page is a row near the bottom (finding 2)          |
| Switches                                                     | monthly     | 5                                           | 3               | 0                                                 | needs reading | Hub settings, Setup, then the strip's More on phone                                           |
| Edit a public page from the page                             | monthly     | 1                                           | 1               | 0                                                 | clear         | "Edit this page" in the corner, straight to the editor. Good                                  |
| Change words and save a draft                                | monthly     | +5                                          | +5              | 0                                                 | needs reading | Every save asks "What did you change?" first; the error sat out of sight (finding 10)         |
| Planned publish                                              | rare        | +5                                          | +5              | 0                                                 | clear         | More, Publish on a day, day, time, publish. Could not finish locally (see end)                |
| Job wording                                                  | rare        | 1 from `/av` (5 screens down) or 3 from hub | 1 or 2          | 5.05 on `/av`                                     | clear         | Fine                                                                                          |
| Pictures: add many at once                                   | weekly      | 4                                           | 3               | 0                                                 | clear         | Drop zone plus "From which shoot?" Clear                                                      |
| Pictures: Needs details filter                               | weekly      | +1                                          | +1              | 0                                                 | clear         | Counts on each filter chip. Good                                                              |
| Batch release                                                | weekly      | N+2                                         | N+1             | 0                                                 | clear         | Tick, then "Set release and approver" in a bar. Good                                          |
| Document library (leaders' side)                             | monthly     | 4                                           | 3               | 0                                                 | needs reading | Lives under Training, Guides, then a "Documents" link; not where you would look for a library |
| Give someone a role (new person off the rota)                | monthly     | 9                                           | 7               | 0                                                 | clear         | Phone needs strip More to reach Roles; form itself is 4 actions and a clear toast             |
| Make someone a team lead                                     | yearly      | 5                                           | 3               | about 1 screen on phone                           | needs reading | Table starts below stale Sheet warnings; column headers scroll away (finding 7)               |
| Remove access                                                | rare        | 6                                           | 4               | varies                                            | needs reading | Roles, a row's "...", "Open their access", then the person page. Not finished (see end)       |
| Who has not signed in                                        | monthly     | 5                                           | 3               | 0                                                 | clear         | Filter chip with a count. Good                                                                |
| Email controls and words                                     | monthly     | 5                                           | 3               | list 12.1 phone, 5.9 desk                         | needs reading | Very long list; two "More" buttons stacked on phone (finding 11)                              |
| Send myself a test email                                     | rare        | 6                                           | 4               | 0 (button in the bar)                             | clear         | "Send me a test" sits in the top bar. Good                                                    |
| Booth links (integrations, bridge)                           | rare        | 6                                           | 4               | 4.9 phone, 2.7 desk                               | needs reading | A sub-page of Switches; long                                                                  |
| Logs and backup state                                        | weekly      | 4                                           | 2               | 0                                                 | needs reading | Backup lamp lives in Logs, System; nothing in the nav says "backup"                           |
| Search report, Feedback                                      | monthly     | 5                                           | 3               | 0                                                 | clear         | Both behind Team health's More                                                                |
| Insights across teams                                        | monthly     | 2 to 4                                      | 1 to 2          | 0 to 2.6                                          | needs reading | Report is AV only; Creative health is a separate tab; band has none (finding 8)               |
| Stream report                                                | weekly      | 4                                           | 2               | 3.0 phone                                         | clear         | Fine                                                                                          |
| Licensing (song log)                                         | weekly      | 6                                           | 4               | 0                                                 | needs reading | Hub settings, Setup, More, Licensing for a weekly worship job (finding 13)                    |
| Safeguarding dates, Under 18s                                | monthly     | 4, 5                                        | 2, 3            | 0                                                 | clear         | Fine                                                                                          |
| All leader pages                                             | as needed   | 2                                           | 1               | 7.1 phone, 3.1 desk                               | needs reading | 63 pages; duplicate names with no team (finding 6)                                            |
| Answer a new enquiry                                         | weekly      | 4                                           | 3               | 1.4 phone, 1.09 desk                              | needs reading | Sits under "Later"; address not tappable in the queue sheet (finding 5)                       |
| Move an enquiry on the board                                 | weekly      | 4                                           | 2               | 0                                                 | clear         | Board panel has a mailto link and a "Move to Contacted" button. Good                          |
| **Editor (Eden)**                                            |             |                                             |                 |                                                   |               |                                                                                               |
| Land after sign-in                                           | every visit | 0                                           | 0               | 0                                                 | needs reading | Lands on Guides, with no word on what an editor does (finding 9)                              |
| Edit a public page                                           | monthly     | 4                                           | 3               | 0                                                 | clear         | Content, Public pages, Edit. Or 1 tap from the public page corner                             |
| Pictures                                                     | weekly      | 3                                           | 2               | 0                                                 | clear         | Fine                                                                                          |
| Change text size or theme                                    | once        | none                                        | none            |                                                   | lost          | `/my/settings` bounces back to Guides (finding 3)                                             |
| **Viewer (Vic, church staff)**                               |             |                                             |                 |                                                   |               |                                                                                               |
| Land after sign-in                                           | every visit | 0                                           | 0               | 0                                                 | clear         | Church overview: "Read only. The same numbers the leaders see." Good opening                  |
| Act on "Waiting for you"                                     | weekly      | 1, then nothing                             | 1, then nothing | 0.3                                               | lost          | The only item links to a page the viewer cannot open; it bounces them back (finding 3)        |
| Read the report                                              | monthly     | 2                                           | 1               | 0                                                 | clear         | Fine                                                                                          |
| Change text size or theme                                    | once        | none                                        | none            |                                                   | lost          | Same bounce as the editor (finding 3)                                                         |
| **First-time visitor**                                       |             |                                             |                 |                                                   |               |                                                                                               |
| What is this, is it for me (home)                            | once        | 0                                           | 0               | 0                                                 | clear         | "Three teams. One Sunday." plus one line naming the jobs                                      |
| Team pages `/av`, `/creative`, `/worship` first screen       | once        | 0                                           | 0               | 0                                                 | clear         | Each says what the team does in one line, with Try a Sunday                                   |
| I want to help with sound: send the form                     | once        | 6 from home, 5 from `/av`                   | same            | 0 (dialog; Send at 0.93 of the screen)            | clear         | Two versions of the form ask in a different order (finding 12)                                |
| I am on the team, where do I sign in                         | weekly      | 1                                           | 1               | 0                                                 | clear         | "Team sign in" in the corner on every page                                                    |
| Watch the service                                            | weekly      | 2                                           | 2               | 0                                                 | clear         | Home, Menu, Watch live. Off air shows the next service and Add to calendar                    |
| Learn the jobs (`/learn`)                                    | once        | 2                                           | 2               | 0                                                 | needs reading | Title says "the jobs" but it is the AV jobs only                                              |
| Hit a broken link (error page)                               | rare        | 0                                           | 0               | 0                                                 | clear         | Says so and lists places to go                                                                |
| Old addresses (`/jobs`, `/sunday`, `/get-involved`, `/team`) | rare        | 0                                           | 0               | 0                                                 | clear         | All 308 to the right block or sign-in                                                         |
| First sign-in screen (code)                                  | once        | 2                                           | 2               | 0                                                 | clear         | "Check your email", 6 numbers, a link option. Copy assumes a rota (finding 14)                |

## Findings, worst first

### 1. The admin's morning look is three queues, and they overlap

- **Now:** Needs you is per workspace. AV shows 9 things, Creative shows 9 things, and two of them ("Sermon slides for Sun, Dec 13", "New request: Picnic flyer") are in both. The band's shortfall appears as one row in the AV queue ("3 band services are not complete"), while the Worship workspace has no Needs you at all: switching to it lands on the band grid. The phone's "Lead 9" badge counts only the workspace you are in. To answer "is anything on fire" Pat opens AV (1 tap), expands "Show 5 more", switches to Creative (2 taps), switches to Worship (2 taps), and reads the same rows twice.
- **Evidence:** `/admin` and `/admin/creative`, `pat-land-desk-admin.jpg`, `switch-desk-Creative.jpg`, `switch-desk-Worship.jpg`; 6 taps phone, 5 desk; AV queue runs 1.1 to 1.4 screens on a phone.
- **Suggest (Merge):** for someone who leads two or more teams, add an "All teams" chip beside All / This Sunday / Later on Needs you, with each row wearing its team name, and count shared items (requests, prep) once. **Add:** a Needs you entry in the Worship workspace's Lead group, even if it is just the band rows.

### 2. "Hub settings" is two different things

- **Now:** the sidebar's "Hub settings" (and the phone More sheet's) opens All content. The page actually called Hub settings (Watch player, leaders' faces, chat, teams and cover) is one row in the Settings group at the bottom of All content: 1.6 screens down at a desk, 2.6 on a phone. On the hub frame the rail also drops the workspace name, so on a phone you see "Up to date" and a Content / Setup bar with no word for where you are.
- **Evidence:** sidebar link `Hub settings [/admin/content]`; `pat-desk-admin_content.jpg`, `pat-phone-admin_content.jpg`; 3 taps plus 2.6 screens on phone.
- **Suggest (Change):** give the destination its own name ("Hub" or "Site and setup") and keep "Hub settings" for the page, or put Hub settings first in the Settings group and pin that group to the top. Either way, one name, one place.

### 3. Grant people (editor, church staff) meet dead ends and have no Settings

- **Now:** the viewer's Church overview opens with "Waiting for you: 2 sermon clips are waiting for the preacher's OK". The row links to `/admin/content/social/clips`, which a viewer may not open, so tapping it reloads Church overview. Both the viewer and the editor are sent back to their landing page from `/my/settings` and `/my/details`; their account menu holds only Tours and help, Feedback, Public site and Sign out. They cannot choose Large text or a theme, which the hub's own accessibility rules require to work.
- **Evidence:** `vic-phone-my.jpg`, `vic-phone-clip.jpg` (still Church overview after the tap), `acct-eden.jpg`; `/my/settings` returns Church overview for Vic and Guides for Eden. The Creative session saw the same redirect for off-rota team people (`src/routes/(team)/+layout.server.ts` allow list).
- **Suggest (Change):** show a "Waiting for you" row only when the reader can open its target, or word it as information with no link. **Add:** Settings (at least Appearance and text size) to the allow list for every signed-in person.

### 4. On a phone, sibling pages hide behind the strip's "More"

- **Now:** many leader tab strips on a phone show just the current tab and a "More" button (People: "Roles and teams · More"; Content: "All content · More"; Setup: "Rota setup · More"). Every move to a sibling page costs two taps, which is why admin jobs run 4 to 6 taps on a phone against 2 or 3 at a desk. The Emails page shows two "More" buttons stacked one above the other (page actions and the strip), with nothing to tell them apart.
- **Evidence:** phone surveys in `_tools/pat-survey.txt`; `pat-phone-admin_people_roles.jpg`, `pat-phone-admin_emails.jpg`. Give a role: 9 taps phone, 7 desk; Switches: 5 against 3; Licensing: 6 against 4.
- **Suggest (Change):** let the strip scroll sideways with the tabs visible (as Overview, Requests, Prep already does at 375px) and keep "More" only for real overflow; give the page-actions button a different word ("Actions") so two "More" never sit together.

### 5. A new enquiry waits under "Later", and its address is not tappable

- **Now:** Taylor's enquiry (sent through the real form) appeared in Needs you as row 8 under "Later", after training renewals, open slots and gear upkeep; on a phone it is behind "Show 5 more", 1.4 screens down. The decision sheet shows the email address as plain text, so a leader on a phone has to copy it; the board's panel does make it a mailto link.
- **Evidence:** `enq-phone-1-admin.jpg`, `enq-phone-2-decision.jpg` (no link in the sheet), `enq-phone-4-boardpanel.jpg` (mailto present).
- **Suggest (Move):** file a new enquiry under This Sunday (or a short "People waiting" group at the top) for its first few days, because a stranger's interest cools fast. **Add:** the same `contactHref` link in the queue sheet as on the board.

### 6. All leader pages is a crutch with duplicate names

- **Now:** 63 pages, 7.1 screens on a phone. It lists "Overview" twice (AV and Creative), "Enquiries" twice and "Emails" twice, told apart only by the description. Pat needs it to reach Church overview, and several pages (Search, Feedback, Licensing, Speed) are otherwise behind a strip's More.
- **Evidence:** `/admin/all`, `pat-desk-admin_all.jpg`.
- **Suggest (Change):** put the team name on rows that exist per team ("Overview, Creative"), as the page headers already do. It is fine as a map once the names are unique; the fixes in findings 2 and 4 reduce how often anyone needs it.

### 7. Roles opens with stale Sheet warnings and loses its column headers

- **Now:** before the list, "Before everyone can sign in" says three leaders are named "in Setup" but missing from "the Roster tab", and "These clear themselves once the Roster and Setup tabs of the Sheet are fixed". The Sheet was retired on 2026-12-09, so the advice cannot be followed, and on a phone it pushes the people list about one screen down. On a desk the AV / Creative / Youth social / Worship column headers scroll away, so by row ten you cannot tell which select is which team.
- **Evidence:** `pat-desk-admin_people_roles.jpg`, `pat-phone-admin_people_roles.jpg`, `roles-desk-more-sam.jpg` (no headers in view).
- **Suggest (Change):** reword the check for the hub (or drop it if the hub no longer needs it), and fold it under a one-line notice; make the table header sticky.

### 8. "Team health" in the Creative workspace shows AV numbers

- **Now:** Creative's Lead group links Team health to `/admin/report`, the same AV report ("Jobs filled 90%, next 8 weeks"), under a frame that says Creative. Creative's own rota health is a separate tab (`/admin/creative/health`); the band has none. There is no single place with the three teams' numbers side by side.
- **Evidence:** Creative sidebar `Team health [/admin/report]`; `report/+page.server.ts` reads no workspace; `pat-desk-admin_report.jpg`.
- **Suggest (Change):** point Creative's Team health at Creative rota health first; later, add a team chip to the Report.

### 9. The editor lands on Guides with no orientation

- **Now:** Eden (Editor) signs in to the Guides list, under a sidebar group called "Run the team: Academy", with "Manage: Content" below. Nothing says that an editor looks after the public pages, pictures and words. Public pages are 3 taps away on a desk, 4 on a phone.
- **Evidence:** `eden-desk-my.jpg`, `eden-phone-my.jpg`, `eden-phone-more.jpg`.
- **Suggest (Change):** land editors on All content (it already lists everything they may change, grouped by where people see it), and add a one-line "You can change the public site, pictures and guides" under the title for this role.

### 10. Saving a page edit: a reason every time, and an error you cannot see

- **Now:** Save draft opens "What did you change?" and the Save button stays disabled until you pick a reason, so every draft save is three taps. When the save failed, the banner said "They are marked in red" but the marks were only on the Sections list, not in the section being edited; three sections I had not touched were flagged. Fields show raw Markdown (`**catches the sermon**`).
- **Evidence:** `editdo-desk-1c-savesheet.jpg`, `editdo-desk-3-plan.jpg`, `editerr-2-sections.jpg`. Locally the failures were "Pick a picture from the list", most likely because the fixture library lacks the built-in pictures; worth checking on the live hub before acting.
- **Suggest (Change):** ask for the note on Publish only (drafts are private), and when a save fails, open the first flagged section. Keep the Markdown but show a bold toggle, or a hint under the field.

### 11. Emails is very long

- **Now:** `/admin/emails` is 12.1 screens on a phone (5.9 at a desk) because the full preview of an email sits under the list. One email's own page is 6.8 screens on a phone.
- **Evidence:** `pat-phone-admin_emails.jpg`, `_tools/pat2.json`.
- **Suggest (Change):** fold the preview behind "Preview" (the button already exists in the bar) on the list page.

### 12. The public Try form asks in two different orders

- **Now:** the form at the foot of home asks "Which sounds like you?" first and contact second; the Try dialog asks name and contact first, then jobs. Both work; it reads as two forms. `/av` is 20.9 screens long on a phone (home 14.5), which is fine because Try a Sunday is in the hero and the dock, but anything placed low on it is unlikely to be seen.
- **Evidence:** `try-phone-1.jpg`, `try2-phone-1-dialog.jpg`; `_tools/pub-survey.txt`.
- **Suggest (Change):** one order everywhere; jobs first reads better for a stranger ("what would I do") and matches home.

### 13. The song log is filed as a hub setting

- **Now:** Licensing (song log, licences) sits in Hub settings, Setup, More: 4 clicks at a desk, 6 on a phone, for something logged every week, and it is not in Pat's Worship workspace.
- **Evidence:** `admin-nav.ts` Setup overflow; `pat-phone-admin_songs.jpg`.
- **Suggest (Move):** add Song log to the Worship workspace's Lead group (the Worship session may report the same).

### 14. Sign-in copy assumes a rota

- **Now:** the sign-in page says "For people on a Crestview team rota", and the code page says "If you are on a team rota, we have sent...". Church staff and editors are not on a rota and may give up.
- **Evidence:** `signin-phone-1.jpg`, `signin-phone-2-code.jpg`.
- **Suggest (Change):** "For people on a Crestview team or church staff".

## What works, keep it

- "Edit this page" in the public corner: 1 tap from the page to an editor with a live phone and desktop preview, sections listed top to bottom, and Back to the page.
- The Try a Sunday dialog: one screen, opens on the team page's own jobs, sent in 5 taps from `/av`; the thank-you names the leaders who will get in touch.
- The enquiry reaches Needs you instantly with a decision sheet ("Answered" moves it to Contacted, nothing is emailed or deleted), and the board panel has a mailto and a clear next stage.
- Workspace switching keeps you in lead mode on both phone and desk, and the switcher sits in one place.
- "Add someone not on the rota": four fields and a toast that says exactly what happened.
- Pictures: filter chips with counts (Ready, Needs a release, Needs details), a drop zone with "From which shoot?", and a bulk bar for release and archive.
- Church overview's opening line for staff ("Read only. The same numbers the leaders see, without anyone's contact details.").
- Public basics: Team sign in visible on every page, old addresses redirect to the right block, the error page offers places to go, and each team page's first screen says what the team does.

## Could not reach, and why

- **Planned publish and a saved page edit:** the save failed on missing pictures in the local library (finding 10), so nothing was saved or published. The "Publish on a day" panel was opened and judged.
- **"Home needs an admin" and publishing the privacy page:** not tried; publishing changes what the public sees and the privacy page needs the church's yes.
- **Video and poster upload:** no file was uploaded (no test video at hand); the add panel and its limits were judged.
- **Removing someone's access:** walked to the person's access page but did not take anyone's access away, because the people are shared with four other sessions.
- **Test email:** "Send me a test" is in place but no mail sender exists locally.
- **Booth bridge live state and integrations:** all off locally; only the pages were judged.
- **Backups page:** there is none; the backup lamp is in Logs, System.
- **A brand-new person's first sign-in past the code screen:** no email locally; the AV member session covers the newcomer path.

People and data I added (all placeholders): Eden Editor (`eden.editor@example.com`, Editor) and Vic Viewer (`vic.viewer@example.com`, Church staff), and one enquiry from "Taylor Placeholder" (Sound), left at New.
