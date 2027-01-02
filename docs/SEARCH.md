# Search

Written 2026-11-29. How the hub's search works, how to add to it, and what the AI parts
would send and cost. The AI parts are built; an admin switched all three on in Setup on
2026-12-02, and each can be switched off there at once.

## The shape of it

```
a write ──trigger──> search_changes (topic, version)
                           │  checked before every search, and by the 5-minute pull
                           v
             refresh.ts runs the stale indexers
                           v
        search_units (one row per searchable unit)  ──triggers──> search_fts (FTS5)
                           │
  /search.json/q ──> scopeFor(viewer) ──> searchUnits ──> ranked groups, answer card
                           │
                           └──> parseIntent ──> a direct answer
```

| Piece                                           | Where                                     |
| ----------------------------------------------- | ----------------------------------------- |
| Row shape, the only writer, scrubbing           | `src/lib/server/search/units.ts`          |
| What goes in, per source, and who may see it    | `src/lib/server/search/indexers.ts`       |
| Keeping it in step, "Reindex everything"        | `src/lib/server/search/refresh.ts`        |
| Who is asking (capabilities, tokens, owner)     | `src/lib/server/search/viewer.ts`         |
| The query: filters, typos, groups, answer card  | `src/lib/server/search/query.ts`          |
| Every ranking weight                            | `src/lib/server/search/weights.ts`        |
| Direct answers                                  | `intents.ts` (parser), `structured.ts`    |
| Words, symptoms, snippets (shared with browser) | `src/lib/search/text.ts`                  |
| Misses, opens, "Needs you"                      | `src/lib/server/search/loop.ts`           |
| AI features                                     | `src/lib/server/search/ai/`               |
| Palette, results page, coordinator screens      | `WikiSearch.svelte`, `components/search/` |

FTS5 with `porter unicode61 remove_diacritics 2` and a 2 and 3 letter prefix index was
checked on `node:sqlite` (the tests) and local D1 (workerd). Cloudflare's docs list FTS5
as a supported D1 extension but do not name the tokenizers, so **check after the first
deploy** that a search for "batteries" finds "battery". One consequence of any virtual
table: `wrangler d1 export` refuses the database (`docs/OWNERSHIP.md`).

## Row shape

One row is a **unit**: a guide heading section, a lesson section, a checklist step, a help
card and each of its steps, a gear item, a fault, a person, a news item, a meeting, a
shoot, a course, a path step, a Sunday, a screen, a video, a public page, a page of a
library document, a glossary term (`term`, `team.enter`, opening `/my/learn/terms#t-<id>`;
added 2026-12-02 with `INDEX_VERSION` 4).

| Column                                 | Meaning                                                                                                              |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `uid`                                  | unique and stable, `<source>:<thing>:<part>`                                                                         |
| `ref`                                  | the thing it belongs to; at most two units of one thing show (one help card)                                         |
| `seq`                                  | order inside the thing, for "the next two steps"                                                                     |
| `title`, `heading`, `body`, `keywords` | searched; keywords are never shown                                                                                   |
| `href`                                 | the exact unit: heading anchor, step id, card id, PDF page                                                           |
| `cap`                                  | capability needed                                                                                                    |
| `aud`                                  | tokens the viewer must ALL hold (`has:`/`lacks:` a capability, `news:x`, `meeting:x`, `event:<team>`, `lead:<team>`) |
| `owner`                                | one person only (their own Sundays)                                                                                  |
| `room`, `jobs`, `status`, `date`       | chips, filters and ranking                                                                                           |
| `until`                                | hidden after this day                                                                                                |

**Privacy.** Every SQL read (results, counts, snippets, the answer card, spelling
corrections, the AI retrieval step) goes through `visibleUnit` in `viewer.ts`. Emails and
phone numbers are removed from every string on the way in (`scrub`). Never index an away
date, a private gear note, who reported a fault, or a quiz answer.

**Audiences that follow the page** (2026-12-04, `INDEX_VERSION` 7). A row reaches only the
people who can open what it points at. Course and lesson rows: a worship-team course carries
`course:worship`, which `scopeFor` gives to the team and the worship roles (`courseVisibleTo`);
every other course carries `has:team.enter`. Checklist steps: the editor's row
(`has:checklists.edit`) and the AV team's (`has:checklists.use`), nothing for anyone else
(church staff, the worship and Creative teams cannot open the lists). The legacy `/search.json`
list keeps the same rules: course lessons only of live courses the reader may open
(`searchEntriesFor` with `openLessons`, left out by default), and checklists only for
`checklists.edit` or `checklists.use`. `golden.spec.ts` "privacy by persona" checks editor,
church staff, worship-only and Creative-only readers.

**Spelling help has a fixed cost** (`TYPO_LIMITS` in `query.ts`): at most three unknown words a
search, none over 20 letters, and at most 500 candidates a word, read only from the words
sharing its first letter (or its first two swapped), which is all the matcher would accept.

## Keeping it in step

- Triggers (migration 0045) bump a topic in the same transaction as any write to
  `wiki_pages`, `documents` (per kind), `gear`, `faults`, `shoots`, `shoot_claims`,
  `profiles`; `upsertSnapshot` bumps `rota`. So no write path has to remember the index,
  including ones written later.
- Before a search reads it (and after each pull) every source whose topics, day or code
  version moved is rebuilt, writing only changed rows. A source that fails to rebuild
  **loses its rows** until it works: stale rows could show something its audience lost.
- This is deliberately not "each write function updates its own rows": that is some thirty
  call sites, and one forgotten one leaks or hides content.
- Deploy day: apply migrations 0045 and 0046, deploy, then Switches, Search, "Reindex
  everything" (the first pull or search would build it anyway). Bump `INDEX_VERSION`
  (`refresh.ts`) when an indexer's rows change shape or visibility.
- Backups: `search_units`, `search_vocab`, `search_changes`, `search_built` and
  `search_vectors` are derived and left out (`DERIVED_TABLES`). Synonyms, pins, counts,
  settings and picture readings are app-owned and backed up.

## How to add a kind

1. Add it to `UNIT_KINDS` (`src/lib/search/kinds.ts`), a weight in `weights.ts` and a
   `find-<kind>` entry in `src/lib/semantics.ts`.
2. Write an `Indexer` in `indexers.ts`: `source`, `topics` (add triggers in a new
   migration, or give a `stamp(db)` that changes when the rows do), `daily` if it only
   holds what is ahead, and `build` returning units with `cap` set.
3. Add rows to `seed.testutil.ts`, a golden query and a privacy case.

A feature that wants to manage single rows itself uses `indexUnit(db, source, unit)`,
`removeUnit(db, uid)`, or pushes `unitStatements` into its own `db.batch`. Use a source
name no indexer owns.

## Team chat messages (kind `chat`, 2026-12-05)

Step 4 of `docs/CHAT-PLAN.md`. Indexer `chat` in `indexers.ts`, rows from `chatIndexRows`
(`src/lib/server/chat.ts`, the only module that reads the chat tables).

- **What goes in:** one row per shown message (never a taken-down or hidden one, nothing at
  all while `teamChat` is off, the newest 5000). Title is the room's words ("AV", "Shoot:
  Christmas market"), the note its place words ("In AV"), the body a cleaned snippet
  (`snippetOf`: no GIF or emoji codes). No email, phone or away date ever gets in, and the
  writer is not in the row.
- **Who sees it:** `cap` `chat.read`, `aud` `chat:<room>`. `scopeFor` asks
  `chatSearchTokens`, which gives `chat:on` plus `chat:<room>` for every room
  `accessForRoom` would open for that person right now (the same doors, batched in
  `readableAmong`, so a Sunday crew follows the mirror and a young person gets nothing
  while `chatMinors` is off). Because the token is on the row, results, counts, snippets
  and spelling all stay inside the room. The Chat screens in the screen index wear
  `chat:on`; `/search.json` names them only while `teamChat` is on.
- **Keeping it in step:** migration 0157's triggers on `chat_messages` and `chat_rooms` bump
  topic `chat`; the stamp is the `teamChat` switch, so turning chat off empties it on the
  next search. `INDEX_VERSION` 8.
- **Never to a model:** `chat` is in `NOT_SENT` (`ai/meaning.ts`), and a chat open is counted
  without its target (`loop.ts`), like people and Sundays. Weight `-3`: guides and help
  cards answer a question first.
- Tests: the golden query "spare hdmi adapter" and the chat privacy cases in
  `golden.spec.ts`; `searchableRooms` against `accessForRoom` in `chat-reports.spec.ts`.

## The document library

`library.ts` is the adapter for the library branch's `library_items` table (migration
0041): one unit per document and one per page of its text (`?page=n`), coordinator
documents under `library.manage`. It indexes nothing until the table exists, and needs no
migration of its own (`stamp`). Its capabilities arrive with that branch. Checked on
2026-11-29 by a trial merge with `claude/doc-library-38eed7` (then undone): the whole test
suite passed apart from two placeholder-table specs since fixed, the library's own writes
gave the right page links and visibility, and a result opened `?page=2` on its page.
Merge conflicts: `capabilities.ts` and `roles.spec.ts` (keep both sides), `backup.spec.ts`
(skip both `search_fts` and `library_fts`), `WikiSearch.svelte` (keep the search side),
`DESIGN.md` (keep both). At the merge: remove that branch's `librarySource` from the
`/search.json` list only if it should not be in the offline copy, decide whether
`library_fts` is still wanted, and add library rows to the golden and privacy tests.
Documents with a file and no text are queued for reading when that AI switch is on.

## Words

`search_synonyms` (edited at `/admin/feedback?show=search`): any word of a group finds the others,
optionally kept to a job or room. Typo correction only offers words the viewer could
already read (`search_vocab` carries visibility), and only for a word that starts nothing.
Symptom phrases (`SYMPTOMS` in `text.ts`) put help cards first under "Something's wrong?".
Said on its own, "no sound" means the room: a card about the stream waits behind it
(`streamUnsaid`) unless the words say the stream (`saysStream`) or the person is on it next.

## Ranking

All in `weights.ts`, with `search-words.spec.ts`. Text relevance (bm25, title 8, heading
5, body 1, keywords 6) scaled to 100; then title or heading holds every word, kind, your
job, your next job, the room you serve next, current over superseded over historical,
recency for news and meetings, "Did this guide help?" counts, symptom boosts, pins. In
local development add `&explain=1` to `/search?q=` to see each row's points.

Glossary terms (2026-12-03, 187 built in) sit well below everything else (`kind.term`
is -60) and never set the bm25 scale for other rows (`best` in `query.ts` skips them), so a
short definition never pushes a guide or trainer out of the top three. Asking "what is a
DCA" still finds the term, because its keywords carry "what is" and "meaning". A query that
names a kind ("lapel mics checklist", "sound guides") gives that kind `namedKind` points
(`NAMED_KINDS` in `weights.ts`).

The quick list in the browser ranks by itself (`rank.ts`): a row named exactly what was typed
leads its group. In the palette and on `/search` alike, Pages (or Actions) comes first when its
first row's name, with the line that says what it is ("Camera, AV job"), holds every word typed,
unless the words are about something wrong (`view.ts`).

The golden set (`golden.spec.ts`, 47 queries) must put the right thing in the top three.
A change that breaks one is a change somebody in the booth would notice.

## Direct answers

"my next Sunday", "who's on sound dec 6", "when is the next meeting", "what am I trained
on", "open faults". Names are first names. Without `rota.read`, who is on shows the coming
Sunday only. Anything the parser does not know is searched as words. No SQL is built from
what was typed.

## Answer first

Built 2026-12-02 so someone who is not sure what they are looking for, and has little time,
still leaves with an answer. When "Ask the hub" is on:

- A search that reads like a question or a problem (`isQuestion`, `src/lib/search/question.ts`:
  ends in "?", a symptom phrase, five words or more, or three or more starting with how, what,
  where, can, I, my...) is answered at the top without a press, above the results, on
  `/search` and in the palette. A search that found nothing is answered the same way.
- A help card stays first: for a symptom the answer sits directly under it (the `lead` of
  `Results`), before the groups, so it stays above the fold.
- The help card leads with "Walk me through it" (2026-12-02): the card one step at a time at
  `/my/help/walk/<slug>` (docs/REFERENCE.md "Gear, faults and panic cards", DESIGN.md "Guided fixes"). The
  steps are the card's own, never written by the model.
- With results on screen, "no answer" or a failure is one quiet line ("No short answer for
  this one"), never a card at the top saying no. Checked live 2026-12-02: a far-down answer
  and a top-spot "I could not find that" were the two things that got in the way.
- A direct answer ("my next Sunday") or a filtered search asks nothing. Other searches get a
  "Get an answer from the guides" button below the results.
- The palette asks only once the server has answered for exactly the typed words and typing
  has paused (700 ms), so half-typed words are never sent or counted.
- One answer per question per tab (`components/search/ask-cache.ts`, memory only): opening
  "See all results" after a palette answer does not ask again.
- Nothing found always offers somewhere to go (`TryNext`): "Something's wrong?" (with
  `gear.read`), every guide, and telling the coordinators what is missing.

The same guard rails apply (retrieval with the asker's own capabilities, a source on every
line, 100 questions a day for the team). Asking on its own is the one thing that spends,
so `isQuestion` leans towards short, plain rules; `question.spec.ts` holds the examples.

**Three kinds of source, like Google's AI answers** (Nathan, 2026-12-12). The answer used to be
guides only, four sentences, two follow-ups, and "what does attack mean" after a compressor
answer got "Nothing in the guides answers that yet". Now every line says where it came from:

- **The guides** (the numbered passages, retrieved with the asker's own scope): the ONLY allowed
  source for anything about this church, its kit, settings, rota, people, rooms, buttons and
  cables. Cited `[n]` and checked against the passages this asker was given, as before.
- **The web**: Anthropic's server tool `web_search_20260318` (`max_uses` 3), only while the
  `ai.web` switch is on. Sentences tie to pages through the API's own citations
  (`web_search_result_location`: url, title); the card shows each as a chip with the site's name
  and lists the pages under the answer ("From the web"), opening in a new tab. A link is never
  written by the model: only an http or https address the API cited is kept.
- **General knowledge** with no source: for general ideas (what "attack" means), shown with a
  small "General knowledge" mark, never for a fact about the church.

**Shape.** A short direct answer first, then, where it helps, short headed sections, bullets and
numbered steps with key terms in bold; the length fits the question. The model writes plain
lines (`## Heading`, `- bullet`, `1. step`, `**bold**`), each ending in its mark (`[n]`, `[web]` or
`[general]`), and `src/lib/search/answer-text.ts` turns them into blocks the card draws as Svelte
elements: never `{@html}`. A line with no mark, or one that names a passage this asker was not
given, is never shown, not even for a moment. A `[web]` line waits for the end of its text block
(the API sends a block's citations after its words), every other line is let out at once; a
`[web]` line with no page behind it is shown as general knowledge. The last lines are up to
three `Follow-up:` questions, stripped from the text and shown as "People also ask" chips that
ask when pressed.

**Guide gaps.** An answer with no line from a guide (only the web or general knowledge) is
counted like an unanswered one (`outside`, voted `none`, words and counts only, never who), so
leaders see what the guides are missing. Nothing found in the guides no longer stops the
question: the model is asked with no passages, and "Nothing in the guides answers that yet"
shows only when neither the guides, the web nor general knowledge can.

Under 18s use search too (Nathan, 2026-12-12): there is no separate gate for the web.

### Round two (built 2026-12-02)

- **Streaming.** `/search.json/ask` answers with one JSON object a line (`AskEvent` in
  `ai/ask.ts`): `start` (`keep`: not a shared computer), each `sentence`, then `end` with the
  whole answer, with a `follow` event for the suggested questions. Claude writes plain lines
  ending in `[n]`, `[web]` or `[general]` (`ANSWER_RULES`); `sentencesFrom`
  lets a line out only once it is finished, and `askHubStream` drops any line whose numbers
  are not passages this asker was given or that has no source of any kind, so an unsourced
  line is never on screen, not even for a moment. A stream that breaks keeps what was already shown. The fake answerer
  streams the same way (`SEARCH_AI_FAKE=on`, a short pause between pieces in dev).
- **Follow-ups.** "Ask a follow-up" sends the earlier turns (question and the words shown)
  from the browser's memory only; nothing about a thread is stored. Each follow-up is
  retrieved again with the asker's own scope (its own words, then the question before, merged
  and renumbered) and counted against the 100 a day. Six follow-ups at most (`MAX_FOLLOW_UPS`,
  raised from two on 2026-12-12); a seventh is refused before anything is retrieved or counted.
  The suggested questions under an answer ask the same way.
- **Booth helpers.** Steps tick (memory only). "Send to a teammate" shares `/search?q=` (Web
  Share, else the clipboard); the teammate's own search asks again with their own scope.
  Recently opened answers are readable offline: up to 10 first answers are kept in the service
  worker's saved-pages cache (`sw/answers.ts`), not in local storage, because that cache
  already holds one person only and is emptied on any sign in or out or a different owner
  mark. An answer is kept only when the saved pages already carry this person's mark and the
  route said `keep` (never on a shared computer). Follow-ups are never kept.

## Learning from answers

`ask_feedback` (migration 0122) keeps "Did this help?" as words and counts only, the same rules
as `search_misses`: Roster names dropped, never who. Columns: helped, unhelpful, unanswered (the
card had no answer), told ("Tell the coordinators"), devices (people: the server's own check that
this person has not reported these words today, see "Learning from misses"; a yes never counts
one) and the slug of the guide the answer leaned on.
`/admin/feedback?show=search` shows "Guide gaps" (`guideGaps`): unhelpful, unanswered or told questions in
the last 14 days, with "Edit <guide>" when the answer leaned on one, "Start a guide", or Done
(shared with the misses' done list). Three or more devices puts a "Guide" row on "Needs you"
(`repeatedGaps`, queue key `gaps`). It is backed up like every app-owned table.

## Suggestions before typing

Built 2026-12-02 because most people will not think to type a full question, and in the
booth hands are often full. With nothing typed the palette offers what is likely needed now
(`suggestionsFor`, `src/lib/search/palette.ts`, tests in `suggest.spec.ts`):

- **Serving today** (the person's own next Sunday with a job is the church's today): "For
  today" with their checklist, up to three help cards for their own jobs (`job` on the
  card's row), "Who's on with me?" and, while it waits, "Confirm my next Sunday".
- **Other days, team**: "Suggested" with "Confirm my next Sunday" while it waits (else "My next
  Sunday") and "Swap a Sunday"; coordinators also "Find cover for an open job" and this Sunday's schedule.
- **Worship-only readers**: this Sunday's order, worship news, the Worship home. **Church
  staff**: their overview and the guides.
- **Try asking**: up to four chips that put a real question in the box (generic words, never
  a name; on a serving day the first is about the person's own job). The search then runs as
  typed, so "Answer first" answers it.

Rows come only from the person's own `/search.json` list, so nothing is suggested that
search would not show them. The list carries `now` (`searchNow` in `search-sources.ts`):
who the reader is (team, worship, staff), whether they see the whole rota, and their own next
Sunday's date and job keys counted from the service day that matters now
(`serviceDayFor`). Never anyone else's jobs. The palette compares that date with the
church's date when it opens (`churchClock`), so a copy saved yesterday never says "For
today". Recent pages and the old start groups (troubleshooting pages, then actions) follow,
without the rows already suggested; an older saved copy with no `now` shows only those.

**Recent answers** (2026-12-03, wave 2.8) sit after "Try asking": up to three of the answers
this device kept ("Booth helpers"), as the question and the day only (`recentAnswers` in
`sw/answers.ts` never returns an answer's words). The gates are the gates for keeping one: a
signed-in person, never a shared computer, and nothing while the saved pages carry no owner
mark, so the list is gone after any sign in or out. A tap fills the box and `recall`
(`ask-cache.ts`) puts the kept copy in the tab's memory, so it shows without asking, or
counting, a second time; the card says "Saved on this device on <day>".

## Asked by hand, and the way back (2026-12-03, wave 2.8)

- **"Ask the hub: <your words>"** is the last row of a palette result list when the server
  said answers are on for this reader (`ask` on the `/search.json/q` reply: the existing
  admin switch and binding) and no answer was asked for these words, which is every search the
  question detector skipped. One press asks; nothing is asked on its own. With answers off the
  row is not drawn, and no switch, key or binding was added for it. Each press counts against
  the 100 a day like any other ask; use is reviewed in `/admin/feedback?show=search` a month on.
- **The way back.** Choosing a result (palette or `/search`) remembers the words
  (`searchState.lastQuery`, memory only: a reload or signing out forgets them). A guide's
  Search button and its "Back to search" reopen the palette on those words.
- Nothing here changes what is read: every row still passes `visibleUnit`, and rows about a
  person, a Sunday or a fault still never reach a model.

## Speak a search

A mic button in the palette box and on `/search` (`components/search/VoiceButton.svelte`),
off until an admin switches it on (Switches, Search; `search.ai`; the word `voice` = `on` in
`search_settings`, read by `src/lib/server/search/voice.ts`, audited as `search-voice`). It
shows only where the browser has the Web Speech API (Chrome, Edge, Safari). The browser's own
speech service turns speech into words: in Chrome the sound goes to Google, in Edge to
Microsoft, in Safari to Apple. The hub never records or stores the sound or the words; they
fill the box as they come and the search runs as if typed (on `/search` it searches once the
browser is done). Listening shows the word "Listening" beside the mic with a ring (no ring
under reduced motion), and says so to a screen reader; Esc or a second press stops it and
keeps the palette open. A blocked microphone or silence is one calm line under the box
(`voiceProblem`). The switch's words are `VOICE_WORDS` (`src/lib/search/voice.ts`).

## Learning from misses

`search_misses` (words, a count and a device count) and `search_stats` / `search_opens`
(searches and opened results). Words only, Roster names dropped, never who; a person or a
Sunday opened is counted without saying which. "Devices" counts people a day: the server
checks whether this person has reported these words today (`firstToday`,
`search/report-limits.ts`) and ignores anything the browser says. That check, and a cap per
person per day on each report (`REPORT_LIMITS`: 60 misses, 300 finished searches, 30 "Did this
help?"; over it the endpoint answers 429 and counts nothing), live in the `signin_limits`
counters under SHA-256 keys: never a name, a person key or the words, and every row lapses
within a day. `/admin/feedback?show=search` lists searches that found nothing or were not
opened in the last 14 days; from each, add a word, pin a guide, start a guide, or ignore.
Three or more devices puts a row on "Needs you".

## AI features (switches in Setup)

Each needs an admin's switch (Switches, Search; `search.ai`) **and** its binding or key
(`docs/SWITCH.md`). Without both, the screens say "Not switched on". The Workers AI binding
has been in `wrangler.jsonc` since 2026-12-02 for the worship-order reader (docs/REFERENCE.md "Worship
documents"); the Claude key is a Worker secret. They sit behind the
interface in `ai/provider.ts`, so a model can be swapped in one file. `SEARCH_AI_FAKE=on`
in local development uses a stand-in with no network.

| Feature             | Choice                                                                                 | Why                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Words from pictures | Claude Haiku 5.5 (`claude-haiku-5-5`), vision and PDF                                  | Reads photos and scanned PDFs in one call. Not benchmarked against Workers AI on our scans                |
| Search by meaning   | Workers AI `@cf/baai/bge-small-en-v1.5` (384 numbers)                                  | Cheap, inside the Worker, short English passages. Vectors in D1, kept 5 min in the Worker, compared there |
| Ask the hub         | Claude Sonnet 5.5 (`claude-sonnet-5-5`), streamed lines, web search tool, official SDK | Explains as well as it cites; follows "hub facts only from these passages" with a source on every line    |

Considered: Vectorize (not needed for a few thousand rows, and filtering by capability in
SQL is exact; revisit past about 10,000 rows) and a Workers AI text model for answers
(similar cost, weaker at staying inside the passages; not tested here). Brute-force
comparison is fine on a paid Workers plan; the free plan's 10 ms CPU limit may not be.

**What each sends.** Pictures: the file, to Anthropic. Meaning: the text of index rows and
each search, to Cloudflare. Ask: the question and up to six passages the asker may already
read (plus, for a follow-up, the earlier questions and the answer words already shown), to
Anthropic. Rows about a person, a Sunday or a fault are never sent. Web search (`ai.web`, on by
default since 2026-12-12, only while Ask is on): the model may search the web through
Anthropic's tool, told to use plain words from the question and never words copied from the
passages; nothing else leaves the hub, and the browser loads nothing new (links are plain
anchors, no favicons, so the CSP is unchanged). If the Claude key's organisation has not
enabled web search in the Claude Console, the request is refused: the answerer then logs
"web search was refused" and answers without it.

**Guard rails for "Ask".** Retrieval first, with the asker's own capabilities; a line
without a real source of some kind is dropped, and so is one that names a passage the asker
was not given; a refusal (`stop_reason: refusal`) or an error says the service did not reply;
a help card is shown above it for a symptom; 100 questions a day for the whole team (each
follow-up counts); only the count is kept. Sonnet 5.5 takes no `temperature` or `top_p`, and
`thinking: disabled` is refused, so the request sets only `output_config.effort: low`.

**Cost per month, about 30 people** (list prices checked 2026-11-29: Haiku 5.5 $0.10 in,
$0.50 out per million tokens; bge-small $0.020 per million, with 10,000 free neurons a
day on Workers AI). These are estimates from assumed volumes, not measurements. **Ask moved
to Sonnet 5.5 with web search on 2026-12-12, so its row below is out of date and low**: longer
answers on a dearer model, plus a charge per web search. The 100 a day cap is still the
ceiling; check the current list prices before switching it on and replace the row.

| Feature  | Assumed use                                   | Typical        | Ceiling           |
| -------- | --------------------------------------------- | -------------- | ----------------- |
| Ask      | 650 questions, 3,000 tokens in, 600 out       | about $0.40    | $1.80 (100 a day) |
| Pictures | 100 pictures, 1,600 in, 800 out (once each)   | about $0.06    | per upload        |
| Meaning  | 3,000 rows once, then changes; 1,000 searches | $0 (free tier) | about $0.02       |
| **All**  |                                               | **under $1**   | **about $2**      |

Sources: [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/),
[Vectorize pricing](https://developers.cloudflare.com/vectorize/platform/pricing/),
[D1 SQL](https://developers.cloudflare.com/d1/sql-api/sql-statements/),
[D1 import and export](https://developers.cloudflare.com/d1/best-practices/import-export-data/).

Guides (2026-12-03): a guide that has never been published (`wiki_pages.unpublished = 1`) and any saved draft are not indexed; the guide indexer reads the live columns only.
