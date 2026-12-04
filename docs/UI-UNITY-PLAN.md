# UI unity plan

One source of truth for style across the whole hub, and a gate that keeps it that way. Started
2026-12-03. The rulebook is `docs/DESIGN.md` "Tokens"; this file is the plan, the numbers and the
status.

## Why

The hub grew fast, one feature branch at a time. Each one looked right on its own, but the values
drifted: nine font weights, 24 line heights, 14 trackings, spacing off the 4px grid, seven raw
radii, hand-written rings, 25 `z-index` numbers with no scale and 55 different media-query
widths. A visitor does not see any one of those. They see an app that feels slightly different
from screen to screen. The fix is one set of tokens, every component reading them, and a check
that fails when a raw value comes back.

## Where it stands (measured 2026-12-03 by `npm run ui:tokens -- --report`)

553 styled files (`<style>` blocks and `.css` files under `src`), 445 of them with at least one
raw value. Raw values where a token should be, by area and kind:

| Area    | Files | weight | lineHeight | tracking | fontSize | space | radius | shadow | duration | zIndex | color | breakpoint | Total |
| ------- | ----: | -----: | ---------: | -------: | -------: | ----: | -----: | -----: | -------: | -----: | ----: | ---------: | ----: |
| kit     |    84 |    219 |         84 |       17 |       12 |   195 |     44 |     91 |       18 |     13 |    24 |         29 |   746 |
| public  |    79 |    208 |        162 |       67 |       50 |    94 |     37 |     54 |       46 |      8 |    83 |         20 |   829 |
| team    |    91 |    252 |         71 |        9 |       11 |   156 |     14 |     62 |        2 |      8 |     3 |         35 |   623 |
| admin   |   107 |    174 |         33 |        4 |        1 |    98 |     11 |     31 |        0 |      6 |     5 |         25 |   388 |
| academy |    84 |    184 |         29 |        8 |        9 |   200 |     34 |     38 |        9 |      2 |   102 |         33 |   648 |
| all     |   445 |   1037 |        379 |      105 |       83 |   743 |    140 |    276 |       75 |     37 |   217 |        142 |  3234 |

The commonest raw values:

- **weight** 700 x482, 600 x379, 500 x62, 650 x57, 800 x34, 400 x20
- **lineHeight** 1.5 x49, 1.2 x48, 1.3 x46, 1.25 x41, 1.4 x40, 1.45 x34, 1.15 x26, 1 x21
- **tracking** -0.01em x25, -0.02em x22, -0.015em x14, -0.03em x11, 0.04em x9
- **space** 2px x173, 6px x116, 4px x107, 8px x63, 10px x36, 3px x36, 12px x33, 5px x27, 7px x17
- **radius** 6px x27, 3px x27, 999px x21, 2px x20, 8px x15, 4px x10
- **shadow** `inset 0 0 0 1px var(--ln2)` x26, `inset 0 0 0 1px var(--ln)` x23,
  `inset 0 0 0 2px var(--ln2)` x18, `inset 0 0 0 2px var(--acc)` x14
- **duration** 200ms x11, 700ms x9, 300ms x5
- **color** `#fff` and `#ffffff` x85, `rgba()` and `rgb()` x27, `#032868` x8
- **breakpoint** 1100px x15, 900px x13, max 719px x10, max 639px x10, 768px x10, max 479px x8

What each area covers (the exact folder list is `AREA_RULES` in `scripts/ui-tokens-lib.mjs`):

| Area    | Baseline                         | Folders                                                                                                                                                                                                   |
| ------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| kit     | `scripts/ui-tokens/kit.json`     | `src/app.css`, `components/ui`, the root-level components (`components/*.svelte`), `src/lib/editor`, root route files (`+error.svelte`)                                                                   |
| public  | `scripts/ui-tokens/public.json`  | `components/blocks`, `public`, `site`, `signin`, `go`, `src/routes/(public)`                                                                                                                              |
| team    | `scripts/ui-tokens/team.json`    | `components/team`, `live`, `console`, `home`, `notices`, `profile`, `pwa`, `thanks`, `tours`, `gear`, `panic`, `events`, `feedback`, `recap`, `src/routes/(team)` except `my/learn`, `src/routes/worship` |
| admin   | `scripts/ui-tokens/admin.json`   | `components/admin`, `content`, `wiki`, `library`, `search`, `social`, `health`, `minors`, `src/routes/(admin)`                                                                                            |
| academy | `scripts/ui-tokens/academy.json` | `components/desk`, `practice`, `stream`, `slides`, `trainers`, `game`, `courses`, `academy`, `training`, `src/routes/(team)/my/learn`                                                                     |

## The waves

**Wave 0, foundation (one session, alone).** The tokens (weight, line height, tracking, the half
spacing steps, `--r-hair` and `--r-xs`, the rings, the `--z-*` layers, `--white` and `--black`),
the gate with its five baselines, and the rulebook. No component is swept; the only change to
components is `--r-md` becoming `--r-sm` (the same 10px). Nothing in wave 1 starts until this is
merged.

**Wave 1, five area sweeps (five sessions, in parallel).** One session per area replaces raw
values with tokens in its own folders and lowers its own baseline. Because each area has its own
baseline file and its own folders, the five never edit the same file. The kit session goes
carefully: every other area renders through it.

**Wave 2, rendered consistency and best practice (after wave 1 is merged).** Tokens make the
values agree; they do not make the screens agree. This pass looks at the rendered hub, page by
page at 375 and 1280, both themes and Large text: the same component used for the same job, one
heading step per level, aligned edges and shared gaps, focus rings and target sizes, contrast,
reduced motion. It also clears the `raw-ok` list (each one justified or removed) and decides
whether the scale has a real gap.

## Sweep method (wave 1)

1. Run `npm run ui:tokens -- --report --area <yours>` for the worst files, and
   `npm run ui:tokens -- --file <path>` for the lines in one file.
2. Replace by the "Raw value to token" table in DESIGN.md. Exact matches first (700, 600, 4px,
   8px, 12px, 999px, the rings): these change nothing on screen.
3. Then the snaps (3px, 5px, 7px, 11px, 14px, 18px, 650, the off-set breakpoints). Where a snap
   changes a rendered size, look at the page at 375 and 1280 wide, in both themes and in Large
   text. If the snap makes it worse, pick the other neighbour; if both are wrong, it is a
   `raw-ok` with a reason, and a note for wave 2.
4. Never change behaviour or markup in a sweep: styles only. No new components, no renamed
   classes, no moved elements. A problem you notice goes in your hand-over note, not in the PR.
5. Layers: a raw `z-index` of 4 or more takes the `--z-*` name for what the element is. Check the
   thing it had to sit above still sits above it.
6. Colour: `#fff` on a colour that never changes is `--white`; on a button, tile or lamp it is
   the theme ink that already exists. Simulators keep their palette as named custom properties
   at the top of the component.
7. Run the gates. Then `npm run ui:tokens -- --update` and commit your area's baseline in the
   same PR. A baseline only ever goes down; if the gate says a count rose, fix the file.
8. Stay in your area. A raw value you find in another area's folder is that session's.

## What the gate does not see

Wave 2 looks for these by eye and by script:

- Raw values in `style=""` attributes and in TypeScript (canvas drawing, inline styles).
- Widths, heights and grid tracks (geometry, not rhythm).
- A token used for the wrong job (a card radius on a chip).
- Custom properties a component defines for itself. That is the right place for a simulator's
  palette, and the wrong place to hide an off-scale number.

## Status

Finished 2026-12-03. All five baselines are at zero and stay there (`npm run ui:tokens`). The
rendered audit that closed the plan, with what it fixed and what it left, is `docs/UI-AUDIT.md`;
the wave 2 plan, the decisions and the nine briefs are in `docs/ui-unity/`.

| Wave | Piece                                                | Baseline at start | Now | PR               | State |
| ---- | ---------------------------------------------------- | ----------------: | --: | ---------------- | ----- |
| 0    | Foundation: tokens, gate, rulebook                   |                 - |   - | #336             | Done  |
| 1    | Kit and shell (`kit.json`)                           |               746 |   0 | #342             | Done  |
| 1    | Public (`public.json`)                               |               829 |   0 | #344             | Done  |
| 1    | Team (`team.json`)                                   |               623 |   0 | #340             | Done  |
| 1    | Admin (`admin.json`)                                 |               388 |   0 | #338             | Done  |
| 1    | Academy (`academy.json`)                             |               648 |   0 | #339             | Done  |
| 1    | Three fixes found live after the sweeps              |                 - |   - | #341             | Done  |
| 2.0  | Phone kit (DESIGN.md "Phone kit")                    |                 - |   - | #345             | Done  |
| 2.1  | My Sundays, can't make it, Get set up, swaps         |                 - |   - | #354             | Done  |
| 2.2  | Sunday itself: booth, checklist, the live run        |                 - |   - | #350             | Done  |
| 2.3  | Schedule, Team and Me on a phone                     |                 - |   - | #347, #348, #353 | Done  |
| 2.4  | The Academy on a phone                               |                 - |   - | #355             | Done  |
| 2.5  | The leader's queue: Today and Needs you              |                 - |   - | #346, #352       | Done  |
| 2.6  | Leaders' desk work: Schedule, People, Content, Setup |                 - |   - | #351, #357, #358 | Done  |
| 2.7  | Public pages and sign-in, phone first                |                 - |   - | #356             | Done  |
| 2.8  | Reading and finding: guides, library, search         |                 - |   - | #349             | Done  |
| 2.9  | Rendered audit of the whole app, fixes, close-out    |                 - |   - | #359, #360, #362 | Done  |

What the audit left open is listed in `docs/UI-AUDIT.md` under "Left" and "For Nathan".
