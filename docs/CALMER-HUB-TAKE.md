# A calmer hub: a second take

A design study, 2026-12-14. Nothing here is built and no app code changed. It is a second opinion
on `docs/CALMER-HUB-PLAN.md` (pull request 857), written after looking at the Planning Center
pictures directly rather than at the notes about them. Nathan's steer for this study: nothing is
off limits, and a change counts for more if it makes the hub sturdier and more flexible for
volunteers, leaders, admins and worship planning.

## The short version

The plan is right about the menu, the home page and the pop-ups, and I would build most of it. I
differ in three places, and each one goes further than the plan does.

1. **The plan treats this as too many places. It is also too many loud things.** Put a hub screen
   beside a Planning Center one with the same content and count the treatments: the hub has a
   dark header, an inset panel, an icon in a tinted square on every card, bold on most lines,
   three or four button styles, and a count in four places. Theirs has a title, small grey
   labels, one solid button and text. A shorter menu will not fix that. A quiet pass on the
   components will, and it moves nothing.
2. **Planning Center is built around one object, and the hub is not.** Everything they do hangs
   off the plan: one page per service date, with arrows to the next date, your own job pinned
   under the title, and tabs for people, order, times, notes and files. Every team is on it. The
   hub has the same information spread over This Sunday, Who's on, the order page, worship
   documents, setlists, prep, the Full rota and three team workspaces. The plan's change 7
   (tiles become a list) restyles one of those pages. I would make the one page.
3. **"Browse" is the wrong fourth place.** Their Browse tab holds eight whole products. Ours
   would hold 16 to 32 pages, which is the "All leader pages" list with a new name. Their member
   app has no Browse at all: its places are real places. I would make the fourth place **Team**,
   built like their group page (two news items, then plain rows that each say their current
   state), and let search carry the full list.

Mockups of the four main screens, phone and desktop, are in the study's shared notes folder under
`calmer-hub-take/` (`mockups.html` and four pictures). They are kept out of this repository
because the study material beside them includes Planning Center's pictures. They use placeholder
people and the hub's own colours and type.

## What I looked at, and its limits

- About 120 of the 620 audited screens, on contact sheets I made myself and at full size where it
  mattered: every Services screen a volunteer sees, the plan page on phone and web (all five
  tabs, the team menu, needed places, auto-schedule and its undo), the many-week matrix, the
  member app's Me, schedule, group, chat, notifications and settings pages, and the staff app's
  Home, Tasks, Notifications, Browse and Search.
- The hub from the 14 December screenshots of a local placeholder copy (Sam, Pat, Leslie), and
  from the code on `main` for the menu, the routes and the tables. I did not run the app.
- Not seen: anything of Planning Center behind a sign-in, and motion of any kind (the pictures
  are stills, so the motion advice below is thin and says so).
- Not checked in the hub: whether away days can repeat, whether there is a "yes to all", and what
  each email says. Where a suggestion depends on one of those it is marked "check first".

## What the pictures show that the notes did not

**One surface.** A Planning Center phone screen has no header bar. The page title sits on the
page, with three small icons and a face beside it. The hub spends a dark bar, a rounded inset
panel and a tab bar with a floating chat pill before the page starts, and the bar carries status
text ("Thu, Dec 24, Not answered yet", "Rota changed 2 hours ago").

**Labels, not card headers.** Their sections are a small grey capital label and a count ("PENDING
2", "MY TEAMS", "ACOUSTIC GUITAR"). The hub gives each section a card header with an icon tile, a
bold title and sometimes a figure and a link.

**One solid button.** On a request card only Accept is filled. Decline is grey text. The hub
shows "I'll be there" and "I can't make it" as two boxed buttons of equal weight, then four more
icon links under them.

**Two weights.** Titles are semibold, everything else is regular. On the hub's home the greeting,
the date, the card titles, the job, the row titles and the links are all bold, so nothing is.

**A request is a date, not a job.** One card per date lists every job you were asked to do that
day, across teams, with one answer. Two or more waiting gives "Accept all".

**The plan page.** Service name, date arrows, and a chip that says your own job and answer, all
above the tabs. Under "Teams": my teams first as cards, positions as small grey bands, people as
rows, an empty place as a "Needed" row that is also the button that fills it. Other teams sit
beside or below and can be hidden. A leader gets the same page plus a small menu on each team.

**Their desktop is not their phone stretched.** The volunteer page on the web is a small month
calendar and the next dates in a narrow column, with the requests beside it.

**Where they are worse.** Unlabelled toolbar icons, three coloured counts on every team, a fully
empty plan as a wall of red, body text at 13 to 14 pixels, and staff screens as dense as
anyone's. None of that is worth taking.

## Verdict on each change in the plan

| Plan change                   | Verdict              | Why                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. A short menu               | Change               | Keep four places, five for a leader, with chat and alerts as icons that open over the page. Swap Browse for Team (see above). Call the second place Schedule and land it on the service page. Make the leader's fifth place "Needs you" and nothing else: the plan still shows six items under Lead, and those become rows on Team and on the service page. I would also drop the switch back to the old menu (decision 7). |
| 2. Home is three lists        | Keep, with changes   | Group what needs an answer by date, not by job, across every team, with "Yes to both" when there is more than one. One solid button a card, "I can't" as plain text. Give it a real desktop layout: answers, coming up and open places in two columns, and a month calendar with away days in a third. The plan has no desktop layout for any page.                                                                         |
| 3. The leader page is a queue | Keep, and go further | Each row carries its one likely action ("Ask Alex"). On a desktop the list sits beside a pane with the decision, "1 of 6" and "Skip to the next". Add "Remind me on Thursday". The plan drops the Requests, Prep and Team news tabs without saying where they go: requests become queue rows, prep moves to the service page, news to Team.                                                                                 |
| 4. Nothing pops up unasked    | Keep                 | I would go one step further and keep levels, points and badges inside Learn only.                                                                                                                                                                                                                                                                                                                                           |
| 5. Read first, edit on tap    | Keep                 | Add two habits from the pictures: a button that says what it will do with a count ("Ask 3 people"), and Undo in a banner after a bulk action instead of a confirm box before it.                                                                                                                                                                                                                                            |
| 6. One row of switching       | Keep                 | Write it into `docs/DESIGN.md` as a rule with a check, or it will creep back.                                                                                                                                                                                                                                                                                                                                               |
| 7. Sunday is a list           | Change (much bigger) | Build the one page per service described below. The list is its People tab. Do not wait for the event work to "settle": design it now so the flexible services screens land in it.                                                                                                                                                                                                                                          |
| 8. Fewer labels on labels     | Keep, and widen      | It should be the quiet pass in the next section, not three bullet points.                                                                                                                                                                                                                                                                                                                                                   |
| 9. One hub for several teams  | Change the timing    | The plan does this last. But home (change 2) and the service page are across teams by nature, so building them inside one workspace first means building them twice. Merge from the start; the team switch survives only as tabs on the Team page.                                                                                                                                                                          |
| 10. One settings page         | Change               | One long page of every setting is the thing their pictures argue against: their settings sit beside the subject. Team settings become the "Leading this team" rows on Team, each showing its current value. Only hub-wide settings (outside services, switches, licensing) keep a page, under the person menu, for admins.                                                                                                  |

## What the plan missed

1. **The quiet pass** (the visual half of the problem). Rules, each visible in the mockups:
   - No header bar on a phone. The page title is the header; search, chat, alerts and the person
     menu are four small icons beside it.
   - The top bar says nothing unless something is wrong or live. No "rota changed" line, no
     church-time clock, no next-date summary.
   - A section is a small grey label and a count. An icon tile appears only in navigation and as
     the colour bar beside a job name.
   - One solid button in view per card. The second choice is plain text, the rest are rows.
   - Two weights: 600 for the page title, the date on a request and the selected item; 400 for
     everything else. Sizes stay as they are (16 body, 14 secondary). Their smaller text is not
     worth copying.
   - Colour only for the one action (blue), a job's bar, and "needed" (amber). No tinted cards.
   - One count per region. Alerts are a dot, not a number; chat keeps its unread number.
   - No card inside a card. Rows are divided by a hairline.
   - A light sidebar on desktop holding the four or five places and the studio credit, nothing
     else. The dark console look stays where the console is real: live Sunday, the booth screens
     and the cue grid.
2. **The service page**, below.
3. **Desktop layouts.** Every sketch in the plan is a phone. Nathan's standing preference is that
   screens use the width, so each page needs a stated desktop shape: columns of short lists, not
   one stretched list and not six dashboard cards.
4. **Where leader work goes** once Lead is only a queue: filling places on the service page,
   people and training from Team, and the rest behind rows that show their state so they rarely
   need opening.
5. **The answer card across teams**, including the band's rehearsal line on the same card.
6. **Emails and the phone notice should say exactly what the card says** and no more. Theirs do:
   greeting, date, job, time, two links. Check first.
7. **Motion.** The pictures cannot show it. The one pattern they do show is an undo banner after a
   bulk action. My suggestion, on thinner evidence: things move only in answer to a tap, and
   nothing pulses outside a live service.

## The service page

One page per date, for everyone, at one address. It replaces This Sunday, Who's on, the separate
order and worship-document cards, the per-Sunday setlist page and Sunday prep as places of their
own, and the Full rota becomes its "Many weeks" view. The `services`, `service_types` and job
tables from the flexible services work are what make it possible now.

```
PHONE                                   DESKTOP
< Schedule            (o) (c) (b) (S)   Sunday 20 December            [Many weeks] [Message] [Go live]
Sunday 20 December                      < >  Fourth Sunday of Advent   | You: Sound 9:00, Yes
< >  Fourth Sunday of Advent            People | Order | Times | Notes and files
| You: Sound, 9:00 am   Yes             ------------------------------------------------------------
People | Order | Times | Notes, files   Contemporary, 9:00 am                    10 of 12 places filled
Contemporary, 9:00 am                   AV Team (you lead) 3/4 ...  Band 5/6          Creative 2/2
 AV Team (your team)        3 of 4      | Sound         Sam    yes  | Leader  Leslie  | Photo  Pat
 | Sound          Sam (you)  yes        | ProPresenter  Jordan  ?   | Keys    Robin   | Video  Lee
 | ProPresenter   Jordan     ?          | Stream        Morgan yes  | Guitar  Alex ?
 | Stream         Morgan     yes        | Camera   1 needed [Fill]  | Drums   1 needed
 | Camera         1 needed    >         Traditional, 11:00 am                    11 of 11 places filled
 Band                       5 of 6 >     AV Team 4 of 4, Band 5 of 5, Creative 2 of 2   Everyone said yes
 Creative                   2 of 2 >
Traditional, 11:00 am
[Home] [Schedule] [Team] [Learn]
```

- **People.** My team open, other teams one row each on a phone and cards side by side on a
  desktop. A service where everyone has said yes folds to one line. A leader sees the same page;
  an open place gets a Fill button, a team they lead gets a small menu (ask everyone, message,
  suggest people), and the suggestion helper answers with a banner and Undo.
- **Order.** The order of service, with the songs and keys from the song list for worship people
  and the booth cues for AV. One order, two readings, as today.
- **Times.** Service times, the rehearsal, and a call time for each team.
- **Notes and files.** A note per team ("arrive by 4:00"), the worship documents, the playlist
  link, the prep list.
- **Go live** opens the live run for that date, which keeps its console look.

What this gives worship planning: the band, choir, AV and Creative all plan against the same page
for a date, so a change to the order or a time is seen by all of them at once, and a new kind of
service or a new team is a new card on an existing page, not a new set of pages.

## The other three screens

```
HOME, PHONE                            HOME, DESKTOP (three columns)
Good evening, Sam                      NEEDS YOUR ANSWER 2   | COMING UP          | JANUARY  Mark a day away
Two dates are waiting for your answer. [Thu 24 Dec  Sound  ] | Jan 10 ProPres yes | month grid: filled = on,
NEEDS YOUR ANSWER 2        Yes to both [ I can't  I'll be  ] | Jan 17 Stream  yes | ring = waiting,
[Thu 24 Dec  Christmas Eve 5:00      ] [Sun 3 Jan ProPres, ] | Jan 31 Sound   yes | struck = away
[ | Sound  AV Team                   ] [  Keys (Band)      ] | OPEN TO TAKE 10    |
[            I can't  [I'll be there]] [ I can't  I'll be  ] | Dec 16 Camera [do] |
[Sun 3 Jan   Traditional 11:00       ]
[ | ProPresenter AV   | Keys Band    ]  TEAM, PHONE (the menu)            NEEDS YOU, DESKTOP
[            I can't  [I'll be there]]  AV Team                           THIS SUNDAY 3     | 1 OF 6
COMING UP                  Away days    12 people. Leaders: Pat, Jordan.  > Camera needs 1  | Camera needs 1 person
 Jan 10  ProPresenter 9:00       yes    NEWS                    All news    Jordan not ans. | When  Sun 20 Dec 9:00
 Jan 17  Stream 11:00            yes     Christmas Eve: arrive by 4:00      Lee can't 11:00 | FREE AND TRAINED
OPEN TO TAKE 10             See all      New stream laptop in the booth   THIS WEEK 3       |  Alex    [Ask Alex]
 Dec 16  Camera 7:00      [I'll do it]  THE TEAM                            Sign off Morgan |  Robin   [Ask Robin]
[Home] [Schedule] [Team] [Learn]         People 12 / Gear 1 fault open /    New enquiry     |  Offer to the whole team
                                         To-dos 3 / Ask for something /     Request: slides | Remind me Thursday  [Skip]
                                         Something's wrong?               Later: 14 open places in January
                                        YOU: Away days, My numbers, Details and settings
```

On a desktop the Team page has three columns: news, the team's rows, and for a leader of that
team a "Leading this team" column (jobs and services, training and sign-offs, new people, team
health, emails and reminders), each row showing its state. A person in more than one team gets
tabs across the top of this page and nowhere else.

## What each idea would undo

| Idea                                         | Earlier decision it undoes                                                                                                                                                                                           |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Light chrome, no phone header bar            | The dark sidebar and inset panel (dashboard feel, 2026-11-22), the dark phone header, and console feel in everyday pages (2026-11-29). The console look stays for live, booth and cue grid.                          |
| A silent top bar                             | The top rail's status and quick actions (2026-11-29), the rota's state in the rail (`SyncState`), the church-time clock.                                                                                             |
| Labels instead of card headers; fewer icons  | "One header, one chip, one card header" and parts of "Icons and semantics" (2026-11-29). Colour still sits beside a word.                                                                                            |
| Team as the fourth place, no Browse          | The four headed Team groups and the sidebar tree (2026-12-05, 2026-12-10), the phone "More" sheet, and the "Go to" grid on home (2026-12-06), which goes to search rather than to a Browse page.                     |
| "Needs you" as the leader's only extra place | The Lead group and its destinations (2026-11-28, 2026-12-09, 2026-12-11), "All leader pages", and "every leader page is a tab".                                                                                      |
| The service page                             | This Sunday as its own page with the cue tiles (2026-11-29, 2026-12-06), "your job first" as a page layout (it becomes the chip), Setlists as the band's one page per Sunday (2026-12-12), Full rota as a menu item. |
| Teams merged from the start                  | Team workspaces and the one switcher (2026-12-05), and the rule that a shared page never moves you between workspaces (2026-12-10), which stops being needed.                                                        |
| "Remind me on Thursday"                      | The queue's "no snooze" rule.                                                                                                                                                                                        |
| Game layer inside Learn only                 | Moment cards and level-ups anywhere in the hub (game layer); the one-overlay rule gets simpler.                                                                                                                      |
| Two weights, one solid button                | Nothing by name, but it rewrites the button and card sections of `docs/DESIGN.md`.                                                                                                                                   |
| Desktop columns of short lists               | The 12-column dashboard grid as the default for home and the leader page; it stays for Insights.                                                                                                                     |

Kept on purpose: the 16 pixel body and the Large and Compact text sizes, AA contrast, the job
colours, Geist, the public pages, the capability rules, first names only for volunteers, and
`callAction` as the one way to write the rota. Nothing here needs a new table for the first two
steps.

## The order I would build it in

| Step | What                                                                                                                      | Size | Why then                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------- | ---- | ----------------------------------------------------------------------- |
| 1    | The quiet pass on shared components and the frame, with the plan's change 4 (no pop-ups) and change 8                     | M    | Felt on every page at once, and nobody has to relearn where anything is |
| 2    | Home: answers by date across teams, coming up, open places, the desktop columns                                           | M    | The page most people open; the first cross-team page                    |
| 3    | Needs you: queue only, an action on each row, the desktop pane, the three old tabs rehomed                                | M    | Leaders only, one page                                                  |
| 4    | The service page, read-only first (People, then Order, Times, Notes and files), after flexible services step 8 has landed | L    | The biggest gain for planning; needs the new service tables             |
| 5    | Leaders fill and message from the service page; "Many weeks" replaces Full rota                                           | L    | Only once the read-only page is trusted                                 |
| 6    | The menu: Home, Schedule, Team, Learn, Needs you; the Team page; old addresses forward                                    | M    | Last, because Schedule and Team need somewhere good to land             |
| 7    | Read-first tables, one row of switching, settings beside their subject, the game layer into Learn                         | M    | Page by page                                                            |

The plan changes the menu fourth and the Sunday page sixth. I would swap them: a short menu that
still opens today's pages is a smaller list of the same clutter, and it would have to be changed
again when the service page arrives.

How to tell it worked: one solid button in view on any phone screen; nothing in the frame but the
places, four icons and the page; home in one phone screen; a volunteer can answer a request, see
who is on with them and find the order of service without opening a menu; a leader can fill an
open place in three taps from the alert.

## Decided (Nathan, 2026-12-14)

All nine are settled. The questions as they were put are kept in the next section.

**Changed 2026-12-18 (Nathan).** The hub should work more like Planning Center Services, with the
main separation being the service, the Academy, and chat with updates. This reverses two of the
choices below; the rest stand.

- **The menu is Home, Services, Academy and Chat, for everyone.** Team is no longer a menu place
  (decision 1): dates and people are under Services, with team as a filter, and the rest of the
  Team page is "Tools and settings" at the foot of the sidebar and in the phone header.
- **Chat is a menu place, not a corner icon** ("Chat keeps a prominent place", below). It keeps
  its unread number and now holds team news.
- **Needs you leaves the menu** (decision 5): leaders get its first rows on Home (decision 4), and
  the full queue stays at `/admin`.
- **One branded surface**: a navy band with the logo's cross mark on Home's next date and at the
  top of the service page, and nowhere else (DESIGN.md "The branded band").

**Changed again the same day (Nathan).** People should know their way round at once if they have used
other church planning software, so the frame follows that layout while the logo, colours, type, icons
and words stay the hub's own. This replaces parts of the four bullets above.

- **The sidebar is gone.** From 1024px one navy frame holds a top bar (the logo, My Schedule, Services,
  Academy and People as words, search, the person) and a slim right rail (help, alerts, to-dos, chat),
  with the page as a panel inside it. Each rail icon opens a side panel over the page.
- **Home is called My Schedule**, with the same content for now.
- **People is a place of its own**, no longer a tab of Services.
- **"Tools and settings" is in the person menu.**
- **On a phone** the bar is Schedule, Services, Academy, People and Chat, with search, alerts and the
  person at the top. Help and to-dos are in the person menu. Tablets get the same.
- **The navy band** is on the next-date card only; the frame carries the brand on the service page.
  Its cross is always whole, never cropped.

1. (Reversed 2026-12-18, above.) **Team is the fourth menu place, not Browse.** The menu is Home, Schedule, Team and Learn.
   Team is a page of plain rows that each show their state, and search holds the full list of
   pages.
2. **One page per service date, for every team.** AV, Creative, band and choir are all on it from
   the first version, your own team open and the others folded. The old pages (This Sunday, Who's
   on, Setlists, Full rota) forward to it, so old addresses and email links keep working, with no
   period of both. Work starts after flexible services step 8. Its first job is to list
   everything today's pages hold (checklist, brief, recap links and the rest) and give each a
   place on the new page.
3. **Light, silent chrome** on everyday pages. The dark console look stays for the live run, the
   booth screens and the cue grid.
4. (Changed 2026-12-15 by the owner: home may also hold up to four quiet volunteer cards under the dates, learning, team news, this week and quick links; see DESIGN.md "Home, the calm page".) **Teams are merged from the start** on home and the service page. The team switch survives
   only as tabs on Team.
5. **Lead becomes "Needs you" only.** Leader tools are rows on Team and buttons on the service
   page.
6. **"Remind me later" in the leader queue**, with two or three fixed choices.
7. **No switch back to the old menu.** Every old address forwards, and the change is told in
   Team news.
8. **Levels, points and badges live inside Learn only.**
9. **The order of worship is planned in the hub** (added after the first eight). The Order tab of
   the service page becomes something the worship leader edits, in place of a Word file sent by
   email:
   - A date starts from that service's usual order. Items have a title, a kind, who leads, a
     length and a note per team. Songs come from the hub's song list with their key. No lyrics
     are stored, as now.
   - One button sends it, and says how many people it will reach. Today the document goes to the
     pastors and to the band and AV leaders, so the send must reach people who may never sign in:
     the email carries the whole order in its body and a clean print version, not a link alone.
   - The band and choir weekly emails and the live run read the same order.
   - Uploading a document stays as the fallback, and the editor starts filled in from an uploaded
     file, so nothing has to change in one week. The Planning Center link stays built and off.

(Reversed 2026-12-18, above.) **Chat keeps a prominent place.** It leaves the menu, but it is on every screen: the chat icon in
the top corner shows the unread number (the one exception to "a dot, not a number"), and opens
over the page you are on. The Team page shows that team's rooms with their latest line under the
news, and the service page has "Message the team" for the people on that date.

## The questions as they were put

1. **Team as the fourth place**, with search holding the full list, and no Browse page?
   (Suggested: yes.)
2. **One page per service date for every team**, taking over This Sunday, Who's on, the order,
   setlists, prep and the Full rota? (Suggested: yes. This is the big one.)
3. **Light, silent chrome** for everyday pages, with the dark console look only for live, the
   booth and the cue grid? (Suggested: yes.)
4. **Merge teams from the start** on home and the service page, leaving the team switch as tabs
   on Team? (Suggested: yes.)
5. **Lead becomes "Needs you" only**, with leader tools as rows on Team and buttons on the
   service page? (Suggested: yes.)
6. **A "remind me later" in the leader queue?** (Suggested: yes, with two or three fixed
   choices.)
7. **No switch back to the old menu.** The plan wants one, and Planning Center offered one, but
   they changed looks for thousands of churches and moved nothing. The hub has a small team that
   can be told in Team news, and two menus would have to be kept working side by side. Forward
   every old address instead. (Suggested: no switch.)
8. **Levels, points and badges only inside Learn?** (Suggested: yes.)
