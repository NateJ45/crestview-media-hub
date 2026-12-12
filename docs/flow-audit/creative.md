# Flow audit: the Creative team (Photo and Video)

Audited 2026-12-11 on a local fixture hub (`http://127.0.0.1:4391`, placeholder people only), phone 375x812 and desktop 1440x900. Screenshots: `e2e-output/flow-audit/creative/` (file names below are relative to that folder).

## Verdict

1. For someone on the AV Roster who also shoots (Casey) and an on-rota Creative leader (Taylor), the Creative workspace mostly works: the shoot board, the shoot sheet, field cards, video review and the leaders' "Needs you" desk are clear and two or three taps deep.
2. Someone added to Creative through the Roles screen and NOT on the AV Roster is a second-class member: no chat, settings, profile, news, to-dos, requests or numbers; every one of those links silently drops them on the Academy, which then shows a Sound shelf and no Photo or Video course. They cannot take a shoot either, and the sheet tells them "All the spots are taken" when one is free.
3. There are three different answers to "who is on the Creative team" (the Roles team list, the Creative rota page, the AV Training tab's Photo and Video marks), and the leader's screens disagree: the rota grid offers 13 AV people, while People and Insights say "Nobody is on the Creative rota yet".
4. Getting into Creative mode costs people with both teams: they land in AV, the switch lands them on Shoots (not the Creative home), the Creative home says "Nothing on the rota for you right now" two days before their AV Sunday, and the Academy home still leads with the Sound path.
5. Leaders' jobs that cross people have gaps: a media request assigned to a member reaches them nowhere, a shoot cannot be assigned to anyone, posting a shoot is four levels down, and approving a video with open comments gives no warning.

## People used

| Person                  | What they are                                                           | How they were made                                        |
| ----------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------- |
| Cara (`cara.creative@`) | Creative member, not on the AV Roster                                   | Pat, Roles > Add someone not on the rota, Creative member |
| Lena (`lena.creative@`) | Creative leader, not on the AV Roster                                   | Pat, same screen, Creative leader                         |
| Casey (fixture)         | AV volunteer with a Photo mark and past Photo Sundays: AV plus Creative | unchanged                                                 |
| Taylor (fixture)        | AV volunteer with a Video mark, made Creative leader on Roles           | Pat, Roles `?/set`                                        |

Clicks are counted from where the person lands after opening the hub (for Casey and Taylor, the Creative workspace home after switching once; the switch itself is job 1). Scroll depth is in screen heights to the thing you need (0 = visible without scrolling). Glance: clear, needs reading, or lost.

## Every job

### Creative member

| Job                                          | How often   | Taps phone                     | Clicks desktop      | Scroll                                | Glance        | Problem                                                                           |
| -------------------------------------------- | ----------- | ------------------------------ | ------------------- | ------------------------------------- | ------------- | --------------------------------------------------------------------------------- |
| Get into Creative mode (AV plus Creative)    | every visit | 2 + lands on Shoots            | 2 + lands on Shoots | 0                                     | needs reading | Lands on Shoots, not the Creative home; home is a third tap                       |
| See what is next for me (Creative home)      | every visit | 0 after switch                 | 0                   | 0                                     | needs reading | "Nothing on the rota for you right now" with an AV job in 2 days                  |
| Sunday brief                                 | every week  | not linked (URL only)          | not linked          | 0                                     | clear         | With a booth job, This Sunday opens the booth page and nothing links to the brief |
| When am I shooting next, take a spot         | every week  | 3                              | 3                   | 0.3 (home row)                        | clear         | Fine on rota; off rota there is no button and a false "All the spots are taken"   |
| Shoot thread (talk about this shoot)         | per shoot   | 4                              | 4                   | 0 (in sheet)                          | clear         | none                                                                              |
| Photo or video field card                    | per shoot   | 2                              | 2                   | 0, card is 3.7 screens                | clear         | Long, but sectioned; fine                                                         |
| Shot spots map                               | per shoot   | 2                              | 2                   | 0                                     | clear         | none                                                                              |
| I cannot make a shoot (give the spot back)   | sometimes   | 4                              | 4                   | 0                                     | clear         | No confirm and no "why", no word to the leader seen                               |
| I cannot make a Creative Sunday              | sometimes   | not verified                   | not verified        |                                       |               | See "Could not reach"                                                             |
| Hand in pictures                             | per shoot   | 3 (say they are up, link only) | 3                   | 0                                     | needs reading | A member cannot put pictures into the hub; only a link                            |
| Galleries, download a picture                | monthly     | 3 (More, Galleries, gallery)   | 2                   | 0                                     | clear         | Off-rota member: page works by URL but is in no menu                              |
| Brand kit: logo, colour, font, file          | monthly     | 3                              | 2                   | colours 0.8, fonts 1.9, templates 2.6 | clear         | none (section chips jump straight there)                                          |
| A media request assigned to me               | sometimes   | impossible                     | impossible          |                                       | lost          | No list, no For you item, no home row                                             |
| Ask the Media Team for something             | rarely      | 3                              | 3                   | 0                                     | clear         | none                                                                              |
| Social desk: pick up a post ("I'll make it") | weekly      | 3 (More, Social, I'll make it) | 2                   | 0.6 to first card                     | clear         | Social is not on the phone bar for an AV-plus-Creative person                     |
| Video review: leave a timed comment          | weekly      | 5                              | 4                   | 0                                     | clear         | none                                                                              |
| See a new version                            | weekly      | 2                              | 2                   | 0                                     | clear         | Version chips at the top; fine                                                    |
| Sermon series and what art is due            | monthly     | 2                              | 2                   | 0                                     | needs reading | Member page shows Sundays and preachers, not the art due date leaders see         |
| Loop slides                                  | weekly      | none                           | none                |                                       | lost          | No menu route for Creative; off-rota members cannot open `/loop` at all           |
| To-dos                                       | weekly      | 2                              | 1                   | 0                                     | clear         | Off-rota member: redirected to the Academy                                        |
| Creative lessons in the Academy              | monthly     | 1                              | 1                   | 0                                     | needs reading | Academy home leads with "Your next step, Sound path" in the Creative workspace    |
| Chat                                         | daily       | 2                              | 1                   | 0                                     | clear         | Off-rota member: redirected to the Academy                                        |
| News                                         | weekly      | 2                              | 1                   | 0                                     | needs reading | Filter chips are All, For me, AV: no Creative                                     |
| Profile, settings, own numbers               | rarely      | 2 each                         | 1 each              | 0                                     | clear         | Off-rota member: all three redirect to the Academy                                |

### Creative leader

| Job                                      | How often | Taps phone                    | Clicks desktop | Scroll | Glance        | Problem                                                                                                  |
| ---------------------------------------- | --------- | ----------------------------- | -------------- | ------ | ------------- | -------------------------------------------------------------------------------------------------------- |
| Start of the week: what needs me         | weekly    | 1 (Lead on the bar)           | 1              | 0      | clear         | Off-rota leader lands on `/welcome` and the sidebar's "Plan Sundays" also opens `/welcome`               |
| Build the Creative rota for a month      | monthly   | 3 per slot                    | 3 per slot     | 0      | needs reading | Picker lists all 13 AV people; red "Nobody free and trained" while a trained person is free              |
| Cover a drop-out                         | sometimes | 3                             | 3              | 0      | needs reading | "Ask around, or train someone" is text only, no ask button                                               |
| Post a shoot                             | weekly    | 5 + form                      | 5 + form       | 0      | needs reading | Schedule > Events > Shoots chip > Post a shoot; no button on the desk                                    |
| Brief and assign people to a shoot       | weekly    | impossible                    | impossible     |        |               | People can only claim; a leader cannot put someone on a shoot                                            |
| A media request: accept, assign, deliver | weekly    | 3 to 4                        | 3              | 0      | clear         | Picking a person then pressing "Accept it" silently drops the person and the note                        |
| Sunday prep: what is due                 | weekly    | 2                             | 2              | 0      | clear         | Two tab strips stacked (Overview, Prep; then Needed, Series, Loop)                                       |
| Loop slides                              | weekly    | 3                             | 3              | 0      | clear         | none                                                                                                     |
| Social: plan a post                      | weekly    | 3 (More, Social, Add an idea) | 2              | 0      | clear         | Social is not on the leader's phone bar                                                                  |
| Social: mark posted                      | weekly    | 5                             | 4              | 0.6    | needs reading | Ready posts hide behind a stage chip on phone                                                            |
| Video review: approve                    | weekly    | 3                             | 2              | 0      | clear         | Approves with 3 open comments, no prompt                                                                 |
| Media library: add, details, releases    | monthly   | 2 to reach                    | 2              | 0      | clear         | Upload not tried (placeholder files only)                                                                |
| Brand kit edits                          | rarely    | 3                             | 2              | 0      | clear         | none                                                                                                     |
| Galleries: new gallery                   | monthly   | 3                             | 2              | 0      | clear         | none                                                                                                     |
| Creative news                            | monthly   | 3                             | 3              | 0      | needs reading | Under Content > Team news; page says news shows "on My Sundays"                                          |
| Creative emails                          | rarely    | 3 (Content, More, Emails)     | 3              | 0      | clear         | Hidden behind More inside Content                                                                        |
| Creative enquiries                       | weekly    | 2                             | 2              | 0      | clear         | none (empty board has a join link)                                                                       |
| Licensing                                | rarely    | n/a                           | n/a            |        |               | 403, not theirs, and not linked: fine                                                                    |
| Monthly numbers                          | monthly   | 1                             | 1              | 0      | lost          | "Nobody is on the Creative rota yet", 0 trained, while the grid shows Morgan and offers Casey and Taylor |
| Who is on my team                        | monthly   | 2                             | 2              | 0      | lost          | Same "Nobody" page; the team-added people are not there either                                           |

## Findings, worst first

### 1. A Creative member added on Roles (not on the AV Roster) is locked out of most of the hub, silently

**Now.** Cara, made a Creative member with the Roles screen's own "Add someone not on the rota", is a `guest`. The team layout's allow list (`src/routes/(team)/+layout.server.ts`) lets her into Social, Shoots, Brand kit, Galleries, the Academy, Guides and For you only. `/my/chat`, `/my/settings`, `/my/details`, `/my/news`, `/my/todos`, `/my/requests`, `/my/series`, `/my/insights`, `/my/team`, `/my/rota` and `/my/this-sunday` all 303 to `/my/learn` with no message. There is no sign-out-free way to change her own settings or profile. Galleries opens by URL but is in no menu (her More sheet: For you, Guides, Brand kit, Tours, Public site, Sign out).
**Evidence.** `cara-phone-my_chat.jpg` and every `cara-phone-my_*` file show the Academy; `cara-phone-more-sheet.jpg`.
**Suggestion.** Change: give `creative:member` (and `creative:lead`) the same team pages a Roster volunteer gets that are not AV kit: chat, settings, details, news, to-dos, requests, series, insights, directory. Until then, Add a one-line notice on the landing ("That page is for people on the rota") instead of a silent redirect.

### 2. The same member gets no Photo or Video courses, and cannot take a shoot

**Now.** Cara's Academy home says "You're up to date" and links "Guides: Step-by-step help for Sundays" and "the troubleshooting guides". Her Library has "For everyone" and a Sound shelf (Sound desk basics), nothing for Photo or Video. Casey, on the Roster, sees Photo and Video shelves first. On Shoots, Cara opens a shoot that says "1 spot left" and the sheet ends with "All the spots are taken. Check back: people sometimes give one back." The claim form needs `team.enter` (`canClaim` in `my/shoots/+page.server.ts`), and the fallback text is wrong for her.
**Evidence.** `cara-phone-my.jpg`, `cara-phone-my_learn_library.jpg`, `cara-phone-shoot-open.jpg`; Casey's library `casey-phone-my_learn_library.jpg`.
**Suggestion.** Change: let `creative:member` claim spots (it is the team's core job), and show the Creative shelves to `courses.creative` holders, not the Sound shelf. Change the fallback line to say why when the reason is not a full shoot.

### 3. Three lists of "who is Creative" that disagree, so the leader cannot trust the rota or the numbers

**Now.** The Schedule grid (`/admin/creative/schedule`) shows Morgan on Photo and its picker offers all 13 AV Roster people, labelled "not trained yet", "already on", "away" or "over their limit". People > Creative rota says "0 on the Creative rota. Nobody is on the Creative rota yet". Insights > Rota health says "Photo: trained 0 ... A Sunday with nobody free: 100%". The two people added to Creative on Roles (Cara and Lena) appear in none of the three. So the leader sees a full team in one place, nobody in two others, and cannot put their own new members on a Sunday.
**Evidence.** `taylor-desk-admin_creative_schedule` (grid), `taylor-phone-fill-gap.jpg` (13-name picker), `taylor-desk-admin_creative_people`, `taylor-desk-admin_creative_health`.
**Suggestion.** Merge: one Creative roster that the grid, People, Rota health and Roles all read: Roles team members plus Roster people with a Photo or Video mark. Change the picker to list only Creative people, trained first, and put the AV-only people behind "Show everyone".

### 4. People in both teams start in AV, and the Creative side keeps talking AV

**Now.** Casey lands on the AV home every visit. The switcher (sidebar on desktop, top on phone) is 2 taps and lands on Shoots, not the Creative home; reaching the home is a third tap on "My Sundays", a label that does not say Creative. The Creative home then opens with "Nothing on the rota for you right now", while the top rail says "Your next Sunday: Sun, Dec 13 · ProPresenter". The "Go to" grid on that home still describes This Sunday as "Who is on, the order and the checklist". The Academy home in the Creative frame leads with "Your next step, Sound path", while the Creative home's own "Next up" says "Pass the Church photo rules course, Next in your Video path". The good part: once switched, every shared page (Chat, Academy, directory, Help, Settings, For you, Guides) kept the Creative frame on both widths.
**Evidence.** `casey-desk-landing.jpg`, `casey-desk-switcher-open.jpg`, `casey-desk-after-switch.jpg` (Shoots), `casey-desk-creative-home.jpg`, `casey-phone-my_learn.jpg`.
**Suggestion.** Change: the switch should land on the Creative home (`/my`), and the home's empty line should say "No Photo or Video Sunday yet. Your next AV Sunday is Dec 13". Change the Academy home to use the workspace's first job (the rule My jobs already follows). Change the This Sunday tile's words in the Creative workspace to "The Creative brief".

### 5. Off-rota Creative leader: sign-in loops on the welcome page and the frame drops the team's own tools

**Now.** Lena, the leader added on Roles, gets `/welcome` ("You're signed in, Lena Creative ... Sign in faster next time?") for `/my`, and for the sidebar's own "Plan Sundays" link (`/my/rota?edit=1`), every time. On leader pages she gets the hub frame (Today, Schedule, People, Band, Content, Insights) with no way back to Social, Shoots, Brand kit, Galleries or the Academy except "All pages". Taylor, the on-rota leader, keeps the Creative workspace with a Lead group, which is the intended shape.
**Evidence.** `lena-desk-my.jpg`, `lena-desk-my_rota_edit_1.jpg`, `lena-desk-admin_shoots.jpg` (hub frame); compare `taylor-desk-desk.jpg`.
**Suggestion.** Change: an off-rota Creative leader should get the same Creative workspace and Lead group as Taylor, and "Plan Sundays" should point at `/admin/creative/schedule` for anyone whose team is Creative.

### 6. A media request assigned to a member reaches them nowhere

**Now.** Casey asked for a poster (3 taps, clear). Taylor accepted it, picked Casey under "Who has it" and delivered it with a note. Casey, as the requester, sees "Finished ... Poster is in the shared drive" and a For you item "Your request is done". As the person who has it, Casey sees nothing: `/my/requests` is only "requests I asked for", For you has no "assigned to you" item, the home has no row. `assignRequest` only audits.
**Evidence.** `casey-phone-request-form.jpg`, `taylor-desk-request-open.jpg`; For you dump has "Your request is done" and no assignment item.
**Suggestion.** Add: a "Given to me" section on `/my/requests` and a For you item when a leader gives someone a request. Add a row on the Creative home.

### 7. Posting a shoot is four levels down, and a leader cannot put a person on it

**Now.** From the desk: Schedule, then the Events tab, then the Shoots chip (a second strip under the first), then "Post a shoot", then the form: 5 clicks before typing. The form has "People needed" but no way to name anyone: members claim, the leader only watches. "Briefing and assigning" a shoot is therefore post and hope.
**Evidence.** `taylor-phone-post-shoot-form.jpg`, `lena-desk-admin_shoots.jpg` (Sundays/Events tabs plus Events/Shoots chips).
**Suggestion.** Add a "Post a shoot" action on the Creative desk and on Schedule's header. Add "Ask someone" on a shoot (sends a For you ask the person accepts, like a cover ask), so the leader can fill a shoot nobody has claimed.

### 8. The rota picker's warning contradicts its own list, and there is no ask button

**Now.** Opening Sun, Jan 10 shows "Nobody free and trained. Ask around, or train someone." in red under both Photo and Video, while the select's first real option is Casey (Photo) and Taylor (Video), both free and trained. Picking needs a separate Save (or Enter); Escape quietly keeps "Not saved yet" in the grid. "Ask around" is words only.
**Evidence.** `taylor-desk-jan10-open.jpg`, `taylor-desk-casey-picked.jpg`.
**Suggestion.** Change: show the warning only when no option is free and trained. Change: save on pick, with Undo, like the Roles screen. Add "Ask the team" beside the warning that sends the open-job ask the AV side already has.

### 9. Approving a video with open comments, and "Accept it" dropping choices

**Now.** Taylor pressed Approve on "Picnic recap" with 3 open comments (one of them Casey's new timed note); it approved at once. On a request, choosing Casey and typing a note, then pressing "Accept it", saved only the stage: the person and the note were lost without a word.
**Evidence.** `taylor-desk-approve.jpg`; POST `?/move` returned ok while the assignee stayed "Nobody has it yet".
**Suggestion.** Change: Approve with open comments asks once ("3 comments still open: approve anyway?"). Change: "Accept it" saves whatever else was changed in the sheet, or the sheet disables those fields until Save.

### 10. Creative leader's sidebar carries Band; Creative bits hide behind More

**Now.** Lena's leader frame lists Band (`/admin/worship/band`, read only: "A worship leader changes it") as a top-level destination. Creative emails sit at Content > More > Emails; Creative news at Content > Team news, whose intro says news "show on My Sundays". Social is not on the phone bar for an on-rota Creative person or leader (bar: My Sundays, Shoots, Academy, plus Lead), though "posts due this week" is the first row of the Creative home.
**Evidence.** `lena-desk-admin_worship_band.jpg`, `taylor-desk-admin_creative_emails`, `taylor-phone-my.jpg`.
**Suggestion.** Remove Band from a Creative-only leader's destinations (keep it in All pages). Move Creative emails and Creative news into the Creative desk's own tabs. Change the Creative phone bar to Home, Shoots, Social, plus Lead for leaders.

### 11. The Creative brief is unreachable for anyone with a booth job, and loop and series art are missing for members

**Now.** `/my/this-sunday/brief` is a clear one-screen brief (times, who has Photo and Video, field cards, upload line). Casey, who also has an AV job, gets the booth page from This Sunday and no link to the brief. Members see series Sundays but not "Art: In progress, due Mon, Dec 21", which only leaders see on `/admin/prep/series`. Loop slides have no menu route for Creative people, and `creative:member` is not in `loop.view`.
**Evidence.** `casey-phone-my_this_sunday.jpg` versus `casey-phone-my_this_sunday_brief.jpg`; `taylor-desk-admin_prep_series`.
**Suggestion.** Add a "Creative brief" link on the booth This Sunday page for people with a Photo or Video job that day. Add the art due date on `/my/series` for Creative people. Add `creative:member` to `loop.view` if members make loop slides.

### 12. News has no Creative filter

**Now.** Casey's `/my/news` chips are All, For me, AV, even in the Creative frame.
**Evidence.** `casey-desk-my_news`.
**Suggestion.** Add a Creative chip (the audience exists: `creative`, `Photo`, `Video`).

## What works, keep it

- The shoot board and sheet: date tile, kind chip, spots, who has it, "Take a spot" right on the card, "I'll take a spot" in the sheet, the receipt with "Add just this one" and "I can't now", and the thread under "Talk about this". Three taps from the Creative home to a booked shoot.
- The Creative home's three action rows ("5 posts due this week", "2 shoots to claim", "1 video waiting for review"), each a one-tap door.
- The leaders' "Needs you" desk: eight real items split This Sunday and Later, each saying what to do ("Accept it, or say why not"), with a "1 of 8" pane on desktop.
- Video review: version chips, comments pinned to a time, the docked "Comment at 0:05" button that follows the playhead, Approve and Needs changes at the top for leaders.
- The requests board for leaders and the requester's own page (stage strip, "Take it back", the leader's note on delivery, a For you item when done).
- The brand kit: section chips that jump, colours that copy on tap, fonts with a "Get the font" link.
- The workspace frame for someone in both teams holds on every shared page once chosen.
- Prep's "Add the usual four" per Sunday, and the loop page's "On the loop today" with the player and a ZIP.

## Could not reach, and why

- **Creative Sunday "I can't make it" and cover.** Taylor's save of Casey on Photo for Sun, Jan 10 reached the database (audit `setSlot`, a For you item "Sun, Jan 10: you are now on Photo") but the grid, Full rota and the Creative home kept showing it open after reload; a second save was refused with "Someone changed this while you were choosing. It now says Casey". The other four audit sessions run `dev:session`, which re-pulls the fixture into the shared rota mirror, so I could not tell a hub bug from test noise. Worth a clean re-check on a database nobody else is touching.
- **Uploading pictures** (bulk add, details, releases) and adding a new review version: the fixture has placeholder media only and I did not add files; I read the screens.
- **Assigned learning** and **Creative enquiries arriving**: nothing was assigned and the enquiry board was empty; the public form needs Turnstile.
- **Creative emails** are switched off locally, so only the preview was read.
- Casey's switcher also lists Worship; another session saw everyone on the rota show as a worship member, so I left it out.
