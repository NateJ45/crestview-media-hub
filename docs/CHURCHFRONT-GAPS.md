# Churchfront gap list (2026-12-04)

A read-only walk through the signed-in Churchfront app, listing the features a media team gets there and
whether the hub has them. Features only, in our own words. Nothing of theirs is copied: no lesson text,
checklist wording, templates, branding or design. Where their content is the value (courses, talks, pads,
their checklists), the hub links to it through the Churchfront picks (`links` documents) and nothing else.

## What the app holds

| Section                 | What it does for a team                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Home                    | A setup checklist for the church, a suggested-training strip, a news feed of videos                                                  |
| Learn                   | A big catalogue of courses, training videos and talks, filtered by area, level, who it is for and gear                               |
| Training                | Leaders assign courses to people, with due dates; a board shows who has nothing assigned, who is in progress, who is past due        |
| Library                 | The church's own training: record a walkthrough on a phone, build a short course, add a YouTube link                                 |
| To-dos                  | Team tasks with a person, a team, a type and a due date; views for mine, everyone, unassigned, done; list, month and a calendar feed |
| Checklists and routines | Startup, shutdown, quality and onboarding checklists per position, runnable on a schedule, rolled into a Sunday summary              |
| Issues                  | Report a problem with a severity; a board moves it new, being fixed, waiting, fixed                                                  |
| Teams and services      | Services and events, positions, teams and coloured to-do types                                                                       |
| Knowledge               | Written how-tos (SOPs) the team reads                                                                                                |
| System, Spaces          | Venues, rooms, gear with photos, a schematic and a floor plan                                                                        |
| People                  | Team list with roles and invites                                                                                                     |
| Toolkit                 | Recommended gear and upgrade plans                                                                                                   |
| Chat, Help              | Team chat and a help desk                                                                                                            |
| Apps, Downloads         | Their own Mac apps; free pads and AI skill files                                                                                     |
| Coaching, Shop          | Paid calls and a store                                                                                                               |

## Verdicts

| Feature                                                                | Hub today                                                                                                                                                     | In flight                                                         | Verdict                                                                                                 |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Course and talk catalogue                                              | Academy courses, Churchfront picks (`content/churchfront.ts`, `links` documents)                                                                              | none                                                              | Skip: their content is the value. The hub links to it. Leaders can add more links in Hub settings       |
| Assign training, due dates, progress board                             | Paths and leader sign-off (`/admin/paths`, `/admin/training`) cover the Sunday jobs; nothing assigns an arbitrary course, guide or link to people with a date | none                                                              | **Build** (hub name: "Assigned learning")                                                               |
| Team to-dos (assignee, team, type, due, list and month, calendar feed) | Nothing general. Shoots, faults and events each cover one kind of work                                                                                        | Media requests and slide deadlines cover requests and slides only | **Build** ("Team to-dos")                                                                               |
| Recurring routines (weekly, monthly, after-event)                      | Service checklists run from the rota; nothing repeats off the Sunday                                                                                          | none                                                              | **Build**, inside Team to-dos: a routine creates its to-do each period                                  |
| Issues board with severity and stages                                  | Faults on `/my/gear` and `/admin/faults`, panic cards, "Your reports"                                                                                         | gear upkeep                                                       | Skip: already covered                                                                                   |
| Knowledge base of how-tos                                              | Guides (`/wiki`), glossary, document library                                                                                                                  | none                                                              | Skip: already covered                                                                                   |
| Venues, rooms, gear, photos, floor plan                                | Gear, booth map, gear photos                                                                                                                                  | booth map                                                         | Skip: covered                                                                                           |
| Team chat                                                              | Chat (behind `teamChat`)                                                                                                                                      | chat                                                              | Skip: in flight                                                                                         |
| Church profile, goals, budget, upgrade plans                           | Not wanted (the hub is not a sales funnel); wishlist                                                                                                          | gear upkeep and wishlist                                          | Skip                                                                                                    |
| Team-made walkthrough videos                                           | Guides take pictures; the media library takes MP4s for public pages only                                                                                      | none                                                              | Skip for now: a guide can already link a YouTube video. Revisit if the leaders ask for phone recordings |
| People, roles, invites                                                 | Roles, Teams, Setup                                                                                                                                           | none                                                              | Skip: covered                                                                                           |
| Free pads, AI skill files                                              | Not applicable                                                                                                                                                | none                                                              | Skip: their downloads; link only if wanted                                                              |
| Mac apps, coaching, shop                                               | Not applicable                                                                                                                                                | booth bridge covers the live control side                         | Skip                                                                                                    |

## Build list, ranked for a small phone-first volunteer team

1. **Team to-dos and routines.** One list of the small jobs that fall between Sundays (replace a bulb, label the
   rack, update the lyrics folder), assignable to a person or open for anyone to take, with a due day, and
   recurring ones that appear on their own. Phone first, "mine" is the default view, a calendar feed for the
   person's own items.
2. **Assigned learning.** A leader picks a course, guide or link and gives it to some people with a gentle
   date; each person sees their own list under the Academy and in For you; leaders see who has started, who has
   finished and who might want a nudge. Calm words, never red, no public numbers.

Both ship as separate PRs. Item 2 is handed to its own session because it shares no files with item 1.
