# Shoot day plan (drafted 2026-12-06)

Event shoots (a Christmas Eve fellowship hour then a candlelit service, a concert, a baptism)
need more than a plain shot list. Volunteers should open the app on the day and see straight away
where to be, what to shoot and how. This plan builds on the shoot board, field cards and shot
spots (docs/REFERENCE.md "Shoot board", "Field cards", "Shot spots") and the home base.

Rules that hold throughout: nothing goes to the Sheet, nobody is emailed, archive never delete,
audit rows ids and counts only, first names only, never red, "Not yet" is neutral, every write
re-checks its capability and takes the person from `locals.rota`.

## 1. Shot list format (one parser, one component)

The shoot's `brief` stays plain text. Conventions, parsed by ONE pure function
(`parseShotList` in `src/lib/shot-list.ts`), never `{@html}`:

- A line ending in `:` (and nothing after it) is a section heading: `Fellowship 4:00:`. A time in
  the heading (`4:00`, `5pm`, `Before 4pm`) is pulled out and shown in tabular figures.
- A leading tag `Photo:`, `Video:`, `Both:` or `Detail:` (any case) becomes a chip with the job's
  icon, colour and word (`semantics.ts`, the Creative job colours; Detail and Both neutral).
- A leading `!` marks a must-have (a star beside the words "Must have").
- Words in brackets are a quiet note: smaller, muted.
- A leading `-`, `*`, `•` or `1.` is trimmed (old lists keep working); blank lines are ignored.
- Each shot has a key: a short hash of its normalised words, so ticks survive reordering but a
  reworded line starts unticked.

`ShotList.svelte` draws it everywhere (the shoot sheet, the shoot-day home card, the print view):
section headings with the time column, a fixed chip column so text aligns and wraps under the
text, "Show: All / Photo / Video" (defaults to the viewer's claimed job, with counts), the
progress line "8 of 25 got", and ticks when the viewer holds a spot.

## 2. Shot list editor (WYSIWYG with conventions)

Post a shoot and Edit get `ShotListEditor.svelte`: a small ProseMirror editor (the existing
dependency, its own tiny schema in `src/lib/shot-list-editor/`, not the guide editor's) that shows
the list as it will look while it is typed. Typing `Photo: `, `Video: `, `Both: ` or `Detail: `
at the start of a line turns into the chip; `! ` marks a must-have; a line ending in `:` then
Enter becomes a heading; brackets are drawn as the quiet note. A toolbar (Heading, Photo, Video,
Both, Detail, Must have; each also a key) does the same for people who do not know the
conventions, and pasting plain text parses them. It saves the same plain text (`serializeShotList`,
round-trip tested both ways), into the existing form field, so nothing else changes. "Edit as
text" swaps to the plain box for anyone who prefers it. Loaded with a dynamic import.

## 3. Shared ticks, upload date, tricky bits (migration)

One migration:

- `shoot_shot_ticks` (shoot_id, item key, person, ticked_at, archived_at; one live row per shoot
  and item). Anyone holding a live claim on the shoot may tick or untick, so the crew sees what is
  already got ("Got by Sam"). Only `src/lib/server/shot-ticks.ts` writes it.
- `shoots.upload_by` (optional date, default the day plus 3 in the form). Shown as "Upload by
  Sunday 27 December" on the sheet, the after card and the pipeline; a passed date is "Was due",
  never overdue, never red.
- `shoots.situations` (a short list of keys from `SITUATIONS`: low-light, candlelight, candids,
  food, stage, outdoor). Shown on the sheet and home card as "Tricky bits tonight" linking to the
  field card's matching section.

## 4. Templates

"Start from a template" on Post a shoot. `documents` kind `shoot-template` (one list document,
`ListEditor`, defaults in code: Christmas Eve and candlelight, Easter, baptism, fellowship meal,
concert), each with a name, kind, brief and situations. Edited under Content (`shoots.manage`),
listed in `content-registry.ts`. Picking one fills the form; nothing is linked afterwards.

## 5. Field card technique sections

Each field card gains `situations`: one section per `SITUATIONS` key with settings to copy and
tips, for photo and video separately (candlelight: high ISO, wide open, expose for faces, no
flash; candids: eye level for children, hands and details; video: lock white balance and
exposure, hold clips ten seconds, guard the audio). Code defaults, editable like the rest of the
card, "Being checked" until the card's own check is ticked. Anchors `#<key>` so a shoot links
straight to them.

## 6. Shoot day on home

Anyone holding a live claim on a shoot today gets a shoot-day lead card, on any day of the week,
whether or not the rota has a service that day:

- the evening before from 5pm: "Tomorrow: <shoot>", arrive time, kit reminders (charge
  batteries, empty cards), field card link;
- on the day: arrive by (start minus 15 minutes), where, who else is on it (first names), tricky
  bits, the shot list as `ShotList` with shared ticks and the section that fits the clock lit
  ("Now: Fellowship"), shot spots and field card links;
- after the end time: "I've uploaded" and the upload date.

When the person also has a rota station that day it joins their station (the Sunday `shoot` block
gains the full list) instead of being a second lead. With `teamFocus` off, the same card sits at
the top of My Sundays. The page re-asks every two minutes on a shoot day, like Sunday mode.

## 7. Reminders, from "how to prepare" to "back it up" (Nathan, 2026-12-06)

A short run of reminders for each person holding a live claim, so nobody has to remember the
lead-up. Each is a For you item and, with push on, a push (`push: true` in `KIND_META`, words in
`push-rules.ts`: the shoot's title, time and place and the person's own job only, never anyone
else's name; quiet hours and the daily cap still apply). Sent only from the 5-minute pull
(`runShootReminders`, never throws), once per person, shoot and step (`shoot_reminders`, unique
index, a guarded insert), and never for a step whose moment has passed by more than its window
(a claim made the night before gets the eve and day reminders, not the "a few days out" one).

| Step     | When (church clock)                                                                | What it says                                                                                                                                                                    |
| -------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `soon`   | 3 days before, 6pm                                                                 | What it is and when; book the church camera on Kit bag; read the tricky bits on your field card                                                                                 |
| `prep`   | the day before, 5pm                                                                | How to prepare: charge batteries, empty or format cards, pack a spare, read the shot list, check where to stand; links to the field card's "Before you go" ticks for this shoot |
| `go`     | 90 minutes before the start                                                        | Arrive by (start minus 15), where; the shot list is on your home screen                                                                                                         |
| `backup` | the end time plus 1 hour                                                           | Back up your cards tonight before you clear them                                                                                                                                |
| `upload` | the day before `upload_by`, 6pm, only if not marked uploaded                       | Pictures due tomorrow, with the upload link; calm words, never "late"                                                                                                           |
| `kit`    | the day after the shoot, 10am, only if they still hold a Kit bag loan taken for it | Bring the kit back when you can                                                                                                                                                 |

Words are a `documents` list (kind `shoot-reminder`, one item per step, `{title}`, `{time}`,
`{place}`, `{arriveBy}`, `{uploadBy}` tokens, code defaults, edited under Content with
`shoots.manage`), so the prep tips can change with the season. Leaders (`shoots.manage`) get one
hub-only Needs you row when a shoot within 3 days still has open spots ("Christmas Eve still needs
1 person"), never pushed. A person's own Notifications settings can turn the shoot reminders off
(stored in D1 with the other notice choices, never localStorage). Tests use a fake clock, a fake
sender and placeholder names.
