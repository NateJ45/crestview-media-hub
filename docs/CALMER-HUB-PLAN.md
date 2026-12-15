# A calmer hub

A study and a plan, 2026-12-14. Nothing here is built. It asks why the hub still feels like too
much, compares it with Planning Center (studied as a reference, not a template) and a few other
tools, and ranks what to change.

## The answer in short

The words on each screen are not the main problem: most phone screens show 50 to 130 of them.
What piles up is **places** (menus, tabs, chips, tiles) and **stacked blocks** (home and leader
pages that hold everything at once). A leader at a desk can see 30 or more menu targets before
reading anything. Planning Center feels calm mostly because of what a volunteer never sees: one
short menu, one list of things waiting for an answer, and admin tools kept in a different place.
Its own leader screens are as dense as anyone's.

The top five changes, in ranked order:

1. A short menu: four places (five for a leader), with everything else in one Browse page.
2. A home that shows only what needs you, what is coming, and what is open to take.
3. A leader page that is the queue and nothing else.
4. Nothing pops up unasked.
5. Read first, edit on tap (no walls of dropdowns).

## What was measured

A local fixture copy with placeholder people: Sam (volunteer), Pat (AV leader) and Leslie
(worship leader and AV leader, set up by hand for this study, so not an exact copy of the live
admin account). Phone 390 wide, desktop 1440 by 900. The live site was checked, signed in as an
admin, for `/my`, `/admin`, `/admin/all` and `/worship-team`.

| Page                    | Menu targets in view | Controls in the page (first view / all) | Phone length (screens) | What is on it                                              |
| ----------------------- | -------------------- | --------------------------------------- | ---------------------- | ---------------------------------------------------------- |
| Sam `/my`               | phone 7, desk 18     | 7 / 18                                  | 2.5                    | 8 headings, 23 open jobs behind it, invitation, passkey    |
| Sam `/my/for-you`       | phone 7, desk 19     | 20 / 56                                 | 3.9                    | 22 items, filter chips                                     |
| Sam `/my/learn`         | phone 7, desk 19     | 12 / 29                                 | 2.3                    | 4 tabs, search, hero card, assigned list                   |
| Pat `/admin`            | phone 8, desk 32     | 13 / 35                                 | 3.3                    | 4 tabs, queue, gap list, 3 status rows, 4 number tiles     |
| Pat `/admin/people`     | phone 8, desk 32     | 20 / 60 (desk 52 / 89)                  | 3.0                    | tabs, a second chip row, filters, inline dropdowns per row |
| Pat `/admin/training`   | phone 8, desk 32     | 16 / 64 (desk 46 / 66)                  | 3.5                    | 2 buttons, tabs, Table or Board, a dropdown per job        |
| Pat `/admin/all`        | phone 8, desk 32     | 10 / 35                                 | 4.1                    | 32 leader pages                                            |
| Leslie `/admin`         | phone 8, desk 31     | 14 / 41 (desk 20 / 52)                  | 3.8                    | as Pat, plus other teams' rows                             |
| Phone "More", volunteer | about 16 rows        |                                         | scrolls                | icon, name and a description on most rows                  |
| Phone "More", leader    | about 25 rows        |                                         | scrolls                | the same, plus a find box                                  |

On the live site an admin's desktop `/my` has 37 menu targets outside the page itself.

Caveats: the local seed gives Sam no Sundays, so Sam's home is the empty state (Pat's `/my` is
the filled one, 2.9 phone screens and 11 headings), and it gives more unread items than a real
week would. The counts are of visible links, buttons and fields.

What a person meets on a first visit, before doing anything: a "New here?" strip or a running
tour, a level-up card laid over the bottom of the page, a passkey offer and an invitation to try
another job.

One fault turned up on the way, separate from this plan: the Worship overview fails with a
duplicate-key error when a service has two of the same job (`WorshipServices.svelte` keys the
crew by job name). It failed on the local copy; the live page was fine that day. A fix is in pull request 858.

## Why Planning Center feels calm

Seen from public help articles, app store pictures and product pages only. Nothing signed in.

- **Separate apps and views.** Volunteers use Church Center, planners use Services. A volunteer's
  menu leaves out the songs, media and people pages
  ([permissions](https://help.planningcenter.com/en/136863-permissions-in-services.html)).
- **Short menus.** Four or five items in each app.
- **The first look is a question.** A card per request (date, service, job), one solid Accept, a
  quiet Decline, then a short confirmed list; open signups appear only when there are some
  ([manage your schedule](https://help.planningcenter.com/en/142874-manage-your-schedule.html)).
  The email says the same thing and no more
  ([scheduling emails](https://help.planningcenter.com/en/142893-respond-to-scheduling-emails.html)).
- **An open place is one row.** "2 Needed", and the row is the button that fills it
  ([needed positions](https://help.planningcenter.com/en/142880-set-up-needed-positions.html)).
- **Depth on request.** A plan is one page with a few tabs; density (the many-week matrix) is a
  view a leader switches into.
- **Plain look.** White cards on pale grey, two weights of one typeface, colour for status.

From other tools: [Slack's "More"](https://mobbin.com/screens/d94e3e83-3200-4770-bb09-85ea0b6e1a5f)
is three rows; [Linear's settings](https://mobbin.com/screens/4450a336-a24d-41d2-8e03-6e8dfb018ea2)
show the current value on each row;
[Jobber's home](https://mobbin.com/screens/c3fc8f9e-52c4-465b-a55c-b7ac5eeec9a8) is a greeting,
the one next visit, then this week; [Savee](https://mobbin.com/screens/4fa2fe38-8938-4fc2-a4d7-ce8842f63e67)
pins an invitation above history; [ChurchTools](https://church.tools/en/events/) shows one small
card per team; [Rotaville](https://rotaville.com/) keeps one block per shift. Todoist (local
reference library) says "nothing to do" in one line.

Not borrowed: sideways team columns on a phone, floating plus buttons over names, three coloured
count icons on every team, "ask your leader" to undo a decline, church news above your own
schedule.

## What the full audit added

After the first draft, every Planning Center screen with a public picture was reviewed: 620
screens from help articles, product and blog pages and store pictures. Nothing behind a sign-in.
The pictures are theirs, so they are kept off the repo.

- **The calm is on the volunteer side.** Of 140 volunteer screens, the reviewers judged one
  crowded at first look. Of 403 leader screens, 88. A judgement, not a measurement.
- **A long list of places goes behind one tab.** Their staff app has Home, Tasks, Notifications
  and Browse: one grid of named tiles, with search that opens on recent pages
  ([the app](https://www.planningcenter.com/app)).
- **Leaders often get extra rows, not another area.** A group page is the member's page with a few
  more rows for its leader.
- **Alerts, to-dos, chat and help open over the page**, so none of them needs a menu entry.
- **They changed the look without moving things.** Their
  [2025 redesign](https://www.planningcenter.com/blog/2025/07/the-new-planning-center-experience)
  was opt-in, with a switch back.

Changes 1 to 3 below take these in.

## Ranked changes

Effort: S is a day or less, M a few days, L more than a week. Risk is the chance people lose
their way or something breaks.

### 1. A short menu (effort M to L, risk medium)

Four places for a volunteer, five for a leader. A sidebar and a phone bar with the same ones.
Everything else is a named tile in Browse.

```
BEFORE (leader, desktop)          AFTER
AV Team v                         AV Team v
Lead                              Home
  Needs you 10                    Sunday        (This Sunday | Full rota | Away days)
  Plan Sundays                    Learn
  People                          Browse        (tiles: News, Directory, Requests, To-dos,
  Training                                       Gear, Insights ... and a find box)
  Booth                           ------
  Team health                     Lead  10      (Needs you, Plan, People, Training,
Schedule                                         Booth, Health)
  My Sundays                      ------
  This Sunday                     top bar       Search, Chat 5, For you, Something's wrong?
  Full rota                       [name menu]   My details, Settings, Tours, Feedback,
Learn  Academy                                  Public site, Sign out
Talk / Work / Kit / People
Church time 8:51
Hub settings, All leader pages
Something's wrong, My details,
Settings, credit
```

- Phone bar: Home, Sunday, Learn, Browse, and Lead for a leader. "More" goes away.
- Chat moves to the top bar with its unread count, beside For you and Search.
- Browse is the "Go to" grid in its own place, with every page a person may open and a find box.
- Leader jobs that belong to a page people already use become rows or buttons on it (fill a gap
  on This Sunday, edit a person in the directory). Lead keeps the queue and setup, and holds Hub
  settings and All leader pages.
- **Undoes:** the four headed Team groups (2026-12-05), the six-item Lead group (2026-12-09), the
  "three places plus More" phone bar, the sidebar tree (2026-12-10), the church-time clock in the
  sidebar (console feel), and Chat as a sidebar item. The "one navigation" rule stays. Browse is a
  page of links, which stretches "views of one thing are tabs".

**Rollout.** This moves things people know, so ship it behind a per-person switch back to the old
menu (beside today's "Show everything" choice), and drop the switch once nobody uses it.

### 2. Home is three lists (effort M, risk low to medium)

```
BEFORE (phone, 2.9 screens)        AFTER (about 1 screen)
Good evening, Pat                  Good evening, Pat
[Next Sunday card, 4 links]        NEEDS YOUR ANSWER
Your next Sundays (3 Confirm)      [Thu 24 Dec  Sound   I'll be there | Can't]
Open jobs you could do (2 of 10)   [Sun 3 Jan   ProPresenter       Confirm]
Next up (2)                        COMING UP
Pray Evening Prayer                 Jan 10  ProPresenter  9:00
Something's wrong?                  Jan 17  Stream       11:00
Get set up (5 steps)               OPEN TO TAKE            10 >
Sign in faster                      Dec 16  Camera  7:00        I'll do it
Questions? Ask...                  Evening Prayer >
```

- Every team's Sundays and every waiting question in one list (AV, Creative, band, meetings,
  cover asks), so For you shrinks to news and mentions.
- At most one extra card at a time (set up, an invitation or a course to resume), at the foot.
- Nothing waiting is one line, not an empty-state panel.
- **Moves:** the "Go to" tile grid (Nathan, 2026-12-06: the simpler home "read as empty" and
  should be a home for the whole app) goes to Browse, one tap away, so home can be short without
  the other places disappearing. It also takes the home modules "Next up", chat and "Try something
  new" off the first view.

### 3. The leader page is the queue (effort M, risk low)

```
BEFORE                                    AFTER
greeting, help, menu                      Needs you 11                    [All teams v]
New here? strip                           Sun 20 Dec  4 jobs open, 0 said yes   See who
Overview | Requests | Prep | Team news    TODAY / THIS SUNDAY
Needs you + 2 rows of chips                 Stream is open        Best fit: Alex     >
Sign someone off                            Sound needs 2         Best fit: Alex     >
Coverage / Confirmations / Backup         LATER  42 more open jobs                   >
Later Sundays (long list)
Served, Recent changes, Evening Prayer
47 | 10 | 2 | 11 number tiles
```

- One coverage line under the title replaces the status rows and number tiles. Backup, rota
  health and the numbers live in Team health and speak up in the queue only when something is
  wrong.
- One filter button (team and time) replaces both chip rows. One open job stays one row, and
  "Sound" and "Sound 2" read as "Sound needs 2".
- Optional, later: work the queue one item at a time ("Catch up" already does this), with an
  Undo after each. A snooze would help, but the design rules say there is none today.
- **Undoes:** parts of "dashboard feel, edge to edge" (2026-11-22, Monarch as the benchmark) and
  the systems strip on Today (console feel, 2026-11-29).

### 4. Nothing pops up unasked (effort S, risk low)

```
BEFORE: page + "New here?" strip + level-up card over the foot + passkey card
AFTER:  page. Level and badges: a dot on the profile picture, told on Progress and For you.
        Tour: from the "?" only. Passkey: in Settings, offered once after the third sign-in.
```

- **Undoes:** the game layer's moment cards, the welcome tour starting by itself, the area-home
  tour invitation and the passkey card on home.

### 5. Read first, edit on tap (effort M, risk medium)

```
BEFORE (a row on People)                        AFTER
Sam | [Not on rota v] | email | [Both v] | [2 v]  Sam    Not on rota   Trained on 2     >
                                                 tap: a sheet with the fields and Save
                                                 [Edit] switch for changing many at once
```

- People, Training (grid of names against jobs with a tick or half mark, tap a cell to change).
- The Full rota already works this way (read, then an Edit switch).
- **Undoes:** inline editing in the leader tables. Bulk work costs a tap more unless the Edit
  switch is on.

### 6. One row of switching per page (effort M, risk low)

A page has at most one tab strip; filters sit behind one "Filter" button that names what is on.
People today stacks tabs, a second chip row, filter chips, a search box and two dropdowns.
**Undoes:** some chip rows the leader-pages plan and flow audit added. No route changes.

### 7. Sunday is a list; tiles are for live (effort M, risk medium)

```
BEFORE: four dark tiles, three of them "Open", per service    AFTER
                                                             Contemporary 9:00
                                                              Sound          Alex   not yet
                                                              ProPresenter   1 needed      >
                                                             My team first, others folded
```

- The cue tiles stay in the live run and on the booth screens, where big targets earn their room.
- **Undoes:** "Console pages share one tile" for This Sunday on a phone (2026-11-29 and
  2026-12-06). The hub keeps its console identity where the console is real.

### 8. Fewer labels on labels (effort S, risk low)

- Drop the description line under rows in the menu, More and All leader pages; keep it in search.
- Page intro sentences move behind the "?".
- Icon tiles on navigation and job rows only, not on every list row.
- **Undoes:** parts of "Icons and semantics". Colour still always sits beside a word.

### 9. One hub for a person in several teams (effort L, risk medium)

Home, Sunday and Learn show all of a person's teams together, each row saying which. The team
switcher stays only for Lead. **Undoes:** team workspaces (2026-12-05), which were made to
shorten the list; change 1 does that job. Do this last, after living with 1 to 3.

### 10. One settings page for leaders (effort M, risk low)

Hub settings, Rota setup, Switches and All leader pages become one page of headed rows with the
current value on the right and a find box. **Undoes:** the separate Content and Setup
destinations. Wait until the flexible services and job retirement work has landed.

## Suggested order

| Step | Changes                             | Why then                                                 |
| ---- | ----------------------------------- | -------------------------------------------------------- |
| 1    | 4, then 8                           | Small, felt at once, nothing to relearn                  |
| 2    | 3                                   | One page, leaders only, easy to undo                     |
| 3    | 2                                   | The page most people see; try it on two or three of them |
| 4    | 1 (mock the menu first, on a phone) | The biggest change in how people find things             |
| 5    | 6 and 5                             | Page by page, one pull request each                      |
| 6    | 7                                   | After the event work settles                             |
| 7    | 10, then 9                          | Only if it still feels like too much                     |

How to tell it worked: a first view of `/my` with one question and one button; four or five menu places;
no leader page longer than two phone screens; and the people who use it finding away days, this
Sunday and open jobs without help.

Already in hand elsewhere and left out here: the open items in `docs/flow-audit/PLAN.md`, and the
flexible services plan (`docs/FLEXIBLE-SERVICES-PLAN.md`), whose job and service screens should
follow changes 4, 5 and 8 as they are built.

## Decisions to make

1. **Four menu places** (Home, Sunday, Learn, Browse), five for a leader, with Chat in the top
   bar? (Suggested: yes.)
2. **Move the "Go to" tiles from home to Browse?** (Suggested: yes, together with 1.)
3. **Move status and number tiles off the leader page** into Team health? (Suggested: yes.)
4. **No unasked pop-ups**, including level-up cards? (Suggested: yes.)
5. **Console tiles only where something is live**, a list elsewhere? (Suggested: yes on phones.)
6. **Put leader jobs on the pages members use**, keeping Lead for the queue and setup?
   (Suggested: yes, one job at a time.)
7. **A switch back to the old menu** while the new one settles in? (Suggested: yes.)
