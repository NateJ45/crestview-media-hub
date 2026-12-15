# Chat, next: settings, rooms, the Hub bot and AI

Status: agreed with Nathan on 2026-12-05 ("All rooms + bot + AI"). Builds A1, A2 and B are built; build C (sections 2, 2b, 2c, the C items of 4 and most of 7) is built behind `chatHubRooms` (docs/REFERENCE.md "Build C"); build E (2026-12-06, docs/REFERENCE.md "Build E") finished search filters and jump to date, file names in search, the posters, the crew status line, shortcut prefill and canvases. It
follows `docs/CHAT-PLAN.md` (steps 1 to 6 built, DMs, presence and voice in progress) and keeps
every rule there unless this file says otherwise.

## Build order

1. **Settings, message bar and picker** (after DMs and voice merge, because all three touch the
   same components).
2. **Rooms that make themselves**, plus the Hub bot's lines and commands.
3. **AI**, behind its own switch.

Each step ships as one PR, behind a hub setting where it adds something new, with a tour and docs.

## 1. Settings, message bar and picker

- **Chat settings**: a full-screen menu opened from the cog on the user panel, with a left nav and
  grouped rows on the right. It is an original look on hub tokens, never a copy.
  - Everyone: My profile (linked to the team directory), Privacy and DMs (Invisible, who can
    message me), Notifications (per room: everything, mentions only or muted; quiet hours),
    Appearance (cozy or compact messages, text size, avatars, 12 or 24 hour time), Accessibility
    (GIF autoplay, reduced motion, spacing), Voice (the voice agent's section), Keybinds.
  - Leaders: Overview (room name and topic), Rooms (list, reorder, archive), Emoji, GIF shelf,
    Moderation (reports, hidden messages, a link to oversight), Voice cap. This replaces the long
    "Rooms and shelf" page, which then redirects.
  - Per-person choices are stored in D1, never localStorage, except device-bound ones (mic id).
- **Message bar**: one rounded bar, with + (picture) on the left and GIF, Shelf, Emoji and
  Commands on the right. The placeholder reads "Message #room".
- **Picker**: one popover anchored above the bar, with tabs GIFs, Shelf and Emoji and one search box.
  - With no words typed, the GIFs tab shows category tiles: Favourites, Trending, and quick words
    (thank you, amen, yes, nice work, good morning, oops). Tiles are playing GIFs with a dark label,
    and the label stays readable at AA contrast.
  - Favourites: a star on any GIF, stored per person in D1.
  - On phones the popover becomes a sheet.

### 1b. Notifications (Nathan, 2026-12-05: "all kinds of phone and desktop notifications", hooked into

the hub's notifications and home)

Part of step 1, through the existing model only (`FOR_YOU_SOURCES`, `KIND_META`, `push-rules.ts`,
`sendPush`, `app-badge.ts`, the one-overlay rule). Quiet hours, the daily push cap and their tests stay.

- **Levels per room and per DM**: All messages, Mentions and replies (the default for team rooms),
  or Nothing; Mute for 1 hour, 8 hours, until tomorrow or until I turn it back on. DMs default to
  every message. Stored in D1 per person (`chat_prefs`), set from the room header and from Settings,
  Notifications.
- **What counts**: @first-name mentions (built), replies to your message, new DM messages, a leader's
  announcement, and for leaders: reports and Ask the leaders. No @everyone for volunteers; leaders'
  announcements are the only "everyone" line, capped per day.
- **Phone and desktop push**: the same web push (installed app on phones, the browser on desktop).
  The words name the place only ("New message in AV", "New direct message", "Announcement in
  #announcements"), never the sender or the message text, per `push-rules.ts`. One push per room
  per few minutes (grouped), never during a live run unless it is a mention in that Sunday's crew room.
- **In the hub**: an in-app toast with the sender's first name and the first words when a message for
  you lands while you are elsewhere in the hub (claims a place in `overlays`, never over a moment or
  tour), the Chat nav badge, the tab title count and the app icon badge. Sounds stay off by default
  (a switch in Settings).
- **Bell and For you**: kinds `chat-mention` (built), `chat-reply`, `chat-dm`, `chat-announcement`;
  leaders also `chat-report`. Read in chat clears them.
- **Home**: a Chat module (`src/lib/home`) with unread mentions, replies and DMs as counts and links,
  and the latest pinned announcement; it returns null when there is nothing. Leaders' Needs you rows
  for reports and Ask the leaders. A leader's "Mark as announcement" on a message adds it to
  `#announcements`, the home card and For you for everyone who can read that room.
- **Never**: message text in a push, a person's DMs visible to anyone else, an under-18 in a DM,
  or a notice for a room the person can no longer open (`accessForRoom` re-checked when shown).

### 1c. Roles, levels and badges on people (Nathan, 2026-12-05)

Like Discord's profile and member list, from what the hub already knows (read live, never copied):

- **Role chips**: team and leader ("AV leader", "Creative lead"), the jobs the person does from the
  Training tab (Trained filled, Learning outlined with the word "Learning"), and "New" for a
  newcomer's first weeks (`first-sunday` / newcomer path). Shown on the profile card and the member
  list; a message line carries one chip (the top role).
- **Name colour**: the top role's job or team colour token (never red or green; AA in both themes).
  Order: leader, then first trained job in `SERVICE_SLOT_KEYS` order, then team.
- **Academy** (withdrawn 2026-12-14 by the calmer hub: chat shows no level, XP or badges): level and XP (from `server/xp.ts`, derived, never stored), earned badges (all of
  them, on the profile card; up to three on the member card, newest first). Nathan chose
  "Everything, for everyone", which replaces the own-numbers-only rule for chat profiles only (see
  docs/FEATURE-RULES.md "Game layer"). Still never: a leaderboard, sorting people by XP, a "not yet" badge on
  someone else, lost XP, or red. Worship-only and guest people show what they have (worship courses).
- Profile data goes through the existing directory cut (`teamPhotoAllowed`, hidden profiles), and only
  for people the viewer already sees in a room (`accessForRoom`).

### 1d. Files and link previews (Nathan, 2026-12-05)

Built in build A2 (2026-12-06) with polls, event cards and voice messages (REFERENCE.md "Files, link previews, polls, event cards and voice messages"). Not done: file names in search, and the Permissions-Policy fullscreen list (the players get fullscreen through `allow`; a list would take it from the Watch page).

- **Files**: up to 10 attachments a message (pictures as a mosaic), from the + sheet, drag and drop or
  paste. Documents (PDF, Word, Excel, PowerPoint, text, CSV), audio (MP3, M4A, WAV), video (MP4,
  MOV), pictures (JPEG, PNG, WebP, HEIC turned into JPEG) and ZIP; 50 MB a file, a daily total per
  person. Program and script files (exe, msi, bat, cmd, ps1, js, vbs, apk, dmg, html, svg and the
  like) are refused by extension AND by sniffed type. There is no virus scanning on Workers, so every
  non-picture is served as a download (`Content-Disposition: attachment`, `nosniff`, sandboxed);
  pictures, audio, video and PDF also play or open inline.
- R2 `chat/files/`, table `chat_files`, one writer (`server/chat.ts`). Pictures and video lose
  location first (`stripLocation`, the same paths as the library). Served only by the chat file
  route through `accessForRoom` (hidden or taken down: `chat.oversee` only), never public, never
  saved offline. File names are cleaned (never paths) and searchable inside the room's own
  audience. Archive, never delete; leaders see storage used in leader settings. "Add to the
  library" stays the draft path (release rules unchanged).
- **Link previews**: a card under a message (site name, title, a short description, a thumbnail) for
  https links. Fetched once by the Worker when the message is sent (never on a page GET, short
  timeout, size cap, https only, no redirects to non-https, no cookies sent), stored by URL in D1,
  thumbnail copied into R2 and served from the hub so the CSP `img-src` does not grow. The writer
  can remove the preview from their message. YouTube and Vimeo show the thumbnail and open the link
  (no embedded player unless Nathan asks, since that needs a `frame-src` line). Hub links
  (`/my/...`) preview from the hub's own data only for places the reader can open. Never a preview
  for a link the safe-link rules refuse.

### 1e. Browser permissions and outside players (Nathan, 2026-12-05: "add all security permissions")

Nathan approved the permissions these features need, added only where a feature uses them:

- **CSP**: YouTube and Vimeo players inline in chat link previews (`frame-src` already has
  YouTube; add `https://player.vimeo.com`; thumbnails `https://i.vimeocdn.com` in `img-src` only if
  not copied to R2). Still never `unsafe-inline` or `unsafe-eval` in `script-src`.
- **Permissions-Policy header** (none is sent today) from `securityHeaders`: `microphone=(self)`
  (voice), `camera=(self)` (the + sheet's camera tile), `fullscreen=(self "https://www.youtube-nocookie.com" "https://player.vimeo.com")`,
  `clipboard-write=(self)`, `screen-wake-lock=(self)` (live run), `autoplay=(self)` and everything
  else off (`geolocation=()`, `payment=()`, `usb=()`, `interest-cohort=()` and the rest).
- Prompts are asked only on a press that needs them (Turn on notifications, Join voice, Camera), with
  a plain sentence first and a calm fallback if refused; never on page load.

## 2. Rooms that make themselves

Rooms come from what the hub already knows, never from lists kept by hand. Each has a resolver and
one case in `accessForRoom`, and readers follow the subject's own check.

| Category  | Rooms                                                           | Who reads                                         | What appears                                                                         |
| --------- | --------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Info      | `#announcements`                                                | everyone in chat                                  | leaders post; Team news items arrive as lines                                        |
| Info      | `#how-we-work`                                                  | everyone                                          | pinned guide links, panic cards                                                      |
| Info      | `#help-desk`                                                    | everyone                                          | questions; "Something's wrong?" reports land as lines (no reporter name to the team) |
| Sunday    | crew rooms (built)                                              | crew plus leaders                                 | open jobs (built)                                                                    |
| Sunday    | `#cover-and-swaps`                                              | `team.enter`                                      | open jobs with "I can do this", swaps, "back after all"; never who dropped out       |
| Sunday    | `#booth-comms` voice                                            | the crew                                          | voice room per service during the live run (voice switch)                            |
| Projects  | one room per event                                              | that event's crew plus managers                   | made from `events`; drafts never                                                     |
| Projects  | `#shoot-board`                                                  | `shoots.read`                                     | new shoot, claimed, uploaded as lines (first names)                                  |
| Projects  | `#social-desk`                                                  | `social.read`                                     | cards moving to Ready or Posted (never the youth account)                            |
| Projects  | `#worship-order`                                                | `worship.manage` plus AV leaders                  | "The order of worship is in"                                                         |
| Teams     | sub-rooms per job (`#camera`, `#sound`, `#stream`, `#photo`...) | people trained or learning that job, plus leaders | made from the jobs list                                                              |
| Learning  | `#academy`                                                      | everyone                                          | questions; new guides and lessons as lines; opt-in "quiz me"                         |
| Kit       | `#gear-and-faults`                                              | `gear.read`                                       | fault reported or fixed, upkeep due, kit bag out or back                             |
| Kit       | `#wishlist`                                                     | `gear.read`                                       | new wishes                                                                           |
| Newcomers | `#first-sunday` per new person                                  | the newcomer, their buddy, a leader               | open for their first two weeks                                                       |
| Social    | `#wins`, `#off-topic`, `#pets`, `#media-inspo`                  | everyone                                          | team-made, leaders may archive                                                       |

Lines are posted by the system (author `hub`), drawn as calm rows, never pushed, and never name a
person who did not choose to be named. Each line kind can be switched off in leader settings.

## 2b. The Hub bot (no AI)

Slash commands from the message bar's Commands button, or by typing `/`:

- `/whos-on`: this Sunday's crew for the room's service (first names; crew rooms only).
- `/cover` and `/away`: open the existing flows (never fill or write anything themselves).
- `/checklist`: opens your job's checklist.
- `/gear <words>`: finds an item and where it lives (`gear.read`).
- `/poll <question> | <choice> | <choice>`: one vote each, results as counts and first names.
- `/remind me <when> <words>`: a reminder line that only you see, from the 5-minute pull.

Every command re-checks the capability of the flow it opens. Replies are shown only to the person
asking unless the command is meant to post (polls).

## 3. AI (Claude, behind hub setting `chatAi`, off)

Use the existing Worker secret `ANTHROPIC_API_KEY`: Haiku for quick answers, Sonnet for summaries
(latest model ids at build time). All calls are server-side only.

- **@Hub, ask anything**: answers only from hub knowledge (published guides, checklists, panic
  cards, the gear list without private notes, the usual order, glossary), with links to its
  sources. It never reads people data, the rota, away dates, contacts or enquiries.
- **Catch me up**: a summary of unread messages in a room the person can read, shown only to them
  and never stored or posted.
- **Thread into a guide**: a leader turns a solved thread into a draft guide (`saveDraft` only,
  never published by AI).
- **Help mid-Sunday**: in a crew room, a message that matches a panic card ("projector is blank")
  offers that card's steps. Matching is done in code first; AI is used only to pick between cards.
- **Brief helper**: drafts a shot list or crew brief from an event or shoot's own details, for a
  leader to edit.

Guardrails (Nathan's rules apply first):

- AI runs only when a person asks. It never reads rooms by itself and never posts as a person;
  replies are marked "From Hub (AI), check it".
- Never in DMs. Never under-18 data (they are out of chat while `chatMinors` is off; if that
  changes, AI stays out of any room a minor can read). Never contacts, away dates, guardian details,
  or enquiry contents.
- No AI captions on the social desk (existing rule).
- A daily cost cap and a per-person daily limit; nothing logged except counts.
- The prompt and output are never stored, except a draft guide the leader chose to make.

## 2c. Hub announcements (the bot's lines)

Nathan, 2026-12-05: the bot should announce things the hub does, for example when worship
documents are processed and ready to look at. Each is a calm line posted by `hub`, with a link to
the screen, in the room whose readers may already see that thing. It is never pushed unless that
kind already pushes. Leaders can switch each kind on or off in leader settings.

| When                                                         | Line (example)                                                     | Room                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------ |
| A worship document is imported and read                      | "This Sunday's 9:30 order is ready to look at" (link to the order) | `#worship-order`, that service's crew room |
| An order was read by AI                                      | "...read by AI, check it"                                          | same                                       |
| The order is marked "Looks right"                            | "The 11:00 order has been checked"                                 | same                                       |
| A Planning Center plan updates the order                     | "The 9:30 order changed"                                           | same                                       |
| A guide or lesson is published                               | "New guide: Resetting the stream"                                  | `#academy`                                 |
| A checklist changes                                          | "The Camera checklist was updated"                                 | that job's sub-room                        |
| The schedule changes for a Sunday (from the pull)            | "Next month's rota is in"                                          | `#announcements`                           |
| The Sunday recap is made                                     | "Sunday's recap is ready"                                          | crew rooms                                 |
| A live run starts or ends                                    | "Live: 9:30 has started"                                           | that crew room                             |
| Photos from a shoot are uploaded                             | "Photos from the Christmas shoot are in"                           | `#shoot-board`                             |
| New pictures are ready in the library                        | "12 new pictures are ready"                                        | `#media-inspo` (Creative)                  |
| A sermon or stream goes live (Subsplash or YouTube, when on) | "Sunday's sermon is up"                                            | `#announcements`                           |
| An event is published                                        | "New event: Carol service"                                         | `#announcements` or the event's team room  |
| A fault is fixed                                             | "The left speaker fault is fixed"                                  | `#gear-and-faults`                         |
| Upkeep is due                                                | "Battery check is due this week"                                   | `#gear-and-faults`                         |
| Rota sync has failed for an hour                             | "The rota has not synced for an hour"                              | Leaders                                    |
| A new enquiry arrives                                        | "Someone asked about joining" (no name or contact)                 | Leaders                                    |

Rules: lines come only from the place that already does the work (the import, the pull, the
publish action), through one helper in `server/chat.ts` (`postHubLine`). Each line is posted once
per thing, by a guarded insert keyed on the thing's id and version. It never names a person who did
not choose to be named, never carries contacts, away dates or under-18 details, and never runs on a
page GET.

## 4. Chat extras (research, 2026-12-05)

From a sourced pass over Discord, Slack, Teams, WhatsApp, Telegram, GroupMe, BAND and Planning
Center, plus Mobbin patterns (the notes, links and screens are in the vault research note for the
media hub chat). Each lands with the build it belongs to.

- **With build A (bar, picker, files)**: polls from the + sheet (closing time from an hour to a
  week, results hidden until it closes if the maker chooses, "suggest an option", counts and first
  names, a poll list in the room); event cards with Yes, Maybe and No that use the existing event
  and shoot paths (never a second way to fill a place); alt text prompt on pictures (never written
  by AI); "tap to show" spoilers; formatting (bold, italic, quote, code, as Svelte elements); drafts
  per room in D1; voice messages with a Whisper transcript on request ("may be wrong", audio kept
  only with the message, none in DMs).
- **With build B (notifications, profiles)**: unread divider, jump to first unread and mark all
  read; a Highlights level beside All, Mentions and Nothing; saved messages (own only, re-checked
  with `accessForRoom` when shown); custom status in the person's own words (never away dates);
  mute a person for yourself (leaders still see everything, reports unchanged); a Monday "what you
  missed" digest of counts and pins for followed rooms (no AI).
- **With build C (rooms, bot)**: welcome and rules card on first entry (`first_run` style, "I've
  read this" kept per person); an "Ask the team" forum room with tags (Camera, Sound, Stream...) and
  an Answered mark a leader or the asker sets; scheduled send for leaders (posted by the pull);
  slow mode and "leaders only post" per room; freeze a room; a room keeps working when its maker
  leaves (a leader inherits it); bulk leave quiet rooms; search filters (from, in, has file, has
  link, date) and jump to date, always through `visibleUnit`; edit with an "edited" mark (old text
  kept for `chat.oversee`); forward or quote only into rooms the person can open; the pack-down
  handoff note (left on, put away, still broken; can file a gear fault); a read-only stream status
  card in crew rooms from the booth bridge.
- **Spotty Wi-Fi**: unsent messages wait in memory and retry; a low data mode loads pictures on tap.

Left out on purpose: streaks, leaderboards, paid cosmetics, AI screening of members or messages,
disappearing messages (nothing is deleted), read receipts and typing for under-18s, public or QR
joins, live location, translation.

Safeguarding, before `chatMinors` is ever turned on (Nathan decides then): two adults in any chat
with an under-18 (closed if it drops to one), under-18s cannot start DMs, an evening cut-off for
under-18s, a leader-edited word alert (counts and message ids to leaders, never a block) and a
leader export of a room for a stated period, audited. This follows Planning Center's teen model
and UK (thirtyone:eight, Church of England) and US church guidance; adults-only DMs today is
stricter than all of them.

## 5. Make people want to open the hub (after the chat builds)

One build, hub wide, inside the game and home rules (own numbers outside chat profiles, no streaks,
guilt, countdowns or red, Celebrations off silences moments):

- A Sunday Today card that changes with `homePhase` (before: your job and room; after: "here's how
  it went"), and a "what changed since you last looked" card (titles and counts).
- "Your month" and "your year" recaps in story form, own numbers, made at read time.
- Impact lines: team totals from the stream report and "your photo was used" for `isPublicReady`
  pictures placed on a public page, poster or post.
- Kudos on work (a finished shoot, an uploaded batch, a clean Sunday run): "Nice work" with a first
  name facepile on the thing, never a count per person.
- Leaders' thanks shown on the receiver's own home (still private to them and leaders).
- First-time moments (first Sunday in a job, first live run, first shoot), team photo of the week
  (`isPublicReady`, no names), seasonal looks (tokens, AA, reduced motion), team crests and team
  stories written by leaders, profile banners and accent colours from the palette.
- Ctrl+K "go to anything" (only what the person can open), an installed-app "My next job" shortcut,
  a weekly sound desk puzzle and "just for fun" drill modes.
- A behind-the-scenes strip only from a separate set Nathan approves (the job photo rule stays).

## 6. Faith, automatically (Nathan, 2026-12-05)

Nathan wants it to happen by itself: nobody writes anything and no AI writes devotional content.
Part of the build in section 5, since both use the home dashboard.

- **Scripture is the NIV** through the existing API.Bible link (`server/bible-api.ts`, Worker secret
  `BIBLE_API_KEY`, set): fetched only by the pull, kept at most 30 days in `verse_cache`, one FUMS
  view per view, the Biblica notice beside it. Longer passages (readings, reading-plan chapters) go
  through the same rules and the same `MAX_TEXT`-style limits per piece; when the API is down, the
  reference and a "read it in your Bible" line show, never another translation.
- **Daily devotional**: Spurgeon's _Morning and Evening_ (public domain), the day's morning reading
  on home and in the Academy, imported once into `documents` (kind `devotional`) by a script from a
  public-domain source text kept outside the repo; Scripture it quotes stays as Spurgeon printed it.
- **Reading together**: the M'Cheyne plan (public domain), today's chapters on home in the NIV,
  opt-in per person, no streaks, no "you missed a day".
- **Crew prayer**: from Matthew Henry's _A Method for Prayer_ (1710, public domain, a Presbyterian
  minister), alternating with the collect of the week from the Book of Common Prayer, on the Sunday
  Today card before the service and on the booth TV.
- **Daily Office from the Book of Common Prayer** (Nathan, 2026-12-05: Anglican prayer is welcome
  too). The 1979 Episcopal BCP is not under copyright, so its texts can be shown in full: Morning
  Prayer, Noonday Prayer, Evening Prayer and Compline (Rite Two), the Daily Devotions for
  Individuals and Families, the collects and its own Psalter. Home offers the office for the time
  of day by the church clock (Morning until noon, Noonday, Evening from late afternoon, Compline
  late), opt-in and never a nag; a full-screen reading view with large type and the day's psalms and
  Daily Office lectionary readings (Scripture in the NIV through API.Bible; the BCP Psalter for the
  psalms). Imported once into `documents` by a script from a public-domain source kept outside the
  repo. The seasons and the collect of the week follow the same church-year code.
- **Reformed and Presbyterian** (Nathan, 2026-12-05: PC(USA) on paper, closer to ECO and EPC in
  doctrine and practice, so the Westminster Standards lead; every text below is public domain and
  sits in the PC(USA) Book of Confessions and the ECO and EPC standards alike):
  - The Westminster Shorter Catechism, one question and answer a week on home and in #devotions
    (107 questions, about two years round), with its proof texts in the NIV.
  - The Heidelberg Catechism's Lord's Day for the week (52, made for weekly use; Schaff's public
    domain translation) as an opt-in second line.
  - A creed of the month (Apostles', Nicene) for the crew to know by heart, and on Reformation Sunday
    and 31 October a line from the Westminster Confession.
  - The Academy's "Why we serve" reading links worship tech to Westminster Confession chapter 21
    (religious worship) and Shorter Catechism Q1, quoting only those public domain texts.
  - Never denominational politics, never ECO's or EPC's own copyrighted documents (link only),
    never the PC(USA) Book of Common Worship (copyright).
- **Church year**: Advent, Christmas, Epiphany, Lent, Holy Week, Easter and Pentecost worked out in
  code (Easter by the Gregorian computus), a line on home and the seasonal look from section 5.
- **This Sunday's readings**: references from the order of worship and the sermon series shown in
  full (NIV) on This Sunday for the slide and caption crew.
- **Serving anniversaries**: the milestone moment carries a fixed Scripture blessing (NIV).
- **#devotions**: the day's reading posted once a day as a calm Hub line (`postHubLine`), never
  pushed; people may reply. **#prayer** is an ordinary room (nothing automatic): requests are never
  pushed with their words, never searched outside the room, never sent to any model; an asker may
  send a request to leaders only.
- Never store song lyrics (licensing rule unchanged). Public-domain texts live in D1 documents, not
  in the repo; tests use placeholder readings.

## 7. Slack-style tools and integrations (Nathan, 2026-12-05: "do all")

Build E, after the AI build. Every outside service is off until its secret and its hub switch are
on, fetched only from the pull or a verified webhook (never a page GET), and posts calm `hub` lines
through `postHubLine` into rooms whose readers may already see that thing.

**Slack-style tools**

- **Incoming webhooks**: a leader makes a private link per room (`chat_hooks`: a salted token shown
  once, never stored in clear), so Zapier, Make, Planning Center webhooks or a monitor can post
  plain-text lines. The token is checked before any D1 write; rate limited; links and words go
  through `cleanBody`/`safeHref`; revoke in one click; audited by id.
- **Workflows** (no code, leaders): a trigger (someone joins a team, a weekday and time, a hub event
  such as an order coming in) and an action (post a line or a checklist reminder in a room). Stored
  as data, run by the pull, never emailing or pushing beyond the existing kinds.
- **Message shortcuts**: on any message, Make a to-do (`todos`), Report a fault (`faults`), Make a
  guide draft (`saveDraft`), Add to the shoot board (`createShoot`): each opens the existing flow
  with the words filled in and re-checks its capability.
- **Group mentions**: `@camera`, `@sound`, `@stream`, `@photo`, `@video`, `@this-sunday-crew`,
  `@leaders`, worked out from the Training tab and the mirror at send time, only reaching people the
  room's door lets in.
- **Room bookmarks**: a strip of pinned links under the header (checklist, the order, the stream
  link, panic cards), leaders add or reorder.
- **Canvases and lists**: a room's pinned page is a view of a guide or the run sheet, and a list is a
  view of to-dos; no new store.
- **Sunday status**: "On Camera 2 at 11:00" shown automatically while on duty (from the mirror),
  then cleared; the person's own status wins.
- **Meet someone**: an opt-in monthly pairing with someone on another team (a DM opened for both,
  adults only), never a reminder after "Not now".

**Church and other integrations**

- **Planning Center**: plan changes as lines (2c), plan times and order inside crew rooms, a
  Planning Center decline opens the hub's cover flow (never fills a slot), room bookings from
  Calendar on event rooms, Check-ins attendance as counts in the recap. Never People data, notes or
  giving.
- **Subsplash**: sermon up, live now and app notification sent, once the API documents are read
  (no guessing endpoints).
- **ProPresenter** (booth bridge): "Sunday's playlist is loaded", the playlist checked against the
  order of worship (differences named in the crew room), the current presentation title (never
  lyrics or slide text). **Stage message from chat** (Nathan approved, the bridge's one write): a
  leader or the live run's caller sends short plain text to the stage display from the crew room or
  the live sheet, behind its own switch, through the sidecar and bridge with the same signed shape,
  audited by id, with a Clear button; nothing else on the booth is ever changed.
- **OBS and the X32**: stream health in crew rooms; leader alerts for "recording stopped" or "stream
  key changed".
- **YouTube**: live started, peak viewers, replay ready, from the stream report's source.
- **Bible references**: a reference typed in a message ("John 3:16") shows an NIV card through
  API.Bible under its caching and FUMS rules.
- **Song usage**: a monthly "songs used" summary from `song_uses` (a reminder only, never CCLI).
- **Canva**: brand template links preview with their thumbnail on the social desk.
- **Weather**: an Open-Meteo forecast line (free, no key) on outdoor event rooms the day before.
- **Monitoring**: the church website and stream page checked from the pull; "down" lines in
  Leaders only.

Never: posting to Facebook or Instagram, giving data, syncing Planning Center People, sending email,
or controlling booth equipment beyond the stage message.
