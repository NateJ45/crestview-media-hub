# Flow audit plan (2026-12-11)

Five walkthroughs acted as the people who use the hub and did their jobs for real, on a local
fixture hub with placeholder people, at phone size (375 wide) and desktop size (1440 wide). Each
counted taps, how far down the page the thing was, and whether a first-timer would know where
they are within about three seconds. This file merges them into one plan. The detail, with
routes and numbers for every job, is in the five reports beside it:

- [AV member](av-member.md): 46 jobs, plus a newcomer, an under 18 and a parent.
- [AV leader](av-leader.md): 33 jobs, as a leader who is not an admin.
- [Creative](creative.md): 45 jobs, member and leader, on and off the AV Roster.
- [Worship](worship.md): 34 jobs, band, choir, worship leader, pastor and a visitor.
- [Admin, editor, staff and visitor](admin-visitor.md): 47 jobs.

205 jobs in all, 59 findings. The earlier audits (`docs/UI-AUDIT.md`,
`docs/HUB-AUDIT-2026-12-05.md`) were about spacing and styling; this one is about flow.

## The short version

1. **The weekly core is good and should not be touched.** "I'll be there" is one tap from the
   landing page. "I can't make it" is two or three. A leader settles a drop-out in three taps
   and the person covering answers in two. A stranger sends "I want to help with sound" in five
   taps from `/av`.
2. **Anyone who is not on the AV Roster gets half a hub.** Creative members and leaders added
   on the Roles screen, most band and choir people, the worship leader, editors, church staff
   and the pastor are bounced, with no message, from settings, their profile, chat, news and
   more. A band member off the Roster cannot even see the Sunday they were seated on. This is
   the biggest single problem and most of it is one allow list and one lookup.
3. **The phone hides leader pages.** Most leader tab strips fold to "this tab plus More" at
   phone width, so leader and admin jobs cost 4 to 6 taps on a phone against 2 or 3 at a desk.
4. **The hub answers per team, people live across teams.** Someone in AV and the band sees only
   AV Sundays where they land. An admin checks three queues that share rows. "Is Sunday
   covered?" has three answers with three numbers.
5. **Hand-offs between two people have gaps.** A new enquiry is retyped onto the Roster. A
   worship sign-up stops at "Joined". A media request given to a member reaches them nowhere.
   A leader cannot put anyone on a shoot.
6. **Names collide.** "Hub settings" is two things, "the order" three, "calendar" three, and
   away dates, onboarding lists and the band's week each live in two places.

## How to read the work packages

Each package below is sized to be one session and one pull request. They are in the order I
would do them: broken things first, then the changes that help the most people each week.
Every item says Change, Add, Merge, Move or Remove, and which report has the evidence.

Items marked **check live** were seen only on the local copy and need confirming on the live
hub (or a quiet local database) before any code changes.

## 1. Let everyone in the door (off-Roster people)

**Done 2026-12-11 (PR 794), with Nathan's yes to the capability change.** Every item below
shipped except two parts: to-dos stay closed off the Roster (they are keyed and assigned by rota
name, so opening them needs a change of key first), and the pastor's frame starts at Church
overview as their home, but the Worship workspace's band desk is still in their switcher.
docs/REFERENCE.md "Accounts" (Guest reach) lists what each person off the Roster now opens.

Who it helps: Creative members and leaders, band and choir, the worship leader, editors, church
staff, the pastor.

- [x] **Change** the band page's lookup so a band member off the Roster sees their own seats and
      can answer. Confirmed in code: `bandWho` in `src/lib/server/band-route.ts` uses the person's
      display name first, but the seat is stored under `guest:<sign-in id>`. The choir does it the
      right way. Add a test with a signed-in person who is off the Roster. (Worship 1)
- [x] **Add** Settings (text size, theme, notifications, calendar feed, install) and the profile
      page to what every signed-in person may open. Today they bounce to the landing page for
      everyone off the Roster, which also breaks the rule that Large text must always work.
      (Worship 2, Creative 1, Admin 3)
- [x] (to-dos opened 2026-12-12, PR 831) **Add** the team pages that are not AV kit to Creative and Worship people off the Roster:
      chat, news, to-dos, requests, series, own numbers, the directory. (Creative 1)
- [x] **Change** shoots so a Creative member can take a spot, and fix the false "All the spots are
      taken" line. **Change** their Academy to show the Photo and Video shelves, not Sound.
      (Creative 2)
- [x] **Change** every silent bounce to a one-line reason ("That page is for people on the rota").
      **Change** the 403 and 404 pages so "Back to your Sundays" goes to the person's real home.
      (Creative 1, Worship 11)
- [x] **Change** an off-Roster Creative leader's landing: today they loop on the welcome page and
      lose the Creative workspace on leader pages. (Creative 5)
- [x] **Change** rows nobody can open: the staff viewer's only "Waiting for you" row links to a
      page they may not open; the directory offers "Set up my profile" to people who cannot open
      it. (Admin 3, Worship 2)
- [x] (frame partly) **Change** the pastor's access so the series and prep pages open (the role is meant to read
      them) and give the pastor a frame that starts with Church overview, not the band desk.
      (Worship 10)

Decided (Nathan, 2026-12-11): yes. This widens what Creative and Worship people off the Roster
can open, and that is what was always meant.

## 2. Screens that show old rota data

Who it helps: leaders on a Saturday night, anyone who takes back an away day.

Three sessions each saw a rota write reach the database while the screens kept showing the old
state. My reading is that these share one cause: the screens read the rota mirror, and the
mirror only refreshes on the five-minute sync. That is an inference, not something a session
proved, so start by confirming it.

- **Change** a hub rota write to refresh the mirror for that Sunday at once. Until then, keep a
  row's last action on it ("Riley said yes, the rota catches up in a few minutes") so a settled
  cover does not drop back to "Find cover". (AV leader 4)
- **Check live**, then fix: taking back an away day does not stick. The hub's away record ends
  but the rota's away list keeps the day. Also **Change** the button from "Save 1 day" to
  "Take back 1 day". (AV member 2)
- **Check on a quiet database**: a Creative leader's slot save for a Sunday did not show on the
  grid after reload. The shared test database may have caused this. (Creative, last section)
- **Change** the Creative rota picker's red "Nobody free and trained" so it shows only when
  that is true, and save on pick with Undo. (Creative 8)

**Done** (PR 791, 2026-12-11). All three reports were real, none was shared-database noise. Two causes: a hub write only asked the realtime room to rebuild the mirror (about 12 s live, never in local dev), and away saves never rebuilt it and decided what to undo from the mirror, so a take-back after a lagging mark sent nothing and the day stayed away. Now `requestPull` rebuilds the mirror inside the write (`pullNow`), away saves rebuild and read `av_sundays.away`, the button says "Take back 1 day", and the Creative picker saves on pick with Undo and drops the red line while it lists someone trained and free. The "keep the last action" fallback was not needed. Left for package 6: why the picker and the cover list disagree about who is on the Creative team. Not built: an "Ask the team" button beside the warning.

## 3. Leader pages on a phone

Who it helps: every leader and the admin, on the device the hub is built for.

- **Change** the folded tab strip ("this tab plus More") to the sideways-scrolling strip that
  Overview, Requests and Prep already use, so the next tab's name peeks in. Keep "More" for
  real overflow only. (AV leader 3, Admin 4)
- **Merge** second rows of chips into the strip where a tab has only two children (Events and
  Shoots, Training dates and Under 18s), so a phone page has at most two rows of navigation.
  (AV leader 3, Creative 7)
- **Change** the page-actions button to "Actions" so two "More" buttons never sit together
  (seen on Emails). (Admin 4)
- **Add** a visible "Back to AV Team" (or whichever team) at the top of the Hub settings frame
  on a phone. Today the logo is the only way out. (AV leader 2)
- **Change** the Emails list to fold its preview: it is 12 screens long on a phone. (Admin 11)

Decided (Nathan, 2026-12-11): yes. The rule of at most five tabs with the rest in overflow
stays at desktop; only how the strip folds on a phone changes.

Done (PR 803, the component half): the strip scrolls sideways on a phone with every tab in it and More only for declared overflow; a tab with exactly two views draws them in the strip on a phone (no chip row); page menus read "Actions"; Hub settings shows "Back to AV Team" at the top on a phone; the Emails list folds its preview (12.0 to 5.4 screens). Switches from Setup went from 2 taps to 1. Safeguarding stays behind People's More (declared overflow), and Schedule now opens the full rota, which has no strip (leader pages plan).

## 4. Sunday morning and the member's phone

Who it helps: every volunteer, at the moment the hub matters most.

**Done 2026-12-11 (PR 804).** Everything listed shipped. This Sunday's lead card on a phone has
the row of three (Checklist with its count, Something's wrong?, Save for no signal); the dock that was
only the checklist is gone, so nothing shows twice. "Something's wrong?" is the first row of More. A
booth page with a Photo or Video job that day shows "Creative brief" beside "My field card" (the field
card was missing there too: the booth boards hold only booth seats, so the job is now read from the
person's own jobs). More's badge reads "Chat 10" and its spoken label names each thing; For you no
longer counts on More in the team frame, where it is the bell. The cover No says "Thanks. Pat will ask
someone else." in a toast, and `overlays.declined()` holds every moment back for a minute after any no
(wired to the cover ask; a swap's "Not for me" and a rehearsal's "Can't make it" can call it too).
Bars: Worship is Overview, Band, Academy (Order under More, on Overview's button and on each band
Sunday card; it takes the slot back for anyone with no Band item); Creative with Sundays is My Sundays,
Shoots, Social. Decided overnight, check: (a) the Creative "Home" slot is `/my`, which keeps its menu
name "My Sundays" in the bar rather than a second name for one page; (b) "Go to" is kept from 1024px,
moved after the personal blocks, and never drawn under 1024px, where the phone bar and More list every
place. Taps on a phone, before and after: checklist from This Sunday 2 (via My Sundays) to 1;
"Something's wrong?" 3 and a scroll to 1 on This Sunday, 2 from anywhere; chat with unread 2 to 2, now
named ("Chat 10"); a band member's next Sunday 2 (More, Band) to 1.

- **Add** a row of three actions to the phone This Sunday page on your own Sunday: Checklist,
  Something's wrong?, Save for no signal. Today help is three taps and a scroll inside the More
  sheet, and the no-signal copy has no phone link at all. (AV member 1)
- **Move** "Something's wrong?" to the top of the More sheet. (AV member 1)
- **Add** the Creative brief link on the booth This Sunday page for people with a Photo or
  Video job that day. (Creative 11)
- **Change** the More button's badge to say what is waiting ("Chat 10"). Chat is two taps deep
  with ten unread behind an unlabelled dot. (AV member 5)
- **Remove** the "Go to" grid from the phone home page. It repeats the More sheet and pushes
  "New since your last visit" and chat two screens down. (AV member 9)
- **Change** the Worship phone bar to Overview, Band, Academy, More. Today a slot goes to the
  order template and the band sits behind More. (Worship 6)
- **Change** the Creative phone bar to Home, Shoots, Social. (Creative 10)
- **Add** a short "Thanks, the leader will ask someone else" after saying No to a cover ask,
  and never show a level-up straight after a decline. (AV member 6)

Could not be judged: the live Sunday screens, "I'm here" and the problem form are switched off
locally or shelved. Sunday morning needs one more walk on a Sunday, on the live hub.

## 5. One week, across teams

Who it helps: people on two teams, every leader, and the admin most of all.

- **Add** band and Creative Sundays to "Your next Sundays" on the landing page and to For you,
  with the team's colour and name. Today someone in AV and the band needs three taps to learn
  they are singing this week. (Worship 3, Creative 4)
- **Add** one line that answers "is Sunday covered?" at the top of Needs you, in the same words
  and from the same count everywhere: "Sun, Dec 13: every job filled, 0 of 6 said yes".
  Today three screens give 5/5, "6 not yet" and "5 serving". (AV leader 6)
- **Change** the order inside Needs you so a person who is waiting (a drop-out, a new enquiry,
  a cover ask that ran out) comes before a system check, and is never folded away on a phone.
  A new enquiry arrived as row 8 of 9, hidden behind "Show 5 more". (AV leader 7, Admin 5)
- **Add** an "All teams" view of Needs you for someone who leads two or more teams, each row
  wearing its team, shared rows counted once. (Admin 1)
- **Add** a Needs you to the Worship workspace (open seats, drop-outs, new sign-ups), at the
  top of the worship leader's phone Overview. Worship has no queue today. (Admin 1, Worship 9)
- **Add** yes, not answered and "can't make it" marks to seats on the band desk, and count a
  "can't make it" as an open seat. (Worship 4)
- **Add** a "Who's away" view for a month (Sundays down, names across). (AV leader 9)
- **Change** the workspace switch to land on that team's home, and the Creative home and
  Academy home to talk about Creative, not AV. (Creative 4)

Decided (Nathan, 2026-12-11): yes, a leader lands on Needs you. Their own Sundays stay one tap
away, and the one-line "Sunday covered" readout sits at the top of Needs you.

Done (PR 808, the leaders half): one "is Sunday covered?" line (`sundayCover`) at the top
of Needs you, in the Overview's Coverage lamp, the Schedule desk and This Sunday; people waiting
rank above checks in every group and the phone fold never hides one; a new enquiry sits in Today
for its first days and its decision sheet has a tappable contact; an "All teams" filter on Needs
you (AV, Creative, Worship merged, one row per shared item, the phone bar count follows it); a
Worship Needs you first on the worship leader's home; seat answers on the band desk, a "can't
make it" counted as open, and "Open the Schedule" landing on that Sunday; "Who's away" as a
layout of the Schedule desk (`/my/rota?edit=1&layout=away`). Decided overnight, check:

- a new enquiry counts as Today for 3 days (`FRESH_ENQUIRY_DAYS`);
- "All teams" is the default scope for someone who leads two or more teams;
- a row from another team's desk opens that desk's page instead of deciding in place;
- the Worship Needs you sits on the Worship home (`/worship-team`) with no new nav item;
- "Who's away" is on the AV desk only (Creative has two jobs and its own picker);
- a band seat counts as "confirmed" when the Sunday's band confirmation is in (there is no
  per-seat yes yet).

Done (PR 813, the members half): band seats sit beside AV and Creative Sundays in "Your
next Sundays" and For you's Coming up, each in its team's colour and name, a seat to confirm in
Pending; a leader lands on their Needs you after signing in (`/start`); the workspace switch
lands on the Creative home; the Creative home's empty line names the next AV Sunday and the
Academy's next step follows the workspace; the AV order page says "Changed: ..." from the
leader's publish words (Round 2, 16). Decided overnight, check:

- the landing applies only when sign-in had no page to go back to; a link to a page still wins;
- band seats on "Your next Sundays" look four weeks ahead (the Worship home's window);
- the "Changed:" line shows for a week after the publish;
- the This Sunday "Creative brief" tile was the "Go to" grid's, which package 4 removed, so
  nothing to change there.

## 6. Bringing a new person in

Who it helps: leaders of all three teams, and the newcomer.

**Done 2026-12-11 (PR 812).** All eight items shipped. "Add <first name> to the Roster" opens Add
someone filled from the enquiry; the day and buddy are set on the card itself, and every other
first-Sunday link opens the Care tab at the block; the Sheet sentence is gone. A Joined worship
sign-up has "Bring them in" (role now, band or choir place at once or at their first sign-in);
new sign-ups show on the worship Overview and in For you, and the board is "Sign-ups". One
Creative team list feeds the Schedule desk, cover lists, Creative People and Creative rota
health (Roles already counted the same sources). A child on no rota is greyed in the parent's
switch. "Get set up" is the one onboarding list, the tour waits on a phone and skips "your
Sundays" for someone with none. Sign-in names church staff; the Try card asks jobs first.

Decided overnight, check:

- Add someone starts with "On rota" ticked when the enquiry is at Tried or Joined and has an
  email, and "Put them on the Creative rota" ticked for a Photo or Video pick.
- The card's day and buddy pickers post to the person page's own action, so there is still one
  writer of a first-Sunday plan.
- "Bring them in" waits in a small table (`bring_ins`) when the person has never signed in, and
  places them at their first sign-in or the next time the board loads. Someone who ticked band
  and choir gets both.
- Who is on the Creative team: Roster S, Creative on Roles, or On rota with a Photo or Video mark.
  A Roles member with no Roster row is listed on Creative People ("On the team, not on the
  Roster yet") but cannot be put on a Sunday until they are added.
- For the parent's switch I chose the greyed child over putting the child on a rota by itself:
  the leaders' OK already offers "put them on the rota", and its hint now says what the parent
  will see.
- The welcome tour of every workspace no longer starts by itself under 1024px wide; on a phone it
  is the first step of Get set up and stays in Help.

- **Change** the enquiry card's "Add them on the Roster page" to open Add someone already
  filled with the name, email and the job they ticked. Today both are retyped, about 14 taps on
  a phone. (AV leader 1)
- **Change** "Set the day and buddy" to open the Care tab, where the First Sunday block lives.
  Confirmed in code: the link goes to `#first-sunday`, which is only on the page when that tab
  is open. Better, put the day, job and buddy pickers on the card itself. (AV leader 1)
- **Add** a "Bring them in" action on a Joined worship sign-up that gives the worship role and
  then the band or choir place. Today that is three pages. **Change** the board name from "Band
  sign-ups" to "Sign-ups": it holds the choir too. (Worship 5)
- **Merge** the three lists of "who is on the Creative team" (the Roles team, the Creative rota
  page, the Photo and Video training marks) into one that the grid, People, Rota health and
  Roles all read. Today the leader cannot put their own new members on a Sunday. (Creative 3)
- **Change** the leader's "Say yes" to a parent's link so a child added to the Roster is also
  put on a rota, or the parent's switch says "Not on a rota yet". Today the parent's tap does
  nothing and says nothing. (AV member 3)
- **Merge** "Get set up" and "Getting started" into one list with one name. **Change** the tour
  so it does not start by itself over the Sunday card. (AV member 4)
- **Change** the sign-in page's "For people on a Crestview team rota" to include church staff.
  (Admin 14)
- **Change** the two public Try forms to ask in the same order, jobs first. (Admin 12)

## 7. Jobs that pass between two people (Creative)

Who it helps: the Creative lead and members.

- **Add** "Post a shoot" to the Creative desk and the Schedule header. It is five clicks down
  today. **Add** "Ask someone" on a shoot, like a cover ask, so a leader can fill a shoot
  nobody has claimed. (Creative 7)
- **Add** a "Given to me" list on the requests page and a For you item when a leader gives
  someone a request. (Creative 6)
- **Change** "Accept it" on a request so it keeps the person and note picked in the same sheet.
  Today both are dropped without a word. (Creative 9)
- **Change** Approve on a video with open comments to ask once. (Creative 9)
- **Add** the art due date to the member's series page, a Creative chip on News, and a menu
  route to the loop slides for Creative people. (Creative 11, 12)

**Done** (PR 806, 2026-12-11). "Post a shoot" is the Creative desk's header action and the
Shoots page's leader button (both open the shoot form through `/admin/shoots?new=1`); the Schedule
header is the leader-pages session's, asked by message. "Ask someone" on a shoot (migration 0211
`shoot_asks`): a leader picks someone from the Creative rota, they get a Yes or No in For you and
on the Shoots page, a yes is their own guarded claim, a no or no answer in 48 hours tells the
leader who asked. Media requests: "Given to me" on `/my/requests`, a For you item and a Creative
home row when a leader gives someone a request (only when the person changes), and the person
who has it can open the brief's pictures. "Accept it" (and the other step buttons) now saves a
person or note picked in the same sheet. Approve with open comments asks once. `/my/series` shows
the art line to Creative people, News always shows a Creative chip to them, and `loop.view` now
includes `creative:member` and `creative:lead` (capability tests changed on purpose).
Decided overnight, check: (1) the loop slides "menu route" is a "For Sundays" card on Creative
help (`/my/help/creative`: Sermon series, Loop slides) and "Play the loop slides" in the Series
page's More menu, not a new sidebar item, because Series is shelved and new items were cut on
2026-12-06; (2) the shoot ask and the request notice are hub only, never pushed, like the other
Creative kinds; (3) the Creative lead also got `loop.view` (an off-rota lead could manage the loop
but not open the player). Not built: an "Ask the team" button beside the rota picker's warning
(package 2's note) and the Creative brief link from the booth page (finding 11, not in this package).

## 8. Where weekly work lives, and what things are called

Who it helps: everyone who has asked "which one?".

- **Move** weekly leader work out of "Hub settings" and into each team's Lead group: Team news,
  Gear, Faults, Help cards (AV); Creative news and Creative emails (Creative); the song log,
  this week's worship documents and the usual order editor (Worship). Keep Hub settings for
  what changes once a year. Posting news from a phone is 9 taps today. (AV leader 2, Creative
  10, Worship 7, Admin 13)
- **Change** "Hub settings": the sidebar item with that name opens All content, and the page
  with that name is a row near the bottom of it. One name, one place. (Admin 2)
- **Change** "the order" to three clear names: the usual order (template), this Sunday's order
  (files), the setlist. Hide the AV cue marks for worship people. (Worship 7)
- **Merge** the band's "This week" and "Setlists" tabs into one page per Sunday. **Add** a
  choir card on Overview, named for the service the choir sings. (Worship 8)
- **Merge** the two away screens (keep "When I can't serve", link it from My details).
  **Change** "calendar" to mean the feed only. (AV member 4, Worship)
- **Change** the search group "Screens" to "Pages" and drop a result already shown in another
  group. (AV member 7)
- **Change** "Team health" in the Creative workspace to open Creative's own numbers, not AV's.
  (Admin 8)
- **Change** All leader pages to put the team on rows that exist per team (two "Overview", two
  "Enquiries", two "Emails"). (Admin 6)
- **Change** the news Publish button to say what it will do ("Publish and email 22").
  (AV leader 8)
- **Change** the editor's landing to All content with one line on what an editor looks after.
  (Admin 9)
- **Change** page saves to ask "What did you change?" on Publish only, and open the first
  flagged section when a save fails. **Check live** first: the failed save may be a local
  quirk. (Admin 10)
- **Change** My jobs to open on the job you are next on. (AV member 8)
- **Change** the help cards to one name everywhere. Volunteers see "Something's wrong?", live
  mode says "Something's wrong" and the leader nav says "Help cards". Pick one (suggested:
  "Something's wrong?" for what people read, "Something's wrong cards" for the leader page)
  and use it in the nav, page titles, search and live mode. (Consistency audit, 2026-12-11)
- **Change** the dashed "Not yet" chip so it reads differently from a plain chip at phone
  width: today the outline is the only difference and it is hard to see at 375px. Change it in
  `StatusChip` or `semantics.ts`, never per page. (Consistency audit, 2026-12-11)
- Small wording fixes are listed at the end of each report (AV member 12, AV leader 10,
  Worship 11).

Decided (Nathan, 2026-12-11): yes. This partly reverses the 2026-12-09 "Lead group and Hub
settings" split: weekly work moves to each team's Lead group, and Hub settings keeps what
changes once a year.

**Done, the wording and removals half (PR 810, 2026-12-12).** No leader or member screen points at
the Sheet any more: People, Roles, Switches, Events ("Special service"), Logs, Training, Report,
Health, the draft helper, swaps, cover asks, Needs you and the error messages now say what is
true in the hub (sentences in pkg 6's files went to that session). The "Rota sync" lamp is gone:
the top rail says when the rota last changed ("Rota changed 3 minutes ago") and whether this
screen gets changes as they happen ("Offline, trying again"); Overview's lamp is "Rota" (Up to
date, Offline, No rota); the five-minute pull's health is "Five-minute jobs" on Logs. Help cards
have one pair of names (DESIGN.md "Names for help"): "Something's wrong?" for the door people
open, "help card" for one card, "Something's wrong cards" for the leader page. "Not yet" is a
dashed chip in ink, never a colour, so it reads apart from a plain chip at 375px. Search says
"Pages" and drops a page row another group already shows. The news button says "Publish and
email 22" or "Publish, no email". Small wording: "Not answered yet" on the top rail, "Handed back"
on a handed-back Sunday, "If you haven't answered by ..." on cover asks, the team's next Sunday
on the leaders' rail chip, "All events" in the Events strip, and the push page no longer
promises what it cannot do. Decided overnight, check: the Checklists page lists only the
checklists that are hub documents (all six live ones were, checked read-only on the live
database), so the import button, its chips and the import code are gone; the Roles card "Before
everyone can sign in" stays, because an AV leader with no email still cannot sign in, but it now
points at People instead of the Sheet. Left for PR B: the three names for "the order", one page
per Sunday for the band, one away screen, the editor's landing, page saves, My jobs.

**Done, the second half (PR 815, 2026-12-12).** My jobs opens on the soonest job you are rostered
for in the next six weeks and not Trained on yet, then what you are learning, then the job you are
next on. One away screen: My details shows how many Sundays you are away and links to When I
can't serve; its own away list is gone, and the home footer says "Your away days are in When I
can't serve" ("calendar" now means the feed or adding a Sunday to your own calendar). The order's
names are "The usual order" (the template), "This Sunday's order" (once the planner's files are
in) and the setlist; the worship view of the order shows no booth cues. The band's "This week"
and "Setlists" are one page per Sunday, "Setlists", with "My key" added; the list page is "Plan
setlists", a tab only band leaders see. The choir's "Can you sing?" moved off the band's service
cards to a "Choir this Sunday" card on Worship Overview, named for the Traditional service.
Editors off the rota land on All content with one line on what they look after. Page saves ask
"What did you change?" on Publish only; a failed save already opened the first flagged section.
Decided overnight, check: the choir's service is one constant (`CHOIR_SERVICE`, Traditional, as
the public Worship page says); the leaders' tab is "Plan setlists" so it does not share a name
with the page's own "Edit setlists" button. Still open: worship documents and the usual order
editor in the worship Lead group with "Add a file" (a structure change, Worship 7); to-dos for
people off the Roster (they are keyed by rota name, so a change of key comes first, left from
package 1); the pastor's frame still offers the Worship workspace in the switcher and phone bar
(which frame a pastor should have is Nathan's call, left from package 1). Closed 2026-12-12: the
worship documents (PR 828) and the to-dos (PR 831); see Round 2, "Into package 1". The pastor's
frame is still Nathan's call. The "Ask the team" button noted under packages 2 and 7 is built
(PR 828).

## Remove

Gathered from the packages above, so the list of things to take away is in one place.

- [x] (PR 810) Every leader-facing line that points at the retired Sheet (People, Add someone, Roles,
      Switches, Events, Logs, the enquiry card, the Care tab), and the Roles page's "Before
      everyone can sign in" warnings that cannot be followed now. (AV leader 5, Admin 7)
- The "Away check" page and its Needs you row, once the two away stores are settled.
  (AV leader 5)
- The "Go to" grid on the phone home page. (AV member 9)
- Band from a Creative-only leader's destinations. (Creative 10)
- Live runs and Sunday recap from All leader pages while they are shelved. (AV leader 10)
- [x] (PR 810) Checklists' "Bring them in from the Sheet" button and its "From the Sheet" chips. First check
      whether any checklist still lives only in the old copy; bring those in once, then remove the
      button, the chips and the import path. (Consistency audit, 2026-12-11)
- [x] (PR 810) The "Rota sync" lamp in the top rail (`SyncState`) and on Overview (`SystemsStrip`): the hub
      is the rota master and there is no sync to report. Replace it with something true (when the
      rota last changed) or remove it. (Consistency audit, 2026-12-11)
- [x] (PR 810) "Draft to check" on help cards as volunteers see them. (AV member 12)
- [x] (PR 810) The "Any job" chip on every Help row. (Worship 11)
- [x] (PR 815) The band's "This week" tab and the second away screen, once merged.

## Keep as it is

Each report ends with a "What works" list. The ones more than one session named:

- The landing page for a volunteer: next Sunday, time, job and both answers on the first screen.
- The Needs you decision sheet and pane, and "Fill the next gap" with reasons beside each name.
- The shoot board and sheet, video review, and the brand kit.
- The band desk's six Sundays across, saving on pick.
- The public pages: every first screen says what it is, Team sign in is always in the corner,
  and "Edit this page" is one tap for an editor.
- Workspace switching: two taps, one place, and the frame holds on shared pages.
- Search: it finds leader pages, help cards and gear by plain words.

## What this audit did not cover

- Sunday morning itself: live mode is shelved, arrivals and the problem form are off locally,
  and the walk was on a Friday evening.
- Email and push: there is no mail sender locally, so no email was seen.
- The live hub: everything here is from a local copy with placeholder data. Items marked
  "check live" need confirming there.
- Picture and video uploads, planned publish, removing someone's access, and worship courses
  (not seeded locally).
- Dark theme and Large text were not walked; the automated checks cover those.

## Round 2 (2026-12-11)

A second walk covered what round 1 left out: flows that start outside the hub (emails, one-tap
links, calendar, share cards), Sunday morning played live on a special service, shared and booth
devices, people round 1 never played (pastor, church staff, youth social, a parent, someone
leaving, someone in all three teams), rare leader jobs, recovery, keyboard and Large text, and
hand-offs between teams. 64 jobs, 16 findings: [round2.md](round2.md). Each finding is
filed below under the package that should carry it; the ones that fit nowhere make package 9.

Into package 1 (let everyone in the door; the package itself is done in PR 794, so these are a follow-up):

- **Add** `clips.approve` to the pastor, and **Move** the clip OK to a page that only needs that
  capability, so the preacher can give the OK staff are told to wait for. Today staff and the
  pastor both get "Not open to you". (Round 2, 1)
- **Change** the Sunday page so a parent looking as their child can open the child's own
  Sundays (today "For leaders only"), and do not start the tour in the child's hub. (Round 2, 5)
- Check that youth social members now open Settings and My details (they bounced to `/welcome`
  before PR 794), and **Change** the chip to call the role "Youth social leader" on the chip as the menu does. (Round 2, 13)
- Decide (Nathan): how a church member on no team asks the media team for something. They
  cannot sign in, so the request form is out of reach. (Round 2, 10)

**Done** (PR 828 access and views, PR 831 to-do keys, 2026-12-12). The clip OK, the parent's view
of the child's Sundays and the youth role words are built, with what the packages left open:
worship documents in the Worship Lead group, "Ask the team" on the Creative cover picker, and
to-dos for people off the Roster (no migration: a Roster person's key is their rota name, so no
stored row changed). Not built: the two "Decide (Nathan)" items (the pastor's frame, and requests
from someone on no team).

Decided, check:

- Worship documents left the AV Plan Sundays tabs for an "Order of worship" destination in the
  Worship Lead group. Church staff keep it in their sidebar; AV leaders reach it from All leader
  pages or Needs you. The usual order editor stays an All content editor, reached by a "Usual
  order" button. The song log stays under Licensing.
- The Worship leader got `worship.manage` (add, move, archive and re-read files, plus the order
  alerts and the worship order chat room). `worship.desk` is new and only decides who gets the
  menu entry.
- The pastor's one write is the clip OK; the social desk gives the pastor no OK button.
- A parent sees the child's own days only, without worship documents or help cards.
- "Ask the team" lists the free Creative members and asks one at a time; no broadcast.
- Youth social members open Settings; My details stays closed to them (no menu offers it).
- Church staff, the pastor and the youth account hold no to-dos. A leader can give one to someone
  off the Roster only after they have signed in once.

Into package 3 (leader pages on a phone):

- **Change** the leader phone bar to wrap its labels in Large text, and fix the enquiry stage
  strip, news chips and "What happens" tip, which are cut or overlap there. (Round 2, 15)

Done (round 2 session A, 2026-12-12). Decided, check: on a phone the enquiries "What happens" info
button moved into the header's More menu, because its tip covered the words above it; list views
of up to four chips wrap at every size.

Into package 4 (Sunday morning):

- **Move** "Here at the booth" to the top of `/admin` on a service day, and keep Needs you to
  today's rows that morning. (Round 2, 6)
- **Change** the booth screen, while live run is shelved, to the order, who is on and who has
  arrived, without "waiting for a leader to call it". (Round 2, 6)
- **Change** the problem form and the gear fault form to pick today and today's service (by
  name, for a special service). (Round 2, 7)
- **Change** a special service to have its own order (or say it has none), never the regular
  Sunday's, and show an empty job as "Open" rather than "?". (Round 2, 11)
- **Change** the top rail to update with "I'm here". (Round 2, 15)
- **Add** a quiet "Started" state to the member's Sunday card and the booth screen once the service time passes; today nothing on any screen changes when the service begins. (Round 2, 6)

Done (round 2 session A, 2026-12-12). Decided, check:

- "That morning" runs from midnight until the day's last service is over.
- Needs you folds every row that is not today's, including ones where someone is waiting; the
  Later line says how many of those are waiting.
- The booth screen shows first names with "Here" or "Not yet" to anyone who may open it, only
  while arrivals are counted.
- The member's card keeps its red Live lamp for the usual services and adds the quiet "Started"
  only where it had no lamp (a special service).
- "Open" replaces "?" and "Someone needed" on chips, faces and the order page; longer text on
  `/go` and the worship tiles still says "Someone needed".
- A special service with no order offers "See Sunday's usual order"; This Sunday hides the usual
  order strip that day.
- After the last service, the problem and fault forms still pick that last one.

Not walked in a browser: a local signed-in server was not available in that session (the settings
file it needs was blocked). The booth screen was drawn on its own at six sizes; the rest rests on
tests and CI's walk.

Into package 5 (one week, across teams):

- **Add** a "Changed: ..." line on the AV order page from the words the worship leader gives on
  publish. (Round 2, 16)

Into Remove:

- [x] (PR 810) "Save to the Sheet" on Setup, and "Phone numbers stay in the Sheet" and "Saved to the Roster"
      in the Roster edit sheet. (Round 2, 2 and 14)

## 9. Arriving from outside, and leaving

**Done (2026-12-12, PRs 823 and 829).** Every member email's button opens the page that answers
it (a test walks each one), calendar entries link back with an optional evening-before reminder,
taking someone off the rota offers their jobs for cover, the long forms keep unsent words, Watch
has "Stream not working?", and the restore command is fixed. The Decide and Later lines below are
not built.

Decided, check: the swap ask opens Swap (not a one-tap answer); the reminder is 7 pm church time
the evening before, and Google Calendar ignores it; the Monday summary opens For you and the
year-end email Your year; the cover offer also shows for a future last Sunday; someone set Not on
rota gets no "your Sunday changed" email; only a Creative leader opens Photo and Video jobs;
standby, learning and band seats are not touched; drafts keep words only, for seven days.

Who it helps: everyone who opens the hub from an email or a calendar, and leaders when someone
steps back. Sized as one session; the backup runbook fix can ride along with any docs PR.

- **Add** a step to "Not on rota": list the person's future Sundays and offer to open them for
  cover, with a Needs you row each. Today they stay filled and Schedule says "All filled".
  Pattern: Jobber's deactivate dialog, which says upcoming work is unassigned and history kept.
  (Round 2, 2)
- **Change** every member email's button to the page that answers it: the swap ask to Swap (or a
  one-tap Yes or No, as the cover ask has), a rota change to that Sunday, open jobs to a real
  page instead of an anchor, kit due to a page the member can open. **Add** a test that each
  email button's path loads for the person it goes to. (Round 2, 3)
- **Add** a link and a one-line description to every calendar event, and an optional evening
  reminder set in Settings. (Round 2, 4)
- **Add** a local draft to the long free-text forms so a sign-in that runs out mid-form does not
  lose the words. (Round 2, 8)
- **Add** "Stream not working?" under the Watch player: three fixed choices, Turnstile first,
  rate limited, live window only, landing on the booth's fault list. Pattern: the playback
  report in Twitch and Tubi. (Round 2, 9)
- **Change** `docs/BACKUPS.md`: the restore command lost its `\r` (`$env:TEMP\restore-scratch`),
  and the last backup date is in Logs, System, not on `/admin`. (Round 2, 12)
- Decide (Nathan): whether Setup needs more than one swap date a year. (Round 2, 14)
- Later: Insights has no last year; add a year choice once there is a second year. (Round 2, 15)
