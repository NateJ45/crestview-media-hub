# Academy and team hub: job-first plan

Status: built (2026-11-30), one PR per phase (133 to 137). The volunteer check below is still to run. When a phase ships, move its
rules into DESIGN.md and docs/REFERENCE.md and mark the phase done here.

## Why

A volunteer opens the Academy with one question: "what do I need to know to do my job on
Sunday?" Today the answer is spread over seven kinds of thing they have to understand first:
courses, job paths, guides, practice drills, three trainers, progress and Churchfront. Each
one is good. Together they read as a catalogue of features, not a place to learn a job.

## What the audit found

1. **Seven kinds of learning, sorted by kind, not by job.** Paths (`/my/learn/paths`),
   Courses, Guides (`/wiki`), Practice, the three trainers (desk, slides, stream), Progress and
   Churchfront. The trainers have no tab and sit under "Academy > Job paths > Practice", so
   they are hard to find unless you already know they exist.
2. **"Something's wrong?" has five entrances and three destinations.** `/my`, `/my/checklist`,
   `/my/learn`, `/wiki` and `/my/gear` each offer it, pointing at the report form
   (`/my/problem`), the troubleshooting guides (`/wiki/troubleshooting`) or the panic cards
   (`/my/help`). Mid-service, a volunteer should meet one door.
3. **Progress shows in four places.** `/my` (Your year, Your path), the Academy bento,
   `/my/learn/progress`, and the Milestones on `/my/learn/courses`.
4. **The Academy home has no single lead.** About nine blocks: next step, level, badges,
   courses, a trainer, progress by job, something's wrong, practice, new in the guides and
   Churchfront.
5. **`/my` has seven cards in its side column** (cover asks, open jobs, something's wrong,
   your year, your path, news, dates) beside the next Sunday and getting started.
6. **`/my/training` (the "what can you do?" form) sits apart from the paths** it feeds.
7. **The join key already exists.** Guide sections (`src/lib/wiki/sections.ts`: sound,
   slides, stream, cameras, creative), trainers (`trainerForJob`), path jobs
   (`TRAINING_JOBS`) and panic cards (`src/lib/panic.ts`) all line up by job. Grouping by job
   needs mapping, not new content.

## The shape we want

**One question per screen, answered by job.**

### Academy: four tabs instead of five

| Tab      | What it holds                                                                                                                                     | Replaces                                        |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Home     | One lead card, "Your next step" (one step, one Start button), then a row of your job tiles, then quiet links to the Library                       | the bento                                       |
| My jobs  | One page per job (below)                                                                                                                          | Paths, the trainer pages' place, `/my/training` |
| Library  | Shelves by job (2026-12-03): courses as cards, then practice, guides and fixes; a search or the Guides and Practice chips give one sortable table | Courses tab, Guides tab                         |
| Progress | Level, badges, XP, your year: the only place numbers live                                                                                         | Progress, course Milestones, Your year on `/my` |

### A job page (`/my/learn/paths?job=sound` grows into this)

Four sections, in order, on one page with in-page `Tabs` on phones:

1. **Path**: the steps you have now, with the next one marked (today's PathTrack).
2. **Practise**: that job's trainer and its drills. Photo and Video show their courses here.
3. **Guides**: that job's guide section, most used first.
4. **If something goes wrong**: that job's panic cards, linking to the one help page.

"Already know this job? Tell us" replaces `/my/training` as a button on the page (same form,
same `trainingUpdate` action).

### One help door

`/my/help` becomes the only "Something's wrong" destination: panic cards grouped by job at the
top, "Look it up" (troubleshooting guides) under them, and "Report it" (the problem form) last.
Every other card points here. Coordinators' "who to grab" stays a role.

### `/my` gets lighter

Keep the next Sunday, cover asks and getting started. The side column keeps Can you cover?,
Open jobs and one line for your path ("Next: Shadow a Sunday"). News moves to For you, Your
year moves to Progress, the help card becomes the one help door link, and Dates and calendar
folds into My details.

## References (UI library, `G:\03 Projects\_UI-Reference\ui-catalogue`)

Patterns taken from several sources, none copied:

- **Brilliant** (web, screens 11 and 12): home leads with ONE recommended course and a single
  Start button; the path view pairs a course summary with the next lesson card. Our "Your next
  step". `media/apps/01M8KHSEVJ7EW0RG4QXJZT0ABA/`
- **Mimo** (screen 7): "career path" and "course" as two clearly labelled card types on one
  screen. Our job tiles versus Library items. `media/apps/01M68BVR9ZN7TPF0WY8N8X6RB8/`
- **MasterClass** (screen 18): three-tab bar of Home, My Progress, Library, with "Continue,
  lesson 1 of 17" near the top. Close to our four tabs. `media/apps/01M4ZYCNMP1MHK6VP99ZNREX6N/`
- **Shopify** (screens 10 and 11): one search with filter tabs mixing kinds of result. Our
  Library chips. `media/apps/01M676MWHV5NXQXNM1MFQYH5WC/`
- **Knowledge Base and File Management Interface** (designs): folder tree beside cards and a
  table, for the Library at desktop width.

Not taken: streak counters, premium banners, leagues (the game layer rules forbid them).

## Phases

Each phase is one PR, with its tours re-pointed (keep `data-tour` keys or raise the tour
`version`), DESIGN.md updated, and checked at 320px, both themes and Large text.

1. **One help door.** (Built 2026-11-30; DESIGN.md "One help door".) Point every "Something's wrong?" at `/my/help`; give it the three
   layers. Small, and it helps on a Sunday morning straight away.
2. **Academy home with one lead.** (Built 2026-11-30; DESIGN.md "Academy".) Replace the bento with "Your next step" plus job tiles plus
   Library links. Move Milestones and Your year to Progress.
3. **Library tab.** (Built 2026-11-30; DESIGN.md "Library".) Merge Courses and Guides behind chips; Churchfront becomes a filter, not
   a page of its own (keep its route as a redirect).
4. **Job pages.** (Built 2026-11-30; DESIGN.md "Job pages".) Grow `/my/learn/paths?job=` into the four-section page; move the trainers'
   breadcrumb to "Academy > My jobs > Sound"; fold `/my/training` in as a button and redirect.
5. **Lighter `/my`.** (Built 2026-11-30; DESIGN.md "Page templates", `/my` board.) Trim the side column as above.
6. **Reading progress.** (Built 2026-12-02; docs/REFERENCE.md and DESIGN.md "Reading progress".) A percent and "Pick up where
   you left off" on every guide and lesson, "Hop back in" on the home, "What you have done" on Progress, and a
   small capped XP for guides read.

## Check with real volunteers (before phase 2, and again after phase 4)

Twenty minutes each, two or three people, one new and one experienced. Watch, don't help:

1. What is the next thing you should learn?
2. The band's vocal mic is silent mid-song. Where do you go?
3. Find how to put the words on screen for a new song.
4. Practise on the sound desk without being in the booth.
5. How far along are you?

Note where they tap first and where they hesitate. A task that takes more than two taps from
the Academy home is the next thing to fix.
