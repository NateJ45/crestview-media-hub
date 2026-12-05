# Chat plan: team rooms and threads in the hub

Status: draft for Nathan (2026-12-04). Step 1 built 2026-12-04 (tables, capabilities, switches, signed socket ticket, threads on shoots and events), behind `teamChat`, off. Step 2 built 2026-12-04 (team rooms, Leaders and custom rooms, the Chat place, threads, mentions, pins, reactions, the emoji picker, team emoji and the GIF shelf; choices listed under "Step 2 choices" below). Step 3 built 2026-12-04 (Sunday crew rooms and cover lines in them; the live back-channel stays in step 5; choices under "Step 3 choices"). Step 4 built 2026-12-05 (search kind `chat`, "Report to the leaders" with Needs you rows, and the leaders' oversight page `/admin/chat`; choices under "Step 4 choices"). Step 5 built 2026-12-05 (pictures in rooms, "Ask the leaders" and the live back-channel; choices under "Step 5 choices"). Step 6 built 2026-12-05 on Nathan's direct request (GIF search through Giphy, rated G, behind `gifSearch`, off; choices under "Step 6 choices"). Steps 1 to 6 built. The other questions at the end still come first. Switched on 2026-12-05 (`teamChat` on, `chatMinors` still off).

## Why

The team has no group chat today. Leaders reach people by email and the odd text, one at a time,
so a quick "who has the spare HDMI?" or "great job Sunday" has nowhere to go, and nobody sees the
answer except the person asked. The hub already knows who is on which team, who is on this
Sunday, and what is coming up, so a chat inside it can do things a general app cannot: open a room
for this Sunday's crew by itself, put a conversation next to the shoot or fault it is about, and
keep leaders able to see every room a young person is in.

Because there is no chat to move people off, this fills a gap rather than competing with one. It
still has to be pleasant enough to open without being told: quick, phone first, and fun (emoji,
reactions and GIFs are part of the first build, not an extra).

## What it is not

- **No private messages in the first builds.** Not between volunteers, not between a leader and a
  volunteer. See "Safeguarding" for why and what stands in for them.
- **Not email or text.** Nothing in a room is emailed. Push only for things that need the person
  (a mention, a cover ask posted in a room), under the existing push rules.
- **Not voice or video.** Possible on Cloudflare, not worth it for this team.
- **No AI.** Messages are never sent to a model, never summarised, never searched by meaning.
- **Not a second rota.** A room can show a cover ask, but filling a slot still goes through the
  existing paths (`askToCover`, `fillOpenSlot`, `setSlot` with `expected`).

## Safeguarding (decide before anything is built)

Some team members are under 18. Most church safeguarding policies say an adult should not message
a young person one to one where nobody else can see. The plan follows that whether or not the
church's written policy mentions apps, and the church should confirm it (question 1).

- **No 1:1 messages with or between young people.** Nathan decided on 2026-12-05 that adults may
  have direct messages (1:1 and small groups) behind `chatDirect`, off by default: private between
  the adults in them, so leaders cannot read them, except that a reported message is shown to
  leaders with the few messages before it. Under-18s are never in a direct message, whatever
  `chatMinors` says. **The church should be told about this decision** (with question 1).
  For a young person (or anyone) the private route is "Ask the leaders": they write to the
  leaders as a group, and every leader sees the thread. That covers "I can't make it and I'm
  worried about telling someone".
- **Every room a minor can be in is readable by leaders** (`chat.oversee`, coordinators and
  admins). The room says so in plain words at the top: "Leaders can read this room."
- **Nothing is deleted.** A person can take their own message down (it disappears for the team,
  stays for leaders with "Taken down by the writer"). Leaders hide messages the same way. Archive,
  never delete, audited (ids only in the audit row).
- **Report.** Every message has "Report to the leaders"; the report is a "Needs you" row for
  `chat.moderate`, never shows the reporter to anyone but leaders.
- **Under-18 rules carry over.** `contactLocked` and `teamPhotoAllowed` apply to avatars and
  pictures in rooms. A volunteer never learns who is under 18 from anything in chat.
- **Quiet hours.** No push between the existing quiet hours, for anyone. Posting at night is fine;
  it waits.
- **Keeping messages.** A retention rule set with the church (question 4), for example archived
  for the team after two years, kept for leaders as the record.

## The pieces

One message model, two kinds of room. Everything below is one table set and one component, so a
thread on a shoot behaves exactly like a team room.

### 1. Threads on things (the lead piece)

A "Talk about this" thread on records that already exist: a Sunday, a shoot, an event, a fault, a
social post card, a guide. Who can read the thread is whoever can read the thing, decided by the
thing's own check (`readableTeams`, `mayManageEvent`, `shoots.read` and so on), never a second
list. The thread opens in a `Sheet` on phones and in `PageAside` or `ListPane` on desktop.

This is the most useful first step: the conversation sits next to what it is about, so "which
Sunday?" never comes up, and it needs no new navigation.

### 2. Team rooms

Rooms made from Teams, not by hand: AV, Creative, Worship, Youth social (only while that setting
is on), and Leaders (coordinators and admins only, never a minor). Members come from `team_members`
and the derived AV and Creative membership, so joining the rota puts you in the room and nobody
manages lists. A team lead can make extra rooms inside their own team ("Camera crew"), and leaders
can make an "Everyone" room.

- Replies in threads, so the room does not turn into one long scroll.
- Mentions by first name (`@Sam`), which land in For you as a new kind (`chat-mention`).
- Pinned messages per room (a panic card, the parking note, this month's dates).
- Unread counts on a "Chat" item in the sidebar and phone bar "More", never a red dot for
  "not yet read"; a neutral count only.
- Search: messages go into the search index with the room as the audience (`visibleUnit`), a new
  kind with its golden query and privacy case. Never contacts, never a model.

### 3. Emoji, reactions and GIFs (in the first room build)

- **Reactions:** tap to add an emoji under a message, with a count and who reacted (first names)
  on long press or focus. Keyboard reachable, labelled for screen readers.
- **Emoji in messages:** the phone's own emoji keyboard works already; on desktop an emoji picker
  in the composer. A picker is either a small component built from the Unicode list or a library
  (ask Nathan before adding the dependency, per the repo rule).
- **Team emoji:** leaders upload a few custom ones (a booth lamp, the church logo, a "Go" button)
  through the media library rules (location stripped, R2), shown as `:lamp:`. This is the cheap
  Discord touch that makes it feel like the team's own place.
- **GIFs, two options:**
  - _Team GIF shelf (recommended first):_ a curated set that leaders add to, stored in R2 and
    picked from a grid. No outside service, nothing to filter, nothing sent anywhere, fine for
    under-18s.
  - _GIF search:_ a GIF service (Giphy or similar) behind a hub switch. It needs an API key, new
    lines in the CSP (`src/lib/csp.ts`) for the images, sends what people type to that company,
    and must be locked to its strictest family-safe rating. Needs Nathan's yes and the church's.
- Motion: GIFs and animated emoji pause under `prefers-reduced-motion` with a Play button, and
  autoplay stops after a few loops.

### 4. Sunday rooms (the part only the hub can do)

- **This Sunday's crew:** a room per service made from the rota, open from the Wednesday before,
  members are the people on that Sunday's slots plus leaders. After pack-down (`service-day.ts`
  decides) it goes read only, then archives. "Running ten minutes late" goes to exactly the right
  people.
- **Cover asks in the room:** when someone taps "I can't make it", the crew room gets a calm line
  ("A camera spot is open on Sunday") with the existing "I can do this" button. The yes still goes
  through the existing cover path. Never names who dropped out to the team.
- **Live back-channel:** during a live run, crew can open the room in a sheet from `LiveNow`
  without leaving the cue screen. It follows "one overlay at a time" and never pulses for a
  message.

### 5. Pictures and files (later)

Pictures from the phone into a room, through `strip-location.ts`, a size limit, and R2 under
`chat/`. Never public, never in the media library unless a leader moves one there (then the normal
release rules apply). Files stay out at first: link to the document library instead.

### 6. "Ask the leaders" (later)

A group thread to the leaders from anyone on the team, as described under Safeguarding. It is the
only thing that looks like a private message, and it never reaches one leader alone.

## How it works underneath

- **D1 is the truth.** Tables (all made in migration 0144, so later steps add no schema clash): `chat_rooms` (kind `team`,
  `custom`, `sunday`, `thread`; for threads a `subject_kind` and `subject_id`), `chat_messages`
  (room, author `personKey`, body as plain text, `reply_to`, `edited_at`, `hidden_at`,
  `hidden_by`), `chat_reactions`, `chat_reads` (last read per person per room, only moves
  forward), `chat_reports`, `chat_emoji`, `chat_gifs`. App-owned, so backups pick them up.
- **The socket is a nudge, not the message.** Like Live Sunday, the realtime sidecar only says
  "room 42 has something new (rev 118)"; the page then asks the hub for the messages, and the hub
  runs every read check. Names and words never cross the socket. The sidecar gets a room per chat
  room (a Durable Object each) and a short signed ticket from the hub to subscribe, so a stranger
  cannot even watch the activity counter.
- **Posting** is a form action: person from `locals`, room access re-checked, a per-person rate
  limit, length limit, `safeHref` for links, rendered as text (never `{@html}`), no link previews
  that fetch outside pages.
- **Offline:** the service worker does not save chat at first (it is people's words; adding it
  means a line in `isSavedPath` and a test, and a decision).
- **Capabilities:** `chat.read`, `chat.post`, `chat.react`, `chat.rooms.manage` (team leads in
  their own team, leaders anywhere), `chat.moderate`, `chat.oversee`, each with words in
  `capability-words.ts` and rows in `roles.spec.ts`. Church staff off the rota and worship-only
  people: only the rooms of teams they belong to (question 5).
- **Switch:** hub setting `teamChat`, off. Off means no nav item and 404s, like the other switches.

## Design

Before designing: search the UI reference library (`ui-catalogue/data/*.jsonl` for chat,
messaging, comments, reactions), then Mobbin and Details for team chat, comment threads in work
tools and group chat apps. Take patterns from several, copy none. The look follows the hub (Geist,
tokens only, console feel for lamps and state), with messages arriving `in:rise` and nothing
snapping. Composer docked like `ActionBar` on phones; 44px targets under `pointer: coarse`;
Standard, Large and Compact text all work.

## Build order

1. Tables, capabilities, the switch, the signed socket ticket, and threads on shoots and events
   (smallest real use, proves the model and the read checks).
2. Team rooms with mentions, pins, unread counts, reactions, emoji picker and the team GIF shelf.
3. Sunday crew rooms and cover asks in the room.
4. Search, reports and the leaders' oversight view.
5. Pictures, "Ask the leaders", the live back-channel.
6. GIF search, only if the church says yes.

Each step ships behind `teamChat` and gets a tour for leaders and volunteers.

## Step 2 choices (2026-12-04, made overnight without asking; change any by saying so)

- Leaders (`chat.oversee`) can read and post in every team room; rooms they are not on sit under "Other teams" in the rail.
- The Leaders room keeps anyone under 18 out even when `chatMinors` is on.
- Team emoji and the GIF shelf are kept by `chat.moderate` (coordinators and admins), not a new capability. Team emoji are still pictures (PNG, JPEG, WebP) so nothing moves under reduced motion; shelf GIFs stop after three loops.
- Pins: leaders anywhere, a team lead in their own team; at most 10 a room. Custom rooms: at most 12 per team.
- Mentions match Roster first names; two people with the same first name who can both read the room are both told. Only the place reaches a phone ("You were mentioned in AV"), never a custom room name.
- Room unread counts only the room's own messages; replies to you show in "Mentions and replies".
- No replies to replies. No skin tones in the picker. Worship-only people and church staff off the rota still have no chat (question 5).

## Step 3 choices (2026-12-04, made overnight without asking; change any by saying so)

- One room per regular service per date (`sunday:<date>:traditional`, `...:contemporary`); special services (a Saturday concert, Christmas Eve's own row) get no crew room yet.
- The crew is that service's own slots plus Photo and Video (they cover both services), worked out from the mirror on every read; standby and learning people are not in it. Leaders are in every crew room.
- It opens on the Wednesday before, goes read only for everyone after that service's pack down, and archives on the Wednesday after (when the next one opens), after which only leaders can read it.
- Cover lines are derived on every read (no stored system messages, nothing written from the pull): open jobs, and jobs someone handed back that are held again ("Camera is covered"). They sit under the room's ticket rather than in the message stream, and are never pushed.
- "I can do this" shows only when the existing offer rule would offer that job to the person (Trained, not away, not serving that day). That rule means a crew member, already serving that day, rarely sees it; leaders get "Find cover" instead. Widening it (for example, letting a Contemporary person offer for a Traditional job) is a change to the offer rule for Nathan to decide.

## Step 4 choices (2026-12-05, made overnight without asking; change any by saying so)

- Search follows the room exactly: each message row carries `chat:<room>`, and a person's search gets a token for every room `accessForRoom` would open for them at that moment (so a Sunday crew room drops out of someone's search when the rota moves them off it). Messages never reach a model, and only the newest 5000 shown messages are indexed.
- Reports: at most 10 per person in any 24 hours; a second report of the same message while one is open is a calm "already". Only leaders see who reported and why. A report changes nothing in the room and tells nobody.
- One decision closes every open report on that message: Hide (the leaders' existing hide) or Keep. Reports are never deleted; each keeps its outcome.
- The oversight page lives under Insights (not a tab: Insights already has five), linked from the chat rail for leaders. Its one write is Show again on a hidden message.
- "May read" (under-18s): nothing while `chatMinors` is off; never the Leaders room; a Sunday room when an under-18 is in its crew; any other room whenever an under-18 is on record, because team membership is derived and a young person could be in any team. It never says who.
- In a thread panel, Report sits in a run's foot next to Take down, so it covers the last message of a run; in rooms it is on every message.

## Step 5 choices (2026-12-05, made overnight without asking; change any by saying so)

- Pictures: one per message, JPEG, PNG or WebP. The picture button is in a room's own field only (not in threads on shoots and events or in the thread panel). The browser shrinks anything over 2048px on its long side (or over 1.5 MB) to a JPEG before sending, with no new dependency; the server refuses over 8 MB. Location is stripped before the file is kept. No other files (PDFs and the like) yet.
- Pictures are served only to people who can open the room at that moment, never public, never in search. A hidden or taken-down message hides its picture too; leaders with `chat.oversee` still see both.
- An under-18 (only once `chatMinors` is on) gets the picture button unless their "team area" photo answer is no, the same rule as team avatars. Nobody else is told.
- "Move to the media library" is for leaders who already have `media.upload`, for a shown picture up to the library's 3 MB limit, and lands as a draft with no release ticked, so the usual release and approver step still decides whether it can ever be public. The chat copy stays.
- Ask the leaders: one thread per person (they come back to the same one), read by every leader with `chat.moderate` or `chat.oversee`, never one leader alone. Leaders do not get an ask of their own. A thread shows on Today's Needs you while the asker spoke last; it goes when a leader replies. Never pushed or emailed.
- Under-18s stay out of all chat, Ask the leaders included, while `chatMinors` is off. Turning `chatMinors` on is the first thing to do when the church agrees young people may use chat; it opens Ask the leaders to them at the same time.
- The live back-channel is a "Crew chat" button in the live panel's top row for anyone who can open that service's crew room while it is open. It opens over the cue screen; threads stay in the full room so no second sheet opens. A neutral unread count, no pulse, no sound, and Big cue shuts it.
- Step 6 (GIF search) is built, see "Step 6 choices".

## Step 6 choices (2026-12-05, Nathan asked for GIF search directly; change any by saying so)

- Question 3 is answered by Nathan's request of 2026-12-05: search on, behind a switch, rating G. The shelf stays.
- Provider Giphy (public API, `/v1/gifs/search` and `/trending`). `rating=g` is fixed on the server. The key is the Worker secret `GIPHY_API_KEY`; Nathan makes it (SWITCH.md).
- Hub setting `gifSearch`, off, in the Team chat group, changed only with `settings.safeguarding` like `teamChat`. Works only while `teamChat` is on, the setting is on and the secret is set; otherwise no tab and the endpoint is a 404.
- Under-18s: unchanged. They are out of chat while `chatMinors` is off, so search needs nothing extra; turning `chatMinors` on also opens search to them (the rating is already G).
- No migration: a posted GIF is the message token `[giphy:<host>/<path>@WxH]`, checked against the Giphy media hosts on every draw. Search words are never logged or stored. Limit: 20 a minute per person, kept in the Worker.
- Beta key limit: 100 calls an hour for the whole hub. Trending is cached five minutes. Production status is an application on Giphy's dashboard.
- Attribution is a "Powered by GIPHY" text mark; Giphy's official logo asset can replace it when Nathan downloads it.

## DMs and presence choices (2026-12-05, Nathan's decisions, built in one PR)

- **Direct messages, adults only.** Room kind `dm`, 1:1 or a group of up to 10 people. Membership is stored (`chat_dm_members`, migration 0160); access goes through `accessForRoom` like every room, and `server/chat.ts` stays the only module touching `chat_*` tables. A 1:1 between the same two people is reused (`chat_rooms.dm_key`, unique), never made twice. Leaving keeps the words for the others.
- **Under-18s never.** Someone under 18 is not offered in the picker, cannot open or be added to a DM, and a DM that gains one becomes read only, whatever `chatMinors` says; every refusal reads "That is not available now.", so nobody learns who is under 18.
- **Private from leaders.** DMs are out of `/admin/chat`, oversight counts, `chat.oversee` reads and leaders' search (`readableAmong(..., { dm: false })`). One exception: a reported DM message reaches `chat.moderate` in the report decision with up to 3 messages before it, and Hide works there. Members find their own DM messages in search through the room's audience token.
- **Switch** `chatDirect`, off, in the Team chat group (`settings.safeguarding`). Off: no Direct messages section, no Messages tile, and DM pages and doors are 404s.
- **Mentions and replies** in a DM follow the room rules (For you and push words that name nobody, quiet hours, daily cap).
- **Presence for everyone in chat:** online, idle (no input for 10 minutes) or offline (no heartbeat for 3 minutes), from a heartbeat POST every 60 seconds while the page is visible (`chat_presence`). Shown only for people the viewer could see in chat anyway (the open room's people, DM partners), never a time, never "last seen". "Invisible" (chat settings, stored in D1) shows as offline. No socket nudge: presence comes back with each heartbeat.
- **Rooms:** leaders and team leads may give team and custom rooms a topic; custom rooms and group DMs can be renamed.
- **People column** grouped Leaders first, then each team, with counts; chips beside names ("Leader" or the first team, never Youth).
- **No picture mosaic:** a message holds one picture, so there is nothing to tile.
- **Phone layout** (Nathan's Discord screenshots, an original look on hub tokens): DESIGN.md "Chat on a phone".

## Voice choices (2026-12-05, Nathan asked for voice rooms directly; change any by saying so)

- Provider Cloudflare Realtime SFU (app `crestview-media-hub-voice`), called only by the hub with the app token; the browser talks only to `/my/chat/voice`. Plain WebRTC, no SDK, no new dependency. STUN only (`stun.cloudflare.com`); TURN needs its own key and is left out until a network blocks UDP.
- Audio only, ever: one microphone track per person, no video, no screen share, nothing recorded.
- Rooms with a call: every team room, the Leaders room and each Sunday crew room while it is open. Custom rooms, threads and Ask the leaders have none. Under-18s follow chat (out while `chatMinors` is off); the Leaders room never has them.
- Who is in a call lives in the sidecar's room object (a Durable Object per room) only while they are in it; the socket nudge is a counter. Names reach the page from the hub, first names only, to people who can read the room.
- Crew rooms default to push to talk (hold Talk, or Space on a keyboard when nothing that takes typing is focused); open mic there is a per-person choice that follows them between devices. Team rooms and Leaders are open mic with Mute.
- One call at a time. Leaving Chat leaves the call, except to the live cue screen, where "Crew voice" keeps that crew's call.
- Per-person volume is left out (a later nicety); Deafen covers "I need quiet".
- The call view follows Discord's voice and stage channels (Nathan's references, 2026-12-05): tiles while small, a Speaking row and a Listening grid past 8 people, the room's messages beside the call on a desktop and behind "Messages" on a phone. Raise a hand to speak is left out (it would need stored state and leader controls); say if wanted.
- Usage is counted as participant-minutes a month (counts only). Hub setting `voiceMinutesCap`, default 20000, closes voice for the rest of the month with a calm line. Leaders see the month's minutes on `/admin/chat`.
- Hub setting `chatVoice`, off, in the Team chat group, changed with `settings.safeguarding` like `teamChat`.

## Questions for Nathan

Default until answered (chosen 2026-12-04 so the build could start; change any of them by answering):

- Everything is behind hub setting `teamChat`, off (404s and no nav while off).
- A second setting, `chatMinors`, off, keeps under-18s out of every room and thread until the church agrees (questions 1 and 2).
- No 1:1 messages with young people, ever. Adults may have direct messages behind `chatDirect`, off (Nathan, 2026-12-05; see "DMs and presence choices").
- GIF search is built (step 6), behind `gifSearch`, off (question 3).
- No new npm dependency without asking Nathan; nothing emailed; no AI.
- Moderation is `chat.moderate` (coordinators and admins); reading everything is `chat.oversee` (question 6).
- Church staff off the rota and worship-only people have no chat in step 1 (question 5).

1. Does the church have a safeguarding policy for messaging young people, and who should read this
   plan's Safeguarding section before step 1 (pastor, safeguarding lead)?
2. Should under-18s get chat at all in the first release, or adults only until the church agrees?
3. GIFs: team shelf only, or also GIF search behind a switch? Answered 2026-12-05 by Nathan: search on, behind a switch, rating G.
4. How long should messages stay visible to the team, and how long kept for leaders?
5. Should the worship band and church staff have rooms too, or AV and Creative only at first?
6. Who moderates day to day: all leaders, or one named person per team?
