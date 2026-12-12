# Flow audit: the Worship team

Walked 2026-12-11 on a local fixture hub (placeholder people only), phone 375x812 and desktop 1440x900.
People: Jordan (seeded, on the Roster as an AV volunteer and in the band), Wren (band, off the Roster),
Ivy (choir, off the Roster), Lena (worship leader, off the Roster), Parker (pastor), and a signed-out
visitor on `/worship`. Screenshots are in `e2e-output/flow-audit/worship/`, named `<person>-<phone|desk>-<page>.jpg`.

## Verdict

1. For a band member on the Roster, the band pages themselves are good: My Sundays answers "when, with whom, yes or no" in two taps, and saying "I can't make it" tells the leader in one more.
2. For anyone off the Roster (most band and choir people, and the worship leader) the hub is half shut: a seated band member sees "No band Sundays yet", and nobody off the Roster can open their profile, notifications, calendar feed or install steps.
3. People in both AV and the band never see their band Sundays where they land (`/my`), in For you, or in "Coming up"; they have to switch workspace to find them.
4. The leader can build and fill a month quickly on the band desk, but the desk does not show who said yes or who dropped out, and a sign-up from the public page stops dead at "Joined" with no way on to the band or choir.
5. Three different things are called "the order" (the usual template, this week's planner files, the setlist), and the member's phone bar spends a slot on the template while their own band Sundays sit behind More.

## Every job

Clicks are taps or clicks from where the person lands after signing in to the job being done. Scroll is
how far down the thing was, in screen heights (0 = visible at once). Glance: clear / needs reading / lost.

| Job                                                                   | How often   | Clicks phone                                                   | Clicks desk                                    | Scroll                                                     | Glance               | Problem                                                                                                                 |
| --------------------------------------------------------------------- | ----------- | -------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Band member (Roster, band only): when am I playing next and with whom | Every visit | 0 to see, 1 for detail                                         | 0 / 1                                          | 0.3                                                        | clear                | none                                                                                                                    |
| Same, for someone in AV and the band (Jordan)                         | Every visit | 3 (More, Switch to Worship, row)                               | 2                                              | 0.3 after switching                                        | lost                 | Band Sundays absent from `/my`, For you and "Coming up"                                                                 |
| Same, band member off the Roster (Wren)                               | Every visit | impossible                                                     | impossible                                     | n/a                                                        | lost                 | Seated, but page says "No band Sundays yet"                                                                             |
| Say "I'll be there"                                                   | Weekly      | 2                                                              | 2                                              | 0.6                                                        | clear                | none                                                                                                                    |
| Say "I can't make it" and know what happens                           | Monthly     | 3 (row, can't, Tell the worship leader)                        | 3                                              | 0.6                                                        | clear                | none for the member; the leader side is the problem                                                                     |
| This Sunday's songs, keys, tempo                                      | Weekly      | 0 (Overview "The songs") or 4 via Band, More, Setlists         | 0 or 2                                         | 0.5                                                        | clear                | Two tabs ("This week", "Setlists") show nearly the same thing                                                           |
| Save my own key                                                       | Weekly      | 4                                                              | 2                                              | 0.5                                                        | needs reading        | Lives only on Setlists, not on This week                                                                                |
| Order of service for this Sunday                                      | Weekly      | 1 (Order)                                                      | 1                                              | 0                                                          | needs reading        | Opens "The usual order" template with AV cue tiles; this week's files are a card on Overview at 0.6 to 0.8              |
| Rehearsal time                                                        | Weekly      | 0 to 1 (seat row meta)                                         | 0 to 1                                         | 0.3                                                        | clear                | Not checked with a real rehearsal (none seeded)                                                                         |
| Mark Sundays I can't make                                             | Monthly     | 4 (More, Band, More, Me)                                       | 3                                              | 0.9 to 2.0                                                 | needs reading        | Below "How often" form; Roster people also have `/my/availability`, a second place for the same rows                    |
| Worship news                                                          | Weekly      | 2 (More, News)                                                 | 1                                              | 1.7 on Overview                                            | clear                | none                                                                                                                    |
| Chat                                                                  | Weekly      | 2                                                              | 1                                              | 0                                                          | clear                | none                                                                                                                    |
| Academy and guides for worship people                                 | Monthly     | 1                                                              | 1                                              | 0                                                          | needs reading        | Home says "You're up to date"; band and choir courses linked only from Band, Me                                         |
| My profile, instruments                                               | Once        | impossible off the Roster                                      | impossible                                     | n/a                                                        | lost                 | `/my/details` bounces to Overview; directory's "Set up my profile" is a dead link; no member page to say what they play |
| Notifications, calendar feed, install                                 | Once        | impossible off the Roster; Roster: 2 + scroll 0.9 / 2.2        | same                                           | 0.9 to 2.2                                                 | lost / needs reading | Settings closed to everyone off the Roster                                                                              |
| Choir: "can you sing this Sunday?"                                    | Weekly      | 5 (More, Band, More, This week, Yes)                           | 3                                              | 0.6                                                        | needs reading        | Under "Band", first view says "No band Sundays yet", asked against Contemporary services                                |
| Help when something goes wrong                                        | Rare        | 2                                                              | 1                                              | 0 to 2.1                                                   | clear                | "Any job" chip on every row adds noise                                                                                  |
| Leader: band desk at the start of the week                            | Weekly      | 1 (Lead)                                                       | 1 (Band rota)                                  | 0.5 to the first seat; "Band needs you" on Overview at 1.8 | clear                | Overview puts the booth crew above "Band needs you"                                                                     |
| Leader: build a month and fill seats                                  | Monthly     | 2 per seat, one Sunday at a time                               | 2 per seat, six Sundays across (three in view) | 0 to 1.7                                                   | clear                | none worth a finding; saves on pick                                                                                     |
| Leader: cover a drop-out                                              | Monthly     | 2 to learn of it (bell or For you), 1 to the desk              | same                                           | n/a                                                        | lost on the desk     | Desk still shows the person in the seat; no "can't make it" mark                                                        |
| Leader: add a band person and their instrument                        | Monthly     | 3 to add, then 3 more to set instrument (find row, Edit, pick) | same                                           | 0.3                                                        | needs reading        | Two steps; toast says "say what they play in their row"                                                                 |
| Leader: choir list                                                    | Monthly     | 5 (Lead, More, Choir, Add someone, pick and add)               | 4                                              | 0                                                          | clear                | none                                                                                                                    |
| Leader: public sign-up through to a member                            | Monthly     | 3 to find; then dead end at Joined                             | 2 then dead end                                | 0                                                          | needs reading        | Not on Overview or For you; no "add to band/choir" from the card; worship access is set in a third place                |
| Leader: usual order of service                                        | Yearly      | 3 (Hub settings, All content, Usual order)                     | 3                                              | 0                                                          | needs reading        | Under "Hub settings", heading "Sundays in the booth"                                                                    |
| Leader: this week's worship documents                                 | Weekly      | URL only                                                       | URL only                                       | 0                                                          | lost                 | Not in Lead nav or All leader pages; lights "Events"; no "Add a file"                                                   |
| Leader: songs used and licences                                       | Yearly      | impossible                                                     | impossible                                     | n/a                                                        | lost                 | 403 for the worship leader                                                                                              |
| Leader: worship news                                                  | Weekly      | 1 (Overview button)                                            | 1                                              | 0                                                          | clear                | Editor frames as "Hub settings"                                                                                         |
| Leader: edit worship guides                                           | Monthly     | 2 (More, Guides) or Overview link at 2.0                       | 1                                              | 0                                                          | clear                | none                                                                                                                    |
| Leader: review course questions                                       | Monthly     | 3 via All leader pages                                         | 2                                              | 0                                                          | clear                | none (empty locally)                                                                                                    |
| Leader: worship emails                                                | Monthly     | impossible                                                     | impossible                                     | n/a                                                        | lost                 | `/admin/emails` is 403; could not see where band emails are set                                                         |
| Pastor: land and see the church                                       | Weekly      | 0                                                              | 0                                              | 0                                                          | clear                | Phone bar is the worship leader's (Overview, Order, Academy, Lead)                                                      |
| Pastor: order of service                                              | Weekly      | 1 (Order)                                                      | 1                                              | 0                                                          | needs reading        | Template, not this week                                                                                                 |
| Pastor: series and Sunday prep                                        | Weekly      | impossible                                                     | impossible                                     | n/a                                                        | lost                 | `/my/series` bounces, `/admin/prep` is 403, though pastor has `prep.read`                                               |
| Visitor: find out about band and choir, send the form                 | Once        | 5 (Try a Sunday, pick, name, contact, Send it)                 | 5                                              | 0 (dialog)                                                 | clear                | none                                                                                                                    |

## Findings, worst first

### 1. A band member off the Roster never sees their own Sundays (Change)

- What happens now: Lena adds Wren from "Add someone who has signed in" and seats Wren on Sun, Dec 20, Electric guitar. Wren's Overview has no "Your next Sundays" card, Band, My Sundays says "No band Sundays yet", and Band, Me says "You are not on the band rota". Wren cannot say yes or no. Lena's desk shows Wren seated.
- Evidence: `wren-phone-worship_team_band.jpg`, `wren-phone-worship_team.jpg`, `lena-phone-band-dec20-seated.jpg`. The seat is stored as `guest:<sign-in id>`; the page asks for `bandWho(locals)` (`src/lib/server/band-route.ts:30`), which returns `locals.rota` first, and for someone off the Roster that is their name ("Wren", set in `viewer.ts:56`), so the key never matches. `/worship-team/band/__data.json` returns `seats: []`. No spec covers `bandWho` for a guest. The choir uses `personKey` directly and works (Ivy's answer reached Lena).
- Suggestion: Change `bandWho` to use `personKey(l)` for role `guest` before `l.rota`, and add a route-level test with a signed-in guest. Until then every off-Roster band member is shut out of the core job.

### 2. Off the Roster, worship people cannot reach profile, notifications, calendar or install (Change)

- What happens now: `/my/details`, `/my/settings` and `/my/availability` send Ivy and Wren back to Overview. The account menu has Appearance, Text size, Sounds, Tours, Feedback, Sign out, nothing else. The team directory still offers "Set up my profile" (`/my/details#profile`), which bounces.
- Evidence: `ivy-phone-my_details.jpg`, `ivy-phone-my_settings.jpg` (both show Overview), `ivy-phone-my_team.jpg`. The guest allow list in `src/routes/(team)/+layout.server.ts` lines 28 to 80 has no settings or details. Jordan, on the Roster, has Notifications at 0.9 and Calendar at 2.2 screens on `/my/settings`, and his feed includes band seats (`calendar-feed.ts:446`).
- Suggestion: Add settings (notifications, calendar feed, install), profile and away dates to the guest allow list for `worship.enter` holders, or give the Worship workspace its own Settings item. Remove the directory's profile link for anyone who cannot open it.

### 3. People in AV and the band never see the band where they land (Add)

- What happens now: Jordan lands on `/my`: the AV Sunday (Dec 24, Stream) is the hero, "Your next Sundays" lists only AV dates, For you's "Needs an answer" is a meeting and "Coming up" lists AV Sundays only. His band Sunday on Dec 13 ("To confirm") is visible only after More, Switch to Worship.
- Evidence: `jordan-phone-my.jpg`, `jordan-phone-my_for_you.jpg`, `jordan-phone-more-sheet_my.jpg`. Three taps on phone before he learns he is singing on Sunday.
- Suggestion: Add band seats to My Sundays' "Your next Sundays" (with the band colour and "Band" label) and to For you (a "To confirm" band seat is something that needs an answer), so a person on both teams sees every Sunday they serve in one list.

### 4. The band desk does not show yes, no or "can't make it" (Add)

- What happens now: Jordan says he can't make Sun, Dec 13 and presses "Tell the worship leader". Lena gets it in the bell and For you ("Band cover"), and on her own member page ("Waiting on you, Open the Schedule"). The Schedule she is sent to still shows "Jordan, Leads" in Lead vocal with no mark, "Nobody away", and the column header still says only "Short: leader". Jordan's yes for Dec 20 does not show either.
- Evidence: `lena-phone-desk-after-decline.jpg`, `lena-desk-desk-after-decline.jpg`, `lena-phone-for-you-after-decline.jpg`.
- Suggestion: Add a state beside each filled seat on the desk (confirmed, not answered, can't make it, using the lamp words from `semantics.ts`), count a "can't make it" as an open seat in "Short:", and have "Open the Schedule" land on that Sunday with the seat focused.

### 5. A public sign-up stops at "Joined" (Add, Merge)

- What happens now: the visitor sends the form in 5 taps and gets a clear thank-you. Lena does not see it on Overview or For you; she finds it only on Band, Sign-ups (phone: Lead, More, Sign-ups). Moving it to Joined leaves a card with contact details and nothing else. To make Rowan a choir member she must go to Your team (People) to add a worship role by email, wait for Rowan to sign in, then go to Band, Choir, Add someone. Choir sign-ups also sit on a board called "Band sign-ups".
- Evidence: `public-phone-try-sent.jpg`, `lena-phone-signups.jpg`, `lena-desk-signup-joined.jpg`, `lena-desk-admin_people_team.jpg`.
- Suggestion: Add a "Bring them in" action on a Joined card that gives the worship role (the Your team write) and, once they sign in, puts them on the band or choir they asked for. Add new sign-ups to Overview's "Band needs you" and to For you. Change the board name to "Sign-ups" (it holds the choir too).

### 6. The member phone bar spends a slot on the template and hides the band (Move)

- What happens now: the Worship phone bar is Overview, Order, Academy, More. Order opens "The usual order", the template. Band (My Sundays, the songs, rehearsals, Me) is the second item in More, and inside it the phone shows one tab plus another More, so Setlists or Me take 4 taps.
- Evidence: `wren-phone-more-sheet.jpg`, `jordan-phone-worship_team_band.jpg`, `jordan-phone-worship_team_order.jpg`.
- Suggestion: Move Band into the bar in place of Order, and reach the order from Overview's header button (already there) and from each band Sunday.

### 7. "The order" means three things, and the weekly files page is hidden (Change, Move)

- What happens now: the Order tab is "The usual order", a template drawn as AV cue tiles ("Cue for Sound" on every item, the booth crew's names on desktop). This week's planner files are a card on Overview at 0.6 to 0.8 ("not here yet"). The setlist is a third place. For the leader, the files page `/admin/worship` is in no Lead menu and not in All leader pages, opens with a back link to Events and lights Events, and has no "Add a file", although the planner emails the worship leaders (REFERENCE "Worship documents"). The usual order is edited under Hub settings, All content, "Sundays in the booth".
- Evidence: `jordan-phone-worship_team_order.jpg`, `lena-desk-admin_worship.jpg`, `lena-desk-admin_content.jpg`. `admin-nav.ts:345` gives the page `cap: 'staff.overview'`, `teams: ['av']`.
- Suggestion: Change the member Order page title to "This Sunday's order" once files exist (the code already switches the Overview button) and hide the AV cue marks for worship people. Move Worship documents into the worship Lead group, with "Add a file" for `worship:lead`, and move the usual order editor link there too.

### 8. "This week" and "Setlists" are near copies, and the choir is filed under Band (Merge, Change)

- What happens now: both tabs list the next Sundays with the songs and "I've learned the set"; only Setlists lets you save your key, only This week shows the series and call time. The choir's only question, "Can you sing with the choir this Sunday?", lives on This week, behind Band whose first view tells Ivy "No band Sundays yet". It is asked under "Sun, Dec 13, Contemporary" while the public page says the choir sings in the Traditional service. Ivy's Overview never mentions the choir, though its card label reads "Your band or choir Sundays".
- Evidence: `jordan-phone-worship_team_band_practice.jpg`, `jordan-phone-worship_team_band_sets.jpg`, `ivy-phone-worship_team_band.jpg`, `ivy-phone-choir-answered.jpg`, `public-phone-worship.jpg`.
- Suggestion: Merge This week into Setlists (one page per Sunday: series, call, songs with key and my key, learned). Add a "Choir this Sunday: Yes, I can / I can't" card to Overview for choir members, and label it with the service the choir actually sings.

### 9. The leader's most important block is under the booth crew (Move)

- What happens now: on phone, Lena's Overview shows This Sunday, the band, documents, the whole Media booth crew for both services, then "Band needs you" at 1.8 screens. On desktop it is in the right rail at 0.2 and fine.
- Evidence: `lena-phone-worship_team.jpg`.
- Suggestion: Move "Band needs you" (open seats, drop-outs, new sign-ups) to the top of the phone column for a worship leader.

### 10. The pastor lands in the worship leader's frame (Change)

- What happens now: Parker lands on Church overview, which is clear and read only. The phone bar underneath is Worship's: Overview (the worship team page, not the church overview), Order, Academy and Lead, which opens the band desk. Nothing in the bar is lit. On desktop the Lead group starts with Band rota. Series and prep are shut (`/my/series` bounces to Church overview, `/admin/prep` 403) although `prep.read` includes pastor.
- Evidence: `parker-phone-admin_staff.jpg`, `parker-phone-my_series.jpg`, `parker-desk-admin_prep.jpg`.
- Suggestion: Change the pastor's frame to a hub frame whose first item is Church overview, with This Sunday's order and the series calendar beside it; add `/my/series` to the guest allow list for `prep.read`.

### 11. Smaller things (Change)

- Adding a band person then setting their instrument is two separate trips (sheet closes, find the row, Edit). Open the instrument sheet straight after "Add to the band". (`lena-phone-people-add.jpg`)
- A band member has no way to say what they play or are learning; only the leader can (Me has How often, Which services, Anything else). Add a read-only "What I play" list on Me with "Tell the leader" for changes.
- The 403 and 404 pages offer "Back to your Sundays" (`/my`) to people who have no `/my`, which loops to Overview. (`lena-desk-admin_songs.jpg`)
- The worship leader's "Team health" item opens chat oversight (`/admin/chat`); All leader pages calls it Chat. Use one word.
- Help lists "Any job" on all 14 rows. (`ivy-phone-worship_team_help.jpg`)
- Songs used (CCLI) and licences are coordinator and admin only, so the person who picks the songs cannot see what was reported. Worth a decision, not necessarily a change.

## What works, keep it

- Band, My Sundays for a Roster member: date, part, call time, who else is on, and two big buttons; "I can't make it" says plainly what happens next ("Nobody else is marked for Lead vocal yet. The worship leader will still be told.").
- The band desk on desktop: six Sundays across, a pick list that says "Leads / Plays / not marked for this / Already on this service", saves on pick, short-band warnings in plain words.
- The phone desk's one-Sunday-at-a-time view with Earlier and Later.
- The choir list: one sheet, one pick, and per-Sunday "Can sing / Can't / not answered" counts that update as people answer.
- The public `/worship` page and its form: "Try a Sunday" opens the form at once, the choices are written as instruments people recognise, and the thank-you says who will get in touch.
- Church overview for the pastor: read only and says so in the first line.
- For you carries the band cover request to the leader the moment a member drops out.

## What I could not reach, and why

- A band-only member on the Roster: none is seeded (Jordan is also AV). The Overview I describe for "band only" is Jordan's Worship Overview after switching.
- Sunday morning itself (live screens, the leader's day-of view): the walk was on a Friday evening and I did not change the clock.
- Rehearsals and setlists with real content: none seeded beyond one placeholder song.
- Worship courses (Band 101, Choir 101): linked from Band, Me but not seeded locally (404), so course flow and review are unjudged.
- Worship emails and band phone notices: no mail sender locally and `/admin/emails` is closed to the worship leader.
- Whether the leader's edit to the usual order reaches the AV console page live: I opened the editor but did not publish a change, to keep the shared database tidy.
- Note for the parent session: another session (signed in as Pat) put a "Quinn" on the AV Roster while I was using quinn@example.com as an off-Roster band member, so I moved to `wren.worship@` and friends. Bare first names (riley, casey, morgan, quinn) are Roster people; see the shared notes file `worship-people.md`. Jordan is still seated as Lead vocal on Sun, Dec 20 (my row) with no answer; his Dec 13 answer was put back to "not answered".
