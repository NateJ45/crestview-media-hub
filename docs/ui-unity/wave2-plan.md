# Wave 2 plan (decided with Nathan 2026-12-03)

Rule: the phone layout is designed FIRST, from iOS references on Mobbin, for every volunteer screen and for the
coordinator's queue and fill-a-gap. Desktop is the adaptation. Desk work for coordinators stays responsive: usable
on a phone for a quick fix, not redesigned for it. Same app, routes, components and tokens; no second codebase.

Every brief: phone design and its references first, then desktop; today's behaviour verified against current
main (never the old checkout); each change sized S, M or L; anything that changes a hub rule, an email or a
Sheet write is listed under "Needs Nathan" and is NOT built until he says yes.

Order. 2.0 goes first and alone (everything else uses its components). 2.1 to 2.8 then run in parallel on
disjoint files. 2.9 is last.

| #   | Session                     | Phone first?      | Screens                                                                                                                                                                                                                                                     |
| --- | --------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.0 | Phone kit and kit decisions | yes               | Docked action bar; one bottom sheet; compact phone list row; chip filter row; sub-views as chips; "More" sheet; phone page header; one chip/status component; empty and zero states; card header rule; radius steps (10/12/14/16) decision; settings layout |
| 2.1 | My Sundays and answering    | yes               | `/my` home, next-Sunday card, confirm, can't make it, find cover, answer an ask, offers, swaps, away dates, first run and Get set up                                                                                                                        |
| 2.2 | Sunday itself               | yes               | "I'm here", checklist, This Sunday boards, run of service, live Sunday (follower side), help and report a fault                                                                                                                                             |
| 2.3 | Schedule, team and me       | yes               | `/my/rota`, calendar, events and shoots, directory, profile and details, settings, notifications inbox, news, gear, thanks, feedback                                                                                                                        |
| 2.4 | Academy                     | yes               | Learning home, course, lesson and check, each question type, feedback, result, paths, progress, badges and moments, practice, trainers' chrome                                                                                                              |
| 2.5 | Coordinator queue           | yes               | `/admin` Today and "Needs you", fill a gap and ask in turn, swap and offer approval, enquiries board on phone, live run control                                                                                                                             |
| 2.6 | Coordinator desk work       | responsive        | Schedule grid and draft, people table and record page, roles, training matrix and board, report and health, content lists, page, guide and course editors, media library, switches, logs                                                                    |
| 2.7 | Public and sign-in          | phone and desktop | Home, creative, watch, learn, Try dialog, sign-in and code, passkey, 404, privacy                                                                                                                                                                           |
| 2.8 | Reading and finding         | yes               | Guides home and guide page, document library, search and the answer card, glossary                                                                                                                                                                          |
| 2.9 | Final rendered audit        | n/a               | Every route at 375 and 1280, both themes, Large text; consistency between areas; fixes                                                                                                                                                                      |

Inputs: research notes on shipped apps (Mobbin screens and flows for the kit, public, team, admin and Academy
areas, plus an image search of shipped scheduling apps; best scheduling evidence: Planning Center, Sling). The
notes themselves are kept outside the repo; each brief links the screens it relies on.
Known weak spots in the evidence: rota grid on phone, training matrix, auto-schedule preview, simulators, offline state, install to home screen. Briefs must say "judgement" where they rely on it.

## File overlaps (who edits what)

Parallel sessions share a few files. Each has one owner; others ask the owner or wait.

- `LiveDock.svelte` and `LiveNow.svelte`: 2.5 owns the caller code (`{#if run.youAreCaller}` and `primary()` in the dock; the `.opts` row and take-over sheet in the bar). 2.2 owns the follower code (the `{:else}` follower branch of the dock, and the follower layout of `LiveNow`). **2.5 goes first on these two files**; 2.2 rebases on main after 2.5 merges and edits only its branch.
- `TopRail.svelte` (one line, the rail chip `href`) and `tours/data/team.ts` (the `my-sundays` entry only): 2.1 edits them. Nobody else touches either; 2.9 reads them.
- 2.1's "Back to Get set up" links need a `from=get-set-up` reader in `/my/details` (2.3) and `/my/learn` (2.4). 2.1 ships the links; 2.3 and 2.4 each add their small reader. Until both land, the link is simply not drawn from those pages.
- The social Week board, `(team)/my/social/+page.svelte`: **2.6 owns it**. 2.3 does not touch it.
- PR 341 is already on main and changed `LiveDock.svelte`, `LiveEnd.svelte`, `SundayBridge.svelte` and `admin-queue.ts`: last-item Go now asks to confirm, away names show as a count to anyone without `rota.read`, and the offers row carries its own date. Briefs that list those as bugs mark them "Done in PR 341" (2.2, 2.5); every session rebases on main before editing those four files.
- Kit files: only 2.0 edits `src/lib/components/ui/`. Other sessions send a request to 2.0 or build page-local and say so in their brief.

## Rulings on open points (orchestrator, 2026-12-03)

- `ActionBar`: the primary button sits on the right at every width. 2.6 follows 2.0 here, not its own request for the left.
- Tabs on phones: underline `Tabs` stays the default. `Tabs phone="chips"` is opt in, used only by 2.3 and 2.4 where the brief names the page.
- 2.4 lesson footer: uses `ActionBar` slots `back`, `primary`, `secondary`. If three buttons do not fit at 320px, the third goes in the overflow menu, never a second row.
- Decision 2.4-4 (optional `lesson` on exam questions): 2.4 owns the data field and the "Read again" link; 2.6 adds the lesson select to the question editor in `/admin/courses`.
