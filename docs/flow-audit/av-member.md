# Flow audit: AV Team member (volunteer)

Walked 2026-12-11 on a local fixture hub (placeholder people only), as Sam (seeded AV volunteer) plus people made for this audit: Alex and Lee (fixture volunteers, for a real cover round trip), Newbie (brand new), Teen (marked under 18), Parent (with a linked child, Kid) and Both (AV and Creative). Phone 375x812 and desktop 1440x900. Screenshots are in `e2e-output/flow-audit/av-member/`; "screens" means how far down the page, in screen heights (0 = visible without scrolling).

## Verdict

1. The weekly core is quick and clear: the landing page leads with your next Sunday, and "I'll be there" is one tap, "I can't make it" two or three, a swap three, an away day three, answering a cover ask two.
2. The weakest moment is Sunday morning on a phone: the Sunday page has no checklist link, no "Something's wrong?" and no offline copy, so help is three taps and a scroll inside the More sheet.
3. Two things break trust: taking back an away day does not stick (it still shows "Away" after a reload), and a parent's "look at my child" switch silently does nothing until the child is on a rota.
4. Several things live in two or three places with different names (away dates, "calendar", onboarding lists, notices), and search lists the same result twice; each one costs a first-timer a moment of "which one?".
5. Chat, the thing with the most unread items, is two taps deep on a phone behind an unlabelled dot.

## Every job

Clicks count taps from where the person lands after signing in (`/my`), to the end of the job. "Glance" is whether a first-timer knows where they are and what to do within about three seconds.

| Job                                         | How often   | Taps phone                                                                   | Clicks desktop            | Scroll                            | Glance           | Problem                                                                          |
| ------------------------------------------- | ----------- | ---------------------------------------------------------------------------- | ------------------------- | --------------------------------- | ---------------- | -------------------------------------------------------------------------------- |
| See when I'm next on and what I'm doing     | Every visit | 0                                                                            | 0                         | 0                                 | Clear            | First visit: the tour card covers the Sunday card on phone                       |
| Say "I'll be there" for my next Sunday      | Weekly      | 1                                                                            | 1                         | 0.5 / 0.3                         | Clear            | None                                                                             |
| Confirm a later Sunday                      | Monthly     | 1                                                                            | 1                         | 0.8 to 1.2 / 0.3                  | Clear            | Button says "Confirm" here and "I'll be there" on the card above                 |
| "I can't make it" for my next Sunday        | Monthly     | 2                                                                            | 2                         | 0.5, then a sheet                 | Clear            | None                                                                             |
| "I can't make it" for a later Sunday        | Monthly     | 3 (row, I can't make it, Tell the leaders)                                   | 3                         | 1.1                               | Clear            | None; afterwards the list says "Away, you told us", mixing it up with away dates |
| Answer someone else's cover ask (as Lee)    | Monthly     | 2 (line at 0.6 jumps to card, then Yes or No)                                | not measured              | 0.6                               | Clear            | Saying No gives no acknowledgement, and a Level up moment pops instead           |
| Offer a swap                                | Monthly     | 3 (Offer a swap, pick person and their Sunday, Ask)                          | 3                         | step 2 at 0.8 to 1.7              | Needs reading    | Two steps on one 3.4-screen page                                                 |
| Mark an away day                            | Monthly     | 3                                                                            | 3                         | 1.5 / 0.6                         | Clear            | Taking it back does not stick; a second away screen exists in My details         |
| Read team news                              | Weekly      | 2 (More, News)                                                               | 1                         | 0                                 | Clear            | None                                                                             |
| Bell and For you                            | Weekly      | 1 (sheet)                                                                    | 1                         | 0                                 | Clear            | For you itself is off the menu; reached only from the bell sheet                 |
| Chat: read and reply in the team room       | Weekly      | 4 (More, Chat, room, Send)                                                   | 3 (Chat tile, room, Send) | Chat sits 0.5 down the More sheet | Clear once there | Two taps deep on phone with 10 unread; sidebar Talk group starts folded          |
| Chat: find a room                           | Weekly      | +0                                                                           | +0                        | 0                                 | Clear            | None                                                                             |
| Chat: direct message someone                | Monthly     | dead end                                                                     | dead end                  |                                   | Lost             | DMs off here; the directory profile says "Ask a leader to pass a message on"     |
| This Sunday: who's on, run of service       | Weekly      | 1                                                                            | 1                         | Who's on at 0.8 / 0.6             | Clear            | None                                                                             |
| Order of service, my job's cues             | Weekly      | 1 (from home card)                                                           | 1                         | 0                                 | Clear            | From the This Sunday tab on a week I'm not on it shows Sound cues                |
| My checklist                                | Weekly      | 1 (from home card)                                                           | 1                         | 0                                 | Clear            | Not linked from This Sunday on phone                                             |
| "I'm here" at the booth                     | Weekly      | not reachable                                                                | not reachable             |                                   |                  | Switched off locally (ARRIVALS)                                                  |
| Live Sunday mode                            | Weekly      | not reachable                                                                | not reachable             |                                   |                  | Shelved in code                                                                  |
| Job tips for my Sunday                      | Weekly      | 1 ("What this job involves")                                                 | 1                         | 0.4                               | Clear            | Tips on This Sunday not seen: Sam is not on this Sunday                          |
| Something's wrong: a help card for my job   | When needed | 3 (More, scroll in sheet, Something's wrong?, then the card is already open) | 2                         | 1.1 down the sheet                | Clear once there | Buried on phone; card labelled "Draft to check"                                  |
| Report a problem (form)                     | When needed | not reachable                                                                | not reachable             |                                   |                  | Switched off locally (FORMS_IN_APP)                                              |
| Next Sunday for no signal                   | Weekly      | lost                                                                         | 1 (This Sunday aside)     |                                   | Lost on phone    | No phone link found; search only                                                 |
| Gear lookup ("the pulpit mic")              | Monthly     | 2 (search, result)                                                           | 2 (Ctrl K)                | 0                                 | Clear            | The same item is listed under "Screens" and "Gear"                               |
| Take a to-do                                | Monthly     | 3 (More, To-dos, Take it)                                                    | 2 to 3                    | 0.5                               | Clear            | None                                                                             |
| Events rota                                 | Rare        | search only                                                                  | search only               |                                   | Needs reading    | Off the menu by design; empty state is clear                                     |
| Academy: carry on my next lesson            | Weekly      | 2 (Academy, Carry on)                                                        | 2                         | 0.5                               | Clear            | None                                                                             |
| Assigned learning                           | Monthly     | 1                                                                            | 1                         | 0.7 / 0.3                         | Clear            | None                                                                             |
| Find a guide                                | Monthly     | 2 to 3 (Academy, Library or search)                                          | 2                         | 0                                 | Needs reading    | "Library" tab, "Guides" page, "Browse guides by section": three names            |
| My job path and who signs it off            | Monthly     | 2 (Academy, My jobs)                                                         | 2                         | 0 / aside                         | Needs reading    | Opens on ProPresenter, not Camera, the job I'm next on                           |
| Practice                                    | Monthly     | 2                                                                            | 2                         | 0                                 | Clear            | Page is 4.3 screens on phone                                                     |
| Progress, badges, levels                    | Monthly     | 2                                                                            | 2                         | badges at 2.3 / 1.2               | Needs reading    | 4.4 screens on phone                                                             |
| Team directory                              | Monthly     | 2 (More, Team directory)                                                     | 1 to 2                    | 0                                 | Clear            | None                                                                             |
| My profile                                  | Rare        | 2 (More, My details)                                                         | 1                         | 0                                 | Clear            | None                                                                             |
| My insights                                 | Monthly     | 2                                                                            | 1 to 2                    | 0                                 | Clear            | 3.7 screens on phone                                                             |
| Text size, theme                            | Rare        | 2 (More, Settings)                                                           | 2 (account menu)          | 0                                 | Clear            | None                                                                             |
| Notifications                               | Rare        | 2                                                                            | 2                         | 0.9 / 0.6                         | Clear            | None                                                                             |
| Install and push                            | Once        | 2                                                                            | 2                         | 1.6 / 1.2                         | Needs reading    | "Not switched on yet" with no next step for the person                           |
| Calendar feed                               | Once        | 2                                                                            | 2                         | 2.6 / 1.9                         | Needs reading    | "Calendar" also means away dates and "Add to calendar" elsewhere                 |
| Feedback                                    | Rare        | 2 (More, scroll, Feedback)                                                   | 2 (account menu)          | 1.4 down the sheet                | Clear            | None                                                                             |
| Search (Ctrl K, phone icon)                 | Weekly      | 1                                                                            | 1                         | 0                                 | Clear            | Duplicate results, vague "Screens" group                                         |
| Get set up (long-serving member)            | Once        | 0                                                                            | 0                         | 3.1 / 1.4                         | Needs reading    | Also a sidebar card on some pages; a second, different list for newcomers        |
| Newcomer: first sign-in to Getting started  | Once        | 1 ("Not now" on the sign-in-faster page)                                     | 1                         | 0.2                               | Clear            | Tour auto-starts and talks about Sundays they don't have                         |
| Newcomer: First Sunday pack                 | Once        | 1                                                                            | 1                         | 0.3                               | Clear            | None                                                                             |
| Under 18: chat                              | Weekly      | dead end                                                                     | dead end                  |                                   | Lost             | A plain "Page not found"                                                         |
| Parent: ask to link my child                | Once        | 3 (More, My details, Ask)                                                    | 2                         | 2.9 / 2.1                         | Needs reading    | Form is at the very bottom of My details                                         |
| Parent: look at my child's hub              | Weekly      | 2 (More, Kid)                                                                | 2                         | 0                                 | Lost             | Silently stays on the parent's own hub until the child is on a rota              |
| Member of AV and Creative: switch workspace | Weekly      | 2 (More, Switch to Creative)                                                 | 2 (switcher, Creative)    | 0                                 | Clear            | None                                                                             |

46 jobs.

## Findings, worst first

### 1. On a phone, the Sunday-morning tools are not on the Sunday page

What happens: on the day, a volunteer opens This Sunday. On a phone that page has no link to the checklist, no "Something's wrong?" and no "Next Sunday, for no signal". The checklist is only on the home card; help is More, then a scroll inside the More sheet to the "You" group (1.1 sheet heights down), then "Something's wrong?": three taps and a scroll when something has just gone wrong. The offline copy has no phone link at all; the desktop has it in the This Sunday aside.

Evidence: `/my/this-sunday?date=2026-12-20` on phone lists only order links (0.6 and 2.5 screens) plus "I can't make it"; `f12-phone-help-card.jpg`, `f8-phone-more.jpg`, `s1-phone-my_this_sunday.jpg`, `s1-desk-my_this_sunday.jpg` (aside with "Next Sunday, for no signal").

Suggestion: **Add** a short row of three actions to the phone This Sunday page for your own Sunday: Checklist, Something's wrong?, Save for no signal. **Move** "Something's wrong?" to the top of the More sheet (it is the only item a stressed person reaches for there).

### 2. Taking back an away day does not stick

What happens: Sam marked Sunday Dec 27 away (3 taps, fine), then took it back: tick "Take back away on Sunday, December 27", press "Save 1 day". After a reload the day still says Away. The hub's own record (`away_dates`) was ended at the take-back, but the rota's away list (`away`) still held Sam for Dec 27, and the page reads that. The button wording "Save 1 day" also reads like adding a day, not removing one.

Evidence: `/my/availability`; `undo-phone-after-tap.jpg`; D1 rows: `away_dates` id 1 `ended_at` set, `away` still had `2026-12-27 / Sam` (I removed that one test row afterwards and bumped `data_version`). Local fixture mode: confirm on the live hub before acting.

Suggestion: **Change** the take-back path so the rota's away list follows the hub record (likely a bug, worth its own check). **Change** the button to say what happens: "Take back 1 day".

### 3. A parent's "look at my child" switch does nothing, silently

What happens: Parent asked to link Kid (form at 2.9 screens on My details), a leader said yes with "Add them to the Roster". Kid then appears in Parent's More sheet under "My hub". Tapping Kid reloads the page and shows Parent's own hub, with no message. The choice is stored (`session.acting_for = Kid`), but the viewer drops it because Kid is "Not on rota" until a leader puts them on one.

Evidence: `kid-phone-parent-menu.jpg`, `kid-phone-acting.jpg`, `kid4-phone-acting.jpg`; `src/lib/server/viewer.ts` (child off every rota falls back to the guardian's own view).

Suggestion: **Change** the switch: while the child is not on a rota, show Kid greyed with "Not on a rota yet: a leader adds them", or a toast saying so. **Change** the leader's "Say yes" so adding a child to the Roster also puts them on the rota, or asks.

### 4. Away dates, "calendar" and onboarding each live in more than one place

What happens:

- Away dates: `/my/availability` ("When I can't serve") and My details, Availability tab ("Sundays I'm away", "My wishes", "Dates and calendar") are two screens for the same thing.
- "Calendar" means three things: the home footer says "Your calendar is in My details" (it means away dates), Settings has "Calendar" (the subscription feed, 2.6 screens down on phone), and the Sunday sheet has "Add to my calendar" (one event). There is also `/my/calendar`.
- Onboarding: a long-serving member sees "Get set up, 5 steps" at 3.1 screens on the phone home and again as a sidebar card on desktop pages; a newcomer sees a different list called "Getting started". The newcomer's first step is "Take the 30-second tour", which has already started on its own, and the tour's first step says "Every Sunday you are down for is listed here" to someone with none.

Evidence: `s5-phone-my_details_view_availability.jpg`, `s2-phone-my_availability.jpg`, `n1-desk-my.jpg` (footer line), `n1-phone-TOUR-_my.jpg`, `s1-desk-my_this_sunday.jpg` (sidebar Get set up card).

Suggestion: **Merge** the two away screens into one (keep `/my/availability`, link it from My details). **Change** the home footer to "Your away days are in When I can't serve" and keep the word "calendar" for the feed only. **Merge** Get set up and Getting started into one list with one name; **Change** the tour so it does not auto-start over the Sunday card, and skips the "your Sundays" step when there are none.

### 5. Chat is two taps deep on a phone, behind an unlabelled dot

What happens: Sam has 10 unread chat messages. The phone bar is My Sundays, This Sunday, Academy, More; More shows a dot, and its label says "7 new for you" (For you items, not chat). Chat is the second group in the More sheet. Reading and replying in the team room is 4 taps. On desktop the Talk group starts folded ("Talk 10").

Evidence: `f9-phone-chat-list.jpg`, `f8-phone-more.jpg`, flow log: More, Chat (0.5 down the sheet), room, Send.

Suggestion: **Change** the More button's badge to name what is waiting ("Chat 10") or **Add** an unread chat line to the home page's first screen. If chat use is high, consider giving it the More slot's neighbour on the phone bar.

### 6. Saying "No" to a cover ask gives no acknowledgement

What happens: Lee tapped "No, not this time" on "Can you cover?". The card vanished and a "Level up: Level 4" moment slid in. Nothing said the answer was recorded or what happens next. "Yes" was not tested (it fills the slot).

Evidence: `f5-phone-lee-ask-open.jpg`, `f6-phone-lee-answered.jpg`.

Suggestion: **Add** a short toast: "Thanks. Pat will ask someone else." **Change** the overlay rules so a celebration never follows straight after declining something.

### 7. Search lists the same thing twice, under a vague group name

What happens: "swap" returns "Swap a Sunday" under "Do something" and again under "Screens". "mic" returns each microphone under "Screens" and again under "Gear". "Screens" does not say what it is (it means pages).

Evidence: `f8-desk-ctrlk-swap.jpg`, `f8-phone-search-mic.jpg`.

Suggestion: **Remove** a "Screens" result when the same page or item is already shown in another group. **Change** the group name to "Pages".

### 8. My jobs opens on the wrong job

What happens: Sam is next on Camera (Dec 20) and Camera is "0 of 5", not trained. Academy, My jobs opens on ProPresenter, a job Sam is not on until Jan 3.

Evidence: `s3-desk-my_learn_paths.jpg`.

Suggestion: **Change** My jobs to open on the job you are next on, or the first untrained job you are rostered for.

### 9. The phone home page is 3.9 screens, padded by a menu copy

What happens: after the Sunday card and "Your next Sundays", a "Go to" grid of ten tiles (about 0.9 screens on phone) repeats the More sheet. It pushes "New since your last visit" to 2.5, Chat to 2.8 and Get set up to 3.1 screens. On desktop the grid also repeats the sidebar.

Evidence: `s1-phone-my.jpg`, `s1-desk-my.jpg`, survey numbers in `s1.json`.

Suggestion: **Remove** the Go to grid on phone (the More sheet already lists every place), or **Move** it below the personal blocks.

### 10. Direct messages: no way in from a person

What happens: DMs are off on this local hub, so `/my/chat/dm` is a 404 and the chat list has no "New message". The directory profile for Lee says "Lee Example has not shared contact details. Ask a leader to pass a message on." The docs disagree about whether DMs are on (`docs/REFERENCE.md` says off, `docs/FEATURE-RULES.md` says ON).

Evidence: `f9-phone-lee-profile.jpg`.

Suggestion: when DMs are on, **Add** "Message" to the directory profile sheet, so "how do I reach Lee?" has one answer. **Change** the doc that is out of date.

### 11. An under 18 who follows a chat link gets "Page not found"

What happens: Teen has no chat (by design). The Chat item is gone from Teen's menu, but a chat link from a friend or an old notice opens a plain 404, "Page not found", with generic suggestions.

Evidence: `t1-phone-my_chat.jpg`.

Suggestion: **Change** the refusal for a signed-in under 18 to a calm page that says chat is not open for them yet and who to ask, matching the guardian refusal wording.

### 12. Small wording snags

- The top rail chip on phone says "Sun, Dec 20" over "Not yet" with no subject; "Not yet" means not confirmed. **Change** to "Not answered yet" or link it to the answer buttons with that label (`s1-phone-my.jpg`).
- After "I can't make it", the Sunday sits under "Standby and away" as "Away, you told us"; it was a hand-back, not an away day. **Change** to "Handed back" there too (`f3-phone-alex-after.jpg`).
- A help card shows "Draft to check" to volunteers. **Remove** that label outside leaders' screens (`f12-phone-help-card.jpg`).
- "Install and push" says "Notifications to phones are not switched on yet" with no next step; fine if it is a hub-wide switch, but **Change** to say it is coming, not something the person must do.

## What works, keep it

- The landing page is right for this person: next Sunday, arrive time, job, "I'll be there" and "I can't make it" all on the first screen at both sizes. After confirming, it says "The leaders can see this. Nothing is sent."
- "I can't make it" in a sheet: who could cover is listed, "No one yet, the leaders will ask" is the default, the button is pinned at the bottom, and the thank-you says what happens next.
- A cover ask shows as one line on the first screen ("1 cover request is waiting for you") that jumps to the card; it says who asked, when, and when it lapses.
- Order of service opened from your Sunday is already set to your job's cues.
- "When I can't serve" is a calm month list with "You're on" days marked and a pinned Save.
- The bell opens a short sheet split into "Needs an answer" and "Heads up", with answer buttons right there.
- "Something's wrong" opens on your own job's card with numbered steps, "This fixed it" and "Still broken".
- Search works from the phone icon and Ctrl K, and finds help cards and gear by plain words ("mic").
- The workspace switch for someone in two teams is two taps at both sizes and plainly labelled.
- The newcomer's Getting started list is short, timed (1 to 3 minutes each) and ends with who to ask.

## Could not reach, and why

- "I'm here" and the booth QR page: off locally (`ARRIVALS` not on), so `/my/here` is a 404.
- The in-app problem report and quarterly check-in: off locally (`FORMS_IN_APP`), so `/my/problem` and `/my/check-in` are 404s.
- Live Sunday mode: shelved in code (`src/lib/sunday-shelf.ts`).
- Direct messages: `chatDirect` off locally.
- Sunday-morning states (live lamps, "Next" and "Live", day-of tips on This Sunday): the local hub runs on the real clock (a Friday evening) and Sam is not on this Sunday.
- Push alerts and install: no push set up locally; checked only that Settings explains it.
- A child's own hub as seen by the parent: blocked by finding 3 (Kid not on a rota); I did not force the Roster row.
- "Yes, I can" on a cover ask: not pressed, to avoid changing the shared rota; "No" was.
- Desktop click count for answering a cover ask: not measured.
- Notes for the leader sessions: a child added through "Add them to the Roster" lands "Not on rota"; a new Creative member only gets the Creative workspace after the next rota pull.
