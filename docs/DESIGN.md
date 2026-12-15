# Media hub design system

The spec for how the hub looks and behaves. Tokens live in `src/app.css`; components in
`src/lib/components/ui/`. Change this file in the same commit as either.

## Who it is for

The team is trending to 14 to 50 year olds (decided 2026-11-22); most older volunteers stay on
paper and email. The hub is built for that group, **phone first**, and feels easy and modern.
Nobody gets a lesser version:

- **Everyone:** WCAG AA contrast, a visible focus ring, reduced motion respected, colour always
  beside a word, keyboard reachable, 44px targets on touch screens.
- **Recruits (14 to 30):** judge in seconds whether it feels current and cared for. They want to
  know what a job involves, how much time it asks, and that they would be part of a team.
- **Older volunteers:** the **Text size** setting ("Large": 18px body, 52px buttons, 56px rows,
  the first-version sizes) stays and must keep working on every screen.

## Principles

1. **Sunday first.** Every signed-in screen answers "what do I need to do, and when?" before
   anything else. The next Sunday, your job and your time sit at the top.
2. **Say it plainly.** Sentence-case labels, real words ("I can't make it"), no jargon, no
   eyebrow labels in capitals. Numbers come with what they count ("6 open slots").
3. **Colour means something, and always has a label.** Job and service colours carry
   meaning; the name sits beside them every time.
4. **Calm surfaces, one strong action.** One primary button per view. Cards are white on a
   warm page with a hairline, not heavy shadows.
5. **Real people, real place.** Approved photos of Crestview worship, never stock. Story
   pages lead with people and what the job feels like.
6. **Easy at any size.** 16px body, 14px secondary, 40px controls (44px on touch), AA contrast, a
   worded Large setting.
7. **Alive, quick and calm.** Everything you press answers, pages glide, the phone gets the same
   polish as the desktop. Motion shows where you are and what changed; reduced motion removes it.
8. **A site outside, a dashboard inside, an app on phones** (detail in "Frame").
9. **One lead per screen.** One element is plainly the biggest and first (the hero, the sign-up
   form, the next Sunday); the cards around it differ in weight.
10. **Dense, not small.** Density comes from layout and hierarchy (card header rows, equal-height
    cards, charts with their numbers written on them), never from text below the type scale (13px
    only for table meta, chips and timestamps).

## References (patterns taken, never branding, text or assets)

| Reference                                                                                                                                        | What we took                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Monarch Money dashboard](https://www.monarchmoney.com/)                                                                                         | Nathan's benchmark for the dashboards (2026-11-21): cards fill the whole area beside the sidebar with one small even gutter, a slim greeting header, a dense 2 to 3 column grid of data cards, each with a header row (title, an inline figure, a control on the right), charts, KPIs and lists inside, quiet surfaces. |
| [Mobbin: Monarch web](https://mobbin.com/apps/monarch-web-e2ba5380-9158-431d-be3d-d1240cac5b50/059e8286-00cd-47db-b331-53aab48b48fb/screens)     | Refinement pass (2026-11-21): the summary band from Cash flow (headline numbers in one card split by hairlines, value over label), the header link with a chevron that stays on the title row, the getting-started card with its ring beside the words.                                                                 |
| [Mobbin: Asana web and iOS](https://mobbin.com/apps/asana-ios-28e10fa0-1b70-43c7-a808-bbcd050beef2/6c0f618e-214b-44a8-a0d8-0144d588df75/screens) | Status chip beside each progress row (portfolio dashboard: "On track" plus a bar plus a figure), assignee rows (initial, name, why), and the iOS card header that keeps its control on the right at phone width.                                                                                                        |
| [Mobbin: Notion web](https://mobbin.com/apps/notion-web-33c9cc81-4dd5-46cd-8a0b-15d46b137668/17ff231d-68df-43ef-9952-f2a4d677318d/screens)       | The welcome checklist: square ticks with a title and a line of explanation, and a tinted callout with an icon for the one thing to remember.                                                                                                                                                                            |

- Other features took patterns from Planning Center, Notion, Ghost, GitBook, Linear and Stripe
  docs; the feedback pieces (toasts with Undo, busy buttons, a loading bar) follow Asana, Gmail
  and Linear. Left out on purpose: hover-only controls, floating selection toolbars, autosave to
  a live page, Cmd+K as the only way to search.
- Younger volunteers want clear roles and time asks, visible impact, serving with others
  ([Red Cross](https://www.redcross.org/red-cross-youth/news/2025/the-gen-z-volunteer-blueprint--how-nonprofits-can-recruit-and-in.html), [VolunteerHub](https://volunteerhub.com/blog/recruit-young-adults)).
- The rendered audit of the whole hub (2026-12-03, wave 2.9: every screen, six kinds of visitor,
  what was fixed and what was left) is `docs/UI-AUDIT.md`. Read its "Left" rows before starting a
  design pass; the 2026-12-01 audit it replaced is in that file's git history.

## Tokens

Every font size, weight, line height, tracking, space, radius, shadow, duration, layer and colour
in the hub comes from a custom property in `src/app.css`. This section is the one rulebook for
them: the scales, when to use each step, and what a raw value becomes. `npm run ui:tokens` holds
the line (see "The gate and the escape hatch"). Older sections further down still quote raw
numbers in places (a 650 weight, a 768px or 1100px layout change): they describe the code as it
was written, and where they differ from this section, this section wins.

### The scales at a glance

| Scale       | Tokens                                                                                                                                                                                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Font size   | `--t-xs` 13, `--t-sm` 14, `--t-base` 16, `--t-md` 18, `--t-lg` 20, `--t-xl` 26, `--t-2xl` 28 to 32, `--t-display`; public pages `--pub-*` and `--ps-*` ("Type" below); the booth TV only `--t-tv-hero`, `--t-tv-xl`, `--t-tv-lg`, `--t-tv-md`, `--t-tv-sm` ("Booth TV") |
| Weight      | `--w-regular` 400, `--w-medium` 500, `--w-semi` 600, `--w-bold` 700, `--w-heavy` 800                                                                                                                                                                                    |
| Line height | `--lh-none` 1, `--lh-tight` 1.1, `--lh-head` 1.2, `--lh-snug` 1.3, `--lh-body` 1.45, `--lh-read` 1.6                                                                                                                                                                    |
| Tracking    | `--track-tight` -0.02em, `--track-head` -0.01em, `--track-caps` 0.04em; none is `normal`. The hub look: -0.035em and -0.02em                                                                                                                                            |
| Space       | `--s-h` 2, `--s-1` 4, `--s-1h` 6, `--s-2` 8, `--s-2h` 10, `--s-3` 12, `--s-4` 16, `--s-5` 20, `--s-6` 24, `--s-8` 32, `--s-10` 40, `--s-12` 48, `--s-16` 64                                                                                                             |
| Radius      | `--r-hair` 3, `--r-xs` 6, `--r-sm` 10 (controls; `--r-btn` is the same step), `--r-lg` 14 (surfaces), `--r-xl` 28, `--r-pill`                                                                                                                                           |
| Rings       | `--ring`, `--ring-firm`, `--ring-2`, `--ring-acc`, `--ring-warn`, `--ring-gap`, ring widths `--ring-w-1`, `-1h`, `-2`, `-3`, `-4`, `-6`                                                                                                                                 |
| Elevation   | `--elev-flat`, `--elev-raised` (`--e-1`), `--elev-lifted` (`--e-2`), `--e-3` ("Depth and surfaces")                                                                                                                                                                     |
| Motion      | `--dur-1` 120ms, `--dur-swap` 160ms, `--dur-2` 200ms, `--dur-move` and `--dur-sweep` 220ms, `--dur-3` 280ms, `--dur-count` 520ms, `--ease-*` ("Motion")                                                                                                                 |
| Layers      | `--z-sticky` 10 up to `--z-drag` 110 ("Layers" below)                                                                                                                                                                                                                   |
| Colour      | the tables under "Colour", plus `--white` and `--black`                                                                                                                                                                                                                 |

All of these are the same in light, dark and booth dim, and in Compact, Standard and Large, except
the font sizes and `--lh-body` (density tokens, see "Text size"). The hub look ("Theme") changes
only colours, shadows, the faces and the two heading trackings, never a size or a space.

**When to use each step**

- **Weight.** `--w-regular` body and meta. `--w-medium` public headlines and a value that should
  stand a little above its label. `--w-semi` labels, buttons, row names, chips. `--w-bold` page
  titles, section headings, card and form-group titles (`Card`, `SettingsGroup`; one weight for
  both since the 2026-12-11 consistency audit), group labels, big numbers. `--w-heavy` public display type
  only, never in the signed-in areas. One clear step between a thing and the thing it sits over;
  no in-between weights.
- **Line height.** `--lh-none` one-line labels, numerals, icon rows. `--lh-tight` display type and
  big numbers. `--lh-head` headings and titles. `--lh-snug` two-line labels, card text, captions.
  `--lh-body` running text (it follows the text size: 1.5 Large, 1.4 Compact). `--lh-read` long
  reading (guides, lessons).
- **Tracking.** `--track-tight` display and large headings (`--t-2xl` and up). `--track-head`
  headings. `--track-caps` uppercase labels. Everything else is `normal`.
- **Space.** The 4px scale for padding, margins and gaps; the half steps (`--s-h`, `--s-1h`,
  `--s-2h`) only for tight insets inside a control or chip (icon to word, chip padding), never
  between cards or sections. `--gutter` and `--card-pad` stay the page and card gaps; public
  pages use only `--pub-*` spacing. `0`, a `1px` hairline nudge, percentages and `em` are legal
  as written.
- **Radius.** `--r-hair` bars, tracks, focus marks. `--r-xs` chips, tags, small insets, `kbd`.
  Two visible steps (2026-12-03): `--r-sm` 10px for controls (inputs, buttons through `--r-btn`,
  small tiles) and `--r-lg` 14px for surfaces (cards, sheets, drawers, the page panel).
  `--r-xl` hero media. `--r-pill` badges and fully round ends. A circle is `50%`.
- **Rings** (a hairline drawn as a box-shadow, so it takes no layout space). `--ring` a quiet
  edge (1px `--ln`). `--ring-firm` a control's edge (1px `--ln2`). `--ring-2` a chosen or pressed
  neutral thing (2px `--ln2`). `--ring-acc` the selected one (2px `--acc`). `--ring-warn` needs a
  look (2px `--warn`). `--ring-gap` the cut-out around an avatar or dot on a card (2px `--sf`,
  outside). A stripe along one edge in a token colour (`inset 3px 0 0 var(--sky)`) is legal as
  written, because its colour is the job or state it marks. Real shadows are the elevation
  tokens only. **A ring in any other colour** (2026-12-03, audit L12) is a width token plus the
  colour: `box-shadow: [inset] 0 0 0 var(--ring-w-2) <colour>` (a token, `currentColor` or a
  `color-mix`). Widths: `--ring-w-1` 1px, `--ring-w-1h` 1.5px, `--ring-w-2` 2px, `--ring-w-3` 3px,
  `--ring-w-4` 4px, `--ring-w-6` 6px (a page-colour cut-out). `ui:tokens` accepts that shape; a
  ring in a width of its own (`cqw`, 2.5px, 8px) keeps `raw-ok`.
- **White and black.** `--white` and `--black` are the same in every theme: text and marks ON a
  colour or on a picture. For a veil or tint write
  `color-mix(in srgb, var(--black) 40%, transparent)`. Text on a button is `--btnink`, on a
  console tile `--faceink`, on a kind bar `--kink`, on a lamp `--liveink` or `--nextink`: those
  change with the theme, so use them where they fit and `--white` only where the colour under
  it never changes. A drawn simulator (desk, stream, slides, practice art) may keep its own
  fixed palette, as named custom properties at the top of its component (`--knob: #c8102e`),
  never as a literal inside a rule.

### Raw value to token

The table the sweep works from, and the answer when a design hands you a number.

| Kind        | Raw value                                    | Token                                                                                                          |
| ----------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Weight      | 400, `normal`                                | `--w-regular`                                                                                                  |
|             | 500                                          | `--w-medium`                                                                                                   |
|             | 560, 600, 650                                | `--w-semi` (a heading at 650 takes `--w-bold`)                                                                 |
|             | 700, 750, `bold`                             | `--w-bold`                                                                                                     |
|             | 800, 900                                     | `--w-heavy` (public display type; in the signed-in areas `--w-bold`)                                           |
| Line height | 1                                            | `--lh-none`                                                                                                    |
|             | 1.04 to 1.15                                 | `--lh-tight`                                                                                                   |
|             | 1.2, 1.25                                    | `--lh-head`                                                                                                    |
|             | 1.3, 1.35                                    | `--lh-snug`                                                                                                    |
|             | 1.4 to 1.5                                   | `--lh-body`                                                                                                    |
|             | 1.55 and up                                  | `--lh-read`                                                                                                    |
| Tracking    | -0.015em and tighter                         | `--track-tight`                                                                                                |
|             | -0.005em to -0.01em                          | `--track-head`                                                                                                 |
|             | 0.01em to 0.08em on uppercase                | `--track-caps` (on mixed case: `normal`)                                                                       |
| Font size   | 12, 13px                                     | `--t-xs`                                                                                                       |
|             | 14, 15px                                     | `--t-sm`                                                                                                       |
|             | 16, 17px                                     | `--t-base`                                                                                                     |
|             | 18, 19px                                     | `--t-md`                                                                                                       |
|             | 20 to 22px                                   | `--t-lg`                                                                                                       |
|             | 24 to 28px                                   | `--t-xl`                                                                                                       |
|             | a `clamp()` of its own                       | `--t-2xl`, `--t-display`, or on public pages the nearest `--pub-*` / `--ps-*` step                             |
| Space       | 2px                                          | `--s-h`                                                                                                        |
|             | 3px                                          | `--s-h` or `--s-1`                                                                                             |
|             | 4px                                          | `--s-1`                                                                                                        |
|             | 5px                                          | `--s-1` or `--s-1h`                                                                                            |
|             | 6px                                          | `--s-1h`                                                                                                       |
|             | 7px                                          | `--s-1h` or `--s-2`                                                                                            |
|             | 8px                                          | `--s-2`                                                                                                        |
|             | 10px                                         | `--s-2h`                                                                                                       |
|             | 11, 12px                                     | `--s-3`                                                                                                        |
|             | 14px                                         | `--s-3` or `--s-4`                                                                                             |
|             | 16px                                         | `--s-4`                                                                                                        |
|             | 18px                                         | `--s-4` or `--s-5`                                                                                             |
|             | 20px                                         | `--s-5`                                                                                                        |
|             | 22, 24px                                     | `--s-6`                                                                                                        |
|             | 32, 40, 48, 64px                             | `--s-8`, `--s-10`, `--s-12`, `--s-16`                                                                          |
| Radius      | 2 to 4px                                     | `--r-hair`                                                                                                     |
|             | 6px                                          | `--r-xs`                                                                                                       |
|             | 8px                                          | `--r-xs` (a chip or inset) or `--r-sm` (a control)                                                             |
|             | 10px                                         | `--r-sm`                                                                                                       |
|             | 12px                                         | `--r-sm` (was `--r-btn` 12)                                                                                    |
|             | 14px                                         | `--r-lg`                                                                                                       |
|             | 16px                                         | `--r-lg`                                                                                                       |
|             | 18 to 40px                                   | `--r-xl`                                                                                                       |
|             | 99px, 999px, 9999px                          | `--r-pill`                                                                                                     |
| Shadow      | `inset 0 0 0 1px var(--ln)`                  | `--ring`                                                                                                       |
|             | `inset 0 0 0 1px` or `1.5px var(--ln2)`      | `--ring-firm`                                                                                                  |
|             | `inset 0 0 0 2px var(--ln2)` or `var(--ln)`  | `--ring-2`                                                                                                     |
|             | `inset 0 0 0 2px` or `3px var(--acc)`        | `--ring-acc`                                                                                                   |
|             | `inset 0 0 0 2px var(--warn)`                | `--ring-warn`                                                                                                  |
|             | `0 0 0 2px var(--sf)`                        | `--ring-gap`                                                                                                   |
|             | `[inset] 0 0 0 Npx <any colour>`             | `[inset] 0 0 0 var(--ring-w-N) <colour>` (1, 1h, 2, 3, 4, 6)                                                   |
|             | `0 0 0 1px var(--edge)` or `var(--ln)`       | `--elev-flat`                                                                                                  |
|             | a drop shadow of its own                     | `--elev-raised`, `--elev-lifted` or `--e-3`                                                                    |
| Duration    | 90 to 140ms                                  | `--dur-1`                                                                                                      |
|             | 150 to 180ms                                 | `--dur-swap`                                                                                                   |
|             | 200 to 240ms                                 | `--dur-2` (a thumb or indicator sliding: `--dur-move`)                                                         |
|             | 250 to 350ms                                 | `--dur-3`                                                                                                      |
|             | 400 to 700ms                                 | `--dur-count` if it is a number counting, else `--dur-3`                                                       |
| Colour      | `#fff`, `white`                              | `--white`, or the theme ink that fits (`--btnink`, `--faceink`, `--kink`)                                      |
|             | `#000`, `black`                              | `--black`                                                                                                      |
|             | `rgba(255, 255, 255, a)`, `rgba(0, 0, 0, a)` | `color-mix(in srgb, var(--white) a%, transparent)`, the same with `--black`; a veil over the page is `--scrim` |
|             | `#032868` and other brand or state hexes     | the token that holds it (`--chrome`, `--acc`, `--ok`...)                                                       |
| Layer       | 4 and 5 on something that is not sticky      | renumber inside the component, -1 to 3                                                                         |
|             | everything else from 4 up                    | the `--z-*` name for what it is ("Layers")                                                                     |

Where a snap changes a rendered size (3px to 4px, 14px to 16px, 650 to 600), look at the page at
375 and 1280 wide, in both themes and in Large text, before moving on.

### Breakpoints

Custom properties cannot be used in `@media`, so the set is fixed here and checked by the gate.

| min-width | What changes                                              | max-width form |
| --------- | --------------------------------------------------------- | -------------- |
| 480px     | large phones: two-up tiles                                | 479.98px       |
| 640px     | small tablets: rows gain their second column              | 639.98px       |
| 720px     | tablets: side-by-side forms and reading layouts           | 719.98px       |
| 1024px    | desktop: the sidebar, the page panel, dashboards          | 1023.98px      |
| 1280px    | wide desktop: a third column, pictures beside their words | 1279.98px      |

- Write mobile first with `min-width`. A `max-width` query is only ever one of the five values
  minus 0.02px, so the two never both match at a whole pixel. `(width >= 1024px)` and
  `(width < 1024px)` are the same thing and also fine.
- Old values map: 768 to 720; 900 and 1100 to 1024; 479, 480 (max), 639, 640 (max), 719 and 1023
  to the .98 form of 480, 640, 720 and 1024. If a layout truly breaks at the nearest set value,
  keep its own number with a `raw-ok` comment saying what breaks.
- A component that should respond to its own width uses a container query (`@container`); those
  are not breakpoints and take whatever width the component needs. Height queries are free too.

### Layers

Inside a component, stack with raw `z-index` from -1 to 3. Anything that must sit over other
components takes a name, in this order (each above the one before):

| Token         | Value | What sits there                                                                      |
| ------------- | ----- | ------------------------------------------------------------------------------------ |
| `--z-sticky`  | 10    | a sticky bar inside the page: editor tool bars, jump tabs                            |
| `--z-menu`    | 20    | a menu or tooltip hanging from such a bar                                            |
| `--z-bar`     | 30    | the frame's own bars: top rail, phone tab bar                                        |
| `--z-dock`    | 40    | docks and floating buttons over the frame: live dock, reading track, the public Dock |
| `--z-top`     | 50    | the public page's fixed corners (`TopLine`) and the preview bar                      |
| `--z-popover` | 60    | a floating menu that is not in the browser's top layer                               |
| `--z-overlay` | 70    | moments, pull to refresh                                                             |
| `--z-skip`    | 80    | the skip link                                                                        |
| `--z-toast`   | 90    | toasts and the update notice                                                         |
| `--z-tour`    | 100   | the tour spotlight and the navigation progress bar                                   |
| `--z-drag`    | 110   | a thing being dragged                                                                |

Sheets, dialogs and popovers opened with `showModal()` or the `popover` attribute are in the
browser's top layer, above all of these, and take no `z-index`. The sidebar is in normal flow.
Two things in one layer that must be ordered use `calc(var(--z-top) + 1)`. The scale keeps the
order the raw numbers had on 2026-12-03 (4 to 100).

### The gate and the escape hatch

`npm run ui:tokens` (`scripts/ui-tokens.mjs`, rules in `scripts/ui-tokens-lib.mjs`, in CI's
`test` job) reads every `<style>` block and `.css` file under `src` and counts, per file and per
kind (weight, lineHeight, tracking, fontSize, space, radius, shadow, duration, zIndex, color,
breakpoint), the declarations that use a raw value where this section wants a token.

- **It is a ratchet.** The counts for each file live in `scripts/ui-tokens/` (`kit.json`,
  `public.json`, `team.json`, `admin.json`, `academy.json`; the folder list for each is
  `AREA_RULES` in the lib). A file's count for a kind may never rise, and a file that is not in a
  baseline must be at zero, so new components are born clean. After removing raw values run
  `npm run ui:tokens -- --update`, which only ever lowers, and commit the baseline.
- **Finding them.** `npm run ui:tokens -- --file src/lib/components/ui/Card.svelte` lists each
  raw value with its line; `-- --report` prints the per-area table and the commonest raw
  values; `-- --report --area team` adds that area's worst files.
- **Not counted:** custom property definitions (the tokens in `src/app.css`, a component's own
  `--pad`, a simulator's named palette), `@media print`, `@font-face`, `@container` widths,
  widths and heights, `0`, `1px`, `%` and `em` spacing, `50%` radii, an animation that loops
  for a second or more (ambient motion), and one-edge stripes in a token colour.
- **The escape hatch.** A value that truly has no token takes a comment on its own line:
  `inset: 0 0 0 37px; /* raw-ok: lines up with the drawn fader slot */`. It needs a reason a
  reviewer can check. It is counted apart and listed by `--report`, so the list stays short
  and visible. Never use it to keep an off-grid number that simply looked right.
- A new token is a change to this section and to `src/app.css` in the same commit, and only when
  the scale has a real gap that several components share.

### Colour

The signed-in app wears the hub look ("Theme"): cool neutral greys in light, warm near-blacks in
dark, one blue for everything you can press, and a quiet frame on the page's own surface ("Frame"). These are its values; the
figures after a colour are its contrast, light then dark.

| Token                         | Light                     | Dark                         | Use                                                              |
| ----------------------------- | ------------------------- | ---------------------------- | ---------------------------------------------------------------- |
| `--chrome`                    | #111318                   | #0c0c0b                      | Sidebar, phone header, frame around the page                     |
| `--page`                      | #f6f7f9                   | #121211                      | The page panel                                                   |
| `--sf`                        | #ffffff                   | #1c1c1a                      | Cards                                                            |
| `--sf2`                       | #f0f2f5                   | #282826                      | Inset areas, table heads, quiet fills, tracks                    |
| `--ln` / `--ln2`              | #e4e7ec / #d0d5dd         | white 10% / 18% (warm white) | Hairlines / stronger lines                                       |
| `--edge`                      | #e2e5ea                   | warm white 10%               | A card's outer hairline                                          |
| `--ctl`                       | #6b7280                   | #7d7d77                      | A control's edge at rest (4.3:1 and up / 3.6:1 and up)           |
| `--ink`                       | #0f1115                   | #f5f5f3                      | Main text (16.8:1 and up / 13.5:1 and up)                        |
| `--ink2`                      | #343a46                   | #d4d4cf                      | Secondary text (10.2 / 9.9 and up)                               |
| `--ink3`                      | #5b6372                   | #a6a6a0                      | Lightest text allowed (5.4 / 6.0 and up, the lead card included) |
| `--acc` / `--accbg`           | #0a54d0 / blue 13%        | #6aa6ff / blue 13%           | Links, active marks (6.5 / 6.0 and up; 5.0 / 5.6 on its chip)    |
| `--btn` / `--btnink`          | #0b5fe8 / #ffffff         | #1a66f0 / #ffffff            | The primary button (5.5 / 5.0)                                   |
| `--sky` / `--skybg`           | = `--acc`                 | = `--acc`                    | Progress, active marker, "next up": the same blue                |
| `--lead`                      | blue 5% over the card     | blue 8% over the card        | The one lead card                                                |
| `--ok` `--warn` `--bad`       | #13703f, #9a4f00, #c62828 | #3ddc97, #ffa334, #ff8085    | State, each with a `bg` pair (10 to 11% light, 15% dark)         |
| `--live` / `--liveink`        | #c4281c / #ffffff         | #d93526 / #ffffff            | Status lamp "Live" (5.7:1, dark 4.7:1)                           |
| `--next` / `--nextink`        | #1a7340 / #ffffff         | #3ddc84 / #062412            | Status lamp "Next" (5.9:1, dark 9.3:1)                           |
| `--side-ink` / `--side-label` | #b2b8c4 / #8e96a4         | #a6a6a0 / #8a8a84            | Sidebar text and section labels (9.3 and 6.2 / 8.0 and 5.6)      |

Job tints are the job's solid colour at 14% and accent tints 12% (light) or 14% (dark), so a chip
reads as a tint and never as a block. The public pages keep the base values: navy chrome #032868
(dark #0d1d3d), warm paper `--bg` #f7f6f3, tan hairlines, navy `--acc` and sky `--sky`, Figtree.
All of them are in the first `:root` block of `src/app.css`; the hub look's are in the
`:root[data-look='app']` blocks after them.

**How contrast is checked.** Every pair above, plus every job, accent and status colour on its own
tint (composited over the card), job text on the page, job fills on the card, the focus rings, the
control edges and the sidebar inks, was measured by script on 2026-12-03: about 57 pairs per theme,
0 below AA (4.5:1 text, 3:1 boundaries and fills). Closest: in light `--acc` on its chip 4.54 and
`--bad` on its chip 4.81; in dark the button label 5.0 and the button fill on the card 3.4.
Booth dim is held by `booth-dim.spec.ts`. A new colour pair in the hub look gets measured the same
way before it ships.

**Section and game tokens** (wave one): the cue grid's six section colours are `--sec-1` to `--sec-6` and the game layer's are `--game-slate`, `--game-bronze`, `--game-sky`, `--game-iris`, `--game-orchid`, `--game-gold` (on their own branches they were `--g1` to `--g6` and `--g-*`). The accents from the motion pass are `--a-*` and `--n-*`. Pick by meaning: sections for the cue grid only, game for XP, levels and badges only, accents for icon tiles and cards.

**Hardware tokens** (2026-12-12, desk tour): `--hw-body`, `--hw-face`, `--hw-well`, `--hw-key`, `--hw-print`, `--hw-dim`, `--hw-cap`, `--hw-metal`, `--hw-metal-edge`, `--hw-ink`, the lamps `--hw-red`, `--hw-green`, `--hw-amber`, `--hw-white`, the name screens `--hw-lcd-1` to `-3`, ProPresenter's groups `--hw-grp-1` to `-3` and `--hw-select`. They are the real gear's own colours, the same in both themes, for drawings of gear only (`components/desk/Desk*.svelte`). A lit lamp in a drawing is the gear's lamp, never the hub's status: the spot's words always say what it means.

**Signal tokens** (2026-12-06, booth map): `--sig-audio`, `--sig-video`, `--sig-network`, `--sig-power`, `--sig-other` colour a booth map line and its swatch in the line key. They are a second cue only: the word and the dash pattern still tell the kinds apart, so a colour never carries meaning alone. No red, no green, and not the job hues; every value is at least 4.5:1 on the canvas face in light and dark (`--sf2`, booth dim included).

**Booth map ports** (2026-12-06, `MapCanvas`, `PortsEditor`, `PortPicker`, `docs/BOOTH-MAP-PLAN.md` "Device ports, checks and numbering"): a box whose gear has ports shows socket rows ConnectCAD style: inputs on the left edge, outputs on the right, each a short tick (drawn in its signal colour as a second cue) and the port name in `--t-xs`, one 20 unit row apiece below a 60 unit head that keeps the icon, name and lamp where they are. The tick has a `<title>` with the name, way and kind, and the box's button names the counts ("ports: 16 in, 8 out"). Box height grows by whole grid rows, so the grid snap holds. A line attached to a socket leaves the edge in a short straight stub; the plug words on the line are dropped there because the row already says them. "Things to check" is a section of the editor's inspector (under the picture below 1024px): each row is one sentence in plain words and a quiet "Show it", never red, never a block. "Number the cables" is a secondary button in the tool strip. The ports editor in the gear form is a list in a `Sheet`: name, way and kind per row, Up, Down and Remove buttons (no drag), "Add 1 to N" and "Copy ports from".

**Booth map dry-run fixes** (2026-12-06): lines never pass through a box (a fixed port end keeps its side and a stub, then the path goes round both boxes by the shorter way); the editor opens and "Fit" frames the boxes with a margin, not the whole canvas, and an empty canvas carries one centred `--t-sm` muted line ("Pick a gear item on the right to add your first box.", not focusable, gone with the first box). "Connect to..." shows the two port pickers when a box has ports and a picked port sets the Type unless it was set by hand. The Add a box select is grouped by room. The ports editor in the gear form is one row a port (name, direction, kind, three labelled `IconButton`s: Move up, Move down, Remove; 44px under a coarse pointer through `--icon-btn`), two lines on a phone, with the fillers above the list. Toasts sit above the docked `ActionBar` (phone: `--above-bar`; from 1024px: `--action-foot`), so a toast never covers Save; the stack rule stays "at most 3".

**Booth map tidy, cables and find the fault** (2026-12-06, `GearTabs`, `TitleBlock`, `PartsList`, `NewMapForm`, `BoothMap`): on one map's pages the Gear tabs gain **Cables** (a `list` tile, `gear-cables`) beside List and Map, five tabs at most. The cable schedule is a `DataTable` in a card with a kind `ChipRow` and "Print or save as PDF" and "Download CSV" buttons; printing swaps the table for a plain one (Letter landscape, header row repeated, rows kept whole) under the `TitleBlock` (a bordered row: what the sheet is, map name, room, printed date, map last saved; drawn on screen too, quietly, no names of people). "Tidy" and "Cable schedule" are secondary buttons in the editor's tool strip (Cable schedule waits, disabled, while there are unsaved changes). "Find the fault" is a secondary button in the viewer's tool strip; while it is on, the strip holds a select ("Which box has no signal?") and "Stop finding", the picture lights the chain and the home section "Find the fault" lists the hops (a number, the box, its `GearState` word, open faults, "Show the card"; the cable above each box in muted words), never red. "New map" on the leaders' list is a card with a plain form (Start from, Room, Copy from) instead of a bare link; nothing it starts is saved.

**Learn the kit** (2026-12-06, `GearDetail`, `LinksEditor`, `BoothMap`): the gear page shows the make and model as the header's line under the name, and a "Learn this kit" card of `ListRow`s (title, kind word as the meta, the external-link icon, new tab) with manuals first; "Learn the controls" is a secondary button under them when the item names a panel trainer, and "Follow its signal" sits beside "Show on the map". In the gear form the links editor is a list of tinted rows (name and kind side by side, address under, Move up, Move down, Remove as buttons, "Add a link" below, up to 8). The viewer's "Walk the signal" is a secondary button in the tool strip; while it runs the strip holds a "Start the walk at" select and "Stop walking", the picture dims everything except the current cable and the two boxes it joins, and the home section shows "Step n of m", a "This splits here" line where it does, the cable in words, the box name and purpose, Back and Next, and a list of every step (the current one tinted) that stands as the phone's steps under the picture. Arrow keys step when no field has focus. No colour carries the step: the words and the number do.

AV team job colours keep to the cool side so red, amber and green mean status and nothing else: Sound
teal `--sound`, ProPresenter blue `--pp`, Camera violet `--cam`, Stream plum `--stream`. Each has
`--{job}` (text), `--{job}bg` (tint) and `--{job}solid` (dots, bars, stripes; brighter in dark so
fills keep 3:1 on the card). Services: Contemporary `--svcC`, Traditional `--svcT`, each with a
`bg`. Job text on its tint, the card and the page is 5.8:1 or better in light and 6.4:1 or better
in dark (tints are 8% there; lowest is `--stream` on `--lead`, 7.2:1). Plum and violet sit close
for some colour-blind readers, so the job name always goes with them. In tables and schedules a
job is `JobCell` (solid stripe, job icon and name, one shared width).

The Creative team (Photo and Video, `team: 'creative'` in `jobs`) has two warm hues, kept apart
from the status colours by hue and by always sitting beside the job name: Photo is an olive ochre
`--photo` (#6e5a00 on #f6efcf light; #e6c84f dark; solid #a68a00 / #c9a82e), Video a coral
`--video` (#a8431c on #fcebe2 light; #ffb08a dark; solid #c4532a / #ee8157). Neither is used for
state: `--warn` stays the brown amber and `--bad` the crimson. Contrast, light then dark: Photo
text on its tint 5.8:1 / 9.0:1, on the page 6.2:1 / 11.7:1, on the card 6.6:1 / 10.6:1; Video
text on its tint 5.2:1 / 8.4:1, on the page 5.6:1 / 10.9:1, on the card 5.9:1 / 9.8:1. Solids on
the card: Photo 3.3:1 / 7.6:1, Video 4.5:1 / 6.6:1 (fills need 3:1). Dark tints are 8%, like the
rest. Add a job to `Badge`, `JobCell`, `ProgressBar`, `SegMeter` and `SectionIcon` by its
`--{job}` trio. Photo and Video have no rota slots yet, so the Schedule and the bench skip them,
and their Training level is hub-only until the Sheet has a column (never sent to the Sheet).

**Cue grid tokens** (both themes, `src/app.css`): item kinds `--k-song` (blue, Music), `--k-read` (ochre, Reading), `--k-word` (navy, Sermon), `--k-talk` (rose, Spoken) with ink `--kink` (white in light, deep navy in dark): 6.2:1 to 13.9:1 in light, 8.8:1 to 11.8:1 in dark. Section colours `--sec-1` to `--sec-6` (blue, violet, burnt orange, teal, magenta, olive) cycle through a service's sections: 4.9:1 or better on `--kink` in light, 8.7:1 or better in dark. Tile surfaces `--face` and `--faceink`. A label bar in a job colour uses `--{job}` with `--kink`. None is red or green, none stands without its word and icon.

Status lamps own red and green, the booth's tally language: red **Live**, green **Next**, grey
**Off air**, a square-cornered solid chip with a shape and the word; a job is a round tinted pill
with its name. Older names (`--band`, `--btn`, `--card`, `--team`, `--shadow`...) still map onto
these; use the new names.

**Accents (2026-11-29).** Seven hues beyond the brand navy say what a thing is (a destination, a
card, a kind of row), never a state: `--a-{name}` (text and icons), `--a-{name}bg` (tint),
`--n-{name}` (the same hue on the navy sidebar). Components never name a hue: they set
`data-hue` from the map in "Icons and semantics" and read `--hue`, `--huebg`, `--huenav`. Job
colours keep their meaning; red and green stay status only. Contrast, light then dark:

| Accent | Light / dark      | On its tint | On the card | On the page | `--n-` on navy chrome |
| ------ | ----------------- | ----------- | ----------- | ----------- | --------------------- |
| blue   | #0a5ca8 / #85c2ff | 5.8 / 6.8   | 6.8 / 9.3   | 6.2 / 10.3  | 7.4                   |
| indigo | #4338ca / #b0b8ff | 6.6 / 6.8   | 7.9 / 9.2   | 7.3 / 10.3  | 7.4                   |
| purple | #7b2cbf / #d6abff | 6.0 / 6.8   | 7.1 / 9.2   | 6.6 / 10.2  | 7.4                   |
| pink   | #a8235f / #ff9fc6 | 5.8 / 6.8   | 6.8 / 9.1   | 6.3 / 10.1  | 7.3                   |
| orange | #9a4300 / #ffb170 | 5.7 / 7.1   | 6.6 / 9.8   | 6.1 / 10.8  | 7.8                   |
| cyan   | #00687a / #5ed7e5 | 5.5 / 7.4   | 6.4 / 10.2  | 6.0 / 11.3  | 8.2                   |
| slate  | #47546b / #bac5d9 | 6.5 / 7.2   | 7.6 / 10.0  | 7.1 / 11.1  | 8.0                   |

All figures are ":1". `--ink` on any tint is 11.4:1 or better, and a `--n-` icon on its own 18%
tile on the navy is 5.1:1 or better. Card headers and board column heads take the tint. These
figures are the base tokens; in the hub look the tints are lighter (12% light, 14% dark) and each
accent on its tint is 5.4:1 or better light, 6.8:1 or better dark, and the `--n-` hues sit on a
darker chrome than the navy, so they only gain.

### Theme

Light, Dark or System (the default: follow the device), as the `data-theme` attribute on `<html>`.

- **How:** the dark values are checked in twice in `src/app.css`, between the `theme:dark-start`
  and `theme:dark-end` markers: the `:root[data-theme='dark']` rule (edit this one) and
  `@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) {...} }` (generated by
  `npm run theme:sync`). `npm run theme:check` and `src/lib/theme-dark.spec.ts` fail if they
  differ. No build-time plugin (one produced nothing on a CRLF checkout) and no `light-dark()`.
- **No flash:** the `theme` cookie (1 year, `SameSite=Lax`, readable by script), validated in
  `hooks.server.ts` (only `light` or `dark`), writes `data-theme` and `theme-color` into the
  server-rendered page (`%theme.attr%`, `src/lib/theme.ts`). No inline script, no CSP change.
- **Control:** `ThemeChoice.svelte` (a `Segmented`, "Appearance") in `AccountMenu` (the top rail), the phone
  "More" sheet, the public Dock menu and `Closing`; instant, and without JavaScript it posts to `/theme`.
- **Rule:** a new dark style reads the tokens, or sits under the shared switch
  (`:root[data-theme='dark'] .x` plus the same in the media query), never a bare
  `prefers-color-scheme`. Theme colour transitions: under 200ms, off for reduced motion.

**The hub look (2026-12-03).** The signed-in app and the public pages wear two looks over one set
of token names. Nathan found the warm, navy-framed app "meh" beside his studio dashboard; three
token-only skins were compared and he chose the blend: the cool, bright light theme and the
near-black dark theme, sharing one blue and one face.

- **Where.** `html[data-look='app']` on the routes `src/lib/look.ts` names: `(admin)`, `(team)`
  (`/my`, the Academy, `/wiki`, search, `/welcome`), `/worship-team` and `/live`. Everything else (home,
  `/creative`, `/watch`, `/learn`, `/try`, sign in, `/go`, previews, the root error page) has no
  attribute and keeps the base tokens. `hooks.server.ts` writes it into the first paint
  (`%look.attr%`, with the look's `theme-color` and a preload of the face); the root layout keeps it
  right on every client navigation (`setLook`). Never test a look by path in a component: read the
  tokens.
- **Light.** Cool neutral greys: page #f6f7f9, white cards with a #e2e5ea hairline and no bevel,
  inset #f0f2f5. One blue, `--acc` #0a54d0 (the focus ring stays `--sky` #0b5fe8), marks everything pressable, active or focused (links,
  the primary button, focus rings, the active nav mark, progress); `--sky` is the same blue.
- **Dark.** Warm near-blacks with translucent hairlines: page #121211, card #1c1c1a, inset #282826,
  hairlines warm white at 10% (18% for the stronger line). The blue family carries over: `--acc`
  #6aa6ff for text and marks, the button #1a66f0 with a white label.
- **Chrome and the quiet frame.** `--chrome` and `--side-*` are still a neutral dark grey
  (#111318, dark #0c0c0b), and the dark stages that use them keep it (the video player, team
  preview, booth dim). The FRAME does not wear it any more (calmer hub step 1a, 2026-12-14): the
  sidebar carries `data-quiet-chrome`, which points the same tokens at the page's surface and ink,
  and the header row uses `--page` and `--ink` directly. Both follow the theme, so dark stays dark.
  Booth dim is left out (`:not([data-booth])`), so the console keeps its dark frame on the live
  pages. `Sidebar` still draws every mark from the `--side-*` tokens, never `--white`.
- **Kept.** Job and status hues keep their meaning and their names (tints around 12 to 16%), red
  and green are status only, "Not yet" is never red. Large and Compact are untouched: the look sets
  no size.
- **How.** The values are in `src/app.css` after the base dark pair: `:root[data-look='app']`
  (light, with the face and tracking), then a dark pair between the `theme:app-dark-start` and
  `theme:app-dark-end` markers (edit `:root[data-look='app'][data-theme='dark']`, then
  `npm run theme:sync`, which writes both pairs), then booth dim. Order matters: each rule has the
  same or higher specificity than the one before it and comes later.
- **Booth dim** is `:root[data-look='app'][data-booth='dim']`, after the hub look's dark rules, in
  neutral near-blacks (#050506 page, #0d0d0f card) with a muted blue `--acc` #7299d6 and a dark
  button label. Still never a red theme; `booth-dim.spec.ts` reads it.

### Text size

"Compact", "Standard" (the default) or "Large" (the first-version sizes): `data-text="compact"`
or `data-text="large"` on `<html>`, working exactly like the theme (the `text` cookie, only
`compact` and `large` count, `%text.attr%`,
`src/lib/text-size.ts`, synced on load for prerendered pages). `TextSizeChoice.svelte` sits beside
`ThemeChoice` and posts to `/text` without JavaScript. `:root[data-text='large']` and
`:root[data-text='compact']` override only the density tokens below (type, heights, rows, padding,
bar sizes), never colour.

**Compact** (2026-12-03) is opt in, for people with good eyesight who want as much as possible on a
24" 1080p screen without scrolling: 14px body, 13px secondary, 12px meta, 32px controls, 36px
table rows, 40px list rows, a 216px sidebar and tighter gutters and card padding. It is the one
place text goes below 13px, and only because the person chose it. Touch screens keep the 44px
floor (the heights change only when the pointer is not coarse) and public display type is left
alone. The palette also offers "Compact text". Design for Standard; Compact must simply keep
working, so read the tokens, never hard-code a size.

### Type

Geist (variable, self-hosted) for everything you read and press on the signed-in screens,
including page titles in /my, /admin, /wiki (700), with tabular figures and the hub look's
tighter heading tracking (`--track-head` -0.02em, `--track-tight` -0.035em). Public pages set
everything in Figtree (headlines 500 to 600, tight tracking); Newsreader is kept only for real
quotations there (volunteer quotes, the verse). All sizes are rem, so browser font settings
still scale. The 16px Standard body stays: the hub look changes the face, never the size.

**The type rule (Nathan, 2026-12-03): Geist on every signed-in screen; Newsreader only on public
pages, for quotations.** A guide's title and the headings in its body, the glossary's letters
and the date tile are Geist bold like every other signed-in heading. Never set
`font-family: var(--serif)` in a signed-in component, and never pass `serif` to a signed-in
`PageHeader`. Long reading is marked by its size, not its face: `--t-read` with `--lh-read`
("Reading size"). Code reads the face through `--sans`; never name a family in a component.

**Figures.** `--font-num` is the figure face (`.readout`, `Card` figures, `KpiStrip`, `DateTile`,
`CueTile` and about twenty kit spots); it is `--sans` everywhere except inside `.num-mono`, which
the live run and This Sunday wear (`LiveNow`, `LiveDock`, `BigCue`, `SundayBridge`,
`OrderSheet`): there times and counts are JetBrains Mono (`--mono`), as a booth readout. Never
use `--mono` directly and never add `.num-mono` to a reading or settings page.

**Faces and no reflow.** Geist and JetBrains Mono are self-hosted in `static/fonts` (one variable
woff2 each, latin for the mono) under the SIL Open Font License, with the licence files beside
them. Each has a fallback face in `app.css` built from a system font with matched metrics
(`Geist Fallback`: Arial at 105.85% with ascent 94.95% and descent 27.87%, measured from the
font's own tables; `JetBrains Mono Fallback`: Courier New at 100%), so a line keeps its length
when the real face arrives. The app's pages preload Geist (`applyLookToHtml`); public pages do
not load it at all unless a person moves into the app.

| Token         | Compact    | Standard   | Large      | Use                                    |
| ------------- | ---------- | ---------- | ---------- | -------------------------------------- |
| `--t-display` | 36 to 56px | 36 to 56px | 38 to 56px | Public story hero only                 |
| `--t-2xl`     | 22 to 26px | 28 to 32px | 32 to 40px | Home greeting, public page titles      |
| `--t-xl`      | 22px       | 26px       | 30px       | Page title (`PageHeader`), big numbers |
| `--t-lg`      | 18px       | 20px       | 24px       | Section and card titles                |
| `--t-md`      | 16px       | 18px       | 20px       | Ledes, card titles on wide screens     |
| `--t-base`    | 14px       | 16px       | 18px       | Body and controls                      |
| `--t-sm`      | 13px       | 14px       | 16px       | Secondary text, labels, hints          |
| `--t-xs`      | 12px       | 13px       | 14px       | Table meta, chips, timestamps only     |
| `--tab-label` | 12px       | 13px       | 13px       | Tab bar labels (icon above, ellipsis)  |

Hierarchy is weight and colour, one clear step each: page title `--w-bold` `--ink` at `--t-xl`
(`PageHeader`'s compact title, every signed-in page); a section heading `--w-bold` `--ink` at
`--t-lg` (`SectionHeader`, the global `.band`, an explorer's detail title, a library shelf); card
and form-group titles `--w-bold` `--ink` at `--t-md`; a group label over rows `--w-bold` `--ink2`
at `--t-sm` (or the uppercase `--t-xs` `--track-caps` eyebrow inside a card); labels `--w-semi`; body `--w-regular` `--ink` at `--t-base`; meta
(dates, counts, status lines, hints) `--w-regular` or `--w-medium` `--ink3` at `--t-sm` or
`--t-xs`. Line height `--lh-body` 1.45 (1.5 Large, 1.4 Compact), `--lh-head` 1.2; the full
weight, line-height and tracking scales are in "The scales at a glance". Tabular numerals
everywhere.

### Spacing, radius, elevation, density

- Spacing on a 4px base: `--s-1` 4 ... `--s-16` 64, with the half steps `--s-h` 2, `--s-1h` 6 and
  `--s-2h` 10 for tight insets ("The scales at a glance"). `--card-pad` is 16px (20px from 1024px; a
  headed card's header is 52px tall). `--gutter` (`clamp(12px, 1.25vw, 20px)`) is the one gap
  around the page inside the panel, between cards and grid rows. No page max width.
- **Controls** (`--btn-h-sm` 32, `--btn-h` 40, `--btn-h-lg` 44, `--input-h` 40, `--icon-btn` 32):
  32 to 40px with a mouse; under `@media (pointer: coarse)` at least `--tap` (44px); Large 52, 56, 56;
  Compact 28, 32, 36 with a mouse (touch keeps 44).
- **Rows:** `DataTable` `--row-table` 44px (52 on touch, 56 Large, 36 Compact), `ListRow`
  `--row-list` 48px (56 Large, 40 Compact), sidebar `--side-row` 36px (44 touch, 48 Large, 30
  Compact), `--side-w` 240px (272 Large, 216 Compact), `--top-h` 64px (76 Large, 56 Compact),
  phone tab bar 56px.
- Radius: `--r-hair` 3 (bars, tracks), `--r-xs` 6 (chips, tags, `kbd`), `--r-sm` 10 (inputs),
  `--r-btn` (buttons: the same 10px; a pill on the public pages), `--r-lg` 14 (cards, sheets, the
  page panel), `--r-xl` 28 (hero media), `--r-pill` (badges). Two visible steps since 2026-12-03:
  buttons were 12px and the panel 16px (`--r-panel`, retired). `--r-md` was retired on 2026-12-03: it was a second name for `--r-sm`.
- Surface steps: page `--page`, card `--sf`, inset `--sf2`, each one flat step apart in both
  themes, with a hairline on the card. The one lead card (`Card tone="sky"`) sits on `--lead`, a
  blue-tinted card. Never put `--sf` on `--sf`.
- Elevation: see "Depth and surfaces" below (`--e-1` raised cards, `--e-2` lifted, `--e-3`
  overlays and sheets). Motion tokens: see "Motion".

### Fields, placeholders and check rows (2026-12-01)

An empty form must not look switched off.

- **White fields.** A text field fills with `--field` (light #ffffff, dark #1d212a, booth dim the
  well colour) and a `--ctl` hairline (4.4:1 on a card; WCAG 1.4.11 asks 3:1), no inner shadow. Hover
  darkens the border to `--ink2`. Disabled and read-only fields take `--sf2` and `--ink2` text, so
  they differ from empty. Wells are for tracks and plots only.
- **Placeholders show a real example only.** `ui/Field` gives `you@example.com` (email), `https://`
  (url) and "Search" or "Type a name" (find fields, with a leading search icon); a caller's own
  wins. Plain text, textarea and tel have none.
- **Textareas grow.** From `rows` lines (default 3, or sized from the limit) with
  `field-sizing: content`, up to 24rem, then scroll; the handle resizes vertically.
- **Optional.** `<Field optional>` adds a quiet "Optional" after the label. `FormLayout` takes a
  `more` snippet (`moreTitle`, default "More about you"): a hairline, a small heading with
  "Optional", then the extra fields, before the buttons.
- **Check rows.** `Field type="checkbox"` is one row: box, label, then its hint under the label
  (`--ink2`). The whole row is the target (at least the control height, 44px on coarse pointers), the
  row tints on hover and shows the focus ring on keyboard focus.

### Depth and surfaces (2026-11-30, flat since 2026-12-03)

The signed-in areas are flat: a card is a white (dark: #1c1c1a) sheet with one hairline on a
plain page, and depth comes from the order of things, not from bevels or glows. One token pass,
applied in `ui/Card` and every component that reads `--e-1`; no page sets its own shadow.

- **Page step.** Inside `.app`, `--bg` is remapped to `--page`. In the hub look the page is
  #f6f7f9 under #ffffff cards (dark #121211 under #1c1c1a, inset #282826): one flat step, and the
  card's `--edge` hairline does the rest. Public pages keep their own `--bg`.
- **Card edge.** A hairline ring in `--edge` and nothing else for a normal card
  (`--elev-raised` = `--elev-flat` in the hub look). No inner highlight: `--hi` is transparent.
- **Wells.** `--well` is `--sf2` and `--well-shadow` is `none` in the hub look: a control set into
  a card (the desk trainer's sliders) sits on a flat inset. Nothing that reads as empty sits in a
  well: `ProgressBar`, `SegMeter` and `Ring` tracks are flat `--sf2`, chart plots sit on the card
  with `--grid` gridlines, `EmptyState` sits straight on its card. A well never holds a card.
  Input fields are not wells ("Fields, placeholders and check rows").
- **Header bands.** A headed `Card`'s header is the card's own fill (`--card-head` = `--sf` in the
  hub look) with no hue stripe (`--card-stripe` 0px) and no band or corner glow (`--band-k` and
  `--glow-k` 0%). Since 2026-12-15 (the calmer hub) a header has no icon tile either: it is a small
  grey caps label ("Cards and section labels" below); `tile` brings the tile back. The base tokens (public pages and any older surface) keep the 2026-12-03 hue fade: a band
  from `--hue` at 20% (dark 18%) into `--sf2`, a 3px line of `--hue` along the top and a faint
  light in the body's top left corner; `Card` reads all of it through these tokens, so a look
  turns it on or off without touching the component.
- **Lead-card tint.** A lifted `Card` takes a wash of a job or hue background: `wash="cam"` (a job,
  `--cambg`) or a hue (`--a-orangebg`); a headed lifted card with no `wash` takes its header's hue
  at `--hue-wash-k` (the base `--wash-k`; 0% in the hub look, so "Needs you" stays neutral).
  `--wash-k` is the strength: 30% light and 45% dark in the hub look (60% and 100% in the base).
  `--lead`, the sky lead card's fill, is the blue at 5% (dark 8%) over the card. Never green, red,
  amber or grey (status), and the job's name still sits beside its colour. `--ink3` on the lead is
  5.6:1 light, 6.2:1 dark.
- **No texture.** No wash, gradient, grain, dot grid, faceplate hatching, blur or glow behind or on
  a signed-in surface (removed 2026-12-01 and 2026-12-03; Linear, Airtable and Shopify all keep
  one flat page colour behind data, white cards with a hairline, and the header split by a 1px
  line, a shadow only once scrolled).
- **Do.** Put a card on the page, a field or track IN a card, and one lifted element per screen.
  Group inside a card with spacing, headings and hairlines. Take every shadow, edge and well from
  the tokens. **Don't.** Add a `box-shadow` of your own, put a card on a card (two levels of surface
  at most), use a well as a button, tint with green, red or amber, or lift two things on one
  screen.
- **Three elevation levels**, named tokens: `--elev-flat` (hairline only), `--elev-raised` (a
  normal card; `--e-1` is its older name; in the hub look also a hairline only) and
  `--elev-lifted` (the one lead element on a screen, `--e-2`: the hairline plus a soft drop,
  `0 10px 24px -14px` at 20% in light, a stronger line and a deep drop in dark). `--e-3` stays for
  overlays and sheets. `Card` takes `elevation="flat|raised|lifted"`; lifted is set on the
  next-shift hero (`NextShift`, `ShadowHero`), the Academy lead tile (`academy/AcademyBento`),
  "Needs you" on `/admin` and the live caller bar (`LiveNow`). One lifted element per screen; if
  two compete, one is not the lead.
- **Hover and press.** A card with an `href` rises one level on hover (flat to raised, raised to
  lifted, plus the 2px translate) and sinks back on press (rest shadow, scale 0.985). Transform and
  shadow only, 120 to 200ms, no layout shift; `prefers-reduced-motion` removes the transitions.

### Layout pass: one hero, two surfaces (2026-12-03)

Five phone screens were redrawn phone first (`/my`, This Sunday, `/admin` Today, Academy home,
the full rota), then desktop followed. The rules it set, each applied in a kit component so every
screen that uses it follows:

- **One hero per screen**, everything else quieter: the ticket on `/my`, the service boards on This
  Sunday, "Needs you" on `/admin`, the lead tile in the Academy, the picked Sunday on the rota.
- **Two levels of surface at most.** Inside a card, group with hairlines and spacing, never a
  panel. The ticket's facts sit between two hairlines on the card (`NextShift`), its job is a plain
  row with the colour in its chip, and its ways in are quiet links (`TicketLinks`), not tiles. A
  tinted `Card` (`tone="sky"`, `tone="tint"`) takes `--card-head: transparent` in the hub look, so
  its header is the card's own fill, never a white band over a tinted body.
- **A one-line section is a row, not a card.** The admin `Fold` bar is a row on the page between
  two hairlines (semi-bold, the figure and a chevron), so "Served", "Recent changes" and "How the
  team is doing" read as one list of what else there is.
- **Say a thing once.** The greeting has no line when the ticket under it says the same Sunday
  (`oneLine` in `src/lib/home/index.ts`); a rota row shows the date in its tile only (the words
  stay for screen readers); the Academy bar reads "Lessons done, 1 of 2".
- **Things that support the hero sit on the page.** This Sunday's run of service has no card of its
  own; the schedule strip keeps its heading full width and scrolls only its tiles on a phone.
- **Nothing above the hero on a phone.** No invitation or prompt sits under a page header.
  A page whose hero must come first leaves its lede off a phone
  (`PageHeader phoneLede={false}`, the `/admin` overview), and a wide header's buttons go behind
  the phone's title-row "More" (`phoneMenu`), never on a row of their own.
- **Colour only as chips, never as a band.** In the hub look a card header is neutral, the lifted
  one too (`--lift-band-k` 0%; the base keeps its 70% band), and a toned `Card` figure is a small
  chip on its tint (`fig-warn` on `--warnbg`, `fig-sky` on `--accbg`...). "Needs you" counts
  with an accent chip: waiting work is not a warning.

References (patterns only): Partiful and Runna for the ticket's facts as rows, Jobber for quiet
secondary rows, Google Calendar and Deputy for the rota's agenda, Remote and Docusign for the
admin "what else" list, Quizlet and Coursera for the Academy lead.

## Frame

`AppShell` wraps the signed-in areas (with `who`): two workspaces, the team's pages and the
coordinator area. The public site has its own frame, `site/PublicShell` (see "Public shell"
below). **One navigation** at any size: the sidebar (wide) or the tab bar and its "More" sheet
(phone) when signed in, the Dock on public pages; the views of one thing are tabs inside the
page, never a second menu. The one exception is the **sidebar tree** below: an optional shortcut
to the same tabs, closed until a person opens it (Nathan, 2026-12-10).

- **Sidebar tree** (2026-12-10, `Sidebar.svelte`): every sidebar item whose page has tabs (each
  leader destination in the Lead group and the hub frame, from `adminGroupsFor`'s `tabs`, and the
  Academy, from `academyTabs` without Home, since its row is the home) wears an arrow at the row's end (its own 32px button, 44px on
  touch, with a tooltip and `aria-expanded`; the row itself still opens the page). The arrow
  opens that item's tabs as sub-rows: a hairline from the item's icon, text lined up with its label, 14px regular text, rows a step shorter than the items and no gap between them, no icon tiles,
  `transition:expand`. Views behind "More" and `also` pages are not sub-rows. It is a shortcut
  only: the page's tab strip is ALWAYS drawn, at every width, Academy included, so it stays the
  one way people learn. Every arrow starts closed, and a person's choice is stored per person in
  D1 (`nav_groups` with id `tree:<destination key>`, or `tree:learn` for the Academy, through POST
  `/my/nav/group`; `isNavGroupId` in `server/nav-groups.ts` refuses any other id), never in the
  browser; it lasts across pages. While an item is open and the page is one of its tabs, that
  sub-row carries the mark and its parent does not, so exactly one row is lit; with the item
  shut, or on an `also` or "More" page, the parent is lit as before. Phones have no tree: the bar
  and the page's tabs. Never open a tree for someone, never add sub-rows that are not the page's
  own tabs, and never hide a tab strip because a tree is open.

- **Public pages, every width:** no bar and no sidebar. Two corners over the page (`TopLine`),
  a floating `Dock` at the bottom that grows into the menu panel (its Menu button), and the
  quiet `Closing` footer. Heroes and bands are full bleed; `.page-wrap` keeps reading content to
  ``--pub-max`(1280px) with`--pub-gutter`. Details in "Public shell".
- **Signed-in areas from 1024px:** a light `Sidebar` (`--side-w` 240px, sticky) on the page
  surface with a hairline at its right: the logo, a workspace switcher, the workspace's
  destinations in sentence-case groups and the studio credit. A row is a plain icon and a word, no
  icon tile, 400 weight; the selected one is a soft blue pill, blue, 600. Links scroll with an edge
  fade. There is no inset panel (`--frame` is 0): the page sits beside the sidebar. No clock and no
  status. Search, chat, alerts and the person's menu are in the top row (see "Top rail").
  - **Workspace switcher** (one row since 2026-12-01): the workspaces someone can enter are "AV
    Team" and "Creative" (the team workspaces, below), "Worship" (`worship.enter`) and "Leaders"
    (`admin.enter`; "Editing" for the worship leader, who has no rota pages). Shown at two or more, as ONE row
    under the brand: the current workspace's icon tile, its name and a chevron. Each workspace
    wears its team's own tile (`workspace-av` headphones, `workspace-creative` camera,
    `workspace-worship` music note in `semantics.ts`, 2026-12-09), here and in "Switch to", never
    its landing page's tile. Pressing it opens
    a small dark menu of links over the nav (the current one has a fill, a tick and "Current" for
    screen readers); Esc, an outside click, Tab and navigation close it, arrows move. It is lighter
    than the destinations under it, as in Plain's sidebar header. `/admin/**` is
    Coordinators and `/worship-team/**` is Worship; someone with only a worship role has no Sundays,
    so every page outside the editors (the guides and courses too) shows the Worship workspace.
  - **Team workspaces** (2026-12-05, `src/lib/team-focus.ts`): AV Team and Creative are each a
    workspace, so someone on both teams (and every coordinator and admin) reads one team's places
    at a time instead of one long list. `workspaceTeams(roles)` says which a person has: AV Team
    for the AV team, leaders and anyone with no team yet; Creative for the Creative team and
    leaders. With one, nothing changes but the name (the home page item is still "My Sundays").
    With two, `focusNav` takes the current `team` and the sidebar and phone bar show that
    team's items plus every item with no `teams` (Academy, News, Chat, the foot utilities);
    the other team's items are left out, one switch away. This holds whatever Team focus or
    "Show everything" say; those still decide "Other teams" for a team the person is not on.
    Creative shows My Sundays and Full rota only to people with Photo or Video Sundays.
    Which one is showing is `currentTeam`: a page that belongs to one team only (Social, Gear)
    shows that team; any other page shows the person's stored choice (`nav_team` in D1, never
    the browser), else the first. A team option in the switcher, and "Switch to AV Team" or
    "Switch to Creative" at the top of the phone More sheet, is a one-button form (POST
    `/my/nav/team`, which stores the choice and goes to that team's home: My Sundays, the
    Creative home (`/my` in the Creative frame while the home base is on, else Shoots), or the
    Worship home; flow audit package 5); Worship stays a link for someone with no Sundays.
    After signing in a leader lands on their team's Needs you (`/start`, `startFor`; All teams
    for someone who leads several), never on their own Sundays, which stay one tap away.
    "Your next Sundays" and For you's Coming up show AV, Creative and band Sundays side by
    side, each row in its team's colour beside the team's name (DateTile and Badge
    `worship` tone for the band), and a band seat to confirm reads "To confirm" in Coming up and wears the AV row's quiet Confirm on "Your next Sundays", never red. Pages follow the same answer through
    `workspaceFor` (`src/lib/server/nav-team.ts`): home drops the other team's membership
    before picking its modules, the Library puts the other team's shelves under "Other teams",
    and Team news lists the other team's items under "For Creative" or "For AV Team" after
    this team's and everyone's (nothing is hidden, so "seen" still means seen). A new page that
    differs by team asks `workspaceFor`, never the roles.
  - **Shared pages never move you** (Nathan, 2026-12-10): a page more than one workspace reaches
    (Chat, the Academy and guides, the team directory, For you, Help, My details, Settings, All
    leader pages) keeps the frame of the workspace the person is in: the same page and URL, the
    Worship sidebar, phone bar and switcher stay Worship with the right item lit, and the same for
    AV Team and Creative (`currentTeam` already keeps the stored team on such pages). One rule,
    `src/lib/lead-nav.ts`: `pageSpace` says which workspace a page belongs to by itself (a
    `/worship-team` page and the band desk are Worship's, `teamOnlyPage` lists the team's own,
    Hub settings is the hub frame) or null for a shared page, and `frameSpace(roles, path,
prefer)` draws a shared page in `prefer`. `prefer` is `preferredSpace`: the last page of its
    own shown in this tab (`src/lib/frame-space.svelte.ts`, memory only, never localStorage or a
    cookie, forgotten on reload or a change of person), else the stored choice (`nav_team`, which
    holds `worship` after a switch for someone with Sundays and a worship role), else the team.
    Sidebar, HubNav, the top rail, the account menu, the logo (`hubHome`) and the tours all ask
    it. For someone with Sundays and Worship every switcher option is the one-button form, so
    the choice survives a reload; it is still one switcher. People with one workspace are
    unchanged. Frame loads still never read the path (`frame-loads.spec.ts`).
  - **Three areas** (2026-11-28): the team and worship sidebars are grouped **Schedule**,
    **Learn** (the Academy's heading, renamed 2026-12-10 so it does not repeat the item), **Team** (`NAV_SECTIONS`, `teamWorkspace`, `worshipWorkspace`,
    `src/lib/team.ts`). An item's `also` lists the pages it stands for, so one item is always
    lit. The Academy is one row like every other destination: its places (Home, My jobs,
    Library, Progress: `academyTabs`) are the tab strip in `AcademyHeader` at every width, and,
    since 2026-12-10, also sub-rows under the Academy item for someone who opens its arrow
    ("Sidebar tree" above, lit by `academyPlace`). Phones keep one Academy place in the bar and
    the tabs in the page.
  - **Team workspace** (`/my`, `/wiki`, `/welcome`): Schedule: My Sundays, This Sunday, For you.
    Learn: Academy (the row is the home, so its arrow lists My jobs, Library, Progress and leaves Home out) (the home also lit on `/my/training`
    and `/my/problem`; a guide on `/wiki` lights Library, a trainer lights My jobs). Team: Team
    directory, News, Shoots, Social, Gear. Pinned to the foot: Something's wrong?, My details,
    Settings (see "Sidebar foot"). The checklist has no item: it is reached from This Sunday (which
    stays lit), the next-Sunday ticket and the Academy. Church staff off the rota see only Guides
    (`guestWorkspace`).
  - **Worship workspace** (`/worship-team`): Schedule: Overview, Order of service. Academy: Academy
    home. Team: News. Phone bar: Overview, Order, Academy, then "More". Same pages and components
    as the team's (`OrderSheet`, `NewsList`, `WorshipDocs`); names are first names only.
    Overview (2026-12-05 polish): each service card shows its crew as small tiles two to four
    across (`team/WorshipServices`: face, first name, job under it; a job still needed is a
    dashed "Someone needed" tile, never red), the news card counts only the worship items it
    lists (new items for everyone are named in its calm line, never as "2 new" over nothing),
    and Churchfront is one row, not a block of words.
  - **Coordinator workspace** (`adminGroupsFor`, `src/lib/admin-nav.ts`): eight destinations (Band is led from the Worship workspace),
    each gated by the capability of its pages, none shown empty. "Run the team": **Today**
    (Overview, Church overview), **Schedule** (Sundays, Draft rota, Worship documents, Shoots),
    **People** (Everyone, Roster, Enquiries, Roles), **Academy** (Training, Job paths, Courses,
    Guides, Checklists: all learning in one place, as on the team side). "Manage": **Site and
    news** (Public pages, Pictures, Team news, Email words), **Insights** (Report, Rota health, Feedback, Search, Logs),
    **Setup** (Rota setup, Switches, Licensing since 2026-12-11; Gear, Faults and Help cards are the AV Booth). Church staff see Today, Schedule (worship documents) and Insights
    (report).
- **View tabs (`ui/Tabs`):** coordinator pages that are views of one destination share a row of
  tabs under the page header, defined once in `admin-nav.ts` (every URL kept; each page in
  exactly one destination). `AdminHeader` draws them, drops tabs the viewer lacks and hides the
  row when one remains. Plain links with `aria-current="page"`, never wrapping (the row
  scrolls, the edge fades, a chevron button sits on each edge with more, and the active tab is
  scrolled into view). The focused editors keep their frameless screen. A page's own view
  switch and filters go on the row under the tabs, never in the header.

- **Signed-in, below 1024px (phone first):** no header bar and no inset panel. The page starts at
  the top: one row on the page's own surface with the team's name at its start and search, chat,
  alerts and the person in the corner (see "Top rail"), then the page title. Under it the
  `HubNav` tab bar (56px, frosted, plain icons over `--tab-label`; the current one is blue and 600).
  Three places and "More": My Sundays, This Sunday, Academy (team; This Sunday earns the third
  place because it is the page used in the booth on the morning); Today, Schedule, People
  (coordinators: on a Sunday they check who is coming, fill a gap and reach a person); Overview, Order, Academy (worship). A team or worship item may carry `short`
  for the bar and its `section`, which "More" writes as a small heading over its rows. "More"
  opens the `Sheet` with the other destinations, Appearance and Text size, the other workspace,
  the public site and Sign out.
- **For you** (`/my/for-you`): the team workspace's inbox, last in the sidebar's Schedule group
  and first in "More". The count is a pill at the row's end with "new" for screen readers; on the
  phone "More" carries a small dot and its label says the count. See "Notifications".
- **Calendar feed:** `team/CalendarSubscribe` is "Subscribe in your calendar" (primary, the
  `webcal://` link) and "Copy link" (secondary, a toast says it worked) over one line of what it
  holds, in a "Your calendar" card on `/my` and on `/my/calendar` (how to add it per app, "Reset
  the link"). Hidden, never a dead button, while the feed is off.
- **Get set up** (`team/FirstRunCard`): a slim checklist, at the top of the right column on `/my`
  from 1024px and last on a phone. The header has the title, "2 of 5" and "Not now" (quiet), with a
  thin `SegMeter` under it. One whole-row button per step (44px or more): an empty ring to do, a
  ticked circle when done, the title, a chevron. A done step is greyed with a tick and no controls
  (", done" for screen readers). Pressing a to-do row opens only that step's control under it
  (tour, profile link, calendar buttons, Appearance and Text size with "That suits me", learning
  path, add to home screen), one at a time, nothing open at first (`aria-expanded`). The card goes
  when every step is done. `inline` (inside Welcome) keeps its numbered tiles.
- **The logo** (2026-12-03): one Media Team lockup everywhere, the church's cross mark and
  "CRESTVIEW" untouched, with "MEDIA TEAM" where the church line sat (Montserrat SemiBold,
  outlined, centred under the name). Two files in `src/lib/assets`:
  `media-team-logo-ondark.svg` (white line; sidebar and phone header, as an `img`) and
  `media-team-logo-mark.svg` (line in `currentColor`; `site/Logo.svelte` on the public pages).
  Never type "Media Team" beside it, never redraw or recolour the mark, and keep it at 30px tall
  or more where there is room, so the line stays readable (28px in the public corner on small phones).
  Emails cannot show an SVG, so they use `static/email/media-worship-logo-ondark.png` (the on-dark
  lockup at 3x for a 176 by 43 slot on the navy band, drawn by `scripts/email-logo.mjs`;
  `EMAIL_LOGO_PATH` in `server/email-kit.ts`; "Emails" below). Emails already sent point at
  the older `static/email/media-team-logo.png` too, so keep both files and their paths if the
  hub moves (`docs/DOMAIN.md`). The church's own `crestview-logo-*.svg` files stay as the
  source and for the share image and app icons (`scripts/render-brand-assets.mjs`).
- **The logo stays in the hub** (sidebar and phone header): it opens the home of the workspace
  you are in (`src/lib/hub-home.ts`), never the public site. "Public site" is its own item in
  the account menu and under "More".
- A "Skip to the page" link is the first focusable element; `main#main` takes focus. Tables, grids and dashboards run edge to edge; forms, detail and reading pages get a measure (about 62 to 72ch), never a full-width input. A page is full width or centred, never a column stuck to the left with a blank band on the right: `page-col narrow` centres the whole page (in the panel; add `screen-centre` and `use:screenShift={'margins'}` from `src/lib/screen-centre.ts` to centre it on the window instead, as the final exam does, 2026-12-03), and a page with a side column centres the text and pins the column to the far edge (2026-12-02). The same goes inside a page: `FormLayout`, an empty board and the glossary list centre themselves; a sweep of every signed-in page at 1440 and 2000px found no other left-stuck content. The page header lines up with the centred column under it: wrap the `PageHeader` in `<div class="head-col <kind>" style:--head-m="<measure>">` (kind `by-aside`, `by-profile` or `by-form-aside` after the layout below, none for plain centred content; `app.css` "The page header in line with centred content"), as My details, Can't make it, First Sunday, a social post and the glossary do. Lessons and guides put the header inside the column already. An editor whose form has nothing beside it passes `measure` to `ContentEditor` (team news, emails and meetings: `960px`); its header and the contents of the sticky `EditorBar` then line up with the form while the bar's strip still runs edge to edge. Editors with a preview panel (`EditorFrame`) or a two-column body fill the width and leave it out. `.page-wrap` is the content box (the panel width, a `--gutter` all round). Titles are Figtree everywhere; the serif is for real quotations only. **No serif on signed-in screens** (2026-12-03, wave 2.8; "Type"): guides and their body headings are Figtree too, so one screen never comes in two type styles.

### Nav focus and "Other teams" (built 2026-12-02, docs/TEAMS-PLAN.md step 3)

Behind the hub setting `teamFocus` (off: today's frame, tested in `team-focus.spec.ts`). One pure function, `focusNav` (`src/lib/team-focus.ts`), returns the sidebar's three areas, the phone bar's three places and the More rows; `Sidebar` and `HubNav` both read it, so there is still one navigation.

- Each team-workspace item may carry `teams` beside `cap`. `cap` decides if the item exists; `teams` decides sidebar and bar versus **Other teams**. Nothing is removed: everything a person may open is in the sidebar, or under "Other teams".
- **Other teams** is a quiet fold at the end of the sidebar's links, above the pinned foot (a `details`, shut until asked, open when the page you are on is in it) and its own group in More: right after the Team list, then a hairline before the utility rows (Tours and help, Feedback, Public site, Appearance), so nothing general sits under the heading and it stays above the fold. The sidebar fold shows the count. A second team's rows lead More under that team's name. A focused guest reads one list (the team's places, Academy, Guides, For you) under one "Read" heading. When For you is a bar place the count dot sits on it and More gets none. Off the rota, since step 5, a Creative or youth guest also gets Academy, Shoots and For you (since the flow audit, 2026-12-11, Academy and Shoots are in the frame with focus off too, in the menu rather than the phone bar, and the shared team pages, Settings and My details join them; only For you stays `focusOnly`); a focused guest's Overview (the editors' entry) leads More instead of taking a bar place. No second menu and no pill strip; since 2026-12-05 the one workspace switcher holds the teams ("Team workspaces" above), so for someone with two team workspaces a second team's rows no longer lead More.
- Phone bar: AV, My Sundays, This Sunday, Academy. Creative with Sundays, My Sundays, Shoots, Academy. Creative with no Sundays (a social poster), Social, Shoots, Academy. Youth only, Youth social, Academy, For you (the last two once the guest allow list opens them, plan step 5). Two teams: the first team's two places then Academy, the second team's places lead More with no area heading. This Sunday, Gear and `/my/help` stay in view for anyone on AV.
- Not focused (today's frame): focus off, no team yet, a worship-only person (own workspace), church staff, and anyone with "Show everything" on, which is the default for coordinators and admins. "Show everything" is a My teams / Everything choice on `/my/settings`, stored per person in D1 (`nav_prefs`), shown only while `teamFocus` is on.
- Pattern picks: Height's sidebar create menu and team visibility dialog (a folded, personal group at the sidebar's foot), Notion's and Height's sidebars (personal ordering). No catalogue screen shows a focus switch; the segmented choice is the hub's own `ui/Segmented`.

### Team groups (2026-12-05, audit H5, `docs/HUB-AUDIT-2026-12-05.md`)

The Team area had grown from about seven items to fourteen and no longer fitted a 1280 by 800 sidebar. It is still one of the three areas, but its items now sit in four small headed groups (`NAV_GROUPS`, `group` on a `NavItem`, both in `src/lib/team.ts`, the one source of truth):

- **Talk** (Chat, News), **Work** (To-dos, Requests, Shoots, Social, Youth social), **Kit** (Gear, Brand kit, Galleries), **People** (Team directory, Series). Items still carry `cap`, `teams`, `chat` and `youth`; `focusNav` filters first and `withGroups` (`team-focus.ts`) then splits what is left, so a group with nothing in it is never drawn. Only people with Sundays get groups: the guest list and the Worship workspace stay flat (off the rota the areas keep their own headings, Learn and Team, since 2026-12-11; with focus on a guest reads one "Read" list). My details and Settings (and Help) keep to the sidebar foot and the account menu; they are in no group (the phone More sheet lists them under a small "You" heading, since a phone has no foot).
- Each group is a quiet fold under the area heading (a 36px `button`, `aria-expanded`, a chevron, `transition:expand`, reduced motion fades). Open by default: Talk and whichever group holds the page you are on, so the current page is never hidden; the rest start folded, which is what keeps every group in view at 1280 by 800 with the Academy open. A fold shows a neutral unread count while shut (Chat's, never red). A hand choice is stored per person in D1 (`nav_groups`, migration 0159, `src/lib/server/nav-groups.ts`, POST `/my/nav/group`, layout data `navGroups`), never in the browser; a toggle on the group you are standing in lasts for that page only.
- Pattern picks (patterns only): Productboard, Slite, Luma and Tines sidebars (headed, foldable groups under a few top areas, quiet chevrons).

### Studio credit (2026-12-05)

One quiet line, "Designed by Nixon Creative Studio", the name a link to the studio's site in a new
tab. One component, `StudioCredit` (`src/lib/components/StudioCredit.svelte`; the name and address
are in `src/lib/studio-credit.ts` and typed nowhere else), with a `tone` for where it sits:

- **`pub`**: the last row of the public footer (`Closing`), under the wordmark, so every public
  page and sign in carry it once. `--pub-quiet` words, `--pub-ink` name; the name is a full
  44px target here (`ui:space`), 24px or more in the signed-in tones.
- **`side`**: the end of the wide sidebar's foot, in line with the clock, every workspace
  (`--side-label` words, `--side-ink` name, `--t-xs` like the clock's label). Hidden under 860px
  of window height so the links never scroll for it.
- **`hub`** (the default): the end of the phone's "More" sheet and the end of Settings, centred.

It only ever sits where a page ends: never in a header, a card, the top rail, a live or console
screen, the Booth TV, an email or a share card. `--t-sm`, one weight step up for the name, and a
hairline that draws in from the left on hover and keyboard focus (colour and background-size
only, nothing under reduced motion). No logo, no icon, no second line. A new place for it needs a
reason; four is enough.

### Sidebar foot (built 2026-12-02)

The wide sidebar's links scroll; under them, behind a hairline, a pinned foot that never scrolls
away. The studio credit is in every workspace; the utilities and the card are team and worship only.

- **No clock** (2026-12-14, calmer hub step 1a): the church-time clock is gone. The booth
  screens have their own.
- **Utilities:** nav items marked `foot` (`src/lib/team.ts`) leave their area and sit here:
  **Something's wrong?** (`/my/help`, `gear.read`, every team, never under "Other teams"), **My
  details**, **Settings**. Same rows, marker and focus as the links above. On the phone they stay
  ordinary rows in "More" (`foot` is a sidebar matter only). An area left empty is dropped.
- **One card** (`sideCardFrom`, `src/lib/side-card.ts`; layout data `sideCard`, streamed: it appears in place once read, people with
  Sundays only): **Get set up** with "2 of 5" while that card still has steps, else the next step
  of the job path they are on ("Sound path", "Next: ...", "2 of 6"), else nothing. Icon tile, title,
  figure, one line, a thin bar in the item's hue: a word and a number beside the colour. Own numbers
  only, never red, nothing that counts down. It hides on the page that already shows the same
  thing (`sideCardHidden`: `/my`, and `/my/learn/paths` for the path), and it only takes room the
  links do not need: it steps aside when they would scroll and comes back once there is space
  (`fitCard` in `Sidebar`, with a margin so it never flickers; about 1100px of window height and
  up). Under 860px the foot closes up, and under 760px the credit steps aside, so the links fit
  a 768px laptop without scrolling. The level and XP are not repeated here: they are in the
  account menu.
- Pattern picks: Linear's and Vercel's sidebars (settings and help pinned to the bottom edge), the
  UI catalogue's "Online Course Certificate Progress Card" (a sidebar card tracking progress with a
  figure) and "Starline AI Workspace Sidebar" (the bottom banner slot, here the person's own next
  step instead of an upsell).

### Top rail (`TopRail.svelte`, built 2026-11-29)

The signed-in areas' corner icons, **silent unless something is wrong or live** (calmer hub step
1a, 2026-12-14; docs/CALMER-HUB-TAKE.md decision 3). The sidebar and the phone bar stay the one
navigation. It is sticky at every width (`--rail-top` is its height) on the page's own surface,
with a hairline once content scrolls under it: never a dark bar, never an inset panel's top.
Focused editors (guides, public pages) have no shell, so no rail. Everything comes from the layout
load (`src/lib/server/rail.ts`); the bell's number and list, the Needs you count and the live clock
stream (`rail`, docs/PERFORMANCE.md "The frame load") and are read through `railNow` /
`frameValue` (`src/lib/frame-stream.svelte.ts`). Until they arrive the bell shows no dot and its
sheet says "Checking" (never "all caught up"), counts beside nav items are absent (never 0, never
red), and a refresh keeps the last value. A new frame value that is slow to read streams the same
way (`streamedLater`) and is read with `frameValue`, never `page.data.x`. Per-role rules are pure
functions in `src/lib/top-rail.ts` (`railPlan`, `switchOptions`), tested in `top-rail.spec.ts`.

**Phone** (below 1024px), left to right: the team's name for someone in two or more workspaces
(`railTeam` in `src/lib/shown-workspace.ts`, the same answer as the sidebar's switcher), else
"Crestview Media & Worship" ("Crestview" where it does not fit), a link home; then search, chat,
alerts and the person, 44px each. **From 1024px:** the search field ("Find a page, a person, a
guide", "Ctrl K") at the start; chat, alerts and the person at the end.

1. **Search**: the Ctrl+K palette (`WikiSearch`), once. The sidebar has no Search.
2. **Chat** (`chat.read`, while chat is on): an icon to `/my/chat` with the unread number, named
   "Chat, 3 unread". The one number in the corner; chat keeps a place on every screen.
3. **"For you" bell** (`notices.read`): `notices/NoticeBell`, a dot (never a number) when something
   waits, named "For you, 3 new". See "Notifications".
4. **Person's menu**: the avatar alone, on every width, opening Appearance, Text size, "Switch to
   ..." (the other workspaces), My details, Public site and Sign out. The first name is its hidden
   name.
5. **Status, only when it matters:** **Live** (`ServiceClock`) while a service is on, linking to
   This Sunday (Worship for worship-only people); **Offline** (`SyncState`, coordinators) while this
   screen is not getting changes as they happen. Nothing else: no next-date chip, no "rota
   changed", no countdown, no pack down, no clock.

"I can't make it" is not in the rail: it is on each date on My Sundays and a row in the phone's
"More". Sticky page parts sit under the rail at `var(--rail-top)`: use it for any new
`position: sticky` in a signed-in page.

## Notifications (`src/lib/components/notices/`)

- **Bell** (`NoticeBell`): from 1024px a popover (a modal `<dialog>` under the bell), below that the
  `Sheet`. Grouped "Needs an answer", "Heads up", "For your information". Focus stays inside,
  Escape closes, arrows, Home and End move between rows. Without scripts the bell is a link to
  the inbox.
- **Row** (`NoticeRow`): coloured icon (`NoticeIcon`), a title (two lines at most), the kind in
  words, "New" and "Needs an answer" in words, the day, then the one-tap buttons or a chevron.
  A pending answer is amber, never red.
- **Inbox** (`Inbox`): filter chips (All, Needs an answer, Schedule, Requests, Updates, Meetings),
  "New and waiting" then "Earlier"; from 1024px two panes (list; details and "Coming up", sticky),
  below that details open in a `Sheet`. The pick is `?item=`. Rows move with `listFlip`, appear
  with `rise`; reduced motion gets none.
- **One tap** (`NoticeActions`, `send.ts`): posts to the existing form actions; never new rules.
- **Phone pass** (2026-12-03, wave 2.3). The header's extras ("Mark all read", "Notification
  settings") are its one "More" (`PageHeader menu`). An unread row has a 44px "More for <title>"
  button (`Menu`, keyboard and touch, never hover only) with "Mark as read", which posts the same
  `?/read` and leaves the row where it is. A row answered with one tap stays put for four seconds
  with the answer in words and a tick (`StatusChip`, "You said yes"), then the list regroups (no
  slide under reduced motion). Undo is offered in the toast ONLY for "I'll be there" (it posts
  `/my?/unconfirm`); a yes to a cover ask or a swap writes the Sheet, so it never has one. Closing
  the phone sheet leaves the list where it was and puts focus back on the row. The bell's empty
  line is the inbox's: "You're all caught up. Cover asks, changes to your Sundays, news and
  meetings land here."
- **Cover, settled** (kinds `covered` and `ask-closed`, 2026-12-03): "Camera on Dec 14 is
  covered. Thank you for telling us." for a job the reader said they can't do once somebody else
  holds it, and "Sam's ask was covered another way" for an ask to the reader that somebody else
  filled. FYI (never in the badge), a tick on the accent, in the hub only: never pushed or
  emailed, the reader's own job or ask only, and never who took it.
- **How to add a kind**: add it to `ForYouKind` and one row in `KIND_META` (`src/lib/notices.ts`:
  group, priority, icon, colour key, word; the only icon and colour map), write a source in
  `src/lib/server/for-you.ts` with its capability and add it to `FOR_YOU_SOURCES`, keep keys
  stable (`kind:id`), give `at` a real time or '', add a spec and a docs/REFERENCE.md table row. Derive from
  existing tables; store a row only for what cannot be derived.

### Settings grid and sign-in page (2026-11-30)

- **Notification settings** (`NotificationSettings`): one table, a row per kind (Schedule, Requests,
  Updates, Meetings) and a column per way of being told ("In the hub", "This phone", "Email"), each
  cell a switch with a 44px target, a tick in the knob when on, and an `aria-label` naming row and
  column. A kind with nothing to push says "None". What is switched on is unchanged (push and email
  stay off); the "not switched on yet" words appear once, behind a "Why?" summary under the grid. The
  table scrolls inside its wrapper if it ever got too wide, never the page; it holds at 320px.
- **Settings rows** (`TourSwitch`): label left, switch right, the state word beside the switch.
- **Sign-in** (`/sign-in`): the email field has the placeholder `you@example.com` (generic, never a
  Roster address) and takes focus for a fine pointer only, never on a phone. Round 2 (2026-12-02,
  after Details Grail and Ando): `/sign-in`, `/sign-in/code` and `/sign-in/check-email` sit on one
  quiet navy stage (`components/signin/SignInStage.svelte`, the same inset panel as the /try closing
  band): two step dots with words (Your email, The code; `aria-current="step"`), a `pub-display-2`
  title and lede on the left, the form on the right from 1024px, quiet help lines under both.
  `signin/EmailField` is the one large field (words on an underline, bound value, problem tied by
  `aria-describedby`), `signin/SharedTick` the shared-computer tick, and the buttons are the closing
  band's (white primary, outline secondary; `.si-actions`, problems in `.si-note`). Every rule in
  docs/FEATURE-RULES.md "Accounts" is unchanged: one email, the code screen for any address, the passkey button
  where passkeys work. On the code screen the form sends itself on the sixth digit, typed, pasted
  or autofilled (`CodeInput`, once per value: a wrong code stays in the boxes and is not sent
  again until it changes); the "Sign in" button stays for no-script and for anyone who prefers
  it, its "Checking…" is `aria-live`, and the server counts both ways the same. `/welcome` gives
  the passkey offer and "Not now" equal weight (primary and secondary, one size), and a device
  that cannot do a passkey skips the page and goes on to where the person was heading; a shared
  computer keeps its card. The footer
  (`Closing`) leaves out its "Team sign in" button on `/sign-in` and `/sign-in/*`; the corner button
  stays at every width.

### Settings sections (2026-12-01)

**Section index for long pages (2026-12-05, audit M12, `admin/SectionIndex`).** A settings or editor page longer than about two screens is cut into sections with an in-page index, never `ui/Tabs` (these pages already sit under a strip) and never links to other pages. From 1024px: a sticky index on the left, one button per section with a few words under its name ("3 of 3 links, player set", "0 of 4 checked") and a "Changed" badge when the section holds an unsaved edit; only the chosen section (`aria-current`) shows on the right, on a capped measure. Below 1024px the sections are folds (48px head with name, summary and chevron, `aria-expanded`), the first open, moved by the `expand` motion. Every section stays mounted inside the page's one form (a closed one is `display: none`), so nothing typed is lost and the page keeps ONE Save (Hub settings has no form since 2026-12-10: each row saves on its own, so the index only moves between sections). A refusal inside a closed section opens it, and an in-page `#link` opens the section holding its target. Used by Field cards (`/admin/content/field-cards`: Camera and intro, Set it once, Every shot, Fix it, Under the glance part), Switches (`/admin/switches`: the "What's switched on" summary stays above; Search, Phone notices, Booth, Switching it on) and Hub settings (`/admin/content/settings`: its ten groups under five entries). Props: `sections` (`id`, `label`, `summary?`, `changed?`, `problem?`), `bind:current`, `titled?`, `tour?`, and a `section` snippet.

- **`ui/SettingsSection`** was removed on 2026-12-05: My details now uses `SettingsGroup` and `SettingRow` directly (see "Personal settings" under "Admin, edit and settings pages").
- **Split pages** (`app.css`, 2026-12-01): `.split-wrap` is the container (named `split`) and `.split` the grid inside it: two equal columns from 52rem of page width, one column below. `form-aside` instead centres a 40rem form in the panel with a 16 to 26rem column on its right edge (2026-12-02), and `.split-sticky` sticks that column under the rail. My details, My settings and Can't make it use them. `ui/StepRail` (`title`, `steps`, `headingLevel`; imported by path, not in the kit index) is the numbered "What happens next" rail, placed inside a `Card`.
- **Layout helpers** (`app.css`, 2026-12-03, wave 2.3): `.below-wide` shows a screen part below 1024px only and `.from-wide` from 1024px only (add `.as-contents` when it is only a wrapper), so a page that draws a phone part and a desktop part needs no page CSS. `.split-col` is one column of a `.split`: a stack from 52rem that dissolves below it, so its children take their phone order from `order` (`SettingsGroup order`; keep the tab order sensible). `.cluster.tight` is a button and its small companion on one line; `.cluster.receipt` a quiet line with one small action at its end.
- **Settings groups and rows** (2026-12-02, pilot on `/my/settings`): the calm settings look. `ui/SettingsGroup` (`id`, `title`, `help`, `sem`, `state`, `tone`, `tour`, `pad` rows or body, `action` snippet) is a heading line OUTSIDE a single flat panel (hairline ring, no lift, no tinted header). The heading line is what makes the page read at a glance (2026-12-02, after the pilot read as too flat): the `sem` icon tile (colour and icon from `semantics.ts`), the title at 20px 650, and a `state` chip on the right in words ("Alerts off", "5 devices", "Showing"; `ok` only for something switched on, never red). Every group on a settings page gets a `sem` and, where it has one, a state; `ui/SettingRow` (`label`, `hint`, `id`, `stack`, `inline`) is one setting: name (16px, 560) and a hint (14px, 400, `--ink3`) on the left, the control on the right once the group is 30rem wide, under the words below that or with `stack`. `inline` keeps a short control (a state chip, a one-word link) on the right at every width, so a phone list of states takes one line a row (Switches, "What's switched on"). Rows are divided by a hairline. One panel per topic, never a boxed card per setting; free content (a table, a form, a list of steps) goes in a `pad="body"` group, a list of `ListRow`s in the default group. Weights: group titles 650 at 20px, row names 400 at 16px (regular since 2026-12-15, calmer hub step 7), hints and values 400 at 14px in `--ink3`, so label against value carries the hierarchy (do not use 650 or 700 here). Not exported from `ui/index.ts`: import by path. Used by My settings, Hub settings (`/admin/content/settings`, see "Hub settings saves each setting") and My details. Rota setup (`admin/RotaSetup`, "Rota setup" under the Polish bar) and Switches (`/admin/switches`) are built from these groups and rows.
- **My settings** (`/my/settings`, rebuilt 2026-12-05 on `SettingsPage`): the layout, groups and the one save model are in "Personal settings" under "Admin, edit and settings pages"; the anchors `#phone` and `#notifications` stay. After "Turn on notifications" works, the toast reads "This phone: notifications on." with a "Choose which" link that scrolls to `#notifications` and focuses its heading. Where the phone needs the home screen first, the line is a link, "Put it on your home screen", that scrolls to the install steps above it. Each kind in the Notifications grid has its meaning under it at 14px (`hint` on `GROUPS` in `notices.ts`: "Your Sundays changing", "Cover asks and swaps", "News from the leaders", "Meetings wanting an answer").
- **People is one list** (2026-12-10): the old People matrix and Roster page are the one `/admin/people` table (Person, Status, Services, Most a month, Jobs summary, Best way to reach, Preferences), with the job filter and Under 18s chip in the toolbar; `/admin/roster` redirects and has no tab.
- **Roster rows are read first** (2026-12-15, calmer hub step 7; replaces "Roster rows change in place" of 2026-12-10): Status, Services and Most a month are plain words on the row (Status a `StatusChip`); a person is changed in the Edit sheet (the row, its Edit button, or the row menu), which saves with the same one-field-at-a-time rules and its Undo. The list has one row of switching: the strip's Everyone and New people, then the toolbar's Show menu (On rota, Not on rota, Under 18s, which opens that list). Roles and teams reads the same way: a team place is the word (Member, Leader, Not on it) and the person's Sheet holds the selects. Creative People too: Services and Most a month are words, Edit opens a sheet with the two selects (each saves at once with Undo).
- **Editing the Roster and Setup** (2026-12-02, contract 1.8): coordinators (`roster.edit`, `setup.edit`) see an "Add someone" button in the Roster header and a quiet "Edit" button per row (an `actions` column) that open a `Sheet` with one Save in its footer; Setup gets a "Change services and swap date" card and an "Add a special service" card above the read tables. Nothing writes on a keystroke; a refusal shows in `Field` `error` beside the field (a stale one carries what the Sheet holds now, so the next Save expects that); a success is a `Notice` that says the page catches up in a few seconds. Time fields are plain text ("9:30"), the swap date is a date field. No phone, notes, coordinators or recipients field exists.
- **Rota setup and Switches** (split 2026-12-02): Setup was two pages on one screen, so it is two tabs. **Rota setup** (`/admin/setup`, `rota.read`) is only the Sheet's Setup tab, read only: Services, Next swap date, Coordinators, Special services, as `s-6` cards. **Switches** (`/admin/switches`, `search.manage`, so coordinators still see where things stand and reindex; each switch action checks its own capability) is a settings page on `SettingsGroup` and `SettingRow` in two columns (`.split`): "What's switched on" (a row per switch: Phone notices, Forms in the hub, Short emails, Ask the hub, Search by meaning, Read words out of pictures, I'm here; the control is a state chip with an icon and a word, On, Off, Not set up, "On for test only", "Being tried", that links to the group that changes it; the heading chip counts how many are on) and the Booth check-in code on the left; Search (`search/SearchSetup`: a row for the index, a row per AI switch) and Notifications to phones (`pwa/PushAdminCard`: a row per choice, the chosen one marked "Chosen", then "Send me a test") on the right; the "Switching it on" cards (`ui/SetupSteps`, admins) under both, two across. Off is neutral, never red. Copy says "the switch checklist" and "the Claude key", never an environment variable name or a file path. Logs moved to Insights at the same time.
- **My details, Profile**: from 56rem of page width the document layout (as a page aside with a measure, 2026-12-02): the form column in the middle of the panel (max 46rem, its own `.settings` container, so each section head sits over its card) and a 20rem rail pinned to the panel's right edge with the live "How teammates see you" card (a tighter panel gives up the left track first), sticky at `--rail-top + --s-4`. Sections: Your picture (`PictureEditor`, its own forms, outside the profile form), About you and What teammates can see (ONE `<form action="?/profile">`, ONE Save). Below 56rem one column, the preview a plain card directly above the Save bar. The preview reads the same `$state` as the fields, shows an email or phone only when its switch is on and `sharingLocked` is false (otherwise "Only coordinators can reach you"), and with `textHidden` shows only the name. Wave 2.3 phone changes: the picture button has its file rule under it ("JPEG, PNG or WebP, up to 20 MB. It is cropped to a square."); each switch says in words what it means now ("Teammates can see this" or "Only you can see this", as the field's hint, and nothing extra when sharing is locked); the Save bar is the kit `ActionBar` (docked above the tab bar below 1024px, a sticky foot from there) whose note reads "Unsaved changes", or a `StatusChip` "Saved" for three seconds after a save (a polite status says it aloud); leaving with unsaved changes asks first (`useUnsavedGuard`, a `ConfirmSheet` "Leave without saving?", quiet after a save); the header's Profile and Availability views are chips below 1024px (`Tabs phone="chips"`). The coordinator nudge is a banner above the sections (its own form cannot sit inside the profile form). `OwnRecord` follows the sharing section, passed to `ProfileCards` as its children.
- **Sticky save bar**: "Save my profile", a quiet "Changes show to the team once saved" and a neutral "Unsaved changes" while typed values differ from the loaded ones. It is exactly as wide as the form column and sticks to the foot of the form, above the tab bar below 1024px, and sits in the flow at the end so it never covers the last field.
- **My details, Availability**: from 64rem two columns, each its own `.settings` container: My wishes (paired rows, the Sundays I can't do as one wrapping row of checkbox chips) beside Dates and calendar, whose first row is When I can't serve with the away count (the one away screen, flow audit 8).

### Public shell (`src/lib/components/site/`)

`PublicShell` (used by `(public)/+layout.svelte` and `+error.svelte`): skip link, `main#main`
(tabindex -1) full bleed, then `Closing`; background `--bg`, no rounded panel. The first block
clears the corners (`--topline-h`); the home hero runs under them. `--dock-clear` keeps the foot
of the page above the Dock; a sticky card uses `--sticky-top`.
Moving between public pages (2026-12-11): a page the browser prerendered on hover or press opens as a whole-page load, and `@view-transition { navigation: auto }` on public pages fades it like a router move (motion allowed only), so nothing snaps; home's film opening is skipped on a prerendered home page. Rules and why: docs/REFERENCE.md "Security headers", Speculation rules.
The one-tap `/go/*` pages (`go/GoPage`) clear the corners the same way and draw no Dock, so the page's docked `ActionBar` on the bottom edge has nothing floating over it (wave 2.9). A notice (`GoNotice`) already carries its own sign-in button, so its page passes `prompt={false}` and never repeats it (public polish, 2026-12-05). The bare "not switched on yet" answer for an unset `LINK_SECRET` (`notSwitchedOn`) is a small self-contained page with a heading and a Team sign in button, dark-mode aware, no assets. The sign-in form is `novalidate`: a bad or empty email shows the field's own calm message, never the browser's tooltip.

- **The shape** (2026-11-28): the public side is one landing page (home) with a few pages beside
  it. Since 2026-12-09 home is the front door of "Crestview Media & Worship": the three teams as
  equals (the Teams block, below) and one form that asks which team, beside the three team pages
  `/av` (AV Team: a control room since 2026-12-12, same anchors), `/creative` and `/worship` (always public),
  then `/watch`, `/learn`, `/try` and sign in. `/jobs`, `/sunday`, `/get-involved` and
  `/team` answer 308 with the query kept (`src/lib/content/moved.ts`): `/jobs` and `/sunday` to
  `/av#jobs` and `/av#sunday`, `/get-involved` to home's `#join`, `/team` to `/sign-in`; an old
  home hash for an AV section (`/#jobs`, `/#path`...) is forwarded to `/av` by home itself
  (`avHashTo`), so home never takes one of those ids. The `/av` block ids are those anchors
  (`jobs`, `sunday`, `roles`, `join`; sections sit `--sticky-top` from the top), and arriving at
  one is held there while the hero adds its runway (`public/keep-anchor.ts`). `/learn` stays
  public as the one "more info" page: it only links to free outside lessons, and someone curious
  should be able to watch one before giving a name.
- **`TopLine`:** two corners fixed over the top, not a bar. Left: the Media Team logo (`Logo`, 34px tall, 28px under 480px via `--logo-fit`; "The logo" under "Frame").
  Right: "Try a Sunday" (from 480px; hidden on `/try`, on home, where the hero and the Dock's Join carry it, and on `/creative`, whose hero carries it) and, always, **"Team sign in"** to
  `/sign-in` (signed in: "Back to the hub", see below), an outlined pill with an icon and words at every width (over the film it is filled with `--chrome` at 72%, so white words keep 4.5:1 over any frame).
  It never hides on scroll and nothing replaces it. **Scrolled state** (2026-12-05): while
  someone reads down the page (`data-corners='hidden'`) it folds to its icon, a round `--tap`
  button in its pill, so it no longer lies over headings and the controls at a section's right
  edge. The words stay inside the link (`.w`, its name for a screen reader, never `display:
none`) and come back on hover, on keyboard focus and, from 720px, with the other corners on
  the way up; a phone keeps the round button on the way up too and gets the words back at the
  top of the page. Only `gap`, `max-width` and opacity move, with no transition under reduced
  motion. From 30 minutes before a service until it
  ends, `StatusLamp` to `/watch` joins the corner (`watchPill`); under 480px it sits under the
  wordmark (a light page starts lower to make room; on a dark hero it drops one more row, clear of
  the Pause and Skip pill). White text on the home hero (`onDark`), ink
  elsewhere. Scroll down past 80px and the wordmark and extras slide up and fade (scroll up and
  they return as frosted navy pills, solid navy under 720px so words scrolling beneath never show through, 2026-12-02); the sign-in stays and gains its own pill. Under 720px the wordmark does not come back mid-page (Round 2, 2026-12-02): on the way up it sat over the heading being read, so only the sign-in pill returns and the wordmark waits for the top 80px. "Try a Sunday" here and in the Menu is a `.pub-arrow-shift` pill (see "Public buttons and links"). Under 480px
  "Try a Sunday" is left out (the Dock's Join does it). The scroll logic is
  `nextCorners` in `site/helpers.ts`.
- **`Dock`:** the public navigation at every width, one quiet frosted navy bar fixed bottom-centre
  (`bottom: max(12px, safe-area)`, a soft shadow, no ring). It holds **the sections of the page it is on**
  (2026-12-03, `pageDocks` in `hub.ts`, read through `dockFor(path)`: home has Jobs, Path, Sunday, Join;
  `/creative` Pictures, Jobs, How, Join; `/learn` Lessons, Desk, Photo, Join; `/watch` Live, Join;
  `/worship` Line-ups, Week, How, Join (2026-12-12); each entry also lists the block ids to watch and which item owns the sections with none of their own)
  and "Menu". Pages with no entry (sign in, `/try`, privacy) get home's items, linking to home, with nothing
  marked. A Dock item links to a block id, so every block renderer puts `id={block.id}` on its root
  (Gallery, Guides and the cta band gained it with this change); `hub.spec.ts` checks every item
  against its page's default blocks. Below 720px it has one steady width
  with five equal places, an icon over a short label (48px tall); from 720px every item is a text
  link. **At most one item is marked** (2026-11-29, redone 2026-11-30): the lighter pill follows the
  section in view (`currentSection`, then `dockOwner`: "why it matters" belongs to no item, so
  nothing is marked at the top or until Jobs; Path lights Path; the pictures and the voices belong
  to Sunday; the questions and "Where we need people" to Join, so Sunday is never lit at the form) and glides between items: on a page change it is a view transition element (`dock-indicator`, springy); while scrolling home, `use:glide` slides the new pill from the old one's box (a FLIP, 240ms, `--ease-spring`; the old box is read in `measure` just before the section changes; nothing to slide from, it fades in; reduced motion, it just appears); the same on every page with its own Dock. Join is the one filled item (white pill, navy text, set a `--s-2` margin apart from 400px from the other items so it reads as a button rather than the item you are on, 2026-12-02) while the call to action is due: on a page with its own Dock from the moment the first section after the hero is in view until that page's Join section is 25% on screen; on the other pages always, except `/try`. See "Closing form, roles line and filled Join (2026-11-30)".
  On a mouse (`hover: hover` and `pointer: fine`, also on keyboard focus) a link swipes: a sky
  panel then a white one rise behind it and the label rolls to a navy copy, about 450ms. Reduced
  motion: a plain fill, no movement. `view-transition-name: dock` sits on the blurred element
  itself. It stays at the foot of the page (the footer repeats none of its links). The tick-mark
  ruler and its caption strip were dropped (2026-11-29): they covered the pictures and the form.
  `PublicShell` sets `scroll-padding-bottom: var(--dock-clear)` on the page, so an anchor or a
  focused field scrolls to above the Dock, never under it. On a touch screen the Dock also steps
  aside (opacity 0, `inert`) while a field in the closing form has focus and returns on blur.
  A shared gallery link (`/gs/<token>`) has the Menu alone: its readers may not be from the church.
- **Menu panel:** part of the Dock (it grows into it; see "The Dock grows into the menu" below), a native modal `<dialog>` (Esc closes, focus is trapped and returns to the Menu button, the page behind is held still). It holds the pages: Creative team, Watch live, Learn the jobs (`morePages`), with Home (`homePage`) first on every page but home, since there the Dock holds that page's sections, each a row with a small 4:3 picture beside its name and blurb (Round 2, after the UI catalogue's `kinfolk` full-screen menu: `MENU_PHOTO` in `Dock.svelte`, approved photos only through `resolvePhoto`, `alt=""` and never captioned, a tinted panel when the photo is not public-ready; 72px wide on a phone, 96px from 720px; it zooms 8% on hover or focus, not under reduced motion), then "Team sign in" (or "Back to the hub"), "Try a Sunday", Appearance and Text size. Any link closes it.
- **`Closing`** (the `<footer>`, rebuilt 2026-12-02 after the Details Vault "Footer 1", no smooth-scroll library; its giant drifting "Crestview Media" line came out the same day as too loud for the last thing on the page): on `--pub-tint` and quiet, so it repeats neither the Dock nor the Menu. Top band: a statement line (who the team is), then "Team sign in" (or "Back to the hub") and the church's own site, whose hover draws a line and nudges the link while the other dims. Bottom band: a `--pub-rule` hairline, the Media Team logo (`Logo`, not a link) on the left, Appearance and Text size on the right, then the maker's credit as a last full row ("Studio credit"); and, behind all of it (public lift step 2; first a solid row under the footer, changed on Nathan's word 2026-12-11), the church's name as a very large faint "Crestview" backdrop: real text in an `aria-hidden`, `pointer-events: none` layer (`.word`) spanning the gutters, at 5% of `--pub-ink` (`color-mix`, so it follows both themes; the footer's words and controls stay AA over it), set into the foot of the footer and clipped by it, so it adds no height. Sized in container units (`22.8cqi`) so it fits at every width and in Large text. On a phone it is lifted clear of the Dock; the Dock clearance (`--dock-clear`) is the base row's bottom padding. As the footer arrives the page above shrinks a little and rounds its bottom corners (`footPose` in `src/lib/blocks/footer.ts`: scale and radius on `main`, which is `overflow: clip`, `z-index: 1`, `--bg`) and the two bands rise at different speeds (`data-depth`). Reduced motion or Save-Data: nothing moves, nothing is hidden. No marquee and no drifting type in the footer; the backdrop wordmark is still. The last thing a visitor reads is still the sign-up panel.
- **Back to the hub** (`site/hub-return.ts`): anyone signed in, church staff included, gets it in
  the corner, the Menu and the footer instead of "Team sign in". It returns to the hub page they
  came from (`/my`, `/admin`, `/worship-team`, `/wiki`; kept for this tab), else their workspace home
  (`page.data.hubHome`, from `hubHome` in `src/lib/hub-home.ts`). Public pages have no sidebar.
- **`TryDialog`:** any plain click on a link to `/try` (`/try?job=sound` picks the job; modified
  and middle clicks, new tabs and the `/try` pages themselves are left alone, `shouldOpenTry`)
  opens `TryForm` in the shared `Sheet`: a bottom sheet on phones, a centred panel from 1024px.
  It posts to the same `/try` action; a refusal shows its words in the form and a save shows the
  thanks in the dialog (`TryForm`'s `onresult` prop keeps the page from navigating). Without
  scripts the links go to `/try`. Under 720px (wave 2.7, 2026-12-03) "Send it" is docked in the
  sheet's footer with the reassurance line over it (`TryForm dock`; the footer button posts the
  form by its id, `trydlg-form`, and `onbusy` keeps its spinner in step), so it stays above the
  keyboard; from 720px it stays at the end of the form. The thanks is a receipt: two labelled
  rows, Job and Sunday ("Any Sunday" when none was picked), from `tryReceipt` in
  `site/helpers.ts`, drawn by `site/Receipt.svelte`, never the visitor's name or contact, with Close in the footer. The sheet
  never closes itself. `/try/thanks` draws the same rows from `?job=` and `?sunday=`, which the
  action adds to its redirect and the page checks again; opened with no real job it goes to
  `/try`, so nobody is thanked for a form they never sent.
- **A refused send goes to the first problem** (every `TryForm`): it takes the focus and scrolls
  to mid screen. The home and `/creative` forms post to `/try`, so a mistake there lands on that
  page, where the field would otherwise be well below the fold.
- **Dates in the hub glimpse** (`preview-fixture.ts`) are never typed: `demoSunday(weeks)` counts
  from the coming Sunday.
- **Error pages** (`src/routes/+error.svelte` is the shell, `site/ErrorBody.svelte` the words, buttons and places; wave 2.7): every error keeps the public shell and
  the `--pub-*` scale (no `--gutter`, no `Card`). A `pub-display-2` heading that takes focus on
  arrival, one line, then the buttons (full width under 720px). A 404 signed out says "We cannot
  find that page" and lists the places that exist as ruled 48px rows, built from `dockItems` and
  `morePages` plus Try a Sunday and Team sign in (never typed twice); signed in it offers Search
  and three hub places. From 1024px the words sit left and the list right. A 500 says it was our
  side and who to tell: the leaders' names from Setup (`coordinatorList`, "a leader" when there
  are none), never a name in the copy. The `/go` link pages are not restyled here.

### Closing form, roles line and filled Join (2026-11-30)

Stage 8 of `docs/PUBLIC-REDESIGN-PLAN.md` (sections 5.9, 5.10).

- **`tryForm` variant `closing`** (`blocks/parts/TryFormClosing.svelte`): the dark closing panel (inset and rounded, see "Closing panel and the quiet footer").
  Full bleed from inside the component (a `::before` at `inset: 0 calc(50% - 50vw)` in
  `--pub-stage`, clipped by the shell's `overflow-x: clip`; `PageBlocks` needs no `bleeds`
  entry), `min-height: 100svh` (90vh from 1024px), padding `--pub-section`, bottom padding
  clear of the Dock. `block.title` is an `h2.pub-display-1` (rises by lines), `block.lede` at
  `--pub-lede` in `--pub-quiet-on-stage`; `items` are not drawn. From 1024px words 5fr, form 7fr.
- **Picture behind the panel** (public lift step 2, 2026-12-11; `src/lib/blocks/closing.ts`): the closing panel sits over a full-bleed approved library photo or muted clip of church life. The block's optional `backdrop` field (`media:<id>`, a photo or a clip, "Picture or clip behind the closing form" in the page editor) wins; with none, `CLOSING_BACKDROP` (a `life-*` picture) is used, fetched by the loader through `closingDefaults` (never through `mediaRefs`, which the editor checks on save, so a stored page needs no republish). It is drawn only when `resolvePhoto` / `pickVideo` say it is public ready; otherwise the plain navy panel. The picture is `aria-hidden` and covers the whole panel edge to edge as its background (the layout of 2026-12-11 step 2 follow-up; Nathan, 2026-12-12: "the picture being part of the entire section and the dark gradient on the left side", reversing the clear strip above the words that had replaced it). A `.scrim` of `--pub-stage` is strong only where words sit straight on the photo: from 1024px a left-to-right gradient, 86% at the left edge, 80% at 38% across, 12% by 56% and clear at the right edge, so the heading and facts sit on the navy and the photograph shows at full strength across the top and right edges and around the form card; on a phone 66% at the top, light in the middle where the form card covers it, 68% at the foot under the facts. Fixed three times after step 2 first shipped (94% to 86% over the whole panel hid the picture; a side-weighted scrim was covered by an over-wide form card; the strip replaced the full-section picture and was reverted): a cold viewer must say "a photo of church life" in a screenshot at 375 and 1440px. The form sits on its own solid card (`.pic .form`, `--pub-stage` 92% with `--pub-on-stage`, opaque), so its fields stay AA whatever is behind; over a picture the lede and facts use full `--pub-on-stage`. Contrast of the words is measured against the lightest pixel of the real picture behind each word (worst case about 4.8:1 on a phone, 7.4:1 and above from 1440px, measured at the 2026-12-11 step 2 follow-up). The picture is the panel's own width (the panel is inset from the screen by `--pub-panel-inset` by design; `sizes="100vw"` makes the browser take the 2400px file at 1440px). Parallax: the picture is 5% taller than the panel and drifts about 3% with a CSS `animation-timeline: view()` (only where supported and not under reduced motion; no script). A clip is muted, looped, `preload="none"`, held paused under reduced motion and Save-Data, with a 44px Pause. References: Build Australia, Casa Momo footer, Joinvoy (patterns only). Nothing about the form's behaviour changed.
- **Several jobs** (2026-12-04): the job tiles and chips are tick boxes ("Pick as many as you like." under the question); ticking "Not sure yet" clears the others and ticking a job clears it. The thanks receipt says "Jobs" and lists them ("Sound and Camera").
- **The question box** (2026-12-04): both layouts end the details with an optional `Field` textarea, "Anything you'd like to ask?" (500, counted), so the FAQ notes' "ask in the form" has somewhere to go. It is the last field before Send, never required, and keeps its words on an error.
- **`TryForm` `layout` prop** (`'card'` default, `'closing'`): `card` is the white form as
  before (home card, `/try`, `TryDialog`). `closing` is no card, two numbered steps: "1. Which
  sounds like you?" (the same radios, "Not sure yet" chosen first; light tiles with the job icon
  and colour, 2 columns on phones with "Not sure yet" full width, 4 + 3 from 1024px; a checked
  tile gets a thick coloured border and a tick, focus is a white ring) then "2. How do we reach
  you?" (name and email or phone, side by side from 1024px) and one white "Send it" (full width on
  phones). Field names, the trap field, validation, the `/try` action, `onresult` and the error
  and thanks states are shared with `card`. Since 2026-12-11 `card` asks in the same order: the
  jobs first, then name and contact, so home, `/try` and `TryDialog` all read the same way. Field text on the band is restated with `:global`
  rules in `TryForm.svelte`; errors use the `--badbg` / `--badink` pair.
- **`openRoles` variant `line`:** one sentence (`coveredText` or `neededText` with `{job}`)
  with a job-colour dot (accent dot when every job is covered), 16px weight 600, no card, chips or
  button, keeping `id`. It sits on the page colour as the eyebrow of the band after it. No variant
  or `card` is today's card.
- **Dock Join:** `joinFilled` in `Dock.svelte`. On a page with its own Dock (`pageDocks`) it is true once some section is in
  view (the hero is behind, `currentSection` is not '') and until `#join` has risen above 75% of
  the viewport height; on other pages always, except `/try`. No transition for reduced motion. The
  one-marked-item rule is unchanged: the indicator keeps following the section in view.

## Motion

Full motion, kept fast and quiet (Nathan, 2026-11-21). Inline scripts, inline event handlers and outside scripts, fonts, frames or connections fall under the page Content Security Policy (`src/lib/csp.ts`, enforced since 2026-12-10; docs/REFERENCE.md "Security headers"): GSAP and three.js are bundled, an inline `<script>` in `app.html` needs `nonce="%sveltekit.nonce%"`, and a new outside source needs a line in `csp.ts`.

The rules:

- **Fast.** UI motion stays under 250ms (page changes about 280ms in total). Only `transform` and
  `opacity` animate: no jank, no layout shift.
- **Reduced motion means nothing moves:** no View Transition, reveals never hide anything, sheets
  appear without sliding, presses do not scale.
- **Every interactive thing answers.** Press: `scale(0.97)` on buttons, tabs and `.tap`; link cards
  `scale(0.985)`. Hover (`@media (hover: hover)` only): link cards lift `--lift` with `--e-2`, list
  rows tint and nudge their chevron, a Button's `iconEnd` nudges 2px.
- **GSAP is for the public pages only** (pinned version, plugins ScrollTrigger and SplitText). It is
  loaded by `loadMotion()` (`src/lib/components/public/gsap.ts`) with a dynamic `import()` inside
  `onMount` or a Svelte action, so the server render and `/my` and `/admin` never download it.
  Every animation lives in `gsap.matchMedia()` (reduced motion and breakpoints) and is reverted on
  destroy. Signed-in areas keep the CSS and Svelte motion above. `use:scrollReveal`
  (`components/public/scroll-reveal.ts`, on the `.page-wrap` in `PageBlocks`) rises each block heading
  by lines and fades its section up 24px, once; reduced motion does nothing.
- **Never swipe-only or drag-only.** Anything you can drag or swipe also has a button or menu item
  (WCAG 2.2, 2.5.7); hover-only controls also show on keyboard focus and touch.

| Token                 | Value                                       | Use                                                 |
| --------------------- | ------------------------------------------- | --------------------------------------------------- |
| `--dur-1`             | 120ms                                       | Press, colour                                       |
| `--dur-2`             | 200ms                                       | Hover lift, chevrons, small reveals                 |
| `--dur-3`             | 280ms                                       | Sheets, section reveals, progress, pills            |
| `--dur-page`          | 260ms                                       | Page transitions                                    |
| `--ease-*`, `--press` | out (0.16, 1, 0.3, 1), in-out, exit, spring | Arriving, moving across, leaving, indicators, press |

### Page transitions (View Transitions)

The root layout calls `document.startViewTransition` from `onNavigate`.

**Signed-in areas: the frame never moves** (Nathan, 2026-12-06). For that one transition the
panel (`main.panel`) is named `page` and the root carries `data-nav-page`: everything outside the
panel (sidebar, rail, phone header and tab bar, the panel's surface, corners and ring) swaps in
place with no animation, the old page goes at once and the new one fades in (`--dur-swap`). No
slide, no blank gap, no flash of the navy behind. The name is set and cleared by the layout,
never in CSS: a lasting name on `<main>` caps its fixed children and stops blur inside it (see the
traps below). A change between shells (a focus page and the panel) names whichever side has a
panel. Never bring back a slide or a fade-out of the whole root for signed-in pages.

Public pages and same-page `?tab=` changes without a panel keep the older shape: the old page fades
out (`--dur-page-out`, 100ms), then the new one fades in (`--dur-page-in`, 180ms), never a
cross-fade.
A page that kept the person waiting (the loading bar was up, `data-waited`) leaves in 60ms (`--dur-page-out-waited`), so the exit never adds to the wait.
Back reverses it (`data-nav="back"`); same-path changes get none. Between public pages the framed transition, the carry-over and the sign-in sheet replace this (see "Public page transitions"). Named elements hold still or
glide: `sidebar`, `dock`, `topline-left`, `topline-right`, `site-header`, `tabbar` and the springy
`*-indicator`s (`dock-indicator`). Traps (vault
gotchas): no lasting `view-transition-name` on `<main>` (the one-transition `page` name above is the exception), a wrapper of fixed or sticky children, or an
ancestor of a `backdrop-filter`; write `-webkit-backdrop-filter` first.

### Shared elements, reveal and things appearing

- **Shared elements:** a card that opens a page grows into it by itself ("Card opens into its page"
  below): mark the list, never name each card. `vtName` (`#lib/motion.js`) is only for an element
  that stands for the same thing on both pages and appears once on each (the next-Sunday ticket):
  `style:view-transition-name={vtName('sunday', card.id)}`, unique per page, never in a list.
- **Reveal:** `use:reveal` (`{{ index: i }}` for a 50ms stagger, capped at 6) hides only elements
  that start below the fold; they rise 14px and fade over `--dur-3`. For section blocks and card
  grids on long pages, never the page header or anything to act on at once.
- **In place:** `transition:rise` for `{#if}` blocks (a saved note, an error): 220ms, 8px rise.
- **Opens and closes:** `transition:expand` (`#lib/motion.js`) on the one block inside a plain
  `{#if}` a person toggles (show more, an edit form, a picker, a revealed answer): the height eases
  open while it fades, and closes the same way, so what is below glides instead of jumping
  (220ms; reduced motion: a 120ms fade). Never on an `{#if}` with an `{:else}` (both branches
  would draw at once): there, `in:rise` on the incoming branch. Inline errors and saved notes
  after a form post get `in:rise`. Content that stays mounted uses `Collapse`.
- **Scrolling glides.** `html` has `scroll-behavior: smooth` (no-preference only), so a `#` link,
  a skip link or a field taking focus glides into place. A change of page or query jumps: the
  root layout sets `data-navigating` on `html` from `beforeNavigate` until the scroll reset is
  done. Script scrolls still pass `behavior` themselves.
- **Pictures fade in.** The root layout starts `startImageFade` (`#lib/image-fade.ts`): a picture
  that has not loaded yet is hidden (`data-img-wait`) and fades in over `--dur-3` once it loads or
  fails. A server-rendered picture already on screen is left alone (it may be half drawn), and
  `data-no-fade` on a picture or a parent opts out, as does a public hero (`data-vt-hero`). No
  component needs code for it; reduced motion shows pictures as they arrive. Field errors rise in
  like other messages.
- **Boxes and bars.** Ticking a checkbox or radio presses it in and springs back (scale only, under your own press, never on load; the browser still draws the tick). A bar or column whose size comes from a style binding (practice rounds, charts, coverage) eases to the new size over `--dur-move`; reduced motion jumps.
- **Controls never hop.** A row of controls whose widths change with what is picked (a job
  set that grows or shrinks with the service) must not share a wrapping row with the title:
  `SlimHeader stackEnd` gives `end` a row of its own at every width. Inside it the order is fixed,
  and anything that comes and goes (live buttons) sits last, pushed to the far end, so nothing
  before it moves.
- **Live marker glides** (2026-12-02): in a live run the "Now" mark travels instead of blinking.
  `use:glideMark={{ key, selector }}` (`#lib/motion.js`) on the box holding the items (the cue
  grid's `.grid-scroll` with `outset: 3`, the run list `nav`): when `key` (run id plus current
  item) changes, ONE ring glides from the old item to the new one over `--dur-move`, eased out,
  then fades over `--dur-swap` while the item's own mark takes over. The ring is drawn inside the
  box, so it scrolls with the items; during the glide the new item carries `data-gliding` and its
  component hides its own outline (`CueTile`) or fill (the run list row) for that moment. No
  re-mount, no pulse (only live things pulse, and the run is the live thing, not the marker).
  Transform and opacity only; reduced motion, the mark just changes. A new list with a moving
  mark uses the same action, never a second marker element of its own.
- **Finishing a checklist** (2026-12-02, `/my/checklist`): when the last step is ticked (never on a
  page that opens finished, never when ticks are cleared), `ripple` (`#lib/motion.js`) swells each
  ticked box once, top to bottom (35ms stagger, capped at eight steps, scale only), and the calm
  "All done" badge (`StationReady`, the state green beside a tick and the word) settles into the
  fixed-height save line under the meter (its polite live region reads it out) after 180ms
  (`--dur-3`, `--ease-spring`, a 6px drop). It stays while every step is ticked. It is part of the page, not an overlay, so "One overlay at a time"
  is untouched: it never waits on or hides a toast, tour or moment. No new sound (the existing
  opt-in interface sound is unchanged), no confetti; reduced motion: the badge just appears.
- **Lists that change:** `animate:listFlip` on the child of a keyed `{#each}`: rows glide 200ms
  to their new place; reduced motion, they jump. Used by `DataTable`, `StageBoard` (cards also
  cross columns: `cardCrossfade`, one pair per board), `SundayList`, `ConfirmCard`, `ForYouList`.

Phones: the tab bar's pill glides; `Sheet` and `DetailPanel` slide up with a drag handle, a Close
button and Esc; taps show press feedback, never the grey highlight box.

### Card opens into its page (2026-12-02)

In the signed-in areas a tapped card grows into the page it opens, and going back shrinks the page
header into the same card. The root layout does it in `onNavigate`, like the public carry-over:

- **Mark the list, not the cards.** `data-vt-cards` on a list (`ul`, `table`) makes each row
  (`li`, `tr`, `article`) a card for any link inside it; `data-vt-card` marks a single card. Marked
  today: `DataTable` (whenever rows link, so `/admin/people`), `ListPane` (person to person),
  `SectionCards` (guides), `CourseShelf`, and the course and guide lists on `/my/learn/paths` and
  `/my/learn/library`. The landing place is `[data-vt-detail]`, on `PageHeader`'s title grid and
  `SlimHeader`'s left side, else the page's `h1` (a guide).
- **One name, one navigation.** The card and then the header carry `hub-card` (`CARD_VT`) only
  for that transition: named on the card before the old snapshot, dropped, set on the arriving
  header, cleared when it ends. So a name is never on a page twice, however long the list.
  `cardOpens` decides: a link to another signed-in page, never a public one, never the same page.
- **Back** (the browser's, or the page's own back link) lands on the same card: the layout keeps
  which link it was (`lastCard`).
- **The look:** the box grows from card to header over `--dur-page` (`--ease-out`), clipped with
  rounded corners; the pictures keep their size from the top left (`object-fit: none`), so words
  never stretch: the card fades out in 100ms, the header fades in over 180ms from 60ms. The page
  around it keeps the usual signed-in fade.
- **Sheets too.** `Sheet` takes `from` (the row that opened it): it grows out of that row and
  shrinks back into it on any close (Close, Esc, the backdrop, a drag), through `morphOpen`
  (`#lib/motion.js`, `data-nav="morph"`: the page stays put, the backdrop fades, the moving box
  carries the sheet's surface). `SundayList` uses it.
- **Skips quietly.** No card on screen, a slow page already showing its `Skeleton` (the people
  profile after 300ms), reduced motion or no View Transitions: the normal page change.

Draws on the local UI catalogue's "Expanding Card" (01M47YS24V5J6CMS0QMAAQ9H4D), "A sheet rises
over the list" (01M4QGF035DH5M054RD0WQMKW3) and the masonry lightbox that grows a card into full view
(01M4WQ5XN2JQNP4SB5DYRJZZAQ): the box grows from where you tapped. Native API only: one transient
name, no overlay or copy of the card.

### Title tucks into the rail (2026-12-02)

As a signed-in page scrolls, its title row (`[data-tuck]`, in `PageHeader` and `SlimHeader`)
lifts 4px, shrinks a touch and fades while it slides under the sticky rail, and the same words fade
up into the middle of `TopRail` (`.rail-title`). The iOS large-title idea, on the hub's rail; the
catalogue's Shop landing (01M4HNJSYRHVKGC87RW8MC8HBH), whose search bar tucks into a sticky header on
scroll, is the web version of it.

- **Scroll-driven, no script for the motion.** The title row is the subject of a named view timeline
  `--page-title` (inset by `--rail-top`, so it measures from the rail's bottom edge), and
  `AppShell` hoists it with `timeline-scope` so the rail can follow it. It tracks the finger both
  ways. Only opacity and transform move.
- **The words** reach the rail through `tuck` (`#lib/page-title.svelte.ts`), the action on the
  title row: the last header mounted owns them. The rail's copy is `aria-hidden` (the `h1` is the
  title) and ignores the pointer; in a narrow gap it ends in an ellipsis.
- **Phones:** the top row is sticky, so the tucked title stays in sight, taking the team name's
  place; `--rail-top` is its height below 1024px too, so sticky page parts and jumps stop under it.
- **Flat elsewhere:** without `animation-timeline` and `timeline-scope` (Firefox today), the title
  just scrolls away and the rail stays as it was; reduced motion stops the animation, so the title
  stays drawn and the rail's copy stays hidden.

### Feedback: every action confirms within 100ms

**The frame answers a press at once** (2026-12-05, `src/lib/nav-pending.ts`, docs/PERFORMANCE.md "The frame answers the press"): a click waits for the next page's data, so the sidebar, the phone bar and every `ui/Tabs` strip mark the pressed item as current straight away, from `navigating.to` (`shownPath`, `shownTab`), and the marker slides to it (`use:slideMark` in `motion.ts`: transform only, `--dur-move`, nothing under reduced motion). Never derive a nav item's current state from `page.url` alone. A change of workspace waits for its data. The loading bar still waits 150ms, so a quick page never flashes it. A background refresh that re-runs a layout load (`invalidate` from the bell, the service clock) goes through `whenQuiet` (`src/lib/quiet.ts`), never straight from a focus, visibility or timer event.

Every press gets an answer on screen within 100ms, however slow the save (a Sheet write: 10 to 20 s).

- **A refused form shows why.** A long form puts each message beside its field, which can be far above the button, so focus moves to the first field marked `aria-invalid` (`showFirstProblem`, `#lib/forms/first-problem.ts`). `busyEnhance` does it itself; a hand-written `enhance` calls it on a failure.
- **Busy buttons.** `Button busy`: a spinner where the icon goes (or in the left padding), disabled,
  `aria-busy`, same width; reduced motion: a still dot. Forms use `use:busyEnhance`
  (`#lib/forms/enhance.ts`): drops a second submit, keeps no-JS posts and `form` working, `toast:
true` toasts `message` or `problem`, `update: false` for a component that draws its own answer.
  Sign out stays a plain post (a full reload).
- **Toasts.** `toast.show({ message, tone?, undo?, duration? })` (`#lib/toast.svelte.ts`;
  `ui/Toast` in the root layout): 5 s (8 s when it carries Undo), paused on hover or focus, a Close button, at most 3; a
  polite `status` region, errors in an `alert` one. Bottom right from 1024px, bottom centre above
  the tab bar, a live strip and a docked `ActionBar` on phones (`--above-bar`); 200ms rise, 120ms fade, no movement under reduced motion.
- **Over an open sheet** (2026-12-06, `src/lib/toast-host.ts`): a modal dialog covers and
  disables the rest of the page, so while one is open the stack moves inside it as a popover,
  above its pinned footer, and goes home when it closes. Never draw a toast of your own.
- **A save keeps the view** (2026-12-06, `src/lib/forms/keep-view.ts`): SvelteKit goes to the
  address a form posted to, so `?/save` used to drop `?tab=`. The view params (tab, view, who,
  range, when, week, account, area, team) are added to the action as it is sent; a new view
  param goes in that list.
- **Undo over confirm.** If a step can go back, do it at once with Undo in the toast (`undo` on
  `StageBoard`; "I'll be there" and "Change answer" undo each other; "I'll do it" on an open job
  undoes by giving the job back, via `postAction`); a `Sheet` confirm only where it cannot (the Training board).
  Never an Undo on anything that emails people ("I can't make it", "Mark away").
- **Undo from the keyboard** (WCAG 2.2.1). The toast is last in the tab order, so Ctrl+Z (Cmd+Z)
  runs the newest Undo while one shows, unless focus is in a text field or the editor
  (`isUndoShortcut`, `toast.undoNewest`). The message carries "Press Control Z to undo" and the
  button `aria-keyshortcuts`; a toast raised from the keyboard (`toast.lastInput`) stays 8 s, not 5,
  and shows a "Ctrl Z" key beside Undo.
- **Focus stays put.** An action that swaps its own button (I'll be there / Change answer, an
  Undo) moves focus to the replacement after `tick()`, never to the page top. Menus and the palette
  return focus to what opened them.
- **Optimistic, D1 only.** An action that only writes D1 shows its result at once, no spinner:
  `busyEnhance` `optimistic` changes the page and returns the put-back, run with an error toast on
  a refusal (`rollbackWords`). "I'll be there"/"Change answer", "Answered" on `/admin`, checklist
  ticks (queued; a lasting refusal drops them: `refusedStatus`) and `StageBoard` work this way. A
  Sheet write never does: it keeps `Button busy`.
- **Ticks saved on the phone** (2026-12-11, `src/lib/forms/outbox.ts`): a form that only sets a
  tick or mark to a value adds `offline: true` to its overlay options. With no signal its post is
  kept in the phone (localStorage, at most 50, none older than a day), the tick stays on screen,
  and a toast says "Saved on this phone. It will be sent when you're back online." `hooks.client.ts`
  sends them in order, once each, when the connection returns, the app is shown again or 3 s
  after it opens, then reloads the data; a refused one shows its words. Each parcel carries the
  opaque `x-cv-who` mark (`viewerMark`) and is sent only for that person; anyone else's are
  dropped unsent. Uses: a social post's checklist, assigned links' "Mark done", Academy path
  ticks and to-do ticks. Never on a take, an offer, an answer for a team, anything that emails,
  uploads, or has a file. `/my/checklist` keeps its own queue (`tick-queue.ts`).
- **Saves that show at once** (2026-12-11, `src/lib/forms/overlay.svelte.ts`): the frequent
  taps use one `Overlay` per list instead of a spinner. `o.shown(key, stored)` is what to draw;
  `use:busyEnhance={o.enhance(key, value, opts)}` sets the value as the post goes out (`value`
  may read the posted fields, for a form with several answer buttons), takes it away on a
  refusal or a lost connection (busyEnhance says why in an error toast) and drops it in `after`,
  once the reloaded data is on the page, so a row never flickers back. Code that posts with
  `fetch` (a row menu, `postAction`, `menuAction`) uses `await o.run(key, value, send)`, where
  `send` throws plain words on a refusal. The count, meter or "Done" word beside the row reads
  the overlay too. A row that leaves (an answered swap, a taken-back date) keeps its card's place
  on the page until the reload, so nothing jumps; a removed row is `hidden`, no exit animation of
  its own. Uses: the email-link checklist, a social post's checklist and the shot lists (home's
  shoot day, `/my/shoots`: `shownTicks`), to-do ticks and "Take it", the Academy path ticks and
  assigned links' "Mark done", "I'll do it" on open jobs and crew-room lines, swap answers
  and "Take it back", away dates' "Take back" (`/my/availability`, band Me), the band's "I'll be
  there", "I can't make it", offers, rehearsal and choir answers and "I've learned the set",
  read marks (an inbox row, the bell's and For you's "Mark all read", a chat room's "Mark as
  read" and "Mark unread": one shared `roomMarks`, read through `withMarks`). Chat reactions
  already draw at once in the feed (`toggleReaction`). Never for an action that emails people,
  uploads, signs in or out, needs the hub's answer to draw (a cover "Yes", which can lose a race;
  a lesson check, which is marked on the server; "Mark done, next lesson", which redirects) or
  sits behind a confirm dialog.
- **Loading bar.** `NavProgress` (root layout): a 3px `--sky` bar while a page loads, after 150ms.
- **Skeletons.** `ui/Skeleton` (`variant` lines, block, dash, profile, rows) wraps content and, after
  300ms of `loading`, shows grey blocks of its shape: a slow pulse, still under reduced motion,
  never a shimmer. Only for slow parts of a page (the health year); a whole page on its way gets
  the page shell below, never a layout's own table of slow routes.
  **Streamed cards** (2026-12-04, docs/PERFORMANCE.md "Streaming"): a loader may return a side
  card as a promise (`streamed()`, never rejects) and the page draws it with `{#await}` and
  `<Skeleton delay={0}>` inside the same `Card`, so the card keeps its place. Never the lead of the
  page, never anything a `requireCan` has not already allowed.

### Page shell while a page loads (2026-12-10)

A press in the signed-in area answers within 100ms even when the next page's data is slow
(a first visit with no cached copy, a move from My Sundays to Leaders). The nav lights the
pressed item at once (above); if the data is not back after `SHELL_DELAY` (100ms), `#main`
shows that page's **shell**: its title and a calm skeleton of its template. The real page
replaces it the moment it lands. A quick visit never shows it.

- **Where.** `ui/PageShell`, once, in `AppShell` around every page, so the team, worship and
  leaders' frames (`(admin)/+layout.svelte`) all get it; the focused editors have no shell. The
  page on screen stays mounted underneath, hidden, so a failed or cancelled visit returns to it.
  Never a second shell or a layout's own skeleton table in a page or layout.
- **Which template.** `src/lib/nav-shell.ts`: `SHELL_ROUTES`, an ordered list of path patterns
  (`*` one segment, trailing `**` any rest), first match wins. Four shapes from `ui/Skeleton`:
  `list` (rows in a card), `dash` (a band and a grid of cards), `reading` (lines in the narrow
  measure) and `detail` (the profile shape); anything not listed gets `plain` (a few lines), and
  `none` keeps print sheets and full-screen editors out. A new page needs a line only when
  `plain` is wrong for it; `nav-shell.spec.ts` checks every pattern matches a real page.
- **The header** is the title of what was pressed (`shellTitle`): a leader page's own `title`
  (what its `PageHeader` will say), or the team or worship nav item's `label`. A sub-page or a
  record with no item of its own gets a quiet grey bar. It sits where `PageHeader`'s compact
  title sits, in the same type tokens, so the swap does not move it.
- **When not.** No shell for a query-only change (a view of one page), a hop between records of
  one route (person to person keeps the page and its `ListPane`), a public page or another site.
- **Motion.** The shell fades in over `--dur-swap`; the blocks pulse slowly (never a shimmer);
  under reduced motion nothing moves. Tokens only. The shell scrolls to the top when it shows
  (Back and Forward keep their own place).
- **References** (2026-12-10): a real page title above row skeletons (Upwork, Mobbin), calm grey
  card grids with no motion beyond a pulse (Headspace, Mobbin; Open, UI catalogue); not a lone
  centred spinner (Stripe, Mobbin). Patterns only, none copied.

### Press states and pending posts (2026-12-10)

- **Every press shows on pointer down.** Buttons, `summary`, `[role=button]` and `[role=tab]`
  shrink to 97% (`app.css`). A link that is a row, nav item, tab or tile wears `.press`: a veil
  of its own text colour (`--press-veil`) over whatever surface it is on, never a shrink (a wide
  row scaled jumps at its edges). The sidebar items and workspace menu, the phone bar, `Tabs`,
  `SettingRow`, `BackLink`, `FootLink`, `ListPane` and the rail's quick link have it; a new
  shared link-shaped control adds the class.
- **Every post shows it is under way.** `busyEnhance` forms keep their own `Button busy` (they
  carry `data-own-busy`). Any other POST form, a plain `use:enhance` or none, is caught once in
  `AppShell` (`watchSubmits`, `src/lib/forms/pending.svelte.ts`): its submit `Button` shows the
  busy spinner and `aria-busy`, a hand-drawn button a progress cursor and a dim, until the page
  answers (new data, a form result, an error or a new address), 15 s at most. Nothing is
  disabled, so a post without script still sends its button's value. Never add a page's own
  pending state for this.

### Pull to refresh (2026-12-03)

`ui/PullRefresh` (in `AppShell`, rules in `src/lib/pull-refresh.ts`), the installed app's own pull:

- **Where.** Only with the hub opened from the home screen (standalone), on a touch screen
  (`pointer: coarse`), on `/my`, `/admin` and `/worship-team` pages. Nothing on desktop, in a
  browser tab (it has its own pull and reload), on public pages, or while a live run is on
  (`rail.live`): the booth never reloads under someone mid-service.
- **The gesture.** Starts only with the page at the top, one finger, outside fields, editors,
  `[draggable]`, `[data-no-pull]`, an open sheet or dialog, and anything that has scrolled on its
  own. Sideways swipes are ignored. The travel is damped by half and stops at 96px; past 64px the
  marker fills navy (`--btn`) and letting go reloads the page's data (`invalidateAll`), shown for
  at least 400ms so a fast load does not flash. A polite status says "Refreshing", then "Up to date".
- **Look and motion.** A 40px round `--card` marker with the `sync` icon and `--e-2`, just under
  the top rail. It follows the finger exactly, turns as it travels, springs back with `--dur-move`
  `--ease-spring`, and spins while loading. Reduced motion: it fades in where it sits, never moves
  or spins. The page does not bounce while it is on (`html.pull-on`: `overscroll-behavior-y: none`).
- **Not the only way.** Rota changes already arrive by themselves (`rota:data`), and every page
  reloads its data on the next visit, so nothing depends on the pull (WCAG 2.5.7).

### State transitions (2026-11-29)

Nothing that changes on screen should snap. The fix lives in the shared component or helper, so
pages get it for free; no page invents its own durations.

| Token / `motion.ts`       | Value | Use                                  |
| ------------------------- | ----- | ------------------------------------ |
| `--dur-1` / `DUR.press`   | 120ms | Press, a row leaving                 |
| `--dur-swap` / `DUR.swap` | 160ms | A word, chip or tab panel changing   |
| `--dur-move` / `DUR.move` | 220ms | A thumb sliding, a row arriving      |
| `--ease-out` / `EASE_OUT` |       | Everything arriving (script and CSS) |

| Change                                  | How                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------- |
| View tab, also `?tab=` on the same page | View Transition, `data-nav="tab"` cross-fade (`navKind`, `data-vt-tab`) |
| `Segmented`                             | `use:slideThumb`: one thumb slides (transform)                          |
| Workspace switcher                      | Named element `ws-thumb`                                                |
| Chip, lamp, card figure changes words   | `use:changed` (in `Badge`, `StatusMark`, `StatusLamp`, `Card`)          |
| A number changes                        | `use:countUp` counts from the old number to the new                     |
| Ring and meter                          | CSS transition on the stroke                                            |
| Row added or removed                    | `in:appear`, `out:leave` (`ListRow`, For you, Sundays, gaps)            |
| Board column on a phone                 | Short fade and rise on the chosen stage                                 |
| `<details>` in signed-in areas          | `::details-content` height and fade (snaps where unsupported)           |

`use:changed` must not sit on text that ticks every second (the service clock). Reduced motion
keeps opacity fades only: thumbs and rows do not travel. Page changes, sheets, menus, toasts,
board card moves (`cardCrossfade`, `listFlip`) and `Collapse` already followed these rules.

### Overlays, reading and boards (2026-12-02)

Part of the signature motion set (group D). Patterns from the UI catalogue: two command palettes
(universal search modal, workflow action menu), a scrollspy table of contents and the Attio and folk
kanban boards; none copied.

- **Report is lean** (2026-12-10, admin rethink): the KpiStrip leads, then one card per question. People on the rota, trained over time and trained on each job are ONE card ("People and training"); every card with a figure carries a `link` to the page where that figure lives (Schedule, Training, Needs you, Enquiries, Guides, Search). Health, Search, Chat, Feedback, Stream, Songs and Licences have no forms and stayed as they were.

- **Menus and the palette open.** `Menu` and `AccountMenu` spring from their trigger's corner:
  `transform-origin` is the corner the list lines up with (Menu works it out in `place()`, above or
  below; the account menu is top right under the rail's avatar, bottom left above the sidebar
  row), `scale(0.9)` to 1 on `--ease-spring` over `--dur-2` with a `--dur-1` fade, and out
  faster on `--ease-exit` with no bounce. The search palette (`WikiSearch`) from 1024px opens with
  a short scale (0.96) and a 6px blur-in from just above its place over `--dur-2`, and leaves at
  `--dur-1`; the phone sheet keeps its rise. Its first six result rows rise in one after another,
  `--dur-stagger` (30ms) apart (`Results` `stagger`): rows are keyed, so a row that stays while
  the words change does not move again, and rows after the sixth are simply there. Reduced motion:
  menus and the palette fade only, rows do not move.
- **Contents rail follows your reading.** `OnThisPage` on guides and lessons marks the section on
  screen: `spyHeadings` (`src/lib/heading-spy.ts`, the rule `currentHeading` is tested) watches
  the headings with an IntersectionObserver whose top edge is 120px down (under the rail), plus
  `scrollend` for jumps, and picks the last heading at the end of the page. One bar (the
  `slideThumb` thumb, `transform-origin: 0 0`) glides from entry to entry and scales to the new
  entry's height over `--dur-move`; without script the link's own border marks it. The wiki layout
  and the lesson page start it with `spyAfterRender`. Reduced motion: the bar moves at once.
- **Dragged cards lift.** In `StageBoard` (enquiries, Training board) the picked-up card (the
  ghost) tilts 1.5deg, scales to 1.03 and rises from `--e-1` to `--e-3` on `--ease-spring`
  (the shadow is a layer whose opacity fades in). On drop the card in its column takes the ghost's
  place and glides from there (`translate`, `--dur-3`, spring): home again when nothing moved,
  into the new column through the crossfade otherwise. Every move (drag, the Move menu, keyboard)
  then settles: `settle` keyframes on `scale` and `rotate` (not `transform`, so they run beside
  the crossfade), 1.03 and 1.5deg, a dip past flat, rest, over `--dur-3`, starting as the card
  moves rather than when the save returns. A drop on its own column settles home with no error.
  Reduced motion: no tilt, no glide, no settle.

### Dashboards build in (2026-12-02)

The four dashboards, `/admin` (Today), `/my`, Insights (`/admin/report`) and Rota health
(`/admin/health`), build in on the **first visit of a session** and are simply there after that.

- **Who decides.** `BUILD_PAGES` in `src/lib/motion.ts`. On a full page load the inline script in
  `app.html` decides before first paint (same list, `BUILD_MS`, `hub-built:<path>` in
  sessionStorage; `motion.spec.ts` keeps them equal); on a navigation inside the app the page calls
  `dashBuild()` (`src/lib/dash-build.ts`) at the top of its script. Either way `<html>` gets
  `data-build="in"` (first visit) or `"still"` (seen this session, a view-tab change, a
  back/forward load, reduced motion), and `in` settles to `still` `BUILD_MS` (1.8s) after the body
  is ready (`data-build-at`). Leaving
  for another page clears it, so other pages keep their own motion.
- **What moves, `in` only.** Each child of a top-level `.dash` grid (or a `.build` column, as on
  `/my`) rises 14px and fades over `--build-rise` (440ms), 60ms apart, capped at the eighth, and
  hands its start to everything inside as `--bd`. Inside a card the data starts `--build-data`
  (160ms) later and runs over `--build-draw` (680ms): `AreaChart` draws its line and fill from the
  left (a clip-path, so the stroke keeps its width) and each point lands as the line reaches it;
  `BarChart` bars grow from the baseline in turn; `DumbbellChart` bars stretch row by row, then the
  dot lands; `Ring` and `Meter` sweep their arc; `SegMeter` lights segment by segment (its plain bar
  grows from the left); `KpiStrip` cells rise one after another and the numbers count up
  (`countUp` waits for its card, then counts from 0; if script arrives more than `BUILD_LATE` after
  that, as on a slow full load, the number has been on screen and stays put). Nested grids ride with their card, no second
  stagger.
- **`still`** turns every entrance off in those components (no sweep, no count, no fade): the
  page is drawn at once. Value changes later still animate (`countUp`, the stroke transition).
- **Never waits.** Fill mode is `backwards` only, so nothing keeps a transform after it lands and
  a menu or sheet inside a card is never mispositioned; the whole build is done inside about 1.5s;
  reduced motion is always `still`; without script the CSS animations still finish on their own.
- **Adding a dashboard:** put its path in `BUILD_PAGES` and the `app.html` list, call
  `dashBuild()`, and lay it out as a `.dash` (or mark its card columns `.build`, never nested).
  A new chart reads `--bd` and `--build-data` under `:global(html[data-build='in'])` and switches
  its entrance off under `still`.

## Polish bar (2026-12-05, the polish campaign)

What a finished page looks like. Page sessions walk this list for every page; each line names the
component to reach for, so a fix lands in the shared piece when the shared piece is wrong (and is
reported to the foundation session, never patched around in a page).

**Look at it first.** `/dev/kit` (dev server only, a 404 anywhere else, in no nav) draws the shared
components in their states. Screenshot your page at 1440 and 390, light and dark, Standard and
Large text, and run the 320 reflow check (`scrollWidth > innerWidth`) before and after.

1. **Header.** One `PageHeader`: title, one-line `lede`, `status`, at most one `primary` action and
   the rest in `menu`. Views of one thing are `Tabs`; a back link is `back`. No page-local title
   styles, no second row of buttons.
2. **Grid and width.** Dashboards and tables use the width (`.dash`, `DataTable`, `AutoGrid`);
   forms, detail and reading pages take a measure (`FormLayout`, `--measure-form`). One `--gutter`
   between cards; spacing only from `--s-*` and the page templates, never a hand gap.
3. **Cards.** `Card` with `title`, `figure`, `link` or `action` in its header (title, figure and
   action on one line; a long title truncates, never wraps behind a chip). No card inside a card.
4. **Lists and tables.** Phone: `ListRow` (48 or 56px) or `DataTable` roles. Desktop: `DataTable`
   with sortable heads, numbers right aligned, truncation with a full-text title, rows 44px. A
   linked row with its own action button draws no chevron. Filters are one `Toolbar` or one
   `ChipRow` that scrolls, never two rows of chips.
5. **Forms.** `Field` for every input: label above, `hint` under, `error` replaces the hint, in
   words that say how to fix it ("Enter an email address", never "Invalid"). `optional` marks the
   exception, not the rule. A character counter ends at its input's right edge, and a confirm's
   summary rows share one baseline. One submit `Button` with `busy`/`busyLabel`; a form that can be lost
   uses `Sheet dirty`. Destructive or hard-to-undo actions go through `ConfirmSheet` (the safe
   choice on the left, the action's own word on the button).
6. **Every state.** Loading is `Skeleton` in the final layout (`rows`, `block`, `profile`), shown
   after 300ms. Empty is `EmptyState`: `first` explains and offers one action, `filtered` offers
   "Clear filters", `done` and `nobody` offer nothing. Errors say what happened and what to do;
   a refusal never reveals who or why (see the page's privacy rules). A completed action toasts
   within 100ms (`toast`), with Undo where one is possible.
7. **Controls.** Heights come from `--btn-h`, `--input-h`, `--row-table`, `--row-list` (they follow Standard,
   Large and Compact; never a pixel height). Touch targets are 44px: a smaller visible control
   keeps its target with a `::after` inset, and a sideways scroll arrow is `--tap` wide. Icon-only
   buttons are `IconButton` (label and tooltip). Hover also shows on focus and touch.
8. **Colour and meaning.** Hues from `semantics.ts`; status is always an icon or word beside the
   colour (`StatusChip`, `StatusLamp`); "not yet" is neutral, never red.
9. **Motion.** Toggled blocks `transition:expand`, new things `in:rise`, theme and text size
   `softSwap`; under `prefers-reduced-motion` fades or nothing; nothing snaps.
10. **Phone.** One docked `ActionBar` at most, above the tab bar; sheets from the bottom
    (`Sheet`); no horizontal scroll at 320; Large text never wraps a control onto a line of its
    own (check the chevron, chip and action cells in every list row).

### Admin, edit and settings pages

Nathan (2026-12-05): these must be very high quality and easy for anyone to use, never feel bolted
on. A leader who has never been trained should finish the job from the page alone. Every
`/admin` page, every edit screen and every settings page is built from exactly one of the three
templates below; a page that fits none is raised with the foundation session, not improvised.
Each template has a built exemplar (2026-12-05). Open it beside your page before you start and
copy its structure, not just its components. References recorded for the exemplars (patterns
only, Mobbin): Quo, Plane and Productboard settings (flat rows, a section list beside them);
incident.io and Upwork record forms (grouped fields, a hint under each label); Intercom, Contra
and Square list editors (one open record, Save draft and Publish in one steady bar).

**1. Settings page.** Exemplar: `/admin/switches`. Other homes: `/my/settings`, Hub settings.

- Header: `ContentHeader` or `PageHeader` with `status` as one counted line ("3 of 8 on. Changes
  apply to the whole hub."). No summary card that repeats the rows below.
- Body: `SettingsPage sections={[{ id, label, summary }]}`. From 1024px it draws a sticky section
  list (the section's name and its state in words: "Off", "2 of 4 on", "Not set up") beside one
  column of `--measure-wide`; the list follows the scroll and is gone below 1024px, where the
  groups simply stack. It is in-page only: never a link to another page, never a second menu.
- One `SettingsGroup id title help state` per section: a title, ONE sentence of help, a state
  chip. `pad="bare"` when the group's children are their own cards (set-up guides).
- One `SettingRow` per setting: `label` (a noun), `hint` (one plain sentence, what it does),
  the control on the right, and the current state in words. Pick the control by the choice:
  on or off is a real `Switch` inside its own form (it saves on the press, the row says `saved`,
  a toast offers Undo where undo exists); one of a few is `ChoiceRows` (radio rows with a hint
  each, confirm through `ConfirmSheet` when it reaches people); something set elsewhere is
  `state` plus `stateTone` (`on`, `off`, `wait`) and one small secondary button to the steps;
  a row that opens a page is `href` with `value`.
- Far-reaching settings are set apart, never mixed in silently: `tag` plus `reach` ("Sends
  emails", "Sends to phones", "Sends to an outside service") and `consequence` ("If you turn this
  on: ..."). A master switch uses `SettingsGroup dim`.
- Never: a button that says "Switch on" where a switch would do, a chip that only repeats the
  switch, two columns of unequal groups, a pill strip of sections, technical words (binding,
  secret, endpoint) in a hint.

**Personal settings** (`/my/settings` and `/my/details`, rebuilt 2026-12-05 on template 1;
references, patterns only, Mobbin: folk and Canva settings rows, SoundCloud's notification grid,
Expensify's public and private profile split, Base44's "display my email" switch).

- `/my/settings` is `SettingsPage` with five groups: Look, Notifications, Signing in (`#phone`),
  Calendar, Tips and first steps. No icon tiles and no state chips that repeat a control: the
  section list carries each group's state in words. ONE save model: everything saves on the
  press (the header says so), so the page has no Save button.
- Notifications is `notices/NotificationSettings` set bare in the group: a row per kind of
  notice, a column per way of being told that is switched on for the hub ("In the hub", and
  "This phone" once phone notices are on). A way that is not on draws no column; its stored
  wish rides along in a hidden input, so the action still reads every box and nothing chosen
  earlier is lost. Each cell is `Switch box` (the shared switch as a checkbox); a change posts
  the whole grid, and a press made while the last one is saving is sent when it lands, never
  dropped. `pwa/PhoneCard` follows as rows: "Alerts on this device" (state in words, one
  button) and one row per other device with alerts on.
- Signing in holds the home screen steps, the passkey row (`team/PasskeyRow`: "Not set up" or
  "Set up", one button, Remove behind a `ConfirmSheet`; never on a shared computer), a row per
  signed-in device and "Sign out everywhere else".
- `Switch` has two forms: the submit button (a setting that saves on the press) and `box` (a
  checkbox inside a larger form, as in the grid above and the profile's sharing switches).
  `word={false}` drops "On"/"Off" only where a column heading says it.
- `/my/details`, Profile: the same `SettingsGroup` look, left aligned under the title with the
  live "How teammates see you" card beside it from 56rem. Picture saves when chosen; About you
  and "What teammates can see" are ONE form with ONE docked Save. Sharing is rows with
  `Switch box`: Email (the Roster address in the hint), Phone number (a field), Show my phone
  number (dimmed until a number is typed, so the server's refusal is never met). The group's
  chip says what is shared in words ("Nothing shared", "Email").
- `/my/details`, Availability: its forms post with `&view=availability`, so a save or a refusal
  comes back to this view, never to Profile. Names you like serving with take a line each
  (words are never paired on a line); only the short choices pair up.

**2. List plus editor.** Exemplar: `/admin/content/links/guides`. Other homes: every
`/admin/content/*` list, `/admin/pages/<slug>`, guides, checklists.

- Left (from 1024px): `ListPane` or `ContentList` with the record's siblings and a state chip
  each (records only, never page links). On phones it is the "1 of 4" stepper above the title.
- Top: `ContentEditor` with `back` and the title, then the one `EditorBar` (it floats as its own
  rounded surface under a plain header and sticks under the top rail). Left: the state badge and
  "Saved 5 minutes ago by Sam". Right: `More` (History, Use the built-in), `Preview` (quiet),
  `Save draft` (secondary), `Publish` (the one primary). The buttons never move; one that cannot
  act is dimmed and the reason sits on the same line just before them ("Change something
  first."). On phones the reason has its own line under the buttons.
- The record: `EditorFrame` (main column, then Details, then Preview and History). Details values wrap and
  are never cut with an ellipsis, and a compact `PageHeader`'s status and lede may take two
  lines before they clamp. A list of
  items is `ListEditor`: one panel, rows divided by a hairline, a find field with a count once
  there are 8 rows, a closed row showing its number, title and one quiet `itemMeta` line (where
  a link goes), row tools (move up, move down, archive) that wait for the row with a mouse and
  for the open row on a phone. One row is open at a time, marked by the accent edge; its fields
  sit in a grid (words and addresses take the line, short choices pair up, ticks together last)
  and end with Done. "Add a ..." is the panel's foot. Archive, never delete; Archived folds
  below with Restore.
- Saving: Publish asks "What did you change?" once (`SaveSheet`; news, meetings and guides never published are not asked, there is no change to describe); a server problem sits next to
  its field (`problems`) and the row says "Needs a look"; leaving with unsaved words asks first
  (`useUnsavedGuard`); History restores into the draft, never straight to live.

**3. Record form.** Exemplar: `/admin/roster` (Edit on a row, and "Add someone"). Other homes:
any add or edit of one record from a table.

- The table: `DataTable` with ONE `Edit` button per row (the rest in a `Menu`, anything that
  removes last and `danger`), a `Toolbar` with find and filters, the primary "Add ..." in the
  header. A cell leads with the thing a leader uses (the address) and keeps the rest as a quiet
  second line.
- The form: `Sheet side="right" size="tall"` on desktop (the table stays in view behind it), the
  bottom sheet on phones; a full page with `FormLayout` only when the form is the whole job.
  `title` names the record ("Edit Pat"), `subtitle` says where it is saved and who hears about it
  ("Saved to the Roster in the Sheet." / "Nobody is emailed.").
- Fields in two to four `FieldGroup`s named in a leader's words ("On the rota", "How to reach
  them", "What they serve on"); a `Field` has a noun label, a hint only when it prevents a
  mistake, `optional` instead of asterisks. Two short choices may share a line; nothing else
  does.
- Validation: check on blur and say it under the field in plain words ("Enter the whole address,
  like name@example.com."); the server's refusal lands under the same field and keeps what was
  typed. A stale answer (someone changed it meanwhile) is a note beside that field: what it says
  now, "Save again" to keep yours, "Use theirs" to take it.
- One Save in the sheet's footer, Cancel before it. The footer's `note` says what will happen:
  "Change something first." (Save dimmed), "Changed: Email, Services.", "Saving". Save sends only
  the changed fields. `dirty` makes closing ask "Discard changes?". The add form's button names
  the person ("Add Jordan").

**Words for a non-technical leader** (every label, hint, button, error, empty state):

1. Say what the thing is for, in the words a leader already uses (Sunday, rota, leader, team),
   never a system word (document, kind, slug, payload, role key, mirror, D1, endpoint).
2. A label is a noun ("Service time"), a button is the verb and the thing ("Publish this page",
   not "Submit"), a hint is one short sentence about what to type or what happens.
3. Say what a change does to other people before it happens ("Everyone on the team gets a
   buzz"), and the way back after ("You can find it under Archived").
4. An error says what is wrong and how to fix it, next to the field; never a code, never blame.
5. An empty page says what goes here and offers the one action that starts it.
6. Dates and times in the church's words ("Sunday, Dec 20, 9:30 am"), numbers with their unit,
   "leader" never "coordinator" (words people see only).
7. Never ask for something the app already knows; default every field to the likeliest value.

Finishing check: no console errors, `npm run ui:tokens` still at its baseline, and the page
works with the keyboard alone (visible 3px focus ring, logical order, Escape closes overlays).

### Insights pages (2026-12-05)

Report, Rota health, Stream, Logs, Feedback and Search are read-mostly pages, so they are
dashboards, logs and a triage inbox, never forms. Patterns taken from several products (a query
history and two activity logs for the log toolbar; three analytics dashboards for charts that keep
their frame when empty; a feedback inbox, an incident board and an expenses inbox for triage),
none copied.

- **Header.** `AdminHeader` on all six. `status` is one true line about what is shown ("Compared
  with September 21.", "Showing Sun, Nov 29.", "42 entries across the seven logs."). One primary
  at most ("Print this report", "Type in a Sunday"), one secondary beside it ("Download CSV"),
  both in `phoneMenu` on a phone. A sibling page is never a header button: it is a tab.
- **Dashboard rows end on one line.** A `.dash` row is a wide card and a narrow one (`s-7` with
  `s-5`); the narrow card is filled with something worth reading (the report's "In words", the
  stream's "Where the numbers come from"), never left short. A `Fold` in a row takes `fill` so its
  card stretches to the row. A card with a chart and a table puts them side by side from 1024px
  (`BenchBody`).
- **A card with nothing to chart yet** keeps its frame and says when it will fill, with
  `EmptyState kind="nobody"` ("Trends start tomorrow"); a chart key hides with its chart.
- **Facts** (`admin/Facts.svelte`): a label and value list with hairline rows and right-aligned
  figures, for three to six facts inside a card. Never a `KpiStrip` inside a card: the strip is
  the page's headline only.
- **Speed** (`/admin/speed`, 2026-12-11, behind Insights' More): `AdminHeader` status is the count of timings; a `KpiStrip` of four figures, then `s-7` "Taps on phones, the last 7 days" (`BarChart`, the median in ms written on each bar; fourteen did not fit a phone) beside `s-5` "How to read it" (`Facts`: the limits, then connections), then one full-width card per measure and device (phones first; half-width tables hid columns at 1280), each a flush `DataTable` (page, a verdict chip, median, three in four, nineteen in twenty, how many). The chip is the word first: Quick (`info`), Fine and Too few to judge (`neutral`), Slow (`warn`); never red or green. Patterns from the field-data panels of web performance dashboards (percentiles per page, a verdict word beside each), none copied.
- **Log page** (`/admin/logs`): one `DataTable`, one toolbar row. The toolbar's `lead` is a select
  that names the log and its count ("Changes (12)"), then the find field; never a second row of
  chips. The first column is when, the `primary` column is what happened, long words get a
  `minWidth` so a cell never breaks mid-word. An empty log says "No swaps yet" (`nobody`); a find
  with no match offers Clear.
- **Triage inbox** (`admin/FeedbackList`): `Segmented` views with counts (Archived has none), one
  flush `Card` of hairline rows. A row leads with the person's own words, then one quiet meta line
  (kind chip, who and when, the page as a link). Each row has ONE button, the next step ("Mark
  noted", then "Mark done"), and a `Menu` for the rest (back a step, Archive). Every move toasts
  and the row leaves with the list's motion. Each view has its own empty words ("Nothing new",
  "Nothing archived").
- **One number sheet** (`StreamReport`): the record form template. `subtitle` says where it is
  saved and that nobody is emailed, two `FieldGroup`s ("Which stream", "The numbers"), short
  numbers pair up in a `FieldRow`, Save stays dimmed with "Fill in at least one number." until a
  number is typed. Picking another Sunday is a select, not a strip of dates.
- **A share of Sundays is never red**: the what-if pace uses `--warn` at worst.

### Rota setup (2026-12-05, services and places 2026-12-14)

`/admin/setup` is `admin/RotaSetup`: the settings template for the facts every Sunday uses.
Patterns from a listings site's saved opening hours (read rows, then edit), a help desk's office
hours card (Save dimmed until a change), and Planning Center and Mobbin settings lists (a list
where each row opens its own sheet; retire instead of delete, with "Bring back"); none copied.

- **Read first, edit in a sheet.** `SettingsGroup`s in two equal `.dash` columns: Service
  types, Places and Swap date on the left, Special services and AV leaders on the right. A form
  is never open on the page.
- **Service types** (`admin/ServicesPlaces`, one `ListRow` a type): the name, one sentence
  ("Sundays 11:00 in the Middle Sanctuary. Livestreamed.") and "4 jobs, 4 people". The row opens
  `admin/ServiceTypeSheet` (leaders only): "All teams" (name, usual place, a `Switch box` for
  Livestreamed), then one section per team, the reader's own first, a `ui/CountStepper` per job
  ("Not on this one" at 0). Another team's numbers are text with "Creative leaders change these.";
  whole-day jobs are a line. "Starts" is a time field. One Save,
  disabled until something changes; the sheet's note says what changed. A changed time, place or
  number opens **Which dates?** (`transition:expand`): `ui/ChoiceRows` "This date only" (chosen)
  and "This and every later one", never "all", a Sunday select, one status line ("5 dates on the
  rota. 1 was changed on its own and stays as it is."), a "Change those too" switch only when
  there are such dates, and a line per job naming dates where people stay on. Below the form,
  "Dates with their own" (date, what differs, "Put back"). A date like that carries a neutral
  "Changed" badge on the schedules (in the grid's date head, the word). An added service's sheet
  also has, below the form, "Stop this service". **Add a service** (`admin/AddServiceSheet`, on the group heading) is
  one sheet: name, start time, place, livestreamed, first Sunday, then each of your teams' jobs as
  steppers; the note says what is missing or "n places each Sunday". Stopped services fold into
  rows under the list with "Bring back".
- **How often** (`admin/RepeatFields`, in "Add a service", a service's sheet and "Add a special
  service"): a select of sentences read from the first date ("Every other Sunday", "Every year on
  Good Friday"), week chips only for "Some weeks of the month", and one line under it with the
  next three dates and how many there are. Never a custom-rule builder or single-letter weekdays.
- **Repeating specials** (`admin/Repeats`): a `ListRow` each above the yearly list (name, rule,
  time, next date). Its sheet: the facts, the coming dates with "Skip" or "Bring back", and
  "Stop repeating" behind a `ConfirmSheet` that says how many dates come off and how many with
  people stay.
- **Places** (`SplitList` rows): move up, move down and edit buttons (44px on touch, never drag
  alone). Places no longer used fold under "No longer used (n)" with "Bring back"; "Stop using
  this place" sits in the place's sheet, disabled with the reason while a service meets there.
- **Times** on the group heading opens the times and swap date sheet (AV leaders): the two times
  share a `FieldRow`, the hint sits on the `FieldGroup`, and Save stays dimmed until a change.
- **"Add a special service"** is the header's primary (docked on a phone) and the empty state's
  button, for any team's leader. Under "Start from", one group per team you lead lists its jobs,
  each with a `CountStepper` ("Not on this one" at zero) filled from that service; changing "Start
  from" refills them. "Where" offers that service's room, each saved place, or
  "Somewhere else" with a field.
- **Jobs** (`/admin/setup/jobs`, `admin/TeamJobs`): Rota setup's "Jobs" group has one row per team
  ("AV Team, 4 jobs"). The sub-page has the header's way back, your own team first, one `ListRow` a
  job (job `IconTile`, "30 min early", "All day"), a row menu (Edit, Who can do it for a new job, Move up,
  Move down: one button, so names fit at 320px), a row tap for the sheet (Name, Arrives, Colour, Icon and "How it looks"; whole day for a new job
  only). A first job picks its colour by name ("Blue, also Projector") and its preview shows the
  palette colour itself (`.true-hues`); a new job picks "Same colour as Sound" and follows it, "Stop using this job" for every job, the six first ones too, as two steps
  in the sheet (the button opens what happens: which places it leaves, "n upcoming dates have
  someone on it", that past dates keep it and "Bring back" restores it, then "Keep it" and "Stop
  using it"; never a second sheet) and the "No longer used (n)" fold with "Bring back". "Add a job" sits on the team's heading.
- **AV leaders are read only** and the group says why: the list decides who may sign in as a
  leader.
- Someone who may only read sees the same rows with no buttons and no primary.

## Components (`src/lib/components/ui/`)

Import from the barrel: `import { Button, Card } from '#lib/components/ui/index.js';`

| Component           | Props                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Use it for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PageHeader`        | `title`, `lede?`, `breadcrumb?`, `back?`, `status?`, `meta?`, `primary?: Action`, `menu?: MenuItem[]`, `phoneMenu?`, `phoneLede?`, `actions?`, `tabs?`, `below?`, `serif?`, `sem?`, `team?` ("Phone kit", "Which team a page is for")                                                                                                                                                                                                                                                                               | The top of every page, one h1. One `status` line, at most one primary button in `actions` (extras in a `Menu`), view tabs or a `Segmented` in `tabs`. Figtree everywhere (`serif` is an opt-in no page uses; wave 2.9).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `SectionHeader`     | `title`, `level? 2\|3`, `count?`, `lede?`, `link?: {href,label}`, `action?` snippet, `id?`                                                                                                                                                                                                                                                                                                                                                                                                                          | Above a group of cards, or as a card's own head (`level={3}`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `Card`              | `as?`, `href?`, `pad? md\|lg\|flush`, `tone? default\|tint\|sky\|warn`, `job?`, `label?`, `title?`, `level?`, `titleId?`, `figure?`, `figureTone?`, `link?`, `action?` snippet, `class?`                                                                                                                                                                                                                                                                                                                            | Every surface. `href` makes the whole card one link. `job` adds that job's colour edge (still name the job). `flush` for lists and tables inside. With `title` it is a dashboard card: see "Dashboard grid and card header". `class` takes grid spans (`"s-8 m-12"`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `KpiStrip`          | `items: {label, value, hint?, tone?, href?, pending?}[]`, `label`, `class?`                                                                                                                                                                                                                                                                                                                                                                                                                                         | A dashboard's headline numbers as one band: one card split by hairlines, the value big over its label. One figure per row under 480px, two across to 900px, then one row. See "KPI strip".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `StatTile`          | `label`, `value`, `hint?`, `tone?`, `href?`, `pending?`                                                                                                                                                                                                                                                                                                                                                                                                                                                             | A single number on its own; for a row of them use `KpiStrip`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `Button`            | `variant? primary\|secondary\|quiet\|danger`, `size? sm\|md\|lg`, `full?`, `href?`, `icon?`, `iconEnd?`, `busy?`, `busyLabel?`, plus button attributes                                                                                                                                                                                                                                                                                                                                                              | Every worded button and button-styled link. One `primary` per view. `sm` (32px) for dense toolbars; external `href` opens a new tab. `busy` while its action runs (see Feedback).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `Field`             | `label`, `id`, `type?` (text, email, number, date, tel, url, `select`, `textarea`, `checkbox`), `hint?`, `error?`, `icon?` (a leading icon, e.g. search), `bind:value` or `bind:checked`, `options?`, `rows?`, or a `children(attrs)` snippet                                                                                                                                                                                                                                                                       | Every form input; routes never use a raw `<input>`, `<select>` or `<textarea>`. Label above, hint, error, all wired with `aria-describedby`. `class="input"` on custom controls.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `Badge`             | `tone?` (neutral, info, ok, warn, bad, sound, pp, stream, cam, svcC, svcT), `dot?`                                                                                                                                                                                                                                                                                                                                                                                                                                  | Status and job/service labels. Always words inside. A long chip wraps inside its pill rather than running past its card (one line in table cells).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `StatusLamp`        | `state: live\|next\|off`, `label?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Live, Next or Off air for a service, on Watch and the My Sundays countdown. The state comes only from `serviceStatus()` in `src/lib/service-status.ts` (see "Live and next"). The live dot pulses unless reduced motion is on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `StatusMark`        | `tone? ok\|neutral\|bad`, children (the words)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | A short status with a small icon inside a table cell or list row: "Confirmed" (ok), "Not yet" (neutral, never red or warning: a blank answer is not a no), "Sam can't make it" (bad). The words carry the meaning.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `EmptyState`        | `title`, `icon?`, `compact?`, `kind? first\|filtered\|done\|nobody`, `variant? card\|line\|end`, `onclear?`, body as children, `action?` snippet                                                                                                                                                                                                                                                                                                                                                                    | Nothing yet: a plain sentence and at most one action (the header's own action, repeated while the list is empty). One surface: straight on its card or panel, never a well inside a card (2026-12-01). `compact` (icon inline) for a board column. As the only thing in a `.board` it spans the row, so it is centred in the panel.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `Table`             | `caption`, `captionHidden?`, `stack?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Data tables. With `stack`, rows become cards under 640px; give each `td` a `data-label`. Otherwise it scrolls inside its own box.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `ProgressBar`       | `value`, `max`, `label`, `unit?`, `tone?` (a job), `status?`, `statusTone?`                                                                                                                                                                                                                                                                                                                                                                                                                                         | Checklists, training, slots filled, coverage by job. Shows "3 of 8 done" in words; `tone` fills it with the job colour (the label names the job); `status` adds a word chip on the right ("Full", "1 open", "Most needed").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `SegMeter`          | `value`, `max`, `label`, `unit?`, `tone?` (a job), `hideLabel?`                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Steps of a checklist (booth piece E): one segment per step, lit in ONE colour (the job, or sky), never a desk meter's green, amber and red; "2 of 4 done" beside it. Segments light from the left, 25ms apart (nothing moves under reduced motion). Over 24 steps it draws a plain bar. Maths in `src/lib/seg-meter.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `BarChart`          | `data: {label, sub?, value, over?, text?, long?}[]`, `caption`, `unit?`, `overUnit?`, `max?`, `height?`, `color?`, `overColor?`, `solid?`, `current?`                                                                                                                                                                                                                                                                                                                                                               | One count per item over time (jobs filled per Sunday), with an optional second amount stacked on top, hatched (`over`: still open). Values written on every bar; nothing is drawn at zero. See "Charts".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `AreaChart`         | `data`, `caption`, `max?` (100), `format?` (percent), `height?`, `color?`, `current?`                                                                                                                                                                                                                                                                                                                                                                                                                               | One share over time. Not on a page that already has a bar chart of the same weeks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `Meter`             | `value`, `max`, `label`, `unit?`, `size?`, `color?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | A ring for one "x of y" (steps ready). The words sit in the middle.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `DumbbellChart`     | `rows: DumbbellRow[]` (`name, current, prev, tone, word, left?, note?`), `max`, `guides?`, `caption`, `thisLabel?`, `prevLabel?`, `badge?` snippet                                                                                                                                                                                                                                                                                                                                                                  | One count per person against last year: hollow ring (last year), filled dot (this year) coloured by pace with the words beside it ("4 Sundays", "Up to 1 in 2"), dashed guides named in a key. People who left are grey with "Left". Name above the track in narrow cards; screen readers get a table. Dots fade in, none under reduced motion.                                                                                                                                                                                                                                                                                                                                                                                                             |
| `RunStrip`          | `name`, `days`, `showKey?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | A run of Sundays in a row, one small block per Sunday, wrapping; a later year is hatched, named in a key. The label says it in words ("Sam: 79 Sundays in a row, Jun 28 2026 to Dec 26 2027").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `Sheet`             | `bind:open`, `title`, `subtitle?`, `chips?`, children, `footer?`, `size?`, `width?`, `side?`, `veil?`, `dirty?`, `ondiscard?`, `closeLabel?` ("Phone kit")                                                                                                                                                                                                                                                                                                                                                          | Short tasks in a bottom sheet (phones) or a dialog (wide). `side="right"`: a full-height drawer from the right from 1024px (Page details, the editor's help). See Motion.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `DataTable`         | `columns: Column[]` (`role?`: primary, secondary, status, meta, detail, tile, hide; `minWidth?`; `wideOnly?` (drawn only from 1280px, so a tablet folds it into the name cell instead of scrolling); `phoneOnly?` (drawn in the phone row only: a one-line summary of what the table spreads over columns); `phoneHide?`; `withheld?`), `phoneFacts?`, `selectable?`, `bind:selected?`, `rows`, `rowKey`, `caption`, `href?`, `onrowclick?`, `bind:sort?`, `empty?`, `cell?`, `actions?`, `rowActions?`, `toolbar?` | Every list of records. Typed columns (text, person, chip, job, date, number, actions, custom). From 720px a full-width table (44px rows, 52 on touch) with a sticky head; when the columns do not fit it scrolls in its own box with the first column sticky and a "More columns" button. Below 720px, compact phone rows (title, one chip, one muted line, chevron; blanks dropped). See "Lists and tables". `rowActions` show on row hover and focus-within, always on touch and phones. A control inside a cell (link, button, select, field, label) sits above the row's link, so pressing it never opens the row.                                                                                                                                      |
| `Toolbar`           | `start?`, `search?`, `end?` snippets, `label?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Above a table: `start`, `search`, `end` filters, `trail`. Under 640px `end` folds behind "Filter (n)" and a `Sheet`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `Segmented`         | `options`, `bind:value`, `name`, `legend`, `after?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Two to four worded views or filters, radio semantics.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `StageBoard`        | `stages`, `cards`, `card` snippet, `canMove`, `onmove`, `confirm?`, `undo?`, `cardLabel`, `label`, `fit?`                                                                                                                                                                                                                                                                                                                                                                                                           | A kanban, a column per stage with a count. Drag (touch: press and hold) or the card's "Move" menu (keyboard); optimistic move, rolled back with a worded error; `undo` offers Undo in a toast. Columns always show; `nothingYet` (a compact `EmptyState`) fills the first when empty. Under 720px one stage at a time behind a `Segmented` strip that always marks the stage shown; no drag there, the menu moves. `fit` (media requests) is for a board that is the whole page: from 1024px the columns share the width (`minmax(9.5rem, 1fr)`, 11rem from 1280px) and fill the height the page gives them, a folded stage is a 3.5rem rail button, and the one-stage strip runs up to 1024px with two cards across from 720px. Rules in `stage-board.ts`. |
| `Avatar`, `JobCell` | `name`, `size? 32\|40\|56`, `label?`; `job`, `name?`, `href?` (the cell becomes a link to the job's page)                                                                                                                                                                                                                                                                                                                                                                                                           | A person's initial beside their name; a job as a solid stripe plus its name. Colour never alone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `PersonLink`        | `name`, `href?`, `you?`, `size?` (24 or 32)                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Avatar and rota name, a link to the profile when `href` is given ("Person link and foot link").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `FootLink`          | `href`, `label`, `icon?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | One onward link pinned to a card's foot, level across a row ("Order of service").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `TrainingChip`      | `level: trained\|learning\|none`, `words?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Training status in a table cell, one fixed style: Trained solid green with a check, Learning an amber outline with a half circle, else muted words ("Not trained"). Never the job colour (that is the column header).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `YearStrip`         | `days: {date, state}[]`, `label`, `today?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | One block per service day of the year ("Your year" on `/my`): served solid sky, ahead outlined, away hatched, not on quiet; shape differs as well as colour, a key in words, each block's words for screen readers, the next one ringed. Wraps; never scrolls sideways. Blocks rise in 6ms apart, still under reduced motion.                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `BackLink`          | `href`, `label`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | The one "‹ Parent" back link (M20). `PageHeader` and `SlimHeader` draw it; a page never draws its own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `Menu`              | `label? "More"`, `icon?`, `items: {label, href?, onselect?, danger?}[]`, `value?`, `compact?` (a table cell trigger: the value alone at the select size, one line; the label stays its spoken name) (a `Sheet` on touch)                                                                                                                                                                                                                                                                                            | Extra actions behind a worded button, or with `icon="more"` behind a 32px icon trigger (its `label` is the aria-label and tooltip). Arrows and Esc.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `ContextMenu`       | no props: the one host; rows wear `use:contextMenu={() => ({ label, groups })}` ("Context menus")                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `PhoneToolbar`      | `label`, `controls`, `extra?`, `search?`, `active?`, `sheetTitle?`                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Extra control rows: inline from 640px, behind the one "Filter (n)" Sheet below ("One control row on a phone", M19).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `DetailPanel`       | `bind:open`, `title`, `footer?`, `closeLabel?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | A record beside its list: right panel from 1024px; below, a bottom sheet with a drag handle and a worded Close button (drag is an extra).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `ListPane`          | `label`, `items` (`key`, `href`, `title`, `meta?`, `badge?`, `thumb?`, `face?`, `job?`, `strip?`, `tags?`), `current?`, `all?`, `search?`, `filters?`, `layout?`, `noun?`                                                                                                                                                                                                                                                                                                                                           | A record's siblings beside it, wrapping the record page (DESIGN.md "List pane"): from 60rem of content width a sticky column; narrower, the record with a Previous / Next bar. J and K step.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `FormLayout`        | `wide?`, `title?`, `lede?`, `actions?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | A form page in a 720px (960 `wide`) column, centred in whatever holds it; `.form-row` for two fields across. Inside your own `<form>`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `ListRow`           | `title`, `meta?`, `facts?`, `href?`, `onclick?`, `as?`, `size? default\|dense`, `metaLines?`, `variant? default\|sentence`, `selected?`, `current?`, `sem?`, `leading?`, `trailing?`, `status?`, `action?` snippets                                                                                                                                                                                                                                                                                                 | Rows inside `<ul class="ui-list">` (often in a `flush` Card). `href` gives one link per row with a chevron; `trailing` for badges or a button when there is no `href`; on a phone it stays on the row while the text keeps 5.5rem, else drops to its own line at the right. `action` is a control of the row's own (Archive) beside a link or button row, drawn outside the link: never a button inside `trailing` on an `href` row.                                                                                                                                                                                                                                                                                                                        |
| `IconButton`        | `icon`, `label` (required), `href?`, `variant? quiet\|danger`                                                                                                                                                                                                                                                                                                                                                                                                                                                       | An icon-only action, 32px (44px on touch). `label` is the aria-label and the tooltip. Row and toolbar actions only; a main action gets a worded `Button`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `CountStepper`      | `bind:value`, `label` (required), `name?`, `min?` (0), `max?` (9), `zero?` (words for 0). Minus, number, plus for a small count; both buttons are `IconButton`s, `aria-disabled` at an end                                                                                                                                                                                                                                                                                                                          |
| `ActionBar`         | `primary?`, `secondary?`, `back?` (`Action`), `note?`, `lead?` snippet, `desktop? foot\|inline\|hide`, `size? lg\|xl`, `hidden?`, `label?`, `status?` snippet, `tone? primary\|secondary`, `beside?`                                                                                                                                                                                                                                                                                                                |
| `ActionButton`      | `action: Action`, `variant?`, `size?`, `hold?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `ConfirmSheet`      | `bind:open`, `title`, `body?`, `rows?`, `confirmLabel`, `cancelLabel?`, `tone?`, `busy?`, `busyLabel?`, `onconfirm`, `oncancel?`                                                                                                                                                                                                                                                                                                                                                                                    |
| `StatusChip`        | `state?` (a `state-*` key), `label?`, `tone?`, `icon?`, `variant? chip\|text\|dashed`, `detail?`                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `BulkBar`           | `count`, `noun`, `nouns?`, `actions: Action[]`, `onclear`, `total?`, `onselectall?`                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `Withheld`          | `dd?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `ChipRow`           | `label`, `kind? filter\|views`, `wrap?`, `tour?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `Tabs`              | `items`, `current`, `label`, `stay?`, `phone? underline\|chips`                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `FilterBar`         | ... plus `applied?`, `onclear?`, `count?`, `trigger? button\|chip`                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `SettingsGroup`     | ... plus `dim?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `SettingRow`        | ... plus `value?`, `href?`, `saved?`, `consequence?`, `tag?`                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `Skeleton`          | `variant` lines, block, dash, profile, rows                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `Tooltip`           | `text`, children                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | A name for a control on mouse hover and keyboard focus; Esc dismisses; never the only place information lives (touch never shows it).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

**Measures** (M25, 2026-12-03): `--measure-form` (720px), `--measure-wide` (960px) and
`--measure-form-min` (30rem). Every form and editor page gets a measure: `FormLayout` (720px, or
960px with `wide`) or `.measure`; tables, grids and dashboards stay edge to edge and never take one.
Beside an inspector (`EditorFrame`) a form column never gets narrower than `--measure-form-min`:
with less room the inspector wraps under the form instead of squeezing it. A list of small forms
(Invitations) sits in `.measure` too. The prayer reader has its own `--measure-read` (38rem, 42rem from 1280px), with
`--read-gutter` and `--read-rail` beside it ("Prayer reader").

Global helpers in `app.css`: `.measure` (`--measure-form`) and `.measure-wide` (`--measure-wide`) for
forms, detail and reading pages only, `.page-wrap`, `.dash` (the 12-column dashboard grid, below), `.dash-col`, `.stack`,
`.grid-2`, `.grid-3`, `.grid-main` (2fr/1fr, side column from 1280px), `.grid-auto`, `.grid-stats`,
`.ui-list`, `.input`, `.tap`, `.tap-hit` (a 44px touch hit area, "2.5.8 Target size"), `.visually-hidden`. A stack of cards (`.stack`, `.rail`, `AutoGrid gap="var(--gutter)"`) is spaced by `--gutter`, the same gap `.dash` puts between its cards, never a hand-picked `--s-3` or `--s-4` (2026-12-11 audit). Older page classes (`.acct-*`, `.btn-main`,
`.btn-quiet`, `.field-input`, `.note-*`, `admin.css`) still work, restyled to the tokens.

**Keyboard shortcuts** (`src/lib/shortcuts.ts`, the one registry, tested in `shortcuts.spec.ts`):
`/` or Ctrl/Cmd+K opens search (`WikiSearch`), `?` opens the help `Sheet` (`ShortcutHelp`), Esc
closes a panel, sheet or menu (the browser does that for dialogs and popovers). A bare shortcut
never fires while typing in a field or inside a dialog (`shortcutFor`, `isTypingTarget`), and every
shortcut also has a visible control. Add a shortcut to the registry first; the help list reads it. The palette's "Do something" group (Linear's command menu pattern) also does a few things in place: appearance and text size change at once with a toast, and the choice already in force is not offered.

Other shared pieces: `Icon` (inline stroke icons, a label always beside or on the button),
`PhotoPlaceholder` (an approved photo, wearing its job's screen when it has a `tone`, or a finished panel in the job's colour and no text; "A year of pictures and the job screens"), the
frame pieces (`AppShell`, `PublicShell`, `TopLine`, `Dock`, `Closing`, `TryDialog`, `Sidebar`, `AccountMenu`, `TopRail`, `HubNav`,
`ThemeChoice`, `TextSizeChoice`), `CodeInput` (the 6-digit sign-in code over one real input,
`autocomplete="one-time-code"`; three boxes, a gap column, three boxes, so all six are the same width), `SharedNotice`, `TryForm` (posts to `/try`, works without
scripts) and, on public pages, `JoinPrompt` and `GuideCard`. One wording per action: "I can't make
it" everywhere.

- **Who can do it** (`admin/JobMarksSheet`): a side sheet with one select per person on the rota
  (Not trained, Training, Trained, the training board's words), one Save, only changed names sent.
- **Add a job to a date** (`schedule/AddSeat`): at the foot of a Sunday's panel on the Schedule, one
  select ("Camera, Traditional") and Add; the result is said in place. An extra seat reads like any
  other ("Camera 2"), is taken away by choosing "Not needed", and a line above the jobs says how each
  crowded job stands ("Traditional Camera 1 of 2"). The board and grid only draw an extra seat on the
  dates that have it; other dates show the not-needed dash.

### Guide components (`src/lib/editor/` and `src/lib/components/wiki/`)

| Component     | Props                                                                                                                                                                                       | Use it for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BlockBody`   | `doc: ParsedDoc`, `pageKey?`, `tickPrefix?`, `interactive?` (true)                                                                                                                          | Draws a parsed guide with Svelte elements (never `{@html}`): headings, callouts, tickable steps, expanders, zoomable pictures, the YouTube facade, tables, code. The reader and the editor preview both use it. `pageKey` names where ticks are saved on the device, under `tickPrefix` (the guide reader passes `cv-wiki-ticks`); `interactive={false}` (the preview) saves nothing. `sizes?` (width and height per picture address, from `wiki_assets`) sets `width`, `height` and `--ar` on each picture so nothing jumps as it loads; the first gallery near the top loads at once, the rest lazily. |
| `GuideTree`   | `tree: WikiTreeNode[]`, `currentId?`                                                                                                                                                        | The guide tree: chevron plus words, the current guide filled and bold, the branches above it open. In the sidebar column from 1024px and in the "All guides" `Sheet` below.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `BlockEditor` | `value` (bindable Markdown), `tab`, `mode` (`'rich'`/`'markdown'`, bindable), `blocks?`, `links?`, `upload?`, `maxImageBytes?`, `error?`, `lead?` snippet, `previewTitle`, `previewSummary` | The sticky toolbar with its menus, tooltips and table/link row, the formatted editor (`RichBody`) or the Markdown textarea, the preview and the "How to write a guide" drawer (`src/lib/editor/BlockEditor.svelte`, `openHelp()`). See "Focused writing".                                                                                                                                                                                                                                                                                                                                                |
| `RichBody`    | `value` (bindable Markdown), `items: SlashItem[]`, `active` (bindable `RichActive`), `onunsafe`, `onlinkkey`                                                                                | The formatted editor (`src/lib/editor/RichBody.svelte`): loads ProseMirror on mount (`#lib/editor/rich/view.js`), writes Markdown back on every change (untouched blocks byte for byte), draws the "/" menu, `run(command)` for the toolbar.                                                                                                                                                                                                                                                                                                                                                             |

**The guide on a phone (2026-12-03, wave 2.8).** The answer is on the first screen: at 375 by
667 the first paragraph starts above 330px. Patterns from Headway's article reader (one slim
bar, the text right under it), AllTrails' and Wolt's help articles (title, then the body) and
Lightyear's "Did this answer your question?" at the very end (Mobbin); none copied.

- **Guide bar** (`wiki/GuideBar`, drawn by the wiki layout, under 1280px, where the tree column has not arrived):
  ONE sticky row, 52px. Left, the way back to the parent ("Sound", with the section's icon
  tile; "Guides" for a top page). Right, the reading word at `--t-xs` ("37% read", a tick and
  "Read"; it keeps `data-tour="reading-progress"`), "Contents" (the word goes under 360px, the
  name stays) and Search, which reopens the last search. The bar's bottom hairline IS the
  reading progress (3px `--sky` over `--ln`, width only, no motion under reduced motion), so
  there is one sticky band, not two.
- **Contents sheet** (also in `wiki/GuideBar`): one `Sheet`, titled "This guide", with two chips ("On this page" first
  when the guide has two or more headings, "All guides") and the guide's tools as quiet
  buttons in the pinned foot: Share, Print, My checklist (job sections), Edit (who may).
  It replaced the "More" menu and the two older sheets. A tool closes the sheet before it
  opens anything, so one overlay is up at a time.
- **Header**: title, summary, body. The cover band and the edited line are header parts from
  1024px only; the breadcrumb row with its tools from 1280px. Job badges show only when they
  add something.
- **End of a guide, in this order**: "Did this guide help?" (two equal buttons; "No" opens
  the stuck panel, which also offers "Tell us what was missing"), "Suggest a fix" (both open
  the Feedback sheet with the guide named; `feedback.send` only), the edited line (phones),
  source documents, "In this section" (phone rows under 640px, cards above), previous and
  next, then "Back to search" ("Search the guides" when there was no search). With the aside
  beside the guide, the "This guide" card holds the tools, "Back to search" and "Suggest a fix".
- **Guides home** (rebuilt 2026-12-05, `wiki/GuidesBoard`; patterns from the Navan, Midjourney
  and Unity help centres, a search field first and topic cards under it, on Mobbin): a wide
  search field at every width (`wiki/SearchPill`: "Search 22 guides", a hint from 720px, the
  Ctrl K cap from 1024px; it opens the palette), then from 1280px a two-thirds column of
  section cards beside a third of "Something's wrong?" (`TroubleRows`: the warm "Fix it now"
  door to `/my/help` over the fixes), "Pick up where you left off" (the reader's own guides
  started and not read, a thin bar and "60% read", from `readingFor`; `wiki/GuideShelf`) and
  "Recently updated". Section cards (`SectionCards`, from 640px) are equal: icon, name, count
  and ", 2 read", the summary, up to five guides with a tick well (accent on sky when read:
  never a job colour), then "All n in <section>". On a phone sections stay rows. A guide row's
  right-click menu adds "All of <section>". The page has no `<style>` of its own.
- **Guide page** (2026-12-05 polish; patterns from Codecademy's article meta line, Plane's calm
  document page and Mintlify's inline "Was this page helpful?", on Mobbin): the section is a
  quiet eyebrow link with a small tile in its colour (`GuideCover`, from 1024px), the meta
  line reads "1 min read · Last edited ..." (200 words a minute, at least one), the reading
  column is 44rem. The end is one panel: "Did this guide help?" with Yes and "No, I'm stuck"
  on its own row, the answer under it, and a foot of "Who to ask", "Suggest a fix" and "Back
  to search". The "This guide" aside card shows only beside the guide (`pa-beside-only`) so
  it never folds into an empty card. On touch a heading's copy link is its icon alone.
- `BlockBody` text is `--t-read` with `--lh-read`, never a fixed size: Large text enlarges a
  guide. The "Enlarge" tag on a picture is always drawn (touch has no hover).

### Shared editor (`src/lib/editor`)

The guides editor is the one block editor for the whole app; checklists, public pages and announcements use the same parts. Import from `#lib/editor/index.js`. Nothing under `src/lib/editor` imports from `#lib/wiki`: guide-only things (sections, guide links, slugs, areas and jobs) stay in `src/lib/wiki/` and reach the editor through props.

- `BlockEditor`: `value` (bindable Markdown, the stored format), `blocks?: BlockId[]` (default all: the subset the toolbar and "/" menu offer; it limits what is offered, not what Markdown may contain), `links?` (pages the "Link to a guide" block picks from; without it that block is not offered), `upload?: (file) => Promise<{ src, alt?, width?, height? }>` (the media picker hook; without it the Picture block is not offered; the wiki passes `uploadWikiPicture` from `#lib/wiki/upload.js`), `maxImageBytes?` (the browser shrinks a picture to fit the server cap first), `label?` (what screen readers call the writing area, default "The guide"), `placeholder?` (the Markdown box's hint) and `hint?` (the line under the formatted area, for a page whose `blocks` make the default "/" menu line wrong) and `name?` (the form field it posts as, default `body`). No screen asks people to type Markdown marks in a plain box: anything a reader draws as Markdown (guides, news, checklists, paths, the pack, meetings, the privacy page, the Sunday recap) is written in this editor. Outside the guides, wrap it in a `Field` with `value` and `max` passed: a `Field` with children counts characters only when it is given the value.
- `BlockBody`: renders the parsed AST with Svelte elements, never `{@html}`. Wiki specifics come in as props (`pageKey`, `tickPrefix`, `sizes`).
- `SaveSheet` ("What did you change?" with quick answers; bindable `open` and `note`, `submitting`, `error`, `submitLabel`) and `useUnsavedGuard(dirty)` (`unsaved.svelte.ts`: cancels in-app navigation while dirty and turns `confirmLeave` on; `onUnload` for `<svelte:window onbeforeunload>`). `GuideEditor` is the worked example.
- `registry.ts` is the one list of blocks (id, label, icon, shortcut key, "/" menu keywords). The toolbar, the Boxes and More menus and the "/" menu all read it.

To add a block type:

1. Registry: add the id to `BlockId` and an entry to `BLOCKS` (label, icon in `ToolIcon.svelte`, `keywords` if it belongs in the "/" menu), then its `run` in `RUN` in `BlockEditor.svelte` (a Markdown edit in `text.ts` and a ProseMirror command in `rich/commands.ts`) and a place in the toolbar or a menu.
2. Parse and draw: the Markdown form in `markdown.ts`, the `Block` variant in `types.ts`, and its renderer in `BlockBody.svelte`.
3. Editor document: the node in `rich/schema.ts`, the AST mapping in `rich/doc.ts` and the Markdown in `rich/serialize.ts`. Untouched blocks must still save byte for byte.
4. Prove it: a round-trip case in `rich/roundtrip.spec.ts` (load, change nothing, save: identical) and one for the new block written fresh; run the live check in docs/REFERENCE.md "The formatted editor" before shipping.
5. Record it here (the "How to write a guide" help sheet and the Guides notes) in the same commit.

### How to add a new editable thing

Every new piece of editable content (a public page, a checklist, an announcement, an email template) follows these steps. Do not invent a new table, editor or role check.

1. **Pick a `kind`** (lower-case, e.g. `page`, `checklist`; checklists are the worked example: `src/lib/checklists.ts`, `src/lib/server/checklist-docs.ts`, `/admin/checklists`) and store it in `documents` through `src/lib/server/documents.ts`: `createDocument`, `saveDraft` (pass the `updatedAt` the editor opened as `expectedUpdatedAt`; a `conflict` keeps the editor's text on screen), `publish`, `archive` / `unarchive`, `listRevisions`, `restore`. `body` is Markdown in the editor's dialect; anything structured goes in `meta` (JSON, its shape is the kind's own). Slugs are permanent. Only add tables when the content is truly not a document (counts, ticks).
2. **Readers get `getPublished(db, kind, slug)`** only, never the working copy. Saving never changes what readers see; Publish does. Public pages render the published body with `BlockBody`, never `{@html}`.
3. **Pick capabilities** from `CAPABILITIES` in `src/lib/capabilities.ts` (add one there, with a row in `roles.spec.ts`, if none fits). Every load, form action and `+server.ts` calls `requireCan(locals, '<cap>', url)` first; layouts do not cover actions. Give the admin page a `cap` in `(admin)/admin/nav.ts` so only people who may open it see it. Pass `rota` from `requireCan` as `by`.
4. **The editing screen** uses `ContentEditor` with `bar` (the "Editor action bar" below: state from `docState`, buttons from `barActions`), `EditorFrame` around the form, `BlockEditor` or plain `Field`s (with `max` for the live counter), `SaveSheet` with the kind's `kind` for "What did you change?", `useUnsavedGuard`, and `afterAction` in every form `submit` so the screen refreshes and confirms with a toast. Where the words land on a component readers see, show that component in the frame's `preview` (see "Live previews").
5. **History**: list `listRevisions` (who, when, note, action) with Restore. Restoring makes a new revision of the working copy; it goes live only when published.
6. **Archive, never delete.** No route deletes a document or a revision.
7. **Tests** over the real migrations (`memoryD1`): the load, every action (including a 403 for a role without the capability) and anything the kind adds. Placeholder content only (Sam, Pat, Jordan).
8. **Docs**: a line here and in docs/REFERENCE.md, and anything that would change what volunteers get by email goes behind a flag in `docs/SWITCH.md`.
9. **Make it findable** (2026-12-01, `docs/CONTENT-PLAN.md`): add one line to `CONTENT_REGISTRY` in `src/lib/content-registry.ts` (id, plain name, one-line hint, group, admin `href`, `cap`, and `status` saying where "last edited" comes from: `{ from: 'documents', kind }`, `{ from: 'wiki' }`, `{ from: 'media' }` or null). That row puts it on All content (`/admin/content`, `content.list`; rows the reader cannot edit are hidden; `src/lib/server/content-status.ts` reads the status). On the thing itself, show `EditThis` (`#lib/components/content/EditThis.svelte`, pencil plus "Edit") with the href from `editLinkFor(id, page.data.myRoles)`, which is null for anyone who may not edit it. `EditThis` adds `?from=<the page you were on>`; an editor gives a way back there with `backLink(page.url, list, 'Back to the ...')` (`src/lib/back-link.ts`: same-site paths only, else the list), as the checklist and team news editors do. A new admin page for it goes in the Content destination's `also` list (or another destination's) in `src/lib/admin-nav.ts`, not a sixth tab.
10. **Code defaults stay**: readers merge the published copy over a code default (the `loadPage` pattern, `getHubSettings`), so an unsaved or invalid document never empties a screen. Anything read on many pages comes through the root layout's data (`coordinators`, `settings`), never a sync constant.

**Lists of items** (links, order of service): use `ListEditor` (`src/lib/components/content/ListEditor.svelte`, pure rules in `list-editor.ts`). Props: `items` (bindable, each with a permanent `id`; archived items keep `archived: true`), `fields` (`{ key, label, hint?, type: 'text' | 'url' | 'textarea' | 'select' | 'checkbox', options?, required?, max? }`), `itemLabel(item)`, `newItem()`, `problems?` (server problems by item id then field key), `name?` (a hidden input holding the JSON for a plain form action), `addLabel?`, `uid?`. Move up and down are buttons (no drag, WCAG 2.5.7) that wrap under the title on narrow rows rather than squeezing it, focus stays on the moved item and a polite live region says where it went; Archive moves an item to a closed "Archived" list with Restore; nothing is deleted. Validate again on the server (`isSafeLink`, required, `max`).

**The usual order of service** (kind `order`, `/admin/content/order/<service>`, `order.edit`): one `ListEditor` per service in `EditorFrame`, a field each for the section, the title, the kind and one cue per job of that service; Tabs switch between the two services. Items carry permanent ids (docs/REFERENCE.md "Content"), and readers take `getUsualOrders` through load data, never `ORDERS`. A live run copies the order at Start, so an edit applies from the next run.

**Training links** (`/admin/content/links`, `training.edit`): four lists (Learn guides, Creative lessons, Brush up, Churchfront picks), one `documents` row each, kind `links`, items in `meta.items` as flat strings and ticks with a permanent id (`src/lib/training-links.ts` holds the fields, checks and the code defaults; `src/lib/server/training-links.ts` the D1 side). A screen: `ContentEditor` + `EditorFrame` + `ListEditor` (Publish primary, Save draft secondary, the "What did you change?" sheet, `HistoryTable` with Restore into the draft). Readers use `linksOf(page.data)` (root layout `links`): the published list over the code default, never empty. A job-tagged item is a row of ticks, not a multi-select. `EditThis` sits at the foot of the Learn lists, Brush up and the Churchfront picks (`editLinkFor('links', ...)`).

**Glossary terms** (`/admin/content/terms`, `glossary.edit`): one `glossary`/`terms` document edited exactly like a training-links list (`ContentEditor` + `EditorFrame` + `ListEditor`, Publish, history, archive back to the built-in list); the preview shows each term as the card readers open. Readers take `page.data.terms` (root layout, signed-in only); "Glossary terms" below has the reading side.

**Church staff** (`/admin/content/staff`, `staff.edit`): one `staff`/`church-staff` document edited exactly like the glossary (`ContentEditor` + `EditorFrame` + `ListEditor`, Publish, history, "Hide the list" archives it); it starts empty, and the preview is the directory's own `StaffList`. Only `/my/team` reads it.

**Settings** (one value each, no draft): the `settings`/`hub` document (`src/lib/hub-settings.ts`, `src/lib/server/hub-settings.ts`, `/admin/content/settings`, `settings.edit`) holds the "Being checked" marks (desk, slides, stream trainers and the usual order). Each setting saves on change and Restore publishes at once, each with a note and a revision ("Hub settings saves each setting"). Readers use `page.data.settings` (root layout) or `getHubSettings(db)` on the server; the constants in `trainers.ts` and `content/order.ts` are only the defaults. A new hub-wide setting is a field there with its default and a check in `validateHubSettings`, plus a line in `SETTING_SPECS` (`src/lib/hub-setting-set.ts`: its kind, label and any extra capability) and a row on the page.

**Job wording** (2026-12-01): the `documents` kind `job` (slug = job key, meta only: text, time, when, need, cta, why, learn; `src/lib/job-wording.ts`, `src/lib/server/job-wording.ts`, `/admin/content/jobs`, `pages.edit`). **Which wins:** the published job document beats the job text in a page's `jobCards` block, field by field and only where it has a value, so there is one place to change a job's words; key, team, photo and clip stay in code or the block, and name, colour and icon in the job catalogue (docs/REFERENCE.md "Jobs"). `loadPage` applies it (`withJobWording`) to the code default and to a published page; `jobDetails`, `jobTime`, `jobWhy` and `jobLearn` in `content/jobs.ts` are the defaults. Public job cards carry a quiet `EditThis` ("Edit job wording", `JobEdit.svelte`, from the root layout's `canEditPages`). The page editor's Jobs field says so in a one-line hint.

**What stays in code** (screen words, tours, drills, trainer words) gets `SuggestFix` (`#lib/components/feedback/SuggestFix.svelte`): it opens the Feedback sheet with the page path and a starting line, so the request lands on `/admin/feedback`. The trainers carry both at their foot (`TrainerFixRow`).

**Coordinator names** come from the Sheet's Setup C10 (`getCoordinatorNames`, root layout `coordinators`); pass them to `coordinatorList(names)` and never write a name into copy. Public page blocks use the `{coordinators}` token ("Nathan, Josh or Leslie" today). The Creative page names its own leads with `{creativeLeads}` (Hub settings `creativeLeads`, first names, default in `content/involved.ts`), and the Try dialog thanks with them when opened from `/creative` or for Photo or Video. **Who to look for** (2026-12-04): a questions block with `faces` (`coordinators` or `creativeLeads`) draws `LeaderFaces` under its note: a 56px round face, first name and role ("AV leader", "Creative lead") per name, from Hub settings `leaderPhotos` (first name to `media:<id>`, the four headshots `leader-*` by default), resolved on the server to public-ready pictures only (`server/leader-faces.ts`, root layout `leaderFaces`). A name with no picture draws the panel at face size. The image is decorative (the name is beside it). Never contact details.

**The media library** (`/admin/media`, rebuilt 2026-12-05 in the polish campaign; patterns from Air, Recraft and Canva on Mobbin: counted filter chips, a tick in the tile corner with a floating bar, the picture beside its facts). Header: one primary, "Add pictures or videos", and a `Menu` ("Add one with its details", "Show what I added today"). One `Toolbar`: a `ChipRow` of counted filter `Chip` links (All, Ready for public pages, Needs a release, Needs details, Archived; the count is the whole library, whatever is searched) and a search with a hidden label that filters as you type. The chips and the search re-slice the one list in the browser (`mediaShown` in `src/lib/admin-views.ts`): no request, nothing to wait for, and the address follows (`?show=`, `?batch=` at once, `?q=` 300ms after typing stops, replacing the history entry). `PictureGrid` is dense and cardless: the picture (3:2, hairline, `--r-sm`), its description in two lines at most, the state as `StatusChip variant="text"` and ONE quiet line ("Used on Home" or "Not used yet"); a video carries its length as a corner `tag`. About five across at 1440, two across on a phone. Empty: `first` offers the upload, `filtered` offers Clear. **Upload panel** (`src/lib/components/content/BulkUpload.svelte`): the one way in, opened by the primary or by dragging files over the page, closed by its own X (never mid-upload). A dashed drop zone with a "Choose files" `Button` over a hidden multi-file input (drop is only a shortcut; on touch the drop words hide), the optional "From which shoot?", then one `ProgressBar` ("Uploading 3 of 12") over a list of rows: a state mark (clock, spinner, tick, alert), the file name and size, and at the right "Waiting", "Uploading", "Add its details" (a link) or, for a failure, the reason in words under the name with "Try again" when the file can be sent again (a wrong type or size says "Not added"). A failure is amber words, never red, and never stops the rest. When the queue ends: "Fill in their details" (primary, goes to today's batch under Needs details) and "Clear the list". A visually hidden `role=status` region speaks the progress; leaving mid-queue shows the shared unsaved-guard sheet. Pure wording lives in `src/lib/bulk-upload.ts`. **Add one with its details** (`content/MediaUpload.svelte`, a tall right `Sheet`): the same drop zone for one file, then `FieldGroup`s "What it shows" and "Permission" (and "The still" for a video); a missing description or approver is said under its own field, never in a browser bubble. **One picture** (`/admin/media/<id>`): the title is what the picture shows, the status line says whether public pages can use it ("Ready for public pages.", "Needs a release before a public page can use it.") and who changed it last; left column the picture card (focal point, crops, trim) and "Where it is used", right column one "Details" card of `FieldGroup`s: "What it shows", "Permission" (the state chip and who approved it sit directly above the release tick) and "Where it came from".

**Pictures** come from the media library (`src/lib/server/media.ts`, docs/REFERENCE.md "Media library"), never a new upload path: refer to a picture as `media:<id>` in a document's meta or body so "Used on" finds it, render it with `mediaImage(m)` (`src`, `srcset`, `alt`, and `objectPosition` from the focal point for `object-fit: cover` slots), and only show pictures where `isPublicReady(m)` on public pages. **Videos** from the library come only through `resolveVideo(db, 'media:<id>')` (src, poster, size, alt, focal point as `objectPosition`; null when not released, so the block shows its stills instead). Draw them muted, `playsinline`, with the poster, and nothing plays by itself under `prefers-reduced-motion`. In the library a video tile (`PictureGrid` with `video`, `VideoPreview`) shows its poster, plays a silent preview on hover or focus, and has a play/pause `IconButton` beside the stretched link for touch and keyboard.

The wiki's guides stay in their own tables (`wiki_pages`, `wiki_revisions`) with the same kinds of helpers; they move into `documents` only if a later feature needs it, after a backup and a lossless check.

## Phone kit (2026-12-03, UI unity wave 2.0)

The shared phone pieces every signed-in page builds from. A page never writes its own bottom bar,
sheet, status chip, empty state or bulk bar: it passes props to these. Everything here keeps
working at 320px, in both themes, in Standard, Large and Compact text and under reduced motion.

### Docked action bar (`ui/ActionBar`)

The page's one job sits by the thumb. Below 1024px the bar is fixed above the tab bar (and above a
live control strip); from 1024px it is a quiet sticky foot of the panel (`desktop="foot"`), a
plain row in the page (`"inline"`) or absent (`"hide"`, when the header already shows the button).

- Props: `primary?: Action`, `secondary?: Action`, `back?: Action`, `note?` (one line, two at
  most), `lead?` snippet (a chip before the note), `desktop? foot|inline|hide`, `size? lg|xl`
  (`xl` is 56px, 64px Large: the live and station buttons), `hidden?`, `label?`.
- Three more for the Sunday screens (wave 2.2): `status?` snippet (drawn in place of the
  buttons once the job is done, for example the checked-in line on `/my/here`; the bar then
  shows with no `primary`), `tone? primary|secondary` (`secondary` outlines the main button when
  the bar's real content is its lead, as on the checklist) and `beside?` (the lead sits left of
  the buttons on one row and shrinks first, instead of above them).
- `Action` (`ui/action.ts`): `label`, `href?` or `onclick?` or `type` + `form?`, `icon?`, `busy?`,
  `busyLabel?`, `disabled?`, `disabledReason?`. `ActionButton` draws one (`action`, `variant`,
  `size`, `hold`).
- The primary is always at the right and the widest. Two buttons that do not fit side by side
  stack (measured), primary lowest; in Large text two buttons always stack. `back` is a quiet
  text button at the left.
- A disabled primary must carry `disabledReason`: the words show beside it. Never a dead button
  with no reason.
- ONE bar a page (a second one warns in dev). It hides while a selection is active (`BulkBar`
  takes the place). It never covers content: the bar writes its height to `--action-clear` and the
  panel pads by it; scroll and focus stop above it (`scroll-padding-bottom`).
- On pages with no app shell (`/go`, sign in) it sits on the bottom edge with the safe area.

**Clearance tokens.** `--tabbar-h` (the phone tab bar without the safe area: `HubNav` measures
it; 0 from 1024px and where there is no bar), `--strip-clear` (a live strip), `--action-clear`
(the docked bar) and their sum with the safe area, `--above-bar`. Anything fixed to the bottom
(toasts, moments, a new overlay) sits at `calc(var(--above-bar) + var(--s-2))`, never a
hand-written `56px`.

### Phone page header (`PageHeader`)

- `primary?: Action`: the page's one job. Below 640px it is NOT in the header: it docks in an
  `ActionBar`. From 640px it is the filled button at the right of the title.
- `menu?: MenuItem[]` (`label`, `href?` or `onselect?`, `icon?`, `danger?`): everything else. A
  round "More" button on a phone, a worded "More" from 640px; danger items are always last.
- One back affordance (M20): `back`, or a `breadcrumb`'s last entry, drawn as `ui/BackLink`
  ("‹ Parent") at every width; a round chevron tile under 640px. On a phone the title clamps to two lines, a `status` replaces the lede, and `meta` shows two badges then
  "+n".
- `actions` (the old snippet) still works; new pages use `primary` and `menu`. Never both a
  header button and a docked bar for the same action: `primary` does that for you.

### One bottom sheet (`Sheet`, `DetailPanel`, `ConfirmSheet`)

- `Sheet`: `bind:open`, `title`, `subtitle?`, `chips?` snippet (a row under the title), children,
  `footer?` snippet, `size? auto|tall`, `width? default|narrow`, `side? bottom|right`,
  `veil? dim|light`, `dirty?` + `ondiscard?`, `closeLabel?`. A bottom sheet below 1024px, a
  centred dialog from there. The footer sticks; its buttons share the width on a phone. The sheet
  rises with the keyboard (visualViewport), gives the page its scroll position back on close, and
  fades under reduced motion.
- `dirty`: closing (Escape, the veil, Close) first swaps the footer to "Discard changes?" with
  Keep editing and Discard. Set it whenever a sheet holds typed words.
- A sheet that opens to be typed in ("Write news", "New meeting", "New course") marks its field
  `data-autofocus`; otherwise focus lands on Close and a typed space shuts the sheet.
- A `footer` snippet that draws nothing (an action only some readers have, such as "Edit my profile" on your own card) takes no room: `.foot:not(:has(*))` is hidden.
- `DetailPanel`: a record beside its list. The same `Sheet`, from the right with a light veil
  from 1024px, a bottom sheet on a phone. Props unchanged (`bind:open`, `title`, `footer?`,
  `closeLabel?`).
- `ConfirmSheet`: the one confirm, only for what cannot be undone (else do it and offer Undo in
  the toast). `bind:open`, `title` (the action as a question or a plain statement), `body?`,
  `rows?: {label, value}[]` (four at most: what will change), `confirmLabel` (a verb, never
  "OK"), `cancelLabel?`, `tone? default|danger`, `busy?`, `busyLabel?`, `onconfirm`,
  `oncancel?`, children. Focus starts on Cancel. Narrow (26rem) on desktop.
- `Menu` opens as this `Sheet` on touch (`pointer: coarse`) or under 640px (M21, 2026-12-03): the
  trigger's label is the sheet's title, items are 48px rows, a danger item always last. With a
  mouse it stays a popover. A list that picks a value keeps its tick column; a list of actions has
  none.

### Back link (`ui/BackLink`, M20, 2026-12-03)

Every sub-page has exactly one way back: a chevron and the parent's name ("‹ All jobs"), the shape
the phone header always had (under 640px the chevron sits in a round tile). `PageHeader` (`back` or
a `breadcrumb`'s nearest entry), `SlimHeader` and a guide's header draw it. Never a trail of
chevrons ending in a chevron, never a slash path, and never a page's own back link beside it.

### Phone list row (`ListRow`, `DataTable`)

One shape: name first, ONE muted line of at most two facts, one status or one action at the
right, then the chevron. 56px on a phone (`--row-phone`), desktop table rows stay 44px.

- `ListRow` adds `facts?: string[]` (joined by a drawn dot; a phone shows the first two),
  `onclick?` / `as? a|button` (the row is one button), `size? default|dense` (48px: short lists
  and lists for choosing), `metaLines? 1|2` (2 only where the second line is why the row is
  there), `variant? default|sentence` (a history row: a plain sentence, the time top right),
  `selected?` (the record open beside the list).
- `DataTable` adds `phoneFacts?` (default 2: how many secondary facts the stacked row shows; the
  rest are behind the row's link), column `withheld?` (draws `Withheld`), and `selectable` (below).
- `Withheld` (`dd?`): the one way to show a fact the reader may not see ("Not shared with you"),
  never an empty cell or a dash.

### Chips and views

| What it switches                                    | Component                             | Where                        |
| --------------------------------------------------- | ------------------------------------- | ---------------------------- |
| Separate pages of one destination                   | `Tabs` (underline)                    | `PageHeader` `tabs`          |
| Views of the same page and URL (`?view=`, `?when=`) | `ChipRow kind="views"` of link chips  | `PageHeader` `tabs`          |
| Narrowing a list                                    | filter `Chip`s with counts, `ChipRow` | the list's `Toolbar` `start` |
| Two to four options inside a card, form or setting  | `Segmented`                           | in the card                  |

- `ChipRow`: `kind? filter|views` (`views` is a `<nav>` and brings the selected chip into view),
  `wrap?` (a short row whose counts must all be seen at 320px wraps instead of scrolling).
- `Tabs phone="chips"`: the same items as view chips below 1024px, the underline row from
  there. Opt in, page by page.
- At most ONE chip row is visible on a phone. With views and filters, the views keep the row and
  the filters fold into `FilterBar`. Never Tabs and view chips on one page.
- `FilterBar` adds `applied?: {label, onremove}[]` (removable chips for what is on), `onclear?`,
  `count?` (the result line, "4 people") and `trigger? button|chip`.
- **`ContentList` views are counted chips** (2026-12-05, consistency pass): its `views` (Published
  and drafts, Upcoming, Past, Archived...) draw as a `ChipRow` of filter chips with counts at the
  start of the list's `Toolbar`, the same as the library lists. Never a `Segmented` in the
  toolbar's end for them. News, Meetings, Events, Emails, Pages and Job wording use it.
- **One exception, a board's layout switch**: switching how one board is drawn (By stage / By day,
  Grid / List) is a `Segmented` of two or three options at the end of that board's own toolbar.
  It changes the layout, not what is listed, so it is not a filter chip. Anything else at page
  level is chips or Tabs.

### Phone fold

`ui/PhoneFold` (2026-12-11, flow audit package 3) folds one long block a phone should not have to scroll past (the Emails list's full preview, about twelve screens) behind a secondary button that names it ("Show the preview" / "Hide the preview", `aria-expanded`, `aria-controls`), opened with the `expand` motion. Below 640px only: from 640px the block shows as before and the button is not drawn. The block is always in the page and hidden by CSS, so nothing flashes before scripts run. Props: `id`, `show`, `hide`, children. Use it for a block that repeats what the page already lists, never for the page's main job.

### The phone "More" sheet (`HubNav`)

Order, top to bottom: "Something's wrong?" (`/my/help`, for anyone whose menu has it; first since the
flow audit, 2026-12-11: the one row a stressed person reaches for, so it never waits in the "You" group under a scroll), "I can't make it" where it applies, the workspace switches, the areas (each
row a plain icon and a name, no line under it and no icon tile), Other teams, Help (Tours and help, Feedback,
"Install the app" when the browser offers it, Public site), Appearance, then Sign out alone under
a rule. A new nav item still gets a blurb (`NAV_BLURBS` / `navBlurb` in `team.ts`, `blurb` on a
group in `admin-nav.ts`): the find field and search read it. In the team workspace the areas' rows read in the sidebar's order, and the Team area's rows come under the same small headings (Talk, Work, Kit, People; the foot utilities under "You"); the leaders' sheet adds "Find a page", a row to the index (`/admin/all`). Once the sheet lists twelve places or more (`SEARCH_AT`), a search field tops it: it filters by name and blurb, keeps the headings of what is left and says "Nothing here matches" when nothing is. Rover, Crumbl and Garmin Connect More tabs were the pattern picks (a long grouped list behind one tab, a find field on top). The leaders' Today tab shows a count from layout data
`navCounts.today` (or the `counts` prop); pages do not draw their own badge on the bar.

**No badge on More** (2026-12-14): unread chat is the number on the chat icon in the top corner
and For you is the bell's dot there, so More says neither twice.

**Phone bars** (flow audit 2026-12-11). AV Team: My Sundays, This Sunday, Academy. Creative with
Photo or Video Sundays: Home (My Sundays), Shoots, Social, so the posts due this week are a tap away;
the Academy is under More. A social poster: Social, Shoots, Academy. Worship: Overview, Band, Academy
(`worshipBar` in `team.ts`); Order of service is under More and on Overview's header button and each
band Sunday, and takes the slot back only for someone with no Band item (band rota off, or no
`band.read`). Leaders add Lead before More in each.

### Leader tabs and More (2026-12-05, audit H6)

Every leader page is a tab, a view of a tab, a page behind "More", or a sub-page with a back link: a tab strip never shows with nothing lit. One function, `adminViews` (`src/lib/admin-nav.ts`), tells `AdminViewTabs` (the one component both `AdminHeader` and `ContentHeader` draw) what to show.

- `ui/Tabs` itself draws five tabs at most (2026-12-05, consistency pass): any item past the fifth joins the "More" menu ahead of the given `overflow`, so no caller can draw a sixth (Social's six views became five and "More: Look-back"). The phone chip row (`phone="chips"`) still lists every item.
- A destination shows five tabs at most. Views that do not fit go in its `overflow`, which `ui/Tabs` draws as one "More" menu closing the row (`overflow` prop: a `Menu`, so arrow keys, Esc and a Sheet of 48px rows on touch; lit and naming the page when you are on one of them, with the edge nudge kept clear of it). Your team (People, for a lead with other tabs there) sits there; since 2026-12-11 no other destination needs one.
- A tab may hold `children`: sibling routes that are views of one page. The tab is lit for any of them and a quiet chip row (`ChipRow kind="views"`) shows the views under the strip (at every width for three views or more; two views sit in the strip itself on a phone, below). Prep (Today: Needed, Series, Loop), Events (Events, Shoots), Roles and teams, Safeguarding (Training dates, Under 18s) and Licensing (Song log, Licences). A tab needs its own page's capability; the other views appear only for people who may open them. No URL moved: each view is still its own route and its own `requireCan`. Never use `children` on a page that has a section list or a view switch of its own (Training has Table and Board, so Assigned learning is a sub-page of Training: `also` plus `parents`, a secondary header button on Training, a back link on the page): Switches had tabs, a chip row and a section list, three layers of navigation, so Booth links is a sub-page of Switches (`also` plus `parents`, opened from the Booth group, with a back link).
- **On a phone the strip scrolls sideways with every tab in it** (Nathan, 2026-12-11, flow audit package 3; replaces the 2026-12-05 fold to "this tab plus More", which cost two taps per sibling page and hid pages you had to know about). Every tab that is not the destination's declared `overflow` stays in the row; "More" closes the row only for that overflow. The lit tab is scrolled into view inside the row (`scroll-initial-target` where the browser has it, so nothing jumps at first paint; the script brings it in otherwise), the edge with more behind it fades so the next tab's name peeks in, and on touch and below 640px there are no chevron buttons (they would cover the label that peeks in; they show only with a mouse from 640px). Arrow keys, Home and End move between the tabs, Tab leaves the row, focus is the 3px accent ring; tabs are 44px tall on touch. The five-tab rule and its overflow are unchanged at every width: only the phone fold went. Pattern picks (patterns only): ClassPass's and DICE's day strips (an underline row whose last label is cut at the edge, the current one scrolled in), Slack's "Drafts & Sent" underline tabs.
- **One row of switching, at every width** (2026-12-15, calmer hub step 7, docs/CALMER-HUB-TAKE.md; replaces "Two views live in the strip on a phone"): a page has at most ONE row of tabs, chips or a segmented control. A tab with two `children` (Everyone and New people; Recap and Live runs; Roles and Your team; Courses and Job paths; Guides and Checklists; Report and Stream; the band's Schedule and Setup; Song log and Licences) draws those two views in its place at every width (`views` on a `ui/Tabs` item, the lit one from `viewCurrent`); a tab with three or more draws them in its place while it is lit (Prep; Events, Shoots and Meetings; Safeguarding with Linked children; Gear, Faults and Help cards). `AdminViewTabs` never draws a chip row under the strip. A page's own filters (the lesser choice, such as Everyone, Under 18s, Not on the rota) fold into a `FilterBar` menu, never a second chip row; a view switch that only re-slices the same list (Table or Board) is reached by the page's one button instead. A lit "More" page with views puts them at the row's end and that "More" then lists the pages without naming one. It is a drawing rule, driven by the data `adminViews` gives: a destination that gains a tab with views gets it with no change here.
- **`ui/ViewMenu` is the page's own "Show" choice** (2026-12-15): where a list page used to draw a row of filter chips under the strip (All, Not published yet, Archived; In use, Needs attention; Kind; All or Mine), it draws one worded menu, "Show: In use", with a count per option. `ContentList` `views`, the Courses, Guides, Checklists and Library pickers, Gear, the Enquiries board and the Team training job all use it; FilterBar groups are the same idea when a page also has a search box. A chip row is only for choices that are links to other pages and sit in the one row of switching, never a second one.
- **Quiet signed-in pages: the sweep rules** (2026-12-15, calmer hub step 7): a page header carries its title and ONE short state ("7 pages"); the admin nav's `note` (never `lede`, which is search text) is the only sentence under a title, and only when a person must know it to use the page (`ContentHeader` and `AdminHeader` both read `note`). `ListPane` rows and picture captions are regular weight, only the lit row semibold. A bulk action names its count ("Archive 3 pictures") and, where an existing function reverses it, acts at once and offers Undo in the toast (Media archive); sends and deletes keep their confirm.
- **A page's own actions are "Actions", never "More"** (2026-12-11, package 3): `PageHeader`'s menu (wide and the phone title-row button) and a page's own header menu (Emails, Media) read "Actions", so it never sits beside the strip's "More" with the same word. "More" belongs to the tab strip's overflow, row menus and editor bars.
- **Hub settings on a phone has a way back at the top** (2026-12-11, package 3): `HubBack` (in `AdminHeader` and `ContentHeader`) draws a `BackLink` "Back to AV Team" (or Creative, or Worship) over the title below 1024px, where the sidebar's copy of that link is out of sight. The words and target come from `hubBack` (`src/lib/hub-back.ts`), which the sidebar uses too. A sub-page keeps its own back link to its parent instead.
- A sub-page (`also`, with `parents`) draws no strip and a `BackLink` to its parent: the 14 All content edit pages (back to All content; Clip approvals back to Social lists), First Sunday (an All content editor since 2026-12-11), Questions to check (to Courses) and the index (to Today). A tab for a page behind a hub switch (Chat oversight) is left out while the switch is off (`adminFlags` in layout data, `needs` in `admin-nav.ts`).
- Prep took the Today slot, not Content: it is weekly running with due dates and its own Needs you row, not something edited now and then. The row of text links the page used to carry is gone; the loop player link lives on the Loop view.
- **Booth, Insights and Setup** (2026-12-11, docs/LEADER-PAGES-PLAN.md step 5): Booth is the AV desk's own destination, one place (Gear, Faults, Help cards), in the AV Lead group rather than Hub settings. Insights is Rota health, Report (with Stream), Hub use (Feedback, Search, Speed, Chat oversight) and Logs. Hub use is the one tab with `firstOpenable`: it opens on the first view the person may open, so a worship leader who may only oversee chat still has it; never put `firstOpenable` on a tab whose views lead somewhere a person already has a door to. Setup is Rota setup, Switches and Licensing. The Content editor once called "Hub settings" is "Links and checks", so it never shares a name with the sidebar's Hub settings.
- **Academy is Training, Courses and Guides** (2026-12-11, docs/LEADER-PAGES-PLAN.md step 4): Courses holds Job paths as a view, Guides holds Checklists; Assigned learning stays Training's sub-page.
- **People is People, Enquiries, Roles and teams, and Safeguarding** (2026-12-11, docs/LEADER-PAGES-PLAN.md step 3): New people is a view of People (Everyone, New people); one Enquiries board serves the AV and Creative desks, the workspace choosing whose cards it shows; Linked children is Safeguarding's third view; the First Sunday pack is an All content editor.
- **Schedule is Draft rota, Worship documents and Events** (2026-12-11, docs/LEADER-PAGES-PLAN.md step 2): the Sundays are the full rota's Edit switch (`SCHEDULE_DESK`), which the Lead group's Plan Sundays opens, so the leaders' two Schedule pages answer 308 there; they stay sub-pages of Schedule only for someone off the Roster, who cannot open `/my/rota` yet. Events holds Shoots and Meetings as views. Away check is gone.
- **Weekly work sits in the team's Today** (2026-12-11, flow audit, docs/LEADER-PAGES-PLAN.md): Team news left Content for Today, and the Creative desk's Emails (the Creative previews) left Content's "More" for the Creative Today. A Lead group's Today is "Needs you" only when it opens on Needs you; for someone who may open only the news there (an editor, a worship leader off the rota) it wears "Team news" (`leadLabel`, `lead-nav.ts`). Insights leads with Rota health, so "Team health" opens each desk's own numbers.

### Lead group and Hub settings (Nathan, 2026-12-09; replaces "Leaders desks and the switch")

Leaders lead from their own team's workspace, never a separate Leaders workspace (patterns from Linear's team settings, Slack's channel managers and Administration, Telegram's group admins: your role decides what you can do in a place, not which app you are in). `src/lib/lead-nav.ts` is the one set of rules; `Sidebar` and `HubNav` only ask it.

- **The switcher** holds AV Team, Creative and Worship only. There is no "Leaders" entry. Someone with no workspace of their own (church staff, an editor off the rota) keeps one leaders' frame of everything they may open, as before.
- **The Lead group** heads the team workspace's sidebar for a leader: the run destinations for the team the frame shows, in words that never repeat a team area (`LEAD_LABELS`: Needs you, Plan Sundays, People, Training), with the Needs you count on Needs you. "Training" opens the Academy's Team training for someone who may open it (`leadHref`; the AV desk only), so a leader trains people inside the team's own Academy; `/admin/training` keeps working and Team training links to it. A leader page that runs a team (`frameSpace` is `team`) is drawn in that team's frame, lit in the Lead group, the page's own tabs unchanged. A worship leader with no Sundays gets theirs in the Worship workspace.
- **Worship's own Lead group** (2026-12-10): the band desk is its own destination, Band (`key: 'band'`, `space: 'worship'` in `admin-nav.ts`: two places since 2026-12-11: Band rota (views Schedule, Setup) and Band people (views People, Choir, Sign-ups), docs/LEADER-PAGES-PLAN.md step 4), led from the Worship workspace. `worshipLeadGroups` gives the Worship sidebar and phone bar a Lead group for anyone there who may open a leader page in it (worship leads, admins; a coordinator gets the read-only Schedule): "Band rota" first, and for a worship leader with no Sundays also their other leader pages in worship words (`WORSHIP_LEAD_LABELS`: Events, Guides, Team health, Your team). `frameSpace` draws every band page in the Worship frame for anyone who can enter it, so the tab lights in Worship's Lead group; AV's Plan Sundays no longer carries a Band tab (`leadGroups` leaves `space: 'worship'` destinations out). The phone bar's Lead place carries the Needs you count only when Needs you leads it. URLs are unchanged (emails link them) and `/admin/all` lists Band as its own destination. Band is never a destination for someone who cannot enter Worship (a Creative-only leader reads the band but does not lead it: `adminGroupsFor`, flow audit 2026-12-11); the band pages still draw their tabs for them, and the index still lists them. Worship documents stays on AV's Plan Sundays: the crew reads the planner's files there and its capability is the AV leaders'. Pattern picks (patterns only): incident.io's sidebar, where each team's own section ("Your teams", then the team's schedules) sits apart from the organisation's settings; Square's Staff area, where Scheduling and its Settings nest under the team they run; Google Classroom's People view, run from inside the class.
- **Hub settings** is Content and Setup (`HUB_GROUPS`; Insights moved into Lead as "Team health" on 2026-12-09, since rota health and the report are about the team): one link at the sidebar foot (beside "All leader pages") and a row in More, opening its own small frame with a way back ("Back to AV Team") where the switcher was. Never put a hub-wide page in the Lead group.
- **On a phone** a leader's bar has one more place, Lead (its Needs you count on it), before More; the More sheet starts with the Lead rows, Hub settings and All leader pages under a "Lead" heading.
- **One choice of team.** Switching team (`/my/nav/team`, stored in `nav_team`) also sets the leader desk (`nav_lead`, read by the rail's count and the tab strips through `flagsWithDesk`, which prefers `navTeam`); from a Lead page (`lead=1`) it lands on that team's own Lead page. Never a second switcher.
- **Leading where you already are.** A leader's home (`/my`) shows one quiet `LeadNote` row ("3 things need you as a leader") above the modules, only while something waits (the rail's Needs you count), never a card, a lead or a zero row, never in a previewed home. The full rota (`/my/rota`) is the one rota page (2026-12-09): someone who may change it (`rota.edit` for their team) gets an Edit switch there (`?edit=1`, read in the page, never the load) that turns the read-only views into the Schedule desk ("One rota page" below), and the Lead group's Plan Sundays opens it (`PLAN_SUNDAYS` in `lead-nav.ts`). Pages that already carry their managers' controls (the shoot board, events, social) stay as they are: no second admin copy.
- The leaders' layout reads the same frame navigation as the team layout (`src/lib/server/frame-nav.ts`, `loadFrameNav`), only for someone with a workspace of their own.
- The tabs follow the page: a page tagged with one team (`teams` in `admin-nav.ts`) lights that desk, and its tab strip shows only that desk's tabs plus the shared ones. The five-tab rule is per desk. A new leader page gets `teams` when it belongs to one team; shared pages leave it off.

### Creative leaders' desk (2026-12-06)

- One page, two desks: the Creative Schedule and enquiry board draw the AV pages' own components (`../../schedule/+page.svelte`, `../../enquiries/+page.svelte`) with that desk's data. The Schedule reads `data.desk`: on the Creative desk only the Photo and Video columns, an empty one shows "Open" with its cover list, and Standby, Learning, Away and the note are not drawn; on the AV desk Photo and Video are gone. Never fork a page for a desk: pass `desk` and let the page pick its columns.
- The Creative rota is a grid of person cards (`AutoGrid`, one `Card` each, id `person-<rota name>` for the Needs you link): facts and marks as one `SplitList` (Email, Sundays, then Photo and Video with `TrainingChip`, the steps under the job's name and a quiet "Mark <next>" beside it, up only), the sign-off with its Sunday, then the person's own cells (2026-12-10: Services and Most a month are read-only rows; a Creative-only person's card has one "Edit" button, also the row menu's first item, opening a `Sheet` like the AV Roster's with ONE Save to `?/wishes` that sends only changed fields with `expected`, a stale or refused answer beside its field with `StaleNote` and "Save again"; Take off the Creative rota stays a quiet button and a menu item). The list leads (2026-12-10): "Add someone" is the header action and opens one `Sheet` with both ways in (someone on the AV Roster, someone new for Creative only), closing on a save; `?add=1` opens it on arrival (the empty Rota health card's button). Each card has a row menu (`use:contextMenu`): Mark <job> <next> for each mark it offers, and Take off the Creative rota, the same posts as the card's buttons (`menuAction`). An empty rota says what shows here and offers "Add someone" to a `roster.edit` leader. Creative rota health is the bench as `StatTile`s, then a stacked `Table` with the pace word beside its colour (`PACE_WORDS`, `PACE_TONE`), never red for doing less.
- "Coming up" on the Creative Schedule is one `ListRow` list, soonest first, each row wearing its kind's tile from `semantics.ts` (schedule, shoots, events).

### Leaders' index (2026-12-05, `/admin/all`)

The content editors are not listed (2026-12-11): each opens beside All content's list ("All content and its editors"), so the index lists All content once.

One row per place (2026-12-11, docs/LEADER-PAGES-PLAN.md "How we count"): a tab and its views are one row, its other views named after the lede ("Also: Series, Loop."). The index follows the workspace the person stands in (`flagsWithDesk`, like every tab strip), so an admin never sees two "Overview" rows; someone with no workspace of their own sees every team's, each per-team row named for its team ("Overview, Creative"). Shelved pages (`SHELVED_ADMIN`) have no row.

The browsable version of the command palette: a search field, then every leader page the viewer may open, in the eight destinations, one name a row (the lede from `admin-nav.ts` is searched, not drawn). `adminIndex` builds it from the same list and `can` as the sidebar and the search index, so it can never offer a page the person cannot open; a page behind an off switch is left out. It is a sub-page of Today (back link, no tab strip), linked as "All pages" at the foot of the leaders' sidebar and as "All leader pages" in the phone More sheet, and it has a tour (`admin-all`) and a search unit (every `adminPages` entry has one). Cards fill the width in as many columns as fit (22rem minimum); rows are `ListRow` with the page's icon tile. Pattern picks (patterns only): Deel "All settings", Zoho CRM setup and Monarch settings (one grouped page of settings with a find field).

### One status chip (`ui/StatusChip`)

Every state word in the hub: `state` (a `state-*` key in `semantics.ts`, which gives the icon,
the hue and the default word), `label?`, `tone?`, `icon?`, `variant? chip|text|dashed`, `detail?`
(a second, quieter part), `short?`, children. 24px (`--chip-status`, 28px Large), always an icon
AND a word, except `short` on a phone (next section).

### Icon-only status on phones

Nathan, 2026-12-11 (the consistency audit): in a long list where a status word pushes rows onto a
second line on a phone, the chip may show its glyph alone under 480px. `StatusChip short` (and
`TrainingChip short`) moves the word out of sight, never out of the page: screen readers still hear
it, it is the chip's tooltip, and the list carries `ui/StatusKey` above it, which shows each glyph
once with its word, on phones only (`aria-hidden`, since every chip already says its word). From
480px nothing changes. The keys live in `src/lib/status-keys.ts` (`TRAINING_KEY`, `CONTENT_KEY`,
`MEDIA_KEY`, `ROTA_KEY`, `DRAFT_KEY`) so key and chips never disagree. `DataTable` does it by
itself: when a table's chip columns come from at most six distinct words (state keys or ok, warn
and info tones), its chips go short and it draws the key over its rows; varied words ("2 of 5
steps") keep their words. Only for repeated status in lists (Trained and Learning, Live and
Built-in, a release, on or off the rota, draft to check): never a single status on a detail page,
never a chip whose word is the only place a fact is shown, never without a glyph.

- Keys: confirmed, done, notyet, waiting, needed, cant, on, off, saved, saving, onphone,
  unsynced, next, signedoff, checking, live, draft, scheduled, unpublished, needs-details,
  needs-release, locked, learning. A new state gets a key there, never a colour in a page.
- Only `state-cant` is red. "Not yet" and "Waiting" are neutral outlines, never red or amber.
- **"Not yet" reads apart at phone width** (flow audit 2026-12-11): `state-not-yet` carries `waiting` in `semantics.ts`, so its chip drops the faint ring for a 2px dashed edge in the ink colour (`--ring-w-2`, `currentColor`) and darker words. Beside a filled chip or the faint ring of "Off" and "Archived" it is plain at 375px. Change it there, never per page. The top rail's answer mark says "Not answered yet", so the word has a subject.
- `StatusMark` and `TrainingChip` now render it (their props are unchanged). "Learning" is `state-learning`: a half circle in the learning hue (purple, the same as `learning` and `stage-learning`), one answer everywhere and never amber, since learning is not a warning. `Badge` is for
  categories and counts (a job, a service, a tag), `StatusChip` for state, `StatusLamp` for live
  and next.

### Empty and zero states

- `EmptyState`: `kind? first|filtered|done|nobody` and `variant? card|line|end`, `onclear?`.
  `first` (nothing yet: title, one line, ONE action), `filtered` (default title, "Clear filters"),
  `done` (all caught up: a tick, no button), `nobody` (nothing here and nothing for this reader
  to do: no button). `line` is one grey line inside a card that has other content; `end` closes a
  list ("That is everything coming up").
- A number that is not known yet is never 0: `StatTile pending` and `KpiStrip` items with
  `pending` draw a dash with words for a screen reader. `zeroReason` / `zeroSentence` (`zero.ts`)
  word a real zero.

### Bulk selection (`DataTable selectable`, `BulkBar`)

- `DataTable selectable` with `bind:selected` (row keys). From 720px a checkbox column
  (Shift-click ticks a range); on a phone a "Select" button enters select mode, each row gets a
  44px tick target, and "Done" leaves. Escape clears.
- `BulkBar`: `count`, `noun`, `nouns?`, `actions: Action[]` (two show, the rest go under More),
  `onclear`, `total?` + `onselectall?`. It replaces the `ActionBar` while anything is selected
  (the shared `bulk` flag, `bulk.svelte.ts`: only `BulkBar` writes it). A grid that selects
  reuses `BulkBar`.
- A bulk action that cannot be undone goes through `ConfirmSheet` with the count in its title.

### Toasts, busy buttons, skeletons

- An Undo toast stays at least 8 seconds (`TOAST_UNDO_DURATION`), others 5. On a phone toasts sit
  above the tab bar, a live strip and a docked bar (`--above-bar`).
- `Button busyLabel` (and `Action.busyLabel`): after 300ms of `busy` the label becomes a short
  verb ("Saving"); the width does not change.
- `Skeleton variant="rows"` for a list that loads slowly.

### Settings (`SettingsGroup`, `SettingRow`)

- `SettingRow` adds `value?` (the current choice, shown at the right), `href?` (the row opens a
  page or sheet: chevron), `saved?` (a quiet "Saved" beside the control, no toast for a switch),
  `consequence?` (one line under the control saying what the change does to other people) and
  `tag?` (a small chip by the title, "Sends to phones").
- `SettingsGroup dim`: a master switch is off, so the rows under the first are dimmed and inert,
  with "Turn this on to change these" under the master row.
- 2026-12-05 (polish campaign): `SettingRow` also takes `reach` (draws the `tag` as a
  far-reaching mark, warm with the `external` icon), `state` plus `stateTone` (`on`, `off`,
  `wait`: a dot and a word before the control, for a thing set somewhere else); `consequence`
  now sits under the hint. `SettingsGroup pad="bare"` drops the panel when its children are
  cards. `SettingsPage` (`sections`, `label`, children) is the settings layout: a sticky,
  scroll-following section list from 1024px beside one `--measure-wide` column. `ChoiceRows`
  (`choices: { value, label, hint? }[]`, `value`, `legend`, `onpick`) is one choice of a few as
  radio rows, arrow keys to move. `Sheet note` is a quiet live line in the footer, left of the
  buttons ("Changed: Email."). `FieldGroup`'s rule runs clear of its title. `FieldRow` puts
  two short fields on one line when there is room. `StaleNote` (`title`, `action`, `onuse`,
  children) is the note beside a field that changed under the form. A two-line table cell uses
  the global classes `cell-main` and `cell-sub` (`app.css`), never page CSS.

- Second pass (2026-12-05): on a phone a `DataTable` row with its own button keeps the title
  line for the name and that button; the `status` chip leads the muted line instead (no button
  stranded mid-card at 320px). A filter `Chip` rests on the same hairline ring as a secondary
  button and takes its job colour and semi weight only when chosen. `PageHeader` draws the dot
  before the lede only when a status or a badge really precedes it. Page rules that follow from
  the review: a header holds the primary and at most ONE secondary button (the rest go in a
  `Menu`, or the status and lede get squeezed), and a page never stacks tabs, a chip strip of
  views and a `Segmented` on top of each other: two levels at most.

### Controls (2026-12-05)

One key for every pressable thing, set by tokens in `app.css` so the public look keeps its own:
`--btn-w` (label weight: semi in the hub, bold on public pages), `--btn2-ink`, `--btn2-ring`
and `--btn2-ring-hover` (a secondary button and a `Menu` trigger: ink words on the surface with
a 1px `--ln2` ring in the hub, never blue outlined), `--ctl-drop` (the 1px lift under inputs,
secondary buttons and the switch knob), `--btn-light` (the top light on a primary) and `--chev`
(the one select chevron: `select.input` draws it, never the browser's own arrow). Inputs focus
with a 2px `--acc` outline on the border. A `Switch` is a filled track (`--ctl` off, `--btn`
on) with its word, "On" or "Off", before it. One primary per view; `quiet` for the third action
in a bar (Preview); beside a primary only `secondary` or `quiet` ("Cards and section labels"). The gallery (`/dev/kit`) wears the hub look.

### Cards and section labels (the calmer hub, 2026-12-15, step 1c)

Plan of record `docs/CALMER-HUB-TAKE.md` ("What the plan missed" 1, the quiet pass). It overrides
the older tile, tint and weight rules above wherever they disagree. Components and tokens only; a
page changes with them.

- **A section is a small grey caps label.** `SectionHeader`, a headed `Card`'s header and a
  `SettingsGroup`'s title are `--t-xs`, semi, `--track-caps`, uppercase, `--ink3`, with an optional
  count after it: plain grey words (`--t-sm`, regular, not in caps), never a pill. `display`
  (public pages) keeps its big heading. The page's own title is the one large thing.
- **No tinted icon tile in a header or row.** `Card`, `RowsCard` and `SettingsGroup` take `tile`
  (default off) for the few dashboards that want it. `ListRow sem` shows a plain icon; `IconTile`
  is plain unless it is a job, status or `tinted` (see "Icons and semantics").
- **Rows:** a plain icon or none, a regular-weight title, one grey line, a chevron. Two weights in
  a list: regular, and semi for the selected row only. Dividers are hairlines.
- **Flat cards.** A card is the surface with one hairline. `tone="tint"` and `tone="sky"` are the
  plain surface in the hub look (no tinted cards); `tone="warn"` keeps amber for "needed". A lifted
  card is a firmer hairline (`--ln2`), no drop. Link cards do not hop on hover (`--lift` 0px in the
  hub look); the fill steps to `--sf2`.
- **Buttons:** ONE solid `primary` per region. `secondary` is the outline, `quiet` is plain grey
  text (hover fill), `danger` is an outline in red words, never a solid fill. Primary has no
  inner highlight or drop.
- **Counts:** a `Chip` count is plain grey figures inside the chip; a neutral `Badge` is plain grey
  words with no pill; an alert is a dot (`Badge dot`), and only chat keeps an unread number. One
  count per region.
- **Checkbox:** the `Field` box is 24px (1.5rem, grows with Large text), so it passes target size
  on its own; the exception file no longer lists it.
- Not changed here (owned elsewhere): the frame, `CueTile` and the console, live run, booth looks.

### Clamped words (`ui/Clamp`) and a toast's follow-on link

- `Clamp` (`lines`, `wideLines?`, children): long words cut to a number of LINES (`-webkit-line-clamp`, never a pixel height, so Large and Compact text cut in the same place), with "Read more" that expands in place (`aria-expanded`, then "Show less"). `wideLines` applies from 1024px. The button exists only when the words really overflow (measured, re-measured on resize), so a short body never shows it. Team news bodies use 4 phone and 12 wide; a thanks note uses 2. The caller draws its own children (a parsed body or plain text, never `{@html}`). Imported by path.
- `toast.show({ message, link: { label, onclick } })`: one plain follow-on action beside the words ("Choose which"), closing the toast; it is not an Undo and does not lengthen the toast.

### Reading size

`--t-read` (18px, 19px from 1024px; 20 and 21px Large; 16px Compact) with `--lh-read` (1.6; 1.55
Compact) is for long reading only (guides, lessons, the planner's words), never interface text.

## Icons and semantics (2026-11-29)

One map, `src/lib/semantics.ts`: key to icon, hue and word, so a thing looks the same wherever it
appears. Destinations, card types, "Needs you" rows (`need-*`), For you kinds (`fy-*`), board
stages (`stage-*`), jobs (`job-*`), system lamps (`lamp-*`), states and headline numbers all have
entries. An icon and its hue always sit beside a word. `state-check` ("To check", neutral) marks something worth a second look, such as a rota pick that is away or not trained yet.

- **Quiet by default** (2026-12-15, the calmer hub): `IconTile` draws a plain grey icon in its
  box. The tinted square stays for jobs (`job-*`, the six job hues), status (`ok`, `warn`) and
  where a caller passes `tinted`; a card, row or settings group asks with `tile`. Colour is for
  status and job, always beside its word; the tinted tile is otherwise navigation only.
- **Read it through components:** `ui/IconTile` (`sem`), `Card sem` (with `tile`), `ListRow sem`, `KpiStrip`
  items' `sem`, a board stage's `sem`, `PageHeader` (its page's entry, automatically, from 480px),
  `Tabs` (each tab's page), `Sidebar`, the tab bar and More sheet, `JobCell`, `EmptyState`.
- **Add an entry:** a line in `SEMANTICS` (and in `PATHS` for a new page). A new drawing is a line
  of path data in `src/lib/icon-paths.ts`, 24px grid, round stroke, no fill, no emoji.
  `semantics.spec.ts` fails on a missing drawing, hue or page. An unmapped key shows a plain
  slate "info" tile.
- **Don't** pick a hue or an icon in a page; don't use `ok` or `warn` for decoration.
- **Waiting is neutral** (M23, 2026-12-03): a thing that is only waiting on a person ("Draft to
  check", "Needs a release", "Needs a day", "Needs a buddy", "Needs details", "Not yet") is a
  neutral `state-*` key with its own glyph, never amber. Amber is for a real risk: "Unsaved
  changes" (`docState`), "Changes not published", a gap on a Sunday (`state-needed`, open slots).
  `semantics.spec.ts` holds the waiting keys to neutral.
- **One state, one drawing** (M24): a state is a `StatusChip` (glyph and word) everywhere, never a
  `Badge` with a dot or a bare chip. Content documents map through `CONTENT_STATE` (live, changes,
  draft, archived, sheet).

## Dashboard grid and card header

`.dash` is a 12-column grid with `--gutter` gaps and rows that stretch, so cards side by side are
the same height (push a footer down with `margin-top: auto`). On the four dashboards its cards
build in once a session ("Dashboards build in" under Motion). Each child spans columns: `s-3`...`s-12`
from 1280px (`s-3` KPI tiles, `s-4`/`s-5` side cards, `s-7`/`s-8` charts), `m-6` or `m-12` from 640 to
1279px, `p-6` on phones (two KPI tiles side by side; the rest full width). No class spans all 12.
`.dash-col` stacks cards in one cell (the last grows to the row's height). `s-first` lifts a card
without controls to the top from 1280px only, so phones keep the source order.

**Coordinator overview** (`/admin`, "Needs you", rebuilt 2026-12-14, calmer hub step 3, docs/CALMER-HUB-TAKE.md
decisions 5 and 6). The page is the queue and nothing else: a `PageHeader` titled "Needs you" with one
line under it ("6 things. Sun, Dec 20: every job filled, 21 of 23 said yes", `sundayCover` words, put-off
rows not counted), `NeedsYou` (bare: no card heading, the header says it), and one quiet line at the foot
linking to Insights. One row per piece of work (a person who can't make it, an offer, an ask to learn
a job, a swap, an open job on the next Sunday, a fault, an enquiry...), most urgent first, under Today,
This Sunday and Later; people who are waiting come before checks. Each row ends in ONE plain word that says
what it asks (`rowAction`: Fill, Answer, Approve, Open). **Phone**: a plain list (three rows a group, then
"Show n more"); a row opens its decision in one sheet; "Catch up" walks the list. **From 1024px**: the list
on the left and the open decision in a pane on the right, the first row open, Up and Down moving through the
list, "3 of 11" in the pane's foot. Nothing waiting is one calm line, "All clear". **Remind me later**
(`SnoozeBar`, under the open decision in the sheet and the pane): Tomorrow, In three days, Next week, never a
date picker; a choice that would land past the day the row is about is capped to that day, and a row about
today cannot be put off (`snoozeOptions`, `queue-snooze.ts`). It is stored per leader in `queue_snoozes`
(migration 0233) so another leader still sees the row; the row returns by itself on its day (and is never
hidden on or after its own date, `hiddenNow`); a toast says "Back in your list Thu, Dec 17" with Undo. The
sidebar's and phone bar's Needs you count leaves out the viewer's snoozed rows. The **Snoozed** filter
(a line at the foot of the list, "Snoozed: 2 things", Show) lists them each with "Bring back"; it is named
Snoozed, not Later, because Later is already a group. Someone who leads two or more teams still gets the
"All teams" chip row. Pattern picks (patterns only): Planning Center's Tasks and Notifications lists (rows
with one verb, the decision in a pane), Plain's support inbox, incident.io's task rows.

**Where each old card went** (nothing was deleted, 2026-12-14): the four numbers (open slots, people on the
rota, signed in, trained) are on the pages their cells always linked to (Schedule, People, Rota health,
Training); the Coverage line stays as the line under the title and a row appears for anything short; the four
lamps: sync is a Needs you row while it is a problem, coverage is the line under the title, confirmations is
"Who has confirmed" on Rota health, backup is on Logs (Insights); Later
Sundays is the open jobs on the Schedule (`/my/rota?edit=1`), and the next ones are still Needs you rows;
"Sign someone off" is the sign-off row in the queue and the Training page; "Here at the booth" and "Who has
confirmed" are at the top of Rota health (Insights); "Served last Sunday" and "Thank the team" are on Recap;
Recent changes are Logs (Insights); the first-week widget is at the top of "All leader pages"
(`/admin/all`); the prayer band is on home (`/my`); "Copy join link" is on People and Enquiries.

**First-week widget** (`CoordinatorWeekCard`, pattern from Monarch's "Getting started"): a
slim card at the top of "All leader pages" (`/admin/all`, moved there 2026-12-14), always folded: the next step not done with its one
action, a thin meter and "Show all 6 steps"; open, one column with the next step marked. "Not now"
hides it for good.

- **Card header** (`Card title=...`): one row over a hairline, at least 52px: the title (20px,
  bold), an inline figure ("6 open"; `figureTone` colours it, the words still say it), and on the
  right a `link` ("View all") or an `action` snippet that never drops under the title. `pad="md"`
  for charts and text, `flush` for lists, `line` for a card with nothing yet (header, one sentence).
- **KPI strip** (`KpiStrip`): the headline numbers as one card split by hairlines; a cell with
  `href` is the whole link. One per row under 480px, two across to 900px, then one row. Dots
  (`kpiDot`, also `StatTile`): only `warn`/`bad`, always amber ("worth a look"); never green or red.
- **Status beside a bar:** a chip next to the count (`ProgressBar status`: "Full", "1 open").
- **One lead per dashboard:** on `/admin` "Needs attention": the person and the reason as row
  text, ONE `sm` action each ("Ask Taylor", the rest in a `Menu` "Other people"); only the soonest
  gap's action is primary. Nothing to do: one line. Say a thing once.
- **Up next:** the first step not done is highlighted (`ListRow current`); done ones stay quiet.

## Charts

Hand-made, no chart library (`BarChart`, `AreaChart`, `Meter`, `ProgressBar`, `DumbbellChart`,
`RunStrip`). One chart per question: two charts of the same weeks are one chart.

- **Write the numbers on the chart.** Every bar carries its value; the area chart writes the
  current and the lowest point. Zero draws nothing (just its number).
- **One colour per meaning, always labelled.** Filled is solid `--sky`, still open is `--warn`
  hatched and stacked on top with a key, jobs use their job colour; the current point is darker.
  A `BarChart` item may carry `parts` (named segments, bottom first) and its own `color`; a segment
  writes its number inside only when it is not the whole bar (say each number once).
- A `BarChart` item with no number takes `said` ("none yet"): the table and the bar's own words say it, never 0.
- **Line and area charts sit on the card (2026-11-30).** `AreaChart` has no well: gridlines in `--grid`
  on the card surface, a thin line, and a vertical gradient fill (12% of the line colour at the top to
  0 at the baseline); the current and lowest values stay written on their points. `BarChart` matches
  it (no well either: plain card surface and `--grid` gridlines). `DumbbellChart` never draws red: over the line is `--warn` amber beside its words.
- **The zero rule (2026-12-01).** Zero is never drawn as data. A `ProgressBar` or `SegMeter` at zero
  draws no track and shows words instead (`zero` prop, default "Not started, 5 to go" or "None yet, 4
  to go"); a `Meter` or `Ring` at zero shows its count in a thin dotted outline with no track or arc.
  A `BarChart` or `AreaChart` with fewer than two non-zero points shows a sentence (`empty` prop; one
  point reads as that point in words), and the screen-reader table stays. The
  logic is `ui/zero.ts`, tested in `ui/zero.spec.ts`.
- **Text stays HTML** (crisp at any width); screen readers get a table (`caption`, one row per
  item) and the drawing is hidden. Bars grow over `--dur-3`, 30ms apart; none under reduced motion.

## All content and its editors (2026-12-11)

All content (`/admin/content`) and the editors under it are one screen, not a page per editor
(Nathan, 2026-12-11: the leader pages were to be condensed). `content/+layout.server.ts` loads All
content's rows once (the registry filtered by capability, `contentGroups`, `contentTotal`), the list
page draws them, and `content/+layout.svelte` wraps every editor that is a row of that list in
`ui/ListPane` with those rows beside it (each row's group as its meta, its state as the chip), so a
leader hops from Glossary terms to Church staff without going back; under 60rem of content width it is
the Previous / Next bar. Only rows under `/admin/content/` are in the pane (a row that opens Pictures
or Guides would leave it behind). An editor whose own records already sit in a pane (the brand kit, a
job's words, a training or social list) keeps that pane instead: two panes would squeeze the form. A
page no row points to (the retired daily verse) is drawn alone. The editors keep their addresses and
their own back link to All content, so the pane has no "All content" link of its own. The leaders'
index (`adminIndex`) leaves the editors out. A new editor under `/admin/content` gets the pane by
itself once it has a registry line ("How to add a new editable thing").

## Which team a page is for (2026-12-11)

AV and Creative each have their own Overview, Sundays, People, Enquiries, Emails and Rota health, and
the band desk is Worship's. For someone in two or more workspaces (`workspaceTeams`) `AdminHeader`
passes `team` to `PageHeader`, which draws the team's name on its own line over the title (the
`workspace-*` key as a `StatusChip` `text`: the team's icon, colour and word), and the browser tab
says it too ("Schedule · AV Team Lead"). The team is `pageTeam` (`admin-nav.ts`): a page on one
desk (`teams` with one entry) or in a destination led from one workspace (`space: 'worship'`). A
hub-wide page (Content, Roles, Insights) and an address it does not know have none. Someone on one
team sees no line: there is nothing to tell apart. On a phone the top rail also names the team you
are inside ("Top rail").

## List pane (2026-12-02)

**List pane** (`ui/ListPane`): when a coordinator opens one record from a list (a person, a job's
wording, a training-links list, a picture), the list they came from stays on the left so they can
hop to the next one without going back (pattern taken from Sanity's Structure panes, the record
beside its list in Revolut, and Fey's outlined current row; the look is the hub's own). It is a
list of RECORDS, never of pages: destinations stay in the sidebar and the tabs ("One navigation").

- **Where:** a `+layout.svelte` in the record's folder (`people/[name]`, `content/jobs/[key]`,
  `content/links/[list]`, `media/[id]`) wraps the page in `<ListPane>`; its `+layout.server.ts`
  loads the rows, calls `requireCan` itself and never reads `params`, so moving between records
  does not run it again. Saving a record re-runs it (form actions invalidate every load).
- **Width:** a container query, so Large text and the sidebar count: from 60rem of content width
  (about 1280px at Standard text) a 17rem column (20rem from 110rem, very wide screens), sticky
  under the rail and scrolling by itself. Narrower (laptops, tablets, phones) the record is drawn
  alone with a slim Previous / Next bar over it ("‹ Pat · 2 of 10 · Jordan ›", worded for screen
  readers with `noun`). Nothing scrolls sideways at 320px. Editors keep their full width there.
- **Stepping:** J and K open the next and previous record at every width (never while typing, with
  a modifier held or a dialog open). Previous and next follow the pane's filter and search.
- **Rows:** title (two lines at most), an optional one-line `meta`, an optional chip in words
  (beside the title, or under it when the row has a picture), an optional decorative `thumb`. The
  row on screen has `aria-current="page"`, the `--youbg` wash and a `--sky` edge, and is kept in
  view inside the pane, never by scrolling the page. Arrows, Home and End move between rows. More
  than eight rows gets a "Find" box. `all` links to the whole list as its own page ("Table", "Grid").
- **At a glance:** a row may lead with a `face` (the person's `Avatar`) or a `job` (its icon tile),
  and carry a `strip`: one small segment per job in the job's colour, solid when trained, half when
  learning, an outline when not yet. The strip is decorative (`aria-hidden`); the same facts are in
  the row's words (`meta`) and a hidden sentence, so colour never stands alone. One worded chip
  says what needs a coordinator, amber at most, never red ("Sign off Camera", "Not signed in
  yet"). `filters` adds chips over the list ("All" first, a count on each) that match the
  rows' `tags`. `layout="grid"` draws pictures as two-column tiles.
- **People** rows: face, strip, "Trained on 3, learning 1 · on Sunday", the needs-you chip; filters
  Needs you and On Sunday. Nothing about under 18s ever goes in the pane. **Pictures**: tiles,
  filters Needs details and Not public, and the editor's "Save and next" opens the next picture
  still needing details after a good save. **Job wording**: each job's icon tile.
- **Person page Overview** adds a Jobs card (every job, steps done, a `TrainingChip`) and Next
  Sundays (three). Overview is an `AutoGrid` (20rem columns): one on a phone, two, then three side
  by side on very wide screens, with no page CSS.
- **Where not:** dashboards and grids (Today, Schedule, Insights) keep the width; stage boards and
  the inbox already put the record beside the list in a `DetailPanel`; focused writing (guides,
  public pages) keeps its calm screen. Moving from one person to the next shows no Skeleton.
- Tested in `list-pane.spec.ts`.

## Page aside and interactive charts (2026-11-29)

**Page aside** (`ui/PageAside`): a sticky right column of info and actions for THIS page only, on
pages that keep a reading measure. It never links to a destination (the sidebar and phone bar are
the one navigation) and never moves an action that exists nowhere else on the page. Use it as
`<PageAside label="...">` with the page as children and an `{#snippet aside()}`. From 62rem of
page width (a container query, so a guide beside its tree folds sooner; `compact` is 54rem and
17rem wide) it is a 20rem column under the rail (`--rail-top`) that goes down the page with the
reader (the column stretches to the page's full height so its cards have room to stick; keep
`align-self: stretch` on `.side`), scrolling by itself when taller than the window; narrower it is a plain block after the page (`first` puts it before) and nothing
is hidden. `measure="46rem"` keeps the page text to a reading line and makes it a document page
(2026-12-02, Nathan: "it should feel like using Confluence or Notion or Obsidian"): the text column
is centred on the window (2026-12-03: the screen, not the panel, which sits right of the sidebar)
and the aside is pinned to the panel's right edge. The page measures how far its own middle is
from the window's (`--screen-shift`, set by `screenShift` in `src/lib/screen-centre.ts`) and the left track takes that off; the right track never drops
under the aside's width, so on a tighter panel the text slides left before anything squeezes,
and it never goes left of the panel. Pages without a measure keep the text filling the width
beside the aside. Guides do the same inside their column, so a guide reads tree left, text
centred on the screen where there is room, aside right. A block that only makes sense
beside the page takes `class="pa-beside-only"`; the same action in the page header takes
`pa-folded-only` (so an action is on screen once, never twice). When shown, a beside-only
block is `display: revert` (plain block), so its own grid or flex gap does not apply: space its
children with margins (This Sunday's `.blk.pa-beside-only`). An aside with nothing left while
folded drops its landmark. At most three cards in one aside (2026-12-01): actions share one card, and a share link is a button that opens the share `Sheet`, never a raw URL. Cards never shrink to fit (`.in > *` is `flex: 0 0 auto`): when the aside is taller than the window the column scrolls as a whole, so no card clips its own content. Words and numbers come from `src/lib/page-aside.ts` (contents from
the parsed headings, path needs, checklist ring, lesson progress), tested in `page-aside.spec.ts`.
Used on: guides (actions, "On this page" once the tree has stopped listing it, "Did this guide
help?"), course lessons (ring, next lesson or quiz, contents), This Sunday (your part, checklist
ring, order, "I can't make it", who is beside you), job paths (steps left in words, the Training tab level, next step, who signs off). The coordinator person page is a record with tabs, not an aside (see "Record pages").
Editors keep their own frame.

**Dashboards and lists do not get an aside**; they use the width: My Sundays is two columns from
1024px (`.my` in `my/+page.svelte`, `1.35fr` and `minmax(20rem, 1fr)`: ticket and next Sundays
left; the "Get set up" checklist on top, then cover asks, open jobs, fixes and Your path right;
phones keep the one-column order by `order`), Today fills its row (`s-7` coverage next to
`s-5`, training `s-9` with sign-ins `s-3`).

**Charts for volunteers and coordinators** (all hand-made, tokens only):

- `ui/Ring`: a small "x of y" ring (sweeps in over `--dur-3`, none under reduced motion), the
  words in the middle and an "x of y" for screen readers; `Meter` stays the large one. Rings per job
  path and per course on the Academy home, the current path and the checklist.
- **Your year** is a `BarChart` by month of your own Sundays split by the job you did (job colours,
  a Sunday counts once under its first job; still ahead hatched), a key with the numbers, then the
  strip. Shaping: `chart-data.ts` (`yearByMonth`); `YearDay.job` comes from the same rows.
- **Coverage strip** (`admin/CoverageStrip`, Today): one cell per Sunday of the next eight, "4/6",
  "Full" or "2 open", a bar that fills with stripes on the open part; each cell links to that Sunday
  on the Schedule. It replaced the filled-and-open bar chart (two charts of the same weeks are one
  chart). A "confirmed so far" ring sits in "Who has confirmed".
- **Path track** (`training/PathTrack`) over `PathSteps interactive`: a node per step (tick for
  done, ring for next, a number and a word, never colour alone); a node opens its step and moves
  focus there; each step folds to its title (a native `details`, so it works without script).
- **Every `BarChart`** now has hover, focus and tap details: each bar is a focusable image whose
  label is the exact numbers in words, mirrored in a line under the chart; the table stays as a
  text version. The Report already has its own 30 days, 90 days and 1 year switch and rota health
  its year switch; no new range switch was added to the other charts.

## Console feel (2026-11-29)

The console pages (the live run, the booth screens, the cue grid) should feel live, like a
broadcast control room: stations with lamps, numbers that settle, a press that answers. The frame
around everyday pages is quiet and light instead ("Frame", 2026-12-14). It must stay calm and legible for
volunteers aged 14 to 50 on a phone during a service. **It is an original look, built from the
hub's own dark chrome, job colours, type and motion. It is not a copy of any film or TV interface** (no
borrowed shapes, colours, typography or sounds, and nothing named after one); if a pattern starts to
look like someone else's design, change it.

References looked at (patterns only, never a clone): Details (`details.so/inspo`) and Mobbin
dashboards and status pages for lamp-plus-label readouts, run-of-show timelines and segmented gauges;
a broadcast switcher's tally idea (already the Live and Next lamp); Monarch's summary band for numbers.

**The pieces** (`src/lib/console.ts` is the pure maths, tested in `console.spec.ts`):

- **Bridge view (`/my/this-sunday`).** One `ServiceBoard` per service (a header bar with time, room and a "said I'll be there" gauge, then `CueTile` stations of equal height), a slim `RunTimeline compact` strip, one inspector (your part, also this week, the worship documents) and a "Schedule of service" strip. Detail: "Cue grid and station tiles". The usual-order page marks no "current item": its data has no times, and we never invent one. **Special services** (2026-12-03, `#lib/special-day.ts`): when every row that day is special, a "Special service" line (with the weekday when it is not a Sunday) sits over the boards, the heading names the day ("Saturday's team"), the boards keep their own size (`.boards.compact`, up to 26rem each, never stretched to the window), the time line hides when the note already carries a time, and off a Sunday the Schedule strip is left out and the inspector labels the order and documents with the Sunday they belong to ("For Sunday, December 6").
- **A special service first (2026-12-03).** When every service on the next day is special (a Saturday concert) and a usual Sunday follows within a week (`regularDayAfter`), the special-service line on `/my/this-sunday` carries one large primary button, "Go to Sunday's team, <date>" (full width under 640px), to `/my/this-sunday?day=sunday`. That view shows the Sunday and a quiet "A special service comes first" line with a link back.
- **Lamp.** A small shape, a word and, where it has one, a number. States: Confirmed (`--ok`), Needed
  (`--warn`, amber), Not yet (neutral ring: a blank answer is not a no, never red). Red and green stay
  with `StatusLamp` and the service clock. Only a live thing pulses, once every `--lamp-pulse` (2.4s)
  and gently: the Live lamp in the rail. Nothing else loops.
- **Live lamp (`ServiceClock`, top rail).** Its spoken words are visually hidden text inside the
  link, never an `aria-label` (2026-12-06: a label beside the ticking readout failed "label in
  name"). Drawn only while a service is live (`runClock`, or a live run): "Live" with the time in
  or the run's item. No countdown, no call time, no "Pack down" (2026-12-14). Screen readers hear
  the minute, never the seconds.
- **Readout numeral.** `.readout` in `src/app.css`: the hub's own sans with tabular, lining figures,
  for times, counts and percentages, so digits never jiggle. `countUp` (`#lib/motion.js`) counts a
  whole number up once on first view over `--dur-count` (520ms: the one motion allowed past 250ms,
  because it is data) and leaves the real text; used by `Ring`, `StatTile`, `KpiStrip` and the
  systems strip. Reduced motion: no count.
- **Gauge.** `SegMeter thin`: one segment per step in the job's colour, the words always beside it.
  Ticking a checklist step fills a segment (and ticks with a short `haptic`); the last step
  ripples the ticks and settles the "All done" badge (`StationReady`, see "Finishing a checklist").
- **Press.** Every `.btn`, linked `.row`, `.tab` and `.sweep` gets a soft highlight sweep in
  `--sweep-c` (sky unless the element sets a job colour) over `--dur-sweep` (220ms), on top of the
  existing `scale(0.97)` press. Transform and opacity only. Pages already slide and settle between
  routes (View Transitions); station panels settle in with a 40ms stagger.
- **Systems strip (`/admin`, `SystemsStrip`, `systemLamps`).** The rota (Up to date, Offline or No rota, with when it last changed), the next Sunday's coverage,
  confirmations and the daily backup as four labelled lamps with their number (and a thin gauge for
  counts), from data the page loads. The backup lamp says "Saved", "Failed", "Overdue", "None yet" or
  "Check" (files missing), with when the last good one ran. Amber is "worth a look", never red.
- **Rank (`RankRail`, `pathRank`).** Shadowing, Training, Trained on the job path, in the Training
  tab's own words, with the stage you are at named ("You are here"). A step you tick, or a sign-off
  that lifts your level, gives the stage a short earned moment and a line saying so. Your own
  place only: no leaderboard, no comparison.
- **Interface sounds (`SoundChoice`, `src/lib/sound.ts`).** Off by default. A switch in the person's
  menu beside Appearance and Text size, stored the same way (a readable `sound` cookie, per device).
  Three short sine tones made with Web Audio (tick, confirm, ready): no audio files, nothing that
  imitates any film or TV sound. Played only after a tap, on a ticked step, an "I'll be there", a
  finished station, a step done on a path.
- **Haptics.** `haptic('tap' | 'done')` where `navigator.vibrate` exists, never under reduced motion.
- **Live updates.** The team layout already follows the realtime room (`LiveRota`): a Sheet change that
  fills a slot re-runs the loads, so the gap closes and the lamp glows without a refresh. "I'll be there"
  is D1 only and the sidecar carries no event for it, so a confirmation shows on the next load or
  visit. Lighting a station the moment someone confirms needs a small new broadcast (the confirm action
  telling the room `{type:"confirmed", id}` and the layout invalidating on it); not built here.
  The realtime Worker, the Sheet and D1 writes are unchanged.

**Do.** Pair every lamp and colour with a word. Keep numbers in `.readout`. Let only live things pulse.
Use job colours from the tokens. Gate every animation on `prefers-reduced-motion` (fades or nothing).
Keep 16px body and 13px as the smallest; use the density tokens so Large text works.

**Don't.** Copy anyone's panel shapes, colours, fonts or sounds. Use red or green for anything but
state and the status lamps. Loop an animation that is not a live lamp. Put a person's numbers beside
anyone else's. Import GSAP into the signed-in areas. Play a sound without the person turning it on.

## Live and next

`src/lib/service-status.ts` decides every lamp from the church clock (America/New_York) and the
service times, never from the stream: **Live** from a service's start until 75 minutes later, that
Sunday only; **Next** earlier the same Sunday ("in 38 min"); **Off air** everywhere else. Watch
(`OnAir.svelte`) and the My Sundays countdown tick every 30 seconds. While your service is Live the
`/my` lead swaps the answer buttons for "Open the checklist" and "Something's wrong?"; once your
last service that day is over (`servicesOver`), "Thanks for serving today" sits over the next
Sunday's ticket. The sync badge ("Up to date") never says "Live".

Guides at 1200 to 1439px (console pass): the guide tree starts folded behind "Show the guide list" so the page aside sits beside the article; the choice is kept (`cv-wiki-tree-hidden`: `1` hidden, `0` kept open). From 1440px the tree and the aside show together as before.

## The usual order (This Sunday)

`/my/this-sunday/order`: a cue grid, see "Cue grid and station tiles". The usual order per service (the published `order` document, else the code template; edited at `/admin/content/order`, with "Edit the usual order" in the header for people who may), never this week's order, said once in the inspector and the "About this order" disclosure (the status adds "Still being checked" until the usual-order mark is ticked in Hub settings, `settings.checked.order`). When the planner's Word or PDF order has come in, its headings replace the template (`cuesFor`, `#lib/worship.ts`); never invent an item. `WorshipDocs.svelte` lists one row per file (`bare` inside a panel); none yet reads "Usually here by Wednesday evening", never a warning. Opens are counted, never who.

### The planner's document (2026-12-02)

The planner's own document is always on the order page; the run of service read from it is an extra, never the gate. The view switch is Grid, List and, whenever a file exists for that service, **Document** (`team/PlannerDocs.svelte`).

- One headed `Card` per document. From 60rem of width the order of worship is on the left (it is the long one) and the other files stack on the right, a liturgy first and the blocking chart under it; one column below that, and one document alone keeps a 56rem measure. The title is the kind only; the file name, when it came and the open or download link sit in the card foot, so the header never squeezes in Large text.
- **A page to read, not a dump of lines** (2026-12-02). `docShape` (`src/lib/doc-blocks.ts`) shapes the stored text and `team/DocText.svelte` draws it, never `{@html}`, nothing reworded, reordered or left out:
  - The plain lines before the first heading are the **title block** (only for a whole document, `lead`): a `--sf2` panel with an accent left edge, the first line as a small capitals eyebrow, the second at `--t-lg` 700, the rest in `--ink2`.
  - A line in capitals starts a **section**: a hairline above it, the item kind's icon on a tinted square in `--k-<kind>` (`kindOf`, the run sheet's Music, Reading, Sermon, Spoken), the heading in small capitals, what is sung or said beside it in ink, who leads it at the right in `--ink2` (under it below 26rem). The section's body is set in under the icon so the headings make a column to scan. A trailing dash or colon on the heading is dropped.
  - Lines between gaps are a **stanza**, a gap between stanzas, a wrapped line hanging under its first word. A line a PDF wrapped mid-sentence (no closing punctuation, the next line in lower case) is joined to it again. "Leader:", "All:" or a reader's name before a colon is the **speaker**, in bold ink.
  - A lone page number is a dashed **page break** with the number in the middle. A line whose pieces sat a wide gap apart and is not a heading keeps the three fixed columns.
  - A Word table is a **`team/DocTable.svelte`**, also used for the blocking chart under the grid and list: the first row as small capitals column names, columns empty in every row below dropped (the chart's unused Camera and Audio), the first cell in ink 650 with the item kind's icon when the first column is "What", the second (who) in ink, the rest in `--ink2`, a faint dash for a blank cell, no mid-word breaks. Under 38rem of its own width (a phone, the right-hand column on a laptop) each row is a block: the name with its icon, then each filled cell under its column's name.
- A file with no words (a scan) is the PDF in a frame (`object`, 80vh at most) with "Open the PDF" under it; a Word file with no words is a download.
- No run of service read but a file is there: the page opens on Document and a note says Grid and List show the usual order. A run read with lines left out: a note says how many and offers "Read the full document". A live run always shows the grid. Only Grid and List are remembered as the view.
- **Read by AI, check it** (2026-12-02): when the run of service came from the AI fallback (`week[service].byAi`), the note above the grid leads with a small pill, icon, hue and words from `sem('read-by-ai')` (alert icon, `warn` hue, never red and never colour alone), then one plain sentence saying a computer picked the items out and to check them against the document, and "Read the full document" becomes a secondary button. The same words, "items read by AI, check them", are in the Details column on `/admin/worship`. The switch is one headed `Card` at the foot of `/admin/worship` (`team/WorshipAiCard.svelte`, admins only): the search switches' `AiMark` (On, Waiting for setup, Off), the day's count, what is sent where in one paragraph, one button.
- **Worship documents page** (polish, 2026-12-05): "Add a file" is the header's one primary (docked on a phone) and "Read every file again" sits in its More menu; the status line is a count ("3 files from the last five weeks."). With nothing in yet the empty state is a card that says the email is collected by itself and repeats Add a file. Table columns carry least widths so a file name or a date never breaks mid-word. The **AI reader card** (`team/WorshipAiCard.svelte`) is built as the sibling of the Planning Center card below: the `AiMark` word, three plain facts with an icon each (the usual reader goes first, what is sent where, when it runs), then what it needs as rows (the Workers AI binding as a Set or Not yet chip, and a real `Switch` "Use the AI reader" with what flipping it does). No "Switch on" button and no long paragraph.
- **Planning Center card** (2026-12-04, `team/PlanningCenterCard.svelte`, admins only, under the AI reader card on `/admin/worship`): a setup card, patterns taken from several integration screens (an in-card "how it works" box, a dot-and-word connection state, a short getting-started checklist, settings dimmed until connected), never a copy of one. Top to bottom: a `StatusChip` (On, Waiting for the token, Off) and "Last read"; three plain facts with an icon each (what is read, who wins, when it reads); the three things it needs as aligned checklist rows (the token, the `Switch`, the optional webhook), each a chip or the switch in a fixed column beside a name and one quiet line; a problem in plain words beside a `state-check` chip, never red; two tabular readouts of the plans coming per service when on; then the service type picks in a fieldset that stays dimmed and disabled until it is on. On the order page a plan's run of service says "From this week's Planning Center plan" in the status line and the note; lengths show beside what is sung or read ("3:45").
- Do: keep the document whole. Do not: summarise it, reorder it, hide a sheet because it is not an order, or show the usual order alone when a file came in.
- The text itself is drawn by one component, `team/DocText.svelte`, used by the Document view and by the Words fold below.

### Words under an item (2026-12-02)

Each item of this Sunday's order can carry the planner's own words for it (`OrderItem.words`, cut by `#lib/worship-words.ts`) and the blocking chart's row (`OrderItem.chart`). They show in one fold, `team/ItemWords.svelte`:

- **Shut until asked for.** A native `details` whose summary reads "Words" with a count beside it ("14 lines, chart row", always one line), in the accent, at control height (the small control height in the cue panel and the dock, where every row counts; touch screens get 44px either way). It sits under "What each job does here" in the cue panel, under the cue rows in the phone dock, and under the cue line of each item in the List view. An item with no words and no chart row draws nothing at all: no empty fold, no "none" line.
- **In the cue panel and the dock the fold remembers**: once opened it stays open from item to item (`wordsOpen` in `OrderSheet`), so someone following the service opens it once, and opening it brings the words into the panel's view (a smooth scroll inside the panel, a jump under reduced motion). In the List view each item's fold is its own.
- **Inside**: the chart row first, as a small definition list (column name in `--ink3`, the cell beside it, the names in one column; the row's first cell is left out because it only names the item), then a hairline, then the words drawn by `DocText` at `--t-sm` on a `--sf2` well with a `--ln` border. More than ten lines shows the first eight with a soft fade and "Show all 23 lines" / "Show less". The cue panel scrolls inside itself as before; the grid and the first window do not move.
- Words are text, exactly as written: never `{@html}`, never reworded, shortened or tidied (the clamp hides lines, it does not cut them). A table inside the words keeps its columns; pieces of a line a wide gap apart keep theirs.
- Do: leave words out when they cannot be placed (they are in the Document view). Do not: attach words by guessing, show the fold open by default, or move the cues below it.

### The early warning about the order (2026-12-02)

When the coming day's order has not come in or needs a look (`#lib/worship-watch.ts`), coordinators see it in three places, all neutral:

- One row in "Needs you" on `/admin`: kind chip "Order", group This Sunday, the book icon, linking to `/admin/worship`. One thing: its own sentence. Several: "2 things to check on the order of worship".
- A `worship-order` item in the bell and For you: a heads-up, the `pp` hue and the book icon from `KIND_META`, never pushed.
- At the top of `/admin/worship`: a quiet list (`admin/OrderWatch`: a card with an accent left edge, book icon, the title in ink and one sentence after it). A file the warning is about gets "Looks right" in its More menu, and its Details then say "Looked at by <name>".
- "Not yet" is not a fault: no red, no alert icon, no exclamation. The words say what is so and what to do ("Add the file here if you have it").

## Cue grid and station tiles (2026-11-29)

One tile anatomy for both console pages, `ui/CueTile.svelte`, identical on every tile: a dark **face** (`--face`, washed 20% by the bar colour) with a stripe of the section's colour (`--sec-1` to `--sec-6`) along its top, a fixed 24px **corner row** (selected tick or "Yours" tag on the left; a cue marker or a lamp on the right), the title or person centred under it, and a **label bar** of one fixed 32px height with an icon, the number and the word on a single line (ink `--kink`). Item titles wrap to three lines at 18px, step down to 16px when long (never lower) and only clamp with an ellipsis beyond three lines; the full title is the tile's accessible name and sits in the inspector. A tile fills its cell. Selected or own: a 3px accent outline outside plus a two-band ring inside (same weight in both themes); focus is a separate outline further out. Icons: `KIND_ICON`, `JOB_ICON`, `sectionIcon` in `src/lib/cue-grid.ts`; colour, icon and word always together. A scripted check keeps every bar the same height and the same distance from its tile's bottom.

- **Order page** (`OrderSheet.svelte`, desktop from 1024px): zones that fill the window height, so a normal service needs no page scroll at 1280x800 or 1440x900. Group strip over the cue grid on the left, the inspector on the right; the **run list** joins on its left only from 1536px (below that it would repeat the grid), its titles wrapping to two lines and the list scrolling inside with a fade edge. The grid picks its column count (`pickColumns`: the most columns that keep a tile at least 120px wide, then the count that leaves the fewest empty cells while the rows still fit the height), so the last row is not a lone orphan. When the usual rows (120px) do not fit a short window, `fitGrid` takes over on the desktop console: tiles may narrow to 120px and it takes the fewest rows that fit, and only when those rows end up under 120px are the tiles drawn compact (88px rows: the label bar and a two-line 16px title, the detail line left to the inspector; `CueTile` `dense` moves the corner marks onto the right of the label bar and leaves the bar's word to screen readers, so the face is all title). The grid scrolls inside itself only when even compact rows do not fit. A lone section chip is hidden on the console (nothing to jump between), giving its row to the tiles. The run list and the cue panel are built to scroll as little as the grid: run list rows are one line (the full title is on the tile, in the inspector and in the tooltip) and share the column's height through a container query, from the usual control height down to four fifths of it (32px, 42px in Large text; touch keeps the full height) before the list scrolls, and the list follows the selected item. In the cue panel a job with no cue on the item does not get a row: those jobs share one "Nothing new for" line of job tags (your own job always keeps its row). When the blocking chart follows the console (the Traditional service with a chart), the console still takes the whole first window (`.console.hasbelow`, sized from the measured `--oc-above`) and the chart is one page scroll below; it never squeezes the console to its minimum. The run list shows only from 1536px wide and 800px tall: a shorter window gives its width to the grid, so more tiles fit across and nothing scrolls. The inspector shows number, kind, title, detail, who, where, then every job's cue with the job icon and colour (your job first and marked "Your job", never on `/worship-team/order`). The lede lives in an "About this order" disclosure. Tiles are buttons with roving tabindex (arrows, Home, End), `aria-pressed` and a hidden "Selected"; Previous and Next buttons and "3 of 17" are visible; `#item-N` selects item N. The cue marker (a circle with the job's icon, top right) means the chosen job has a cue there, and the same circle sits beside "Show cues for". Grid or List is remembered per device (`cv-order-view`). Phone: the strip scrolls sideways, two tile columns (one in Large text under 380px), and the inspector is a docked panel above the tab bar. There is no time data, so nothing follows the service.
- **This Sunday** (`SundayBridge`, `ServiceBoard`, `ScheduleStrip`, `SlimHeader`): a board has `boardColumns` = ceil(stations / 2) columns, so two stations stack in one column and four sit two by two, every board is two tile rows and every tile on the page is the same height; board widths are in proportion to their columns (`--bc`, 1fr 2fr) and they end level. Every board header has the same three rows (service and time, room, "Confirmed" gauge) aligned to the tile edges. Your tile is outlined and tagged "Yours"; its checklist and "Open my checklist" live in the inspector. The run strip is fixed two-line cells (label over time) with "Now" as the marker on the bar. The schedule strip shows as many of the usual order's first tiles as fit one row (read-only links to `#item-N`); when this week's order has come in it says so and leaves the items to the order page. Both pages fit above the fold at 1280x800 (This Sunday: the schedule strip included).
- **This Sunday on a phone** (2026-11-29, under 1,500px tall in Standard text for a volunteer and a coordinator, nothing hidden): the run strip's four stages are one row; a board's header is ONE line (service, time, the confirmed count; the room is in its accessible name and in the inspector); tiles stay two across with 84px faces (they grow in Large text); "Schedule of service" is a single row that scrolls sideways, its heading first and then the tiles. Do not shrink text or controls to save height: take it from gaps and repeats.
- **This Sunday's phone bar** (2026-12-03, wave 2.2): under 1024px a person with a job today gets ONE docked `ActionBar` (`SundayBridge`) whose main button follows the day: in the arrival window "I'm here" (it submits the same `HereButton` form), in pre-flight their station's next step ("I'm here", "Station ready", then a quiet "Not ready after all", through the same `onstation` call). Otherwise no dock since the flow audit (2026-12-11): the lead card's three doors hold the checklist near the top. The header's "My checklist", the inline `HereButton` and the board's own step button (`ServiceBoard docked`) are not drawn on a phone while the bar shows them, so nothing is on screen twice. No bar for someone with no job, once everything is done, or during a live run (the live dock has that place). The frame pads by the bar's height.
- **Order dock on touch** (wave 2.2): under `pointer: coarse` the phone order dock's Previous and Next are `--btn-h-xl` squares; in Large text the title takes two lines and the kind chip steps aside.
- **Fill rule** (reusable): grids use `repeat(auto-fit, minmax(<min>, 1fr))` or a computed column count so tiles widen to fill the row; rows and boards stretch to equal height (`align-items: stretch`, the card at `height: 100%`); page headers are a `SlimHeader` (title and status on one line, the lede in a disclosure). Checked at 320, 375, 768, 1024, 1180, 1280, 1440, 1680 and 1920 with no overflow.
- **Motion.** Selection ring, inspector content, Grid and List, service switch, lamp words and the phone dock use the existing `rise` helper and tokens (160 to 200ms, transform and opacity); reduced motion gets no movement.
- Design references (patterns only): Details picks Ledger (panels beside a layer index), Offforum (a schedule list that drives a preview) and Better Off (a tile row on a timeline scale). The look is the hub's own.

### Tile states in a live run (2026-11-30)

`CueTile` has three states from the run position: **done** (`past`: the washes go, the word "Done" with a check), **now** (`mark="now"`: the "Now" lamp word, a 3px accent outline, `--elev-lifted` and a 2px rise, never pulsing: the run is live only while it is on; when the caller advances, the outline glides from tile to tile, "Live marker glides" under Motion) and **upcoming** (normal; next keeps its dashed outline and "Next"). Outside a live run no tile is done or now. The kind footer is a quiet tint of the kind colour with a line of it on top, the icon carries the hue and the kind word stays in plain ink (contrast holds). Titles never auto-hyphenate (`hyphens: manual`). The cue badge shows only when the chosen job has a cue on that item, and a one-line key above the grid says what it means. "Show cues for" is a `ui/Segmented`, not a native select; each job carries who is on it that Sunday as a `PersonPeek` (see "Person peek"), never "(your job)".

### Item pictures (2026-12-02)

Each order tile carries a large faded picture of what the item is (`CueTile` `picture`), cropped by the bottom right corner of the face under the title, so a glance tells the welcome video from communion. The picture comes from `itemIcon(title, kind)` in `src/lib/cue-grid.ts`: music is always notes, a reading a book, the sermon a lectern; a spoken item goes by words in its title (video: a screen, communion: a cup, prayer: praying hands, offering: a gift, blessing or benediction: a raised hand, welcome or announcements: a megaphone, baptism: a drop, countdown: a clock), else the kind's own icon. New words go in `ITEM_RULES` with a case in `cue-grid.spec.ts`. It is decoration (`aria-hidden`): the title and the bar's word always say it. Opacity 0.16, 0.24 on hover or selected, 0.08 when done; a dense tile draws it smaller at the top. Never a job icon (mic, slides, camera, live), which would read as a cue.

## Checklist

`/my/checklist`: progress is a `SegMeter`, one segment per step in the job's colour (sky when
there are several jobs; a list gets its own meter only when the page has more than one). Steps
are tick rows; what goes inside a step (a "why" paragraph, a picture, an "If this goes wrong"
box) draws under it, outside the tick button. Checklists are edited in the hub
(`/admin/checklists`: a card per service and job with its state as a word badge, the shared
`BlockEditor` with `CHECKLIST_BLOCKS`); each volunteer list ends with "Last changed by {name},
{day}" and, for people who may edit, "Edit this checklist". Guides and checklists link both ways
(`guideForJob`, `src/lib/wiki/sections.ts`; the "Something's wrong?" card).

**On a phone (2026-12-03, wave 2.2).** Under 1024px the count, the save state and
`StationReady` leave the pinned strip for the docked `ActionBar` (`beside`, `tone="secondary"`):
"3 of 8" with a `StatusChip` on the left ("Saved", "Saving", or "Saved on this phone" with
"Syncs when you're back online"), "Something's wrong?" on the right ("Help" under 480px). The
pinned strip stays from 1024px (both are `team/ChecklistStatus`, `part="pin"` or `"bar"`). A step whose tick is still waiting in the phone's queue carries
a "Not synced yet" chip on its own row (read from the queue in the page; `tick-queue.ts` is
unchanged). "Clear all" asks first in a `ConfirmSheet` and the toast offers Undo. With two or
more lists a `ChipRow` ("Jump to a list") scrolls to each one. The one-tap page
(`/go/checklist/<token>`) uses the same `SegMeter`, and a tick that did not save gets a calm
sky notice, never red.

## Volunteer forms (2026-12-05, polish campaign)

The volunteer's own forms (`/my/check-in`, `/my/problem`, `/my/cant-make-it`, `/my/availability`) share one shape, so a person who has filled one in knows the next.

- **Form and aside.** The form template (`split form-aside`): the form card first, and beside it from 52rem what the send does (`StepRail` "What happens next") and, on the check-in, "Your answers" (`team/AnswerList`), which fills in as the person picks and is hidden when the split stacks (a phone has the form itself to read). The aside never holds a second send button.
- **Groups.** A long form is two or three headed `FieldGroup`s ("Your Sundays", "Days away", "Reaching you"), never one unbroken column of questions.
- **Choices are tiles in columns.** `ChoiceChip shape="tile"` inside `ChoiceGroup cols={n}`: every choice the same width, one column under 480px. Pick a count that divides the choices (three answers, three columns; four, two by two; a list of long sentences, one). In two columns an odd last choice takes the whole row. The wrapping pill row (the default shape) stays for short filters and sheets; it is not for a form's main questions, where a ragged second line reads as unfinished.
- **Dates are a calendar, not a pile.** Dated things sit in one headed row a month, five columns wide, so the first Sunday of each month lines up under the last one's (`team/MonthRows` for the availability tiles, `team/DayTicks` for the check-in's tick boxes). Under 640px an availability tile becomes a row (date, words, tick at the right edge) and "Sunday" is dropped where it says nothing; a special day keeps its words. A tile picked and not saved yet carries a dark tick in its corner as well as its colour.
- **Cover picker** (`CoverPicker`, on "I can't make it" and `/go/cant`): two columns of tiles, each a name with one line under it ("Trained for this job", or "Still learning: with someone beside"). "No one yet" takes the whole first row when the names come to an even number, so the grid never ends on a lone tile.
- **Refusals stay beside the button.** A refused send keeps every answer and shows its reason in the form's last row, above the docked bar on a phone.
- **One save says what it will do.** The availability bar counts every changed tile and says what the save does: "Mark 2 days away", "Take back 1 day", or "Save 3 days" when it does both (2026-12-11), and is the only save for that view.
- The page's actions are named (`?/often`, `?/days`, `?/stretch`, `?/end`, `?/weeks`): a page with named actions can have no `default` one, or SvelteKit refuses every POST.

## Swap a Sunday (2026-12-05, polish campaign)

`/my/swap` reads as two numbered steps (`team/StepHeading`), with "Offered to you" and "Your swaps" beside them from 1024px and "Offered to you" first on a phone when something is waiting.

- **Step 1, the Sunday you give** (`team/SwapDayPick`): one link card per Sunday the person holds, date tile and job, two across (one under 480px); the picked one carries the accent ring and the words "Giving this one", and an odd last card takes the whole row. It is a link, so the choice survives a reload and works without scripts.
- **Step 2, who and what in return** (`team/SwapPartner`): a row a person, avatar, first name and the level chip in a fixed 11rem column from 720px so every person's choices start on one line; their Sundays are tiles (short date over the job) in two columns, three when there are exactly three. Someone with nothing to give back keeps their row with one calm line.
- The page header counts what is waiting ("1 waiting on you", "1 of yours waiting"). One docked bar says the swap in words before it is sent; the rota still changes only when a leader approves.

## Rota, calendar, inbox, recap and story (2026-12-05, polish campaign)

The volunteer's reading pages, redone so each uses the width and none ends on half a row.

- **Full rota, by Sunday** (`team/RotaDayCard`, `team/EndSquareGrid`): from 1024px each month is
  an `EndSquareGrid` of day cards (2 columns to 1279px, 3 from 1280px) whose last card takes the
  columns left over, so a month never ends on a ragged row. A card's header carries the date and
  one figure ("2 needed"); "Special" moved down beside the note. A day the reader is on opens with
  an accent strip in their own words ("You're on Camera, Traditional"). Services sit side by side
  when the card is wide enough and stack when it is not. Links on a card (a name, a job, Order of
  service) get the hub's link menu by themselves; a card adds no menu of its own.
- **Your calendar** (`/my/calendar`): a `.dash`, "Subscribe" (`s-7`) beside "Your link" (`s-5`).
  Subscribe shows `team/CalendarPreview`: the reader's next Sunday drawn as the calendar event
  they will get (date tile, jobs, time, arrive by, room), or a calm line when nothing is ahead.
  From 1024px the three apps are three numbered cards (`StepHeading`) in one row; below, one row
  opens them in a sheet. Copy link is offered once at each width (the link card on desktop, the
  docked bar on a phone).
- **For you rows** (`notices/NoticeRow`): the detail line wraps to two lines and then clamps,
  never one cut line; from 720px the quick answers come before the "more" button so that button
  makes a straight column down the list.
- **Your recap** (`recap/RecapOwn`): "What went well" opens with a stub (date tile, "You served",
  the jobs) and lists only what the stub has not already said; the columns are 7 and 5.
- **Your story** (`team/StoryRecap`): the first sentence is the lead (`--t-xl`), the rest read
  under it in the reading size; "In numbers" beside it is rows of a word and a figure (served,
  still ahead, one row a job, fullest month). A row with nothing to count is left out, and with
  no figures at all the words take the full width.
- **Welcome** (`/welcome`): the form template with "Good to know" as its aside; the offer and
  "Not now" are the same width, side by side when there is room and stacked on a phone.
- **First Sunday pack** (`team/PackParts`): each part says where it comes in the day ("2 of 6").

## This Sunday: your job first (2026-12-06)

Nathan, walking the hub on his phone: every screen makes the most important thing obvious, and the extras stay but sit underneath. This Sunday is no longer a console page; it is a page about your job. This section replaces what "Cue grid and station tiles", "This Sunday on a phone" and "Live Sunday" say about the top of this page (the boards and the strip are unchanged, lower down).

References (2026-12-06): the local library (Starling's "what you need before you apply" checklist with its documents; Apple Health's summary with one checklist card) and Mobbin (Structured's task detail: one hero block with one button, then quiet rows; Bevel's record page: title, a documents row, then a headed summary to read; Notion's meeting page: plain headings and bullets on one surface; Cursor's to-do card with its count). Patterns taken: one lead block with one action, attachments as one obvious row near the top, reading as headings and bullets without chrome. Nothing copied.

- **One lead** (`.lead` in `SundayBridge`): the only lifted surface (`--elev-lifted`). "Your job", the job in `--t-xl` beside its colour stripe (`JobCell`), service, time and room under it, "Arrive by" with the time in ink, then (under 1024px, flow audit 2026-12-11) **the morning's three doors**, one row of equal tiles, icon over the words: Checklist (with "n of m"), Something's wrong? (`/my/help`, for `gear.read` or `shoots.read`) and Save for no signal (`/my/next-sunday`, the copy that works offline). Only on your own Sunday (the lead is only drawn then), never in a live run and not once the day is done; from 1024px the aside holds them. Patterns: Rover's row of actions under a booking's header, OpenTable's equal tiles under a reservation. Then a hairline and the checklist: the ring, "Your checklist, 3 of 12 steps ticked" and the page's one primary button, "Open my checklist". Below 1024px that checklist block (ring, words and button) is not drawn in the card: the three doors carry the checklist and its "n of m", and the docked `ActionBar` appears only for "I'm here" or a station step (no dock that is only the checklist, so it is never on screen twice). The order button ("This Sunday's order" or "The usual order", the way into the order page's cue grid, list and document views), "My field card", "Creative brief" (a Photo or Video job that day: `/my/this-sunday/brief`, flow audit 2026-12-11) and "I can't make it" are small and quiet under it. The order button is always there: without it someone with a job had no near way to the order page (put back the same day).
- **Documents second**: `WorshipDocs` as its own card straight after the lead, for everyone, with "For <Sunday>" over it when a special service comes first.
- **The job as a page** (`team/JobGuide.svelte`): one raised surface in the long-reading size (`--t-read`, `--lh-read`, so Large text enlarges it), a 42rem measure, the job's colour stripe and name as an eyebrow, an `h2` "How Sound works", a lede, "On a Sunday", then "Doing it well": a callout on `--sf2` with the job's colour down its leading edge, a bulb icon and the heading in words (colour never alone). Then the guide under a hairline: its title, "Guide, 4 min read", the first three blocks, "Read the whole guide" (`transition:expand`, `aria-expanded`; the rest opens in place and nothing snaps) and "Open in Guides". Read only: steps are ticked on the checklist, never here.
- **Underneath, quieter**: the run timeline ("Your run" from your own arrival time, "Run of service" for someone with no job), an `h2` "Who's on" in `--ink2` over the service boards, then the schedule strip. The aside holds "With you", crew chat, "More help" and "Also this week". No pre-flight taps, no Start, no dock (the Sunday shelf).
- **Do**: keep the lead card first and alone; put anything new about the job inside `JobGuide`; take words from the job wording and the guide. **Don't**: add a header button, a second primary button, a lamp or a count above the lead; type job advice into the component; link to a shelved feature.

## Home, This Sunday and the day's pages (2026-12-05, polish campaign)

- **Home, tucking** (`src/lib/home/layout.ts`, 1280px up): today's reading is a tall card. The
  short cards that follow the [short card, reading] pair (Chat, Something's wrong, What's new,
  Next up) are tucked under the short one: `HomeModules` draws that short card and the tucked
  ones as ONE column (`stack` on the head cell) beside the reading. How many tuck follows how
  many parts the reading draws (`faithParts`, at most two), so a one-part reading tucks nothing.
  Every card keeps its own height (leftovers pass, 2026-12-05: stretched cards had blank lower
  halves), so a short column may end a little above the reading. Below 1280px the stack
  dissolves (`display: contents`) and its cards come before the reading, DOM order = visual order.
- **Home, pairs**: "Something's wrong?" asks for 5 columns, so it shares a row with the card
  before it when that leaves room (beside "Your team this week") and is a full strip only when
  alone. The ticket is sized to its content (`NextShift`): the quick links follow the answer
  buttons, never pushed to the foot of a stretched card with an empty band above them.
- **teamFocus off** (checked 2026-12-05): `/my` keeps today's two-column page (`PageHeader`,
  ticket and Sundays left; Get set up and Your path right) and reads well at
  1440 and 390 with the ticket fixes above.
- **Cue grid, last row** (`team/OrderSheet`): the tiles left over on the last row share the full
  width (the grid is drawn on columns x left-over tracks), at every width. No order ends on
  half a row.
- **Station tiles** (`team/ServiceBoard`): an empty job's tile reads "Open" beside its "Needed"
  lamp. The lamp carries the state, so the name line no longer wraps under it on a phone.
- **Checklist status** (`team/ChecklistStatus`): the save state sits at the end of the count's
  own line; no empty line waits between the meter and the first card.
- **"I'm here", not on today** (`team/HereLater`): under the calm line the page shows the
  reader's own next Sunday as an event (`CalendarPreview after={false}`) with links to My
  Sundays and the full rota, so the booth QR is never a dead end. Opening it records nothing.
- **Today's reading band** (`faith/FaithPage`): from 1024px the day's words sit beside the scene
  in one row, about half the height of the stacked band, and the pieces are one step closer
  (`--s-8`), so the first reading starts above the fold.
- **Office scene** (`faith/OfficeScene`): never taller than about a third of the window, so
  the office's first words show under it on a wide, short screen.

## Academy

The one place to learn (2026-11-28), job-first since 2026-11-30 (docs/ACADEMY-PLAN.md). Every view starts with `academy/AcademyHeader`: the view's own title as the one h1 ("Academy" is the breadcrumb above it, except on the home), the view's own line and the same tabs (`academyTabs`): **Home**, **My jobs** (team only), **Library** and **Progress**, and for leaders who sign people off or give learning a fifth, **Team training** ("Team training" below). Four tabs for everyone else, so the row fits a phone; five is the most. Which tab is lit and the breadcrumb come from `academyPlace`: the Library lights for `/my/learn/library`, course and lesson pages (`/my/learn/c/...`), Practice drills and the guides (`/wiki`, URLs unchanged, breadcrumb "Academy > Library"). Church staff off the rota have no Academy: they get the plain Guides header and no breadcrumb to it.

**Home** (`/my/learn`, `.dash`, job-first since 2026-11-30, docs/ACADEMY-PLAN.md phase 2): ONE lead, "Your next step" (`academy/AcademyBento`, a lead-only card: "Hop back in" on the guide or course touched most recently and not finished (docs/REFERENCE.md "Reading progress"), else the course on the go, else the next path step, else a course to start; one button, no second link); then "Your jobs" (`academy/JobProgress`: each of your jobs as a tile with its bar and its links, Practise (the job's trainer, for people who may open trainers), Guides and Course; the other jobs fold under "Other jobs, n"); beside it the quiet "Library" card (Courses, Guides, Practice, Churchfront); then one line to the help door; and the Churchfront invitation until it is put away. Level, badges, the weekly rhythm and milestones are NOT on the home: numbers live on Progress. Never add a trainer card, a level tile or a "New in the guides" list back here: they were the clutter this replaced.
"Search the Academy" opens the palette. A worship-only reader gets no job paths, checklists or
rota.

**Home, polished (2026-12-05, the polish campaign).** What was wrong: the lead was an empty blue slab with one button, assigned items were bare blue links, the job tiles stacked one per row with air inside, a hole sat beside the Library card, the Churchfront card was louder than the lead, and a phone drew two rows of tabs. Now:

- **The lead says what kind of thing is next.** An `IconTile` from `semantics.ts` (the job's own for a path step, `courses`, `guides`), the title and note, then a foot: the bar (`SegMeter` when the count is 8 or fewer and not a percent, so "Lesson 2 of 5" reads as five steps; else `ProgressBar`), the one large button, and a quiet line of facts joined by a middle dot ("Lesson 2 of 5 · 8 min"). It fills its row's height, so the card beside it never leaves it short, and it fills that height with something true, never a gap (leftovers pass, 2026-12-05): a course on the go shows its next lesson's own summary under the title and "This course", an outline of at most five steps (lessons then the final exam, each with a tick and "Done", the accent ring and "Next", or a quiet ring and its minutes; "and n more" after). The outline is left out on a phone, where the card is not stretched.
- **Grid from 1280px.** Lead 8 columns; beside it "Assigned to you" (4) when anything is assigned, else the Library card. "Your jobs" takes 8 with the Library card beside it, or all 12 when the Library is already up top. No row ends in a hole.
- **Your jobs** (`JobProgress`): three tiles across when the person has three jobs and the card is at least 40rem wide; the state is one line, the level badge ("Learning") then the words ("Not started, 5 to go"); the links sit in a foot under a hairline and underline only on hover.
- **Churchfront** is a neutral card (`sem="find-video"`, no sky wash) with a secondary button: an invitation never outranks the lead.
- **Phone tabs.** `ui/Tabs` with `phone="chips"` hides its wide strip, folded or not, under 1024px (it used to leave a "Home | More" row above the chips).

References (patterns only): Canva Design School's course page (one lead with its progress and a single button), Descript Learn (kind named by an icon beside each thing to learn), Duolingo's path with a quiet right rail (the next step leads, the rest is beside it).

### Team training (2026-12-09)

The leaders' place in the Academy, `/my/learn/team`: the fifth Academy tab and sidebar sub-row, shown only by `leadsTraining` (`rota.edit` for the sign-off board, `learning.assign` for assigned learning; `src/lib/team.ts`), and where Lead's "Training" opens. It draws what the leaders' pages draw, never a copy:

- **Sign off** (`rota.edit`): `admin/TrainingBoard` for one AV job, the same component `/admin/training?view=board` uses (`BoardBar`, `StageBoard`, `TrainingCard`, the ask-first `ConfirmSheet` with the Sunday). A move posts to `/admin/training?/board` (`boardMove` over `signOff`, up only, refused downward on the server): never a second sign-off path. Data from `trainingBoardData` (`server/training-board.ts`), shared with `/admin/training`.
- **Assigned** (`learning.assign`): `AssignBoard` and `AssignGive` with `base="/admin/training/assigned"`, so End and Give post to that page's own actions.
- One `Toolbar`: Sign off | Assigned (only when the person has both), and the job picker on the board. The view and job are `?view=` and `?job=` read in the page (`viewParam`); the load never reads the address, so a switch asks nothing of the server. The header's "All training pages" opens `/admin/training` (the table, job paths, courses, guides).
- The Academy rules hold: nothing red, no countdowns, calm words; volunteers never see it (no tab, a refusal on the route) and keep seeing only their own numbers. It is not on `ACADEMY_PLACES` or the instant lists: a page people act on is fetched fresh.

**Learn a job on a Sunday** (2026-12-14, `learning/LearnSunday.svelte`): a full-width `Card` under
the jobs with two selects (job, Sunday) and a secondary "Ask", one row from 640px; below, the
person's asks as dense `ListRow`s with a `StatusChip` (Waiting, Yes, Not this time) and a quiet
"Take back". It says a leader answers.

### Academy on a phone (2026-12-03, UI unity wave 2.4)

The phone layout is the design and the desktop its adaptation: one thing per screen, progress at the top, the action and the verdict docked by the thumb (`ui/ActionBar`, one a page), nothing gesture-only. References are in the vault note "ui-references-mobbin-academy" (Quizlet, Coursera, Uxcel Go, Liven, Mindvalley, Brilliant, Headspace, Imprint, Canva, AllTrails, Cal AI); patterns only, never a clone.

- **Kit additions.** `ui/Switch` is the on/off switch: a real submit button with `role="switch"`, a track, and the word "On" or "Off" beside it, so it posts its form without script and never rests on colour (the Celebrations switch on Progress is the first use). One thing drawn two ways by width uses the global helpers in `app.css` next to `phone-hide`: `below-640`, `from-640`, `below-720`, `below-1024`, `from-1024` (only the five breakpoints), instead of page-local media queries.
- **Frame.** The four tab pages show the Academy places as view chips (`Tabs phone="chips"` inside `AcademyHeader`), with no intro line. Deep pages (a course, a lesson, the exam, Practice, a drill, a trainer) show one way back and no Academy chips: `AcademyHeader deep`, or a `PageHeader back`. The back target is `academyPlace().back`: a trainer to its job, a drill to Practice, Practice and a course to the Library, a lesson and the exam to the course (labelled with the course's title). From 1024px nothing changes: breadcrumb and the same tab strip (the sidebar's Academy arrow is an optional shortcut, "Sidebar tree"). "Search the Academy" is a 44px `IconButton` under 640px.
- **Home.** The lead names the NEXT THING (the lesson or step) with the course or job in the kicker, a bar in words ("2 of 5 lessons done", none when nothing is done) and one full-width button; "Your jobs" is one `ListRow` per job under 640px. No docked bar: the lead's button is the action. `?from=get-set-up` draws a quiet "Back to Get set up".
- **Library.** A `CourseCard` under 640px is a compact row and only that (until 2026-12-05 a CSS order slip drew the full card under it as well): job icon, title, "Beginner, 4 lessons, about 20 min" (the level always a word), the state word at the right and nothing when not started (never "0%"). A shelf shows five courses, then "All N".
- **Course.** Back "Library", a meta line, the lead card with NO button under 1024px (the course's one button is the docked bar; from 1024px it stays in the card and no bar is drawn), lesson rows with minutes at the right end, the exam row last ("Final exam: 10 questions from 24, 80% passes").
- **Lesson.** Back to the course. ONE progress readout on a phone, the sticky reading line; the lessons bar and the "This course" ring card are for wide screens (`pa-beside-only`). "On this page" is a fold above the text. The docked bar is `courses/LessonFoot`: "Previous" at the left, then one lead ("Mark done, next lesson", "Go to the check", "Next lesson" or on to the final exam), note "Lesson 2 of 5". "Take the tick off" and "All lessons" are quiet links after the text, never in the bar (the header's back link is the phone's way to all lessons, so no third button and no second row). After a passed check the bar's "Next lesson" is the only Next on the page.
- **One question at a time** (`courses/QuestionStepper`, shared by the exam at every width and a lesson check under 1024px). A strip of 44px segments, "Question 3 of 10" and "3 answered", ONE `QuestionField`; Back and "Next question" / "Check my answers" are the docked bar, and a question with no answer says why in the bar's note ("Pick an answer first", "Pick at least one"). It only presents: every answer goes to the server in one submit and nothing is marked or shown before it. No "Skip for now": the strip jumps. Without script every question is on the page and the bar is the submit. Under each prompt sits the rule in words (many: "Choose all that apply. Only the exact set counts as right."; order: "Use the arrows to move a row. The numbers show your order.", with a quiet "Put them back"). Reduced motion: the next question fades, never slides. Focus moves to the question's label on Next and Back. A put-in-order question counts as answered only once a row is moved or the person moves on from it, and it never holds the button.
- **Lesson check on a phone.** While its card is on screen the stepper's buttons take the page's one bar (`LessonCheck bind:bar`, handed to `LessonFoot stepper`); off screen the bar says "Go to the check". After a miss the right ones are collapsed rows ("Question 1, Right", open for the why), only the others are stepped, each with "Read that part again" (the top of the text), and the lead is "Check again" (it sends the changed answers; the exam's "Try again" draws new ones). From 1024px every question stays on one card with its own button.
- **Exam result.** Passed: medal, "9 of 10 right. 80% passes." with the percent small after it, and the XP chip INSIDE the card; bar "Back to the course" and "All courses". Not passed: the neutral tint card ("Not quite yet", never red or amber), then **"What to look at"**: up to three `ListRow`s, "Read again: <lesson>" with how many missed questions came from it, in lesson order (one "Back to the lessons" row when no missed question names a lesson); bar "Try again" with "A new try asks different questions. No wait, no limit." Then "Your answers".
- **A question's lesson.** An exam question may carry `lesson` (a permanent lesson id; `QuizQuestion` in `src/lib/courses.ts`). `cleanCourseMeta` drops one that names no lesson of the course; `publicQuestion` never sends it; `lessonsToRead` reads it only from a marked result, in the submit action. The editor's "Comes from lesson" select belongs to the course editor and writes that same field.
- **My jobs.** Under 720px the job cells become one 44px button ("Sound, 3 of 7 steps", or "Sound, Trained" with no meter once the rota says Trained, on the cells too) opening a `Sheet` of jobs (`PathPicker compact`); the four sections are view chips (`?view=`); under `PathTrack` a key says who ticks what ("You tick these", "A leader signs these off") and each step row carries the matching glyph. A leader's step that is not done says ONE grey sentence with the leaders' first names from Setup C10 (`leaderWords`, "A leader" when there are none): "Sam or Pat sign this off after you have done it on a Sunday.", or, when every earlier step is done, "You're ready. Sam or Pat have been told and will sign this off on a Sunday you serve." (true already: `signOffsWaiting` reaches every leader; nothing new is sent). Never red, amber or a padlock. The docked bar replaces `NextStepFab` under 1024px while the next step is off screen ("Next: <step>", lead by kind); the tick stays in the step's row. "Already know this job? Tell us" is a quiet row at the end of the Path view on phones (the header button stays from 1024px).
- **Progress, the layout (2026-12-05).** The page opens with the figures as one band (`KpiStrip`: Sundays served, Lessons done, Courses passed, Badges "of N"; a zero is a dash and "None yet", never a 0 tile), then level (4), Close to earning (5) and Next up (3); "What you have done" full width; Badges (5) beside Milestones (7); Your learning (5) beside Your year (7); "Your XP" full width with the months chart beside where it came from once there are two months; and last ONE "Your look" card holding the ring and accent fold and the Celebrations switch, because those two are settings, not numbers. The level card no longer repeats the totals as a sentence (`LevelCard facts` is optional). Every `data-tour` key is kept. References, patterns only: Canva's Achievements page (figures first, then badges), Klook's rewards tier (one level card with what is left to the next), Contra's completion card (what is nearest, as a short list).
- **Progress.** "Level 3 of 10" and one line "40 XP to Regular" at every width; earned badges wrap three across (no sideways scroll); in the all-badges sheet a not-yet badge is a pale dashed outline with its own glyph faint, its name and "Not yet" (NO lock: calm, not locked), hidden ones stay "?" and "Hidden", and the picked badge's detail (name, tier, "Earned" or "Not yet", how to earn, "2 of 3" with a bar when close) sits in the sheet's pinned footer.
- **Practice and trainers.** Practice is a deep page; drill cards are one compact column under 640px. On a drill the Play | Learn `Segmented` sits full width under the title on a phone; the pick and order drills (`PickDrill`, `StreamCheck`) and every result hand their action to the one docked bar in `DrillFrame` (the found-it line is its note; "Go again" and "All drills" on a result); the rail folds behind "How it works". The other drills keep their inline buttons. A trainer page has ONE chip row, its modes (`TrainerModes`, `Tabs phone="chips"`).

### Reading progress (2026-12-02)

Every guide and course lesson carries `wiki/ReadingTrack` between the header and the body: a 6px `--sky` bar with the percent as words beside it ("Not started", "37% read", a check and "Read"), never colour alone. The line is sticky (2026-12-03): it follows the reader down the body on a solid `--bg` band and leaves when the body ends, sitting under the guide's phone bar through `--read-top` (the wiki layout measures that bar; 0 where there is none). A guide passes `placement="bar"` (wave 2.8): under 1280px the guide bar shows the word and its hairline is the progress (`onread` hands them over), so this draws no line of its own there; lessons keep the default `line`. A returning reader past the first screen gets one inline row, "You were part way through this." with "Pick up where you left off" and a quiet "Start at the top"; it is never an overlay, never nags, and is gone once used or read. The bar animates only its width and not at all under reduced motion; it is hidden in print. Progress shows the totals in `academy/WhatsDone` (a `ProgressBar` per kind, with `count` words such as "3 of 12, 25%", and "Next to read"). "Not started" and "None yet" stay calm: nothing red, nothing that expires. docs/REFERENCE.md "Reading progress".

### Job pages (2026-11-30, ACADEMY-PLAN phase 4)

The **My jobs** tab (`/my/learn/paths?job=`, label "My jobs") is one page per job, picked with `PathPicker`, in four sections in this order: **Path** (about the path, then `PathTrack` with its "N of M steps done" line as the one progress device (a person already Trained reads that the steps are there for a refresher, and the aside drops "steps left", "Next" and the sign-off sentence), then `PathSteps`; the level chip, rank rail and aside ring went on 2026-12-01: the level lives on Progress), **Practice** (the job's trainer through `TrainerPathLead`, behind `practice.play`, then its courses and drills as one list; Photo and Video have no trainer, so their courses lead), **Guides** (up to eight of the job's guides, by section through `guideJobs`, in tree order, with "All of them" to the Library filtered to the job) and **If something goes wrong** (the job's panic cards, each opening on `/my/help?card=`, then "Get help now"). The aside keeps words only: steps left, the Training tab level as a badge, the next step and who signs off.

**Polished (2026-12-05).** The job's drills are a two-column list from 1024px (`.ui-list.two-up` in `app.css`: a hairline between the columns, for any long list of short rows), and Guides and "If something goes wrong" sit side by side from 1280px (a nested `.dash`, 6 and 6), so the page no longer runs as four thin full-width lists beside an empty column. One progress device stays: `PathTrack`.

- From 720px all four stack. On a phone in-page `Tabs` (`stay`, `phone="chips"`, `?view=path|practise|guides|wrong`) show one at a time (`.job-sec` and `.job-tabs` in `app.css`); every tab is a link, nothing is swipe-only.
- The trainers sit under their job: `academyPlace` gives "Academy > My jobs > Sound" (desk), "> ProPresenter" (slides) and "> Stream" (stream), each linking to that job's page.
- "Already know a job? Tell us" (header action from 1024px, a quiet row at the end of the Path view on phones; only while `FORMS_IN_APP` is on) opens the training form in a `Sheet` (`paths/TellUs.svelte`, action `?/training`, the Sheet's `trainingUpdate`; the person is `locals.rota`). `/my/training` is a 308 to `?tell=1`, which opens it.

### Library (2026-11-30, ACADEMY-PLAN phase 3; shelves 2026-12-03)

`/my/learn/library` holds everything to learn from: courses, practice (the three trainers and the drills, for `practice.play`), guides (in tree order, at their permanent `/wiki` addresses) and Churchfront. It is a view, not a move: nothing is copied, and `src/lib/academy-library.ts` (pure, with a spec) builds the items, the shelves, the filter and the addresses. Not to be confused with the document library ("Documents", `/wiki/library`), which keeps its name and is linked from the last card.

Nathan (2026-12-03): one list of about 120 rows was overwhelming. Browsing is now **shelves**; a search is a **table**. References: a course catalogue dashboard and a personal bookshelf with filters and sorting from the UI reference library, plus the Brilliant, MasterClass and Shopify picks in ACADEMY-PLAN.

- **Toolbar.** The one-row `FilterBar`: kind chips (All, Courses, Guides, Practice, Churchfront; a kind with nothing in it is not shown) as its lead, the search box (filters as you type), and a "Job" dropdown for the team (a job keeps that job's items and the ones for everyone). The address holds the filter (`?kind=`, `?job=`), so every chip is a plain link and a filtered view can be shared.
- **Shelves** (`libraryShelves`, `academy/LibraryShelf.svelte`). With nothing typed and All or Courses, one shelf per job plus "For everyone". An item with one or two jobs sits on those jobs' shelves; none, or three and more (overviews every job reads), go on "For everyone" (`shelfJobs`). The person's own jobs (learning, trained or a step ticked, `academyJobs`) come first with a "Your job" badge, then "For everyone", then the rest; an empty shelf is left out. A shelf is a header (the job's icon tile from `semantics.ts`, name, count, "Open the Sound shelf"), the courses as `CourseCard`s easiest first (Beginner, Intermediate, Advanced), then ONE flush panel of up to three columns under small heads (icon, name, count, "All N"), a hairline between them: Practice, Guides and Fix it (guides in the Troubleshooting section, `fix`). Rows are dense and a title only on a job's shelf (the shelf names the job and the head names the kind, so "Practice · Sound" on every row was noise); "For everyone" keeps the jobs line. A shelf with one list lays its rows out in columns across the panel, never one thin full-width list. The header link is "Open shelf" with a chevron (its accessible name still carries the shelf). Lists show five rows and "All N" (the table of that kind for the job); a job picked shows its shelf and "For everyone" in full. "Pick up where you left off" sits on top while a course is on the go, unless that course's card is already on one of the person's own shelves (never the same course twice on one screen). Reworked 2026-12-05; references, patterns only: Stripe's grouped product lists (one panel, small heads) and a searchable catalogue of chips over cards.
- **Other teams** (2026-12-03, `docs/TEAM-AUDIENCES-PLAN.md` slice 5). For someone on the rota, shelves of teams they are not on (AV jobs, Photo and Video, the Worship team shelf) come after their own under one quiet "Other teams" heading (`libraryShelves(items, mine, myTeams)`, `other` on a shelf). Never hidden, never a second menu. Worship courses sit on their own "Worship team" shelf, not in "For everyone". A coordinator with no team of their own, or someone off the rota, sees no split.
- **Table** (`libraryView`). Typing, or the Guides or Practice chip, turns the page into one sortable `DataTable` (Title, Kind, Job, Your progress; on phones the usual rows). Courses stay shelves: they are the catalogue. The Churchfront chip shows the join-and-use words (`ChurchfrontGuide`).
- **Last card.** "Browse guides by section" (`academy/GuideSections.svelte`: the guide tree's top level in as many columns as fit, Documents for `library.read`, the Glossary), only under the full shelves.
- **No second menu.** The jobs are the Job dropdown and the shelf links, never a rail or pill strip of jobs beside the shelves.
- **Redirects.** `/my/learn/courses` and `/my/learn/churchfront` are 308s (`+server.ts`) to `?kind=course` and `?kind=churchfront`. Keep them: emails and old pages link there.
- **Don't** add a Courses or Guides tab back, or a second list of courses elsewhere in the Academy.

### Ways into the sound desk (2026-11-30)

Nathan: it was not clear from the Academy how to reach the sound desk trainer, and it should be more prominent for Sound. It stays out of the tabs (no sixth tab, no second menu or pill strip); instead it is a card, a lead block, an aside link and a search row, all behind the page's own capability (`practice.play`) and all saying "Being checked against the booth" until its mark is ticked in Hub settings (`settings.checked.desk`; docs/REFERENCE.md "Ways into the trainer").

- **Home card** (now `trainers/TrainerCard` and `PracticeScreens`, see "Trainers"): a headed `Card` "Sound desk", `sem="job-sound"` (mic icon, Sound hue, word), a picture of the desk in a rounded well (top-down render, light twin in the light theme through the shared switch, the flat `DeskSketch` if the set or a picture is missing), one line and one primary "Open the desk". Lead version: straight under the bento, full width, picture and words side by side from 720px, the line in `--t-lg`; it is raised, not lifted (the bento's lead tile is the screen's one lifted element). Normal version: slim (a 9rem picture beside the words) in the side column under "Something's wrong?", beside "Your progress by job", so it uses width instead of adding a row. Who gets which is `deskLeadFor` over the person's own `jobs` (learning, trained or a ticked Sound step), never anyone else's numbers.
- **Sound path lead** (now `trainers/TrainerPathLead`): "Start at the desk" above the steps, header link "Open the desk", then a `ListRow` per mode; a mode with no address (Rotate in 3D) is a plain row, never a second link to the same place.
- **Aside link** (now `trainers/TrainerAsideLink`): one card in the aside of a Sound guide or lesson about the desk; never inside the guide text.
- **Don't:** add the trainer to `academyTabs`, put a desk link on My Sundays (learning lives in the Academy), or show a red or "not yet" state for anyone who has not opened it.

### Bento (2026-11-30, fix-bento)

The owner asked for "a bento touch" on the Academy home and on "Your year" (`team/YourYear`, on `/my/learn/progress`; it left `/my` on 2026-11-30). Everything else in the signed-in hub stays a grid of headed cards. A bento is a small composed block of FIXED, glanceable tiles of mixed sizes that tile into a clean rectangle with no holes; each tile shows one thing big (a number with its word, a ring, medallions, the next step) under a small caption, with no header band, and one tile is clearly the largest. Lists that grow stay in normal cards below it.

- **Components.** `ui/Bento` takes a named `layout` and answers to its OWN width (a container query), so it works full width on a page and inside a narrow card. `ui/BentoTile` takes the `area` letter (a is the lead), a `label`, `value` and `unit` (a whole number counts up once, `use:countUp`), `hint`, `children`, `row`, and `href` (the whole tile is one link: rises on hover, sinks on press, 3px focus ring). Surfaces: `raised` (normal), `lead` (the one lifted tile on a screen, with the job wash or the lead sky) and `inset` (a hairline, no shadow, for tiles inside a card: a card never holds a card). Styles live in the two components, never in a page.
- **Layouts.** `academy-4` (lead 2x2, level wide, badges and courses small), `academy-3` (no courses tile: badges wide), `year-4` and `year-3` (three equal thirds, a number and its unit on one line, the level as a wide last tile), `solo`. Collapse: from 40rem the Academy block is four columns; from 15rem two (lead first, then wide, then pairs); under 15rem one stack. The year block is one row from 44rem, three columns from 19rem (the level under them), two columns below. There are no holes at any width from 320 to 1440; a tile that does not apply (no published course) switches the layout, never leaves a gap.
- **Academy home** (until 2026-11-30; the home now uses only the `solo` lead, see "Academy"). Lead tile (`tour="next-up"`), level tile (`game/LevelRing`: the emblem in an XP ring that draws once in 200ms, a link to Progress; `tour="game-strip"`), badges (the latest three, or six when there is no courses tile) and courses passed (a `Ring`). The lead card and the level strip are gone, so nothing shows twice. "Something's wrong?" and "New in the guides" sit beside "Your progress by job".
- **Your year.** Sundays served, still ahead, jobs covered (named), and the level line as the last tile; "See it by month" and the pace line stay. Your own numbers only; a zero is calm ("Your first Sunday adds one"), never red.
- **Rules that bite.** No leaderboard, streak or comparison. Every number carries its word. Counting and the ring run once, under about 250ms per element, and not at all under reduced motion. 16px body and 13px minimum, 44px targets on touch, both themes, Large text (tile rows are `minmax(rem, auto)`, never fixed heights). At most one lifted tile per screen: `/my` already has the next-shift hero, so Your year uses `inset` tiles. References: the paper-widgets bento (a dot-free caption over one big figure), the running-app bento (a tall lead beside stacked stat tiles), BRIK (a progress figure, two stat tiles, achievements), a habit tracker (a small count ring), the OKR dashboard (a big percentage with its bar), the in-car 2x2 (one gauge per tile).

## Courses

The Courses view (`/my/learn/courses`) leads with "Pick up where you left off" (`ResumeCard`,
progress bar, one lead button) when a course is on the go, then the courses themselves, a line pointing to Progress for "Your learning" and "Milestones" (they moved there 2026-11-30, with the other numbers), and a line to Churchfront. Courses sit on a `.board` of `CourseCard`s: the
whole card is the link, the state is a word badge (Not started, In progress, Exam to take,
Passed), the job badge sits beside the job colour, and the bar is "Lessons done" with the best
quiz score as its status. A course page (2026-12-01) leads with the current lesson as a big card (`CourseProgressCard`: "Up next", "Start here", "Quiz next" or "Passed" as a word badge, the lesson title and line, minutes, the one "N of M lessons done" bar and the one lead button: Start the course, Carry on, Take the quiz, Read it again), then "All lessons" as numbered lesson rows (a
check in an ok circle when done, "Up next" on the next) ending in the quiz row. Since the 2026-12-05 polish the course facts live inside that lead card (see "Course pages, polish 2026-12-05" below); there is no separate facts column. A lesson is a
reading page (a measure of about 70ch) (`page-col narrow`) with the guide body, a sky "Watch on Churchfront" card, and a
footer whose lead button marks it done and moves on. The quiz shows every question as a
fieldset of 44px radio rows with a sticky "n of m answered" bar; results show the score in
words, the right answer in an ok row with a check and "Right answer", your own wrong pick
dashed with "Your answer", and the "why" line. A miss is neutral ("Not quite yet"), never red.
Rewards without shame (2026-11-23): Progress (Courses until 2026-11-30) shows "Your learning" (six week marks, this week outlined, a count inside a filled one; quiet weeks get kind words) beside "Milestones" (earned medals filled in ok colour with the date, the next two as dashed outlines). The course page is a path: 40px stops joined by a line that turns ok as lessons are done, "Done" and "Up next" as word badges, the quiz as the last stop with a medal. "Mark done" lands on the next page with a "Lesson n done" card (ok tint, check pops in, `SegMeter` of the course, rises in about 240ms). The quiz is one question at a time: a segment strip on top (44px tall targets, answered segments filled, the current one ringed), the question sliding in, and Back / "Next question" / "Check my answers" in the docked bar (there is no "Skip for now": the strip jumps; "Academy on a phone" has the stepper); a pass gets a medal that pops in. Reduced motion drops every movement. References (2026-11-23): Duolingo and Khan path and lesson-complete patterns, Pixlpin certificate and chapter-step cards, Churchfront's course page ("Up next", "Pass mark", quiz as the last lesson); Mobbin's free tier blurs the flow screens, so those were partial. No product copied, no points or leaderboard.

**Checks, the final exam and question types (2026-12-01).** Every question body is one shared component, so a lesson check and the final exam look the same. Pick one is a column of 44px radio rows; "Choose all that apply" says so under the prompt and uses 44px checkbox rows; "Put in order" is a numbered list where every row has Move up and Move down buttons (44px, named with the row's words, the new position read out in a live region; never drag only, WCAG 2.5.7). A lesson with a check ends with "Check what you learned": all its questions on one card and one "Check my answers"; a miss marks which ones were right and keeps your answers so you change only the others, with "Try again" right there; all right shows the whys and the lead button on to the next lesson. Such a lesson has no "Mark done". The final exam keeps the one-question-at-a-time stepper and its "Question n of N" counter, and its line says how many questions this try draws from the pool. Results show Right or "Not this time" as words (neutral, never red), the right answer in an ok row (for order, "Right order" beside "Your order") and the why. "Some questions are being checked" is one quiet neutral line on the course, the exam and a checked lesson. No timers, cooldowns or attempt limits anywhere.

**Course pages, polish 2026-12-05.** References: Canva Design School and Magnific Academy course pages (one lead card, an outline path), a searchable checklist pattern for the outline rows, and the Rover, Brainly and Noom quiz screens for answer rows and the verdict.

- **Course page:** the header is title, line and back only (no meta line, which wrapped badly on phones). Then one lead card (`CourseProgressCard`): a kicker with the job's icon tile and "Sound · Beginner course", the state word badge (Up next, Start here, Final exam next, Passed), the lesson as h2 with its line, the course `SegMeter` ("Not started, N lessons to go" at zero) and the one lead button (hidden under 1024px, where the `ActionBar` holds it). Beside it, from 1024px, a column of three facts: Reading time, Final exam (questions, pool, "N% passes, as often as you like") and Your best ("N tries, only you see this", or "Not taken yet"). Under 720px each fact is one row, label left, value right. Then the quiet "being checked" line, then "Course outline" (`CourseLessons`): a path of 40px stops, each row a link with the state word (Reading, Done, Up next, Passed) over the minutes, ending in the final exam row with its medal and "Best N%".
- **Lesson:** the header status says "Lesson n of N, about M min". One progress bar (the reading bar), one way on (the foot's button or the `ActionBar`); the old Up next card and ring are gone. From 1024px the aside is "This course": the same `CourseLessons` in `compact` mode with a thin course meter, the current lesson highlighted (it says Reading until it is done, then Done). "Practise it" is the trainer link's title.
- **Answer rows** (`QuestionField`): the native radio or checkbox is visually hidden and drawn as a letter key (A, B, C) or a square box with a check; rows are `--row-list` tall with an `--r-lg` radius; the picked row takes the accent border, `--accbg` and an inset ring, so the choice is clear without colour alone (the key or box fills too). `flat` drops the frame inside a card (lesson checks, with hairlines between questions); `big` is the stepper's larger prompt. The stepper's count reads "n of N answered" only, since the question already says "Question n of N".
- **Exam result** (`Quiz`): a verdict card with a 112px `Ring` (ok on a pass with the medal on its edge, sky on a miss, never red), "You passed" or "Not quite yet", "n of m right. N% passes. You scored N%.", the line and the XP chip; centred on a phone, two columns from 480px. "Your answers" is one card with hairlines between answers.

## Team news and email words

Team news (`/admin/news`, `/my/news`, the card on My Sundays) is a feed of wide dated rows (day left,
title and words right); pinned items carry a "Pinned" badge, "New" is an info badge, and the
audience shows as a badge only when the item is not for everyone. Update 2026-12-03 (wave 2.3, `team/NewsList`, shared with `/worship-team/news`): a card is the title, the "From", "New" and "Pinned" words, the body clamped by `ui/Clamp` (four lines on a phone, twelve from 1024px, "Read more" in place) and one footer line, the day at the left and the audience words at the right (`audienceWords`, shown for every item, so the audience badge is gone). "Write team news" is in the header menu (`PageHeader menu`, by capability), not a header button. Update 2026-12-05 (polish): the list is a FEED, not cards. One flat panel at a reading width (`--measure-wide`), an update after another with a hairline between; each leads with one line of facts (the day in semi-bold, "From ...", the audience words), then the title in full at `--t-lg` (it wraps, never an ellipsis) with "Pinned" (pushpin and word) and the "New" badge beside it, then the clamped body (six lines on a phone, twelve from 1024px). `EditThis` sits at the end of the facts line. With three or more updates `/my/news` passes `index`: from 1024px a sticky rail beside the feed (`.col-rail`) lists every update by day and title as jump links ("On this page", "New" in words); a phone has the feed alone, so nothing is only in the rail. The header status says "2 new", else how many updates. A second list under a section heading passes `level={3}` so titles keep the heading order. The email words editor
(`/admin/emails/<kind>`) shows the words beside a sticky preview from 1200px, with the fixed live
parts shown in their place as the locked block "The hub writes this part" (`content/FixedParts`, "Content polish"). Both use the content templates.

**Sending a post to the team** (2026-12-08, `/admin/news/<slug>`): one `Field type="checkbox"`, "Email and push this to the team", under the editor and ticked until the post has been sent; the same value rides on the Publish buttons (the sheet and the quick Publish), whose words follow it: "Publish and email 22" or "Publish, no email" (`newsPublishLabel`, 2026-12-11). Once sent the box is gone and a card says "Sent to the team" with the date and a count ("Sending to 23 people", then "Sent to 23 people by email"), never names. A live post never sent gets a "Not sent to the team yet" card with one secondary button, "Send to the team". No new component or token.

## Team news page (2026-12-08)

`/my/news` is no longer one long feed (this replaces the feed and the "On this page" rail described above for `/my/news`; since 2026-12-09 `/worship-team/news` and its post page draw the same `NewsFeed` and `NewsPost`, one design for every team: a `base` prop sets where posts live, `team/NewsList` is gone, and who sees what is still `readerFor` + `fitsReader`). Patterns borrowed from Mobbin: Basecamp's message board (a plain reading list, one row per post), Formula 1's news list (a featured card first, then rows with a small picture), Midjourney's updates (a quiet date heading per period) and Tabby and Superlist's date groups. Update 2026-12-09 (polish): from 1024px the featured card's picture fills the card's full height beside the text (`NewsFeed` `.lead`, object-fit cover), never a strip short of it; below 1024px it stays 16:9. On `/worship-team` the worship content leads and the AV crew sits last under a "Media booth" heading; `WorshipServices` tiles let the job cell shrink to its words so a job word never breaks mid-word; "Band needs you" is one `ListRow` per Sunday ("Needs: leader, voice, rhythm") with the rule said once.

- **Anatomy** (`team/NewsFeed`, `NewsThumb`, `NewsPost`; reworked 2026-12-09 after Nathan found a 64px cover unreadable on a mostly empty page): the list uses the page's full width. One `ui/FilterBar` row (view pills in a `ChipRow kind="views"`, the search box, "Sort"), then ONE lead card: the newest pinned post, else (newest first only) the newest post. From 1024px the lead is the cover at 16:9 in three fifths of the width beside the facts line, the title at `--t-xl`, a five-line excerpt and "From <first name>"; below that it stacks. Then any other pinned posts under a "Pinned" heading, then the date groups, each a grid of cards (`repeat(auto-fill, minmax(17rem, 1fr))`, one `--gutter` apart, so two to four across on a desktop and one on a phone). A card is one link: the 16:9 cover or drawn panel, the facts line (day, audience chip, "New" in words), the title at `--t-md` and a three-line excerpt. Patterns: Copilot's story cards and Skillshare's project grid (big picture over a short text block), Quartz's lead story (one wide item first). Audience colour always sits beside its word (`audienceShort`, `audienceTone`: a job keeps its job colour, a service its service colour). Pinned posts and the lead are not repeated in the groups.
- **Date groups** (`groupByDate`, church time): "This week" (from Monday), "Earlier this month", then a heading per month ("November 2026"), newest first; "Oldest first" reverses the groups and the rows. Groups glide with `listFlip`; nothing snaps.
- **Filters live in the address** (`?view=`, `?q=`, `?sort=`), read in the page with `viewParam`, never in the load; pills are `replace` links and the search box writes with `replaceState`, so the address stays shareable and nothing goes to the server. The pill row scrolls sideways on a phone, one row, no second menu. Team pills show only for teams with a post; "For me" only for people who do not see everything.
- **Empty and no-match states** are calm and plain ("Nothing matches that search", "Nothing here yet"); never red.
- **The post page** (`/my/news/<slug>`): a reading column (`--measure-read`, `--t-read` with `--lh-read`, so Large text enlarges it), a back link ("Team news"), the audience chip, the day and "From <first name>", the body drawn by `BlockBody`, then Older and Newer links. Built only from `ui/` parts and tokens; `ui:tokens` stays at zero.
- **Cover picture** (`NewsThumb`, one component for every size): the post page opens with a wide banner above the facts line, reserved as a box so nothing shifts (16:9 on a phone, 16:7 from 640px, `object-fit: cover`, `--r-lg`, loaded eagerly); the lead and every list card use it as their 16:9 picture (`feature`, lazy, square corners: the card clips them). The 64px square thumbnail is no longer used on `/my/news`. With no cover, or one that no longer passes the picture rule, the same box is the drawn panel in the audience's colour with the news icon (no words), so nothing is ever empty. Alt text is the library picture's own words, empty when it has none. The editor's "Cover picture" field is a thumbnail, its name, Change, Remove and "Add a new picture", with the "Nobody is in this picture" tick under it when a cover is set.

### Minutes banner (2026-12-09)

A news post can be meeting minutes: the editor's "Meeting minutes: date of the meeting" field stores `minutes` (yyyy-MM-dd) in the post's meta. With no cover picture of its own, `NewsThumb minutes` draws the reusable banner instead of the plain mail-icon panel: `static/news/minutes-banner.svg` (one vector drawing, 1600x900, crisp at any size and pixel density, so nothing is upscaled) under live words, "Meeting minutes" in `--t-xs` capitals and the date from the meta in `--t-display`, so the date is real text. The plate is brand navy with brand cream, light blue and web blue (from the brand kit defaults, `src/lib/brand.ts`), fixed in light and dark, three fanned sheets, an agenda with ticks, a paper clip, quiet ripple rings and a graph-paper grid; no people, no photos, so no release applies. Row-sized thumbnails show the drawing only, the words are for the lead card, the grid cards and the post banner (the same words sit in a visually hidden line for screen readers). A picked cover always wins. Emails: `minutesHero` (`email-hero.ts`) offers `static/email/news-minutes.png`, the same drawing at 1800x788 made by `node scripts/render-minutes-banner.mjs` (a mail app cannot show SVG); re-run it whenever the SVG changes. Design picks (Mobbin, checked 2026-12-09): Slite's Meetings doc (a flat illustrated plate above the title that every meeting doc reuses), Microsoft Loop's page cover band above a plain title, Evernote's What's new (pinned updates as picture cards over dated rows) and Canny's changelog (the date as the loudest fact of an entry), reduced to one flat drawing in the church's colours with the date as the big numeral. The page around it is unchanged: `PageHeader`, `FilterBar`, `Chip`, `Badge`, `BackLink` and the type, space and radius tokens, the same as every other hub list, with no new component.

## Emails (2026-12-08)

**Warm and complete** (2026-12-08): what is inside each member email lives in `server/member-blocks.ts`, drawn by both the senders and the test samples. Every team email gives its detail (the date card and job row where there is a day, an event card for shoots and meetings), its button or two, and one plain line of thanks. The frame shows the label once (over the title), puts two buttons side by side (stacked on a phone), writes the church's address and phone as quiet links of its own, and adds the invite band ("Know someone who'd enjoy this?", the `/try` address from the hub's origin, a `mailto:` share button, no tracking) to team emails only: never sign-in, enquiry or leaders' alerts.

**Email controls** (`/admin/emails/<kind>`): a "Sending" card (switch, day, time, test, Send now behind a `ConfirmSheet`), then the words beside the preview. A leader's picture replaces the built-in hero; their opening sits under the heading and their closing at the end. `EmailPreview` has a Light and Dark choice that forces the email's own dark rules.

Every email the hub builds comes from `src/lib/server/email-kit.ts`: the sign-in and enquiry emails, the Creative shoot-week email and alerts, the hub Friday reminder, and the Wednesday, Friday and monthly emails the previews show and `POST /api/emails` hands the script. A new email is blocks inside `layout()`, never its own HTML. docs/REFERENCE.md "Hub mail" has the sending side.

- **Patterns taken** (never a copy of any one sender): the code in its own quiet card with the expiry beside it, and the code first in the subject and preview line (the sign-in emails of the better developer tools); a short facts table under a heading, label left and value right (receipt emails); one picture across the top of the card for the friendly emails only (travel and booking emails); a quiet foot that says why you got it and how to stop it, the sender's address under the card (the big consumer senders). The UI reference library holds app screens rather than email bodies (a search for email turns up sign-in and check-your-email screens, which shaped the code card), so the rest come from the patterns above.
- **Frame.** 600px wide at most, a white card with 12px corners on the soft page `#EEF2F5`, then a navy band (`#1F3B47`) holding the on-dark logo (176 by 43, PNG at 3x) and, for the Creative emails only, a small label ("Creative team", "Creative leaders"). Under 600px the card goes edge to edge with 20px padding, buttons go full width and the two-column blocks stack. Under the card: the church name and address in `ink3`. No Studio credit in an email.
- **Type.** Geist where the reader has it, then Helvetica and Arial. Title 28px semi-bold, body 16px on 24px, small print 13px. An eyebrow (13px, blue, upper case) names the kind of email above the title.
- **Colour.** Navy `#1F3B47` for the band and headings, blue `#1B7EAC` for links and buttons (AA on white), sky `#2BA3D6` only in the logo. Status colours never appear: an email never says red or green.
- **Dark mode.** `color-scheme: light dark`, then every block carries a `k-*` class whose dark colours come from ONE map (`DARK`), written out three ways: `@media (prefers-color-scheme: dark)` (Apple Mail, iOS, Outlook for Mac), `[data-ogsc]` and `[data-ogsb]` (Outlook.com and the Outlook apps). Gmail inverts colours on its own, so the band and the buttons carry a `linear-gradient` background image (Gmail leaves images alone) and white text on them sits in the `g-scr`/`g-dif` blend wrappers, which keep it white after the inversion. The logo is drawn for a dark band, so it reads in both modes.
- **Buttons.** One main button per email at most, 48px tall, a VML `v:roundrect` for Outlook on Windows and a padded link for everyone else; the quiet button is a navy outline. A text link under a button gives the address for people whose button does not draw.
- **Hero picture.** Only `isPublicReady` library pictures or the approved static photos, always with width, height and alt words that describe the scene, never a person's name. Friendly emails only (Friday, Wednesday, monthly, shoot week); never on sign-in, enquiries or alerts.
- **Text twin.** Every email has one, built from the same blocks: headings in capitals, a button as its words and its address, the foot and the stop link at the end.
- **Never**: a tracking pixel, open or click tracking, a script, web fonts loaded from outside, an em-dash in the copy, a real name in a sample, or a picture with no alt.
- **Checking.** `/dev/emails` in `vite dev` and `scripts/email-shots.mjs` (light and dark, 680 and 375px). Specs in `email-previews.spec.ts` keep the dark rules, the Gmail blend, the VML button, the escaping and the stop link.

## Team directory and profiles

`/my/team` is ONE list, a row a person, so nobody shows twice (2026-12-06, after Nathan's "not the best use of space": the 2026-12-05 cards were mostly empty at desktop width and someone on two teams took two cards). Rows are by name; under a team chip that team's leads come first. A Setup coordinator's role word is "AV leader". Patterns from Contra, Okta and Gusto on Mobbin (one row a person, tags in columns, departments as a filter rather than sections).

- **From 720px** the list is one table-style box (`--sf`, `--ring`, `--r-lg`) with a quiet header row (`--sf2`, `--t-sm`, aria-hidden: Name, Teams, Jobs, Contact) and `--row-list` rows. Header and rows share one column template (`--dir-cols`), so the columns line up: 40px avatar, the person (name with a small "You" pill, one line under it with the role word in `--ink2` then the "what I do" note, cut with an ellipsis), their teams in words ("AV, Creative"), and EVERY job as a pill (no "+n"; a long list wraps inside its cell). From 1024px a fourth column holds `IconButton`s for Email and Call, only where the person shares them. The name is the row's link and its `::after` covers the row, so a press anywhere opens the profile while the contact buttons stay their own; hover is `--sf2`, the open person's row `--accbg`. The toolbar is ONE line from 1024px: the name box (12 to 16rem) and the filter chips beside it.
- **Below 720px** the same rows are the phone list (`--row-phone`, a hairline between: 40px avatar, name, the same line under it, the whole row one link). Jobs sit UNDER the name, at the left, as `JobChips compact` (so a long name is never cut to make room for them): at most two chips with the short word in the job's colour ("Sound", "PP", `JOB_SHORT` in `profiles.ts`) and "+n" for the rest, filled for Trained and dashed for Training; the full job name and level are in the words a screen reader hears, so a job never rests on colour or an icon alone. The filter is a `ChipRow` at every width (Everyone, AV leaders, one chip per team with anyone on it ("AV team", `team:<id>` in `filterPeople`), one chip per job with its icon; each word with how many it would show); the 2026-12-03 "Show" dropdown is gone, so there is one filter control (the tour's `directory-filters` anchor is on the row). Nothing matching draws `EmptyState kind="filtered"`, whose button clears the chip and the name box. The "Your card is only your initial so far" prompt is one quiet line on the page surface (a small icon, the sentence, a "Set up my profile" button; the second sentence and the icon appear from 640px), never a tinted block.
- **A row's menu** ("Context menus"): `use:contextMenu` on the row (`links` set to the row's own address, so the mail and call links keep the browser's menu) with `linkMenu`: Open, Open in new tab, Copy link, then Email, Call and Copy email address only where that person shares the detail (so the menu never offers what the page would refuse), then "Edit my profile" on your own card or "Open in People" for a `rota.read` reader. Every item is already on the profile.

A job chip (`profile/JobChips`) is the job's colour, an icon, the job's name and "Trained" (filled) or "Training" (dashed outline), so it never rests on colour.

The profile panel is `ui/Sheet side="right"`: a bottom sheet on phones, a side panel from 1024px,
open state in the address (`?who=`). On your own card the Sheet footer holds "Edit my profile" (the footer is drawn only for your own card; `Sheet` drops a footer that rendered nothing). Order: 96px avatar with roles, jobs, what I do,
about, fun fact, "Get in touch" (large tap-to-email and tap-to-call rows, only for switched-on
fields, else one plain sentence), then, for a `rota.read` reader only, "For leaders" under a hairline
(`profile/LeaderGlance`, 2026-12-09: Nathan wants one page with leader extras, not the same person
twice), then the leaders' hide buttons. Words are plain text (`white-space: pre-line` for the bio),
never linked.

- **For leaders** (`profile/LeaderGlance`): the heading with a status chip when not On rota and an "Under 18" chip (`minors.read` only); Training (a row per job they are Trained on, Learning or have started (the Training tab's "Not trained" reads as not on it): the job name beside a stripe in the job colour, the level as a `Badge` ("Learning", "Trained", "Not yet", never red), "n of m steps", and, until Trained, "Next: <step>" with a "Sign off" link to the Learning tab for a Sunday step of an AV job when the reader has `rota.edit`); Sundays ahead (four, a short date then the jobs, Standby, Learning or Away in words); the Roster email (or "Kept off this panel" for a locked under-18); the Training tab note; then "Open full profile" (secondary) to `/admin/people/<rota name>`. It asks GET `/my/team/leader?who=` when the person opens and says "Getting their training and Sundays" meanwhile, so the list never waits on it. Read only: every write stays on the People page.

**Church staff** (2026-12-03, `profile/StaffList`) sits under the team, after any empty state: a `SectionHeader` ("Church staff" with a count and a one-line lede), then the same rows as the team list (2026-12-06; one box, `--sf`, `--ring`, `--r-lg`, a hairline between): a 40px `Avatar` (the person's photo from `/staff-photo`, else their initial on a tint), the name in semibold and the job title at `--t-sm` `--ink2`, and a tap-to-email line (mail icon plus the address, `--acc`, `--btn-h` tall, `--tap` under `pointer: coarse`, one line ending in an ellipsis only when there is no room, the full address as its tooltip). Below 720px the address sits under the name (`--row-phone`); from 720px a row is `--row-list` with name and title on one line and the address in its own column at the right. The text column can shrink, so 320px and Large text wrap rather than scroll. No chips, badges or profile sheet: staff are not team members. The editor has a "Photos" block under the list (`profile/StaffPhotos`: Add, Replace or Remove photo per person, with the avatar crop). It follows the name box (name or title), hides under a team, job or AV leaders filter and when nothing matches, and rises in and out with `rise`. The editor's preview (`/admin/content/staff`) draws the same component.

`ui/Avatar` draws a photo, an emblem (`ui/Emblem`, original shapes) or the initial, on `--accbg`
or a job colour (sizes 32, 40, 56 and 96; `face` overrides the lookup). Never use it, or a member's picture, on a public page. My details puts the three
profile cards beside the rota forms from 1280px.

## Record pages (2026-12-01, UI pass 4)

One thing on one page (a person, a job path, the roles screen) is a record, not a wall of forms.

- **Person** (`/admin/people/<rota name>`): the header holds the key facts as chips (status, Under 18 when marked, each job they are trained on or learning as a `TrainingChip` with the job in words, "Signed in ..." or "Not signed in yet") and ONE primary, "Sign off the next step", shown only when the next step of the job in view is a Sunday step and the viewer has `rota.edit`. Email and Say thanks are secondary. Under it `ui/Tabs` at every width, in the address as `?tab=` (`stay`, so a reload or link keeps it): Overview (how to reach them, wishes, on the hub, thanks), Learning (Training at a glance and Academy level beside the path; on phones the path comes first), Sundays (next Sundays, recent swaps), Care (First Sunday and Under 18; only when the viewer has `newcomers.manage` or `minors.read`; its label carries the count of supervision prompts plus a missing buddy).
- **One sign-off sheet**: every unsigned Sunday step has a "Sign off" button (primary on the next step, quiet on later ones) that opens the same `Sheet` with the job, the step, "Which Sunday it happened" and an optional note. Signed steps show "Take the sign-off back" (quiet). The actions (`?/signOff`, `?/undo`) are unchanged.
- **Under 18 behind a button**: an unmarked person shows one sentence and "Mark as under 18", which opens a sheet with the month and year. The marked card (guardian, consent) is as before and still only reaches `minors.read` loads.
- **Job path editor** (`/admin/paths/<job>`): the steps are a list of two-line rows (kind, "Signed off by a coordinator" when it is, where it points; then what to do) with ONE step open at a time for its fields and Move up, Move down, Remove, Done. A new step opens itself with focus on "What to do". Title, the introduction (folded behind "Add a few words before the steps" while empty) and History sit in the right column; the save form only carries hidden fields and the save sheet, so History's restore forms are not nested in it.
- **Roles and access** (`/admin/people/roles`, rethought 2026-12-10; patterns from Sentry and Zendesk team settings, Jira's role menu and Luma's phone menu): a setup problem is a calm "Before everyone can sign in" card (info icon, ink text, no alert role), never red. Then a search box and filter chips, then ONE `DataTable`, a row per person: change a person where the person is, never in a form somewhere else. A team is a compact select in its column (`AccessSelect`: Not on it, Member, Leader; a Leader select wears the accent border; a place from the rota offers no "Not on it" and its tooltip says why, and in the person's sheet the option reads "Member, from the rota"); Extra access is a `Menu`. A change saves at once and says so in a toast with Undo. On a phone the row is the name, the sign-in line and a one-line summary (a `phoneOnly` column); a tap opens the person's `Sheet` (`SettingsGroup`s: Teams, Extra access as `Switch`es, What they see). The header's one button adds someone not on the rota. History sits behind a quiet "Taken away (N)" button.
- Patterns (never looks) from: Contra and Base44 profile pages on Mobbin (header with facts, tabs under it), Aboard's employee dialog in the local catalogue (one sectioned form in a dialog), Notion's setup checklist in the local catalogue (a step list with one line per step). No catalogue or Mobbin screen loaded for permission screens: the radio-card role picker is the hub's own.
- **Polish pass (2026-12-05):** the person Overview packs its cards down the columns (`AutoGrid pack`: contact, wishes, On the hub, Jobs, Next Sundays, Thanks), so the whole record is one screen with no hole beside a tall card. "What they see" is its own fifth tab (`?tab=sees`): the preview is wide and long, and in a column of the Overview it pushed Jobs and Next Sundays three screens down. Table columns that hold an email, a services phrase or a state chip carry a `minWidth`, so a row is one line and no address breaks mid-word (Roster, Church overview).

## Serving milestones and safeguarding dates (2026-12-04)

References: the local UI catalogue was searched for expiry, renewal, certificate and milestone screens; it only holds card-expiry forms and one learning-milestones list, so no tracker pattern was borrowed. The pattern used is the hub's own: a plain list of rows with one status word beside a date, and a single quiet moment through the existing game layer (milestones).

- **Milestones** reuse the game layer whole: two `BADGES` rows (`year-1`, `sundays-100`), so the moment, the badge shelf, "close to earning" and the Celebrations switch need no new component. The leaders' side is one "Needs you" row (kind chip "Milestone", calendar icon, first name and words), never a list of everyone, never a count across people.
- **Safeguarding dates** (`/admin/people/safeguarding`, redrawn 2026-12-05): one `DataTable` of people (person, training, done, runs out, one state chip, a quiet "Take off"), with filter chips in its toolbar (All, To renew, Up to date, each with a count; a training filter once there are two trainings). The chip is `ok` Up to date, `info` Runs out in N days, `warn` Ran out N days ago. "Add a date" is the header's one primary and opens the four fields in a right-hand `Sheet`; "Trainings" beside it (secondary) opens the list of trainings and its add field in a second sheet, one at a time. Phone rows under 720px. With nothing kept the `EmptyState` fills the panel and opens "Add a date". Never red, never "overdue" or "expired", never a policy sentence; the page lede says the hub only keeps dates. No horizontal scroll at 320px.

## Looking at a child's hub (`ActingBar`, `ActingSwitch`, `GuardianCard`)

- One neutral bar above the page while a guardian is acting: "You're looking at <first name>'s hub" and a "Back to my hub" button (a POST). Plain surface tokens, no red, no pulse, never dismissed while it holds; it is drawn once in `AppShell`, not per page.
- The switch lists "My hub" then each child by first name (account menu, the phone More sheet, Settings under "Children"). It is a form post, so it works without script. A guardian with no hub of their own lands on the first child and the list shows only children.
- Chat and exams are not hidden by tricks: the nav leaves them out and the route refuses. A refused page uses the calm sentence "<first name> can do this when they sign in themselves."
- "Add my child" on My details is a small card: first name, the jobs wanted and one button; linked children and open asks sit under it as rows, each with "End" in words. Never shown to an under-18.
- Sign in for a child: a quiet text button under the sign-in actions, "My guardian gets my emails", swaps the one email field for two (the guardian's email, the child's first name) in the same big-field style; it is never a second lead and the next screen is the same. "Sam's devices" (`ChildDevices`) is a short list (device, last used, shared computer) over one secondary "Sign out everywhere" button, on the leaders' Linked card, My details (each linked child) and My details while looking at a child.

## Under 18s (`src/lib/components/minors/`)

- `Under18Mark` is the one marker (shield, "Under 18", info hue). `ConsentRow` and badges say "Agreed", "Not agreed" or "Not recorded" with an icon and colour; never red.
- `SupervisionList` sits under a "Check supervision" heading; each row names its kind with the facts under it. `SupervisionCard` caps the list above a working page.
- These components take data only from `minors.read` loads (`OwnRecord`: the person's own, no guardian details).

## Shoot board

**Portfolio pass (2026-12-05).** The header status is the count ("2 coming up, 1 with a spot free") and, for `shoots.manage`, "Post a shoot" is the one primary (the docked bar on a phone). Under the tabs the page is `today-cols`: the shoots on the left, and from 1280px "What I have" and **On the day** (`creative/OnTheDay`: the photo and video field cards and the shot spots as 48px link rows with a one-line hint, moved out of the header's More) on the right; below 1280px they follow the list. Each shoot is a `creative/ShootCard`, not a day-grouped `ListRow` (the date tile already says the day): the `DateTile`, the title wrapping (never cut), the time and place as icon facts that wrap word by word, the kind badge, the spots as overlapping 24px faces (first names in `title` and hidden words, yours ringed in ok, an open dashed ring per free spot, up to six then "+3"), the state chip, and "Take a spot" at the end (under the words on a phone). A shoot you hold has an ok edge on its left. The title's button covers the card, so a press anywhere opens the details sheet; a right-click or long press gives Open details, Take a spot, your Field card and "Add just this one to my calendar" (only what the page already offers). Shot spot names on the map clamp to three lines at a smaller map size so a label is never cut mid-word. Picks: Luma and Partiful event cards (faces with open seats), Linear's issue rows (one action at the end), Apple Fitness+ "Up next" side rail (On the day), local catalogue "Event list cards".

`/my/shoots`: `ui/Tabs` (Upcoming, Mine, Past, each with its count) over a `ui-list` of `ListRow`s, never columns. A row is a 48px date block (day over month), the shoot title, one meta line (day, time, place), then a status line of badges: the kind in its job colour (`photo` or `video` tone, always beside the words "Photo", "Video" or "Photo and video") and one state badge ("2 spots left", "Full", "You have a spot", "You uploaded"). The one action is a `Button` that opens a `Sheet` (shot list as plain lines, first names of who has a spot, Claim or "I can't now" or "I've uploaded"). Full and closed are neutral badges, never red. **Wave 2.3 (2026-12-03):** the views are `Tabs phone="chips"`; a row leads with a `DateTile` in the kind's colour and its states are `StatusChip`s ("Pictures not up yet" is the neutral not-yet outline on a past shoot the reader holds, never a notice). A one-kind shoot with a free spot is taken from the row in ONE tap ("Take a spot": the same guarded claim, then the toast "You have a place." and the row's words change in place; a spot that has just gone says so in a calm toast), with a chevron `IconButton` beside it for the details; a both-kinds shoot opens the sheet at "Which would you shoot?". The sheet opens from the right from 1024px (`side="right"`, light veil), starts with label-over-value facts (`events/Facts`: When, Where, Kind), gives a holder the receipt ("Add just this one", `/my/shoots/shoot.ics`, a 404 unless the reader holds a spot) and keeps the ONE primary in its footer ("I'll take a spot" or "I've uploaded"); "I can't now" stays a quiet button in the body. "Post a shoot" is in the header's "More". `/admin/shoots` is the content list template (`ContentList`: search, Coming up, Past, Archived, one "Post a shoot" primary) with one sheet for post and edit.

## Shot lists (2026-12-06, `docs/SHOOT-DAY-PLAN.md` parts 1 to 4)

One reader, one component, one editor; the shoot's `brief` stays plain text (docs/REFERENCE.md "Shoot board" has the conventions and the tick rules).

- **`components/shoots/ShotList.svelte`** is how a shot list is drawn everywhere. Section headings carry the time in `--font-num` tabular figures and a "Now" `StatusChip` on the section that fits the clock. Each shot is a row on a three-column grid: tick box (only when ticks are on), a FIXED chip column (`--chip-col`), and the words, so every shot's words start on one line and a wrapped line hangs under the words, never under the chip. Chips are `StatusChip`s from `semantics.ts` (`job-photo`, `job-video`, `shot-both`, `shot-detail`), always icon plus word; the must-have is `shot-must` (star and "Must have") under the words; notes are `--ink2` at `--t-sm`. The row is one button (`role=checkbox`) when the viewer may tick: 44px under `pointer: coarse`, a ring on focus, "Got by Sam" in `--t-xs` beside the star. A shot not got yet is plain, never red or amber. The filter is `ChipRow wrap` ("Show", All, Photo, Video, each with its count) and the progress line is `ProgressBar` ("8 of 25 got"). Tokens only (`ui:tokens` counts it at zero).
- **`ShotListEditor.svelte`** (`src/lib/shot-list-editor/`: `schema.ts`, `convert.ts`, `commands.ts`, `view.ts`; its own two-node ProseMirror schema, heading and shot, with the tag and the star as attributes; the existing prosemirror packages only, loaded by dynamic import on mount) shows the list as it will look while it is typed: `Photo: ` (and Video, Both, Detail) at the start of a line becomes the chip, `! ` marks a must-have, a line ending in `:` then Enter becomes a heading, bracketed words are drawn quiet (decorations; the text is untouched), Backspace at the start of a line takes the tag, then the star, off (and turns a heading back into a shot), and pasted text is read with the same reader (a single plain line pastes as typing). On a phone, Enter and Backspace come as `beforeinput`, not keydown, and the chip sits outside the line's text, so a split the browser made itself would never be read back: the view answers `insertParagraph`, `insertLineBreak` and a line-start `deleteContentBackward` with the same commands (`beforeInputCommand` in `commands.ts`) and cancels the browser's edit; keep it and its spec. The toolbar is worded buttons (Heading, Photo, Video, Both, Detail, Must have; `aria-pressed`, `aria-keyshortcuts`, the key in the tooltip: Ctrl or Cmd with Alt and H, P, V, B, D, M) that keep the editor's selection (mousedown is not taken). It saves plain text with `serializeShotList` into the form field (`name="brief"`), so the server, search and everything else are unchanged; "Edit as text" swaps to the plain box, which is also what shows before the editor has loaded and with scripts off. Changes made outside it (a template was picked) reload its document.
- **Tricky bits** are `Chip` toggles in the form (a hidden field holds the comma list) and `StatusChip` links on the sheet, wording from `SITUATIONS`; **Pictures up by** is a date field with a suggestion, and its words are neutral ("Upload by", "Was due").
- **Shoot templates** are an editor like Church staff (`ContentEditor`, `EditorFrame`, `ListEditor`, `SaveSheet kind="shoot-template"`, `HistoryTable`).

## Sunday prep

`/admin/prep` (what we need, redrawn 2026-12-05): ONE flush `Card` that is a table of Sundays, never a card per Sunday. Each Sunday is a `section` with a grey head row (the day, "series · Preaching: first names", a summary in words such as "2 waiting, 1 in", then "Add the usual four" quiet and "Add one" secondary) and its needs as rows under it on one shared grid (CSS subgrid, so every column lines up down the page). From 1280px the row spreads into columns with a header row (What, From, Service, Due, Status); below that the from, service and due words fold into one meta line under the name. A Sunday with nothing on it is the head row alone, reading "Nothing asked for yet": one quiet line, never an empty card. With nothing on the list at all the page is ONE `EmptyState`, centred in the panel (its action adds the usual four for the next Sunday). "Add what we need" in the header opens the sheet (right side from 1024px) with a "Which Sunday" choice. A row has the thing in bold, a three-way status control (Waiting, In, Not needed: a `role="group"` of one-press forms, `aria-pressed`, 40px, 44px on touch, selected in the sky tint), a neutral "Within a day" `StatusChip` when it applies, then Edit and Remove. Under 640px the Sundays are a list of weeks that fold: the nearest Sunday is open, the rest show their head row and open on a press (`aria-expanded`, a grid-rows fold through the motion tokens). "Waiting" and "Within a day" are neutral, never red or amber.

`/admin/prep/series` and `/admin/prep/loop` are the content list template (`ContentList`: search, three views, one primary, one sheet for add and edit); the series page has a strip of the next twelve Sundays above its table, and both pickers use `MediaChoiceSheet` (a picture with no release is listed with "no release: tick nobody is in it", and its thumbnail shows only to people who may open the library). Moving a slide is an Earlier and a Later button, never drag. The loop page leads with "On the loop today" (2026-12-05): a headed `Card` holding a filmstrip, an `<ol>` of 16:9 frames in loop order that scrolls sideways inside the card (never the page; it takes keyboard focus so arrow keys scroll it). A frame shows the slide's picture when it has one (else its kind's icon on a tint), its place and seconds as two small pills, the title on one line and "kind · ends <day>". "Open the player" and "Download as a ZIP" sit in the card header from 640px and under the strip on a phone.

`/my/series` (redrawn 2026-12-05, `content/SeriesCards`): the series on now is one lead `Card` (artwork once Done at 16:9 beside an "On now" chip, the title, "Sunday 3 of 5" and who preaches by first name) with every Sunday of the run as a strip of steps: a number or a tick, the date, and its place in a word ("Done", "This week", "To come"). This week's step wears the sky tint and an accent ring, and the word carries it, never the tint alone; a long run wraps to a second line. "Coming up" is a `SectionHeader` with a count over cards that fill the width (as many across as fit, one column on a phone): "Starts in 3 weeks" or "Starts this Sunday" in small bold words, the title, the Sundays and how many, who preaches; a card shows its artwork only once there is some, never a drawn stand-in. It never carries the art due date or status. Nothing yet is one `EmptyState` centred in the panel.

The player `/loop` is the one signed-in page with no frame: black edge to edge (`raw-ok` on its two true-black and light-grey values), the picture `object-fit: contain`, a 400ms fade that is a plain cut under reduced motion, the pointer and the "Slide 2 of 6" line fading after four quiet seconds, F full screen, Space pause, arrows step. A clip plays to its end; with one slide it loops. It asks again every five minutes so an ended slide drops off.

**Pipeline view (2026-12-04, `team/ShootPipeline`).** A fourth tab, "Pipeline" (no count), read only. One bordered row per recent shoot: a `DateTile` (no job colour), the title over its start time, and one summary `StatusChip` ("Waiting on releases" as `state-waiting`, "All posted" as `state-done`, otherwise the neutral not-yet outline). Under it the six steps as an `<ol>`, each a `StatusChip variant="text"` with the step's word and its count as the detail line: a tick for done (`state-done`), a half circle for part way (`state-waiting`), the outline circle for "Not yet" (`state-not-yet`). Shape and word carry the meaning; a rule over each step is dashed when nothing is there, solid ink when done, and the step that waits gets `aria-current="step"`. Two across under 480px, three to 1024px, all six in one line from 1024px. Never red, a held picture is a count ("1 released, 2 held"), no names. "Add many at once" and the media edit form carry a "From which shoot?" select ("Not from a shoot" first). Picks: Crumbl's order tracker (a run of step nodes joined by a bar), X Card's shipping steps (each step a word with a small line under it, stacked on a phone), Zara's order status words under the bar, Grubhub's "Status / Delivered" label over a big word and sweetgreen's calm "running late" strip with one action (the Needs you row's tone).

## Team to-dos

**Open to take, beside your own (2026-12-05).** On Mine, from 1024px, the first six open to-dos sit in a rail beside the table under "Open to take" with a count and "See all" (the Open view): one `ListRow` each (title, day in calm words, kind) with a "Take it" button that posts the same guarded take. On a phone the same list sits under your own. The header says "2 yours, 3 open". The "Who has it" column is left out on Mine, where every row is yours. A row's context menu is the same on the table (`DataTable rowmenu`) and on a phone row (`ListRow menu`): Mark done, Take it, then what the More menu holds; nothing a person may not do is listed.

**Desk layout (2026-12-05, `team/TodoDesk`).** The page is one component. From 1024px it is a `DataTable`: a tick, the to-do, who has it by first name ("You", "Nobody yet"), the day in calm words ("Was due Wed 2 Dec", never "overdue", never red) and its kind with a "Routine" chip; "Take it" is a button on an open row and the rest (give back, open again, hand to, edit, take off the list) sit in the row `Menu`, which posts the page's own form actions. The views kept in the address (`?tab=`: Mine, Open, Everyone, Month, Done, Routines) are link chips in the table toolbar beside a find field, never a second strip. Below 1024px the same rows are a card list with a 44px tick and "Add a to-do" docks in the `ActionBar`. Add and edit are a `Sheet`; an empty view fills the panel and carries the add button.

`/my/todos`: Mine, Open, Everyone, Done as `ui/Tabs` (chips on a phone), leaders also Routines. One `ListRow` per to-do: title, a calm line (date words from `dueWords`, who has it), a kind `Badge`, and the one action at the right (Done for yours, Take it for an open one) beside the chevron that opens a right `Sheet` (note, give back, leaders' edit form). Adding is a sheet too, never a page. A passed date is neutral words, never red; "Open" being long is not a fault. Original layout: the list-row and sheet patterns of the rest of the hub, with the sheet-from-the-right edit of task apps, no board and no drag.

## Events rota

**The team page, redrawn (2026-12-05).** A row on `/my/events` leads with the start time as a block (`events/EventTime`: the day is already the heading over the row, so the date is not said twice), then the title, one muted line (time, room, team in a word) and the crew in a line (`events/EventCrew`): one pill a role with who has it by first name, an open place as a dashed outline with the word "open" ("2 open" when a role needs several), your own as "You" beside a tick on the row tint. The row's button names the role ("I'll do Door"; "I'll do this" when the name is long). From 1024px a rail, "Your places", lists up to five events you hold a place on (day and role), each opening the sheet, with "See all" to Mine; a phone has the Mine view instead. The header says "1 place is yours". A row's context menu (`ListRow menu`): Details, "I'll do <role>" or "See roles", and for a place you hold "Add to my calendar" and "Give it back". Both claims are the page's own actions (`?/take`, `?/giveBack`), nothing new.

Leaders' page (2026-12-03): a draft shows a neutral "Draft" `StatusChip`; a row the reader cannot change says "View only"; the duration chips (1h, 2h, 3h, All day) sit under Ends; "Copy this event" is in the row's More menu. Meetings rows lead with the day number, weekday and month, then time and place in grey, then the title.

`/my/events` follows the shoot board: `ui/Tabs` (Upcoming, Mine, Past with counts) over `DayGroups` of `ListRow`s, never columns. A row is the title, one meta line (time, room), then a neutral team badge in words ("AV", "Worship") and one state badge ("2 places open", "Full", "Over", or "You: Camera" in info). The one action opens a `Sheet`: day and time in bold, the notes as plain lines, then "Crew" as a `ui-list` of roles (name with "1 of 2" when more than one, who has it by first name, a neutral "Sound trained" badge when the role is tied to a job) with "I'll do this" on the roles the person may take, and "I can't now, give it back" under them. A role for someone trained says so in a calm line, never red. **Wave 2.3 (2026-12-03):** the views are `Tabs phone="chips"`, a row leads with a `DateTile`, and with exactly ONE open role the reader may take the row's button is "I'll do this" and takes it in one tap (the same guarded claim, the toast "You have a place.", a chevron `IconButton` beside it for the details); more than one is "See roles", otherwise "Details". The sheet opens from the right from 1024px, starts with `events/Facts` (When, Where, Team, Notes as label over value), keeps the one-role "I'll do this" in its footer, and gives a holder "Add just this one" (`/my/events/event.ics`: their own roles, times and room, never the notes or another name; a 404 unless they hold a place). "Add an event" is in the header's "More". "Your events" on `/my` is a headed `Card` of link rows under "Your next Sundays".

`/admin/events` is the content list template (`ContentList`: search, Coming up, Past, Archived, one "Add an event" primary). Coming up mixes three kinds in date order, each named in the Team column so colour is never needed: a team word for hub events, "Shoot board" and "Special service" for the read-only rows (their one action opens the shoot board or Sundays). The add and edit `Sheet` holds the event fields and "The jobs it needs" (below). "Crew" opens a second `Sheet`: per role a small heading with "1 of 2" and the job badge, the people as `ListRow`s ("Took it themselves" or "Put in", a neutral "Learning" badge) with "Take off", and a "Put someone in" `RowSelect` while places are open. Crew changes save on the pick (2026-12-10, admin rethink): picking a person puts them in at once and Take off removes them, each with a toast and Undo; the same `RowSelect` sits in the row's Crew cell for its first two open roles, and Publish and Archive on a row are buttons with a toast (Archive has Undo). All of it posts to the page's own guarded actions through `src/lib/events-crew-client.ts` (never a new writer; the add and edit `Sheet` keeps its Save because it edits several fields at once).

**Events on the job lists and places (2026-12-14, flexible services step 8).** The Add sheet starts with "Start from" (a `select` with "A service" and "An event" groups; the hint says nobody is put on). "Room" is a "Place" `select` of the saved places, "No place yet" and "Somewhere else", which opens one "Where" field with `transition:expand`. "The jobs it needs" (`events/CrewLines`) is a row per role, the pattern of a count list (ClassDojo "Add spot", Planning Center needed positions): the role's name, a badge saying who can take it ("Trained only", "Camera trained" when the role has a name of its own, or "Anyone"), a `CountStepper` and a take-off `IconButton`, then one "Add a job or a role" select listing the team's jobs first, the other teams' by team, and "Another role, anyone can take it". The stepper stops at the number of people already on the role. No drag, and nothing wraps at 320px. Picks: Luma and Partiful event cards (time and place first), Plain's "My / All" task lists with assignees (the Mine tab), Apple Music's event detail (details first, the list beneath).

**A shared event (2026-12-14).** The Team column and the sheet's badge name every team on it ("AV and Creative"). A leader edits their own teams' job rows; the other teams' jobs are one quiet line under them ("Also on it, for their own leaders to change: ..."), and in the Crew sheet their roles show who is on with "AV's leaders fill this one." instead of a picker. No disabled controls. Publish, Archive and Copy show only to the starting team's leaders, who are also the only ones with the Team field.

Slice 2 adds no new layout, only existing parts: a "Check supervision" `SupervisionCard` (the `supervision` hue, never red) above the `/admin/events` list when an event's whole crew is under 18 (`minors.read` only); `?crew=<id>` opens that event's Crew sheet (Needs you, For you and the prompt link there); in "Put someone in" a worship band member off the rota is "Pat (off the rota)" after the team; and `/worship-team` gets a headed "Your events" `Card` of `ListRow`s in its rail (title, then "Sat, Dec 13, 7:00 pm, Sanctuary. Keys"), rows linking to `/my/events?open=<id>` only for people who can open it, else one calm line "To change a place, ask the worship leader." Search results use `find-event` (calendar on indigo, "Events").

## Brand kit and galleries

Pages: `/my/brand` (`BrandKitView`), `/my/galleries` (`GalleriesView`), `/my/galleries/<id>`
(`GalleryView`), `/my/galleries/<id>/edit` (`GalleryEditView`), the outside link page
`/gs/<token>` (`SharedGalleryView`, public group, the `/go` frame rules), and the editor at
`/admin/content/brand/<list>` with a Files shelf. Redesigned 2026-12-05 (audit work package 6).

Leaders' way in (2026-12-10): with `brand.edit` each card's header carries one "Edit" link to that
list's editor (Logos, Colours, Fonts, Templates, Do and don't, Voice), instead of one "Edit the
kit" item hidden under the page's More. Every logo, swatch, font and template has a row menu:
Download, Copy the code, Get the font or Open (the same as its button), and "Edit in the kit" for a
leader.

Portfolio pass (2026-12-06): a gallery in the list is a card on the surface: a mosaic cover of up
to three of its first four ready pictures (`coverSets`: one fills it, two sit side by side, three
are one big and two stacked), the name wrapping between words, the note in two lines and the
picture count at the foot. One across under 480px, two from there, then as many 17rem cards as
fit. A card's context menu offers the link's own items, "Download all (n)" and, for leaders,
Edit and Share with a link. A picture in a signed-in gallery offers Open and Download
(`GalleryGrid menu`); the `/gs` page passes no `menu`, so a visitor never gets one. The brand
kit's colours spread their rows from the count (`even`: six are three and three, never five and
one), two across on a phone, up to four in a middling card and six in a wide one (container
queries on `.colours`), and Voice and Do and don't items keep to the top of their row.

- **Brand kit page: a reference page, not a stack of cards.** Sections in one order (Logos,
  Colours, Fonts, Templates, Do and don't, Voice), each a headed block with its own icon from
  the `brand-*` keys in `semantics.ts`. A `PageAside` holds "On this page", an index that
  marks the section in view; folded (below 1024px) the index is a row of anchor chips under the
  header. Logos are tiles (the mark on its panel, a logo made for dark backgrounds on a dark
  panel in both themes) with the name, format and a Download button under the words. Colours
  are a swatch grid: the colour, its name, and the hex as a button that copies it ("Copy
  #HEX"), so colour never carries meaning alone. Fonts are specimens (the name, a sample line
  in the mono token when no file can be loaded, what it is for, a link, never a font file).
  Templates are a file list (name, format, size from 480px, Open or Download always visible).
  Do and don't are two columns, each headed by its word; Voice is a grid of short cards. Read
  only; leaders get one "Edit" link on each card's header (2026-12-10). Copy and index controls are `--btn-h`
  tall (44px on touch).
- **Galleries.** The list is cover-led: a grid of 3:2 covers with the name and picture count
  under each (leaders also see who it is shared with), two across on a phone, then as many as fit from
  640px (13.5rem minimum, never more than six). "New gallery" is the header's one button
  and opens a `Sheet`. With no galleries the empty state fills the panel and names the next
  step. The gallery page has a status line (count, who it is shared with), one primary
  "Download all (n)", and a menu (Edit, "Share with a link"). The grid is `GalleryGrid`: even
  rows where each picture keeps its shape (row height 6.5rem, 8.5rem from 480px, 12rem from
  640px, 13rem from 1280px; the last row is not stretched), each tile a button. The lightbox
  is a native `<dialog>`: focus is trapped and returned, Escape closes, left and right arrows,
  the two round buttons and a swipe on touch all move between pictures; under 40rem the
  buttons sit under the picture, never hidden. It is the one dark surface and uses `--black`
  and `--white` in both themes. Motion is a tile scale only, off under reduced motion.
- **Edit.** Two columns from 1024px: Pictures on the left (library search, each picture a
  toggle with `aria-pressed` and an "In gallery" or "Add" word on it, one "Save pictures"),
  and a settings column (Details and who sees it, Share outside the hub, Put away), each with
  its own save. Sharing is a right `Sheet` ("Share with a link"; `?share=1` opens it from the
  gallery page): who it is for, how long it lasts, the new address shown once with a copy
  button, then the links with "Turn off". Never red: put away and turned off are plain words.
- **Outside link view.** The public look (`--pub-*` spacing only), the gallery name, the
  count, one "Download all" and the same `GalleryGrid`; no hub navigation, and it never
  writes.
- **Never cross.** Only `isPublicReady` pictures, at pick time and at view time; captions
  never name a person; no download count beyond one number.
- **Picks** (patterns only, none copied; Mobbin, 2026-12-05): Air's brand page and VEED's
  brand kit (colour tiles with the hex under them, a section index), Air's boards (cover-led
  grid), Midjourney's even-row grid. The local UI library on G: was not searched for this
  pass.

## Media requests

**Your requests, redrawn (2026-12-05, `requests/MyRequests`).** The list is two headed groups, "In hand" and "Finished", each a flush `Card` of rows. A row is the title and its facts, "Take it back" at the right while a leader has not opened it, then a track of the four steps (New, Accepted, In progress, Delivered): a bar and a word per step, the steps behind and the current one in the accent, the current word bold, with "Step 2 of 4: Accepted" as its name for a screen reader. "Not this time" leaves the track and is a neutral chip. Under it the sentence for that stage, the leader's note in a tinted block, and the details behind `Clamp` ("Show more"). On the team page (`rail`) a rail from 1024px, "Ask for", lists the five kinds of work as rows (the kind and its hint); a press opens the form with that kind picked, and one paragraph says what happens next. A row's context menu holds only what the row offers (Take it back, Open a picture); a row with neither keeps the browser's menu.

**Given to me (2026-12-11).** On `/my/requests` a third group leads the list, "Given to me" (anchor `#given`), counting only the ones still to do: the same rows, with "From Casey" in the facts and the stage said to the doer (`STAGE_GIVEN_WORDS`). No Take it back; a finished one stays in the group.

Request intake and a triage board, one page two ways (redrawn 2026-12-05). "Ask for something"
is the header's one button on both pages. A leader's two views (Board, My requests) are a
`ChipRow kind="views"` of link chips kept in the address (`?view=mine`); they are not `ui/Tabs`,
because the page already sits under the Today tab strip and a page never stacks two strips.

The board is the shared `StageBoard` with `fit` (see the kit table): from 1024px the five stage
columns share the width and run to the foot of the panel (`fitFrame`), each headed by its word
and count, and the folded "Not this time" stage is a slim rail (icon, count, upright word) that
opens on a press and still takes a drop. Below 1024px, a tablet in portrait included, one stage
shows at a time behind the `Segmented` strip (two cards across from 720px); there is no drag
there and the card's Move menu does the work, as it does for the keyboard at every width. A
card is the title (a button), a short kind `Badge` (`KIND_SHORT`: Graphic, Slide, Video, Photos,
AV) with the due words beside a clock, then "From Sam" and "With Pat" or "Nobody has it yet".
Opening a card is a `Sheet` on the right from 1024px, in this order: **Where it stands** (the
stage `StatusChip`, who has it, and ONE next-step button: "Accept it", "Start work", "Mark
delivered", with "Not this time" beside it only while New), **The brief** (kind, from, due,
event, then the words), **Pictures sent with it**, **Who has it and what they hear** (assignee,
stage, the note the sender reads; one "Save changes"), then **History and more** (asked and
last moved, make an event or a shoot, Archive).

The requester's list is `requests/MyRequests.svelte`: one flush `Card` of rows, each with the
title, a meta line ("Graphic · Wanted by 15 Dec · Asked Mon"), one sentence in words ("Sent. A
leader will look at it."), the leader's note in a quiet box, and on the right the stage chip
and `Take it back` only while New. With nothing asked the `EmptyState` is centred in the panel
and carries the "Ask for something" action.
Picks (several sources, no clone of one product): incident.io's incident board (columns that
share the width, a count beside each stage word, the empty stages folded to one side),
folk's pipeline (a record opening in a right-hand panel over the board), Microsoft Loop's
kanban cards (owner and date as two quiet lines), Upwork's weekly summary and Wix's content
plan (one table with a grey head row per day, for Sunday prep), and from the local UI
reference library a support-ticket kanban (kind, who asked, due, who has it, nothing else).
Calm states: "Not this time" is neutral, a due day reads "Wanted tomorrow" and is never red, a
delivered request shows no due line. The form is a `Sheet`; photos and AV reveal the event day,
time and room. Pictures only; location is stripped on upload.

## Field cards

`/my/shoots/card/[job]` (`FieldCardView` in `components/creative/`; the route stays thin for `ui:budget`). Read at arm's length on a phone mid-shoot, so the first screen is the glance part: "Set it once" as instrument readouts (label in caps over a big value, `--t-xl`, `--t-lg` for values longer than seven characters so a word never breaks, a quiet note under it), then "Every shot" as big numbered steps in the job colour, then "Fix it" as when, arrow, do rows. A phone is one column. From 1024px there are two stacks (7fr and 6fr): the readouts, the steps and the first tick list on the left, the fix list and the other folds on the right, so a tablet in landscape and a desktop use the width (2026-12-05; it was one column to 1280px). Shots, habits and rules are folds, shut by default (`transition:expand`); "Before you go" is open by default. Before and after are tick rows `--row-phone` tall (56px) with the whole row as the target (optimistic, reverted on a refusal). Job colour comes from `--photo` / `--video` tokens beside the job word, never state; "Being checked" is the neutral `StatusChip`. Section icons are `card-*` keys in `semantics.ts`. The print stylesheet keeps only the glance part. Picks: camera app readouts and instrument panels for the dials, recipe apps' numbered steps, airline safety cards for the fix list (Mobbin, 2026-12-04).

**Tricky situations** (`SituationCards`, `components/creative/`): under the lists, one heading "How to shoot it" over six folded sections, one per situation (Low light, Candlelight, Candids, Food, Stage, Outdoors). Each fold is the card's own fold (a full-width button row, `--row-list` tall, chevron turning, `transition:expand`), its id the situation key so a link opens and scrolls to it. Inside: the hint line, the settings as small readouts (label over a semibold value, a job-colour edge) and the tips as dotted lines (`InlineText`, so `**bold**` works). A shoot's own tricky bits open first and say "On this shoot". Tokens only, no warning colours, plain words; the section is `screen-only` (the pocket print stays the glance part).

## Shot spots

`/my/shoots/spots/[id]` (`ShotMapView`) and `/admin/shoots/spots/[id]` (`ShotEditor`), both over `ShotCanvas` in `components/creative/`: its own SVG over the booth map model, so the signal canvas stays the Booth map's. Redesigned 2026-12-05 (audit work package 6).

- **Canvas:** a floor with a quiet dot grid, drawn at the room's own shape (the frame takes the room's aspect ratio and Fit is the smaller of the width and height fits, so the room fills the panel and is centred). A spot is a raised pin card: a 72-unit sample thumbnail (or a round icon pin in the job tint when there is none), the spot's name on up to two lines and the job word in the job colour (`--photo`, `--video`, accent for both); the words are HTML in a `foreignObject` so they wrap. A keep-clear area is a hatched block with a dashed edge, a "Keep clear" tag with a no-entry icon, and its name: shape and words, never colour alone. Picked or hovered cards take a 3px job-colour edge; focus a 4px accent edge. Zoom out, Zoom in and "Fit the room in view" are `IconButton`s: a pill at the bottom right of the frame from 640px, a row above the frame under it so they never cover a spot. A lit set (a shoot's spots, or "Spots for") dims the rest to a third.
- **Spot sheet** (`SpotSheet`, right side): the sample picture first with dot paging, then Lens and settings, Light and Keep clear as facts, tag chips, and "Suggest a change".
- **Layout:** the map fills the panel; from 1024px a "Spots" column (17 to 22rem) sits beside it, below 1024px the list follows the map. The spots are picture cards (a 4:3 sample or the drawn panel, the name, the job word in its colour, the lens), in an auto-fill grid, with a tick badge on the chosen ones while choosing for a shoot. Keep-clear areas are listed under.
- **Editor:** Save is the page header's one primary (the route hands its `PageHeader` to `ShotEditor` as a snippet, the form is `spot-save`), with an "Unsaved changes" line and any problem at the top: no sticky bar. Then the room fields, a toolbar (Add spot, Add keep-clear, Undo) and the canvas. The inspector (type as a segmented control, then name, job, lens, light, keep clear, tag chips and the sample picker grid) is a card beside the canvas from 1024px and a bottom `Sheet` with a light veil below it, opened by a plain tap on a box (never after a drag) or by Add. Every drag has a button or key alternative.
- **Where to stand** (`WhereToStand` on the shoot sheet): a bordered list of the chosen spots (pin in the job tint, name, job word) and "Open the map of <room>"; a leader with none chosen gets a dashed "Choose where to stand" row.
- **Picks** (Mobbin; patterns only, none copied): AllTrails' pin that opens a photo-first sheet and its photo cards beside the map, Airbnb's photo card over a map with a bottom sheet on a phone, Snapchat's sample strip for the paging.

## Social desk

**Portfolio pass (2026-12-05).** The board is the page's lead element. One week bar replaces the old three rows (`WeekGlance`): Last and Next week as `IconButton` arrows, "This week" or "Week of" with the dates as the heading, "Back to this week" when away, and the By stage / By day `Segmented` at its right (full width on a phone); under it one glance line, the posted `StatusMark` then "Mix 4 of 6" and each kind as a tick dot or an open ring with "2/3" (it scrolls sideways on one line on a phone, never wraps into a block). The header status is the count ("6 posts planned, 1 out"). `StageBoard fit` shares the width between the four columns from 1024px (one stage at a time below). A `PostTile` is a work-item card: the kind with its icon in the pink accent and the day on the right, the name clamped to two lines (full title in `title`), a thin checklist bar, then one facts row (the maker's `Avatar` 24 and "You" or a first name, or a dashed ring and "Nobody yet"; "✓ 3/8" and the picture count with hidden words), and the acts behind a hairline; "X only" shows only when the platform is not the usual both. The sermon panel moved under the board into a 2:1 `today-cols` row with Worth reposting and Our posting rules on the right. `SermonPanel` is a flush card of hairline rows: a pink timecode chip that opens the sermon at that moment, the hook, "To 13:10, 36 seconds. Marked by Sam.", the OK lamp, one main button (Make a post or Open the post), Give OK, and a More menu (Take back the OK, Remove this mark: hidden forms submitted by id, so nothing needs a drag). On the post card, "Where it stands" leads with a four-step track (done steps ticked, the current one `aria-current="step"`), and the forward button stays visible but disabled with its reason (save first, a leader marks it posted, or the calm grey "Not cleared to post yet" box); an idea nobody has taken has "I'll make it" as its one primary. Back, Move to next week and Take off the board are in the card's More menu. The form ends in a sticky `SaveBar` ("Unsaved changes" with an accent dot and Save as primary, else "All changes saved" and Save disabled) that rides above the phone tab bar. The checklist card folds (Hide or Show, `aria-expanded`, `transition:expand`): open from 1024px, folded on a phone so the form is one scroll away. Picks (Mobbin and the local catalogue's "Kanban Task Cards"; patterns only): Plane's issue cards and Linear's board for the card anatomy, Canva Content Planner for the one-line week bar, Air's board for the fitted columns, Notion's database toolbar for the view switch at the bar's end.

Week board (2026-12-03): By stage or By day (`DayBoard`, `social-day.ts`); By day is a list under 1280px and seven columns from it, "Any day" last; a card keeps its stage as a word. Add an idea's Day starts on the first empty day.

`/my/social` (Team area, beside Shoots; `megaphone` on the `social` hue, pink): a `PageHeader` with one primary "Add an idea" (opens a `Sheet`: name, kind with its one-line hint, day, where it goes), Last week and Next week buttons (This week when away from it), then a glance line: a `StatusMark` "Posted this week: yes" (ok) or "not yet" (neutral, never red) and the week's mix as neutral `Badge`s ("Vertical clip: 2 of 3", ok once met). The board is `StageBoard` (Idea slate, Being made blue, Ready to post orange, Posted ok; `social-*` semantics), one column at a time under 720px; cards are `social/PostTile` (name as a 44px link, kind, day and platform in words, "Sam is making it" by first name, checklist "3 of 7 checked", how many pictures, "From last week", and "I'll make it" or "Next week" buttons). Our posting rules sit in a headed `Card` under the board with an "Edit the lists" link for `social.manage`.

`/my/social/<id>`: `PageAside` (aside first on a phone). The page is the form at a 46rem measure: name; kind, day and platform in an auto-fit row; caption (the never-name-a-child reminder is its hint) with two folds, "Hooks to start with" (a Use button puts the line at the top of the caption) and "Caption formulas"; next step; pictures and clips as 56px rows (thumbnail or a drawn panel, label, Cleared or Not cleared yet, Take off) and an "Add pictures or clips" sheet of 44px tiles (`aria-pressed`). The aside: "Where it stands" (state in words, the one forward button, "I'll make it" or "Let someone else make it", back, and for the lead Move to next week and Take off the board) with a calm grey "Not cleared to post yet" box listing each item and why, then the format's checklist (checkbox rows, 44px). Picks: Todoist's quick add sheet (chips above the keyboard) for Add an idea, the Notion and Attio setup checklists ("one step done") for the per-post checklist, Height's task detail (a form beside its side panel) for the post card, and the Withings consent checklist for the refusal list.

**Views, formats, playbook and look-back** (part 3): the desk's views are `ui/Tabs` under the `PageHeader` (`SocialTabs`: Week board, Formats, Playbook, and Look-back for `social.manage` only, icons from the `social-formats`, `social-playbook` and `social-lookback` semantics), never sidebar items. `/my/social/formats` is an auto-fit grid of headed `Card`s (22rem minimum): a `FormatSketch` (112px wide, an inline SVG of plain shapes in the `--a-pink` accent, `--card` and `--ink` tints, so it reads in both themes, `aria-hidden`, never a photo, never text, never a name) beside the format's name and a neutral "Fits: ..." badge, then the recipe, the shot list and two buttons at the card foot ("Plan this week", secondary; "Ask for a shoot", quiet, coordinators only, which opens a `Sheet` with the brief prefilled and read-only). `/my/social/playbook` is a reading page (`PageAside`, 52rem measure): three headed flush cards (audiences, voice, rules); the aside says what the page is for and `EditThis` is in the header (DESIGN.md "Consistency pass"). The week board's "Worth reposting" is a small headed card under the board with titles and a "Plan it again" button each, no numbers.

**Look-back calm rules** (`/my/social/look-back`): views are the one number; there is no likes field; no ranking or league table of people (the best posts are listed by views, never by who made them); nothing red, nothing counts down, a quiet month is a quiet month. The chart is `BarChart` in the pink accent, a number and a word ("none yet") beside every bar, keyboard focus on each bar, and its table and one plain sentence are the text version. The trend line says "up from" or "down from" and never "better" or "worse". A month is the main view; the hint lines say a longer look every three months is also fine. Picks: Monarch Money's trend card (one number, one small chart, a plain sentence) and Todoist's quick add sheet for the best-post sheet.
**Sermon panel** (`social/SermonPanel.svelte`, under the board on `/my/social` since 2026-12-05; the portfolio pass above wins where this paragraph differs): a headed `Card` (`social` hue) titled with the sermon's title or "This week's sermon". A row of small buttons first ("Open the sermon", "Change the link", or "Add the sermon link" when none is set; kept in the body, not the header, so the one-line card header never wraps on a phone). Then one tile per clip mark on `--sf2`: the hook in bold, "12:34 to 13:10 (36 seconds). Marked by Sam.", the **OK lamp** (`StatusMark`: "Preacher OK" in ok, "Waiting for the preacher's OK" in neutral, never red), and a row of `sm` buttons: "Make a post" (secondary "Open the post" once linked), "Open at 12:34" ("Open the sermon" when the link is not YouTube), Give OK or Take back the OK for `clips.approve`, and Remove. From 720px the tile is two columns (words left, buttons right); nothing needs a drag. "Mark a clip" and the sermon link open a `Sheet` (start and end side by side as "Like 12:34" fields, the hook with a counter, an optional note). One hint line under the panel: one sermon feeds the week, about five marks, some teams post a week later. An empty panel is a compact `EmptyState`.

On the post card a clip post gets a **"From the sermon" card** (`PostClip`: hook, range, OK lamp, "Open at 12:34", the OK button for `clips.approve`) above the checklist, and the forward button to Ready is disabled with a quiet line until the OK is given. A **Shoot card** (`ShootAsk`) offers "Ask for a shoot" to `social.manage` (a `Sheet` prefilled from the post and its shot list; Day, Starts and Ends side by side) and afterwards says "Shoot: <title>, <date>" with a link to `/my/shoots`. `/admin/clips` is two headed `Card`s of `ListRow`s, "Waiting for the preacher's OK" (Open at, Give OK) and "Already OK'd" (Take back); church staff and the pastor reach it from a "Waiting for you" card on the church overview.

**Youth board and card** (migration 0117, only while the hub setting "Youth account" is on): the same page and `StageBoard`, reached by a "Youth board" tab (`social-youth`, shield on indigo) in `SocialTabs`, which reads layout data (`youthOn`, `myRoles`) so the Formats, Playbook and Look-back pages need no change; a youth-only person sees only that tab. The header is "Youth social" with "Something worrying?" (secondary, opens a `Sheet` of the plain steps, nothing stored) beside "Add an idea" (the sheet offers Instagram, TikTok or both). No sermon panel, reposts, mix line or Main posting rules. `PostTile` gains `YouthStatus` (an `IconTile` sm and a word: `youth-waiting` clock on blue, `youth-change` edit on orange, `youth-approved` check on ok, `youth-down` archive on slate; never red) and the approver's note on a sent-back card. Approvers see a headed "Waiting for a check" `Card` of `ListRow` links above the board and a quiet "Edit the youth lists" link. On the card, `YouthStanding` replaces `PostStanding` in the aside: state and status word, the sent-back note, a three-line "before it can go out" list (check or clock icon plus "done" or "not yet"), then one button per thing the person may do (Ask for a check; People checked as a 44px checkbox row; Ready to post; Send back with a note, a `Field` with a counter; Mark as posted; "Mark as taken down" with a reason select), each a plain form so nothing needs a drag. `CaptionPrompts` draws calm lines under the caption in the accent tint with an info icon. All styles live in `components/social/`, so the route CSS budget is unchanged.

**Youth follow-ups** (2026-12-02): approvers get a "Who can be recognised" `Card` under `YouthStanding` (`YouthPeople`): one 48px checkbox row per OK list entry (first name, the reference in small tabular letters), an ended one shown greyed with "No longer on the list: save to take them off", one "Save who is in it" button enabled only when something changed (pattern: Mindtrip's preference checklist, Coinbase's pending checklist). When an ended pick undoes the people check, `YouthStanding` shows one neutral note (`ENDED_LINK_WORDS`). The Youth board header adds "OK to post list" and "Term review" (secondary) for `social.youth.oversee`; both pages light the Youth board tab and carry a back link, never a new tab. The OK list page is two columns from 1024px (the list with "Ended" under it, then "Add someone"; the page body is `YouthOkList`, the term review body `YouthTermReview`): rows with a first name, reference and a muted meta line, an outlined "End" button that opens the reason select in place (no drag, no dialog); the empty state is one calm `EmptyState` (Plain). The term review is two columns from 1024px: three `StatTile`s in one row and a "Taken down and why" list of label and count on the left (Aboard's request widgets), the written part on the right as `Field` textareas with counters (stoic's journal prompts), terms stepped with buttons. Nothing is red; counts only.

## Video review

`/my/social/reviews` (`ReviewList`; a `SocialTabs` tab beside Formats, never a sidebar item; Social stays lit through `also`) and `/my/social/reviews/<id>` (`ReviewDetail`). Redesigned 2026-12-05 (audit work package 6).

The list is a grid of video cards (auto-fill, 16rem minimum, one per row on a phone): the first frame on a 16:9 black tile (`<video preload="metadata" muted>` from the loader's `src`, the newest version; a placeholder clip draws black) with a round play mark and a "V2" corner badge, then the title clamped to two lines, "2 open comments · Sat, Dec 5", and a word chip (Waiting neutral, Approved ok, Needs changes warn, never red). The header carries a status line ("3 videos in review · 1 waiting for a look") and the page's one button, "Add a video", which opens a narrow `Sheet` with the upload form (it stays open when an upload is refused, so the reason is read). With nothing in review the empty state fills the panel and offers the same button.

The review page's header says where it stands: the status line ("Version 2 of 3 · added ... · marked by ..."), the decision as a `StatusChip` in `meta`, and a menu ("Add another version", which opens a `Sheet`; "Put this review away" for leaders). Under the tabs, one strip: the versions as view chips (`?v=n`) and, for leaders on the newest version, Take it back, Needs changes and Approve as small buttons. From 1024px the player is on the left and a comment rail on the right (20 to 26rem, sticky under the top rail, its thread scrolling inside it): a header with All and Open chips and their counts, the threads as hairline rows, and the composer at the rail's foot. Each thread leads with a timecode chip (a 44px button that seeks the player), then the first name, the plain text, and quiet Resolve or Reopen, Reply and Take back buttons; the thread at the playhead has an inset accent bar. Below 1024px the threads follow the player and the composer is a `Sheet`, opened by the page's one `ActionBar` ("Comment at 1:23", hidden on desktop), which pauses the video and pins the time; the player's own "Comment here" button is hidden there, so the action is never drawn twice.

`social/ReviewPlayer` (2026-12-05): one dark unit in both themes, the video on a 16:9 black stage (a big round play mark while paused), then a `--chrome` deck: a marker lane right above the range input, each marker a 24px button with the commenter's initial on a pip (resolved dims, the active one rings), then a white round play button, back and forward 5 seconds, the time with the current value bold, and "Comment here" with its C key from 1024px; a "Keyboard shortcuts" fold under it. Threads lead with an `Avatar` (32, replies 24) and the first name, the timecode chip at the row's end (32px drawn, 44px pressed), and the body and actions line up after the avatar. Nothing is drag-only (WCAG 2.5.7). The composer shows a time chip ("Whole video", "1:23" or a range) with "Pin to" and "End here" buttons, and the exact `m:ss` fields sit in a "Type the time" fold. Comments are plain text, never `{@html}`.

Picks (Mobbin, 2026-12-04 and 12-05; patterns only, none copied): Jitter and YouTube comments for the avatar threads, Frame.io and VEED's video comments for the rail beside the player and the time chip in the composer, Air's asset viewer for the version switch and state in the header, Loom for the "press C to comment" empty state, Vimeo review for the thread list. Styles use tokens only (`ui:tokens` baselines unchanged).

## Licensing pages

**Tables (2026-12-05).** The song log's range is one toolbar on its table: preset link chips (Last 3, 6, 12 months, This year, the current one pressed) and a "Custom range" chip that opens From, To and Show; the old form row and presets row are gone. Streamed and Recorded are one "Shared" cell in words ("2 streamed, 2 recorded"), so the table fits 1280px without "More columns". "Not checked" is a neutral chip and a calm note above the table, never blue on blue, never red. Licences are a `DataTable` (licence, what it covers, the keeper as a role, the renewal day in calm words, the link out, Edit) with chips All, Renewing soon, No date and Archived; phone rows under 720px; add, edit and "Archive this licence" share one `Sheet`.

`/admin/songs` and `/admin/licences` (docs/REFERENCE.md "Licensing"). Built from the shared parts only: `ContentHeader` (status line, "Log a song" or "Add a licence", "Download for CCLI"), `Card`, `DataTable` (the report: song, CCLI number, times, streamed, recorded, last sung, cover; phone rows take the song as the title, times as the status chip), `Sheet` forms, `Field`, `StatusChip`, `Segmented` (licences: In use, Archived). No new tokens or colours.

- **Not checked is neutral.** The cover chip is blue-neutral "Not checked", amber "Not covered for streaming" and green "Covered for streaming"; the note over the report is an info chip beside words, never red and never a block. A licence that renews soon or is past its date is an amber chip with the words ("Renews in 12 days", "Renewal date was 3 days ago"): never red.
- **Suggestions are offers.** Songs from the orders of worship sit in their own card with a Streamed and Recorded tick and one "Add to log" each; nothing is added for the leader.
- **The forms say what is never kept**: the song title field says "never the words of the song", the licence form carries the line about prices, account numbers, logins and keys (as the gear form does). Links open the provider's page in a new tab with a worded button.
- References: the local UI catalogue was searched for report tables and renewal lists (patterns only; nothing copied): a counted table above a download, and cards with one renewal chip, the date in words and a single quiet action row.

## Gear and panic cards

**Portfolio pass (2026-12-05).** The gear table draws `GearState quiet`: Working is a plain tick and the word, so only Watch it and Out of action wear a lamp and stand out in a long list. Upkeep's columns hold their words on one line at 1440 ("Every 12 months", "Nov 27 by Sam", and the "Overdue by 6 weeks" chip never wraps inside itself). In the item page's list pane a row that leads with a job tile puts its state chip under the name (as a face or picture row already did), so names are never cut beside a chip. Booth map box names break between words onto up to two lines (`nameLines` in `MapCanvas`) instead of being cut at a character count; past two lines they end on a whole word and "…", and the box's button still carries the full name. Used for real in fixture mode: mark an upkeep job done (a second tap on the same due date says it is up to date), vote and take the vote back, take a kit item (a second take is refused calmly) and bring it back.

**Upkeep and Wishlist** (2026-12-04, rebuilt 2026-12-05 with the Gear redesign): two more `GearTabs` views beside List and Map (`/my/gear/upkeep`, `/my/gear/wishlist`), never new sidebar items. **Upkeep** is one `DataTable`: the job, where (item or room), the rule as one plain sentence ("Every 4 weeks", `everyWords`), who usually does it, last done, a Next due chip and a quick **Done** button in the row. Its toolbar is three chips, All, Due now, Coming up, each with a count. A row opens a `DetailPanel` with the due chip, the facts, How to do it, the last three times, the note field and "Mark done" in the pinned footer; leaders get Edit and Archive there, and "Add a job" is the header's primary (a right `Sheet`). On a phone the row is the job, its chip and one muted line; Done lives in the panel. Due and coming up are `info`/`neutral` chips; only "Overdue by N weeks" is the amber `warn` chip, always with its words. Never red or green (Gear rule). **Wishlist** is one list surface with chips All, Open (ideas), Planned (asked for) and Settled: each row is the vote button at the left (an up arrow, the count, "Vote" or "Yours", `aria-pressed`; its name starts with the words on it and ends with the wish), then the name, the why (capped at 70ch) and one muted line ("Wanted soon · Suggested by Sam · host"), and at the right ONE status `Badge` (neutral and info, never green for "Got it") or, for leaders, the status select that submits on change and a quiet Archive. "Suggest something" is the header's primary and opens a right `Sheet`. Both empty states fill the panel and carry the next step as a button. References (patterns only): incident.io's "Due in 23h" chip, Copilot's cadence word beside each row, Canny and Featurebase vote rows with the count at the left and a status chip, Expensify's filter chips over a list.

**Gear list** (`components/gear/GearInventory.svelte`, rebuilt 2026-12-05; `GearGrid` and its Needs a look strip are gone): ONE inventory, a `DataTable` whose toolbar sits in the same card. Columns: name (the `GearTile` and the name), Room, Job chip, the `GearState` lamp, **Next upkeep** (the soonest job on the item as a chip: neutral, info when due within two weeks, amber words only once overdue) and Open faults. The toolbar leads with three chips that narrow the list, **All**, **Needs attention** (not Working, or an open fault; out of action first) and **Due soon** (soonest first), then find by name and the Job and Room dropdowns. From 720 to 1279px Room and Job fold into a muted line under the name (`Column.wideOnly`), so a tablet never scrolls sideways; from 1280px they are columns. On a phone each row is the tile, the name, ONE status line (the lamp, the room, then the open-fault count or the due words) and a chevron. Empty states say what is true ("Everything is working", "No upkeep due soon") or how to clear the filter. The leaders' list (`/admin/gear`, `GearAdmin`) is the same table with In use, Needs attention and Archived chips: a row opens the edit form, its trailing actions open the card and archive it, the header holds the one action (Add gear, docked on a phone), a secondary "Booth maps" button and a More menu with Print stickers and Plans (on a phone all three are in the header's menu); there is no link row under the tabs (polish, 2026-12-05). In this table a Working item is plain words with its tick (`GearState quiet`), so only the items that need a look carry a lamp, and an item with no open fault leaves the Faults cell empty, never a dash. References (patterns only): Employment Hero's asset register and Tailscale's machines table (dense rows, a status chip, one sub line), Slite and Remote (chips and search inside the table card), ClassPass thumbnail rows for the phone.

**Gear item** (`/my/gear/<id>`, rebuilt 2026-12-05): state first, then actions, then details. The lead card ("How it is doing", lifted; an ink ring when out of action) holds the tile, the `GearState` lamp at `size="lg"` (shape and word, never red or green), one sentence, kind · job · room, two readouts (Open faults, Next upkeep, which links to Upkeep) and "Show on the map" with the "If this is out" line. "Report a fault" is the header's `primary` (docked in the `ActionBar` below 640px); the kit panel follows for photo and video gear. Then "What it is for" (purpose, each upkeep rule as "what · Every 4 weeks", and the quiet fact "Sticker code: g/ab12c"), "Open faults", and one "Help, guides and manuals" card that draws only the groups it has, so no empty card is ever shown. From 1024px the item's siblings sit beside it in `ui/ListPane` (`[id]/+layout.svelte`: tile, name, "room · job", a warn badge when something is wrong, a "Needs attention" filter, "Table" back to the list). Still no serial, IP or price field. Reference (pattern only): Oura's device detail (state as the lead, facts under it).

**Booth map** (`components/gear/BoothMap.svelte`, 2026-12-04; layout rebuilt 2026-12-05, engine and data untouched; `docs/BOOTH-MAP-PLAN.md`): Gear gets its views as `ui/Tabs` (`GearTabs`, chips on a phone). Viewer and editor share ONE layout, `MapShell`: from 1024px the picture fills the panel (as tall as the window allows, `fitFrame`) and a 20rem **inspector** sits on its right, scrolling by itself. With nothing picked it shows the map's own sections (`MapSection`: headed blocks that fold with `expand`); picking a box or a cable swaps in that part with a back arrow, and X closes the column to give the picture the whole panel ("Details" over the picture brings it back; a pick reopens it). Below 1024px the picture hugs its content, the sections follow in the page and a pick opens a bottom `Sheet`. **Fit and zoom** are three `IconButton`s over the bottom left corner of the picture (Zoom out, Zoom in, Fit the whole map) and the line key sits bottom right; the view switches (Today, With plans) and the path status are one row over the picture. The viewer crops to the drawn boxes and may scale up to 1.5 so a small map is never a speck in an empty frame. The picture is plain SVG; boxes are dark-on-tint cards: a job-colour bar, the kind's stroke icon (`gear-icons.ts`, shared with `GearIcon`), the name, and when the item is not Working its shape and word (amber triangle "Watch it", ink cross "Out of action": never red or green). A label box has no icon, a retired item a dashed outline. Lines are orthogonal, edge middle to edge middle (`linePath`), with a small arrow and label; types are **solid audio, long-dash video, dotted network, dash-dot power, short-dash other**, always with the word in the key. A box is a button (tap, Enter or Space): the drawing is `aria-hidden` and a transparent hit area carries the name, so the spoken name is the words. A picked box shows the tile, the lamp, "Show the path", "Open gear card" and "Gets signal from" / "Sends signal to" rows that move the pick; a picked cable shows its sentence, its facts and its two ends. The **Text version** section lists every box with its state and "n in, m out", so the picture is never the only way in. Boxes lift and strokes fade with tokens only; reduced motion gets none. **Editor** (`MapEditor.svelte`, the picture is the shared `MapCanvas.svelte`): the same shell, with the inspector's sections Name, room and size; Add a box; Suggestions; Lines, and the picked box or line's controls (Left, Up, Down, Right, Narrower, Wider, "Connect to...", "Take off the map", or type, label, "Turn it round", "Remove line"). Below 1024px the picked part is the first block under the picture, not a sheet: a sheet over the picture would stop a box being dragged. Dragging has a button or arrow-key twin for every move (WCAG 2.5.7); a drag is one Undo step. Save map is the page's one `ActionBar` action, disabled with its reason while nothing has changed (the shell leaves room for it, `reserve`); leaving with unsaved changes asks first. The map and plans index pages are short lists whose empty state fills the panel with its next step; a map row leads with the map's own name, then its room, its kind in words ("Signal map", "Shot spots") and how many boxes. The editor's title is the map's name with the room as its status line, and Enter in "Add a label" adds the label. References (patterns only): n8n's canvas with a right panel and bottom-left fit and zoom, Weavy's node canvas, Twenty's record side panel, AllTrails' bottom sheet over a map.

**Lines that read clearly** (2026-12-06, phase 2 of `docs/BOOTH-MAP-PLAN.md`; `routeLines` in `src/lib/gear-map.ts`, pure): lines that share a side of a box attach at evenly spaced points, ordered by where the far box sits so they do not cross; parallel middle runs step apart by one lane (10 units); a label takes the longest horizontal run, just above the line, and skips a place that hits a box or another label (words are cut with an ellipsis as a last resort, and the whole words are in the line sheet and the text version). A line set to "Show as jump tags" is two short stubs ending in tags ("to Router", "from Desk"); tracing lights both. A line with more than one channel is a bundle: a thicker stroke and "16 ch" in its label. The stroke also takes its `--sig-*` colour, beside the dash and the word, never alone (DESIGN.md "Colour"). Anchors take an optional slot per end so a later port order can feed them.
**Plans** (slice 5): the leaders list is a card of open plans (name, room, stage word, "n of m checked") above one of finished ones, with the New plan card on top; a plan is two columns from 1024px (The plan and the check list, then On the map and When it is done), one column below. Mark installed and Drop each ask to confirm and sit together at the foot; nothing red. The viewer has a Which plan select under With plans only when the map has two or more open plans.

**Plan sheet** (slice 6, `/admin/gear/plans/<id>/sheet`, `gear.manage`): one Letter landscape page for a meeting. Header (room, plan name, stage word, print date), Today beside With this plan (two `MapCanvas` pictures drawn `still`: a picture to read, with no fit and zoom buttons), Notes, a Parts table (what each planned or retiring box is and how it connects) and the check list as drawn tick boxes with "Checked" or "Not yet" in words, never who ticked. No prices, no volunteer names, nothing red. The app frame is hidden by the global print rules; `.screen-only` carries the Print button and the page header. It writes nothing. "New plan" on the plans list is the header's primary and opens a right `Sheet` (it opens by itself when "Start a plan" on Worth replacing? sent the leader there).

**Impact** (slice 7): one quiet line in secondary ink, no icon or colour: under the Show on the map button on an item page and under the fault text on the leaders' fault list. That list's status line is one true sentence ("Nothing open.", "2 open, none stopping anyone.", "2 open, 1 stopping someone."), each view has its own empty words (Open: "Nothing open", Fixed: "Nothing marked fixed", Archived: "Nothing is archived"), and By item reads "1 open of 3" or "3 fixed" (polish, 2026-12-05). **Worth replacing?** is a flush card under the map editor, one `ListRow` per box (name, then reasons as facts) with a small secondary "Start a plan" button; with nothing to report it is an empty state that says what makes a box appear. Nothing red or ranked by person.
**Slice 3**: a hairline grid sits under the drawing; **planned** parts have a dashed face and the word Planned, **retiring** parts a diagonal strike and the word Retiring (never colour alone); a fault shows a ring and "N open faults" on a working item, the Watch it triangle or Out cross otherwise; a box can carry its gear photo; ports sit under the cable ends (ellipsised at 14 characters, full in the sheet). **Show the path** lights the cables through a box and draws them along their length (`pathLength` dash offset, fades under reduced motion); "Clear the path" is in the bar above the picture. "Suggest a change" is a sheet with a part picker and a message, posted to Feedback.

**State lamp** (`GearState`): a square-cornered shape plus the word, never red or green. Working is a blue tick, Watch it an amber triangle, Out of action a solid ink cross (its card also gets an ink outline). Colour changes fade.

**Panic card** (`components/panic/PanicCard.svelte`), made for a dark, noisy booth: the symptom large with a job-colour edge; up to five numbered steps as full-width buttons you tick ("Tap when tried", then "Tried"); guide links outside the buttons; "Who to grab" (a role) beside "If all else fails"; linked gear last. Unchecked defaults say "Draft to check" on the open card (the list says it once, in a line above it).

**The `PanicCards` interface**, so the live Sunday mode can open it in a `Sheet` without changes:

```ts
// server, after requireCan(locals, 'gear.read', url)
import { loadPanicDeck, viewerJobs } from '#lib/server/panic-cards.js';
const deck = await loadPanicDeck(env.DB, { jobs: await viewerJobs(env.DB, rota, today) });
```

```svelte
<!-- #lib/components/panic/PanicCards.svelte -->
<PanicCards {deck} />
```

- `deck: PanicDeck` is `{ jobs, cards }` (`#lib/panic.js`). Cards arrive ordered: these jobs, then "any job", then the rest. A caller may pass other jobs, for example the job on duty now.
- `start?: string` opens one card. `onselect?(slug | null)` says which is open.
- `walkHref?(slug)` adds "Walk me through it" to the open card (`/my/help` passes it; the live sheet does not). See "Guided fixes".
- `reportUrl` (default `/my/help/report`, needs `faults.report`) receives `PanicOutcome` as JSON: `{ card, step, fixed, stopping }`. `report?(outcome)` replaces the send and returns `{ ok, message }`.
- It lays out by its own width (container query at 52rem): narrower shows the list or one card, wider shows both. It reads neither the page nor the address.
- `foldOthers?` and `dockOutcome?` (2026-12-03, wave 2.2) are passed by `/my/help` only, never by the live sheet: see "One help door". "Still broken" is a secondary button with a plain icon at the same weight as "This fixed it", never red.

**Fault form** (`components/gear/FaultForm.svelte`, wave 2.2): a tall `Sheet` with two questions up front (what happened, is it stopping you). When and which service are filled from the church clock and folded into one line ("Today 9:42 AM, 9:30 service") with "Change when or which service"; with no service on today they start open, and a server problem on either opens them and takes focus. "Send report" sits in the sheet's pinned footer with the "nobody is emailed" line. After sending, the sheet stays open on a receipt (a tick, "Sent. It is on the leaders' list.", the person's own words) with "Done"; `onsent` is called once, when the sheet closes.

## Names for help (one pair of words, 2026-12-11)

The flow audit found three names for one thing. Now:

- **"Something's wrong?"**, with the question mark, is the door people open: the sidebar and worship item, `/my/help` and `/worship-team/help` titles, the home's day button (`DayHelp`), live mode (`LiveHelp`), the help sheet and search's `find-wrong` group.
- **"help card"** is one card behind that door, in sentences ("The help cards did not load") and search's "Help cards" group and "Sound help card" line.
- **"Something's wrong cards"** is the leaders' page that writes them (`/admin/panic`: nav, title, All content).

Volunteers never see "Draft to check" (only `panic.edit` and the editor's preview), and a card for every job shows no job word at all (no "Any job" chip). Never "Help cards" as a page name, never "Something's wrong" without the question mark.

## One help door (2026-11-30)

`/my/help` is the only place "Something's wrong?" leads (docs/ACADEMY-PLAN.md phase 1). Three layers, in order: **Fix it now** (`PanicCards`, the viewer's next-Sunday job first), **Look it up** (their jobs' most asked troubleshooting guides from `fixesFor`, "Every troubleshooting guide" and guide search) and **Report it** (the problem form: `/my/problem` when `FORMS_IN_APP` is on, else the Google Form). On a phone an open card takes the screen and the other two layers wait below it.

- Every other entrance is ONE row or button to `/my/help`: My Sundays on a serving morning, the Live lead's "Something's wrong?", the checklist's "Need something?", the Academy home, the Gear page and the Guides home (whose "Troubleshooting" card stays a list of guides with the help row on top). Never add a second list of fixes or a second report link elsewhere.
- **Wide screens never show the empty pane** (2026-12-01): from 1024px, with no `?card=`, the page opens the first card of the viewer's own job (else the first card) by passing it as `start`; decided after mount with `matchMedia`, never on a phone. Rows no longer repeat "Draft to check": one calm line above the list says "Some cards are drafts still being checked." and the open card keeps its own "Draft to check" badge, both for the people who write cards only (`panic.edit`) since 2026-12-11.
- Readers without `gear.read` (the worship team, church staff) have no help page: they keep the troubleshooting guides.
- Live Sunday keeps its own sheet (`LiveHelp`), which is the same cards inside the run. Its "Show on the map" links open in a new tab (`PanicCards mapInNewTab`) so the run stays on screen.
- **Your job first** (2026-12-03, wave 2.2): `/my/help` passes `foldOthers`, so cards for other jobs fold under one row, "Other jobs, n" (your own and "Any job" stay open; with no job of your own nothing folds).
- **Outcome by the thumb**: `/my/help` passes `dockOutcome`, so under 1024px an open card's "Still broken" and "This fixed it" (and then "Is it stopping you?") are the docked `ActionBar`; from 1024px they stay under the card. Still the same `{ card, step, fixed, stopping }` to `/my/help/report`.
- **Your reports, last 30 days**: a flush card of the reader's own fault reports (`myReports` in `src/lib/server/my-faults.ts`, the person is `locals.rota`): their words, the item, the day and where it stands as calm words, never red, no names. With none it says "Nothing reported in the last 30 days."
- **Still stuck?** (2026-12-05 polish, `panic/StillStuck.svelte`; patterns from the support pages of Lloyds and GoPay, topics beside "my issue is not listed", on Mobbin): the header's lede is the instruction ("Pick what you see. Each card is a few steps to try, then who to grab."), the deck follows with no extra band, then one band "Still stuck?" over three equal cards from 1280px: Look it up, Report it (one sentence and one secondary button, "Report a problem from Sunday") and Your reports. On a phone they stack in that order. `PanicCards` itself is unchanged.
- `/my/problem` goes back to `/my/help`, and on a phone "Send to the leaders" is the docked bar.

## Kit bag (2026-12-04)

Who has the church camera, in one glance and one button (docs/REFERENCE.md "Gear, faults and panic cards", `docs/CREATIVE-TOOLS-PLAN.md` part 3). Photo and video gear only.

- **Item panel** (`gear/KitPanel.svelte`): a raised card with the item's job colour as a 3px top edge. A square lamp with a shape and a word (a house and "In" when it is in the cupboard, an arrow and "Out" when taken; quiet blue and neutral grey, never red or green), then the state in `--t-lg`: "In the cupboard", "You have it, back by Tue 9 Dec" or "With Sam, back by Tue 9 Dec". Under it one action: "Take it" with a "Back by" date field (default a week, at most 60 days), or "Bring it back" for the holder (primary), or "Mark as back" for a leader (secondary). The date field and button sit on one row from 640px and stack under it.
- **Kit out strip** (`gear/KitOutStrip.svelte`, top of the Gear list): Creative items only, a count line ("2 out, 5 in the cupboard"), then one row per item that is out: tile, name, who and when. Nothing out is one calm line. Hidden when there is no photo or video kit.
- **What I have** (`gear/WhatIHave.svelte`, top of the shoot board): the person's own kit, each row the name, the due words and a quiet "Bring back"; "Take kit" opens a right sheet of the cupboard by job with 44px tick rows, an optional "For which shoot?" (due the day after it) and a "Back by" field when no shoot is picked. A leader also sees "Out with the team" with "Mark as back".
- **Words:** past due is "due back Tue 2 Dec" in the same ink as before, never red, never a count of days, never a nag. First names only. The For you item is "The Wide lens was due back Tue 9 Dec", hub only.
- **Design picks:** the one-big-state-line and one-button layout from OpenTable's reservation screen (Mobbin), key and value rows from Trainline's booking details, a quiet bring-it-back row from Headway's library; none copied.

## Guided fixes (2026-12-02)

For someone mid-service with a phone in one hand: a help card worked through one step at a time (`components/panic/GuidedFix.svelte` at `/my/help/walk/<card>`, logic in `src/lib/guided-fix.ts`, docs/REFERENCE.md "Gear, faults and panic cards").

- **Way in:** "Walk me through it", a solid button on the search help card (palette and `/search`, straight under its title so a phone shows it without scrolling) and on an open card at `/my/help` (`PanicCards` `walkHref`; the live sheet passes none, so it has no button). A page, not an overlay, so it never competes with a toast, tour or moment ("One overlay at a time") and the palette simply closes on the way.
- **One step:** the card title small with its job edge and badge, a row of pips (done, now in the accent, ahead), "Step 2 of 5", then the step itself as the heading in `--t-2xl` (Large text grows it through the tokens), and its guide link when it has one. Under it, "Fixed it" (primary, tick) and "Still broken, next step" (secondary, arrow; "Still broken" on the last step). Side by side from 34rem, stacked below, full width, 44px and up. Never red: still broken is not a fault of the person.
- **Endings:** "Fixed it" gives a tick on the accent tint, "Glad that worked", which step did it, "Done" and an optional "Tell the coordinators what happened". Running out gives "Grab a coordinator" with the card's role in the sentence (never a name), "If all else fails" in a quiet box, the "Something's wrong?" door (`/my/help`) and "Log it for the coordinators". The reply shows as a status line in place of the button.
- **Back is always there:** "Previous step", "Back to the last step" from an ending, and "See the whole card" from the first step.
- **Focus and motion:** each change moves focus to the new heading (no live region, so it is read once). A new step rises 10px over `DUR.move`; reduced motion gets a fade only. Pips change colour on `--dur-swap`.
- **Never invented:** the steps are the card's `tries` in their order, nothing else. Counts only (`walk.fixed`, `walk.grab` in `usage_counts`), never who.
- References (patterns only): a troubleshooting screen with a large headline and its actions together under the steps, one recipe step at a time in large type with the rest dimmed (cooking modes), and numbered help steps that end in "if these do not help, contact support".

## Live captions (2026-12-04)

Views in `src/lib/components/captions/CaptionView.svelte`; booth page `/my/captions`. `watch` is always
black with white text for a room screen or phone: the newest line large (type tokens times a factor, so
Large text enlarges it), older lines dimmer, nothing animates. `obs` is a transparent bottom strip with a
dark outline on white text. Both carry the line "Captions are automatic and may be wrong." and a calm
"paused" word when the model is out of reach or a limit is met (never red, no countdown). The raw black
and white have `raw-ok` reasons. The booth page uses the standard cards, a native `meter` for the input
level, and the honest line at the top. Polish (2026-12-05): the OBS page makes `html` and `body` transparent
too (`:global(html:has(.cap.obs))`), because a browser source is only see-through when the page is; before
that it drew the hub's navy behind the words. Until "Find inputs" has listed the audio inputs the input
select says so in its one option instead of showing an empty box, and the day's limit reads "audio chunks".

## Live Sunday

Components in `src/lib/components/live/`. Used on the order page, This Sunday and `/worship-team/order`; with no run live those pages look as they did.

- **Now panel** (`LiveNow`): a status bar (red Live lamp, service, who is calling, time since start, "Caller reconnecting" or "Reconnecting") with the device options; then two cards. "On now" is a word, a solid outline and first place; "Next" a word, a dashed outline and second place, with "Standby" when set. Your cue is the largest text. A job with nothing to do says so calmly. Titles and cues have fixed heights, so a new item never moves the page. Options sit beside the bar from 768px and under the cards on a phone.
- **Caller strip** (`LiveDock`): the last row of a frame that ends above the tab bar (see "Fixed strips never cover content"), not an overlay. Back, one big button, Something's wrong, End. On the last item the big button reads "End service" and opens the same "End the service?" confirm as End (`LiveEnd`), with One-tap Go on or off (`endsService`). Standby is outlined and dashed; Go is solid: word, icon and shape, not colour alone. Controls are 56px (64px in Large text). Followers get "Back to now" while browsing and Something's wrong; a dropped connection is repeated here. A worship-only follower has nothing to press, so there is no strip.
- **Tiles and rows**: `CueTile mark="now" | "next"` (pill plus heavy solid or dashed outline); the run list and List view carry the same words.
- **Pre-flight board**: the existing station boards. Lamps read Not here, Here (half lit), Ready; the header says "3 of 4 here, 2 ready, Camera not here yet" (never red); each tile shows its checklist count; your own tile is a button, with a full-width button under the board.
- **Done board**: "Done" in place of the gauge, "Served" or "Was needed" lamps.
- **Phones**: while live, a person with a job (and the caller) loses the page's view controls so the Now panel is first. The page scrolls to the current tile only once the Now panel is already scrolled away.
- **Help sheet** (`LiveHelp`): `PanicCards` in a `Sheet`, your job's and the general cards first, "Show every card", and "Tell <caller> I have a problem". The caller sees an amber notice with job and first name and one tap to clear.
- **Booth dim**: `:root[data-booth='dim']` in `app.css`, on top of the dark theme, only while a live page is open. AA is checked by `booth-dim.spec.ts`. Never red.
- **Polish 2026-12-05**: on a phone, a caller or follower with no job of their own reads every job's cue in two lines (never an ellipsis), in a fixed room of one row per job on the order (`--rows`) so the page still never moves; under 480 the follower's bar drops the clock's icon and its side padding so the Screen button is never clipped; the Show report sheet had "Thank the team" twice and has it once.
- **Motion**: item changes use `rise` at 170ms; reduced motion gets none. No GSAP.
- References (patterns only): stage-management standby and go calling, and broadcast tally practice (one caller, current and next, red only for Live).

### Live Sunday, journey pass (2026-11-30)

- **One bar** (`LiveNow`): lamp, service, who is calling and the clock on the top row; the options (Big cue, One-tap Go or Buzz on change, Booth dim, the wake word, Take over, **End service**) on a second row that wraps (never scrolls sideways: every control is on screen at 320 and 390 wide) and sits beside the top row from 768px; a 6px **progress strip** along the foot ("Item 5 of 17" for screen readers). One "Reconnecting" word, in the dock, never twice. **The caller below 1024px** (wave 2.5) gets one "Run options" button in place of the chips: a `Sheet` of `SettingRow`s (Screen, Booth dim, One-tap Go, Big cue), each with its state as a word; "End service" stays in the bar beside it, never in the sheet. From 1024px the caller's chips sit in the bar as before. The Start, End and Take over confirms are the kit `Sheet` at `width="narrow"` with the answer in the pinned footer.
- **Stations strip** (caller only, `lr.state.stations`): a pill per job on the service, "Sound Jordan Following" / "Not on yet" / "Needed": green dot plus a word for following, a hollow dot for the rest, never red. "Following" means that person's screen asked for the state in the last 30 seconds (`live_presence`, written by `liveState`, only for people with a job on the run's service).
- **Before, now, next**: the item before is one quiet line (a phone only), "On now" is the dominant card, "Next" the dashed one. A person's own cue sits in a box with the job's colour as a bar and a wash and the job's name above it. A caller with no job on the service sees every job's cue, one line each (four lines of room, so nothing moves).
- **Big cue** (`BigCue`, a native `<dialog>`): the job colour bar, the job name ("Your cue, Sound"), the cue in type from 2.75rem to 5.5rem (7rem wide), then On now and Next in a box of fixed height. It follows the run; Close or Esc leaves it. A cue changing uses `cueIn` (a 170ms rise and fade, a plain fade under reduced motion).
- **The dock**: the big button is the whole top row (Standby, then Go; on the last item the Go reads "End service"), Back and Something's wrong under it. **End is never beside Back**: it lives in the options row (`LiveEnd`), behind a confirm, and every way of ending (that, or the last Go) raises a two-minute **Undo** toast (never under the report sheet: the sheet carries "Take the End back" and the toast returns when it closes); the report sheet offers "Take the End back" and "Make the recap" (a coordinator) while it is true. The server action is `resume` (`resumeRun`, only a run ended by hand or by the last Go, within two minutes, nothing else live).
- **Run list and tiles**: the row on now is filled, the row next is tinted, each with its word ("On now", "Next").
- **Phone order dock** (not live): two lines (where you are and the title, then your cue and "All jobs"), 67px against about 110px; the section chip row fades at an edge that has more.
- **One day for the page**: while a run is live, This Sunday and the order describe that run's date (`liveTeamDay`), the header says "<service> is live", never "Done"; otherwise the day moves on once every service is packed down.
- **Sync**: with no push socket open a live run is read once a second (`FAST_POLL_MS`, followers about a second behind; a window focus and the person's own actions still read at once); with the sidecar's socket open a push moves them at once and the poll is the 8 second safety net. A screen also reads on window focus.
- **After the day**: This Sunday, the order and the checklist move to the next Sunday once every service today is packed down (`currentTeamDay`, `finishedToday`), with a one-line note and, for a coordinator, a link to today's recap.

### Following on a phone (2026-12-03, wave 2.2)

- **Height target**: at 375x667 in Standard text a follower sees the status row, On now with their cue, and the title of Next above the dock, without scrolling. The follower's options (the wake word, Booth dim, Buzz on change) move under 720px into a "Screen" `Sheet` of `SettingRow`s behind one "Screen options" button in the status row (the word hides under 480px); from 720px they stay in the row. "Next" sits beside its title on a phone, and the page header's status steps aside while live.
- **Big cue from the dock**: under 720px a follower with a cue gets "Big cue" in the dock beside "Something's wrong" ("Back to now" keeps a row of its own while browsing). There is still ONE `BigCue` on the page, inside `LiveNow`: the dock asks for it through `big-cue.svelte.ts` (`bigCue.can`, `bigCue.ask`). Under 480px Big cue is as wide as its words so "Something's wrong" stays whole in Large text.
- **Help sheet footer** (`LiveHelp`): "Tell <caller> I have a problem" and "It's sorted" sit in the sheet's pinned footer, under the cards.
- The caller's side is unchanged by this pass (wave 2.5 owns it), and so is the guarded item-change write.

## Booth lamps (2026-12-04)

**Outside services and the stage message (2026-12-05).** Below the tiles, "Outside services" is a `RowsCard` of `SettingRow`s, one `Switch` each (all off). A row never names a Worker secret: under its hint an off row says where it stands in plain words (`SERVICE_STATE`: "Ready to switch on", "Needs setting up by an admin first", "Needs the booth PC connected first"), and a switch that cannot go on yet is disabled with that reason in its name (a service that is on can always be switched off). The names of the settings sit in one "Setup details" fold at the foot of the card, drawn only for `integrations.manage`. The same words are used wherever a switch waits on a key (the Planning Center card, the Subsplash row in Hub settings): say who has to act, never the key. On the live screen, the caller's bar gets a "Stage message" `Chip` (`live/LiveStage`) only while its switch and the ProPresenter link are on; it opens a `Sheet` with one plain field (the counter from `Field max`), Send and Clear, a line saying what is up now, and a status note. It is the one control that writes to the booth, so it says so in words and never auto-sends.

**Booth links page (2026-12-05, `admin/BoothLinks`).** `/admin/setup/integrations` is a grid of status tiles, one per link (one column, two from 640px, three from 1024px): the link's icon and name, its state as a chip with a WORD (the lamp's own word while on, "Off" while off; never red, never pulsing, amber only for dropped frames), one line on what the hub reads, when it was last heard from, a "Read only" mark and the switch (the same form action as before). A line above the grid counts them ("0 of 3 on"). "How the bridge connects" is a capped-width card under the grid. The tiles carry the lamp words, so the separate strip is not drawn here.

The booth links (docs/REFERENCE.md "Booth bridge") show in three places, all read only.

- **"Is the booth ready?"** (`live/BoothReady`): a heading with the `booth` icon and "2 of 3 ready", then the shared `SystemsStrip` (`label="Booth lamps"`), one lamp per link that is switched on, in the order Stream, Slides, Sound desk. On This Sunday it sits under the run of service; on the order page under the Now panel. Nothing shows when no link is on. Each lamp is a word first ("Streaming", "Ready", "Not open yet", "Not heard from") with a line under it ("On screen: Call to Worship", "Scene: Sunday 9:30, pastor's mic muted"). Tones: `ok` for ready or streaming, `quiet` for every kind of not yet, `warn` (amber) only for dropped frames. Never red, never a pulse: none of these is the Live lamp. Icons and words come from `semantics.ts` (`booth`, `booth-obs`, `booth-pp`, `booth-desk`).
- **"Go to <item>?"** (`live/LiveOffer`), for the caller only, inside `LiveNow` above the flags: the slides icon, "The slides are on <title>. Go to it now?", one button "Go to <title>" and a quiet "Not now" that hides that offer on this screen. It appears with `transition:expand` and goes when the run moves. The button calls the same guarded Go as the dock, naming the item on now.
- **Booth links screen** (`admin/BoothLinks`, `/admin/setup/integrations`): a `RowsCard` of three `SettingRow`s (what each link reads, last heard, a "Read only" `StatusChip` and a `Switch`), a card about the bridge on the booth PC, and the same lamps as a preview.
- The recap's service card adds one sentence about the stream. Counts only.

## Booth TV (2026-12-04)

`/booth` (`live/BoothTv`): a full-screen page for the screen in the booth, signed in and left open. It sits outside the signed-in frame (no sidebar, no tab bar) and has nothing to press. It must fit one screen with no scrolling at 720p, 1080p and 4K, and read from a few metres.

- **Face**: the cue tiles' console navy (`--face`, `--faceink`) in every theme, with secondary inks mixed from `--faceink`. Type uses the TV-only tokens `--t-tv-*`, which follow the screen's width (at 1920px: 88, 64, 40, 28 and 21px; at 3840px twice that, because the caps sit at 208, 152, 96, 68 and 52px so a 4K screen is not left with 1080p type and half its height empty); never use them anywhere else.
- **Header**: the brand tile with the service day, then the run's state (the red `StatusLamp` Live only while a run is live, the one thing that pulses; otherwise a quiet "Not started" or "Ended" word), then the church clock (`churchTime`: hours and minutes large, then seconds, AM or PM and the zone).
- **On the day, with live run shelved** (2026-12-12): the screen follows the clock, not a caller. The header names the service on now or next ("Contemporary at 9:00 am"), with a quiet "Started" word once its time passes (never red or green, never pulsing), and no "waiting" line. The lead panel is the day's order (this week's when the order of worship came in, else the usual one; two columns, three past 24 items), or "No order for this service". Each crew name says "Here" or "Not yet" while arrivals are counted, with "N of M jobs have their person here" above; an empty job is a dashed "Open". Under 1024px (the booth tablet held upright) it is one column that scrolls.
- **Run of service** (the lead, about two thirds wide): On now as the solid-outlined card (an "On now" label bar, "Item 3 of 9", time on the item, the title in `--t-tv-hero` up to two lines, the section and the first line under it, a progress track), then, under the section line, what each job does on the item (`cues`, two columns, the job colour as an edge, up to two lines each so a cue is never cut to an ellipsis; hidden under 900px high), then Next as the dashed card ("Next, on standby" when set), then the three items after it. With nothing live it says so (the header says "Waiting for a leader to call it", so the two words are not the same) and lists the day's services and times in the larger `--t-tv-lg` rows. The clock reads `1:25:02 PM`: the seconds follow a colon so they are never read as part of the hour. The title change uses `cueIn` (a fade under reduced motion).
- **Who is on**: per service, one row per job: the job's colour as an edge and its icon tile, the job word, then the first name (`tvCrew`: first names and jobs only) or a dashed "Open" chip (never red).
- **Booth lamps**: a band along the foot, one tile per link that is switched on (icon, label with a bulb, the word large, its line under it), from the same `SystemLamp` data as "Is the booth ready?". Amber only for dropped frames, never red, no pulse.
- It reads `/live/state` through `LiveRunClient` with `watchOnly`, so a TV signed in as the caller never sends the caller's heartbeat ("Caller reconnecting" stays true). It keeps the screen awake while live, reloads the crew every five minutes, and says so when it cannot reach the hub. Under 900px high the crew packs tighter.
- Patterns taken (never a copy): broadcast lower-third label bars and tally practice (Quartz's live lower third on Mobbin), the "on call now" strip of on-call tools (incident.io on Mobbin), and a plain clock banner (Stripe's test clock on Mobbin).

## Launch screen

What the installed app shows from the tap on its icon until the first page can be used. Built 2026-12-05 ("Going live"). The UI catalogue's launch screens are all stills, a mark centred on a flat field (Acorns, Airbnb, AllTrails), and that is the right first frame because the phone draws it before any of our code runs. The motion after it is the hub's own, from "Console feel": a signal going out and a meter that reads the real load.

- **Three frames that are one picture.** The phone's splash, then `#launch` in `src/app.html`, then the page. All three hold the navy disc at 192px in the centre, so nothing jumps between them. Changing the disc size means changing `app.html` and redrawing the pictures.
- **Light and dark.** The field is the app look's own page colour, `--bg`: `#f6f7f9` in light, `#121211` in dark (`--ln-field`, with `--ln-dim` for the unlit ticks and `--ln-word` for the clock line). It follows the same switch as everything else: `data-theme` when the person chose, else the device. An iPhone's startup picture comes in both (`static/splash/*-light.png` and `*-dark.png`, picked by the phone's own setting; `node scripts/render-startup-images.mjs`). Android draws its splash in the manifest's one `background_color` (`#111318`) whatever the theme, so off an iPhone the field starts at that colour and comes up to the theme's in 0.42s (`launch-rise`, `ln-rise`): the lights come up instead of a flash. Changing the app look's `--bg` means changing `--ln-field` and the script's `FIELDS` and redrawing; `launch.spec.ts` checks all three agree.
- **Inline, no network.** The style, the markup (the logo's own cross and arcs, from `src/lib/assets/crestview-logo-mark.svg`) and a small script all sit in `app.html`, so it paints with the first bytes of the page and needs no app CSS, font or image. Its colours are literals because the tokens have not loaded yet; they are the app look's and the logo's.
- **When it shows.** Only when the first head script adds `html.launch`: the app is installed (`display-mode: standalone`), this is a cold start (once per app session, `sessionStorage` `hub-launched`, never on back or forward), and the page is a signed-in one (`/my`, `/admin`, `/worship-team`, `/wiki`, `/search`). Never in a browser tab, never on the public pages (their heroes are their own entrance), never between pages. `?launch=1` previews it in a tab and `?launch=hold` keeps it up until pressed.
- **The motion.** Three thin rings leave the disc one after another (a signal going out), the logo's arcs dim and return in turn, and a ring of 48 ticks around the disc lights clockwise. The ticks are a meter, not a spinner: `cvLaunch.step` moves them at real moments (0.12 at first paint, 0.55 when the document has parsed, 0.85 when the app's code runs, full when the page is hydrated), through the animated custom property `--ln-p`. Nothing pulses red or green; this is not a status lamp.
- **The hand-off.** `cvLaunch.done()` (root layout, once mounted) closes the meter, then the disc travels and shrinks onto the header's own logo (`data-launch-target` on the `TopRail` logo and the `Sidebar` brand; the first one with a size wins) while the field lifts off the page underneath. About 0.85s from hydration, transform and opacity only, no layout shift, and the page takes presses from the moment `done` is called (`pointer-events: none`), so it never delays anyone.
- **It always lets go.** A load that hangs is released after 8 seconds, a page that is not being drawn (so no animation runs) is released by a timer behind the animation, and any error in the script removes the screen. `launch.spec.ts` holds these.
- **Sunday morning.** Before 1pm on a Sunday one quiet line under the meter reads "Sunday · 9:12 am", from the phone's clock only. No name, no rota, nothing fetched.
- **Reduced motion** (`html.calm`): the still and the meter only, no rings, no travel, a 0.2s fade.
- **Decoration.** `aria-hidden`, no focusable part, no sound. Never put words, a person's name or anything from the server on it.

## Share cards

What a pasted link shows in a chat, an email or a post (Open Graph and X tags). Built 2026-12-03 from a look at how Linear, Vercel, GitHub, Cal.com and Raycast do theirs: one big title with room around it, the logo top left, a small label naming the section, flat colour for the templated cards (photos only on the public ones), a content hash on every image address, and for private links only the place's name (Slack, Figma and Linear show a crawler a generic card, never the item).

- **One card per place**, listed in `src/lib/share-cards.ts` (`SHARE_CARDS`): five public cards lead with an approved photo from `static/photos` (navy text column, photo bleeding off the right with a navy fade, JPEG); the signed-in places (My Sundays, This Sunday, rota, Academy, Guides, team, shoots, gear, live, worship, and the seven coordinator destinations) are flat navy with the section's stroke icon in a tile, a lamp pill (`Team hub`, `Coordinators`, `Worship team`) and the foot "Team members sign in to open this" (PNG). Every card has the sky bar along the bottom, title in Newsreader, words in Figtree, 72px margins, the text on one fixed top line across the set.
- **Drawn ahead of time**, never at request time: `node scripts/render-share-cards.mjs` (Playwright, like `render-brand-assets.mjs`; set `PLAYWRIGHT_FROM`) writes `static/share/<key>.(png|jpg)` and `src/lib/share-cards.files.ts` (served path plus a content hash, so a redrawn card gets a new address and chat apps fetch it again). Titles that would run past two lines step down in size. Keep each file under 300 KB (WhatsApp); `share-cards.spec.ts` checks the files, the size and the path matching.
- **Which card**: `shareCardFor(path)` by path prefix, coordinator pages by their nav group (`adminGroupOf`), anything unknown gets the home card. A new page needs nothing unless it is a new place: then add a card, a prefix and a spec line, and redraw.
- **Signed-in links**: a crawler cannot sign in, so it is sent to `/sign-in?next=...`; `shareCardForUrl` reads that same-site `next` and shows the card of the place the link was for. `Seo.svelte` gives a `noindex` page the card's own title and line, never the page's title (it can name a person or a guide), and no `og:url`. `robots.txt` lets the link-preview bots (X, Facebook, LinkedIn, Slack, Discord, WhatsApp, Telegram) fetch those links, since some of them obey it; `/go/`, `/cal/` and `/api/` stay closed to them.
- **Creative card** (2026-12-03): drawn from the Creative team's own library picture (`media: 'creative-hero-kickball'`). Library pictures never go in the repo, so the renderer fetches it from the live hub (`SHARE_MEDIA_FROM=<hub address>`), and because a release can be withdrawn the card is used only while the page's `libraryPhotos` still holds the picture as public-ready (`shareCardForPage`); otherwise `creative-plain` (the Christmas Eve photo) shows. Redraw after changing that picture in the library.
- **Public pages** use their own title and description with the designed card. A share picture a person picks in the page editor (`seo.image`) still wins once the library says it is ready; the code defaults leave it empty.
- **The address**: no card has the hub's address drawn in, and the tags join the path to `PUBLIC_ORIGIN`, so moving to the church subdomain needs no redraw. `static/og-image.png` stays only so links shared before 2026-12-03 keep their picture.
- **Changing a card**: edit `SHARE_CARDS` or the script, redraw, look at every card (a contact sheet at half size is enough), commit the pictures and `share-cards.files.ts` together.

## Public pages and blocks

The five public pages (home, learn, watch, try, creative) are built from a list of blocks, so the page editor ("Page editor" below) can reorder, hide and reword them without touching code. A page is `PageMeta` (`src/lib/blocks/types.ts`): `seo` (title, description, image) plus `blocks`, each with an `id`, a `type`, an optional `hidden` and plain-data fields (words, lines, `{label, href}` links, photos as `media:<id>`, and fixed choices such as `variant` or `span`). No markup or CSS is ever stored.

- **Block types**: `hero` (photo, page header or reel), `jobCards` (home cards, fan or jobs tabs), `openRoles` (live), `thisSunday` (live), `photo`, `text`, `steps` (timeline, accordion, facts, faq), `gallery`, `quote`, `cta` (`JoinPrompt`), `tryForm` (`TryForm`), `video`, `verse` (the NRSV notice is never a field), `guides` (starters, startHere, byJob, general, fly, creative, index), `deskTour`, `news`, `signIn`, `moments` (layouts band and strip), `manifesto`, `statement`, `hubPreview`, `voices`, `bench` (live), `figures` (live, home's numbers band), `shadowSundays` (live), `perks`, `liveStage` (see "Recruiting blocks") (plus `jobCards` variants `story` and `carousel`, `steps` variants `day`, `stack` and `process`, `guides` fold `browse`, `hubPreview` variant `cards` and `moments` layout `gallery`; see "Home sections (stream 3, 2026-12-02)"). Where one type looks different on two pages it has a `variant` from a fixed list, never free CSS. The `deskTour` block (`components/public/DeskTour.svelte`, words in `src/lib/content/desk-tour.ts`) draws each desk in detail from its maker's manual (`components/desk/DeskPro`, `DeskX32`, `DeskAtem`: the ProPresenter Show window, four X32 strips and Main in their real order, the ATEM SDI Pro ISO panel button for button) in the `--hw-*` tokens, never screenshots or logos; a spot on a small part sits beside it and points at it (`at`, a line and a dot) so it never hides it. From 1024px the drawing takes the full width and the words go under it (name and the one button left, the list right); below 480px a drawing is too small for 44px targets, so its numbers become 24px labels you cannot tap and the list rows (44px) are the way in. Where a freely licensed photo of the same model exists (Wikimedia Commons, no people, cropped, metadata stripped) it sits beside the drawing as "The real thing", credited with author and licence (`photo` in `desk-tour.ts`, files in `static/desk/`, `loading="eager"` because the section is folded); a desk with no free photo has the drawing only, never a maker's or shop's picture. "Being checked" stays until `deskTourChecked` is set.
- **Renderers**: `src/lib/components/blocks/<Type>Block.svelte` (variant markup in `parts/`), drawn in order by `PageBlocks.svelte`, which skips hidden blocks, puts the photo hero outside `.page-wrap` and gives a run of blocks with a `span` (`s-3 m-6` to `s-12 m-12`) one `.dash` grid. Each renderer carries the section's own scoped CSS; anything reaching into a child component uses `:global(...)`.
- **Roles line under the questions** (2026-12-02): `PageBlocks` draws a `steps` `faq` block through `StepsFaq` directly and hands it an `openRoles` `line` block that follows it straight away (`faqLines`, hidden blocks skipped), so the line is not drawn twice. With the questions hidden, or anywhere else, the line renders alone as before. Details in "Home sections, round 2".
- **Inline formatting**: `inline` fields take `[text](href)`, `*em*` and `**strong**` only, drawn by `InlineText.svelte` from marked's inline lexer as Svelte elements, never `{@html}`. Links starting `http` open in a new tab.
- **Links** (every `link`, `links`, address field and inline link): only `/...` (never `//` or `/\`), `#...`, `https://`, `http://` or `mailto:`, with no tab, line break or other control character anywhere. `validatePageMeta` rejects anything else; `InlineText` shows an unsafe link as plain words.
- **Live values** are never frozen into words: live blocks read page data (`openRoles`, `thisSunday`, the timeline's service card), and words may hold a token from `src/lib/blocks/tokens.ts` (`{streamTimes}`, `{liveTime}`, `{job}`) filled at render.
- **Photos**: `media:<id>`, id = the photo stem (the media library's id). `resolvePhoto(ref, page.data.libraryPhotos)` in `src/lib/blocks/photos.ts` takes every id, the hub's own six included, from the ready library picture `loadPage` (and the preview's `loadWorkingPage`) put in `libraryPhotos` via `libraryPhotosFor`: `/media/<id>/<width>.jpg` src and srcset, alt, size and the focal point as `object-position`. A missing or unreleased picture is left out, so its slot draws the panel, never a broken image. The hub's own six (`builtInFromLibrary`) keep their static display size and get an inline focal point only once it is moved off the centre (so the hero's own 50% 30% crop stays); held back in the library = the panel; no library row or no D1 = the static copy in `static/photos`.
- **Defaults** (`defaultPage(slug)`, `src/lib/content/pages/<slug>.ts`) build today's page from the content modules. **Untouched copies** (2026-11-28): a row counts only once a person has worked on it, judged from
  `document_revisions` (every save, restore and publish in the app writes one), never from
  `published_by`, which a direct database write can set. No person's publish: visitors, the
  preview note and search get the code default. No person's work at all: the editor and preview
  open the code default too, publishing or planning first brings the row up to it, and "Copy
  today's words in" refreshes it (credited to Import). A page a person has saved or published is
  never overwritten. **Stored pages**: a `documents` row, kind `page`, slug = the page slug. The published `meta` holds the whole `PageMeta` (`{ seo, blocks }`) and `body` stays empty: the largest default (home) is about 5,300 characters against the 20,000 cap on `meta`, and a test keeps every default under half of it. `loadPage(db, slug)` in `src/lib/server/public-pages.ts` is the single entry point: the published copy if `validatePageMeta` passes (`source: 'document'`), otherwise the code default (`source: 'code'`) for a missing page, a draft, an invalid copy or D1 being down, with the problem logged. Never an empty page.
- **Checks**: `validatePageMeta` is strict (known types, every field the right kind, no unknown fields, unique ids) and is driven by `src/lib/blocks/registry.ts`, which also names each type and field in plain words for the editor.

### The reel hero and the fan (home)

- **`hero` variant `reel`** (`parts/HeroReel.svelte`): starts at the very top of the page (no bar; the corner controls and the bottom nav float over it, so keep their corners clear), `100svh` (min 560px), navy. Fields (all optional so stored pages still validate): `knockout` (the giant words, falls back to the title), `video` (16:9) and `videoTall` (9:16, used in portrait) as `media:<id>` of a library **video**, `stills` (up to 8 pictures), `jobs` (`show` adds the film strip of the four jobs, `parts/ReelJobs.svelte`). The h1 is the `title`; the knockout is `aria-hidden`.
- **Media**: the video (poster from the library, else the first still), or with no ready video the stills as a reel: a hard cut every 1.6s, each pushing in 1.06 to 1.12. Videos go through the library's `resolveVideo` in `loadPage` (`libraryVideos` page data) and the same public-ready gate as photos; null means the stills play. The editor checks `video` and `videoTall` against ready library videos.
- **Usable first, effect second** (rebuilt 2026-11-28). The h1 (`title`), the lede and both buttons are plain HTML on screen from the server render: bottom of the stage, never hidden, never waiting on a script or an animation. Nothing is `aria-hidden` but the decoration. Below 720px (or under 620px tall) only the first sentence of the lede shows (`splitLede`); the rest stays for screen readers.
- **Knockout**: uppercase Figtree 900, letter-spacing -0.02em, one `<text>` per line (`splitKnockout`), in the room `knockoutBox` leaves between the corner controls and the real words (on a short landscape screen, beside them), so the letters never sit over text. `knockoutLineCount` goes by the box's shape: the default is 3 lines in a tall box and 2 in a very wide one. Each line is measured (`getBBox` at font-size 100 once fonts are ready, without waiting for GSAP) and scaled to the box's width (`fitLines` in `src/lib/blocks/reel-fit.ts`), scaled down together if too tall, or stretched with one `scaleY` (cap 2.8 portrait, 1.35 otherwise). It refits on a rAF-debounced ResizeObserver on the stage and the words (size, orientation, text size).
- **Opening**: the poster or first still is there at once; the navy letters settle over it in 450ms (opacity and a 1.06 scale, CSS). It blocks nothing, so there is nothing to interrupt.
- **Runway** (one timeline, `scrub: 0.3`): the section is two screens tall (`2 * max(100svh, 360px)`) with a CSS sticky one-screen stage, at every width. Over that one screen of scroll the letters zoom to 16x (0 to 0.8), the navy fades (0.45 to 0.8) and the media eases in to 1.08; then the hero scrolls away. **Never pinned, never snapped**: no `pin`, no ScrollTrigger `snap`, wheel, swipe, Page Down, Space and End are the browser's own.
- **Scrim**: navy up to where the real words reach (`--words`, set from the measurement) and clear above, so the letters stay bright; a light one behind the corner controls. A left-hand scrim on a short landscape screen. White text only sits on it.
- **Pause and Skip** (`.ctrl`, 2026-11-29): ONE pill, top right under the corner controls at every width, holding the Pause/Play icon button and the **Skip intro** link, split by a hairline. Skip is a link to the first thing after the hero (`.after`, which holds the film strip): a smooth scroll (instant under reduced motion), focus moves with it, no history entry. The old **Scroll** pill is gone. The first screen carries at most three floating things: the sign-in corner, this pill and the Dock (plus the wordmark). 44px under a coarse pointer; Skip works without scripts. The lede is `clamp(1.125rem, 1.7vw, 1.5rem)` and the buttons sit under it on their own line with `--s-3` above, never beside another control.
- **Reduced motion, or GSAP not loading**: a plain one-screen hero with the footage (no knockout, zoom or runway), headline, lede and buttons as above; Under reduced motion nothing plays until the visitor presses Play. A visible **Pause/Play** button (`IconButton`, 44px) stops the video and the reel (WCAG 2.2.2). The no-script styles live in `app.html`, never in `<svelte:head>` (a client navigation would make them live).
- **Design picks** (patterns only, 2026-11-28): Hazel (first frame carries headline, one line and two buttons), LEOLEO (short scrubbed runway, no snap), Cornerstone Church (native-length hero, headline and actions bottom left), NN/g "Scrolljacking 101" (keep effects short, never put the key content behind them). No good Skip example was found; ours is a plain link.

### The film hero (2026-11-30)

- **`hero` variant `film`** (`parts/HeroFilm.svelte`) replaces the reel for the public redesign (`docs/PUBLIC-REDESIGN-PLAN.md` 5.1). It uses `title`, `lede`, `buttons`, `photo`, `video` and `videoTall`; `sunday`, `knockout`, `stills`, `jobs` and `badges` are ignored. No knockout, no zoom runway and no Skip pill. Home and `/creative` use it. `PageBlocks` treats it like the reel (full bleed, outside `.page-wrap`); the white top corners come from `PublicShell` (`onDark` on `/` and `/creative`), so nothing is keyed off the variant.
- **Frame**: one section, `100svh` (min 560px), `--pub-stage`, starting under the floating corners. The film is `object-fit: cover`, `videoTall` in portrait and `video` in landscape (`pickVideo` over `libraryVideos`, the same public-ready gate as the reel). The still (`block.photo`, else the hub's first still) is painted at once as an `img` under the `video` and is the LCP; the video carries no `poster` while there is a still (2026-12-05: a second big picture at high priority slowed the first screen), so it is see-through until its first frame. Only with no still does the library poster go on the `video`. With no ready video the still is the hero, full bleed.
- **Words** (server-rendered, never hidden): bottom left, `h1` in `.pub-display-1`, lede at `--pub-lede` (max 34em; under 720px only the first sentence shows, `splitLede`, the rest stays for screen readers), then one row: a filled white button, a plain underlined link, and the Pause/Play `IconButton` (44px) at the end of the same row. On phones the button is full width and the link and Pause share the next line. Content clears the top corners (`--topline-h`) and the Dock (`--dock-clear`). A bottom-up scrim of `--pub-stage` sits behind the words, and a light one behind the corners.
- **Motion**: the words rise 16px and fade in once on load (CSS, 560ms, only under `prefers-reduced-motion: no-preference`). On scroll the media scales 1 to 0.96 and gains `--r-xl` over the first 60% of the hero's scroll out (GSAP ScrollTrigger via `loadMotion()` in `onMount`, `gsap.matchMedia()`, `scrub`, reverted on destroy; no pin, no snap). If GSAP fails to load nothing changes.
- **Video**: muted, `playsinline`, `loop`, `preload="metadata"`, started after mount. Under reduced motion or Save-Data it does not play (poster plus Play). It pauses when the hero is off screen (IntersectionObserver) and resumes on return unless the visitor paused it. The Pause/Play button is drawn only when a video resolves.
- **Team strip and chapters** (2026-12-11, step 1 of `docs/PUBLIC-LIFT-PLAN.md`): optional hero fields `chapters: 'teams'` plus `chapterAv`, `chapterCreative`, `chapterWorship` (library videos, `media:<id>`; all optional, a stored page without them shows no strip; home's default sets them, so a stored copy of home needs a leader to pick "Team strip at the foot" and the three chapter clips in the page editor). With `chapters` the last child of `.content` is a `nav` of three cells from `TEAM_INFO` (name, colour dot, 2px rule), above the Dock's `--dock-clear`. All three clips ready: one `video` (no `loop`) swaps its `src` per chapter, each chapter plays up to 12 s (`CHAPTER_MAX`) then the next starts, the last returns to the first. The names are buttons (`aria-current` on the playing one; click or Enter jumps; Arrow keys, Home and End move between the three), the playing chapter's rule fills with its team colour, and only that cell shows an "About the team" link to `/av`, `/creative` or `/worship`. Any clip missing (and always in fixture mode and CI, where videos resolve to null): today's single film, or the still, and the names are plain links with an empty rule, no progress. The still stays the LCP (no second high-priority picture); one Pause/Play covers every chapter; the film pauses off screen; reduced motion and Save-Data start paused, so nothing advances. The first screen's layout (headline, lede, button) is unchanged; the strip only adds a row under the buttons, and under 480px the colour dot sits above the name so three names fit 320px. References for the pattern: Electra Filmworks, Casa Momo hero and Freshman (Details), chaptered like a film menu, not copied.

- **`jobCards` variant `fan`** (`parts/JobCardsFan.svelte`, polished 2026-11-29; the name is kept so stored pages still validate): home's `#jobs` section. The figures (`panels`: a big numeral and a short phrase, defaults in `DEFAULT_PANELS` in `src/lib/blocks/fan.ts`) have their OWN row of three white cards above the jobs; then the four AV jobs as plain cards, one column, two from 640px, four from 1024px: photo (4:3), colour bar, name, ALL of the words (never clamped), the time it asks and "What it involves". No tilt, no overlap, no GSAP (the old fan overlapped its cards and cut their text). A card opens a quick look (`Sheet`): what it involves, what a Sunday asks, what you need to start, the time, "Try <job>" to `/try?job=<key>` and "Watch a video first" to `/learn`. The section's link goes to `/creative` for the two Creative jobs. The reel hero's film strip links to `#jobs`. `fanCards`, `aside` and `portionIndex` in `fan.ts` are no longer drawn (kept, with their tests, for stored fan pages).

### Inner pages (learn, watch, try, creative)

The inner pages share one look, built in the renderers so the published `documents` rows show it without republishing (new fields are optional with defaults). Motion lives in `components/public/page-motion.ts` (actions `lineReveal`, `clipReveal`, `timelineMotion`; GSAP only through `loadMotion`, in `gsap.matchMedia()`, reverted on destroy) and `scroll-reveal.ts`. Reduced motion: nothing moves and nothing is hidden. A heading that holds a button (the accordion rows) is never line-split.

- **Rhythm:** a page without the home hero gets `data-rhythm="inner"` on its `.page-wrap`s (`PageBlocks`): `--s-12` rising to 7rem between sections and below the last one (`PublicShell`). Heroes (every style) and the join band run full bleed, outside the frame. Section headings (`SectionHeader display`) are the sans `pub-display-2` (Figtree 700, `--pub-display-2`; redesign 2026-11-30, `display` is public-only); the line reveal comes from `scrollReveal`. The serif stays for `quote`, `verse` and `voices` only (wave 2.9: job numerals, the marquee, the manifesto and every page title are Figtree).
- **`hero` variant `page`** (`parts/HeroPage.svelte`): plain page colour (the corners are ink here, so the top is light). The h1 is the sans `pub-display-1` (Figtree 500, `--pub-display-1`), its lines rise from a mask; from 1024px the lede and badges sit beside it. A `photo` shows large (4/3, 21/9 from 1024px) opening from the bottom (`clipReveal`, clip-path inset) with a drift (yPercent -8 to 8 under a 1.18 scale). With no photo, a staircase of three approved hub photos chosen by the page's path (`STRIPS` in the component, only `/try` since round 2; the hub's own six through `resolvePhoto`): one wide over two squares on a phone, 5fr 4fr 3fr at 100%, 80%, 60% height from 1024px, staggered reveal. **Compact** (round 2, 2026-12-02, after Details Kononenko and the catalogue's `kinfolk`): with no photo and no strip (`/watch`, `/learn`) the title drops to `clamp(2.75rem, 7vw, 5.5rem)`, the lede sits beside it from 768px, and the hero pulls the frame up so the page's own thing (the off-air stage, the desk tour) starts one `--pub-stack-3` below the title, inside the first screen at 1440 and 375. `ui:space` skips hero gaps. The off-air stage (`LiveStageBlock`) pads `--pub-section-tight` and is `min(46vw, 34rem)` tall from 768px, so its words are in that first screen too.
- **The deal** (five photo cards and a "0 to 100" counter over the inner-page hero) was retired 2026-11-30: it clashed with the calmer look and the page transitions and hid the headline for about 2.5s. `HeroDeal`, `deal.ts` and its spec are gone; the hero's own reveal (title lines rise, the picture opens from the bottom) plays at once, with no `sessionStorage` key.
- **`jobCards` variant `tabs`** (no default page uses it since `/jobs` moved to home; `parts/JobCardsTabs.svelte`): a sticky jump bar (anchor links, `aria-current` follows the job in view through an IntersectionObserver, `top: var(--sticky-top)`), then one big section per job with id `tab-<key>` (so `/jobs#tab-stream` still lands), picture (clip reveal) and words side by side, flipping sides from 1024px: a job colour bar, the number, the name at `clamp(2.75rem, 8vw, 5.5rem)`, what it involves, the time it asks, "Try <job>" to `/try?job=<key>`. The guides below are those of the job in view.
- **`steps` variant `timeline`** (no default page uses it since `/sunday` moved to home): a rail whose sky fill grows with the scroll (`timelineMotion`; full without motion), each step rising in, its number in the serif at `clamp(3.5rem, 9vw, 6.5rem)` going from grey to ink once the line has passed it. `facts` is three numbered columns between hairlines, no boxes (home's compact "What a Sunday is like", `#sunday`).
- **`guides`** (`/learn`): cards with sans titles; a YouTube guide shows its own still (`guideThumb`, linked from i.ytimg.com, never re-hosted) at 16/9 with a play badge, which leans in on hover, and the arrow nudges 4px.
- **`photo`, `quote`, `verse` without a `span`** (inner pages; with a `span` the home card look is unchanged): the photo big (4/3, 7fr beside 5fr words from 1024px, clip reveal), the quote a serif pull quote `clamp(2rem, 5.5vw, 4.25rem)` under a sky rule (its lines rise), the verse the same size on navy.
- **`cta`** (`public/JoinPrompt.svelte`): an inset rounded navy panel (the same panel as the closing, see "Closing panel and the quiet footer"): headline in `pub-display-2` (only page heroes are display-1, 2026-12-02) with the line reveal, the lede, the three facts as numbered columns, a white button (an outline when `emphasis` is `secondary`) and the line beside it. Optional `marquee` (a short phrase; empty or missing = none; `public/Marquee.svelte`) drifts across the top of the band in 70 seconds, pauses on hover or focus anywhere in the band, stops under reduced motion, and is `aria-hidden` with the words read once. The default for Get involved carries it; a stored copy gets it by adding the field in the page editor.
- **`video`, `tryForm` page:** the player or stage opens with a clip reveal. `/try` itself now uses `tryForm` style `closing` (see "Public redesign"); the `page` style remains for stored pages.
- **`steps` variant `process`** (`parts/StepsProcess.svelte`, Creative's "From your first Sunday to the screens", round 2 after the catalogue's `how-we-work-accordion-cards-interaction`): one process instead of the old "where it ends up" and "how it works" triplets. From 1024px the heading, the `note` as its line, an "03 of 05" counter and a thin progress bar stick on the left (5fr) while numbered step cards roll by on the right (7fr). The card crossing the middle of the screen is lit (IntersectionObserver, a thin middle band): the card colour with a 2px ink ring and a sky numeral, never navy (a navy card reads as a panel). Every card's words always show. Cards are `--r-lg`, `--pub-tint`, `--pub-card-pad`. Below 1024px the heading sits on top and the cards still light. No script: plain cards; reduced motion: the light changes with no fade.
- **`guides` `fold: 'browse'`** (`parts/GuidesBrowse.svelte`, Learn's "Go deeper", "Photo and video", "How the room fits together", round 2 adapted from Details Vault "Accordion Strips"): a browse row, the picture beside the heading and lede (5fr and 7fr from 1024px, the picture sticky beside the open list; on top on a phone), the list behind one pill button ("See the guides by job", "See the free lessons", "See the guides"; native `<details>`, 44px, the inner SectionHeader hidden). The picture opens from a thin strip to full (clip-path inset 38% to 0) and brightens from 60% as the row scrolls into the middle of the screen, a CSS view timeline only (no script, no layout shift); no view timelines or reduced motion: open. Pictures are the hub's own six by default (`USUAL`: the desk, Christmas Eve, the room), and the block's optional `photo` (`media:<id>`) overrides. Rows stack as one ruled list; the last ends on its content. Anchors inside (`/learn#creative`, `#learn-sound`) open the list first, as FoldRow does. The Vault piece's SplitText, Lenis and pinned stage were left out: Learn's lists are long, so they stay in the flow.
- **`fold`** (optional on `guides` variants `byJob`, `creative`, `general` and on `deskTour`; `folded` or missing = `open`, guides also `browse` above): the block sits closed behind one ruled row (`parts/FoldRow.svelte`, native `<details>`, the block's title as an h2 inside the summary at 18px/600, 56px tall, 60px on coarse pointers, 200ms open). The block's own heading is hidden inside so it is not said twice; adjacent rows stack as one list. A link to an anchor inside (`/learn#creative`, `#learn-sound`) opens the row first (on load, `hashchange`, after client navigation).

### Gallery block and the Creative page (built 2026-11-23)

- **`gallery`** (`GalleryBlock.svelte`, pure helpers and tests in `src/lib/blocks/gallery.ts`): `title`, `lede`, 2 to 9 `items` of `photo` (`media:<id>`), `caption` (never a name) and `size` (`normal`, `wide` or `tall`; the first tile always leads). Pictures resolve through `resolvePhoto`, so one that is missing or not public ready draws `PhotoPlaceholder` (never a broken image) and is skipped by the bigger view. `width` and `height` come from the stored picture, so nothing shifts while images load; the first four load eagerly, the rest lazily.
- **Phone (under 1024px)**: a scroll-snap row, tiles `min(78vw, 340px)` at 4/5, the next tile peeking past the gutter, caption under the tile, "3 / 7" count and Previous and Next buttons at 44px (WCAG 2.5.7, so no swipe-only). **From 1024px**: a 12-column mosaic (`clamp(150px, 13vw, 200px)` rows, 8px gap): the lead 6x2, others 3x1, `wide` 6x1, `tall` 3x2, captions at `--t-xs` under each tile; hover and focus lift the picture 1.02 in 200ms.
- **Bigger view**: a native `<dialog>` opened with `showModal` (focus held inside, Escape closes, focus goes back to the tile that opened it). Close, Previous and Next are 44px buttons with `aria-label`; arrow keys, Home, End and a sideways swipe move between pictures (wrapping); a counter and the caption sit under the picture, and from 1024px a 64px thumbnail strip. It opens with a 200ms fade and 8px rise. Reduced motion: no reveal, no lift, no transition.
- **`steps` variant `faq`** (`parts/StepsFaq.svelte`): ruled native `<details>` rows, heading left and rows right from 1024px, 200ms open where `::details-content` can animate and instant otherwise. `steps` also has an optional `title` (heading for `facts` and `faq`). **`guides` variant `creative`** (`parts/GuidesCreative.svelte`): the free photo and video lessons from `creativeGuides` in `learn.ts` as grouped plain links (links only, own tab), landing at `/learn#creative`.
- **`/creative`** (`src/lib/content/pages/creative.ts`, slug `creative`): the `film` hero since 2026-12-03 ("The film hero" above: `video` `media:creative-hero-16x9-v2`, `videoTall` `media:creative-hero-9x16-v2`, a silent loop of hard cuts of church life (wide 23 cuts, 27.8 s; tall 24, 29 s: the v2 recut of 2026-12-06 dropped a portrait clip from the wide cut, which the first build had stretched), VBS first; still, poster and reduced-motion view `media:creative-hero-kickball`; no opening, which is home's alone; white corners as on home; in fixture mode and CI the videos resolve to null and the still is the hero, so `ui:space` measures that layout), the gallery second (it leads with pictures), the two creative job cards, one `process` of five steps (`#how`, round 2: it replaced "Where your work ends up" and "How it works"), the FAQ ("Who is it for?", one camera answer, the under-18 answer; each fact said once: time in "How much time is it?", approval in step 03; trimmed 2026-12-03) and the same `tryForm` `closing` form as home (round 2; it replaced the join band). The old intro card and "Who it's for" panel are gone (2026-11-30). It is listed in the Menu (`morePages`). Its job cards open "Try a Sunday" with that job picked. The pictures are library-only (`media:creative-*`, imported with `scripts/creative-media-import.mjs`, docs/REFERENCE.md "Media library"): until they are in the library every slot draws its panel. Home links to it from the jobs section.
- **Design picks** (patterns only, 2026-11-23): Studio375 and Gravelle du Parc (hero), Photoyoshi, Meech213, Camille Mormal, Ottografie (rows, mosaic, lightbox), GKC Architecture (FAQ), Made Good Designs image viewer and nonprofit mobile page, Airbnb iOS photo tour (Mobbin, browse only).

### A year of pictures and the job screens (2026-12-03)

The public pages used to lean on one November weekend. Since 2026-12-03 they draw on the `life-*` set: 78 photos (`life-<event>-NN`: `maundy`, `easter`, `vbs`, `sunday`, `shoebox`, `souper`, `ash`, `fair`) and 17 clips (`life-clip-<what>`, 3.5 s, muted, 720p), library only, loaded with `scripts/creative-media-import.mjs <manifest> --release-by <name> --release-at <date>` (the manifest and web copies stay outside the repo). All were taken on a proper camera; phone pictures were left out on purpose.

- **Home `moments`** (`momentItems` in `content/pages/home.ts`): 30 tiles (the gallery layout's `GALLERY_MAX`, raised from 18: three rows of ten), twenty photos from eight services and events with a clip as every third item. A test holds the spread (at least eight events), so a later edit cannot quietly go back to one weekend.
- **Home steps**: each "Your first Sunday" step has its own photo from the set. The Questions picture stays a photo with a static fallback, because that layout is measured by the spacing audit in fixture mode, where library-only pictures do not exist.
- **`/creative`**: the gallery's nine teaching captions keep their words over new pictures, and a `moments` block in the `strip` layout (`#year`, "A year of things to shoot", `yearItems`) sits under the two jobs with 24 photos and clips (`STRIP_MAX`, raised from 12), the first Creative set mixed with the new one.
- **Job screens** (`PhotoPlaceholder`): when a slot has both a photo and a job `tone`, the photo wears that job's screen, drawn in CSS over the picture: a channel tag, name plate, fader and level bars for Sound; "On screen" and a row of slides for ProPresenter; a player bar for Stream; a programme monitor (camera tag, PGM, lower third, level bars) for Camera; a viewfinder with exposure for Photo; thirds guides and timecode for Video. Rules: decoration only (`aria-hidden`, the photo keeps its alt text); every mark is in the job's own `--<job>solid` colour on a dark plate, **never** the red and green that mean Live and Next, and never the word "Live"; nothing moves; under 260px of card width only the corner tag stays (a container query), so small cards keep the picture clear. The job photos still show worship, not the booth: the overlay says what the job does to that moment, it does not claim the picture is the booth. Camera's photo is a library one (`libraryJobPhotos.cam`), since no booth photo exists.
- **A job clip under the screen** (2026-12-03): a job item may name a `clip` (a ready library video; the Video job does, `libraryJobClips` in `content/pages/shared.ts`). `PhotoPlaceholder` draws it over the photo and under the screen, muted, looped, with no poster, so the photo shows until it plays; the card that owns it decides when: the Creative cards (`JobCardsGrid`) while the card is half on screen, the home carousel for the current job only. Every playing clip has a 44px Pause button in a corner the screen and the card leave free (bottom right on the cards, bottom left on the carousel); reduced motion and Save-Data start paused. The marks of the screen itself still never move. No ready clip, no photo or no script: the photo alone.

### A year, indexed (public lift step 7, 2026-12-12)

Off home since 2026-12-12 (Nathan: "Lets get rid of A year at Crestview"): home's default no longer holds the `pictures` block, nor its Dock item; an old `/#pictures` link lands on `/creative#gallery` (`HOME_GONE_HASHES` in `moved.ts`). The block type, the `index` option and `EVENT_INFO` stay in code for other pages and stored copies; do not bring the year section back to home without Nathan.

Home's `moments` block (`layout: 'gallery'`) takes an optional `index: 'show'` (editor: "Index of the year", Show it / Leave it out; missing = hide, so stored pages and the other pages' galleries are unchanged). With it, `MomentsGallery` leads with a numbered index of the year's events and the sliding wall follows as the proof.

- **Rows**: `yearEvents` (`src/lib/blocks/moments.ts`) groups the wall's tiles by `life-<event>-NN` and names them from `EVENT_INFO` in plain words with a season or church-year point (`when`, left off where not certain: Souper supper and the craft fair have none). Order is the church year, Lent first. Only events with a picture in the wall show; clips and `moment-*` ids belong to none. Names never include a person. Every row is a real `<button>` (number, name, when, a 56px thumbnail), the whole list is in the server render, and the accessible name is the event plus "open its pictures".
- **Choosing a row** (click, Enter, Space) opens that event's pictures in the existing picture dialog, scoped: Previous, Next and the count stay inside the event, and closing returns focus to the row. Choosing a wall tile still opens the whole wall.
- **Wide screens** (1024px and up): ruled rows in display type with the number, the active row (hover or focus) bright and indented, the others `--ink2`, and one large 4:5 picture that is sticky beside the list and crossfades to the active event's first picture (opacity only; none under reduced motion). The row thumbnails hide there. Phones: the thumbnail sits inside each row, nothing sticky.
- **The wall** keeps its three sliding rows, labelled "All the pictures" (the heading moves to the index), and its scroll track is 200svh instead of 260svh when the index is on. The spread test and the picture rules (public-ready only, `PhotoPlaceholder`, eager or lazy) are untouched.
- **References** (patterns only): Details Harvest Hall (numbered rows brightening at the centre, a thumbnail beside the name), McALPINE (an index with a thumbnail beside the active row) and OH Architecture (a stacked list, the active name dark and the rest light, a picture panel beside it). Mobbin and the local catalogue were not searched for this step.
- **Local preview**: fixture mode has no `life-*` pictures, so the index is empty there and the section looks as before; the real index shows only with the library, so check it live.

### Showcase blocks (moments, manifesto, guides fly)

Three blocks: `moments` is home's one proof section (a calm lead-and-two band since 2026-11-29), the `fly` guides open `/learn`, and `manifesto` is in no default (stored pages and the editor can still use it). Pure maths lives in `src/lib/blocks/moments.ts`, `manifesto.ts` and `fly.ts` (all tested in `showcase.spec.ts`); the components only read the scroll and write styles. GSAP only through `loadMotion()`, in `onMount`, reverted on destroy; `manifesto` and `fly` use one rAF-coalesced scroll handler and no GSAP. Reduced motion: nothing moves and nothing is hidden. `moments` and `manifesto` sit outside `.page-wrap` (`bleeds` in `PageBlocks`, like the heroes).

- **`moments`** (`MomentsBlock.svelte`; fields `title`, `items` up to 40 of `{ media, caption }`, `featured` kept for stored pages but no longer used). `media` is a field kind: `media:<id>` of a library **photo or video**. The loader resolves each ref both ways (`mediaRefs` in `edit.ts`, `libraryPhotosFor` and `libraryVideosFor`), the editor refuses one that is neither a ready photo nor a ready video, and `resolveMoments` drops any item that did not resolve. Fewer than 5 resolved items are topped up with the approved photos in `photos.ts`; nothing resolved draws nothing (`planMoments`).
  - **Shape** (2026-11-29, replacing the five-column arrival mosaic, which was a dense wall of small pictures under a tiny label): a navy band with a display heading (`clamp(2rem, 5vw, 3.5rem)`, the block `title`), then ONE large lead picture and two big supporting ones: on a phone the lead full width (4:3) and two squares under it; from 768px the lead takes the left 1.6fr over two rows (min 26rem) and the two supporting pictures stack in the right 1fr. Only the first three items that have a still draw (a clip shows its poster), only public-ready ones, and a missing slot draws `PhotoPlaceholder`'s panel, never wording. The section has `id={block.id}`. No captions are drawn (alt text only), nothing plays, nothing needs a control, no GSAP; it fades in with the page's `reveal`.
- **`manifesto`** (`ManifestoBlock.svelte`; fields `photo`, `lines` up to 5). A 100svh photo sticks inside a 180svh track, so the pale panel rises over a still picture. The panel's crest is an overlay clipped by a 121-point polygon, y = 100 - 100 A / (1 + d^2)^1.5 with A = 1 - (1 - p)^2.2, d = (x - 50) / (12 + 310 p^4) (the divisor doubled below 768px) and p = clamp((innerHeight - sectionTop) / (0.72 innerHeight)): a small centred hump that spreads and flattens, and runs backwards on the way up. The sentences are Figtree 700, `clamp(2.1rem, 1.7rem + 1.7vw, 3rem)`, in a 14em centred column, split into per-letter spans under a visually-hidden full sentence (the letters are `aria-hidden`). Per paragraph: 40 units fading in to faint (0.2), then (letters + 10) units in which each letter darkens 0.2 to 1 over 10 overlapping units, left to right; the next paragraph follows. Scroll maps from the first paragraph's top to the last one's bottom, each 80% down the screen; opacities are quantised to 0.02 and written only when they change. Reduced motion: a flat edge (no crest), a 100svh track and every letter fully dark.
- **`guides` variant `fly`** (`parts/GuidesFly.svelte`; optional `statement`, default "Learn the jobs at home, at your own pace."). It shows the free YouTube videos (the ones with a still). A tall track with a 100vh sticky stage and 1400px perspective: the centred statement holds, then blurs to 6px, fades and shrinks to 0.82, while the cards fly in from above, below and the sides along slightly curved paths (start scale 0.9, depth -160px, tilt 14, swing 16, bank 9 degrees, a 3px blur that sharpens) in rank order (the centre top first, then its neighbours, outward), 0.06 progress units apart with a quartic ease-out, into a 3-column grid that then drifts up to show the last row. Progress is smoothed (blend = 1 - 0.82^dt). Only above 1000px with 6 or more cards; below that, under reduced motion, and as soon as keyboard focus enters the grid, it is a normal flowing grid. Card hover or focus: a thin border appears and "Watch" underlines. `/learn` uses it for its top block (`start`).
- **New field kinds** for these: `media` (a library photo or video ref, shown as a text box like `video`) and `number` (a whole number from `min` to `max`, optional); `lines` and `items` also take a `max`. A stored page only gains a new block when someone adds it in the page editor (or the page is re-seeded): the code defaults apply only to a page with no published copy.

### Home sections (stream 3, 2026-12-02)

Five home sections rebuilt as block VARIANTS (the older looks stay valid for stored pages and the editor), each choosing its layout before first paint from `html.js:not(.calm)`, moving only transform and opacity from one rAF-coalesced scroll handler (CSS sticky, never a pin, no GSAP), and falling back to plain stacked content with no script, under reduced motion or with Save-Data. Pure maths is in `src/lib/blocks/` with specs; pictures only through the media library (`resolvePhoto`), captions name nobody. Picks, taken as patterns and never copied: UI catalogue `horizontal-scroll-title-carousel-with-image-reveal` and `three-step-how-it-works-landing-section`; Details Vault "Stacked Scroll Panels", "Infinite Gallery", "Footer 1", "Arrow Shift Button" (`button-05`) and "Accordion" (already the Questions look).

- **`jobCards` variant `carousel`** (`parts/JobCardsCarousel.svelte`, `job-carousel.ts`; editor: "Big names, one job at a time"): tint band, heading, lede and "Meet the Creative team", then a full-bleed row of job names (a `tablist`, faded at both edges) at `--pub-display-2`: the current one in ink with a job-colour underline, its neighbours quiet either side; the row slides so the current name sits at the gutter (`stripShift`, 620ms). Under it one panel per job (`id="job-<key>"`, so old links land): a 4:3 picture (16:11 from 1024px) opening with a clip-path wipe and a small scale from the side you came from (`revealFrom`), the words rising after it, the facts list, "Try <job>" and the edit link. "1 of 6" with Previous and Next (44px, wrapping), arrow keys, Home and End on the names, a sideways swipe on the picture (`swipeStep`, 48px). A clip plays only while the section is half in view and has a Pause button. Without script every panel shows. Each picture carries a drawn phone rising out of its lower right corner (2026-12-03, `PreviewJob`): that job's This Sunday screen, its colour (`--c`), arrive time and four-item checklist from `previewFixture.jobs` (placeholder words, never the real checklists), under a soft corner wash. It takes no pointer, so the swipe still works, and sits below the Pause button.
- **`hubPreview` variant `cards`** (`parts/HubPreviewCards.svelte`; fields gain `variant` and up to three `photos`): the dark `--pub-stage` band, heading left and lede right from 1024px, then one card per step (one column, two from 640px with an odd last card full width, three from 1024px). Each card's 4:3 picture is an approved photo (the block's `photos`; with none named, the words on screen, sound and stream in code, keeping home's default under its size guard) under a stage wash with the matching hub screen rising out of its foot in the generic phone (`cardScreens`: lesson, path, This Sunday; placeholder data only), then the numeral, `pub-title` and words. Cards rise in once (an observer plus a 3s CSS failsafe); hover lifts the phone. Each step may carry up to three `points` ("what you get" lines, a tick beside each, divided by hairlines). Below the cards, **Inside the app** (2026-12-03; `tourTitle` and up to six `tour` stops of screen, title and text): a tab list drives ONE large phone whose screens are stacked layers that cross-fade (opacity and a 10px rise, `--dur-3`; reduced motion swaps them still). From 1024px the list sits left (7fr) with every stop's words and the phone right (5fr, up to 290px), no caption; narrower, the list is a grid of short names (two a row where they fit whole, else one, three from 640px) above a phone of `min(270px, 74%)` with the chosen stop's words under it. Arrow keys, Home and End move selection and focus together (roving tabindex). Patterns taken from feature tabs on product marketing sites (a list driving one preview) and app-preview phones; no single source copied. The band is `data-joined`: it runs straight on into "Your first Sunday".
- **`steps` variant `stack`** (`parts/StepsStack.svelte`, `stack.ts`; "Panels that stack as you scroll"): carries the dark band on, so path and first Sunday read as one story, and rounds its bottom as it leaves. One light panel per step: picture, numeral, title, words and the time as a pill (`{streamTimes}` stays live). From 1024px the panels stick under the corners 28svh apart; as the next slides up, the one below tips back round its foot, shrinks, dims under a veil and fades (`panelPose`). Below 1024px they are cards that grow a little as they arrive. A step may add up to four `points` ("what happens" lines, ticks on `--pub-tint`, divided by `--pub-rule`) and a `screen`, a drawn hub screen rising out of the picture's lower right corner under a soft wash (2026-12-03; home: Before is the `welcome` pack, On the day This Sunday, After the path). Both fields are optional and only this style draws them.
- **`moments` layout `gallery`** (`parts/MomentsGallery.svelte`, gallery maths in `moments.ts`; "Rows that slide as you scroll"): up to 18 pictures and clips as buttons ("Open picture: <alt>", "Play clip: <alt>"). Phone and tablet: a plain grid of 2 or 3 columns. From 1024px with motion: a 260svh track with a sticky screen-tall stage; three rows of mixed shapes slide sideways in alternating directions (`galleryPan`, the middle row slower) while the whole canvas settles from 1.3 to 1 (`galleryZoom`). A short row is padded with decorative repeats (`galleryEcho`: `aria-hidden`, `inert`, stage only) so it can slide. A tap opens a native `<dialog>`: the picture grows from its tile, Previous, Next and Close are 44px, arrows move, a backdrop click or Escape closes and focus returns to the tile on screen; clips play muted with controls. The counter and arrows of the old layout are gone.
- **Footer**: see `Closing` under "Public shell". **Try a Sunday**: the arrow shift under "Public buttons and links".

### Public redesign (in progress, 2026-11-30)

The plan is `docs/PUBLIC-REDESIGN-PLAN.md`.

- **Tokens** (`src/app.css`, group "Public pages", aliases of existing tokens, no new hues): `--pub-stage` (= `--chrome`, dark navy in both themes), `--pub-on-stage` (= `--side-ink-strong`), `--pub-quiet-on-stage` (= `--side-ink`, AA on the stage), `--pub-paper` (= `--bg`), `--pub-tint` (= `--sf2`), `--pub-ink` (= `--ink`), `--pub-quiet` (= `--ink3`), `--pub-accent` (= `--sky`), `--pub-rule` (= `--ln`).
- **Type scale**: `--pub-display-1` `clamp(2.75rem, 8.2vw, 7rem)`, `--pub-display-2` `clamp(2.125rem, 5.2vw, 4.5rem)`, `--pub-statement` `clamp(1.75rem, 4.4vw, 4rem)`, `--pub-lede` `clamp(1.125rem, 1.7vw, 1.5rem)` and `--pub-section` `clamp(4.5rem, 10vw, 10rem)` (section rhythm). All in rem, so Large text never shrinks them. Two classes for the public renderers: `.pub-display-1` (Figtree 500, line height 1, tracking -0.03em) and `.pub-display-2` (500, 1.04, -0.025em), both balanced and with no margin.
- **New variants**: `hero` style `film` (existing fields only: title, lede, buttons, photo, video, videoTall); `openRoles` optional `variant` `card` or `line` (missing means `card`, so stored pages still validate); `tryForm` style `closing`. Their editor words are in `CHOICE_WORDS` (`edit.ts`).

The five story renderers below are built and home uses them (2026-11-30). `PageBlocks` marks a frame that holds the staged statement, the jobs story or the hub preview `data-rhythm="flush"` (no padding or gap of its own, so no light strip shows between their bands); those sections and the voices tint draw their own full-width band, the moments strip is in the `bleeds` list, and a `voices` block with no quotes is skipped, so it leaves no gap.

#### Polish and inner pages (2026-11-30)

- Home: `JobCardsStory` from 1024px hides each chapter's name (the sticky list already says it large; the heading stays in the DOM as `.nm`, only the colour bar and icon show), media is 16:9 capped at 56vh and chapters have no min-height, so one chapter is about one screen. `StepsFaq` has a sans `pub-display-2` heading, rows 56px, questions 18px/600.
- Inner pages: `HeroPage` h1, `SectionHeader display`, the join band and the stream and sign-in card headings take the sans scale. `/learn` is a hero, one `startHere` row of four videos (a swipe row on a phone), then the by-job guides, the desk tour, the photo and video links and "How the room fits together" each folded behind a row (`fold: 'folded'`), the credit and the join band. `/try` uses the `closing` band (`PageBlocks` draws it as a bleed, `PublicShell` makes the corners white there, its heading is the h1 on `/try`, and it takes the form's last answer and the job from the link). `/watch` only takes the type scale.

#### Statement block (why it matters)

`statement` (`StatementBlock.svelte`, maths in `src/lib/blocks/statement.ts`): an eyebrow, up to four sentences and a closing `h2` (`pub-display-2`) on `--pub-paper`, padded by `--pub-section`. Sentences are Figtree 500 at `--pub-statement`, line-height 1.1, tracking -0.02em, drawn from `block.lines` (`**strong**` works).

- Default (no script, reduced motion): every word is `--pub-ink`. With motion and script, `.live` is added and each word is `--pub-quiet` (AA on paper, grey not invisible) until it crosses 65% of the viewport height, then eases to ink over 6% of a screen; words in a line light left to right (a 10% of a screen stagger); strong phrases light at 85%. It reverses on scroll up because it only reads the position.
- One rAF-coalesced scroll handler, no GSAP, no pin. `litLevel` is quantised to quarters, so a word's `--lit` (0 to 100, mixed with `color-mix`) is written only when it changes.
- Accessibility: each sentence is one visually hidden text plus `aria-hidden` word spans. A line holding a link is drawn whole through `InlineText` (no splitting, always ink) so the link stays focusable.
- Layout: phone left aligned with 40vh after each line, so a sentence reads per screen. From 1024px a 16em centred column, 30vh between lines, and `block.photos[i]` sits behind sentence i at opacity 0.12 (`resolvePhoto`, decorative `alt=""`, `display: none` below 1024px so it never loads on phones); a missing photo draws nothing.
- Staged hand-off (2026-12-02): the staged section has a -50svh bottom margin and the section after it (`position: relative`, `z-index: 5`, `--pub-tint`) rides up over the stage's last half screen, so the next heading arrives as the columns finish instead of after a screen of plain colour. Only under `html.js:not(.calm)`.

#### Jobs story (jobCards variant story)

- `jobCards` with `variant: 'story'` (`parts/JobCardsStory.svelte`) is the home jobs section of the redesign: all six jobs, AV then Creative (`storyJobItems()` in `content/pages/shared.ts`), each a chapter. `JobItem.why`, `learn` and `clip` are optional; the words live in `jobWhy` and `jobLearn` (`content/jobs.ts`). The `learn` figures are drafts for the coordinators to correct.
- Background `--pub-tint` (full bleed), padding `--pub-section`, heading `pub-display-2`, id stays `jobs` (an anchor). Each chapter has id `job-<key>`.
- A chapter: media, the job name with its icon and colour bar, then facts in order "What you do", "Why it matters", "How long to learn", "What a Sunday asks" (empty ones left out), then "Try <name>" (`/try?job=<key>`, opens the Try dialog). Photo and Video also link "Meet the Creative team" to `/creative`.
- Media: the `clip` if `pickVideo` resolves it from `page.data.libraryVideos`, else the photo via `resolvePhoto`, else the `PhotoPlaceholder` panel in the job colour. Clips are muted, looped and play only while at least half on screen. A Pause or Play button sits on each clip; reduced motion and Save-Data start paused.
- From 1024px: columns 4fr / 8fr. Left, a sticky list of real anchor links (`--sticky-top`); the chapter in view is large and `--pub-ink`, the rest `--pub-quiet`, with `aria-current`. Right, chapters stacked (80vh minimum), media 16:10, facts in a 2x2 grid under `--pub-rule` hairlines. Nothing is pinned or snapped on the page axis.
- Below 1024px: the same list becomes a scroll-snap row of cards `min(80vw, 340px)`, media 4:5 with the name over a scrim, the next card peeking, then "1 / 6" with Previous and Next (44px on touch) and arrow keys when the row has focus.
- With no script every word is in the server render (desktop: six stacked chapters; phone: a swipe row that still scrolls by touch). Do not add a second render for phone: one list, restyled by CSS.

#### Hub glimpse (hubPreview block) and DeviceFrame

The path section of home ("there is a path, and it is fun"): `components/blocks/HubPreviewBlock.svelte`, a dark band (`--pub-stage`, bleeding with the `::before` at `inset: 0 calc(50% - 50vw)`) with heading, lede, three steps, one phone and a closing note. It is the one place the console look appears in public.

- **`public/DeviceFrame.svelte`**: a generic phone in CSS (radius 40px, 10px near-black bezel, 9:19.5, no notch, island, buttons, logo or status bar). It is a `figure` with an `aria-label` (what the screen shows, from `describe` in the fixture); the screen is `inert`, clips its content and is a size container, so the previews set type in `cqw` through `--ps-title`, `--ps-text`, `--ps-small` (a small phone is a small phone; the words are also in the caption and label).
- **Ten screens** in `public/preview/` (`PreviewPath`, `PreviewLesson`, `PreviewBadges`, `PreviewThisSunday`, and `PreviewTools` drawing Your Sundays, Can't make it, Live Sunday, Something's wrong, a practice drill and the first Sunday welcome; plus `PreviewJob`, one job's This Sunday for the job cards), all reached through `PreviewScreen` (the one switch from a `HUB_SCREENS` name to its component; both styles use it): presentational, fed only by `src/lib/content/preview-fixture.ts` (Sam, Pat, Jordan; no email, number, date; `preview-fixture.spec.ts` checks it and that it imports nothing). They import `Icon` only: no signed-in route, store, page data or server module. Colours: the on-navy set (`--n-cyan` and friends, lit in every theme), `--pub-accent` for done and current marks. State is always icon plus word (Done, Now, Next, Correct, Not yet); never red or green, except the Live lamp (`--live`, with its word, still). `DeviceFrame` sets the base `font-size: var(--ps-text)` again on the screen's child: container units on the frame itself resolve against the page, not the phone. Every screen needs a name, an icon and a description in the fixture (the spec checks all of `HUB_SCREENS`).
- **Desktop, enhanced** (from 1024px): columns 3fr / 360px / 3fr. Steps scroll on the left; the frame is sticky (`top: calc(var(--sticky-top) + 2vh)`) in a track of 70vh per screen; four invisible markers and an IntersectionObserver (`rootMargin -50% 0`) pick the screen, which cross-fades (opacity, 300ms); the right column holds the matching caption, sticky. Nothing pins or snaps the page.
- **Phone, enhanced**: frame at `min(78vw, 320px)`, labelled dot buttons, Previous and Next (44px), arrow keys on the dots, sideways swipe as an extra, caption under the controls.
- **No script or reduced motion**: all four screens as a row of small frames with captions (a scroll row on phones, four columns on desktop). The enhanced mode is chosen in CSS from `html.js:not(.calm)` (set before first paint), never at mount.
- Add a fifth screen by adding a name to `HUB_SCREENS`, a fixture entry, a `describe` line and a `Preview*` component.

#### Steps variant day (your first Sunday)

- `steps` with `variant: 'day'` (`parts/StepsDay.svelte`), the `sunday` anchor kept (`id={block.id}`). Page colour, `--pub-section` padding, heading `block.title` in `pub-display-2` (no lede field is used).
- Each step: optional 16:9 picture (`resolvePhoto`, `--r-xl` card), a quiet numeral (01, 02...) at `--pub-display-2` size in `--pub-quiet`, the title, its words, and a pill with the clock icon when `time` is set.
- `time` goes through `fillTokens` with `streamTimes` built exactly as `HeroBlock` does (`page.data.sunday` services, `Name at time` joined by " and "), so `{streamTimes}` stays live.
- From 1024px: equal cards in a row, a 2px `--pub-rule` hairline running through the numerals. Phone: a 2px line down the left with the steps stacked along it, a dot at each numeral.
- No picture: the card is just the numeral and words on `--pub-tint`; never a placeholder panel. Nothing animates (the page's `scrollReveal` only), so reduced motion needs no branch.

#### Voices block (the people)

One oversized quote at a time (2026-12-12, public lift step 4). On `/av` (`#team`) and on home after the teams band (`#voices`); both defaults hold no quotes, so the section is off the page until a leader enters real ones. Nobody writes, invents or tidies up a quote or a credit: not in a default, a fixture, a test or a doc (tests use "Sam", "Pat" and "Placeholder").

- `voices` (`VoicesBlock.svelte`, limits and helpers in `src/lib/blocks/voices.ts`): `title`, optional `photo`, up to 6 `items` (`VOICES_MAX`) of `quote` (220 characters, `QUOTE_MAX`) and `role` (the credit, 60 characters, `CREDIT_MAX`: a first name, or a job and how long such as "Sound, joined this year"; drawn exactly as typed; may be empty; never a surname, never a child). No items (or only blank quotes) renders nothing, not even the section. The limits are the page editor's too, so what a leader may type always fits.
- The quote leads: `figure` > `blockquote` + `figcaption`, Newsreader at `--pub-statement` (the one place public pages use the serif), the opening mark hung in the margin so the words line up with the credit (`--t-md`, `--pub-quiet`). A quote of 130 characters or more (`QUOTE_LONG`) is set at 0.8 of that size; beside a picture every quote takes one step down again. The `title` is a quiet `--t-md` label, never display type: one lead element.
- Every quote is in the server render as a list beside one `--pub-rule` line. Without scripts they all show, stacked, and there are no controls. With scripts (`html.js`, set before first paint, so nothing shifts on load) the quotes share one grid cell: the stage is as tall as the tallest quote, so the counter and the buttons never move when a short quote follows a long one.
- Controls, only with two or more quotes: "2 of 5" and Previous and Next (`--tap`, 44px, named "Previous quote" and "Next quote"), going round. Left and Right arrow keys work while focus is in the section; a sideways swipe on the quote (touch and pen, `touch-action: pan-y` so the page still scrolls) does what the buttons do. It never advances by itself. After a move the new quote is read out from a polite live region.
- Motion: the quote that leaves fades out in `--dur-1` where it is; the one that arrives fades in over `--dur-3` with a short rise (`--s-3`). `html.calm` (reduced motion) gets a plain fade and no movement.
- From 1024px with no picture: the label and the controls in a 3fr left column, the quote in the 9fr beside it. With a resolving `photo`: the picture in a 5fr left column (4:5, `--r-xl`, stretched to the text's height), label, quote and controls stacked in the 7fr beside it. Below 1024px: label, picture (16:9), quote, controls.
- Self-spaced: its own full-bleed `--pub-tint` band, padded `--pub-section`, in a flush frame (`selfSpaced` in `PageBlocks`). Right under the gallery of moments, which is the same tint (as on `/av`), the two are one band: `PageBlocks` (`voicesJoined`) marks the gallery `data-joined` and the voices band drops its top padding, so they sit one `--pub-section` apart, never two. Label to quote and quote to controls are `--pub-stack-1` on a phone, `--pub-stack-2` from 1024px.
- In the editor ("What volunteers say"): "What they said" and "Who said it", each with its limit and a live count of characters used (`FieldForm` shows the count for any `text` or `longtext` field with a `max`, and stops typing at it).
- Patterns: Sundae Creative (an oversized quote beside a thin rule, credit small under it, the stage sized by the tallest slide), Frontify on Mobbin (controls in a narrow left column, serif quote right), Casa Momo (a quiet count beside the heading); the local UI library had app screens only, nothing for this. A pattern from several, a copy of none.
- Static: no motion, no scripts needed.

#### Moments layout strip and play-in-view

`moments` takes an optional `layout: 'band' | 'strip'`; missing or `band` is the lead picture and two beside it, unchanged. `strip` (home's "Sundays at Crestview", redesign 2026-11-30) is a full-bleed row of large 4:5 tiles on `--pub-tint`, with `block.title` as `.pub-display-2` inside the page frame. It shows up to 12 resolved items (`stripMoments`): photos as `img` (library `srcset`, eager for the first three), clips as `video` (poster, muted, looped, `playsinline`, `preload="none"`). The first tile lines up with the frame's left edge (`--edge`); the rest bleed off the right. Tiles are 340px or `78vw` on phones and `clamp(300px, 28vw, 420px)` from 1024px. No captions are drawn and tiles are not interactive (this block has no bigger view).

The row is a native scroller (`scroll-snap-type: x proximity`, focusable, Left and Right step one tile) with a count ("3 / 24") and Previous and Next buttons under it, as in the gallery. The centred tile is at full opacity and the others at 0.7 (opacity only; all full under reduced motion, and until scripts run). From 1024px with motion allowed, GSAP scrubs the inner track's `x` by at most 12% of the row's overflow (`stripDrift`), never `scrollLeft`, so buttons, keys and swipes are unaffected; it is reverted on destroy.

`play-in-view.ts` (`createClipController`): a clip plays only while at least half is on screen, and across one controller only ONE plays, the most centred (`chooseClip`, pure and tested). Reduced motion, Save-Data and 2g never autoplay: the poster shows with a 44px Play button, a manual Play works and stops when the clip leaves the screen. Every clip tile has a Pause or Play button (WCAG 2.2.2). A clip loads (`preload` from none to metadata) once it is within one screen, and its poster waits in `data-poster` until then, or until the page has loaded and the browser is idle, whichever is first (`showPoster`: a `poster` attribute loads at once wherever the clip is, and the posters below the fold slowed the first screen; the idle step covers tiles clipped by the sideways row). A paused-by-the-visitor clip stays paused.

#### Elevate pass (2026-11-30)

One round of polish over the whole public page: one family of type, a Dock that grows into the menu, a film opening, a staged statement, one jobs stage, a list-driven hub glimpse, a tilted strip, an inset closing panel. Sections below.

##### Type, one family and lighter headlines (2026-11-30)

The public pages use the sans for everything except real quotations (volunteer quotes, the Bible verse), which keep the serif. Three steps carry the hierarchy, all in `src/app.css`:

- `.pub-display-1`: weight 500 (one heading weight on public pages, 2026-12-02), line height 1.0, tracking -0.03em (page and band headlines).
- `.pub-display-2`: weight 500, line height 1.04, tracking -0.025em (section titles, also `SectionHeader` display).
- `.pub-title`: weight 500, `clamp(1.25rem, 1.6vw, 1.625rem)`, line height 1.15, tracking -0.015em (item titles: step, day and guide cards), so a card title sits one clear step below a section title.

Numerals (`StepsFacts`, `JoinPrompt`, `StepsDay`) are sans, weight 500, tabular. No all-caps letter-spaced labels: small labels are sentence case with normal tracking. Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty` with -0.01em tracking, set inside the public components only, so signed-in pages are untouched. Weight dropped only on large type, so AA contrast is unchanged; small text keeps 600.

The `/learn` hero no longer carries badges: "free" and "at your own pace" are in the lede.

##### The Dock grows into the menu (2026-11-30)

`FullMenu` is gone: the Dock owns its Menu. Pressing Menu opens a native modal `<dialog>` whose `.panel` is the same frosted navy surface as the pill (radius 28px, 35rem wide from 720px; on phones the pill's own width, `calc(100% - 16px)` up to 26rem, so the row lands exactly where the pill was). The morph is a `clip-path` from the pill's rectangle to the panel's (320ms, `--ease-out`; 200ms back), never width or height. The real pill hides (`visibility`, `inert`) while the panel is up, and its `view-transition-name`s stay on the pill only; the panel's copy of the row (a shared `row` snippet) has none.

Inside: the three other pages (`morePages`, each with a one-line `blurb`) as large sans medium links (`clamp(1.75rem, 6vw, 2.5rem)`, -0.03em) that rise in 35ms apart; a divider; "Team sign in" (or "Back to the hub", `hub-return` unchanged) and the white "Try a Sunday"; Appearance and Text size. The Dock's row is the bottom of the panel with Menu turned into "Close". The page behind dims and blurs (`::backdrop`); a click on it closes.

Behaviour kept: Esc closes (`cancel` is routed through the same exit), any plain link click or navigation closes, focus returns to the Menu button after close, 44px targets, one item marked and Join filled logic untouched. The panel is at most the viewport minus the top corner and scrolls inside; its Dock row stays fixed. Reduced motion: the panel simply appears and goes, no clip or rise. There is still no no-script Menu (the button needs JavaScript, as before).

Draws on the Dobre nav (a small dark panel that grows into a bigger one) and the Apple product page's local nav (a pill that expands into a rounded panel with one action, page blurred behind).

##### Film hero opening (2026-11-30)

- On the first visit of a session, `HeroFilm` opens like a shutter: the film (or its poster) is first seen through a short rounded window (inset 38% 6% 46% 6%, radius 28px, about 16% of the screen tall, a little above centre) on the dark stage; over 0.9s the `clip-path` opens to the full screen while the media scales 1.06 to 1 and the scrim fades in. The headline lines then rise from a mask (SplitText, 60ms stagger, from 0.7s), and the lede and buttons fade up (from 0.95s). All of it is done by 1.4s.
- Everything is in the server render and the poster paints at once, so it stays the LCP. The window and the held words come from the `hero-open` class set before first paint (see "No flash on load"); `onMount` only plays the opening; a 3s failsafe (and a GSAP load failure) clears those inline styles. The film settle on scroll-out is unchanged.
- Plays once per session (`sessionStorage` key `hub-film-open`, try/catch). Never on back or forward, when the page loads scrolled, or at an anchor. Reduced motion: no opening, nothing hidden, the old 16px word rise is gone too. Any scroll, wheel, touch or key finishes it at once; nothing blocks input.
- Phones use the same window (percent insets), so it is a wide strip across the 390px screen.
- Pattern: Kaleida (a brief opening, then full-screen footage revealed, headline low on the frame) and Studio Alphonse (a narrow media strip that grows into a wide video).

##### Statement over film with the column hand-off (2026-11-30)

- `statement` with at least one `photos` entry that resolves becomes a dark, full-bleed, media-backed section (it draws its own 100vw track inside the page frame). With no resolving photo it keeps the light layout unchanged. Layout: a CSS-sticky `100svh` stage in a track of (0.6 x sentences + 1.5) viewports, never pinned or snapped; one beat at a time (each sentence over its own photo, then the closing line in `pub-display-2` over the last photo), cross-fading in 500ms (the inactive beats are `inert`). Eyebrow is a plain sentence-case line at the top of the stage.
- Words keep the word-by-word lighting, now by scroll through the sentence's slot (`sentenceLevel`): unlit `--pub-quiet-on-stage`, lit `--pub-on-stage`, over an 84% `--pub-stage` scrim (quiet text is above 4.5:1 on it even over a white pixel, in all three themes).
- Hand-off: after the closing line, 5 columns (3 under 720px) of `--pub-tint`, the next section's colour, rise from the bottom, stepped left to right with a cubic ease-out, scrubbed by scroll (`columnRise`, `handoff`), until they cover the stage, so the jobs section seems to grow up over the photo.
- Maths in `statement.ts` (`stageBeat`, `sentenceLevel`, `handoff`, `columnRise`, `trackProgress`), tested. One rAF-coalesced scroll handler, quantised writes, no GSAP.
- No script or reduced motion: a plain dark section, each sentence stacked on its dimmed photo band, all words lit, no sticky, no columns.
- Pattern: PrimeAsia Leather (large white text over a dimmed full-width photograph, then a stepped off-white field rising in columns to reveal the next section) and NRG (a dark overlay under large text blocks that appear over the image).

##### Jobs story: one stage, thumbnails that open (2026-11-30)

- `parts/JobCardsStory.svelte` keeps one list of six chapters (`li#job-<key>`) and restyles it three ways. Maths for the stage lives in `blocks/job-story.ts` (`jobIndexAt`, `anchorOffset`, `jobFromHash`, with a spec).
- **Desktop, enhanced** (from 1024px, chosen in CSS by `html.js:not(.calm)`): one CSS-sticky stage (`top: var(--sticky-top)`, height about 100svh) in a track of stage height plus `6 x 60vh`, so the section is about 4,000px. Left, a narrow text column for the current job (colour bar, icon, name at `clamp(1.75rem, 3.4vw, 3rem)` weight 500, four facts as a quiet list with sentence-case labels, "Try <job>", "Meet the Creative team" for Photo and Video); centre, one 16:10 `--r-xl` panel; far right, six thumbnails with names, the current one enlarged and ringed in its job colour, then "1 / 6" with Previous and Next.
- Scroll progress picks the job. The new job's panel opens with a `clip-path` animation from its thumbnail's rectangle to the panel's (WAAPI, about 620ms), the old panel stays beneath then goes, and the words swap with a short rise. Only `transform`, `opacity` and `clip-path` move; nothing is pinned or snapped.
- Thumbnails, Previous and Next are real buttons: they scroll the track to that job (smooth; a lock stops flicker through the jobs in between). Arrow keys, Home and End work on the thumbnails; `aria-current` marks the current one. `#job-<key>` (on load and hashchange) scrolls to the middle of that job's share.
- All six jobs' words stay in the DOM and the accessibility tree; off-stage chapters are only transparent and their links and buttons are taken out of the tab order. Only the current job's clip plays; the Pause button sits on the panel.
- **Reduced motion or no script**: no stage; six plain chapters stacked, media and words alternating sides, everything visible. The stage is chosen in CSS from first paint, so the plain layout never flashes first.
- **Phone**: swipe row of cards `min(84vw, 360px)`, media 4:5 with the name on a scrim, facts in the quiet list, the next card peeking, count with Previous and Next under the row (44px on touch), arrow keys on the row.
- Fact text is 1px under the lede (`--pub-lede`), dropping to the base size on screens shorter than 800px so the column fits. Pattern draws on Joby Aviation (small cards that open into one large centred panel beside compact copy) and Mastercard's case-study view (narrow text column beside a large rounded panel that changes with scroll).

##### Hub glimpse: the screen list drives the frame (2026-11-30)

- From 1024px with motion allowed, `HubPreviewBlock` is ONE sticky stage (`top: var(--sticky-top)`, height `100svh - --sticky-top`) in a track of `55vh` per screen (about 2,300px). Left: heading and lede, the three steps as a row of small numbered chips (context only), then the driver, a numbered list of the four screens (name as title, the screen's caption as its text), dotted rules between items. Right: the phone, `min(42vh, 400px)` wide, capped so it fits the stage.
- The track's scroll position picks the active item (`src/lib/blocks/hub-preview.ts`: `trackProgress`, `screenAt`, `screenProgress`, tested). The active item is `--pub-on-stage` with a filled circular indicator and a 2px line that fills (`scaleX`) while it is active; the others are `--pub-quiet-on-stage`. The screen cross-fades with an 8px rise (opacity and transform only). Nothing pins or snaps the page.
- The items are buttons with `aria-current`: a click scrolls the track to that screen (`scrollTargetFor`), Up/Down/Left/Right/Home/End move between them and the focus follows.
- Phone: heading, lede, the three steps as a list, the frame at `min(78vw, 320px)`, then the four names as a scrollable segmented control (44px, active filled), Previous and Next with a count, and the caption. Swipe stays as an extra.
- Reduced motion or no script: no sticky; four small frames in a row, each with its title and caption (a scroll row on phones).
- `DeviceFrame` gains a 1px inner highlight on the bezel and a softer layered shadow, all from `--pub-on-stage` and `--pub-stage` through `color-mix`.
- Pattern from the Details piece "Ponder" (a numbered step list with an active indicator driving a demonstration area), rebuilt with our words, tokens and frame.

##### Moments strip: tilted, curved tiles (2026-11-30)

- The strip's tiles are taller (`4 / 5.2`, `min(74vw, 320px)` on phones, `clamp(290px, 26vw, 400px)` from 1024px), with a shallow arc top and bottom (`border-radius: 50% / 3.4%`) and a fixed small tilt by index (`STRIP_TILTS`, between -1.5 and 1.5 degrees, `stripTilt`, never random).
- Scroll-linked: the script sets `--k` (how centred, `stripFocus`) and `--o` on each tile from its drawn position (so the desktop drift counts, and the drift's GSAP `onUpdate` re-reads it). Rotation is `tilt * (1 - k)`, so the centred tile straightens to 0 degrees; opacity runs 0.7 to 1. Transform and opacity only.
- Reduced motion, Save-Data and 2g: the script never sets `--k` or `--o`, so tiles keep their fixed tilt at full opacity and nothing changes on scroll; no drift. Before scripts run the tiles are already tilted (no shift on hydration).
- The heading is `.pub-display-2`; the count, Previous and Next, play-in-view, the one-video rule and the Pause buttons are unchanged (the Pause button sits 20px in, clear of the arc). The `band` layout is untouched.
- Pattern from the Details piece "Meech213" (a row of tall, slightly tilted and curved panels cropped at the viewport edges), kept to a few degrees and a shallow arc.

##### Closing panel and the quiet footer (2026-11-30)

- **Every page ends the same way:** one wide rounded navy panel (`--pub-stage`), inset from the viewport by `--gutter`, radius 36px (24px under 640px). On home and `/creative` it is the `tryForm` closing variant (`TryFormClosing.svelte`, still the `pub-closing-band` section the Dock watches for focus); on inner pages it is `JoinPrompt`. No light strip shows between the panel and the footer.
- **Closing panel:** `.pub-display-2` heading (one step under the hero, 2026-12-02), lede, two-step form; it still fills about a screen on phones. On `/try` the section is the first child, so the panel starts one gutter from the top with the corner controls over it (white on navy).
- **Hover:** on pointer devices, and on focus-within, the panel background moves 7% toward `--pub-on-stage` in 200ms (`color-mix`, no new colour); none under reduced motion.
- **Tiles (closing layout):** unchosen tiles are a lighter navy face with a 1px `--side-line` rule and `--pub-on-stage` text; the chosen tile is white with navy text, a tick and the word "Chosen", so it is the brightest thing in the group. Job icons take the tile ink, because the job colours do not hold 3:1 on navy.
- **Settle:** `panel-settle.ts` (`use:panelSettle`) scales the panel from 0.96 to 1 and eases its corners from 8px to full radius as it comes up the screen (`clip-path` and `transform`, ScrollTrigger scrub, never pinned). Reduced motion: nothing, the panel is drawn final.
- **Footer (`Closing`):** on the page colour (`--bg`, light or dark with the theme). Left: "Team sign in" (or "Back to the hub") and the church's site; right: Appearance and Text size; one line of fine print; then "Crestview Media" as a decorative wordmark (`aria-hidden`, `clamp(2.5rem, 12.5vw, 15rem)`, 7% ink, clipped just under the baseline, no animation). Its frame is at least `--dock-clear` tall so the Dock never covers a control.
- **References:** ChoChoi Creative (one wide rounded panel, colour change on hover, quiet footer on the page colour) and Antimetal (calm footer, theme switch, oversized faint wordmark).

#### Elevate pass, round two (2026-11-30)

##### No flash on load: the js, calm and hero-open classes (2026-11-30)

A tiny synchronous script in `src/app.html` `<head>` runs before first paint and only adds classes to `<html>`: `js` always, `calm` when `prefers-reduced-motion: reduce` matches, and `hero-open` on home at the top of the page, with no hash, not on back or forward and with no `hub-film-open` flag in `sessionStorage` (removed after 4s as a failsafe). No CSP is set, so nothing else is needed. Components choose their layout in CSS from first paint: `html.js:not(.calm)` selects the staged or sticky layout and the starting animation states; without script, or with `calm`, the plain complete layout shows. The server HTML is the same either way, and component scripts only drive progress, never switch layouts.

- Hero: under `hero-open` the film is clipped to the window in CSS and the words wait; `HeroFilm` takes the same state inline in `onMount`, removes the class, and the opening plays. The poster stays in the DOM (the LCP).
- Jobs story: the sticky stage rules key on `html.js:not(.calm)` at 1024px and up; the plain stacked chapters show otherwise.
- "Why" statement: the sticky stage, quiet words and columns key on the same classes; the first sentence is server rendered as current.
- Path preview: the desktop stage, the phone controls and the four small frames are all in the markup and CSS shows exactly one.

##### Rounded hand-offs between sections (2026-11-30)

The hero stays stuck to the top for the last 40svh of its leave (CSS sticky in `.film-wrap`, no pin), dims a little (scrubbed opacity), and the dark "why" stage is pulled up over it with its top corners at `--r-xl`, easing to square as its top edge reaches the top of the screen. No light strip can show: the next section starts exactly 40svh above the end of the wrapper, and the film always lies behind it. The path band (`HubPreviewBlock`) rises with the same rounded top and leaves into "Your first Sunday" with rounded bottom corners. The shared piece is `src/lib/components/public/round-edge.css` (`edge-top`, `edge-bottom`, `edge-both`, and `-before` variants for a band whose `::before` draws the colour): `border-radius` only, driven by a CSS view timeline inside `@supports (animation-timeline: view())`. Unsupported browsers, `calm` and no script keep square edges. The statement section carries `data-no-reveal` so the scroll fade-up never thins it over the hero. A plain section after the film (a `page-wrap` with `data-rhythm="sections"`, such as the Creative gallery) has no band of its own, so `HeroFilm` paints that wrapper in `--pub-paper` with the same `edge-top` rounding: dark words never slide over the picture (fixed 2026-12-04).

##### Public page transitions (2026-11-30, carry-over and sign-in sheet 2026-12-02)

The root layout's `onNavigate` asks `publicVt(from, to)` (`#lib/motion.js`) and sets `data-vt` on `<html>` when BOTH ends are public pages (`isPublicPath`: home, `/creative`, `/watch`, `/learn`, `/try`, sign in), clearing it when the transition ends. Signed-in changes, and the steps inside sign in, keep the short slide. Each part stays at about 250ms or less.

- **`frame`** (public to public): the old page steps back (scale 0.96, dims to 0.55 over the navy `--chrome`, 220ms) while the new one opens by `clip-path: inset(6% 5% round 28px)` to full screen (260ms, 40ms in). Back reverses it: the top page closes into the frame, the one beneath comes forward.
- **Carry-over** (with `frame`): the link you tapped becomes the next page's title, and the picture on its card (an `img`, `video` or the drawn `PhotoPlaceholder` panel, `data-vt-photo`) grows into the next page's hero (`data-vt-hero`, on `HeroPhoto`'s picture). Two names, `pub-title` and `pub-photo`, live only for one transition: the layout sets them on the tapped link and its card picture, takes the old snapshot, drops them, then sets them on the arriving `main h1` and hero, and clears them when it ends. So a name is never on a page twice (a link that outlives the page, like the Menu panel's, would otherwise abort the transition). Only plain links to another public page qualify (`morphsTo`: not same-page anchors, not sign in, not links inside named chrome such as the Dock or the corners), and only parts on screen. Back lands on the same link (the layout keeps which link it was). The words scale with their box (old out in 120ms, new in over 180ms); the picture keeps `object-fit: cover` while its box grows, 260ms.
- **`sheet-in` / `sheet-out`** (into and out of sign in, whichever way history goes): sign in rises over the page like a sheet (from `clip-path: inset(70% 0 0 0)` with rounded top corners plus a 48px lift) while the page sinks up and back (−40px, scale 0.95, dims to 0.5); on the way out the sheet drops away and the page comes forward.

The Dock and the corners keep their own `view-transition-name`s and hold still. Reduced motion and browsers without the API: plain navigation. Draws on Details vault `page-transition-13` (Framed Page Transition: inset frame, scale, expansion), `page-transition-08` (Clip Reveal) and `page-transition-03` (Overlap: the next page rises over the one sinking back, taken for sign in at a fifth of its 1.4s), plus the archive-to-detail image carry of `deimos-designer-archive-and-editorial-site` in the local UI catalogue; native API only, no overlay or dependency.

##### Public buttons and links (2026-11-30, one treatment 2026-12-02)

Scoped to `.shell` (the public frame) and `.pub-btns` (the Try dialog, which sits outside it), so the signed-in `Button` is untouched. **One treatment** (Round 2): every public `Button` is a pill (`--r-btn: 999px` in the scope). `variant="primary"` is the filled pill (navy on the page, white on the stage), `variant="secondary"` the outline pill in the text colour (1.5px ring, a 7% tint on hover), `quiet` stays a text button. **On the navy stage** put `.pub-on-stage` on the section or the button row instead of writing colours in a component: primary turns white with navy text, secondary and quiet take the on-stage colour, focus rings turn white. A custom link that wants the arrow (the corner and Menu "Try a Sunday") takes `.pub-arrow-shift`, its label in a `<span>` and the arrow in `<span class="end">`. **Arrow shift:** a primary or secondary `Button` with `iconEnd` (not one opening a new tab, which keeps its own icon), and any `.pub-arrow-shift`: on hover (fine pointer) and on `:focus-visible` at any pointer, no reduced motion, the arrow slides out to the right while a masked copy arrives from the left, clipped by the icon box, and the copy starts 80ms later and the label nudges 3px, all on one long soft ease (`--pub-shift`, 620ms `cubic-bezier(0.2, 1, 0.25, 1)`, 2026-12-02); press scale is the Button's own. Bare text links in `main` and the footer (and `a.pub-link`) draw a 1px underline from the left on hover (background-size, 280ms). Draws on vault `button-05` (Arrow Shift) and `button-01` (Slide Text).

##### Headline line reveal (2026-11-30)

Every display heading rises by lines from behind a mask, once: 600ms, 50ms stagger, `power3.out` (`LINE_RISE`, shared by `scrollReveal`, `lineReveal` and the film hero's h1). Every split uses `LINE_SPLIT` (`scroll-reveal.ts`), so each mask is `.lrline-mask`, which `app.css` pads `0.14em` above and `0.24em` below with a matching negative margin: descenders and accents are never clipped (Round 2 fix for "Sundavs" and "vour"), and the layout does not move. The rise starts at `yPercent: 125` so the taller mask still hides the line before it moves. Checked by measuring each line's text box against its mask on every public page at 375 and 1440, Standard and Large. `scrollReveal` now also takes `.pub-display-1/2` (never an h1, `data-no-reveal` or a heading `lineReveal` owns, marked `data-lr`). Under `html.js:not(.calm)` a `h2.pub-display-2` waits at opacity 0 until its `data-lr` is set, with a 3s CSS failsafe so nothing stays hidden if script fails. Reduced motion: nothing hidden, nothing moves. Draws on vault `text-reveal-01` (Slide Up Text Reveal).

##### Your first Sunday: one line, three steps (2026-11-30)

The steps variant `day` hangs three steps from one hairline: a large quiet numeral (sans, medium), the title in `.pub-title`, the words and the time as a small pill; a step with a photo shows it above in a 4:3 `--r-xl` frame. From 1024px the line runs across the top and fills left to right as the section scrolls past (scroll-linked `scaleX`, GSAP ScrollTrigger scrub, no pin); on a phone it runs down the left and fills with `scaleY`. The step the line has reached, or the one hovered or focused, stays in full ink and the others go to `--pub-quiet` (AA). Photos drift a few percent inside their frame on desktop only. First paint is the empty line under `html.js:not(.calm)`, so nothing jumps; without script or with reduced motion the line is complete and every step is full ink. No cards. References: Details "Trionn" https://www.details.so/inspo/trionn-3c815b (a step lit while the line draws past it).

##### Questions: one open row (2026-11-30)

Round 2 replaced the look below (heading, picture and roles line left, big ruled questions right, spring open): see "Home sections, round 2". The steps variant `faq` is native `<details>` rows sharing a `name` (one open at a time where supported). Desktop: heading left, sticky, with the optional `note` under it (`--pub-lede`, `--pub-quiet`; home says where else to ask, with `{coordinators}`); rows right (2026-12-02). Questions are `.pub-title`; the plus turns into a cross, the open row gets a `--pub-tint` rounded panel, and the answer grows in height through `::details-content` with `interpolate-size` (instant elsewhere and under reduced motion). Rows are 56px minimum. Same component on home, `/creative` and `/learn`. Reference: Details Vault "Accordion" https://www.details.so/vault/accordion (plus icon and height-growing answer, rebuilt on native details instead of checkboxes).

##### Roles line (2026-11-30)

Variant `line` of the open-roles block is a centred lead-in to the closing panel (straight after the questions it sits under their heading instead: "Home sections, round 2"): one sentence at `--pub-lede`, max 34em, with a small live dot in `--pub-accent` above it that pulses slowly only when motion is allowed. No card, no button.

##### Creative page, elevated (2026-11-30)

- **Hero** (`parts/HeroPhoto.svelte`): the photo full bleed at `max(560px, 100svh)` on the `--pub-stage` colour with a bottom-up stage scrim, h1 in `.pub-display-1` bottom left, lede at `--pub-lede`, one white button. With no resolving photo it is a clean stage, never a placeholder. The This Sunday card option is unchanged.
- **Gallery**: from 1024px a mosaic of larger tiles (rows `clamp(170px, 15vw, 250px)`, 14px gaps, `--r-xl` corners). The caption is a small bar inside the tile's lower edge on a stage scrim, shown on hover and focus and always shown on touch (`hover: none`). The image scales 1.03 inside its clipped frame (700ms). The grid rises in once (28px, 700ms, `riseDelay` 70ms apart, capped) when it enters; the hidden start state is CSS under `html.js:not(.calm)` and is lifted by an IntersectionObserver, so no script or reduced motion means every tile is simply there and nothing shifts. Phone swipe row, buttons, count and the dialog are unchanged.
- **Job cards** (`JobCardsGrid`): the home job look, a 4:5 picture with the name on a scrim, a quiet two-row fact list (sentence-case labels, hairlines), one "Try <job>" button. Two columns from 640px, centred (`auto-fit` 20 to 30rem). **How it works** (`StepsFacts`): three columns on one hairline, quiet sans numerals, `.pub-title` titles, no boxes.
- Pattern: Oliver Bernotat (https://www.details.so/inspo/oliverbernotat-5d8e5d), calm captions and a gallery that lets the stills lead.

##### Learn and Watch, elevated (2026-11-30)

- **Start-here videos** (`GuidesStartHere`, `GuideCard`): `--r-xl` 16:10 thumbnails with a play mark and the length over them, the job as a coloured dot and a word, the title in `.pub-title`, a quiet line and what it is (`guideNote`: the kind, plus an account only when one is needed; the length is on the picture and said to screen readers in the line, 2026-12-03). Four across from 1024px, two from 768px, a snap swipe row with Previous and Next (44px) and a count on phones. Every guide card (by job, general) shares the look. No fixed-height card boxes.
- **Folded rows** (`FoldRow`): 56px minimum, `.pub-title` summary, the plus turns to a cross when open, a soft `--pub-tint` rounded background when open, 1px `--pub-rule` between rows; same look as the Questions rows.
- **Watch** (`VideoBlock`): the player or the next-service stage in a `--r-xl` 16:9 frame up to 80rem on the stage colour, stage title at `--pub-display-2`; the live status lamp and behaviour are untouched.
- Reduced motion: no scale, rise or rotation. Pattern: Butter (https://www.details.so/inspo/butter-e4fb2f), big rounded cards with a quiet title and one line under the media.

##### Round-edge fix and the Questions rows (2026-11-30)

- The rounded hand-off selectors in `round-edge.css` are written out one by one: a pseudo-element cannot sit inside `:is()`, so the path band's `::before` rules never matched until then. The "why" track's corners did animate, but the film's dark foot is the same navy, so a hairline (`inset 0 1px`, `--pub-on-stage` at 26%) follows the curve to show it.
- Questions and folded rows draw their separators as straight 1px `--pub-rule` pseudo-elements, never a rounded border. The open row alone has the `--pub-tint` panel and hides the lines above and below; hover and focus-visible show it at about half strength. The faq section carries `id={block.id}` so the Dock marks Join (via `dockOwner`) while it is in view.
- The Try dialog sits outside `.shell`, so its form is wrapped in `.pub-btns` to get the same arrow shift as the page buttons.

### Spacing system and the spacing audit (2026-11-30)

The public pages were built quickly by several hands, so paddings and gaps drifted. There is now one scale, in the "Public pages" group of `src/app.css`; every public renderer reads it and `npm run ui:space` proves it.

| Token                                  | Value                                                            | Use                                                                                                                                     |
| -------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `--pub-gutter`                         | 16px under 480, 24px to 1023, `clamp(32px, 5vw, 80px)` from 1024 | The page's side padding: where every section's text starts.                                                                             |
| `--pub-max`                            | 1280px                                                           | Widest a section's box gets, gutters included. Wider screens centre it, so the left edge is `max(gutter, (width - max) / 2 + gutter)`.  |
| `--pub-section`                        | `clamp(5rem, 10vw, 10rem)` (80px on a phone)                     | Space above and below a section's content, and between two sections on one background.                                                  |
| `--pub-section-tight`                  | half of `--pub-section`                                          | A section that continues the one before (the roles line into the closing panel), and the first block's space under the corners.         |
| `--pub-stack-1`                        | 16 to 20px                                                       | Heading to its lede.                                                                                                                    |
| `--pub-stack-2`                        | 32 to 48px                                                       | Heading or lede to the content under it.                                                                                                |
| `--pub-stack-3`                        | 48 to 72px                                                       | Between major groups inside one section.                                                                                                |
| `--pub-card-pad`                       | 20px phone, up to 32px                                           | Inner padding of every filled, rounded box (`Card` is set to it on public pages). Small selectable tiles keep 16px.                     |
| `--pub-panel-inset`, `--pub-panel-pad` | 8, 12, 16px and 24px to 64px                                     | A big inset dark panel's distance from the screen edge, and its side padding. Its text starts inset + pad in, the same for every panel. |
| `--pub-grid-gap`                       | 12px phone, 16px from 640, 20px from 1024                        | Between cards and tiles.                                                                                                                |
| `--pub-anchor`                         | `--topline-h` + 16px                                             | `scroll-margin-top` of an anchored section, so its heading lands clear of the two corners.                                              |

Rules:

- Spacing only ever comes from these tokens (or `--s-*` for the small gaps inside a control). A section's text starts on `--pub-gutter` (panels: the panel's inner edge); a full-bleed band inside a centred frame uses the same `max(gutter, (100% - max) / 2 + gutter)` recipe as `--edge` in the moments strip.
- A band or panel pads `--pub-section` above and below its content; a frame of plain sections (`.page-wrap[data-rhythm='sections']`) pads and gaps `--pub-section`. A self-spaced section (one that draws its own band: the staged statement, the jobs story, the hub preview, the steps stack, the Teams block) never shares a frame with a plain one: `PageBlocks` starts a new frame where they meet, so the plain one keeps the frame's padding. Two sections on one background are one `--pub-section` apart, never two paddings added up: pull the second one up (`data-joined` on the first, or a negative margin, as the Watch status row and the roles line do). A band on the same background right after a `data-joined` one may start flush: it carries the story on (the hub cards into "Your first Sunday"), and `ui:space` skips its top check. Fold rows stack as one list.
- Heading to lede is `--pub-stack-1`, lede or heading to content `--pub-stack-2` (`SectionHeader display` and the section blocks use them). Hand-built pages (sign in) use `--pub-stack-2` between heading and content.
- Nothing a person reads sits closer than 16px to the screen edge on a phone. The last section and the footer clear the fixed Dock with `--dock-clear`; the first block clears the corners with `--topline-h`.
- Public form fields are at least 44px tall, and text in a button keeps 12px from its edge.
- Sticky and staged sections keep their inner layout, but their text edges still follow `--pub-gutter`. Large text (`data-text="large"`) uses the same tokens.

Run it against a local preview (`npm run build`, then `npx wrangler dev --port 5393` with the three dummy `--var` secrets):

```sh
npm run ui:space -- --url http://127.0.0.1:5393 [--only /,/learn] [--json]
```

It loads home, `/av`, `/creative`, `/worship`, `/learn`, `/watch`, `/try` and `/sign-in` at 320, 390, 768, 1024, 1440 and 1920 (and 390 and 1440 again in Large text) and prints one line per distinct problem with the widths it shows at, then per-kind counts: `rhythm`, `gutter`, `measure`, `inset`, `pair`, `grid`, `button`, `anchor`, `end` and `target`. Exit code 1 on any problem. The header of `scripts/ui-space.mjs` says what each kind checks and why each threshold is what it is. Run it after any public UI change; a fix is a token, not a bigger number.

### Recruiting blocks (2026-12-02)

Four blocks make the public pages useful to someone deciding whether to join. All are counts or dates, never names, and never red: a word and the job colour carry the meaning.

- **`bench`** ("Who does each job", home, `BenchBlock.svelte`): how many people can do each AV job as the team will stand eight weeks out (`loadBench` in `server/public-sunday.ts`, from the rota mirror's Training tab: on rota, not ended by then, `Trained` counts, `Training` and learning words count as learning). A big ruled list after Telha Clarke's roster (Details, telhaclarke-bf8bc5): one row per job with the job's tile, the count, "and N learning", and a word pill: `wantedText` under three trained people, `roomText` otherwise. Rows under three stay in ink; the rest are quiet until hovered or focused. Each row opens Try a Sunday for that job. The job name is sized by the list's own width (`cqi`) so "ProPresenter" never breaks.
- **`shadowSundays`** ("Pick a Sunday to shadow", home): the next ordinary Sundays (`loadShadowSundays`: no special service that date, at least five days away, within ten weeks, `count` 2 to 8) as date tiles after Strain's month strip (UI catalogue). Each tile is `/try?sunday=<yyyy-mm-dd>`, which the shell's Try dialog reads (`sundayFromHref`); the form then says "To shadow on Sunday, December 13" with "Any Sunday" to clear it. The enquiry stores the Sunday (`enquiries.sunday`, migration 0111, checked again on the server by `pickSunday`) and coordinators read it in the job line on `/admin`, the board and the email (`enquiryJobLine`). With no Sundays to offer it shows `emptyText`.
- **`figures`** ("Numbers band", built 2026-12-12, public lift step 3; taken off home's default the same day at Nathan's say-so ("Lets get rid of the stats count too"), the block type stays in code and in stored copies, and an old `/#numbers` link just stays on home, `FiguresBlock.svelte`, `src/lib/blocks/figures.ts`): three or four totals on ruled rows, a small label left and a very large tabular numeral right (a clamp, `raw-ok`), from 1024px the label takes five columns and the numeral seven. Two kinds: live (`trained`, `learning`: the bench rows added up by `figuresFrom`, read by `loadPublicLive` only when a visible `figures` block asks, from the same `loadBench` as `/av`, so no extra D1 call) and fixed (`jobs`: the jobs on the Try form across the three teams, `JOBS_TO_TRY`; `teamCount`). The live totals add per-job counts, so one person trained on two jobs counts twice: the words say "trainings", never "people". A live row with nothing loaded or zero leaves its row out, and no rows leaves the band out (no gap; D1 down draws nothing). The true number is in the server render and read by screen readers (the rolling numeral is `aria-hidden`); once per row, when 60% in view, a rAF counter rolls it up from zero over 1.1s (`prefers-reduced-motion`: still). Counts only: nothing per person, no rota history, attendance or away dates. Self-spaced (flush frame, pads only its foot, the teams band above pads its own). Patterns: Revelatio (ruled rows, labels left, oversized numerals rolling once), Number Flow (the digit roll idea; simplified to a counter), a pattern from several, a copy of none.
- **`perks`** ("What you get out of it", home, for teens and parents): a bento of up to six fact cards (skills, service hours, a reference, a team), the first a dark lead card, after the Scaling bento (UI catalogue). The optional link goes to the under-18s question in home's FAQ (`#questions`).
- **`liveStage`** (`/watch`): the player only while a service is on or starts within 45 minutes, under a lit "Live now" or "Starting soon" lamp (`serviceStatus`, the church's clock, so the words say "should be on air"). The rest of the week a dark off-air stage the size of the player: Off air lamp, when the next service is, the service times, the past services button and "Open the player anyway". The player address is the Hub setting "Watch page player" (`liveEmbedUrl`), falling back to the code default. After the catalogue's countdown card. While a service is on, **"Stream not working?"** sits under the stage (`StreamProblem`, 2026-12-12): a quiet line and three secondary buttons (No picture, No sound, It keeps stopping), one tap each, no dialog and no typing; the answer replaces them in place. After Revolut's "What's the issue?" list of fixed answers (Mobbin).
- **`openRoles` `{job}`**: with the bench loaded, `coveredText` fills `{job}` with the job that has the fewest trained people, so "all covered" still names where help is wanted.
- **`steps` "Where your work ends up"** on `/creative` (socials, the screens before the service, Sunday recaps) and the desk tour first on `/learn` are content changes in the page defaults, no new block.

Live data for these comes from `loadPublicLive` (`server/public-live.ts`), which reads only what the page's visible blocks need.

#### Home sections, round 2 (2026-12-02)

Picks: Details Sidejob (itsasidejob-2f490e) and the Details Vault "Accordion" for Questions; catalogue `studio-seven-agency-archive` for the bench; `bills-date-picker-widget` for the Sundays strip; `scaling-successful-companies-bento-grid` (kept) for perks.

- **Questions** (`parts/StepsFaq.svelte`): from 1024px a 4fr / 7fr split. Left, sticky: the heading, the note, the roles line and an optional picture (the steps block's new `photo` field, "questions style only"; home uses the Christmas Eve sanctuary). No ref draws no picture; a ref with no ready picture draws the panel. On phones the picture is a 5.5rem square beside the heading. Right: big questions (`clamp(1.25rem, 2.2vw, 2rem)`) on thin `--pub-rule` lines, the plus in a 40px `--pub-tint` chip. Opening grows the answer on the Vault's sampled spring (`linear()`, 600ms, `--faq-spring` in the component) while the words sharpen from `blur(5px)`; hover nudges the question 6px in and turns the plus. Reduced motion: no transitions.
- **Roles line under the questions**: an `openRoles` `line` block straight after a `steps` `faq` (hidden blocks skipped) is handed to the faq by `PageBlocks` (`faqLines`, `src/lib/blocks/faq-line.ts`) and drawn with `placement="lead"`: left, `--t-md`, quiet, no pull into the closing panel. It keeps `id="roles"`. A line anywhere else is still the centred lead-in.
- **Bench**: from 1024px a stage under the lede holds one photo per job stacked in one cell; hovering or focusing a row raises that job's photo (opacity, 24px rise, 2deg to -1.5deg turn, 520ms), by default the first job that wants people. Below 1024px each row's 56px tile shows the job's photo ringed in the job colour instead of the icon. Photos come from the page's own jobs block, else the job default (`benchPhotoRefs`, `src/lib/blocks/bench.ts`), through `resolvePhoto`; no photo keeps the icon tile and draws the panel. The stage is `aria-hidden` (each row names its job). Reduced motion: a fade only.
- **Sundays to shadow**: below 768px one strip out to the screen edge (negative `--pub-gutter` margin, gutter padding), about 2.4 tiles to a screen so the third peeks in, `scroll-snap` to the gutter line, no scrollbar. Every tile is a link, so Tab walks the strip. The nearest Sunday is filled in the accent with a "Next" chip (`--t-xs`), like the picked day in a date strip; the tile button says "Pick" on phones. From 768px the tiles are rows as before.
- **Perks**: below 640px the lead card stands alone (10rem) and the small cards are one snap row under it (about 1.25 to a screen), the row itself focusable so arrow keys scroll it; the section drops from about 1000px to about 650px. From 640px the row's list is `display: contents` and the bento is unchanged.

#### Home and Watch, wave 2.7 (2026-12-03)

Picks (Mobbin): OpenAI's roles row and Lex's group card for the job card (name, a tag, one verb in the same place); Seed's time pills for the path; Slack's event band and Strava's calendar chip for When and Where.

- **Job card** (`parts/JobCardsCarousel.svelte`): the time a job asks (`job.time`, from the job wording, never typed in the component) is a chip with a clock under the name, two lines at most, at every width. Under 720px the "Try {job}" button comes straight after "What you do" (full width, CSS `order`; the DOM stays name, facts, button) and "Why it matters" and "How long to learn" fold under it. The "What a Sunday asks" row stays in the page for screen readers and is only visually hidden on phones, where the chip says it; the chip is `aria-hidden` so it is never read twice.
- **Path cards** (`hubPreview` `cards`): a step may carry `when` ("When it happens", 40 characters at most), a few words beside the numeral: "At home, any time", "A few Sundays", "When you are ready". Words only: never a bar, a lock or anything that says the visitor is behind.
- **When and Where** (`steps` `stack`): a step with `place` draws two labelled pills, When (clock, the step's `time`) and Where (pin, the rooms), stacked on a phone and side by side from 1024px, then a quiet "Add to calendar" link to the existing `/this-sunday.ics`. `place` takes the token `{rooms}`: the distinct rooms of the Sunday's services, from Setup; no rooms, no Where pill. `find` ("How to find us", 160 characters) is one sentence of directions under the pills and draws nothing while empty: it is empty in the code default and stays so until someone types it in the page editor. A text field may now carry `max` (the most characters), checked by `validatePageMeta`.
- **Watch** (`liveStage`): the off-air stage's action row ends with the same "Add to calendar" link while a next service is known. It is never drawn while the player shows.

#### Home, polish pass (2026-12-05)

Looked at beside Vanta's and Dropbox's benefits sections, Canva's and Railway's "how it works" and
the catalogue's roster picks (Mobbin; patterns only). What changed, and the rules that came out of it:

- **No tilted pictures.** The roster's stage photo (`BenchBlock`) and the Questions photo
  (`StepsFaq`) are the full width of their column, 3:2, square to the text above them. A picture
  belongs to the grid; a rotated snapshot reads as decoration. A stage swap is a 12px rise and a fade.
- **Only the word that matters wears a pill.** On the roster a job under three people keeps its
  ringed "help wanted" pill; "Room for more" is a quiet word beside its dot, so four identical
  pills no longer compete with the one that asks for something.
- **What you get (`PerksBlock`) is one composition, not a bento.** The first item is the dark lead
  panel with its title at `--pub-statement`; the rest are a ruled list beside it (two columns from
  640px, stacked on phones), title `--t-xl`, one sentence `--t-md`. No boxes round the small items
  and no swipe row on phones.
- **Who to look for (`LeaderFaces`)** is one even row: face over first name and role, so three
  leaders never break two and one.
- **Phone photo wall (`MomentsGallery`, below 640px)** is the wide stage's three rows as three
  swipe rows out to the screen edges (tiles 38vw, the middle row starting half a tile in), about
  one screen tall instead of five. Every tile is still a button in reading order.
- **Film hero on a phone:** with no second link, Pause sits at the end of the button's own row,
  never alone on a line under it.
- **Shadow tiles:** "Pick this one" is one run of words (the row's gap is not added to the space).

#### Sign in and Try a Sunday, polish pass (2026-12-05)

References: the sign-in screens of Pi, v0, Subframe and incident.io and the sign-up forms of
Cal.com and Luma on Mobbin (patterns only).

- **Sign in is one column** (`SignInStage`): step dots, title, lede, the form, then the quiet
  help under a hairline, about 34rem wide and centred in the navy panel at every width. Nothing
  sits beside the field. The two actions are the column's full width, the main one first.
- **The email field is a real field** (`EmailField`): a filled, ringed box at `--t-lg`, so a long
  address is read whole (the old display-size underline clipped one after about fifteen letters).
  A saved address keeps the stage's colours. On the code screen the label is a label
  (`--t-lg`), not a second headline.
- **Try form, closing band** (`TryForm layout="closing"`): each step is a number, its question
  and one quiet line under it (never beside it). Job tiles carry a tick box in the corner (an
  empty ring before, a filled tick after; the word "Chosen" is gone) and, from 640px, the line
  that says what the job is. Names in a row share one line. Name and contact fields start level
  and a problem under one never moves the other.
- **Counters stay out of the way**: a name or contact field shows its "n of 80" only near or
  over the limit; the question box keeps its counter.
- **Facts beside the form** (`TryFormClosing`): the block's `items` (up to three) are a ruled
  list under the words from 1024px and after the form on a phone, so the left column is never
  an empty slab. `/try` uses them for what happens next.
- **Try dialog chips**: two to a row at every width, the tick box at the chip's end.

#### Watch, Creative and the one-tap pages, polish pass (2026-12-05)

- **Broadcast deck** (`LiveStageBlock` with `feed`, 2026-12-12, public lift step 8): with Subsplash's recent services on, `/watch` leads with the stage itself. One navy panel straight under the compact title: a status bar (lamp and a word: Live, Next or Off air), the 16:9 screen, a caption (date, title, "Watch on Subsplash"), and a card with the next service from the church clock (`serviceStatus`, never a typed time) beside the two services as ruled rows and "Add to calendar". From 1024px the screen takes 8fr and the rail 4fr: "Recent services" (`recentTitle`, `recentText`), up to six numbered rows (thumbnail, date, title) and the block's links. The screen shows the live player while a service is on or starts within 45 minutes, otherwise the picked service's own picture with a play mark (a link to the service on Subsplash; the picture is never under a scrim, the words sit under it). A pick swaps the screen; with a service on, "The live player" is the first pick and a "Back to the live player" button returns. Before script runs the rail is links to each service, after it buttons with `aria-pressed`. Nothing plays by itself; the live player is the Hub setting `liveEmbedUrl`, as before. With no feed the off-air panel below is unchanged. The block is `data-no-reveal`: it is the first thing on the page and never waits for an entrance. A `sermons` block in a stored page is left out while a live stage is on the page (the stage carries the recent services), and `loadPublicLive` reads the feed for either block. The default page has no `sermons` block any more. Patterns (Details search 2026-12-12; search summaries and preview frames only, the full bundles were not bought): Mario Roudil (the player large with its information panel beside it), Ciel Rose (a numbered timeline under a big video), Ponder and EverWonder Studio (a list with one row lit and the others quiet).
- **Learn lesson index** (`guides` variant `index`, `parts/GuidesIndex.svelte`, 2026-12-12, public lift step 8): every free lesson on one numbered list, grouped by AV job (and "How the room fits together"), each group headed by its job colour dot and word and its count. A row is one link (opens the source in a new tab, said in words): a big number (`--pub-display-2` from 1024px), the title at `--t-xl`, one line on what you get, source and kind, the length on the right. Videos come first inside a job, the start-here video leading (`guidesFor` order, then `Video` before `Course`). The training links are read with `linksOf(page.data).guides`, never the code list. From 1024px a sticky picture (the guide's own YouTube still, `guideThumb`, 16:10, links only never re-hosted) follows the row you point at or tab to; the first row is on it until then and without script; the lit row gets a job-colour bar on its left edge. On a phone each row carries its own small picture and there is no sticky one. Learn's default order is now title, lesson index, desk tour (it led from 2026-12-02), then the Photo and video browse row; the old `startHere`, `byJob` and `general` blocks stay valid for stored pages. Patterns (Details search 2026-12-12, summaries and frames only): Obys Agency (numbered rows on fine rules), Warm & Fuzzy and Ponder (a list with a preview beside it, one row lit), Electra Filmworks (ruled rows in large type).
- **Entrances never hide the first screen** (2026-12-11 fault, fixed 2026-12-12 in `public/motion-safety.ts`): GSAP `from()` hides its target at once and waits for a ScrollTrigger, which depends on animation frames; on /watch and /learn in a background tab the h1 line stayed at `translateY(140px)` and the stage at opacity 0, and it was reproduced again in the preview pane, where the section under the title stayed at opacity 0 indefinitely. `settleInView` is a timer watchdog (2 s and 5 s after setup, timers keep running in the background) that finishes any entrance whose element is on screen and has not run, killing its trigger with `kill(false, true)` first (a trigger's plain `kill()` also kills the animation, which cannot then be finished). `lineReveal`, `clipReveal`, `timelineMotion` and `scrollReveal` all use it. A new `gsap.from` on public pages must go through it. Checks: `motion-safety.spec.ts` (the server render of the Watch and Learn h1, the stage and the lesson index carries nothing hidden, the CSS hold on headings stays under `html.js:not(.calm)`, the watchdog) and `ui:walk`, which waits 3 s on `/watch`, `/learn` and `/creative` and fails if the h1 or a first-screen section is still moved or faded.
- **Off-air stage** (`LiveStageBlock`): two parts from 1024px. Left: the lamp, the title, the
  words, two buttons and the quiet "Open the player anyway". Right: a lighter navy card that
  answers "when is it on?", the next service set large, each service on a ruled row (name
  left, time right, tabular figures) and "Add to calendar". Below 1024px it is one column and
  the card comes straight after the title. Never five controls on one row.
- **Job cards fill the column** (`JobCardsGrid`): columns are `1fr`, so the cards' edges sit on
  the heading's. A pair is wide, so from 1024px its pictures take a 4:3 frame.
- **One-tap pages** (`GoPage`): the page's answer is the only button. Under the card it runs
  the card's full width from 1024px; on a phone two buttons never share a line (the answer is
  full width by the thumb, the other way above it). "Sign in to see all your Sundays" is a
  quiet link, never a second button.

#### Latest sermons block (2026-12-04, dark until the Subsplash feed is on)

`sermons` (`SermonsBlock.svelte`, `/watch` after the player; docs/REFERENCE.md "Subsplash feed"): a heading and lede, with "Next live stream" beside them from 1024px (under them before) when Subsplash lists one: a 4.5rem stage-coloured date block (short month in caps over the day at `--t-2xl`), then the label, title and church-clock time. Under it up to `count` (1 to 6, default 4) sermons. The newest leads as a big card (one link: 16:9 picture with a "Latest" chip, the full day, the title at `--t-lg`, `--t-xl` from 640px, and "Watch on Subsplash"); the rest run as a ruled list (picture 7.5rem wide, 5.5rem under 480px, day without the weekday, title, arrow), beside the lead at 7 to 5 from 1024px and under it before. The space between rows sits outside each link so two targets never touch. A sermon with no picture gets a stage panel with a play icon (no words). Hover: accent ring on the lead, underline on a row's title, picture scale 1.03 and an arrow nudge only with hover and full motion. Spacing is `--pub-*` and the space scale only. Picks (2026-12-04, Mobbin): Going's "Most recent" lead plus list, NYT's podcast rows (date above title), Square's event date block, Meetup's chip on the picture, and the UI catalogue's light podcast player card. It is live data, never stored words: with the feed off or nothing read, `PageBlocks` leaves the block out so no gap shows.

### Teams block and the three-team front door (built 2026-12-09)

- **Why**: the public site began as AV recruitment, then gained Creative and Worship, and every
  form offered every job. Home now shows the three teams as equals and each form fits its page.
  References: Mobbin and Details (expanding media panels and team cards on church, agency and
  festival sites), the patterns only.
- **Teams block** (`teams`, `TeamsBlock.svelte`): exactly three items (`team`, title, text,
  `points` drawn as chips, `time`, a photo, an optional `clip`, a link to the team page). Colour
  faces (2026-12-12, lift plan step 5): each panel is its team's colour (`TEAM_INFO` tone) with a
  very large name (`clamp(2.25rem, 17cqi, 5rem)`, scaled by the panel's own width so the open
  panel's name grows as it opens) and the photo or clip inset as a framed picture (`--r-lg`),
  never filling the panel. Text on the colour is `--pub-paper` (the page colour: near-white on the
  light theme's deep tones, near-black on the dark theme's light tones), so no new hue. Measured:
  light 6.25 (AV), 5.58 (Creative), 7.41 (Worship); dark 11.17, 10.88, 10.63 (AA is 4.5). From 1024px
  three tall panels sit in a row, staggered down (the second 64px lower, the third 32px, bottoms
  aligned, no tilt); the one pointed at or focused grows (`flex-grow`, the `--dur-scene` ease) and
  unfolds its words, chips and link below the picture (`grid-template-rows` 0fr to 1fr), and only it
  plays its clip. With no hover (`hover: none`, touch) every panel stays open at equal width, so
  nothing needs hover. Below 1024px they stack as full colour cards (picture at 4:3, words always
  shown), each clip playing while half on screen. The frame is landscape or near square at every
  width (4:3 stacked, wider than tall in the open panel), so a clip here is always a 16:9 cut, never a
  9:16 one: a tall cut showed a hand and an ear on phones (2026-12-12; home uses `hub-hero-16x9-v2`,
  `creative-hero-16x9-v2`, `life-clip-choir-row`). Picks: Details Emblematica (colour face, big name,
  inset picture, staggered row; its tilt and flip left out), Form&Fun (a tinted column per service),
  Jitter (saturated stacked cards). Clips are muted and looped with a Pause button per panel
  (WCAG 2.2.2); reduced motion and Save-Data start paused. GSAP (`loadMotion`, `matchMedia`,
  reverted on destroy) rises the panels in and eases each picture from 1.14 to 1 as it scrolls;
  reduced motion gets neither.
- **Team colour**: AV `--sound`, Creative `--video`, Worship `--worship` (indigo, `--worshipbg`,
  `--worshipsolid` in the app look; kept apart from the AV and Creative job hues and never red or
  green). `TEAM_INFO` in `src/lib/content/teams.ts` is the one place that pairs a team with its
  name, line, icon, tone, page and jobs.
- **The form, by team** (`TryForm` `team`, the `tryForm` block's `team`): a team page shows its
  own group first, then "Not sure yet", then "Also interested in another team?" with the other two
  as buttons; home and `/try` ask "Which team?" first with three big buttons (`aria-pressed`) and
  each picked team's jobs unfold (`transition:expand`). Closing a team clears its ticks. Without
  script every group shows, the page's own first. `?team=` (read in the block, never the load)
  opens that team; `TryDialog` takes the team from the job, else the page.

### Control room (the AV page, 2026-12-12, public lift step 9)

`/av` takes the look of its job. It was the old home story at about 16,950px at 1440px (and 16,740px at 375px); it is now about 10,200px (and 11,800px at 375px): hero, why it matters, **control room**, **first Sunday**, perks, questions, open roles, the closing form. The shared gallery of moments, the bench, the app tour (`hubPreview`) and the separate dates section are gone from this page (home keeps the gallery). Two new blocks, both optional-field and registered (`controlRoom`, `firstSunday`; `BlockGlyph` pictures in the "Fills itself in" group).

- **`controlRoom`** (`ControlRoomBlock.svelte`, `src/lib/blocks/control-room.ts`, id `jobs`; self-spaced, its own full-bleed `--pub-tint` band): a **signal path** and a **deck** that share one selection. The path is a framed panel with corner marks and a lane per signal (Sound, Words, Picture; `stages[].lane`), each lane a hairline with its nodes on it: in on the left, out on the right, the jobs as stations between (`job` set: its colour bar, an arrow, a link `#job-<key>`). From 720px a lane's nodes share its width equally (one even gap, so the spacing audit's grid check holds; the hairline runs behind them); below 720px each lane is a vertical hairline with nodes hanging off it, a node a tag column and a words column. Pressing a station selects that job in the deck, scrolls the deck into view and moves focus to its tab; the station of the job in focus is outlined and `aria-current`. The **deck** is a framed panel (corner marks): a rail with "Job 1 of 4", progress segments (one per job, filled up to the one in focus, in the job's colour) and four tabs (`role=tablist`, Arrow keys, Home and End, no auto-advance; two by two on a phone), and the panel of the job in focus: its picture or clip (the media-library rules; thin light corner brackets over the picture as guide marks, the picture never covered; Pause 44px), its name, a mono readout row (**`n` trained, `n` learning**, and "Help wanted" under three trained: the live bench counts, `countsFor`, counts only, nothing drawn when the bench has no row), the ruled facts (what you do, why it matters, what you learn, what a Sunday asks) and "Try this job" (`/try?team=av&job=<key>`, which opens `TryDialog`). The deck carries the old `#bench` id. No script: the rail is hidden, every station is a link to its job and every job is drawn one after another, counts and all. The job words are the `storyJobItems` and still take the published job wording (`applyJobWording` covers `controlRoom`; the picture pick is read by `benchPhotoRefs`). `loadPublicLive` loads the bench for it.
- **`firstSunday`** (`FirstSundayBlock.svelte`, id `sunday`): one section for what were three. A run sheet of numbered rows (Before, On the day, After, each with its lines; `meta` is a small mono pill where {streamTimes} and {rooms} fill from this Sunday's services, and a trailing "Room:" with no room is dropped), beside it from 1024px the next open Sundays as a readout list (dates and service times only, from the same loader as the old shadow block, each a `/try?sunday=` link with 8px between), and under both "Then your path" (watch, shadow, run it) on ruled rows. Anchors: `#sunday` the section, `#shadow` the dates, `#path` the strip, `#moments` an empty marker at its top; `#bench` is the deck and `AV_INSIDE` (`moved.ts`) says which block holds each, so every old home hash still lands somewhere sensible (`moved.spec.ts` checks it). The Dock for `/av` is Jobs, Sunday, Join.
- **Look**: mono readout labels (`--mono`, `--t-xs`, sentence case, never all caps), 1px hairlines, corner marks `--s-3` square, colour only from the job tokens and only beside a word; red and green stay status. An original look: a console drawn from lines and labels, never a copy of any film or TV interface. No pin, no snap, no scroll runway; the only motion is a 260ms fade of the new job's panel (`reduced motion`: none) and the hover and press of the stations.
- **Sources** (Details, patterns from several, a copy of none): Studio Alphonse (a framed deck with one card in focus), TTM (progress segments and a numbered label for the step in focus), Antimetal (a stacked list of tabs beside a readout panel), The Art of Documentary (one numbered step at a time), First Frame (guide lines over footage), plus a signal-flow search that found nothing closer, so the lanes are drawn from the page's own idea.
- **A stored copy**: `av` had no stored page when this shipped (checked in the live D1), so it shows the new layout without republishing. If a leader ever publishes a copy, the old blocks stay in it until they add "Signal path and job deck" and "Your first Sunday" in the page editor, and remove the ones they replace.

### Portfolio page (the Creative page, 2026-12-12, public lift step 10)

`/creative` is a portfolio: the pictures are the page. Order: **plate cover**, **selected work**, **contact sheet**, **what you would do**, the five-step process, the questions, the closing form. The old film hero, the shared sliding three-row gallery, the jobs cards and the moments strip are gone from this page (home keeps the gallery). After Nathan's reversal of three home changes the same day (a picture after every sentence, a numbered event index, a band of giant figures) the page uses none of them: type stays at the `--pub-display-2` size, figure numbers are small captions, and nothing is oversized. Three new blocks and one hero variant, all optional-field and registered (`portfolio`, `filmStrip`, `jobPair`, `hero` variant `plate` with `marks`; `BlockGlyph` pictures).

- **Plate cover** (`HeroPlate.svelte`, `hero` variant `plate`, a dark `--pub-stage` band, the corners stay white because `/creative` is still a film page for `TopLine`): the title (display-2, calm) set on the left, one large picture on the right from 1024px (5 to 4, nothing laid over it: no scrim, no film, no motion), stacked on phones. Under the title the two jobs on ruled rows, each a colour bar (`--photosolid`, `--videosolid`) and its name in plain text with one short line, linking to `#jobs`; then "Try a Sunday" and a quiet link to `#gallery`. Without a ready picture the job's drawn panel shows.
- **`portfolio`** (`PortfolioBlock.svelte`, `src/lib/blocks/portfolio.ts`, id `gallery`; self-spaced on the page background): an ordered grid. From 640px twelve columns, two to a row: the wide cell (7 columns, 3 to 2) swaps sides every row, the narrow one (5 columns, 4 to 5) rests against the top and then the bottom of the row, so the white space falls in different places; one column on phones. A picture is a real `img` with its width and height and a button that opens it large in `parts/PictureDialog.svelte` (the gallery lightbox's behaviour: Previous, Next, Close, Arrow keys, Home and End, swipe, focus returns; Escape is the dialog's). Under it: a small figure number (`01`), the caption (what) and `when` (the event and the season), never who. Up to 24 items (the default has 14); an odd last picture takes the wide cell so the grid never ends on a hole; items that are not public ready are left out, and below four the hub's approved photos top it up (dev and a library not yet ready). The dialog counts and shows the same numbers.
- **`filmStrip`** (`FilmStripBlock.svelte`, id `year`; a full-bleed `--pub-stage` band): one large 16 to 9 frame and a row of numbered frames under it (up to 12 clips; `media` refs resolved with `pickVideo`, so only public-ready clips). One plays at a time, muted and looping; choosing a frame plays it; it starts by itself only while at least half on screen and only when `isCalm` is false (not under reduced motion or Save-Data), and a 44px Play or Pause button sits on the frame (a clip paused by hand stays paused). The row takes Arrow keys, Home and End. Without a script the large frame shows the first clip's poster and every frame is drawn.
- **`jobPair`** (`JobPairBlock.svelte`, id `jobs`): two facing columns in the job colours (a bar on top, the pale `--photobg` or `--videobg` tint), each with the job's words, ruled facts (a shoot, the kit, what you learn, the time it asks) and a button `/try?team=creative&job=<key>` that opens `TryDialog`. The default copy comes from `jobDetails`, `jobLearn` and `jobTime`; the published job wording overrides only `text` and `cta` here (`applyJobWording` covers `jobCards` and `controlRoom`, not this block).
- **Dock** for `/creative`: Work, Clips, Jobs, Join (`#gallery`, `#year`, `#jobs`, `#join`); `#how` belongs to Jobs and `#faq` to Join. The old ids are kept, so no old link breaks.
- **Sources** (Details, patterns from several, a copy of none): Oliver Bernotat (an uneven two-column grid with captions), M. Fisher (numbered figures and blank space), Internalities (a dense grid on column guides), 'kin (a list over photographs), Simon Holm and Martin Briceno (a title off to one side beside a plate of work), Robot, Roxy de Groot and Ciel Rose (a strip of frames and a numbered ruler under a wide panel), Storey (segmented progress), PDA (ruled numbered rows), Storey and Good Is the New Cool (two facing columns). The picks came from the search results only; no paid retrieval was needed for patterns this plain.
- **A stored copy**: check `/admin/pages/creative`. If a leader has published a copy it keeps the old film hero and gallery until they add "Selected work", "Contact sheet of clips" and "What you'd do (two jobs facing)" in the page editor, set the top section's style to the new plate cover (the two jobs go in its "Jobs named under the title"), and remove the old gallery, jobs and year sections.

### Worship programme page (the Worship page, 2026-12-12, public lift step 11)

`/worship` reads like the printed programme of a small concert series. Order: **cover**, **line-ups**, **running order**, one strip of clips ("Hear it in the room"), "From hello to the rota", the questions, the closing form (about 7,700px at 1440px with the clips, 6,700px without). The old film hero, the "Three ways in" boxes, the shared sliding gallery and the "What a Sunday looks like" steps are gone from this page (their words folded into the line-ups and the running order). Calm and typographic: no numerals, no pictures after sentences, no tilt, nothing oversized (the display size stays `--pub-display-2`). Two new blocks and one hero variant, optional-field and registered (`lineups`, `runningOrder`, `hero` variant `cover` with `ways`; `BlockGlyph` pictures; `choiceWords` says the band choices in `job` fields in their own words).

- **`cover`** (`parts/HeroCover.svelte`, id `hero`): one photograph across the whole section, a dark gradient on the left (solid behind the words, gone by the middle; one even wash under 720px) behind the title, the lede and the two ways in (`ways`: name, one line, a link to `#band` and `#choir`) as ruled rows, then one "Try a Sunday" button. Worship colour only as the small bar beside the word "Worship" (`--worship` mixed toward the stage ink so it shows on the dark stage in both themes). No film, no motion. With no picture the drawn panel shows.
- **`lineups`** (`LineupsBlock.svelte`, id `ways`): two billed columns (one column under 720px, a hairline between them above). Each has a kicker (the service it plays in, with a worship bar), the name, one line on what it asks, a heavy rule and a ruled list of PARTS (an instrument or a voice, never a person) with a line each, and a button `/try?team=worship&job=<choice>` that opens `TryDialog` with the Worship team and that choice ticked (`lineupHref`; `job` is `band`, `choir` or one instrument from `BAND_JOBS`). Band: vocals, keys, acoustic guitar, electric guitar, bass, drums, and more. Choir: soprano, alto, tenor, bass. A part marked `wanted` (a leader's choice in the page editor; there is no live data on which parts are wanted, so nothing is computed or counted) shows the word in `wantedText` ("Wanted") beside it, in the worship colour with an underline, never a count and never a name. The article ids are `band` and `choir`.
- **`runningOrder`** (`RunningOrderBlock.svelte`, id `sundays`): the week as the order of a programme, ruled rows with the time or moment on the left (worship colour, tabular figures), the title and a line, and the room on the right. A row that names a service (`service: 'first' | 'second'`, the earlier and the later) takes "Sunday 9:00" and its room from the rota (`page.data.sunday`, `orderLines` in `blocks/programme.ts`), so no time is typed on the page; a row whose service is not on the rota is left out. Other rows say their own `when` ("Through the week", "Before the service").
- **Dock** for `/worship`: Line-ups, Week, How, Join (`#ways`, `#sundays`, `#first`, `#join`); `#sound` belongs to Week and `#faq` to Join. The ids `ways` and `sundays` are the old ones, kept for old links.
- **Sources** (Details, patterns from several, a copy of none): Offforum's schedule (ruled timetable rows with the time first), EchoFi and Zypsy (a ruled list with the name left and its words right), Studio X (ruled stage rows), Pacome Pertant (a title set to one side over a full-width photograph). Searched in Details for a concert programme, ruled schedule rows and line-up typography.
- **A stored copy**: check `/admin/pages/worship`. A leader who has published a copy keeps the old film hero, the "Three ways in" boxes and the gallery until they change them: set the first section's style to "Picture across the page, words on a dark side", pick the picture and add the two ways in; replace "Three ways in" with a "Line-ups (band and choir)" section and the gallery and "What a Sunday looks like" with a "Running order of the week" section. Nothing breaks if they do not.

### How to add a block

1. **Type**: a `<Name>Block` in `src/lib/blocks/types.ts`, added to the `Block` union. Plain data only; a `variant` or `span` from a fixed list if it needs one.
2. **Registry**: an entry in `BLOCKS` (`registry.ts`) with a plain-words label, help and every field (`text`, `longtext`, `inline`, `lines`, `link`, `links`, `photo`, `video` (a library video ref), `select` with options, `items` with sub-fields). `validatePageMeta` checks against it, so nothing else is needed for validation.
3. **Renderer**: `src/lib/components/blocks/<Name>Block.svelte` built from the `ui/` components and tokens, with its CSS beside it, and a branch in `PageBlocks.svelte`.
4. **Default**: use it in a page default under `src/lib/content/pages/` if a page should show it.
5. **Test**: a case in `src/lib/blocks/blocks.spec.ts` (accepted, and rejected with a bad field); `src/lib/content/pages/pages.spec.ts` checks every default still validates and keeps its words.
6. **Record it** here in the same commit.

### Public pages list (`/admin/pages`, 2026-12-05)

Five pages are a shelf, not a table: `content/pages/PageCards` in `ContentList`'s `grid` slot, with no search or filter (there is nothing to find among five). Each card: the page's **outline** on a tinted strip (the drawn picture of its first six visible sections in order, then "+6"; `BlockGlyph`, the same pictures the editor uses), the name with ONE state chip (Built-in, Draft, Published, Changes not live), its address and section count, one line of who changed it last (or that nobody has), a planned publish when there is one, and two worded ways in. The whole card opens the editor ("Edit page"); "See it live" opens the page in a new tab. "Copy today's words in" is a secondary button in the header, shown only while there is something to copy: editing is the page's job, seeding is housekeeping.

### Page editor (`/admin/pages/<slug>`)

A focused screen (no app frame, like the guide editor: `(admin)/+layout.svelte` lists both routes), built from the registry, so a new block type gets its form for free.

- **Layout** (rebuilt 2026-12-05, the polish campaign): a slim top bar (All pages, the page name, the tour "?"), then the action bar (`EditorBar`: state chip, when it was saved, More, Preview, Save draft, Publish). From 720px the two stick to the top together as one unit (`.top` in `ContentEditor`, its height passed down as `--editor-top`); on phones the title row scrolls away and only the action bar stays. A focused screen sets `--rail-top: 0px` because it has no rail. Opened from the public corner's "Edit this page" (`?from=site`), the back link reads "Back to the page" and returns to the live page instead of All pages. Under the bars sits `content/pages/PageWorkbench`: from 1024px a **rail** on the left (`clamp(22rem, 30vw, 27rem)`) and the **preview** filling the rest, both as tall as the window (`--wb-h`), so the page itself never scrolls and each half scrolls inside. Below 1024px there is room for one at a time: a worded Edit / Preview `Segmented` picks which, so a phone edits, looks, then goes back. The preview is the lead element; nothing else competes with it.
- **The rail shows one thing at a time** (`content/pages/RailPanel`: title, one line under it, a back link, an optional action and a foot): the sections list, or one section's fields, or one of the whole-page panels (Search and sharing, Publish later, History, About this page). The whole-page panels are `ListRow`s under the sections, each with its state in the meta line ("Nothing planned", "4 changes kept"). Opening a section or a panel swaps the rail; "Sections" at the top goes back, and Done at the foot of a section does the same. Never a second column of cards, and never a card that is empty until something is chosen.
- **Sections list** (`content/pages/SectionList`): one row per section, top to bottom as on the page: a grip, the block's drawn picture (`BlockGlyph`), its number and label, and ONE line of its first words (`firstWords`, ellipsis), or "Hidden from the page", or "Needs fixing" when the server found a problem. Pressing the row edits it. Moving has three ways and none is drag-only (WCAG 2.5.7): drag by the grip (a line shows where it will land), the up and down arrows (shown on hover, focus and always on touch from 1024px; a phone keeps them in the menu), and the row's "More" menu, which also holds Hide or Show and Remove (a confirm sheet says it stays in the history). The same items are the row's context menu (`use:contextMenu`). Every move is announced (`aria-live`).
- **Block pictures** (`src/lib/blocks/picture.ts`, `BlockGlyph`): each block type has a small wireframe drawn from a few shapes on a 48 by 32 grid (a picture area, heading and text lines, a button, cards, dots), in tokens only, so it follows the theme. It is a picture of the layout, never a screenshot and never a person's content. A new block type needs an entry there (`picture.spec.ts` fails without one) and a group: Words, Pictures and clips, Fills itself in, Forms and sign-up.
- **Add a section** (`content/pages/BlockPicker`, in a tall `Sheet`): "Put it after" (the row being edited by default, else the end), a find field, then the block types as cards grouped under those four headings, each with its large picture, label and three lines of help. Picking one adds it and opens its fields.
- **Sources** (Mobbin, 2026-12-05): beehiiv and Circle (a sections list on the left with the page on the right and a device switch), Podia (the insert-section list), Workable and Zapier (block cards with a drawn schematic), and the add-section pickers of Squarespace, Wix and GoDaddy. Patterns from several, a copy of none.
- **Fields** (`FieldForm.svelte`, recursive for `items`): `text` an input, `longtext` a textarea (its renderers print plain words, so formatting would show as marks), `inline` the shared `BlockEditor` with only Bold, Italic and Link (`INLINE_BLOCKS`; the page draws these with `InlineText`, so it is the one kind where Markdown is shown safely). BlockEditor hides Boxes and the "/" hint when the subset has none, and its element ids are per instance (`$props.id()`), so several sit on one form. Hints say tokens in plain words ("Leave {streamTimes} where the service times go: they fill in by themselves") and a Page top shows only the fields its style draws (`styles` on the field in the registry; hidden values are kept), `select` a list in plain words (`CHOICE_WORDS` in `src/lib/blocks/edit.ts`), `link` words plus address with the safe-address rule shown as you type, `links`, `lines` and `items` with Add, Up, Down and Remove, `photo` the picture picker.
- **Pictures** (`PhotoPicker.svelte`): a thumbnail and its description, and "Choose a picture" opening a sheet of `isPublicReady` library pictures (plus the hub's own approved photos the page already uses) and "No picture". The server refuses any other `media:<id>`. A library pick shows on the page and in the preview from `/media/<id>/...` (see Photos above).
- **Clips** (`VideoPicker.svelte`): the `video` field and the `media` field (a library picture or clip: moments items, job clips) are pickers too, never a typed `media:<id>`. A thumbnail (the clip's still, else a drawn panel) with its description and length, "Choose a clip" opening a sheet of `isPublicReady` library videos only (`videoChoices` in `src/lib/server/page-video-choices.ts`, supplied by the page load beside the pictures) and "No clip"; a `media` field adds "Choose a picture". No ready clips: the sheet says so and the field stays empty. The save-time check stays the authority.
- **Save**: `SaveSheet` ("What did you change?"), `useUnsavedGuard` with a "Leave without saving?" sheet, and the conflict message when someone saved first (the editor's changes stay on screen). The server runs `validatePageMeta` and the picture check first; `fieldProblems` turns each problem into plain words next to its field and the section's row.
- **Preview**: `/preview/<slug>` (`(public)/preview/[slug]`, `pages.edit`, `private, no-store`, noindex) draws the saved working copy in the public layout with that page's own dock, under a slim "Preview, not live" bar, pinned to the top; it sets `--above-top` to its height, so the public corners (`TopLine`) and the page start below it. The editor shows it in an iframe (`content/pages/PreviewStage` over `PreviewFrame fill`), Phone (390px, the default on a narrow window) or Desktop (1280px scaled to fit), with one line saying what it is showing ("The saved copy, as visitors would see it once published", or "Your changes are not in this preview yet" beside "Save and preview"). It reloads after every save and jumps to the section being edited (the block's id as the hash), so the fields and their result sit side by side.
- **Publish**: `pages.publish`, and for home also `pages.publish.home` (admins): checked in every action, and the button is replaced by "Only an admin can publish Home. Save your changes and an admin can publish them." Publish checks the saved copy again first.
- **Publish later**: a day and a time on the church's clock (`churchTimeToUtc`); the saved copy is
  stored (`page_schedule`, one per page) and the 5-minute `/api/pull` runs `runDuePageSchedules`
  (re-checks content and capabilities). Public requests never write. It is a rail panel (Day and
  Time in one `FieldRow`, the plan as a notice with "Cancel the plan"), reached from its row
  under the sections and from "Publish on a day" in the bar's More menu (`EditorBar publishMenu`;
  the old bare chevron beside Publish is gone: a button with no word was a guess).
- **History** (`content/HistoryList`, the narrow form of `HistoryTable` for a rail or a sheet): one row per change as a sentence ("Pat saved Watch live"), when, the note, and "Bring back" (working copy only; publishing stays a separate step; off while there are unsaved changes).
- **About this page**: `content/pages/DetailRows` (state, last saved, last published, who may publish) and the share panel. Who may publish is also said in the sections panel, beside a lock, when the reader cannot.

### Privacy page (`/privacy`, 2026-12-03)

A plain reading page on the paper colour: the heading at `--pub-display-2`, "Last changed <date>" in `--pub-quiet`, then the words (`PrivacyBody`: `h2`, paragraphs and lists) at a 40rem measure. Spacing is the `--pub-*` scale only: `--topline-h` plus `--pub-section-tight` above, `--pub-gutter` at the sides, `--pub-stack-2` between the header and the words and before each `h2`, `--pub-stack-1` between paragraphs, and at least `--dock-clear` below. Body text is `--t-base`, so Large text grows it. `/privacy` and the editor preview both draw `site/PrivacyArticle` (the preview `inset`: no page padding, no date). The editor writes the words formatted as you type (`BlockEditor` with `blocks` Heading, List, Undo, Redo, inside a `Field` that labels it and counts against the limit), never raw Markdown in a textarea. The footer adds a third link, "Privacy", and the sign-in page a line under its notes, both only while the page is published (`page.data.privacyLive`); until then nothing links to it and `/privacy` is a 404. docs/REFERENCE.md "Content" has the rules.

Wave 2.7 (2026-12-03, `src/lib/privacy-outline.ts`): every `h2` gets a stable id from its words (`p-<slug>`, a repeat gets `-2`), with `scroll-margin-top: var(--pub-anchor)`. With three or more headings the page draws "On this page": under 1024px a closed native `details` (48px summary, a plus that turns) between the header and the words; from 1024px a sticky rail on the left (`--sticky-top`) while the words keep their 40rem. The editor preview (`inset`) draws no contents. **The gist is a slot**: an opening paragraph before the first heading is drawn one step larger (`--t-md`, medium) only when it is short: two sentences at most and 280 characters at most (`isGist`). The built-in opening is three sentences, so no gist shows until a person writes a short first paragraph in the editor; nobody but the page's author supplies those words.

## Consistency pass (2026-12-05)

A walk of every area as a leader, a volunteer, a Creative-only member and a worship-only reader, at
1440 and 390, light and dark. These are the rules it settled where DESIGN.md had none.

- **Dates are month first, one formatter set.** "Sunday, November 29" (`longDate`), "Sun, Nov 29"
  (`dayDate`), "Nov 29" (`shortDate`) from `src/lib/team.ts`, with the year only when it is not
  this year ("Dec 20, 2026"). Times are "9:30 am" (lower case, a space, no leading zero). A module
  that cannot import `team.ts` (a pure file with its own tests) formats with `en-US` and the same
  shapes; never `en-GB` day-first ("5 Dec") in anything people see. Brought into line: to-dos, kit
  bag, assigned learning, guide dates, the Social plan words, the worship early warning, the
  backup lamp, the search answer card and safeguarding expiry.
- **Where "Edit" goes.** An edit for the whole page (its lists, its library, its words) is
  `EditThis` in the `PageHeader` `actions` (on a phone it drops under the meta line with the other
  actions). An edit for one card or list is that card's own `action`, or `EditThis` at the end of
  that list. Never a bare link at the foot of the page, and never in the `PageAside` alone, where a
  phone reader may not find it. Formats, Playbook and the youth board moved to this; the youth
  lists' edit is in the youth header's More menu for approvers.
- **The header meta line is one sentence when there are no badges.** `PageHeader` (and
  `ContentHeader`, which draws it) runs status, a dot and the lede inline, clamped to two lines
  from 640px, instead of two clamped columns side by side that ended ragged. With `meta` badges it
  keeps the old layout (status, badges, lede, each never shrinking past its words).
- **A row has one visible action.** A list row with several actions shows its main one (usually
  Edit) as a small secondary button, and the rest in a `Menu icon="more"` beside it and on
  right-click (`ListRow menu`), the same items in both. Look-back's best posts moved from four
  buttons a row to this. A destructive item is `danger` and last.
- **Social views** (part 3 redesign): Formats is a grid of equal-height cards whose two buttons sit
  at each card's foot (`size="sm"`), the header says how many formats. Playbook is three headed
  flush cards with counts (Who we speak to, Our voice, Our posting rules), rows split by hairlines,
  never a card per audience (titles were cut mid-word). By day is an agenda: one panel, a row per
  day with its posts in an auto-fill grid (17rem minimum), the day's name in a left column from
  1024px; it never draws seven columns (tiles were clipped at 1280 to 1440). The week board's
  youth waiting list draws only when something is waiting.
- **Menus under reduced motion** keep the chevron pointing down; only its turn stops.
- **"Not yet" is a broken ring** (`circle-dashed` in `icon-paths.ts`, `state-not-yet`): a whole
  hollow circle read as an empty radio button. "Not trained" in `TrainingChip` is quiet ink
  (`--ink3`, regular weight), like every other "not yet" word: a gap in a grid is not news.
- **No separator leads a line.** A drawn dot or "·" between two parts goes only where they share
  a line: a phone that puts the lede (`PageHeader`) or the special-service note (`NextShift`) on a
  line of its own drops it, and a wrapping flex row uses its gap instead of a dot.
- **A pane's stepper is its own bar** (`ListPane` below its pane width): a hairline under the
  Previous / Next row and a full `--s-4` before the record, so it never crowds the record's back
  link.
- **Help text in a settings row is description text** (`--t-sm`, `--ink2`), including
  `InstallSteps`' plain instructions; the bold words stay in `--ink`.

## One header, one chip, one card header (2026-11-29)

Eight people built these pages, so the three things every page shares are single components.

- **Page header** (`PageHeader`, and `SlimHeader` for the cue-grid pages, which draws the same
  tile and title; header and shell pass, 2026-12-01): a fixed grid, never a wrapping cluster.
  **Title row:** the icon tile for the page (`md`, 36px, from 480px), the title (`--t-xl`), the
  tour "?" always right after the title, the actions at the far right (from 640px; on a phone they
  drop under the meta line). **ONE meta line** under the title, beside the tile: `status` first
  (600, `--ink2`), then any `meta` badges, then the `lede` muted after a small dot. From 640px it
  is one line that ends in an ellipsis (the whole line is in the tooltip; the status never
  shrinks, the lede gives way first, and badges that still do not fit beside the actions wrap
  onto a second line rather than run under them); on a phone the lede starts its own line. Pass a status OR a lede where one
  says it all; never a count line and a subtitle that repeat each other. View tabs go under the
  grid. **No intro sentences** (calmer hub, 2026-12-14):
  a signed-in page gets a sentence under its title only when it states something a person must know
  to use the page (who sees what they type, what a button sends, why something is locked). What the
  page is for is told by its "?" tour. A leader tab's own sentence is `note` in `admin-nav.ts`
  (drawn by `AdminHeader`); its `lede` is kept for the All leader pages list and search.
  Signed-in means `/my`, `/admin`, `/wiki`, `/welcome` and
  `/worship-team`; public pages keep the big header (Figtree, wave 2.9) with the lede as a paragraph.
  **One treatment, no plain headers** (hub audit, 2026-12-05): every signed-in `PageHeader` and
  `SlimHeader` wears a tile. The key is the page's own entry in `PATHS` (`semantics.ts`), else the
  nearest page above it (`semKeyNear`: a record page wears its list's tile, `/my/cant-make-it`
  wears My Sundays'), so a new route needs no entry to get one; give it its own entry when it is
  a view with a tab (Gear's Map, Upkeep and Wishlist, Calendar, Checklist, Swap, Availability).
  The only headers without a tile: one that carries a person's avatar passes `sem={null}` (the
  leaders' person page), the home greeting (`HomeModules`), and the Academy and This Sunday,
  which draw their own. The page's one primary action is in the header row (`primary`, or one
  button in `actions`), never on a row of its own under the header; an add form opens in a
  `Sheet` from that button, with the list first on the page. Views of one page are `ui/Tabs`
  (kept in the address, `stay`), never a `Segmented` floating above the content. Tabs carry an
  icon on every tab or on none: views that share a path name a `sem` each (To-dos, Media
  requests), views with their own path get a `PATHS` entry (Gear).
- **Page wrapper** (hub audit, 2026-12-05): a signed-in page sits in exactly ONE `page-wrap`.
  The `(admin)` layout already supplies it, so a leaders' page never adds its own: one that
  wants a column of blocks a gutter apart uses `.adm-col` (`admin.css`). A `(team)` page has
  no wrapper from its layout, so every `/my` page (or the component that is the page) starts
  with `<div class="page-wrap page-col">`. Two wrappers double the gutter (32px at 1280 where
  the neighbours sit at 16); none leaves the title on the screen edge.
- **Card padding** (hub audit, 2026-12-05): a card is padded by a token, never a typed value.
  Signed-in cards use `--card-pad` (16px, 20px from 1024px). `pad="lg"` (24px from 1024px) is the
  kit's one larger step, for a page's single lead card or a short centred form (the next-shift
  hero on `/my`, "I can't make it", the welcome card): at most one per page, never to tell two
  ordinary cards apart. Public pages pad every card with `--pub-card-pad` (20 to 32px, about 28px
  at 1280), set once in `app.css`. So a walk reads three numbers that are two tokens and one step.
- **A row with its own buttons is not a button** (2026-12-05): a `ListRow` that holds a form, a
  `TickButton` or a `Button` in `leading` or `trailing` takes no `onclick` or `href`. A button
  inside a button is re-parented by the browser and the page fails to hydrate (it took down
  To-dos for anyone with an open to-do of their own). Open the detail from an `IconButton` in
  `trailing` instead.
- **Chips** (`ui/Chip` in a `ui/ChipRow`): the only filter chip. An icon where the thing has one
  (jobs, kinds), the words, a count where useful, one selected state (tinted fill, solid ring, a tick
  in place of the icon). A button (`aria-pressed`) or a link (`aria-current`, for filters kept in
  the address). A `ChipRow` is ONE row that scrolls sideways with a soft fade, never a second row;
  Gear's job and room rows sit side by side in one toolbar row from 900px. Directory, Gear and For
  you use it.
- **Card header** (`Card title`): every headed card in the signed-in area has the icon tile, the
  title, an optional count (`figure`) and an optional link or action, 52px or more, always the same
  height. Name the tile with `sem`; with none given the card reads one from its title
  (`semForTitle` in `semantics.ts`, else the page's own tile), so no card is ever plain.
- **Counts and times** (`src/lib/format.ts`): `plural(n, 'Sunday')` for every "n things" and
  `whenText` for every stored date-time (never an ISO string on screen).
- **Sparse pages fill the row**: `.cols-2` puts two stacks side by side from 1100px (Settings), grids
  use `auto-fit` so few cards widen (Gear), and an empty panel gets one inviting line and one action.
- **Onboarding** (`FirstRunCard`, 2026-12-11): ONE card, "Get set up", for everyone; a newcomer's
  copy adds the First Sunday pack step and names their job path. There is no second "Getting
  started" card (`WelcomePanel` was removed).
- **The earned moment** (`Moment.svelte`) never blocks: it is a card that slides in at the bottom
  right (above the tab bar on a phone, and above a live control strip: `--moment-bottom`, `--strip-clear`), never over a page header's actions, takes no focus, and goes after about 7 seconds (paused while hovered or
  focused), on any navigation or on its close button. A day-one catch-up is ONE summary card (the
  level, or the first badge, and a line counting the rest). Under reduced motion it fades.
- **Rail**: coordinators get no "Needs you" quick action (the bell and the Today card carry it, from
  the same `adminQueue`); the rail says only "Offline", when it is true.

## Alignment and rhythm (2026-11-29)

Ragged columns and uneven spacing read as mistakes and slow people down. Fix them in the
component, then check against a running local server (cookies from `npm run dev:session`):

```sh
npm run ui:align -- --url http://127.0.0.1:4391 --coord COOKIE --volunteer COOKIE
```

It checks trailing columns in lists, cards side by side, toolbar control heights, rows of cards in a grid, the one-line page header and chip wrapping, over the main pages (directory, For you, Gear, faults, meetings, Progress, This Sunday, the order included, all listed in `scripts/ui-routes.mjs`) at 1280, 375, 768 and 1440 (`--widths` picks others), within 1px, and that a bottom control strip (`data-strip`) never covers a tile's label bar (`data-bar`). It
needs a browser (Playwright, from the project or the global install) and a server, so it is not
part of `ui:budget`; CI runs it in the `e2e (align-pwa)` shard.

Its companion is the width walk (2026-12-05), over the same pages plus the public ones at 320,
375, 768, 1024, 1280, 1440 and 1920:

```sh
npm run ui:walk -- --url http://127.0.0.1:4391 --coord COOKIE --volunteer COOKIE
```

It fails on a page that scrolls sideways, on text or a control inside `.page-wrap` that touches
the edge of `main` (a 0px gutter), on a signed-in page title at 0px, on a console error and on a
listed page that does not open. CI runs it in the `e2e (walk)` shard (docs/REFERENCE.md "Browser checks").
A finding waiting for its fix is listed, dated, in `scripts/ui-walk-allow.json` and printed as
"known".

**Do**

- Give a repeated trailing thing its own column: `JobCell` is `--job-w` wide with the stripe,
  icon and name left-aligned inside it, so every stripe in a list sits on one line. Column heads
  that are already a column may shrink it.
- Space siblings with `--gutter` and the spacing tokens; cards in a grid row share top and height.
- Keep card headers one height, with or without a link or button in them.
- Use tabular figures for stacked numbers, one icon size and stroke per list, one control height
  per toolbar, one radius and border weight per kind of thing.
- Mark any other repeated trailing element with `data-align` so the check watches it.

- Reuse the kit for grids and lists before writing page CSS: `AutoGrid` (equal columns that fill the width, tiles and short fields), `RowList` (padded rows with a rule between, inside a flush card), `Hidden` (hidden form values), `KpiStrip` for headline numbers, `SectionHeader`, and the `.fine` class for small muted text. `ui:budget` counts page-local CSS and raw controls, so a page that needs more moves it into a component.
- A short "nothing yet" card (`pad="line"`) fills its area like any card: it stretches to the height of the card beside it and the width of its column, never sits narrower or shorter.
- Badge blocks on Progress are as wide as their own tiles (`--n` of them), so a group is never split four and one.
- A timestamp the server wrote (ends in `Z`) is shown with `instantText` (church time), never `whenText`, which is for wall-clock times from the Sheet.
- The day of a server timestamp goes through `churchDay` (`src/lib/church-clock.ts`), never `stamp.slice(0, 10)`: a UTC time cut to ten characters reads as tomorrow after about 7 pm in Cincinnati (2026-12-06).

**Don't**

- Right-align a column of cells of different widths by their text.
- Let a trailing item follow a title of changing length on the same line.
- Let a label wrap mid-phrase or leave one word on its own line in a heading or a column head.
- Stretch a chip to the row's height.

## Welcome panel, First Sunday pack and feedback sheet (2026-11-29)

Since 2026-12-11 the Welcome panel is gone: a newcomer's welcome is the one "Get set up" card (see "Get set up" in Tours and tips, and docs/REFERENCE.md "Get set up"). The pack and feedback sheet below still stand; the panel notes are history.

- **Welcome panel** (`team/WelcomePanel`): leads `/my` while someone is new. Full width above the two columns. From 58rem of panel width: your day and your job paths side by side, Get set up in its own 20 to 24rem column; below that, one column in that order. Cards: first Sunday (the day, buddy, coordinators with the shared `Avatar`, and the one primary button, the pack) and one per job with its first three steps (icon, words, a "Done" / "To do" badge). With no Sunday on the rota the empty ticket, the empty list and "Your year" are not drawn. It rises in and out (fade only under reduced motion).
- **Notes** (`team/FirstSundayNotes`): your day once the panel has gone, "Showing someone the ropes", and "How was it?" (`Segmented` 1 to 5 with words). They sit in the right column of `/my` from 1280px and after the ticket on a phone, so they never push Sunday down.
- **First Sunday pack** (`/my/first-sunday`): a reading page, `PageAside first measure="52rem"`; the aside holds your day, buddy, who to ask and the actions. Parts are one card each with an icon and heading (`team/PackParts`), two up when there is room.
- **Board checklist** (`admin/EnquiryTodo`): three rows on a Tried or Joined card; tick or clock icon, words, and a spoken ", done" / ", to do". On a phone (under 720px) the card shows one line instead ("Still to do: day, buddy", or "All set") and the full list is in the panel; the Roster step links to "Add them on the Roster page" (`/admin/roster?from=<enquiry id>`). The enquiries header on a phone keeps an info icon and a More menu holding "Copy join link".
- **Feedback sheet** (`feedback/FeedbackSheet`, one in `AppShell`): a `Sheet` opened from the name menu or More. Kinds are three choice chips (`ChipRow` + `Chip`: icon, word, tick when chosen, wrapping at 320px). Under the message one 13px line says "The leaders read this. It is not shared with the team." Send (primary, tied to the form by `form="feedback-form"`) and Cancel sit in the Sheet footer, docked above the keyboard; the toast reads "Sent. A leader will see it on their board." Words stay until sent.

## Page templates

**`/my` board** (My Sundays): one lead, the next Sunday as a ticket (when, arrive by, job, where,
then "I'll be there" / "I can't make it" on a phone's first screen, then who is beside you, the
week's `WeekNote` and `TicketLinks`: checklist, who's on, order of service). One column
always (2026-11-29: a side column that appeared only when something was waiting made the ticket
change width): `CoverAsks` sit above the ticket, being the thing that needs an answer, then
open jobs you're trained for and, on a day you serve, one row to the help door (`/my/help`). Then "Your next Sundays" (a headed `Card`
with `SundayList`: 64px rows of date tile, service and time, `JobCell`, "In 8 days" and
"Confirmed"; the row opens the details in place), "Get set up" until it is done or put away, and
"Your path" as ONE row ("Next: <step>", the job and steps left, to the job page). A quiet line
under the board points to My details for away dates and the calendar, and to the coordinator
area for those who may open it. Lighter since 2026-11-30 (ACADEMY-PLAN phase 5): "Your year" is
on Progress, team news reaches people through For you, and "Dates and calendar" is a card on My
details; there is no "More" fold. Never add them back here. Nothing about learning sits here;
that is the Academy.
**One rota page** (2026-12-09): the Schedule's editing is one component, `schedule/ScheduleDesk` (with `ScheduleBoard`, `board-cols` and `admin/EditCell` in `src/lib/components`), drawn by `/admin/schedule`, `/admin/creative/schedule` (under `AdminHeader`, through its `header` snippet) and by the full rota's Edit switch (`/my/rota?edit=1`, a quiet bar of its own, Grid or Board in `?layout=` because `?view=` is the rota's own). Data from `scheduleDesk` and the actions from `src/lib/server/schedule-desk.ts`: the full rota streams the desk's data only to people who may edit it (the workspace's team when they may change its rota, else the one they may) and routes each action to the cell's desk (`bothDesksActions`, by `slotTeam`), so every write is the desk's own `editActions` / `gapActions` through `callAction` with `expected`. Outside edit mode the page is exactly the volunteers' view and the `full-rota.ts` cut. Below 1024px a Sunday opens in the `DetailPanel` sheet. A line under the desk links Plan Sundays' own tabs (draft, events, meetings, away). Never a second copy of the grid or its actions.

**Schedule** (`/admin/schedule`): Grid (a row per Sunday, a column per job; a cell is a name plus
only the exception, "Confirmed" or "can't make it", or "Fill"; a name alone is not yet, said once
in the Toolbar legend) and Board (`ScheduleBoard`, a card per Sunday). Opening a Sunday (the date
button is the keyboard route) opens a `DetailPanel` (six jobs, standby, learning, away, note);
every save goes through `EditCell` and `expected`. Phone cards leave out "Not needed" and empty Photo or
Video cells (the panel has all of them).

**Overview** (`/admin`): see "Dashboard grid". The queue is the one place that links to places
the sidebar also offers, because each row goes to the thing that needs doing.

**One primary per coordinator page:** Schedule "Fill the next gap" (opens that Sunday), People and
Enquiries "Copy join link" (`JoinLink`), Training "Sign off a Sunday" (the board), a person's page
"Sign off the next step" in the header (it opens the one sign-off sheet; later steps have a quiet "Sign off"; "Email <name>" is secondary).

**People** (`/admin/people`): one `DataTable`, a row per person (a Trained or Learning chip per
job), search and a job filter in the `Toolbar`; a row opens their page (profile, learning path
sign-off). Phone cards list only the jobs they are trained or learning on (`Column.phoneHide`).
**Training** (`/admin/training`): the Table, Board, Courses switch under the tabs; the table is the
work, so the numbers follow it (on top from 1280px, `s-first`).

**Enquiries** (`/admin/enquiries`): a `StageBoard` (New to Joined, a folded "Not going ahead"); any
stage to any stage, nothing deleted or emailed; contact details only in the card's `DetailPanel`.
The board is `fit` (2026-12-05): the stages share the width and "Not going ahead" folds to a rail;
below 1024px it shows one stage at a time. The panel carries the next move in its footer ("Move to
Contacted", a quiet "Not going ahead", or "Move back to New" on a closed one): the same move the
card menu makes, the panel follows the card, and a refusal shows in the panel in its own words.
**Training board** (`/admin/training?view=board`): one job at a time; cards move only up, after a
"writes to the rota Sheet" dialog, through the existing Sunday sign-off (`boardMove`).

**Content lists and editors** (`src/lib/components/content/`): guides, checklists, team news,
public pages, pictures and emails share two templates. `ContentList` is a page header (title,
ONE status line, ONE primary "New ..." action, the view tabs), a `Toolbar` (search with a
`searchHint`, a `Segmented` for views such as Published and Archived) and a `DataTable` whose row
actions are a row link and a `Menu`; an empty list drops the headers and its `EmptyState` names
the header's action (no second primary). Rows show only what differs. A list of separate documents (team news, meetings) puts `RowArchive` in the `actions` column: Archive or Bring back from the row through the item's own `?/archive` and `?/unarchive` actions, with a toast and Undo (2026-12-10, the admin rethink's Content step; the single-document lists such as terms, verses and staff keep their draft and Publish, since readers see the published copy). `ContentEditor` is ONE top
row (back link, title, save state in grey words, the primary action at right) over the form
(`FormLayout` wide, or a custom body); secondary actions (Archive, History, Preview, Publish
later) sit in the `Menu`. Pieces: `ContentHeader`, `HistoryTable`, `VersionDiff`, `PictureGrid`,
`FocalPicker`, `EmailPreview`, `PreviewFrame`, `TwoColumns`, `ChoiceList`, `TrimFields`, `Notice`.
Pictures are a grid of headed tiles with a filter and search; a picture's page shows it and its
crops beside the form.

**Report** (`/admin/report`): CSV beside Print in the header, five numbers with their change, a
period switch, a `Card` per question (lines for time, bars, no pies), a data table; print is one
page; under two days it says so. Four views (`?view=`: Trends, Cover, Numbers, Hub use), see
"Long pages in views".
**Stream report** (`/admin/stream`, 2026-12-04; laid out as a dashboard 2026-12-05 in `admin/StreamReport`: the 12-column `.dash` grid, the Sunday switch and `KpiStrip` across the top, the trend card over eight columns beside "Which sources are on" over four, then the rows table beside "From the booth" from 1280px, with "Type in a Sunday" as the header's one button opening a `Sheet`): an Insights page that is not a tab (the group's `also`; the Report page and the recap link to it). A Sunday `Segmented` (latest four, only when there are two or more), a `KpiStrip` for that Sunday (busiest moment, views after a day, views after a week, average watch; a figure not known yet is the dash from `pending`, never a zero), a headed card with an `AreaChart` of the busiest moment over the weeks with one sentence above it (`trendWords`) and the chart's own table for screen readers, a `Table` of the day's rows ("Not yet" for a missing number, never red, "Typed in" or the platform as the source), an optional "From the booth" card (the OBS timeline via `booth_events`), a "Type in a Sunday" form for `stream.edit`, and a card saying which sources are on. Number and word always sit beside colour; the chart is a single hue. Design picks (2026-12-04): the local UI catalogue has no stream-analytics app. From Mobbin: Plausible Analytics (a headline band whose first figure is the big number, over one single-hue line), Calendly Analytics (a band with a quiet "vs prior" line under each figure, which became the one worded trend sentence) and Base44 (band, then one trend card, then smaller cards). No layout copied; Mobbin was browsed only.

**Rota health** (`/admin/health`): a year `Segmented`, a view picker (Load, Planning), a `KpiStrip`, then headed cards: Sundays each
person serves (`DumbbellChart`) beside the longest runs (`RunStrip`, `DataTable`); the bench with
the chance a Sunday is short (the away-rate caveat once, one sentence when no job is at risk); the
goal; a what-if; decisions (`src/lib/components/health`). Cards read, never edit: Edit or Add opens
a right `Sheet` that closes on save with a toast. Pace (`PACE_TONE`): sky "1 in 3 or less", amber
"Up to 1 in 2", red "Over 1 in 2", with the words.

**Long pages in views** (2026-11-30): a coordinator page over about 2,500px at 390 wide is split into
views with the one view picker, never a second pattern: `.adm-viewpick` over a `Segmented`
(`legend`, `tour`), URL-driven with `?view=` so a view is linkable and Back works, state kept
(`goto(..., { reset: false })`). Report: Trends, Cover, Numbers, Hub use (print is a separate
`print-only` article and always holds the whole report). Rota health: Load, Planning (the planning
fold is gone). Training: Table, Board, Courses. Live runs is not a picker: below 640px it is the list
of runs, then one run at a time (`?run=`, "All runs" back). A run (polish, 2026-12-05) leads with a
four-figure `KpiStrip` (Items reached "4 of 17", From Start to End, Called by with any take over
under it, How it ended: "By hand", "Last item", "By itself" or "Still running"), then the timeline.
An item that never went on says so once, in muted ink at regular weight, with no dash in the other
cells: "Skipped" when the call jumped past it, "Not reached" when the service ended first, "Not
yet" while the run is live. The order column is right aligned and blank for those rows. Show
report and Faults during the service sit side by side from 1024px, each a one-line empty state
when there is nothing. While a service is being called the page header says so and its one
primary is "Open the order". Church overview is a tab only for people
who cannot `rota.read` (`hideFrom` in `admin-nav.ts`).

**Church overview** (`/admin/staff`, church staff): read only. A lead card "This Sunday, <date>"
with one sentence answering "are we covered?" and a `KpiStrip`; "Who is serving" (Will be there
`ok`, Not heard yet `neutral`, Needs someone `warn`; never red, and "can't make it" shows as Needs
someone without the name) beside "Open jobs, next 8 weeks"; training counts. Never emails, phones,
away dates or enquirer names.

**Home** (the landing page, ten blocks in a story, one call to action, "Try a Sunday"): the
film hero; why it matters (`#why`, statement); the six jobs (`#jobs`, story chapters); the hub's
path (`#path`, hub preview); "Your first Sunday" (`#sunday`, day variant); the moments strip
(`#moments`); voices (`#team`, hidden until there are quotes); questions (`#questions`, faq);
where we need people (`#roles`, live); the closing sign-up form (`#join`). A new section has to earn its place by replacing one.
**Rhythm** (2026-11-29): the page alternates surfaces so it is never one dark slab. Navy hero and
film strip; `--bg` for the jobs; a full-width `--sf` band for Sunday; the navy moments band;
`--bg` for the roles; a full-width `--skybg` band for the sign-up; the quiet page-coloured footer. Bands inside
the page frame use `::before { inset: 0 calc(50% - 50vw) }` (and `main` clips overflow-x), tokens
only, so the dark theme steps up (`--sf` and `--skybg` over a near-black `--bg`) with no new colour.
**Roles when every job is covered** (`OpenRolesBlock`): an invitation, never a wall of green ticks:
the words say there is room and how a newcomer starts (shadowing), with a neutral "Shadow <job>"
chip per job (job-colour dot, links to `/try?job=`). When some jobs are open the progress bars show
them as before and covered jobs become one plain sentence. Green and red stay status-only.
**Sign-up form** (`TryForm`, also in `TryDialog`): the job choices are compact chips (a 24px icon, name, a
small tick on the corner when chosen; the hint stays for screen readers), as many to a row as fit
(`minmax(10rem, 1fr)`: two on a phone, three on a wide form), "Not sure yet" on its own row and
the default, groups and trap field unchanged; 48px tall (`--tap` when larger).
**`/try`:** three numbered lines and a photo on the left, `TryForm` in a lifted card on the right.

**List, detail and form pages:** a list is `PageHeader`, `Toolbar`, `DataTable` (or a `flush` Card
of `ListRow`s) and `EmptyState`. A detail page (`/my/this-sunday`, services earliest first for that
date) is `PageHeader` with `back` over `.grid-main`; each link is offered once (the order is the
header button, My Sundays the back link). A form (`/my/cant-make-it`, sign-in) is one `Card
pad="lg"` of `Field`s with one full-width primary `Button`, errors in the field and in a `note-bad`
on top. The 404 (`+error.svelte`) is never a dead end: Search (signed in) and three likely places.

**Guides** (`/wiki`, `/wiki/<slug>`, `/admin/wiki`): reading keeps a measure (about 70ch, 1.6 line
height) while the page fills the panel. _Home_ (2026-12-01): a search button as the lead; Troubleshooting as large rows (72px, the whole row a link, the "Something's wrong right now?" door first at 80px across the width, then as many columns of at least 22rem as fit); "Browse by section" as cards (section icon, name, guide count, a few guide links and "All in ..."); "Recently updated". Sans throughout. _Article_: a reading column
of 50rem; from 1200px a sticky guide tree (hideable, remembered as `cv-wiki-tree-hidden`) with the
current guide's headings under its row, or an "On this page" rail from 1600px; under 1200px a slim
sticky bar with "All guides", "On this page" (both `Sheet`s) and "Search"; a header with a
breadcrumb, quiet tools, a cover band in the section's saturated colour (52 to 60px, the section icon and name in `--kink` on it, like a `CueTile` label bar; every section has one, never a pale strip with a floating icon), the serif h1 and one meta line; the aside is three cards at most: "This guide" (Print, Share as a button that opens the share sheet, My checklist, Edit, and the job's trainer link), "On this page", "Did this guide help?"; "Did this guide
help?", child guides and Previous and Next below. Pictures that follow each other are one gallery
(`layoutBlocks`, `src/lib/editor/layout.ts`). The search palette is one native `<dialog>` (full
screen under 640px), results grouped by kind ("Fix it now" first), always reachable from a visible
Search button.

**Focused writing** (`/admin/wiki/<id>`, `/new`): the admin layout drops the sidebar, header and tab
bar for this route. A slim sticky bar (back, title, the guide's standing as a chip, save state in
words with a dot, Preview, Save draft, Publish, a quiet menu; back reads "Back to the guide" when opened from the guide's own Edit, `?from=guide`, else
"All guides"); a 46rem writing column with Title and One-line summary as borderless fields, a "Page
details" button opening a right-hand drawer (`Sheet side="right"`, bottom sheet on phones), then
the formatted editor (`RichBody`, ProseMirror) with "/" for the block menu and Markdown marks as
shortcuts. Markdown stays the stored format: untouched blocks save byte for byte
(`rich/roundtrip.ts`); "Show the Markdown" switches to the plain textarea. Toolbar buttons are an
icon plus a word. Save draft (or Ctrl/Cmd+S) keeps the change away from readers and asks nothing;
Publish asks "What did you change?" (not the first time) and then offers "Copy link" beside "Back to the guide". The
standing and the save state are two different things and are never one phrase: the chip says where
the guide stands for the team ("New draft", "Draft, not published", "Live", "Live, changes not
published", "Archived"), the dot says whether this browser's words are saved. Under 640px the two
sit in a slim strip of their own under the buttons (the bar wraps, `--fx-top` grows by the strip),
so a phone always shows both. The toolbar tightens by its own width (a container query on
`.tools`), so a side panel never pushes its last button onto a second row. History keeps "View" and
"Restore this version" always visible; its diff marks lines with + and - as well as colour.

**The guide list** (`/admin/wiki`): the header carries "New guide" and, for `library.manage`, a
"Documents" button (the document library; its page has "Guides" as its back link, so the pair is
never a chip strip under the tabs). One `Toolbar`: counted chips (All, "Not published yet" and
"Changes waiting" only while there are any, Archived), then a search over title and summary that
filters as you type. The table is the tree: a guide under another steps in one notch with a short
elbow, and a search or a narrowed view goes flat. "For the team" is its own column (`StatusChip`
text: Live, Draft, Changes not published), so a draft is never read as a published guide; "Unsaved
words on this device" is a quiet note beside the title. The row's dots and its right click are one
list (`menuOf`). On a phone the row is the title, the summary and one line of standing and date. The
document library list has the same toolbar (counted views, a title search) and an empty state per
view.

**One-tap email link** (`/go/<kind>/<token>`, `GoPage`, `GoNotice`): a centred column (max 40rem)
on the public frame: one lead card with at most one primary action, then one calm secondary prompt.
A link that has run out is a `GoNotice` in words with a sign-in button, never an error page.

## Accessibility: WCAG 2.2 AA (2026-12-04)

The hub aims at WCAG 2.2 AA on public and signed-in pages alike. Two machines check it, and
neither is a required check (Nathan, 2026-12-04: a red run is a list to act on, never a merge
block):

- **Lighthouse** (`lighthouse.yml`): the five public pages, accessibility at 0.98 or more.
- **`ui:a11y`** (`scripts/ui-a11y.mjs`, the `e2e (a11y)` shards; docs/REFERENCE.md "Browser checks"):
  axe-core's WCAG 2.0, 2.1 and 2.2 A and AA rules on the public pages, `/sign-in` and every
  signed-in page in `scripts/ui-routes.mjs`, as a volunteer and as a leader, at 375 light, 1280
  dark and 375 Large text, and (the `e2e (a11y-wide)` shard, 2026-12-05) at 768 light and 1440
  dark. A false alarm goes in `scripts/ui-a11y-allow.json` with its reason.

axe judges contrast, names, roles, structure and target size (2.5.8). The new 2.2 rules it cannot
judge are met by design, and a change must keep them:

- **2.4.11 Focus not obscured.** Fixed strips never cover content ("Fixed strips never cover
  content"): `AppShell` sets `scroll-padding` so a focused field stops clear of the phone bar,
  the live strip and the sticky rail; anchored public sections carry `scroll-margin-top` clear
  of the corners. `ui:align` checks that no bottom strip covers a tile's label bar.
- **2.5.7 Dragging movements.** Nothing needs a drag: lists move with Move up and Move down
  buttons (`ListEditor`, "Put in order"), sliders and knobs take arrows, a tap on the track
  and minus and plus buttons (`DeskSlider`), the picture crop has sliders (`PictureEditor`),
  the framing drill has a button pad, the 3D view has buttons, and carousels and galleries
  have Previous and Next.
- **2.5.8 Target size.** Controls are 40px (44px under `pointer: coarse`) from the density
  tokens; inline words such as `ui/Term` use the inline exception. A small link or button that
  must stay one line high (a name in a row, "Open shelf" beside a heading, the chat header's room
  name, a sender's name) wears the global `.tap-hit`: under a coarse pointer an invisible 44px
  hit area centred on it, the layout untouched. Only where neighbours are a line or more apart;
  a stack of small targets gets real rows instead.
- **3.2.6 Consistent help** (A). Help sits in one place per area: in the team area `/my/help`,
  pinned to the sidebar foot (in More on a phone); in the Leaders area the "Tours and help"
  sheet; public pages name the leaders in the same block each time.
- **3.3.7 Redundant entry** (A). Nothing asks who you are twice: the person is always
  `locals.rota` (never a form field), and the Try form, the only public form, is one step.
- **3.3.8 Accessible authentication.** Sign-in is an emailed link or a six-digit code, never a
  password to recall: the code box takes paste and phone autofill (`autocomplete="one-time-code"`),
  passkeys work too, and the Turnstile check asks no puzzle.

Checked by hand in Chrome on 2026-12-04 (the manual half of the scan): a focus walk of every
page at 375 and 1280 (each control shows a ring and is never fully hidden), reflow at 320 (no
page scrolls sideways), and text spacing (1.4.12: line height 1.5, letter spacing 0.12em, word
spacing 0.16em). Text spacing found the Try form's job tiles: a long name now wraps anywhere
(`overflow-wrap: anywhere`) and the "Not sure yet" row keeps its "Chosen" badge in the row, so
no name runs past a tile or under a badge. Keep long words wrapping and badges out of the way
of text when spacing grows.

A new screen that adds a drag, a fixed strip, a second help place or a step that asks again
for something already known must meet the matching line above.

## Context menus (2026-12-05)

`ListRow` takes `menu` (2026-12-05): a function that returns the row's `CtxSpec`, or null for the browser's own menu. The action is put on the row only when `menu` is given, so every other list row stays as it was. Used by the phone to-do rows and the event rows.

Neither menu ever leaves the window (2026-12-06): `ui/Menu` and `ui/ContextMenu` place
themselves from the list's laid-out size (`offsetHeight`, never a bounding box, which measures
the smaller opening animation), and a list taller than the window scrolls inside itself.

Right-clicking a row in the hub opens the hub's own menu, the way a desktop app does, instead of
the browser's. One component, `ui/ContextMenu` (mounted once in `AppShell` and the leaders'
focused layout), one action, `use:contextMenu` (`ui/context-menu.svelte.ts`), and the rules in
`src/lib/context-menu.ts` (pure, `context-menu.spec.ts`). References: the grouped icon rows and
the "Conversation with ..." heading of Quo's row menu, Canva's order (open first, copy link in the
middle, removal last behind a hairline), Fabric's off item that says why, and the hub's own
`Menu` for the look. No copy of any one of them.

**Shared rows with a menu of their own** (2026-12-05 polish): `ListRow menu` and search
`Results rowmenu` take a builder and wire it through `optionalMenu`, which does nothing when no
builder is passed, so every other `ListRow` keeps the link menu and the phone's long press as
before. Used by the Library ("Show only <kind>"), `/search` ("Show only <kind>") and the guide
rows on the guides home ("All of <section>").

**Where a menu opens** (widened 2026-12-05, Nathan: "in all the ways that make sense across
the entire hub"). Two layers:

- **Every link to a hub page**, anywhere signed in: nav items, tabs, table rows, cards, tiles,
  people's names, list rows. With no wiring at all it gets open, open in new tab and copy link
  (`linkFallback`, called by the host after every row has had its turn; the rule is
  `takesLinkMenu`). The browser keeps a link in a sentence (reading, not a row), a download or
  a link that opens a new tab on purpose, a link to another site and a picture. On a touch screen a long press opens the same three
  as a sheet (2026-12-05; before that the phone kept its own list, which on Android offers
  "Download link" and "Open in Chrome browser", not the app's). It opens from the browser's own
  `contextmenu` event, which Android sends on a long press; iOS sends none, so a plain link
  there keeps the phone's preview.
- **A row with actions of its own** wears `use:contextMenu` (or `rowmenu`, `cardmenu`) and
  adds them after its link.

Plain words, headings and empty space keep the browser's menu. Anything inside `data-no-ctx`
takes no menu at all: the live run (`LiveNow`, `LiveDock`) and the checklist. `/go` and
sign-in have no host, so nothing opens there.

**Public pages** get one menu, for editors only: with `canEditPages`, on the five editable
pages, a right-click on the page (not on a link, a picture or selected words) offers the
corner's own "Edit this page" and "Copy link to this section" (the Dock's link to the block
under the pointer). `PublicShell` mounts the host with `links={false}`, so a visitor, and
anyone who may not edit pages, keeps the browser's menu everywhere on the public side.

**The item rules** (keep all of them):

- Never the only route (WCAG 2.2, 2.5.7 in spirit): every item is something the row already offers
  another way. The menu is a shortcut, so nothing is lost on a device that cannot right-click.
- Left out, never shown and refused: build the list with `can(...)` and the same checks the
  buttons use (`mayHide && { ... }`; falsy items and empty groups are dropped). An item is shown
  off (`disabled: 'reason'`) only when the person could normally do it and the reason helps
  ("Nothing to copy").
- It never reveals anything the row does not: no state, name or count that is not on screen.
- A row that is a link always gets "Open in new tab" and "Copy link" (`linkGroup(href)`, or
  `linkMenu(label, href, ...groups)` for the whole menu), because ours replaces the browser's.
- Groups in order: go there, then act on it, then report, then removal. `danger` items are moved
  into one last group by the component, whatever order a page gives.
- Icons come from the same names the row's buttons use (`Icon`, `semantics.ts`); a `hint` is
  only ever a key that really does that on this screen; `checked` is for a switch that is on.
- Words are the buttons' own words. No em-dashes, no "coordinator".
- No submenus. A second level is a sheet or the page the item opens.

**The browser keeps its menu** (`keepsNative`): Shift held with the right-click, any field,
select or editor, selected text under the pointer, a link inside the row's words, a picture, video
or sound inside the row (unless the row says `media: true`, a library tile), and any row whose
builder returns nothing. So copy, paste, spell check, "Save image as" and Inspect all still work.

**How it opens and closes.** With a mouse: at the pointer, flipped to the other side of the
pointer at the right and bottom edges, always 8px inside the window (`placeAt`). From the
keyboard: the menu key or Shift+F10 on the focused row (or anything focused inside it), anchored
under it, focus on the first item. `role="menu"`; arrows wrap, Home and End jump, typing letters
goes to the item that starts with them, Tab and Esc close, and focus returns to where it was. A
press or right-click elsewhere, a scroll of the row's own list, a resize, a blur and a change of
page close it too. On touch (`pointer: coarse`) or under 640px the same list opens in the one
`Sheet` from a long press (450ms, a little before the phone's own; the finger lifting never follows the row's link). The press is timed from the touch events, and under a finger the row's links and pictures are not draggable and its words are not selected: a phone starts a link drag or a selection on a long press and cancels the pointer, which used to stop ours (2026-12-05). A person's face in an avatar (`ui/Avatar` marks its picture `data-ctx-face`) is not a picture the browser keeps its menu on: it stands for the person, so a right-click or long press on it opens their menu. A row that
already has its own long press says `touch: false` (chat messages). One is open at a time, and it
is the first kind in the overlay queue ("One overlay at a time"): an invitation and a moment wait
behind it. Motion is `Menu`'s: a spring on the scale from the pointer's corner, a plain fade
under reduced motion. Row heights and type are the density tokens, so Large and Compact follow.

**How to add one.**

0. A row of a `DataTable` or a card of a `StageBoard` takes `rowmenu` or `cardmenu` instead:
   groups of the row's own actions, and the component does the rest. Share one list between the
   row's "More" `Menu` and its context menu (`guideMenu`, `fileMenu`, `menuItems`).
1. On the row's root element: `use:contextMenu={() => rowMenu(r)}` (or
   `{ items, links: true }` when the row's own link sits inside it, a table row; `media: true`
   for a tile that is a picture). The builder gets the element, for an action that needs an anchor.
2. `rowMenu` returns `{ label, groups }` (or `null` for "nothing here"): `label` is what the
   menu is about ("Leslie", "Message from Pat"); it names the sheet and is read out.
3. Reuse the row's existing handlers; add no server action, table or capability for a menu.
4. Run `node scripts/context-menu-check.mjs` (REFERENCE.md "Browser checks") and add the surface
   to the list below.

**Where it is** (2026-12-05).

- Chat: the rail (a room, a person under Direct messages and the pinned places: open, new tab,
  copy link; Mark as read or Mark unread; Pin to top, which moves it to a "Pinned" group
  that leads your rail; for a room you are not in, its four "Tell me about" levels and mute;
  for a direct message, Hide conversation and Leave conversation, which asks first with the
  room header's own confirm), a message (reply, reply in thread, add a reaction, the ••• list
  with Copy link to message, report, hide and take down set apart), a person's name or picture in a thread and
  their row in the member list (view profile, mention, message).
- The sidebar's items, in every workspace: open, new tab, copy link.
- Tables, through `DataTable`'s `rowmenu` (`ContentList` passes it on): the page gives the
  row's own actions and the table puts a linked row's link first. Roster (Edit), Guides (the
  "More" list), Events (Crew, Edit, Copy this event), to-dos (Mark done, Take it and the "More" list), gear
  in the leaders' list (Edit, Open the card), worship documents (Move and the "More" list), a
  public page's sections (Edit, move up and down, hide, Remove). Only the row's own link is ours:
  any other link in the row keeps the browser's menu (`links: '<the row's href>'`).
- More rows whose buttons are repeated in a menu (2026-12-05, Nathan: "most things that other
  apps would have this for"): shoots in the leaders' list (Edit, Open the album, Archive or
  Bring back) and on the team's page (Details, Take a spot), the gear wishlist (Vote, Archive
  for a leader), gear upkeep (Done), kit someone has out (Bring back, Mark as back), panic
  cards (Edit, Archive, Bring back), licences, sermon series, loop slides (Move earlier and
  later, Edit) and the song log. Each posts the row's own form action through `menuAction`
  (`#lib/forms/enhance.js`), with the button's own condition, so an item that does not apply
  is left out, and toasts the action's own words as the button does. A second pass the same
  day: open jobs on My Sundays ("I'll do it"), swaps ("Not for me", "Take it
  back"), your times away ("Take back"), assigned learning (a link's "Mark done"; "End" for a
  leader), brand files (Put away, Bring back), the Away check's rows, a stream report row
  (Remove), library review flags and archived documents, archived courses, a Team news
  update's heading (its own link, and Edit for someone who may edit it; the update's words
  keep the browser's menu) and a New people card (the person's page). The leaders' news and
  meetings lists are link rows, the Church staff list and the First Sunday pack are editors,
  and a staff card has only its email link, so none of those has more. Left without a
  row menu on purpose: anything that fills a rota slot (cover asks, a swap's Yes, gap cover),
  the Roles table (several grants a row, with Undo), safeguarding and under-18 screens, and
  lists whose rows are only a link.
- Boards, through `StageBoard`'s `cardmenu`: the page gives "Open" and the board adds its
  "Move to ..." list (Try a Sunday enquiries, media requests, the Training board, the social
  desk and its phone day list). Touch keeps the board's own long press, which drags.
- A notification in the inbox: open, new tab, copy link, its own answer buttons ("I'll be
  there", "Yes, I can" and "No", through the same `runAction`), Mark as read while it is unread.
- A picture or video tile in the media library (`PictureGrid`, `media: true`): open, new tab,
  copy link, Select, and through `tilemenu` the bulk bar's two actions for that one picture
  ("Archive this picture", "Set release and approver": the tile becomes the selection and the
  same confirm or release sheet opens, so the release rules are the bulk bar's). Shift keeps
  "Save image as".
- A fault on the leaders' board, when its "More" list holds more than Archive.
- Every other link in the signed-in hub, through the hub-wide link rule: the leader tabs and
  Academy tabs, the top rail, home modules, People, Under 18s, Paths, Staff, the directory, the
  gear inventory, "Needs you" rows that are links, shoot and event cards, guides and courses.
- Public pages, editors only: "Edit this page" and "Copy link to this section".

**Looked at and left alone, and why** (2026-12-05): "Needs you" rows that decide in place
and Schedule and full rota cells (a button with one press, which opens the place its choices
live; a menu of one item helps nobody); booth map boxes (the editor has its own selection, keys
and Undo); the buttons on shoot and event cards that take or give back a place (one deliberate
press, kept a button); bulk selection (the `BulkBar` already holds its actions in view); words,
headings and empty space (copy, search and Inspect stay the browser's); the live run and the
checklist (`data-no-ctx`); `/go` and sign-in; public pages for visitors. A person outside chat (Roster,
People, the directory): "Message" needs chat's own opaque person id, which those pages do not
carry, and "Say thanks" is a sheet on the person's page, one press away. A Schedule cell: it is
a field (the browser keeps its menu there), clearing it is the blank choice in its own list, and
asking for cover lives on "Needs you".

**The chat rail's own choices** (2026-12-05, Nathan asked for them; migration 0175). The menu
is one component, `chat/RoomActions` (its `menu(row, label, dm)`), worn by the rail's rows and
by the Messages list (`DmHome`: every conversation row and the recent people), so a
conversation offers the same choices wherever its row is drawn. The one
place a menu has actions the row does not show as buttons, because a rail row has no room for
them: the menu opens from a right-click, a long press and the keyboard's menu key, so each is
still within reach of a finger and a key, and Pin, Hide and Leave are in the open room's
header menu too. Each is the person's own view and nothing else: pinned and hidden sit beside
the level and the mute in `chat_room_prefs` (`setRoomPlace`), read and unread move only their
own marker (`markRoom`), and every one goes through `accessForRoom` first. "Hide", never
"Archive": a hidden direct message is off your list only, nobody leaves, nothing is deleted,
and the next message in it (or opening it again from "Start a message") brings it back. A room
cannot be hidden; it is muted instead. "Mark unread" sets the room to one new message, the
newest that someone else wrote. "Copy link to message" is the room's address with `#m<id>`,
which the room already reads; it opens only for people the room opens for. A toast with Undo
follows Pin and Hide.

## Do and don't

Do:

- Put page-only info and actions in a `PageAside` on reading pages; never navigation, never a
  second copy of an action the header already has beside it.
- Give every chart a number and a word beside colour, a text version, keyboard focus on its
  points, and no motion under reduced motion; show only the person's own numbers to a volunteer.
- Keep the top rail silent: search, chat, alerts, the person, and a status only when something is
  wrong or live. A destination belongs in the sidebar or phone bar.
- Put the job or service name beside every colour; write buttons as what happens ("I can't make
  it"); keep one primary button per view.
- Use `PageHeader` on every page, `Card` for every surface, `Button` for worded buttons,
  `IconButton` for row actions, `Field` for inputs, `DataTable` for lists. `npm run ui:budget`
  fails if page-local CSS or raw controls in `src/routes` go up; lower `scripts/ui-budget.json`
  when a page adopts the kit.
- Take every size, weight, space, radius, shadow, duration, layer and colour from a token
  ("Tokens"). `npm run ui:tokens` fails if a file gains a raw value. **Don't** write a pixel
  value, a hex colour, a numeric weight or a new breakpoint in a component.
- Design phone first: check every screen at 320 to 400px (no sideways scroll), 1024px and 1440px, in
  light and dark, and in Standard and Large text.
- Give every icon-only control a `label`, every hover action a keyboard and touch route, every
  drag a button or menu alternative; wrap key hints ("Enter saves") in `.kbd-only` (gone on touch).

Don't:

- Add a link to Schedule, Academy or Team to the top rail, a second bar under it, or a second
  Search or account menu elsewhere. Never make "I can't make it" in the rail do more than navigate.
- Hard-code 52px, 56px or 18px, or a pixel type size: read the tokens so Large keeps working. Use
  text below 14px except `--t-xs` (the NRSV notice is the one legal footnote exception).
- Put navy banners inside the page panel in signed-in areas (use `PageHeader`), or show a
  placeholder, a dashed box or "photo to come" on a live page, or a chart of zeros.
- Use red or green for a job, or show "Live" for anything but a service on air.
- Use emoji as icons, sparkles, glows, gradients-for-show, shimmer or a centred SaaS hero.
- Rely on hover, swipe, drag or colour alone, or let a tooltip be the only place information lives.
- Hard-code a new hue (add a token here first), write page-local CSS for what a kit component
  does, round a card past `--r-lg`, or use em-dashes in user-facing copy.

## Game layer

Added 2026-11-29. Training is gamified with XP, levels, badges, rewards, quests and short
"moments", and all of it lives in the Academy (`/my/learn` and its pages; calmer hub, 2026-12-14).
It is a way to see your own progress, not a contest: **a volunteer sees only their own numbers. No
leaderboard, no comparing people, no public feed of who earned what** (the data is shaped per
person, so an opt-in board could be added later; do not build it unasked). Nobody else is shown a
person's level or badges: not the account menu, a chat profile or member card, or a leader's page
about a person. **Outside `/my/learn` no level-up or badge card is ever laid over a page.** A new
one is told quietly, as a line in For you and on Progress. A thank-you from a leader is an ordinary
For you item and card on Progress, never an overlay.

**Derived, never stored.** `src/lib/xp.ts` (pure, `xp.spec.ts`) turns what a person has already
done into events with points; `src/lib/server/xp.ts` reads the facts from existing tables
(`training_progress`, `course_progress`, `course_attempts`, the Training tab, `services`). Everyone
gets credit for past work on day one and nothing drifts. Undoing a step just stops it counting;
there is no "you lost XP" anywhere, and a failed quiz earns nothing and is never shown as a loss.
XP never touches the Sheet, never changes the Training tab and never affects who is on the rota:
`signedOff` stays the only thing that moves training. Quizzes stay marked on the server.

| Source                                                            | XP                | Icon, colour    |
| ----------------------------------------------------------------- | ----------------- | --------------- |
| Read or watch step (guide, video)                                 | 10                | book, sky       |
| Coordinator-signed step: shadow 30, beside you 40, on your own 60 | 30 to 60          | clipboard, iris |
| Course step on a path                                             | 0 (the quiz pays) |                 |
| Lesson ticked                                                     | 5                 | play, sky       |
| Quiz passed (first pass only)                                     | 30                | check, orchid   |
| First-try pass bonus                                              | 20                | target, orchid  |
| Course finished (every lesson and the quiz)                       | 40                | layers, orchid  |
| Path finished (every step)                                        | 100               | flag, gold      |
| A job reaches Training                                            | 50                | route, bronze   |
| A job reaches Trained                                             | 150               | medal, gold     |
| Sunday served (a past service day on the rota)                    | 20                | calendar, slate |
| Shoot covered and marked uploaded (shoot board, live claim)       | 30                | camera, bronze  |
| Practice drill passed, once each                                  | 15                | target, bronze  |
| Practice rounds, up to 3 a week                                   | 5 each            | play, sky       |
| Guide read to the end, up to 5 a day                              | 5 each            | book, sky       |
| Thanks from a coordinator, by reason                              | 10 to 20          | medal, orchid   |

Photo and Video are not on the Training tab, so a finished path is what "Trained" means for them
(`trainedLevel`). Checklists ticked and "helpful" guides are not counted: ticks have no person link
that is cheap to read per request, and "helpful" is count-only.

**Levels** (`LEVELS`, ten, early ones quick): Newcomer 0, Learner 50, Crew 150, Regular 300,
Mainstay 500, Mentor 800, Specialist 1200, Lead 1800, Anchor 2600, Pillar 3600. Team titles that fit
AV, Creative and worship alike (renamed 2026-12-02 from the AV-only broadcast-crew titles); never a
title tied to one desk or job. Each pair of levels shares a plate shape
(disc, square, hexagon, octagon, crest) and a hue (slate, sky, iris, orchid, gold); `LevelMark`
draws it. The gauge (`XpGauge`) counts up and fills by transform from where it was.

**Badges** (`src/lib/badges.ts`, 36, including the Practice and Thanks groups): a registry of id, name, how-to-earn, tier (bronze, silver,
gold, crown), group, glyph (an Icon name) and a pure rule over derived facts, each tested in
`badges.spec.ts`. Earned while the rule holds. Groups: firsts (step, lesson, quiz pass, signed off,
Sunday), jobs (Trained on each of six, in the job's own colour), breadth (two, three, all four booth
jobs), learning (first try, full marks, course, three courses, every course, path complete),
service (5, 10, 25, 50 Sundays), levels (5, 10), and three hidden (Bookworm, Advent crew, Whole
crew) that show "Hidden" until earned. `BadgeEmblem` draws each on its tier's plate from simple
shapes; a not-yet badge is a pale dashed outline with its own glyph faint and the words "Not yet" (no lock since 2026-12-03: calm, not locked), hidden an outline with a question mark.

**Colour tokens.** `--game-slate`, `--game-bronze`, `--game-sky`, `--game-iris`, `--game-orchid`, `--game-gold`
(light and dark, all at least 6:1 on the page), for tiers, levels, XP sources and quest types. They
sit beside an icon and a word always, never carry meaning alone, and are never red or green (those
stay status). Job badges use the job's own colour token. No hard-coded hues in components.

**Rewards** (`src/lib/rewards.ts`): cosmetic and in-app only. The avatar ring (`AvatarRing`: ten
segments, one lit per level; or a plain or double ring; or none) in the rail menu and on the
Progress page, around the person's chosen face (picture, emblem or coloured initial, via
`face-for.ts` like `Avatar`), else their initial; a console accent from the existing palette (seven, unlocked from level 1 to 7); the
level title under the name. The choice is stored per person in `xp_seen` and a locked or unknown
one folds back to the default. No money, prizes or anything a coordinator hands out.

**Quests** ("Next up", `nextQuests`): up to three concrete next actions of different kinds (next
lesson, a quiz to take or try again, the next path step), each with its XP and a link straight to
it. Nothing expires, nothing is "behind".

**Moments** (`Moment.svelte`, mounted in the team layout): crossing a level or earning a badge shows
once, as a non-blocking corner card (see "One header, one chip, one card header"), a console card (press sweep, count-up, the emblem drawing in, the `confirm` or `ready`
sound if sounds are on). It puts itself away after 7 seconds with NO running-out line (a countdown is banned here); hover, focus or a press holds it. It sits above a docked `ActionBar` (`--moment-bottom` is `--above-bar`), never over it, and it waits while a question form is open: anything carrying `data-hold-moments` (the exam's form until it is marked, a lesson check while it is on screen) keeps it back until the result is up. **Celebrations switch** (2026-12-03): "Not enjoying these? Turn them off" inside the card and a "Celebrations" switch on Progress store `quiet` on `xp_seen` (migration 0132; the one stored thing here that may go both ways). Off silences the card only: XP, levels, badges and the For you rows are untouched, and turning it off marks what was waiting as seen. "Seen" is per person in D1 (`xp_seen`, written through `POST
/my/learn/xp`, which derives the level and badges itself); the stored level only goes up and badges
only join. Not shown on `/my/this-sunday` or `/my/checklist` (the booth), and a For you item ("Level
up", "New badge") covers it until seen. Under reduced motion it fades or just appears.

**Where it shows.** Not on the Academy home (since 2026-11-30 the numbers live on Progress). Progress tab (`/my/learn/progress`, restructured 2026-12-01, UI pass 7; 3,500 to about 2,150px at 1280) on a 12-column grid: "Your level" (4, with the ten-level ladder folded inside behind "See all levels"), "Close to earning" (5, up to three badges you have started, nearest first, each with its bar and numbers) and Next up (3). Then "Badges" with "N of 36": only the earned ones as a shelf (`BadgeRow`, newest first, emblem and name, wraps on a desk, scrolls sideways on a phone; each opens the full set on that badge), and "See all" opening every badge in a `Sheet` (`BadgeShelf`: groups as a heading line over their emblems with hairlines between, no grey wells, how to earn in one shared detail panel). No earned badge yet is one sentence, never a page of locks. The year is a one-sentence card until three months have a served Sunday, then the full `YourYear`. Your learning and Milestones, then XP by month only when two or more months have XP (otherwise "N XP so far this month" sits in "Your XP"), beside "Your XP" (one line a source, unpaid sources folded into one "Not yet" line). Thanks shows only when there is one. The rewards picker comes last, folded. Card headers keep title, figure and action on one line at 390 in Large text. References: Apple Games and Imprint achievements (Mobbin: a count, an earned shelf, close-to-earning bars, the full set in a sheet) and Apple Fitness Summary (local catalogue: one awards card with a way to all, empty states as sentences). The tab row keeps `Tabs` own scroll, edge fade and active-tab reveal (checked at 320). Job paths: "+N XP" on
each step and a one-line level link above the rank rail. Lessons and quizzes: "+N XP" on
completion. My Sundays: one chip (`LevelChip`). Rail menu: ring, "Level N, Title" and XP.
Coordinators: Academy level and badges on a person's page, read-only, one person at a time.

**Motion.** State changes never snap: the gauge fills and counts, a tick or badge fades in, tabs and
list reflow use `animate:flip`, the picker's ring cross-fades its stroke. Transform, opacity and
stroke only, no layout shift, UI under about 250ms (the gauge, the count-up and the moments may run
longer), fades or nothing under `prefers-reduced-motion`. No GSAP.

## One-row toolbar (2026-11-29)

A page of cards has ONE toolbar row, never a heading, a search row and two chip rows (`ui/FilterBar`; the library, Gear and the Team directory all use it, so they look like one design).

- **Row:** an optional lead (a view switch such as Guides | Documents), the search box, then the filters as compact dropdowns (`ui/Menu` with `value`: "Kind", or "Kind: Manual" when one is picked, ticked in the list, with a first item that clears it). From 52rem of page width it is one line. Narrower, the dropdowns drop to a second row that scrolls sideways, never a third.
- **Search** has no heading of its own: the placeholder and the accessible label carry it. Enter searches; the only button is an icon button ("Search") and exists only when the search is submitted to the server (`action`, the library). Gear and the directory filter as you type.
- **Count** ("34 documents", "47 items", "11 people") is the header's `status`, not a line of its own. "Clear" appears at the end of the row only while something is in force.
- Filters that are addresses (the library) are links, so the back button and a shared link keep them; the others call `onpick`.

- **One control row on a phone** (M19, 2026-12-03): under 640px a page shows ONE row of chips or
  tabs: the tabs when there are any (`Tabs`, `LibrarySwitch`, the admin nav tabs), otherwise the
  first chip row. Every other row (a view switch, a second chip row, a `Segmented`, a period) sits
  behind the one "Filter (n)" button and its Sheet: wrap it in `ui/PhoneToolbar` (`controls` left,
  `extra` right, `active` = picks that are not the default) or pass it as `FilterBar` groups. From
  640px those controls stay inline. In-card controls that belong to an exercise (the desk trainer)
  are not page rows and stay where they are.

## Toolbar row, edge fades, sticky first column (2026-11-30)

One row of controls under the page tabs, never a stack of rows (library audit item 3, 15).

- **`ui/Toolbar`:** `start` (the view switch or primary action, left), `search`, `trail` (always visible, right: the report period), `end` (the filters), `active` (how many filters are in force) and `sheetTitle`. From 640px everything is one row. Under 640px `end` leaves the row and sits behind one worded "Filter (n)" button that opens a `Sheet` (`end` is rendered once, inline or in the sheet, never both); `trail` stays in view.
- **`ui/FilterBar`** does the same with its dropdowns: under 640px the lead and the "Filter (n)" button (n counts the dropdowns with a pick) share one row, the search sits under them, and the Sheet lists each filter as a group of wrapping `Chip`s (links keep their addresses and close the sheet). Dropdowns still show from 640px.
- **`/admin/report`:** Trends, Cover, Numbers, Hub use on the left and 30 days, 90 days, 1 year on the right in one row from 640px. A phone keeps one row (M19: the period moved into the Filter sheet). Before 2026-12-03 a phone kept two rows: four views need the whole width, and a period folded into a sheet would hide the one control that changes every number.
- **The order page on a phone** (`team/OrderSheet`): two rows of controls above the first item, the service and the section strip. The view (Grid, List) and "Show cues for" sit behind one "Options" button beside "About this order" and open in a `Sheet`; from 640px they are inline in the header as before. They are rendered once (`viewAndJob`), never both places.
- **Edge fade:** `ui/ChipRow`, `ui/Table` and the order page's section strip use `edgeFade` (`#lib/edge-fade.js`): a fade only on the side that has more to scroll, none when everything fits. `edgeFade(node, { left: false })` fades only the right edge (tables). Never a tip for "swipe".
- **`ui/Table`:** a wide table scrolls inside its own box with the first column sticky and a hairline once it has moved. `DataTable` does the same only when its columns do not fit (see "Lists and tables").

## Lists and tables (2026-12-01, UI pass 5)

Every list of records is a `DataTable`; the 2026-12-01 audit, pass 5 (in the git history of `docs/UI-AUDIT.md`).

- **Phone rows (under 720px) are the `ListRow` shape**, one card holding the rows with hairlines between them: the `primary` cell as the title (a `person` column hangs its avatar to the left and every line starts under the name), one `status` chip at the right, a chevron when the row is a link; under it ONE muted line of the `secondary` cell, then the `meta` cells joined by dots (a number keeps its label: "Most a month 2"); then `detail` lines ("Preferences Pair with: Lee") and `tile`s (label over value, two to a line: a person's job levels). `hide` leaves a cell out. In a table with any role, a column with none is `meta`; with no roles at all the card is label and value lines (the Setup tables).
- **The title keeps its width.** The `primary` cell asks for 10rem before the chip and the actions beside it; when they would leave it less, they wrap to their own line under the title (2026-12-03: a zero basis squeezed long titles to one word a line beside three action buttons).
- **Blank is dropped, never printed.** A text, date, number, chip or job cell with nothing in it is left out of the phone row and is a faint dash in the table (not read aloud). Pages pass `''`, never "Not set" or "None". A `custom` cell is never blank by itself: give its column `phoneHide(row)` to drop it from the phone row (the table keeps it).
- **Wide tables.** From 720px a table that fits fills the width with a sticky head (not inside a `Card`: the card clips its overflow, so a sticky head would be pushed down over the first rows; there the head stays put, unless the table scrolls sideways in its own box). When its columns need more room (measured, so a resize changes it) it scrolls sideways in its own box: the first column stays put (a hairline once the rest has moved; width from its `minWidth`, 9rem by default), the head sticks inside the box, the right edge fades and a worded "More columns" button in the head row scrolls on by a screen. The box is then a labelled region that takes focus, so arrow keys scroll it. Give a name or date column a `minWidth` so it never squeezes onto three lines.
- **One toolbar row in the table's card.** Pass the `Toolbar` as DataTable's `toolbar` snippet and it sits at the top of the same card (search, one `Segmented`, filters), as on the Roster. Search fields in a toolbar hide their label (`hideLabel`; the placeholder and accessible name carry it), and a select with a hidden label says what it filters in each option ("Camera, trained or learning", People). The count goes in the header's `status`, never in `end` (which folds behind "Filter" on a phone). Under 640px the `start` switches keep one line and scroll sideways with a faded edge, never wrap to two.
- **A state column passes `state`** (M24, 2026-12-03): a `chip` column with `state: (row) =>
'state-*'` draws a `StatusChip` from `semantics.ts`; a status tone with no key (ok, warn, info)
  still gets a glyph (check, alert, info). Neutral and category tones (a job, a service, a kind)
  stay a plain `Badge`, because they name a thing, not a state.
- **A link or button inside a cell** stays pressable above the row's own link (the Roster's email address).
- **A row button never shrinks on press** (2026-12-03): the row's `button.rowlink` opts out of the global press scale, because a transform would shrink its row-wide overlay to the first cell mid-press and a click on any other column would miss. The row's own press handler also catches any press that ends on a cell, at every width.
- **Don't:** print every column on a phone, stack a chip row and a labelled search over a table, or rely on the edge fade alone for a table that clips.

### Next Sunday offline

One narrow column, a card per day, services side by side where they fit: heading, "time, room",
then job rows. The only extra is one calm accent line, "Saved copy from <time>", when the hub
cannot be reached. Never red, no controls.

### Full rota grid (2026-12-03)

The Full rota's "By person" view (`/my/rota?view=person`) is one grid, `team/RotaGrid`, not a card of text per person: a row per person (the viewer first, tinted `--accbg` with an accent edge), a column per service day under month heads, and in each cell what that person does that day as chips.

- **Chips**: the job's `--<job>solid` as a 3px left bar and a 16% tint, the job's word in ink (`PP` for ProPresenter, full name for screen readers), and a small `T` or `C` for the service (the legend says which; screen readers hear "Traditional" or "Contemporary"). Standby is a dashed outline, Learning a dotted one with the book icon: never a job hue. Two jobs on one day stack.
- **Heads**: weekday small over the day number; every date column is the same width with the numbers on one line; the first says "Next" in the accent; a special day shows its note (two lines, full words in the title and for screen readers). A month's first column has a hairline.
- **Names**: a `PersonLink` (24px avatar and the name, bold), opening the profile when the reader has `team.directory`. With `?when=past` the columns run newest first.
- **Scrolling**: the dates scroll sideways in their own focusable box with the name column sticky (9.5rem, 6.5rem under 640px), the right edge faded (`edgeFade`) and "More columns" from 720px, as in "Lists and tables". Rows are 48px at least. A legend line above names only the chips that appear.
- **References**: Planning Center Services' matrix (people by plans), the shift grids in Deputy and When I Work (people down the side, coloured blocks per day), GitHub's contribution grid for reading a year at a glance. Patterns only.
- **From 1024px only** (2026-12-03, wave 2.3). Below that the grid and the By Sunday cards are not drawn (see the next section). An open job is the dashed `StatusChip` "Needed" (`state-needed`, `variant="dashed"`), never an amber fill; a past open job is a dashed neutral "Nobody". One line under the title says the reader's next two Sundays ("You're next on Dec 7 (Sound, Traditional) and Dec 21 (Camera)."). `?who=<rota name>` (only a name on the page; anything else is ignored on the server) brings that person's row into view with a ring.

### Full rota on a phone (2026-12-03, wave 2.3)

Below 1024px `/my/rota` is `team/RotaDayList` (a screen part, not in the kit): one Sunday on screen, never the year and never a sideways grid. Judgement, not evidence: no shipped rota product shows a team grid on a phone, so the day strip is borrowed from class booking and fixture apps (ClassPass, the NFL week strip), the date gutter from Google Calendar's Schedule view.

- **Header**: "Coming up" and "Earlier" are a `ChipRow kind="views"` (`?when=past`); the two `Segmented`s show from 1024px only.
- **Your next Sundays** (Coming up, only when the reader has any): a quiet `--youbg` panel of up to three rows (`DateTile`, the jobs in words, the day), each picking that Sunday below; "and 4 more" picks the fourth.
- **Sunday strip**: one two-line chip a service day (small weekday over the day number, the month word over the first of each month, "You" or "Special" as a word under it). It is page-local because the kit's `Chip` is one line. The picked chip is filled; the strip scrolls inside itself with `edgeFade`, brings the picked chip into view, and arrow keys, Home and End move along it. The pick is `?date=`, read on the client from data already loaded, so changing it asks the server nothing.
- **The picked Sunday**: the day's name between "Previous Sunday" and "Next Sunday" icon buttons, the note, one status ("All filled", or dashed "2 needed"), then a "You" block (`--youbg`) with the reader's own jobs, then Traditional, Contemporary and Both services as 56px rows (`JobCell`, then the person as a `PersonLink` or the dashed "Needed"; the reader's own slot says a quiet "You" so the list stays complete), Standby and Learning as rows, and "Order of service" as the `FootLink`. The day swaps with a 160ms slide in the direction of travel, a fade under reduced motion.
- **See one person's Sundays**: a quiet button under the strip opens a `Sheet` "Whose Sundays?" (a search box over dense rows, the reader first). A pick shows that person's agenda in place of the day (`?view=person&who=`): date tile, the jobs in words, and the Sundays they are not on folded into one grey line ("Not on Dec 14 to Jan 4"). `?view=person` with nobody named starts on the reader. Nothing else about the person appears: `full-rota.ts` is still the one cut.

## Coordinator pages, quieter (2026-11-30)

Library audit 3, items 2, 7, 8, 9 (coordinator half), 15 and 16.

- **Training table:** each level is a quiet chip (`TrainingCell`: Trained, Learning, or a faint dash with the words kept for screen readers) and a chevron. Pressing it opens the same `EditCell` with `autosave` (2026-12-10: the pick saves at once, a toast says so with Undo that writes the old level back through the same `?/training` with `expected` the new one; only a refusal shows Save again and Use theirs) and folds back, with focus on the chip, once the pick is saved or undone. Writes are unchanged: `?/training`, `setTraining`, `expected`. On a phone a person's card holds the jobs two across (`.adm-levels`). The view switch (Table, Board), "Find someone" and, on the board, the job are one `ui/Toolbar` row; Courses is its own tab, not a third view (`?view=courses` still opens the grid by address). Table, Board and the board's job are picked from the address in the browser (`trainingView` in `src/lib/admin-views.ts`), so a switch draws at once with no request.
- **Schedule grid:** a Sunday's cell is the date, one status pill (N needed, or All filled) and one quiet line (Special, N confirmed, N not yet). Standby, learning, away and the note live in the opened Sunday. A needed job is one dashed outline with the word (`.adm-fill`); an optional Photo or Video "Add" is a quiet grey word (`.adm-opt`), never amber. The grid box fades its right edge while there is more to scroll (`edgeFade`, first column sticky) and shows the same worded "More columns" button as `DataTable`. From 720px a service switch (Both, Traditional, Contemporary; `?service=trad|cont` in the URL) in the toolbar's `trail` narrows the grid to one service's jobs plus Photo and Video, so one service fits a 1280 screen unscrolled; the row's "N needed" then counts that service's gaps. A phone row has no job columns, so the switch is not shown there.
- **Schedule grid, whole columns (2026-12-05):** the grid never cuts a header or a cell mid-word. When it is wider than its frame, `MoreColumns rail` gives the control its own space, a slim rail down the grid's right edge ("More columns" read downwards with a count of the columns out of sight; at the far end it reads "First columns" and goes back). Every column after the sticky first one takes one width, the box ends on a column edge and scrolling snaps to columns, so both edges are always clean and there is no fade. Other tables keep the head-row "More columns" for now; a grid of short cells that scrolls should take `rail`.
- **Needs you, the list's foot:** on desktop the list scrolls in itself, so while rows wait under it the foot is a whole bar, "6 more below", with the row above it faded out; it scrolls on by a screen and goes when the last row is in view. The list never ends on half a row with no cue.
- **No box that scrolls inside a card** and cuts a row in half: "Check supervision" shows three whole rows and "Show all N"; the person page's side column no longer sticks and scrolls.
- **Needs you** drops its count tiles from 1100px, where the three lane headers carry the counts; the tiles stay on narrower screens as the filter.
- **First week (as a coordinator)** is one card titled "Your first week" with a segmented meter and a row per job (number, title, note, one action), open on a first visit on a wide screen and folded to its header once a job is done and always on a phone ("Show steps"), the same fold as `team/FirstRunCard`. The Today page no longer wraps it in a second `Fold`.

## Fixed strips never cover content (2026-11-29)

A control strip at the bottom of a live page (`LiveDock`, tagged `data-strip`) is the LAST ROW of a frame, not an overlay. The page's content sits in a scroller above it inside `.frame` (This Sunday, `SundayBridge`) or `.oframe` (the order page in the list view and on a phone), whose height is what is left of the window under its top edge and above the tab bar (`fitFrame`, `src/lib/fit-frame.ts`). Off the air the wrappers are `display: contents`, so the page flows as before. The order page's desktop grid is its own console and already ends with the strip as a row. Nothing scrolls under the strip, so no tile's label bar is ever hidden behind it; `ui:align` checks it (`data-strip` against `data-bar`). Anything else fixed to the bottom (toasts, moments) stays above the strip through `--strip-clear`, which `LiveDock` sets from its own height.

The phone tab bar (`HubNav`) is sticky in the flow AFTER the page, not fixed over it, so a page's last item always ends above it (2026-12-01, checked at 390px in both themes and Large text). `AppShell` also sets `scroll-padding` on the document: a field or link that takes focus, or a `#target`, stops above the bar, the safe area and any live strip on a phone, and below the sticky rail from 1024px (WCAG 2.2, 2.4.11).

## Short pages fill the panel (2026-11-29)

A page whose cards end more than about 300px above the fold at 1440x900 is filled, not left as a strip of cards over a blank area: `page-col fill` (from 1024px the page is as tall as the panel) and its last row of cards takes the rest (`flex: 1 1 auto`, cards stretch). The practice page carries "Your rounds" (your own best per drill) and "How practice works" under the drills; a volunteer's own recap carries "Where next" (and "Recent thanks" when there are some) beside "What went well". Reading pages and forms are not stretched. A table with few rows is data, not dead space.

## Person peek (2026-12-02)

Who is on a job, shown where the job is named, without a list taking room: a small stack of avatars that opens a card. First use: the order page's "Show cues for" picker, where it replaced "(your job)" (the reader's own avatar carries that now).

- **One component, `ui/PersonPeek`** (`people`, `role`, `link?`). Built like `ui/Term`: one real `<button>` for the whole stack (so the target is the control height, 40px or 44px under `pointer: coarse`, however many faces) with a native popover (`popover="auto"`): a tap, a click, Enter or Space opens it, Esc or a tap elsewhere closes it, a resting mouse opens it after 350ms and the card stays while the mouse is on it. Its accessible name says the job and who ("Sound: Pat, Jordan", "Stream: you").
- **Faces**: 24px `Avatar`s overlapping by 6px with a 2px surface ring, at most three then "+N". The reader's own face gets a 2px `--acc` ring; an empty slot is a neutral "?" (never red) and reads "Someone needed".
- **The card**: up to 280px and inside the window at 320px, under the stack or above it when there is no room. The job as a small heading, then a 44px row per person: avatar, name ("You (Sam)" for the reader), and "Profile" to `/my/team?who=<rota name>` only when `link` is on, plus "People" (its name "open <name> in People") to `/admin/people/<rota name>` for a `rota.read` reader (`can(page.data.myRoles, ...)`, 2026-12-09), never on an empty slot or the reader's own row. The order page turns it on only with `team.directory` and never on the worship page.
- **Inside a `Segmented`** it goes in the `after` snippet: it sits above the option's radio, pressing it never picks the option, and arrow keys still move between options (Tab reaches the button). Not an overlay in the "One overlay at a time" sense: only the person opens it.
- **References**: GitHub's and Linear's assignee avatar stacks (faces beside the thing they own, a card on hover), Slack's profile peek (name first, then one way through to the full profile). Taken as patterns only.

## Person link and foot link (2026-12-03)

Names in lists read as people, not strings: first use, the Full rota (`/my/rota`).

- **`ui/PersonLink`**: the `Avatar` (the chosen face from `faces`, else the initial) then the rota name; the reader reads "Name (you)" in bold and links to their own details. It links to `/my/team?who=` only where the reader has `team.directory`; otherwise it is the same avatar and name with no link. Beside a `JobCell` it takes the rest of the row and shortens a long name, so job and person never wrap apart. 32px avatar in a row, 24px inline (Standby, Learning).
- **`JobCell href`**: the job's own cell is the link to its page (`/my/learn/paths?job=`, `guides.read`), never a second "About" link beside it.
- **`ui/FootLink`**: one onward link at a card's foot, after a hairline, pinned to the bottom so a row of cards lines up. For a card whose header already holds an action; "View all" stays the header `link`.
- **Past days**: a page that lists dates may offer "Coming up" and "Earlier" as a `Segmented` (`?when=past`, newest first). Past days say "You were on" and "Nobody" for an empty slot, and drop "needed" counts.

## Glossary terms (2026-12-02)

Words a new volunteer may not know ("gain", "DCA", "lower third") get a dotted underline the first time they appear in a body, and a tap shows what they mean. The words and meanings are content (the `glossary` document, `/admin/content/terms`, docs/REFERENCE.md "Glossary"); the look and the rules are here.

- **One component, `ui/Term`.** A real `<button>` styled as the word itself (inherits font and colour) with a 2px dotted underline in `--acc` and `cursor: help`; hover and the open state tint it `--accbg`; a 3px `--sky` focus ring. It opens a native popover (`popover="auto"`), so a tap, a click, Enter or Space opens it, Esc or a tap elsewhere closes it, only one is open at a time, and nothing clips it (top layer). A mouse resting on the word for 450ms opens it too (it closes when the mouse leaves unless focus is inside); a click then keeps it open. Inline words are exempt from the 44px target size (WCAG 2.5.8 inline exception); every control inside the card is 44px.
- **The card**: up to 320px wide and never wider than the window less 8px each side (so 304px at 320px wide), placed under the word, or above it when there is no room below, re-placed on scroll and resize. The term as a heading line, the one-sentence meaning, then "Tell me more" (a text button that swaps for the longer note and moves focus to it) when there is a note, and a foot with the link ("Read more" or the editor's words; another site says so to screen readers) and a quiet "All terms" (team only). `--sf` on `--ln` with `--e-3`, `--t-base` text, so both themes and Large text follow the tokens. Motion: a 4px rise and fade on `--dur-2`; under reduced motion a fade only. Hidden in print, and the underline goes.
- **First use only, never noise.** `markDoc` (`src/lib/glossary.ts`) walks a body in reading order and marks each term once: never inside headings, links, inline code, code blocks, expander titles or tickable steps (a step is one big checkbox label, and a second control may not sit inside a label). Longest phrase wins ("lower thirds" over "lower third"), whole words only, any case, a phrase still matches across a line break. `BlockBody` does it by itself from `page.data.terms`, so a reading page needs no code; previews and history pass `glossary={false}` (or `interactive={false}`). Plain strings use `TermText` (`markTexts` for several strings on one screen, so a term is still marked once).
- **Not an overlay** in the "One overlay at a time" sense: like `Tooltip` it is anchored to a word and only the person opens it, so it does not claim a place in `overlays`.
- **The A to Z list** (`academy/GlossaryList`, wave 2.8): "Find a word" narrows the list as you type (terms and their other names, in the browser; "No word matches" as a plain line). The letter jump is ONE scrolling row that sticks under the app header below 1024px (44px targets) and steps aside while the field has words in it. Letter headings are Figtree ("Type"). `#t-<id>` and `#letter-X` still land clear of the sticky row. Patterns: GetYourGuide's help index (a find field over plain rows), Apple Translate's light card (Mobbin).
- **References** (2026-12-02): Wikipedia's page previews (a card on hover, the first sentence, a link on), the definition popovers in Stripe's and MDN's docs (a dotted underline marks "there is a meaning here", not "this is a link"), Notion's link previews (one card, Esc closes). The local UI catalogue had no glossary cards; its text-highlighter popover (`interactive-text-highlighter-micro-interaction`) confirmed a small anchored card over running text. Our own: tap first (phone audience), no hover-only content, first use only so a page never turns into a field of underlines.

## Links to hub places (2026-12-03)

When a guide, lesson, news item, checklist note, path intro, First Sunday pack or help card names a screen of the hub ("the sound desk trainer", "Something's wrong", "the social desk"), the first mention links straight to it, so nobody has to search. The words in the content never change: the links are drawn at render time, like glossary terms.

- **One registry, `HUB_PLACES`** (`src/lib/hub-places.ts`): each place has an id, the words people write for it, its path and the capabilities that open it (the same check the page's own load makes). Words are specific on purpose ("sound desk trainer", "media library", "Report it"), never a common word ("checklist", "library", "practice") that would link sentences meaning something else. `exact: true` matches only the written capitals ("Something's wrong", not "I think something's wrong"). A straight apostrophe also matches a curly one. `hub-places.spec.ts` checks every path is a real route, every capability exists, leaders pages use their menu item's `cap`, no word belongs to two places and nothing sits behind a switch.
- **Never a link the reader cannot open.** `placesFor(page.data.myRoles, page.url.pathname)` keeps only places one of the reader's roles can open, and drops the page they are on. No roles (signed out) means no places. Places behind a switch (arrivals, forms in the app, team focus, the youth account) are not in the registry. Public pages render blocks through `InlineText`, never `BlockBody`, so they never get these links; a public page links to a public page only, by hand.
- **Same rules as the glossary, and a place wins.** `markLinks` walks the body in reading order and links each place once: never in headings, links, inline code, code blocks, expander titles or tickable steps. A place the body already links to by hand (anywhere, even in a heading or step) is not linked again. Places are found first and terms in what is left, so a place link wins over a glossary term on the same words and the term is marked at its next use. Plain strings (help cards) use `markLinkTexts` and `TermText`.
- **The look** is the body's own link (`.wb a`), so it reads as a link, not a definition. Editor previews and history pass `places={false}`.
- **Writing content**: name a screen the way the registry knows it and the link comes by itself. Write a Markdown link by hand only when the wording is unusual, and never put one inside a tickable step (write a short sentence after the steps instead). A new screen worth naming gets a line in `HUB_PLACES` and the spec stays green.

## Daily verse (2026-12-03)

One short Bible verse about serving, work, gifts and effort sits in the greeting band of My Sundays (`components/home/DailyVerse.svelte`), so the day starts with it without a card of its own.

- **Where:** in the module home's header (`HomeModules`), beside the hello from 1024px (the hello takes the rest, the verse up to 32rem, top-aligned, `--s-8` between) and under the hello's line on a phone. In the older home (team focus off) it is the `PageHeader` `below` snippet: inside the header, above the "New here?" tour strip.
- **Look:** a `figure` with a 3px `--sky` rule on the left, the words at `--t-base` in `--ink` (sans, like every signed-in screen), the reference in a `cite` at `--t-sm` semibold `--ink2`, with the list's translation after it (`verseCaption`: "Colossians 3:23-24, NIV"), and the credit line, when there is one, under it at `--t-sm` `--ink2`. No quote marks drawn, no icon, no card, no motion. Large text follows the tokens.
- **Which verse:** `verseFor(list, today)` (`src/lib/daily-verse.ts`): one a day in list order by days since 1 January 2026 on the church's date, the same verse for everyone, no jump at New Year.
- **Editable** at `/admin/content/verses` (`verses.edit`: coordinators, admins, editors), a `ListEditor` list like the glossary; `EditThis` ("Edit verses") sits under the verse for those who may edit it. The translation and its credit line are one setting for the whole list (`meta.version`, `meta.credit`; the editor's Translation and Credit line fields, and "Fill in the NIV credit line"). The built-in list is the Berean Standard Bible (public domain, no credit). A list marked NIV is refused without Biblica's notice, and a stored one that lost it is never shown (readers get the built-in list). NIV wording is pasted in the editor, never committed to the repo.
- **Fetched NIV** (`BIBLE_API_KEY` set, docs/REFERENCE.md "Daily verse"): the same figure with API.Bible's words and notice; the credit line ends "Text from API.Bible." with the name as an underlined link in the credit's colour. Nothing else changes.

## Faith on home (2026-12-05)

**Since 2026-12-06** the home shows one quiet row, not the card below: the Daily Office the clock is in, offered to everyone (no opt-in needed to be offered it), else "Today's reading". `FaithCard` and `PrayerBand` are kept but not drawn on home, and the Prayer page has no menu item (see "Home modules").

Public-domain reading and prayer, picked by the date, on home and two reading pages. Calm: no streak, no count, no "you missed", nothing red, no reminder.

- **Home card** (`FaithCard`, module `faith`, 7 columns from 1280px beside Pray now or "New since"; the whole row below that): a `Card` with the `faith` semantic (book, indigo, "Today's reading"), the season chip and the church-year line on its first row, a 3px edge in the identity colour of the office the clock is in, and an "Open" link. Up to three short pieces, each a `--t-sm` semibold `--ink2` subhead over `--t-base` text: the prayer (Matthew Henry one week, the collect of the week the next), the day's Spurgeon (Morning until 4 p.m. church time, Evening after) and the week's Shorter Catechism question with its answer. No Scripture words on the card: they live on the reading pages beside Biblica's notice. Foot links ("All of today's reading", "Pray Morning Prayer" for someone who opted in) are 40px, 44px on touch. Folded away during a live run and in a service for people on duty.
- **Reading page** (`/my/faith`): the same pieces in full as reading sections (see "Prayer reader"), plus M'Cheyne's chapters and the Heidelberg Lord's Day for people who chose them, the creed of the month, and "Your choices": three plain switches (a form, `Turn on` / `Turn off`), no counts.
- **Daily Office** (`/my/office?office=morning|noonday|evening|compline`): a full-screen reading view (fixed, `--z-popover`, over the frame) with the four offices as quiet tabs, the psalms from the BCP Psalter, the lessons in the NIV and the collect, set as "Prayer reader" describes. "Close" goes back where the person came from (see "Faith across the hub"). It is offered, never pushed.
- **Scripture** is `Passages`: the NIV words from the cache, Biblica's notice and "Text from API.Bible" under them; with nothing cached the reference stands with "Read it in your Bible." Never another translation.
- **Church year** (`src/lib/church-year.ts`): Easter by the computus, seasons and Sunday keys (`advent-2`, `lent-3`, `proper-12`) that name the collect. The seasonal look reads `SEASON_LOOK`.
- **Seasonal look** (`data-season` on a card, `--season-edge` in `src/app.css`): Advent indigo, Christmas cyan, Lent purple, Easter orange, from the accent tokens so both themes follow; ordinary time has no edge. It is a 3px edge on the home faith card only, always beside the church-year line (which names the season), never a state, no motion. The same `data-season` also sets `--season-ink` (eyebrows, rubrics) and `--season-mark` (rules, the tab and rail markers) for the reading pages; ordinary time falls back to `--ink2` and `--ln2`.

## Faith across the hub (2026-12-05)

Faith looks the same wherever it shows: one builder (`src/lib/faith/pray-now.ts`: `officeNow`, `prayNowView`, `seasonOf`, `sceneKey`) and three shared pieces in `components/faith/`.

- **`PrayerBand`** ("Pray now"): a square crop of the office's scene art (`OfficeScene tile`; the sun or moon sits near the middle of every scene, so a square keeps it) on the office's identity colour (`--office-bg`, `--office-ink`), the season chip, the office name, its hours and a "Pray now" pill (arrow only under 480px); `reading` adds one quiet line under a hairline. `slim` is one row (a 48px tile, no hours) for a room header or a dashboard side card. The sun rises once inside the tile; nothing moves under reduced motion. Hover and press tint the band toward its ink with `--dur-1`. 40px targets, 44px on touch.
- **`SeasonChip`**: the season word from `SEASON_NAME` beside its accent dot (`--season-mark` mixed toward the ink it sits on). `onOffice` on an identity colour, plain on a card. Used by the reader's band, `/my/faith`, the home card, Pray now and the room header. Never colour without the word.
- **`OfficeScene`**: the art, `small` for `/my/faith`, `tile` for the band.
- **Where it shows**: home (module `pray`, 5 columns beside Today's faith, the full width on a tablet; the classic home's side column), the `#devotions` room (a slim band under the header), the leaders' Today (a slim band at the foot of the side column, only for people who can enter the team area, since its link opens a team page; it reads the clock and the church year, no volunteer data, and writes nothing) and the booth TV (the season word and dot on the date's own line, so the one-screen layout gains no height; no office name there, because on the crew's screen it would read as the service being called).
- **Never nag**: Pray now draws only for someone who turned the Daily Office on, never on a duty morning or during a live run, with no streak, count or "not yet".
- **Navigation**: Prayer (`/my/faith`, the office in its `also`) is a Team item in the Talk group beside Chat, where `#devotions` lives: not the Academy (job training) and not Schedule (Sunday duties). Phones reach it from More. The office is a focused screen; its Close goes back where the person came from (`officeClose`: `?from=`, else the page before in this tab, else home).
- **Opening sentences in the rail**: Morning Prayer's seasonal headings fold under one "Other seasons" row (`foldSeasons`), today's season showing; the text, its anchors and its order are unchanged and every heading is still in the rail. A season's heading is never a step label in "Step by step" (`isSeasonHeading`).

## Prayer reader (2026-12-05)

The Daily Office and `/my/faith` are set like a well-made prayer book, in Geist only (never a serif). References: Headway's reader (quiet bar, one measure, the source at the foot), Co-Star (a tracked-caps eyebrow over a large light headline), Muse (a signature colophon), Grammarly and Microsoft Loop (an outline rail beside the text), YouTube's transcript chapters, Apple Books and Fable in the local catalogue, and the old prayer-book habits: rubrics in colour, indented second half-verses, speakers in the margin. The bolder second pass (2026-12-05) took its atmosphere from meditation apps on Mobbin: a full-width colour wash behind a centred session title (Headspace), a time-of-day tint under a large light title (5 Minute Journal's morning session), a date eyebrow over a dark, warm evening gradient (Open), and a short side note of what the session holds (stoic.'s "How to" panel). Patterns only, never one product's look.
The third pass (2026-12-05) took its structure from devotional apps (Play Store screenshots, seen by the coordinator): an identity colour per office with one key moment on a card in that colour, a segmented office switch, step tabs, an Aa text button and a drawn arc at the foot (Lectio 365); a crafted art object with seasonal variants (Hallow); full-bleed atmosphere behind the title and rounded cards (Calm, Abide). From the Details library, single details only: the one-time rise of a hero image on load (Paisana House, https://www.details.so/inspo/paisana-cwzhp5), a quiet chapter rail and a vertical guide beside long reading (LMI's Elimar timeline, https://www.details.so/inspo/lmigroupintl-87aslz) and a lone artwork leading the page with pill prev and next controls under it (Radical Face, https://www.details.so/inspo/radicalface-j52nbk). Patterns only; no art or words were copied.

- **Never change a word.** `src/lib/faith/liturgy.ts` sorts each line of a stored text at render time (pure, tested in `liturgy.spec.ts` with placeholder words): `rubric`, `speaker` (Officiant / People, V. / R.; the response is marked), `label`, `psalm` (number and Latin incipit), `section` (Hebrew letters, "Part I"), `title`, `cite`, `verse` (split at the `*`) and `para`. PDF hard wraps are joined only where a line clearly carries on (`continues`); short lines set on purpose stay lines. Anything it cannot place is a plain `para`, never dropped; `blockWords` gives the words back so the spec proves nothing is lost. Nothing is stored twice. `plainBlocks` is the prose version (prayers, Spurgeon, answers, creeds).
- **`LiturgyText`** draws the blocks: speaker names in tracked small caps (above the line on phones, hanging in a `--read-gutter` margin from 720px), responses semibold, "Amen." semibold, rubrics at `--t-rubric` (`--t-sm`, `--t-base` from 1280px), medium weight in `--ink2` (AA in both themes) beside a 2px `--season-mark` rule, verses as a hanging first half and a deeper-indented second half with the `*` in `--season-mark` (`aria-hidden`), psalm heads as a "Psalm" eyebrow, the number at `--t-2xl` and the incipit in tracked caps, citations small beside their text. The prayer is `--t-prayer`/`--lh-prayer`: `--t-read` on phones, 1.08 times it from 1024px and 1.2 times it from 1280px with 0.1 more line height, so Large and Compact scale it further. Blocks are `--prayer-gap` apart, verses and speaker lines `--prayer-gap-tight` (both step up at 1280px).
- **Tokens**: `--measure-read` (38rem, 42rem from 1280px), `--read-gutter` (7.5rem, the speaker margin), `--read-rail` (13rem, the rail and the Today column), `--t-prayer`, `--lh-prayer`, `--t-rubric`, `--prayer-gap`, `--prayer-gap-tight`, `--t-prayer-title` (the band title, up to 4.75rem from 1280px), `--season-ink`, `--season-mark`, `--season-tint` (the season's `--a-*bg`, `--sf2` in ordinary time). **Office scenes** (app.css): `data-scene` names the art (`morning`, `noon`, `evening`, `night`, each also `-advent`); its palette is `--sc-*` (the art's own colours, raw-ok), and the properties the SVG fills read, `--scene-sky`, `--scene-sky-low`, `--scene-sun`, `--scene-cloud`, `--scene-hill-1`, `--scene-hill-2`, `--scene-ground`, `--scene-tree`, are those mixed toward `--scene-night` by `--scene-shade` (0% light, 24% dark, in the theme block), so the dark theme retints the art; sun and moon never dim. `--office-bg` (the scene's ground) is the office's identity colour; `--office-ink` and `--office-ink2` are the words on it (AA on every ground, both themes). Noonday's ground is a deep teal, not the art's green: green is status only. `--dur-scene` (1400ms) is the sun's one-time rise.
- **Office** (`OfficeReader`): the bar holds the four offices as one segmented control (a pill track in `--sf2`, the current office on a thumb in its identity colour that glides with `slideThumb`, a static fill without script), one row of short names (Morning, Noon, Evening, Night) under 640px with an icon Close (`IconButton`, labelled); 40px items, 44px under `pointer: coarse`. The office opens under a full-width band: its drawn scene (`OfficeScene`), then on the identity colour "Daily Office" with the season as a word in an outlined chip (a dot of its accent beside it), the office name at `--t-prayer-title`, regular weight, and the hour it is offered from `hourWords` ("Midday, noon to 4 p.m.", the same `OFFICE_WINDOWS` table `officeAt` picks from, so the page can never print a window the clock did not use) with the day's label; from 1024px the band's words use the page's columns so the title sits over the text. Under the band a tools row: "Read through" or "Step by step" (`ui/Segmented`; "Scroll" and "Steps" under 480px so Aa stays on the row) and **Aa**, which opens the hub's own text size control (`TextSizeChoice`, the same cookie and `data-text`, never a second store) in a panel that expands in place. Reading through is the default. **Step by step** groups the parts at each landmark the office names (its headings and psalms, labels in the office's own words), then the psalms, the lessons and the collect: a quiet "Step 2 of 15 Confession of Sin" line, the step, then a progress line in the identity colour over Back and Next; the rail hides while stepping. The psalms, lessons and collect open under tracked heads in `--season-ink` with a `--season-mark` rule. **The collect** is the office's key moment: a rounded `--r-xl` panel on the identity colour, its words through a local `--ink` and `--ink2` so `LiturgyText` needs nothing new. **The foot** is a drawn arc in the identity colour with a sun at its height over the source. From 1024px a sticky **`ReadingRail`** ("In this office") sits left of the column; the part in view (measured on scroll) gets a `--season-mark` edge and `aria-current="location"`, links 32px (desktop only), 44px under `pointer: coarse`. From 1280px a sticky **Today** column on the right lists season (swatch and word), the day, the hour, the psalms appointed (read from the blocks), the lessons' references and the collect's title as a link: facts from the day's data, never new words.
- **`/my/faith`** (`FaithPage`): under the header a rounded `--r-xl` band on the identity colour of the office the church clock is in (`FaithHome.hour`, set whether or not the person opted into the office): the smaller scene (`OfficeScene small`), then the date as a tracked eyebrow, the church-year line at `--t-prayer-title`, and the season with its dot when it differs from that line. The prayer sits on an identity panel like the office's collect; every other reading is a rounded card (`--sf`, a `--ln` hairline) under a ruled eyebrow in `--season-ink`; catechism questions read "Question N" over the question at `--t-xl`; one `--measure-read` column, and from 1280px a side column (up to 18rem) with a Today note (season, day, date, "Pray <office>" for people who opted in) over the "On this page" rail.
- **Scene art** (`OfficeScene`, `components/faith/scenes/`): original flat-painted scenes from the craft-studio session (2026-12-05; source and generator in `crestview-church/Media/prayer-art/`, beside this repo: `morning`, `noon`, `evening`, `night` and their `-advent` variants, no people, text or symbols), inlined as Svelte components so the fills read the `--scene-*` tokens (each file's hex is only a fallback; ids are prefixed per scene). `sceneKey(office, look)` picks the file, the Advent variant while `SEASON_LOOK` is `advent`; an office with no art draws a plain horizon, two hills and a sun on the same properties. Decorative (`aria-hidden`): the band's heading names the office. The scene is `clamp(9.5rem, 30vw, 30rem)` tall (`small`: `clamp(7rem, 22vw, 15rem)`), near the art's 3:1 at every width, so the slice crop keeps the sun or moon (drawn between x 600 and 650) and the horizon on a phone. To change the art, regenerate the SVGs there and rebuild the components.
- **Motion**: the sheet rises `--s-2` and fades in over `--dur-3` when an office opens; the scene's sun or moon rises once over `--dur-scene` (transform and opacity, never a loop, no twinkling); the office switch's thumb glides; anchor jumps glide. Reduced motion: the sun is simply there, the sheet fades, jumps are plain; nothing shifts layout. No GSAP.
- **Season**: a quiet accent only, always beside the season's name as a word, never red or green and never a state.

## Insights (2026-12-09)

`/my/insights` (references: AllTrails' year view, a month-initial bar axis over stat tiles; Instagram Insights, labelled horizontal bars with the number at the end; Open's lifetime summary and milestones; all on Mobbin). A `PageHeader`, then two headed bands, "You" and "The team", each a `.dash` that opens with a `KpiStrip`. You: "Your Sundays by month" (`BarChart` split by job colour, "Still ahead" hatched, key with numbers, `s-8`), "Jobs and services" and "Trained per job" as `ProgressBar` rows with the count in words, "Your training" as `ProgressBar` rows (a Trained job is full and says "Trained"), "Reading and courses" as three readouts, "Milestones" as a `Ring` towards 100 beside dated sentences (dates, never days to go), "Often beside you" as first-name pills. The team: a sentence saying nobody is named, "The next eight weeks" (`BarChart` filled with open hatched amber, never red), "Trained per job", and "This year together" (one sentence plus readouts; a zero count is left out). Phone first: one column, cards in DOM order; `m-6` pairs from 640px; 12 columns from 1280px.

## Your story (2026-12-05)

`/my/story`: "Your month" and "Your year" as a page of your own numbers (`StoryRecap`). A `PageHeader`, month and year as `ui/Tabs` (`?range=`), one `year` Card titled with the month or year, whose body is a few sentences at `--t-read`/`--lh-read` (so Large text enlarges them), and a three-tile `Bento` (Served, Still ahead, Jobs). Calm: no ranking, no streak, no other person, nothing red, an empty month is said kindly and points at the year. Linked from "Your year" on My Sundays.

## Document library

- **Grid** (`components/library/Browse`): Academy header (the count, "34 documents", is its status), then ONE `FilterBar` row (the Guides or Documents switch, the search box with only an icon button, and the Kind, Room, Job and Status dropdowns; see "One-row toolbar"), then `auto-fill` cards of 18rem. The first row of cards starts above 400px at 1440x900: kind tile, title, room and date, summary or marked search snippet, status lamp with word, "Linked to".
- **Status** (`LibraryStatus`): Current (blue tick), Superseded (amber arrows), Historical (grey clock). Never red or green. Old documents sort after current ones, sit on a tinted card and open under a warning with the replacement link.
- **Kinds on the Library page** (2026-12-05 polish): from 1024px a kind of six documents or fewer opens by itself (a fold of one only hid it), and from 1280px the kinds sit two across, each as tall as what it holds. A row's right-click menu adds "Show only <kind>" (`DocRows menu`, `ListRow menu`).
- **Item page** (`Document`): about, links, file, text. From 1280px the file stands beside the rest; with no file the text takes the wide column at the reading size (`--t-read`, `--measure-read`) with About and Linked to beside it. PDFs open in the browser viewer from 700px (a button on phones); pictures zoom; other types download.
- Search words are marked with `Snippet` (text pieces, never `{@html}`).
- **On a phone** (2026-12-03, wave 2.8; patterns from Slack's Files, Lightyear's Documents and statement viewer, Rover's docked Download, on Mobbin): the filters are one "Filters" chip that opens the sheet (`FilterBar trigger="chip"`; kinds carry counts), each kind is a 56px row with its icon tile and count, search results are compact rows (`DocCard row`: tile, title, two lines of marked words, the status only when it is not current), and "Record of changes" is a quiet link at the foot. A row only leaders may open says "Leaders only" with a lock (`DocRows`; nobody else ever receives such a row). The item page's order is the file, About, Text, Linked to (from 1280px the grid places them as before), and under 1024px the one thing to do is docked in an `ActionBar`: "Open the file" (PDF, text, picture: the system viewer, never a drawn one), "Download" (other types) or the official link when we hold no file. `DocViewer docked` drops its own phone button.

## Search (palette and results)

- The palette is a full-height sheet under 1024px (it follows the visual viewport, so the keyboard never covers results) and a panel as tall as its content above. Rows 56px or more.
- One list component (`search/Results.svelte`): direct answer, answer card, then groups with a count, each row an `IconTile` from `find-<kind>` in `semantics.ts`, the hit words in `<mark>` by offset, job chips in the job colour with icon and word. One row per group is in the Tab order; arrows move through all.
- `/search` (2026-12-05 polish): from 1024px the filters are a sticky rail beside the results (`search/FacetRail.svelte`: Kind with icons and counts, then Job, Room, Status, the chosen one tinted, "Clear filters"), the same plain links as the phone's one chip row and Filters sheet, which stay under 1024px. Results are ONE column of headed group cards (hairline between rows), each group its best 4 with "See all n" to narrow to that kind (`Results limit`); a kind chosen shows all of it. The header's status says "73 results". A row's place ("where") and its chips share one quiet line. Down arrow in the field goes to the first result. Right-click a result: open, new tab, copy link, "Show only <kind>" (`Results rowmenu`, through `optionalMenu`, so the palette's rows keep the hub's link menu). Empty page: "Type a word or two", five starter searches as pills (symptoms and jobs, never a person), the `TryNext` card, then the chat filter tip. Nothing found: the empty state over the `TryNext` card (one card of rows, icon tile, a line under each saying what is behind it). The palette's key legend is key caps (`kbd`) then the word.
- A help card leads with "Walk me through it" (solid) under its title: see "Guided fixes".
- A followed result is scrolled to and lit (`.cv-landed`, `search/Landed.svelte`); no animation under reduced motion. Docs: `docs/SEARCH.md`.
- **Answer** (`search/AnswerCard.svelte`, 2026-12-02): one card, "Answer" with the search icon over an accent left edge, then the direct answer, short headed sections (`h3`), bullets and tickable numbered steps with bold key terms (drawn by `answer-text.ts`, never `{@html}`), each line with round numbered guide citations, a linked chip with the site's name for a web page (`answer-web`, opens in a new tab) or a "General knowledge" mark (`answer-general`), then the guide source list, "From the web" page links, "People also ask" suggestion chips (`answer-next`) and "Written by a computer from the guides and the web. Check them if it matters." Waiting is a plain line ("Reading the guides for ..."), never a shimmer. It leads the page for a question and sits directly under the help card for a symptom (`Results` `lead`). With results on screen, no answer is one quiet line with no card chrome. `compact` is the palette version. Nothing found pairs the empty state with `search/TryNext.svelte` rows (icons from `semantics.ts`), never a dead end.
- **Answer, round two** (2026-12-02; patterns from Perplexity's follow-up field under an answer and Sana's source list, and the usual docs "Was this helpful?" row): sentences settle in one at a time as they stream (a short rise, a fade only under reduced motion, `DUR` and `rise` from `motion.ts`), with "Still writing..." under them until the end. Two or more sentences are numbered steps, each number a 44px round tick button (`aria-pressed`, "Step 2 done"; ticks are memory only). Under the steps: "From 3 guides" (a quiet `details` that opens the source list), then "Did this help?" with Yes and Not really (`answer-yes`, `answer-no`; thumbs icons in `icon-paths.ts`), which turn into a thank-you line; Not really offers "Tell the coordinators" (`answer-tell`). "Send to a teammate" (`answer-share`, Web Share, else copy the `/search?q=` link) sits beside the heading, not in the palette. "Ask a follow-up" is a labelled field with an Ask button under the answer; follow-ups stack under a hairline, the question in bold, two at most, then "For something new, start a new search". No answer reads "Nothing in the guides answers that yet" with the tell button; offline, a saved copy says "Saved on this device on <day>" (`answer-saved`) and offers no follow-up. Never a spinner, a typing cursor or a shimmer.
- **Before typing** (2026-12-02, `docs/SEARCH.md` "Suggestions before typing"): the suggested rows lead as one `Results` group headed "For today" or "Suggested", then "Try asking" (`find-ask`): pill buttons with the question icon that fill the box (buttons, not filter chips: they do something, so no pressed state), then Recent pages and the other start groups. Patterns from Perplexity's suggested questions under its box, a dark command palette's recent queries (UI catalogue) and Pinterest's empty search (Mobbin); none copied.
- **Phones and finding your way back** (2026-12-03, wave 2.8; patterns from Messenger's "Ask" chip beside plain results, Expensify's recent searches and Replit's hand-off row, on Mobbin): "Recent answers" follows "Try asking" before typing: up to three kept answers (the answer icon, the question, "Saved Tue"); a tap fills the box and shows the kept copy without asking again. Never on a shared computer. The answer's head reads "Answer from 3 guides" once the sources are known. With answers switched on, a result list that was not answered ends in "Ask the hub: <your words>", a second choice and never automatic; with answers off the row is not drawn. A chosen result remembers its words (`lastQuery`, memory only), so a guide's Search and "Back to search" reopen the same results. `/search` on a phone has ONE chip row (kinds with counts, ending in "Filters", which opens a sheet with Job, Room and Status) and the keyboard's search key in place of the button. The key legend shows from 1024px only.
- **Speak a search** (`search/VoiceButton.svelte`, icon `search-voice`): a round mic at the trailing end of the palette's pill box (beside the button on `/search`), 40px, 44px on touch. Listening: the accent ring and fill plus the word "Listening", the mic's ring pulsing (a live thing); `prefers-reduced-motion` and calm mode drop the pulse. Hidden unless the switch is on and the browser can listen.

## Assigned learning (2026-12-04)

**Assign on a course or a guide (2026-12-09).** For `learning.assign`, a course page's header and a guide's tools (the folded header row and the aside card) carry "Assign", a link to `/admin/training/assigned?give=<kind>:<ref>` (`assignHref`, read back by `giveParam` in the page, never the load) that opens "Give learning" on that thing. Nothing is given until the leader picks people and presses Give. A course lesson has none (it is given through its course). The same board and form also sit in the Academy's Team training.

**Table (2026-12-05).** `/admin/training/assigned` is one `DataTable` (person, what was given, kind, where it is in words such as "Started, 1 of 2 lessons", given by and day, the date in calm words, End) with chips All, Open, Done and Past the date, a find field and a kind select. "Give learning" is the header's one button and opens the give form in a `Sheet`; the form no longer sits beside the list. An End button's name starts with its visible word ("End: Sound desk basics for Sam").

docs/REFERENCE.md "Assigned learning". Two surfaces, one vocabulary.

- **Leaders' page** (`/admin/training/assigned`): a 12-column `.dash` with two headed `Card`s. "Give something" (5 columns): kind chips (`ChipRow`), a `Field` select for the thing, a find box and a checkbox list of people (scrolls inside its own box, never the page), an optional date and note with the calm counter. "Who has what" (7): filter chips with counts, one row per person with a neutral `StatusChip` and their items under their name, each with a quiet "Take off". One column below 1024px, every control 40px (44px coarse).
- **Volunteer card** ("Assigned to you", Academy home, beside the lead from 1280px, its figure "3 to do" or "All done"): a flush `Card` of rows. Each row (2026-12-05): the kind's `IconTile`, the title as the link with the whole row as its target, one muted line of kind, progress and date, the leader's note under a left rule, and the state as a `Badge` at the right (Assigned neutral, Started info, Done ok: always the word). Only a link gets a button (Mark done, then Not done after all).
- **Words**: Not started, Started, Done; Nothing assigned, Assigned, All done, Past the date. No red, amber, countdown or "overdue"; the date is "By 14 Dec", and after it "Past the date (14 Dec)" in the same neutral ink. A done item never reads as past. Pictured by a word beside the chip, never colour alone.
- **Patterns used**: the hub's own, so it reads as part of it: the Academy home's card-of-rows rhythm (`docs/ACADEMY-PLAN.md`, whose Brilliant, Mimo and MasterClass picks already cover "one recommended thing, then a list"), a roster list with one state chip per person and their items under them, and filter chips with counts ("Chips and filters"). Mobbin picks (2026-12-04, patterns only): incident.io "My tasks" (a plain list, title with a muted line under it, a quiet Due column and a neutral status chip), Square "Team members" and Canva "People" (one row per person, name left, one status chip right), Canva "Assign course" (assigning as a clear button beside the course, reporting as its own view), Magnific course page (done and not-done marks with the length beside each item), Airtable project tracker (progress and assignees side by side). Not used: Duolingo-style streaks or colour pressure, any due-date warning colour.

## Practice drills (2026-11-29)

- **Never nagged.** Practice is opt in. No notification, queue row, daily goal, streak or "not yet" line may mention it, and its XP sources stay out of the unpaid list.
- **Drill card** (`PracticeGrid`): job hue as a top edge and icon tile, title, job, the one skill, then a foot line with a word state (Have a go, Tried, Passed) and your own best and last. Equal heights; the cards never leave one alone (six make two rows of three, seven three over two over two, then four over three, eight two across, then four over four, fourteen two across, then four across with two on the last row, by container width; `drillColumns` never leaves one card alone). A drill played somewhere else names its `href` (`drillHref`): Find the control opens the sound desk trainer's Check yourself.
- **Practice page** (`PracticeHub`, polish 2026-12-05): the practice screens (the trainers) first, then one shelf per job area (`src/lib/practice/shelves.ts`: Sound, Slides, Stream and camera, Photo and video, For every job; every drill on exactly one shelf, `shelves.spec.ts`), each an h2 with the area's icon tile and "N drills" over a `PracticeGrid` (only the first shelf carries the `drills` and `drill` tour keys). Beside them from 1024px, sticky, a rail: "Your rounds" lists only the drills you have played (a bar of your best, the number, Passed or Tried, and "N rounds played in all. Only you see these."), never a "not tried yet" list; then "How practice works". References: Brilliant's practice shelves by topic, Duolingo's practice hub, Khan Academy's skill list with your own mastery beside it.
- **Drill frame** (`DrillFrame`): one playing card with Play | Learn in its header (its title says the mode: "One round", "Your round" on the result, "Learn it, no clock, no score"), beside a rail of "How it works" (with the words version), "Your rounds" and any guide. One column on a phone, the play surface first. The result replaces the play surface: a ring with the number and "out of 100", a calm title (Clean run, Nicely done, Warmed up), one line, a pill with your own best ("Your best so far." with a medal, or "Your best is N. Round N."), the XP chip, "Go again" and "All drills". Never red, never "failed".
- **Pick one** (`PickDrill`: Shoot or skip, Recap clip, On air?, Fix or flag; 2026-12-01): the StreamCheck card (prompt, a thin `SegMeter` "This round, n of 5 questions" on top, options as numbered cards, the why once found, Next), plus a drawn frame (`ShotArt`: generic figures, its words as `aria-label`) above the options or inside picture options, and for On air? a large tally block (`StatusLamp` Live, Next or Off with "Your camera is live" beside it: Live and Next are real status, so red and green are allowed there and only there). Fix or flag keeps its four choices in one column, always in the same order. **Trace the signal** is a Pick-one drill too, its questions built from the live booth map when the page opens (names of boxes only, no picture); with no map it shows an empty state that says a leader draws one under Gear. On the Practice page the drills sit on shelves (below).
- **Dim room** (`DimRoom`): a drawn viewfinder that follows the three settings live (brightness, motion blur, grain, a soft back row), beside three rows of minus and plus buttons with the value and what a change costs; "Take the shot" lists the checks in words with an icon, never red.
- **Fix the cut** (`FixTheCut`): the brief and length, then a drawn timeline of clip buttons sized by seconds with a thumbnail and an audio chip under each (a list of clip rows on a phone), then "The clips in words", which are buttons too. Missing captions show only in the words, so the drawing never gives the answer away.
- **Controls:** everything by touch, mouse and keyboard; drag always has buttons beside it. Drawings are SVG or plain HTML with state in words; no GSAP, no canvas, no new dependency. The drawn desk is generic, not a copy of any product.
- **Thanks** use the heart tile and the orchid game hue beside the reason's icon and words. The thanks sheet pins Send thanks and Cancel in the sheet footer (the submit uses `form=`), shows the reasons two across from about 340px (one column in Large text), and shows a grey example per reason in the note box, never prefilled. The live report's "Thank the team" is a link to the recap, never a sheet over a sheet. The moment is the same corner card shape as the earned moment and shows after it, never with it.
- **Recap** is a board: who served, checklists, faults, the run, thanks, then the words beside "Share it". "No reply" is neutral.
- **Thanks list** (`thanks/ThanksList`, wave 2.3): a row is the leader's words (two lines, then "Read more" in place, `ui/Clamp`) and one 13px line under them, "From Pat, Dec 3". The receiver's list says once above it "Only you and the leaders see your thanks."; empty reads "Nothing yet." (`EmptyState variant="line"`). No counts and no share: the recap's "Thanks for you" and "Recent thanks" cards lose their count figure. The leader's Archive button stays (`canArchive`).

## Sound desk trainer (2026-11-30)

`desk/DeskExplore` on `/my/learn/desk` (docs/REFERENCE.md "Sound desk trainer"). Nathan liked pointing at the real controls, not a glossy poster with generic tips, so the page is one real-looking picture with one thing lit.

- **Picture:** one render at a time in a rounded well. The light theme shows the light-backdrop twin where a view has one and the dark theme the studio picture, through the shared theme switch (never a bare `prefers-color-scheme`); the close-ups have only the studio picture. "Booth lights" (a pill over the picture's corner, `aria-pressed`, shown only where a booth twin exists, so it never moves the page) swaps in the dim-room picture, as the desk looks on a Sunday. The dim is `--desk-dim`, lighter over the light backdrop. The current control wears a ring (2px white halo, 3px `--acc`) and everything else is dimmed by the ring's own wide shadow; a short name tag sits above it (below it near the top edge; near a side it hangs from the ring's edge towards the middle so a long name never clips). Ring and tag glide on `--dur-swap`; a new view fades in with CSS. Reduced motion: no glide, no fade. Positions come from the control map's fractional boxes, as percentages, so they stay right at any size.
- **Views:** `Segmented` (Seat, Above, Knobs, Faders, Back). The desk opens on the seat view (or the first view that shows a `?c=` control). Picking a control the current view cannot show switches to its best view; switching view by hand never switches back, and says "<control> is not in this view" with a button to the view that shows it. On a phone (under 700px) each control opens in its best view, because the whole desk is too small to read there.
- **Taps:** a tap on the picture picks the nearest control, each with at least a 44px hit area round its centre (`pickAt`). Faint dots mark the controls in view from about 600px; the list is the keyboard and screen-reader path, so the picture itself takes no focus.
- **View bar** (polish 2026-12-05): the view switch and "Rotate in 3D" share one row over the picture; under 640px the five views take the whole row (each option shares it, so all five fit at 320px) and Rotate in 3D sits under them.
- **Details:** a step row first ("1 of 29", a thin progress track, Previous and Next as `IconButton`s), the name as h2, then What it does, On a Sunday and Careful (amber wash with a lock icon, never red). From 1024px the card is sticky beside the picture, so the words stay in view while you work down the list. On a phone the one `ActionBar` docks Previous and Next with "1 of 29: <next> is next" above them (`desktop="hide"`). A polite live line reads the name and what it does when the control changes. References for this pass: Brilliant's one-step lesson card, a step list with a thin progress track (Stripe and Square onboarding on Mobbin) and the UI library's Fey detail pane.
- **Signal line:** seven labelled steps (Mic, Gain, EQ, Fader, Main, Room, Stream); the current step is the accent pip with an arrow, bold word and `aria-current="step"`. Gate, compressor and low cut sit at EQ. A control off the line says so in words and marks nothing. Each step is as wide as its word (never broken mid-word); the line scrolls sideways only if Large text cannot fit it.
- **List:** real buttons grouped by where they sit on the desk (`DESK_AREAS`), each area a native `<details>` fold (2026-12-01): a 44px summary row with a chevron, the area name and a count, and a "Picked" chip on the area holding the current control. Picking a control anywhere (picture, Previous and Next, keys, `?c=`) opens its area; on a phone only that area starts open, from 1100px all four do. `aria-current` on the picked one; arrows, Home and End move and pick while focus is on a control, and keep their own meaning on a summary row. From 1024px the page is two columns: picture, signal line and then the whole list (no inner scroll; two columns of areas once the list is 36rem wide) on the left, the sticky details on the right. Below, picture, signal line, details, list.
- **Modes:** `TrainerModes` (`ui/Tabs`, Explore, Try it and Check yourself; "Trainers") under the header; the choice lives in `?mode=try` or `?mode=check` through `replaceState`, so the pictures are not fetched again. Never a sixth Academy tab.
- **Check yourself** (`DeskCheck`, the "Find the control" drill): the prompt card ("3 of 6", the situation as h2, "Which control do you reach for?"), the picture, the answer card, and the list of every control (the keyboard and screen-reader path, a complete alternative). One pick a prompt; then the list's buttons rest, the right control is ringed on the picture and marked "This one" in the list, the pick that was not it gets a dashed white circle and "Your pick", and the answer card says "Found it" or "It is <control>", the calm line (what the picked control does, in the Explore words, then where to look) and the why, with Next. Focus moves to the answer, then back to the next prompt. Phone: prompt, picture, answer, list; from 1024px the picture sits on the left at the window's height with the prompt and the answer stacked beside it, so the ring and Next are in view together, and the list of every control runs under them across the width in as many columns as fit (no scroll box). The end: "<n> of 6 found first time", the ones worth another look as links into Explore at that control, the XP chip, Go again and All drills. No clock, no streak, no red, no score worded as a loss.
- **Frames:** on a phone a whole view is too small for a fingertip, so a prompt is asked on a crop of its best view round a small family of controls (`FIND_FRAMES`, `cropFor`): preamp, EQ and sends, top of the strip, faders and layers, screen and scenes, the right-hand faders, the back's rows and its sockets. Every control of a frame keeps a 44px hit area of its own at 358px wide (a spec checks it); crowded families were split until they did. Only the frame's controls take taps (white dots mark them); a tap on nothing says so calmly. A new frame fades in over the dark well; nothing moves under reduced motion.
- **Try it** (`DeskTry`, `TryGain`, `TryEq`, `TryFader`): three headed `Card`s in signal order (gain, EQ, fader), each with "See it on the desk" to that control in Explore. One column on a phone; gain and fader side by side with the EQ under them from 760px; three columns (1 : 1.6 : 1) from 1280px. Header icon and hue come from `semantics.ts` (`desk-gain`, `desk-eq`, `desk-fader`, the Sound job hue).
- **`DeskSlider`:** the one practice control, over a list of stops: `kind` knob (a 270 degree arc, drag up and down), fader (a tall slot with labelled marks, unity among them) or line. It is `role="slider"` with `aria-valuetext` in words (`spoken` can say more than the visible value, such as "+34 dB, Healthy"); arrows move a stop, Page Up and Down move `big` stops, Home and End go to the ends; a tap on the track jumps there; circled minus and plus `IconButton`s beside it mean nothing needs a drag (WCAG 2.5.7). Thumb, fill and knob glide on `--dur-swap`, never while dragging, and not at all under reduced motion. Gain and fader also take a typed value.
- **Meter and curve:** the meter's state is a word with an icon beside the colour: Too quiet (grey, info), Healthy (accent, check), Too hot or Clipping (amber `--warn`, alert); never red or green. The healthy zone is a dashed accent band, the top light turns amber when clipping. The EQ plot is a well with a 0 dB line, dB and frequency grid, numbered band dots (the picked one filled) and plain words under it; its text version is the numbered list of what each band does. On a narrow card the in-between labels drop out so words never collide.
- **Don't:** time or count down Check yourself, show anyone else's rounds, or colour a pick red; copy the maker's panel artwork, words or lesson order into the page; colour a control's state red or green; put the renders in `static/`; add sound to Try it without its own decision (a short original tone through the Web Audio API is the noted follow-up).

## Desk trainer, 3D view (2026-11-30)

"Rotate in 3D" on the sound desk trainer (docs/REFERENCE.md "Sound desk trainer", "The 3D view"). The pictures stay the default and the fallback; the 3D view is the same lesson on a model you can turn.

- **Loading:** a pill button above the view switch ("Rotate in 3D", `aria-pressed`; "Back to pictures" when on). Only the press loads anything: `Desk3D.svelte` (about 6 KB) by dynamic import, which checks the device first, then fetches the sidecar and the gzipped model and, in parallel, `desk3d-scene.ts` with three.js (about 157 KB gzipped, its own chunk, used by no other route). A status line counts the download while the canvas waits.
- **Fallbacks:** no WebGL, Data saver on, under 2 GB of memory, no gzip unpacking (`DecompressionStream`), no model for this version, or a failed load: the pictures come back with one plain sentence above them saying why (`FALLBACK_WORDS`). Never a blank canvas.
- **Frame:** the same rounded well and aspect as the pictures (3:2). The current control keeps the picture view's language: the same ring (2px white halo, 3px `--acc`, the wide `--desk-dim` shadow) and name tag, drawn over the canvas from the control's projected box, plus a soft blue emissive lift on the control itself. Never colour alone: the tag names it. No glide on the ring here, because it follows the camera every frame.
- **Lighting (Nathan, 2026-11-30: a real desk in a real room, every button and knob easy to make out):** the desk sits on a wooden table (grain drawn once on a canvas, no download) in a plain room with a floor, walls and ceiling. A ceiling spot casts soft shadows, a window fill from the left and a cool rim from behind give black knobs and buttons their edges, and three's RoomEnvironment gives the reflections; AgX tone mapping. The shell surfaces (panel, body, cheeks, strips, bezel) are set to charcoal in the viewer (`SHELL`), because the model keeps the mid-grey values the Cycles renders were lit for. Dark theme: an evening room with warm light; light theme: a daylight room. The desk is lit about the same in both, through the shared theme switch (`data-theme`, else the device), followed live. Shadows are worked out only when a knob or fader moves, never while the camera turns. The ring hides for a control facing away (seen from behind), and the dim round it is lighter than on the pictures.
- **Moving round:** drag to turn (damped), pinch or wheel to zoom, two fingers to pan; never under the desk (the camera stays at or above the turning point), zoom between 0.22 and 2.4 m, the turning point kept on the desk. Views: `Segmented` with the picture view's five (Seat, Above, Knobs, Faders, Back), and a smooth move round the desk (450 to 900 ms by distance), instant under reduced motion; turning by hand clears the picked view.
- **Without dragging (WCAG 2.5.7):** Turn left, Turn right, Tilt up, Tilt down, Zoom in, Zoom out and Reset, each a 44px labelled button with an icon (one row on a desk, three across on a phone). The canvas takes focus with a visible 3px ring; arrows turn and tilt, plus and minus zoom, Home resets. The control list stays the keyboard and screen-reader path for the controls themselves.
- **Taps:** a tap (not a drag) picks: a hit on a control's own mesh wins, else the nearest trainer control within 44px on screen that is not hidden behind the desk (`pick3d`, sharing `pickAt` with the pictures). A tap never moves the camera; picking from the list or Next moves to the control's best view only when it cannot be seen.
- **Text alternative:** the canvas is labelled with the lit control, which side of the desk the camera faces and the keys; a polite line repeats the facing side and whether the control is in view.
- **Moving controls (a visual aid only):** when the current control is a knob or a fader, a row under the buttons: a down or left button, a readout that is a `role="slider"` (arrows, Page Up and Down, Home and End; "66% of the way up", "30 degrees left") with a thin `--acc` bar, and an up or right button. Dragging the lit knob or fader on the canvas moves it too. No sound, nothing saved, nothing scored. `values` and `onvalue` are the props for Try it to drive the same parts.
- **Drawing:** on demand only (no frame when nothing moves), paused off screen and in a hidden tab, pixel ratio at most 2, everything freed on leave (geometry, textures, environment, renderer and its context).
- **Don't:** load three.js anywhere but this view; add post-processing or helper libraries; show a canvas before the model is ready; colour a control's state red or green; let a tap turn the desk.

## Panel trainers (2026-12-06)

`components/panels` on `/my/learn/panels/[id]` (docs/REFERENCE.md "Panel trainers"). The desk trainer's lesson for any unit with buttons, drawn from data.

- **The face:** one dark console face (`--face`, `--faceink`, `--side-line`), the shapes in SVG underneath and a real button on top of each control. Every word on it is real text at `--t-xs`, so a label never shrinks with the drawing. Below its smallest size (0.64 px a unit on touch, 0.556 with a mouse, so it fits a laptop window) the face scrolls sideways inside its own box, never the page; the list under it is the complete alternative.
- **Hit areas:** a control's box is its hit area and is never under 44px at the smallest touch drawing, 40px with a mouse (a spec holds every panel to both). Neighbours never overlap.
- **State has a word:** selected is a filled well and a ring, "This one" and "Your pick" are words in the list; the drawing's ring is a second cue only. Nothing is red or green.
- **Groups:** a select ("Show"), never chips; it dims the drawing outside the group and narrows the list. Each group has a thin frame and a quiet caption on the face.
- **Words:** three short parts, "What it does", "On a Sunday", "When it looks wrong", in a card beside the face from 1024px and below it on a phone, announced politely when a control changes. Until a leader ticks the panel's mark, the header chip and one line in the card say "Being checked".
- **3D:** the same face as a body with a thin frame per group and solid caps, in the face and ink tokens, lit softly. The canvas is a pointer shortcut and takes the arrow keys and Home; the turn buttons (Turn left, Turn right, Tilt up, Tilt down, Back to the front) do everything it does (WCAG 2.2, 2.5.7). Reduced motion jumps, nothing auto-rotates; drawn only on demand and freed on leave.
- **Find it:** the desk's Check yourself layout (prompt, drawing, list, answer card), one pick each, calm lines, a round of six, no clock.
- **Don't:** a pill strip for groups, a label drawn inside the SVG at a scaled size, a second 3D library, red or green for a control's state, the maker's artwork or text.

## Slides trainer (2026-11-30)

`slides/SlidesExplore`, `slides/SlidesFollow` and `slides/SlidesScreen` on `/my/learn/slides` (docs/REFERENCE.md "Slides trainer"). A practice slides computer for distance training, drawn with our own components: it keeps the regions a volunteer meets on a Sunday and teaches the Sunday task, never the vendor's screens.

- **Screen:** one rounded `--sf2` panel with "Practice version, not the real app" across the top. Slides, Next up and Live are console faces (`--face`, `--faceink`, 16:9). Regions sit by the panel's own width (container queries, not the viewport): one column on a phone (Live and Next up, the actions, the slides, the playlist); from 700px (polish 2026-12-05) the playlist on the left and, beside it, Next up and Live side by side, the four actions in one row under them, then the item's slides, so the Live screen leads and the next press sits right under it (the old three-column layout left a tall empty middle when an item had one slide). References for this pass: ProPresenter-style operator layout as the shape, Linear's focused work pane and a playback control row (Spotify on Mobbin) for one row of large actions. The live slide and playlist item carry a "Live" tag with the live icon, never colour alone; the group label is a `--pp` bar with the group's word. Actions take icon, hue and word from `semantics.ts` (`slides-next`, `slides-prev`, `slides-clear`, `slides-logo`), are at least 44px, and show their key under the word for keyboards only.
- **Explore:** the lit region gets the accent ring (2px halo, 3px `--acc`) and the rest drop to 35% opacity, both on `--dur-2` (none under reduced motion). Details card: "1 of 9", name as h2, What it does, On a Sunday, Key, Careful (the amber `--warnbg` wash with a lock, never red), Previous and Next. From 1100px the screen and the details sit side by side.
- **Try it:** the leader's line on a console face, words dimmed until said, the current word underlined; "Then:" shows the next line. Calm words only (A little early, On time, A little late, Missed that one) with an arrow or check icon; hints have the bulb. No countdown, no score: the end card gives counts and "Go again".
- **Don't:** copy the real app's layout pixel for pixel, its icons, colours, logo or words; show a real song, reading or order of worship; make a timer that shames; add sound without its own decision; use GSAP.

## Stream trainer (2026-11-30)

`components/stream/` on `/my/learn/stream` (docs/REFERENCE.md "Stream trainer"). The same shape as the sound desk trainer: an `AcademyHeader` under My jobs (`deep`: one way back on a phone), the shared `TrainerModes` tabs ("Trainers"), then a `Segmented` set-up switch with the "where it goes next" line under it (not in Check yourself), and no tab of its own.

- **The practice screen** (`StreamScreen`) is a console-face panel (`--face`, `--faceink`) with a "Practice version, not the real app" tag (the same words as the slides screen). It keeps the real regions but our own drawing: Traditional is scenes, preview, program, meter, transition, start and status (on a phone: preview and program side by side, the scene list wrapping under them; from 900px the scene list is a column on the left); Contemporary is the stream output, meter, clear, start and status. In Explore the lit region has a gold outline and the rest dim; in Try it the controls work. Pictures are `StreamScene` drawings in fixed monitor colours (the same in both themes), with "Picture frozen" and "No picture" written on the picture.
- **Meter** (`StreamMeter`): a word beside the bar ("Good level", "Too quiet", "Too loud", "No sound"), the top zone hatched, amber only for too loud; the bar moves only without reduced motion.
- **Status** uses `StatusLamp` with practice words ("Sending (practice)", "Not sending"). This is the one place a lamp is driven by something other than `service-status.ts`: a closed simulation, always worded as practice.
- **At home** (`FarEnd`): a drawn phone showing nothing yet, on its way (three dots, still under reduced motion), arrived, still showing, or ended. It teaches checking the far end, not only the button. Beside the phone (polish 2026-12-05) the state line leads in body size, then a three-step path, In the room, On Subsplash, At home, each a dot with its word (reached ones filled with a check, the current one ringed and bold), so the card's spare width says how far the picture has got; under 34rem the path is one row. References: a delivery tracker's step path (Uber Eats and Deliveroo order status on Mobbin) and the UI library's Linear status list.
- **Calm marks:** a step out of order says what comes first and changes nothing; a wrong response says what would have happened and what is better; "Not this time" and dashed borders, never red.
- **Layout:** from 1100px the screen and At home sit side by side with the words in a column on the right; below that everything stacks. Every target is 44px or more.

## Trainers (2026-11-30, one family)

The sound desk, slides and stream trainers are one family. One registry, `src/lib/trainers.ts` (`TRAINERS`), holds each trainer's title, job paths, guide areas, line, action words, modes, keywords, Check yourself drill and the default "Being checked" flag (`TRAINER_CHECKED`; the live marks are `page.data.settings.checked`, ticked by coordinators and editors in Hub settings). Every way in reads it; every way in checks `practice.play` (`mayOpenTrainers`), so worship-only readers and church staff get none of it.

- **Page anatomy.** `AcademyHeader` with the trainer's title (no lede) and the status chip "Being checked against the booth" (`CHECKING_CHIP`) in the header while the flag is false. Then `trainers/TrainerModes`, then the mode. A practice version of a real app says "Practice version, not the real app" once, in the top bar of its practice screen (slides and stream; the desk is a picture of the real desk and has no note).
- **One mode switch.** `TrainerModes` is `ui/Tabs` (with `stay`: no scroll jump, history replaced): Explore, Try it, Check yourself, in that order, in `?mode=` (`try`, `check`; Explore has none), keeping the page's own parameters (the stream's `s`) and dropping a mode's own (`c`, `part`). Pages read the mode from the address (`modeFrom`), never from local state. Rotate in 3D is a button inside the desk's Explore, never a fourth tab. Check yourself is the desk's in-page drill; for slides and stream it is `trainers/TrainerCheck` (what the drill asks, one button to its Practice page).
- **Navigation state.** `academyPlace` (`src/lib/team.ts`) is the one answer: the three trainers light **My jobs** and read Academy > My jobs > the job, Practice lights the **Library** (Academy > Library); `back` is each deep page's one way back on a phone, the h1 is the page's own title, the phone bar lights the one Academy item, and the wide sidebar lights the Academy row for the same tab (My jobs for a trainer). `AcademyHeader` reads it; pages no longer pass `current`.
- **Academy home.** `trainerCardsFor` gives at most ONE lead `trainers/TrainerCard`, for a job the person is learning or trained on (the next path step's job wins), under the bento; every other trainer is a row in ONE compact "Practice screens" card (`trainers/PracticeScreens`) under "Something's wrong?". Someone on no relevant job gets no lead, only the compact card. Pictures: the desk render for the desk lead (read only then), otherwise `trainers/TrainerThumb`, our own small drawing of the practice screen (never a vendor screenshot).
- **Job paths.** Sound, ProPresenter, Stream and Camera start with `trainers/TrainerPathLead` above the steps: the trainer's "start here" title, its line, the chip, and a row per mode (Camera's Try it opens the shots part).
- **Guides and lessons.** `guideTrainer` and `lessonTrainer` pick at most one trainer for a guide or lesson of its area or job that mentions its screen; `trainers/TrainerAsideLink` is the one aside card. Page chrome only, never the guide text.
- **Search and tour.** One screen row per trainer from the registry ("<title> trainer", `INDEX_VERSION` 3); one Academy tour step, `trainer-cards`, on whichever trainer card the home shows (tour version 3).
- **Practice.** Every drill card comes from `drillCard` (icon, name, job, one line, action; a drill missing a field fails its test), in `drillColumns` (columns that divide the number of drills, so no orphan row: eight are 1, 2, then 4 across). The bottom row is Your rounds (all drills), Practice screens and How practice works.
- **Long phone layouts.** The desk's Check yourself folds its control list behind "Pick from the list" where it sits under the picture on a phone or tablet (below 1024px; the fold really hides it, `.groups[hidden]`); it is open when the picture is missing, once someone uses Tab, and whenever they open it. The slides Try it docks Previous, Next, Clear and Logo with the leader's line above the tab bar during a run on a phone, and folds the playlist behind a button.
- **Stream pictures** (`stream/StreamScene`): one horizon (the floor at 62 of 90), one line weight (`--sc-line`), the scene tokens at the top of the component, a soft camera vignette and safe-frame corners on every view; wide, pulpit, choir and font are distinct enough to choose between.
- **Don't:** add a trainer to `academyTabs`, show more than one lead trainer card, use `Segmented` or a button for a trainer mode, or word the chip or the practice note any other way.

## Home, the calm page (calmer hub step 2, 2026-12-15)

`/my` follows docs/CALMER-HUB-TAKE.md; "Home modules" and "Sunday mode" below are history, no longer drawn. References: Planning Center's My Schedule and request card, borrowed for layout and behaviour only; the hub keeps its own colours and type.

- **Parts** (`src/lib/components/home/`): `HomeSection` is a small grey uppercase label (`--t-sm`, 600, `--track-caps`, `--ink3`) with one count and one link or button on the right. Under it a plain surface (`--sf`, `--ring`, `--r-lg`) of rows divided by a hairline: no card inside a card, no icon tile, no tinted card.
- **Answer card:** the date in 600 at `--t-lg`, the service and time in `--ink2`, one row per job (a `--s-1` bar in the job's colour, never alone: the name sits beside it, then the team in `--ink2`), then "I can't" (`Button quiet`) and "I'll be there" (the one solid `Button`) at the end. "Accept all" is a text link in the section's corner from two cards. Cards leave with `expand`.
- **Coming up and Open to take** rows: a plain date (month over day, no box), rows 56px or taller (the tokens grow them on Large text), the job and the service in two lines, and at the end a green dot with "Yes" (only a yes is green; standby, learning and watching are sky, handed back is amber, always with the word) or a small secondary "I'll do it".
- **Month:** from 1024px only. A day is a `--s-8` circle: filled (`--btn`) is on, a `--warn` ring is waiting for an answer, a struck-through grey one is away, each also in the day's hidden text and the key line under the grid.
- **Layout:** phone one column (answers, coming up, open, quiet rows); 1024px two columns (`minmax(0,1fr)` and `minmax(16rem,21rem)`: the answers and coming up left, the month and the quiet rows right); 1280px the left column splits in two when there are answer cards, and with none Coming up and Open to take sit side by side. Never a narrow centred column.
- **Rules kept:** 16px body and 14px secondary through the tokens, controls 40px (44px coarse), Large and Compact text work because nothing is sized by hand, focus is visible on every text button, reduced motion gets the fade `expand` already gives. `ui:tokens` stays at zero for these files.

## Home modules (2026-12-02, TEAMS-PLAN step 4a)

**On a Sunday, your station leads in full (Nathan, 2026-12-06).** For anyone with a job that day, in the arrive and the during phase alike, the top of home is the station tile with its actions beside it (under it on a phone): "Arrive by", "I'm here" as the primary button while that switch is on, the checklist (the primary button when "I'm here" is off), and the order of service as a button whether or not this week's order has come in. Straight under it, "Serving with you": the others on the person's own services, avatar, first name, job and service (`servingWith` in `home/sunday/blocks.ts`; alone on a service, the whole day's "Who's on" stands in). A leader with a job gets their own station and crew first, then the team's counts. The "The service is on" card is drawn only when a run is being called. This replaces the compact station of the during phase.

**Shoot day (2026-12-06, `docs/SHOOT-DAY-PLAN.md` part 6).** `ShootDayCard` (`components/home/`) is the lead on a shoot day: a lifted headed `Card` (job colour on the edge, "Shoot today", "Tomorrow" or "Shoot finished" as its figure), `Facts` for Arrive by, Starts, Where, Your job and With (first names), then by part of the day the evening kit list, `TrickyBits`, the full `ShotList` (ticks, "Got by Sam", the section the clock is in lit), the field card, shot spots and shoot links as buttons, or the after card with the one primary "I've uploaded" and "Upload by ..." in `--ink2`. It sits straight under the greeting, the full width, and is never a second lead: when the person has a station it draws inside Sunday mode right after the station (DESIGN.md "Sunday mode") and the home module stands down. Words only, never red; every control is a real button or link at the touch size.

**Go to (Nathan, 2026-12-06: the simpler home read as empty, and it "needs to act as a home for the whole app"; moved and kept off phones by the flow audit, 2026-12-11).** After the personal blocks (the next Sunday, the Creative rows, New since, chat) and above the quiet rows sits one grid of tiles, a tile per place in the person's own menu (`HomePlaces.svelte`, `src/lib/home/places.ts`). References: Slack's phone home (small status tiles with a count before the lists), Brainly (a two-column grid of destinations, then one "keep going" row), Partiful (shortcut chips with a count over "Next up") and Revolut and CapCut in the local library (a quick-action grid under the lead). Patterns taken: the lead stays the lead, destinations are a quiet two-column grid with one plain line each, a count only where something waits. Nothing copied.

- **What a tile is**: the place's `IconTile` (icon and hue from `semantics.ts` by path), its menu name, the one line from `NAV_BLURBS`, and for Chat a neutral unread count with the word for screen readers. Never a zero, never red, no second button inside a tile.
- **Where the list comes from**: the same `focusNav` the sidebar and the phone bar read, minus home itself and the foot utilities, with the leaders' area first for someone who has one. So capabilities, `SHELVED_NAV` and team focus are decided once, and a new menu item gets its tile by itself. Never type a tile into the component.
- **Layout**: a small `--ink2` heading "Go to". Under 640px two columns, each tile stacked (icon, name, line); from 640px `auto-fill` columns of at least 15rem with the icon beside the words, so the grid takes the width it is given. The cell is always the full row.
- **When**: every day, in every persona's home, on a service day and while on duty too (a home with a service on was two cards and nothing else); not during a live run. Never under 1024px (`wide-only` in `HomeModules`): there the phone bar and its More sheet already list every place, and the grid pushed "New since your last visit" and chat two screens down. From 1024px it stays as the home's map of the hub, after what is personal.
- **Do**: keep it after the personal blocks and above the quiet rows. **Don't**: add a tile for a shelved page, give a tile a status colour, or build a second grid.

**Simpler home (Nathan, 2026-12-06).** The home says what a person needs for Sunday and little else. References: Zocdoc and Future (a hello, then ONE lead card for what is next, its actions on the card), Strava and Jobber (everything after it as short quiet rows). So: no daily verse beside the hello; "Your team this week", "This month together" and the Pray now band are shelved (`SHELVED_HOME` in `src/lib/home/persona.ts`: built and tested, never drawn; take an id out to bring a card back); the page closes with two quiet rows that have no heading and no counts, the day's prayer (`faith`: "Pray Morning Prayer" into the Daily Office reader, else "Today's reading") and "Something's wrong?" (`help`), six columns each from 640px; "Show this home as of" has no form on the page (the `?at=` address still works for leaders). Where the text below describes a shelved card or the old faith card, this paragraph wins.

With `teamFocus` on, `/my` is a page header and a `.dash` grid of headed `Card`s from `src/lib/home` (`HomeModules.svelte`). References opened and used: Midday and Shopify (the greeting as a title with one sentence, not a card), Apple Fitness (title plus a date-style subline, two-up cards on a phone), Ultrahuman (calm text states such as "All caught up" inside a card, one lead card above the rest) and Monzo (a slim strip for help, a clear list card for activity).

- **Header, not a card.** The hello and ONE true line sit above the grid. The line is "You're on Sound on Sun, Dec 6, 9:30 am" within a week, "Next: Stream, Thursday, December 24, 11:00 pm" further off, and "Nothing on the rota for you right now" only when nothing is ahead. Times use non-breaking spaces.
- **Rows are planned, not dense.** `cellsFor` (`src/lib/home/layout.ts`) fills rows of 12 columns in module order, so DOM order is visual order (never `grid-auto-flow: dense`). Cards keep their own height (`align-items: start`): no hollow box beside a taller one. At 1280: ticket 7 and later Sundays 5; cover asks and open jobs a row of their own (open jobs two across so each button sits by its words); New since 5 and Your team this week 7; Pray now 5 and Today's faith 7 (module `pray`, "Faith across the hub"; the full width below 1280px); then slim full-width strips: help, the month band, Get set up. From 640 to 1279px New since and Team week sit 6 and 6, the rest 12; phones one column. Team week is one column until a block has 16rem, shows two blocks on a phone, and leaves out a joiner New since already lists.
- **Month band.** A slim full-width strip, drawn only with two or more non-zero counts, each a whole phrase ("1 lesson finished", "1 post went out", "4 Sundays covered"); never a lone count, never a zero.
- **Pictures.** A cleared picture is a bounded 4:3 tile (alt text on the image, never a visible caption); if it fails to load the drawn `PhotoPlaceholder` panel stands in, never a blank tile. **Get set up** reads "5 steps" until one is done, with no empty meter.
- **Phone.** The page keeps bottom padding so the last card clears the fixed tab bar.

A module with nothing to say is not drawn; "All caught up" is one quiet `pad="line"` card, said once. Nothing red, no maker on posts, pictures only when cleared. Icons and hues come from `semantics.ts`. Steps 4b to 4d add resume, note, invite and Sunday mode: a `cellsFor` case and a block in `HomeModules.svelte`.

### Note and invitations (TEAMS-PLAN step 4c)

References opened: Monzo (a notice banner above the cards, one line with a button) and Notion (an announcement card with a heading, two lines and one action) for the note; Apple Health's "Get More From Health" cards (a title, a short body, one pill button, a small dismiss) and Gentler Streak's daily suggestion (calm, one thing, plain sentence) for invitations. Patterns only.

- **Note.** A headed `Card` (`news` semantics) with the coordinators' heading and a few lines, "Fold the note" as a quiet button. Folded, it is ONE row (icon, "Read the note again", the heading in grey, a chevron) that is the whole button, 44px tall, never a modal, never red. An unread note rises under the greeting and next Sunday; reading it moves it back to its place.
- **Invitations.** One `Card` titled "Try something new" (`try-new` semantics) holding one or two cards side by side from 640px (one on a phone). Each: "Try Photo", what it is, then a short list of facts in the secondary size (the time it asks, the confidence line, the open-Sundays line), a primary "I'm interested" and a quiet "Not now". After the press: "Thanks, a coordinator will be in touch." and a quiet "Take it back". No countdown, no count of how many others, no red, no badge.
  **Pick up where you left off (module 3).** One `Card` (`sem="path"`, title "Pick up where you left off"): when something is unfinished, a small-caps kicker (where it lives), the title, a thin `ProgressBar` ("1 of 4 lessons done", drawn only once something is done, never an empty bar) and ONE primary "Continue" beside the title (stacked on a narrow card, never a full-width bar on a wide one) with a quiet "Not now" next to it, rows and button on one left edge; then one or two `ListRow` offers under a rule (next in your path, next lesson, a drill). References: Netflix "Continue watching" (thin progress under the thing, one way back in), Mimo (kicker, title, one big Continue), MasterClass (one primary play, the rest quiet). With nothing unfinished the card is titled "Next up" and is just the offers list; with an item it ranks right under the ticket; with neither it is not drawn. Offers are worded as offers; nothing red, no expiry or countdown.

## Sunday mode (2026-12-02, TEAMS-PLAN step 4d)

With `teamFocus` on and a service day, one full-width panel (`components/home/SundayMode.svelte`) sits under the home's greeting and changes with the phase (`homePhase`, `src/lib/service-day.ts`) and with who is looking (`src/lib/home/sunday/blocks.ts`). There is no true day-of mode in the UI catalogue (the references hold dashboards and trackers, not a screen that changes with the clock), so it is built from the hub's own console feel ("Console feel", "Cue grid and station tiles"), plus Apple Fitness's "today at a glance" idea: one summary first, the detail one press down.

- **Heading.** A small caps word and icon: Tomorrow, Today, On now, Thank you. Only a live thing pulses: the `StatusLamp` (Live) shows beside "On now" when `serviceStatus` says the stream is on air or a run is being called; the lamp state always comes from `service-status.ts`.
- **Station.** The lead on duty is a lifted card holding a `CueTile` per job (job colour and icon in the label bar, the time as the big readout, room and service beneath, "Yours"), with "Arrive by", `HereButton` (only with `ARRIVALS` on) and the checklist beside it. The tile's lamp is "Here" or "Not here yet" (neutral, never red) and only when arrivals are on. While the service is on the station shrinks to the tile alone.
- **During.** The live Now panel (`LiveNow`) with the job's cue large, and `LiveHelp`'s "Something's wrong" sheet one press away (`DayHelp` when nobody is calling: the same deck from `/live/help`). Everything else on the home folds away on duty; off duty only resume, note, new since and invitations do.
- **Other blocks** are plain headed `Card`s: who is on (first names, a count of open jobs, no names for gaps), the stream (lamp plus a button), the order (a `ListRow` that says "Not in yet" calmly), today's shoot or starting shots, the desk's cards, the coordinator's three phrases (open jobs, said they'll be there, here) with two buttons. Widths use `auto-fit` so a single block takes the row and two sit side by side from the tablet width.
- **Preview.** "Show this home as of" gives a banner row above the home (clock icon, the moment in words, "Back to the real home"), the home drawn read only by construction (no forms and no write buttons: the "I'm here" button, confirm, cover, swap and "Get set up" cards are simply not drawn, "Something's wrong" is the same look as a link), and a small date-time control under a coordinator's home. Nothing in a preview pulses a live socket, sends a mark or shows the tour, the feedback sheet or a moment. The hook refuses a write whose Referer is a previewed `/my` (a plain form goes back with a notice, a fetch gets a 403), and a write with no Referer is left alone because a previewed page has nothing to submit. "Something's wrong" on the home is a full-contrast button of at least 44px with the shared focus ring, never a ghost. The on-duty station is the lead (no card around the tile), and a coordinator while a service is on sees the team card first with the greeting under it.
- **Motion.** One fade and a 4px rise on arrival, only under `prefers-reduced-motion: no-preference`; no GSAP. Standard and Large text read the density tokens only.

### This Sunday: the band's songs (2026-12-09)

`BandSetlist`, under the job guides on AV's This Sunday, only while the band rota is on and a list exists: one `--sf` card, a heading and a quiet "Show n songs" button that opens a numbered list per service with the key in words ("key G"), through `expand`. Titles and keys only. Not shown during a live run. Band pages also carry the band tours' anchors and, on Me, the learning path card and the help cards (see "Band pages"). Design references: the local UI catalogue and Mobbin had nothing for a setlist fold; it reuses the `JobGuide` surface.

## Tours and tips (`src/lib/tours/`, `components/tours/`)

One engine, no dependency. A step points at an element by `data-tour="<key>"` (space-separated when one element serves two), never by class or text.

- **Spotlight** (`Spotlight.svelte`): the page dims (`--scrim`), the target is lit with a 3px `--acc` ring and a 2px `--sf` halo (so it reads on navy and on white), rounded to the target's own radius. The card never covers what is lit. From 700px it sits below, above, right or left of the target (the step's `place` first); narrower, it is a sheet above the tab bar, or at the top when the target is low. A target too tall to light whole is narrowed to its heading or first row.
- **Card:** "Step 2 of 5" with an icon and a bar of dashes, a title, one or two short sentences, Skip tour, Back, Next (Done last).
- **Do it steps** (`advance: 'click'`): the real control stays usable and using it moves on. Next always works too.
- **Missing target** (capability, empty state, hidden at this width): the step is left out silently.
- **Keys and focus:** focus goes into the labelled dialog and returns where it was; Tab stays in it; Escape skips; arrows move; Enter on the dialog moves on. The lit element is described by the step's words.
- **Motion:** the light glides and the card fades (`DUR.swap`, `EASE_OUT`); under reduced motion both only fade. No GSAP.
- **Header:** `TourSlot` draws the "?" right after the title (`part="help"`, inside `PageHeader` and `SlimHeader`). It is the only way into a page tour. (`part="strip"` draws nothing; the headers still ask for it.)

### Nothing opens unasked

Calmer hub, 2026-12-14. No tips, no "New here?" strips, no tour invitations.

1. Only the welcome tour may start by itself, once, on its workspace's home, and only for someone brand new: an account under 24 hours old with no tour ever recorded (`autoWelcome` in `rules.ts`, `newAccount` in `server/tours.ts`). Nobody who has used the hub before sees a tour unasked. Phones never start it.
2. Every other tour opens only from the "?" or "Tours and help".
3. Nothing tour-related is drawn while a live run is on screen (`rail.live` hides the card and the "?"), and the welcome tour never starts while a service is being called, on the checklist, `/go`, sign-in or public pages, or over a moment, a toast or an open dialog. A running tour hides while one is up.
4. "Skip tour" ends it and is remembered. "Turn off tours" stops the welcome tour and hides the "?"; replaying from "Tours and help" still works.

### How to add a tour

1. Put `data-tour="<key>"` on the elements (shared parts take a `tour` prop: `Card`, `Chip`, `ChipRow`, `Segmented`, `Tabs`, `FilterBar`, `AutoGrid`, `StageBoard`). Pick the smallest thing that shows the point.
2. Add an object to `src/lib/tours/data/`: `id`, `version: 1`, `kind: 'page'`, `name`, `cap` (a capability, never a role), `routes`, and five to seven `steps` at most (`target`, `title`, `body`, `place`, optional `advance` and `narrow` for below 1024px). No engine code.
3. Copy: warm and plain, two sentences a step at most, no long dashes, readable at 14 and at 50.
4. Raise `version` when the page changes enough that the recorded answer is out of date. Nothing is offered again; the "?" is how people find the tour.
5. `npm test` checks every key and route exists, that coordinator tours have five to seven steps, and that only a cue tile and a help card ever invite a tap. Never add `advance` on a control that emails someone or writes the rota.

The focused editors have no shell: they draw `TourSlot part="help"` in their bar, and the admin layout adds `TourHost`.

**Coordinator's first week** (`CoordinatorWeekCard`): a card on Today with six tiles (rows on a phone), each with one button; done is a green tick and the word.

## My Sundays home, time words, rail and toast (2026-11-29, fix-home)

- **The lead is a next-shift card** (`team/NextShift.svelte`): date, arrive by, the job (a link to `/my/learn/paths?job=`), then the same two-button row in every state (`I'll be there` or `Change answer`, plus `I can't make it`; live: checklist and `Something's wrong?`), "N cover requests are waiting" (anchor `#requests`), who is beside you, the week's note and `TicketLinks`. The ways into the day (checklist, who's on, order, swap) are always there, also in "Thanks for serving today" mode, when they point at the next Sunday.
  - **Layers, so nothing blends into the wash** (2026-12-03): the date with "In 3 days" as a chip beside it; the pass, a solid `--sf` panel holding "Arrive by" and the job, split by a dashed stub line (stacked on a phone); the job is a bordered control in its job colour with a round chevron; the answer row; the week's note; then `TicketLinks` as bordered tiles (icon chip, word, "3 of 11 done" under Checklist), two by two with the icon beside the words on a phone, one row of four with the icon over the words on a wide card; in a tile too narrow for the words (320px, Large text) they drop under the icon, never break inside a word. The card lays out by its own width (`@container ticket`, 600px), not the window's, so a 7-of-12 column gets the phone layout. Each fact says once: no checklist percent bar (the tile carries the count, and the week's meter Thursday to Saturday), and the week's note lists only arrival times that differ from the ticket's and has no checklist button. References: a boarding pass (labelled fields on a stub), Airbnb's trip card (status chip, action tiles), shift apps such as Deputy (job colour strip, one strong confirm).
- **Order on a phone**: lead, requests (`CoverAsks`, with a count), open jobs (`OpenJobs`, a visible card with a count and "Offer to do this": it offers, a coordinator commits), your next Sundays, fixes and news, your path, "Get set up". From 1024px: lead and Sundays left; "Get set up" on top of the right column, then what needs you and your path (the `.b-*` order classes in `my/+page.svelte`).
- **"Your next Sundays"** is grouped Pending, Confirmed, Standby and away, each with a count. A pending row has a quiet "Confirm" in the row (the ticket's "I'll be there" is the one strong button); the rest of the row opens that Sunday's details in a `Sheet`. All answers go through one `Answers` object (`team/answers.svelte.ts`): D1 only, optimistic, an Undo toast that names the Sunday. Taking an answer back is never red.
- **"Your year"** keeps the two numbers and the pace line; the chart and strip sit under "See it by month" (they are not on the Academy Progress page, which another stream owns). It says "services" when a day counted is not a Sunday.
- **Time words**: `timeWords()` in `src/lib/team.ts` is the one formatter (`withAmPm` calls it). It takes the Sheet's 12-hour clock or a 24-hour time, so "19:40 pm" cannot appear; `minusMinutes` and `arriveBy` agree. The rail chip uses it too.
- **The rail follows a live run**: `RailData.live` (`railLive` in `server/rail.ts`, `depends('live:data')` in the three layouts) makes `ServiceClock` say "Live, 3 of 17" from the run instead of the schedule. The rail's "I can't make it" is hidden on `/my` itself, where the lead has it.
- **The rail chip and the home hero agree**: `railSunday` (`server/rail.ts`) leads with a newcomer's planned first Sunday ("Shadowing Camera", `RailSunday.shadow`, no "I'll be there" or "I can't make it") when it comes before their first rota Sunday, the same rule as `shadow` in `/my`.
- **Toast**: a thin draining bar on undo toasts (paused on hover and focus), and the "Press Control Z" hint is left out on touch-only devices. `--tab-label` is 13px. `Card` keeps its figure on the title line. `FormLayout` has `sticky` (the can't-make-it sheet keeps its submit in view).

### My Sundays on a phone (2026-12-03, UI unity wave 2.1)

Designed at 375px first; the desktop layout is the adaptation. These replace the matching lines above where they differ.

- **Order.** Phone: lead, cover asks, open jobs, your next Sundays, fixes, path, "Get set up". From 1024px the right column leads with what needs you (cover asks, then open jobs) and "Get set up" comes after them (`.my .b-first { order: 4 }`): a job waiting on an answer outranks housekeeping.
- **After a yes** the ticket says "The leaders can see this. Nothing is sent." with "Add to calendar" beside it (the one Sunday's `.ics`). The same line is on `/go/confirm`. A yes that stopped counting because the person's jobs on that Sunday changed shows the neutral chip "Your jobs changed. Say it again?" (`SundayCard.lapsed`), never red.
- **The rail chip lands on the answer**: while the next Sunday is unanswered the chip links to `/my#answer`.
- **A cover ask carries what you need to decide** (`CoverAsks`): one sentence ("Sam asked if you can do Camera on Sun, Dec 14."), then a fact row (service and time, "Arrive by", the room), "On with you:" first names, and the day it runs until as a fixed date ("After Tue, Dec 9, Sam will ask someone else."), never time left. Two equal default-size buttons side by side; where both cannot keep their words on one line (320px, Large text) they stack at full width (`flex: 1 1 0; min-width: max-content` in a wrapping row). After a yes: "Add to calendar".
- **Open jobs** are dense `ListRow`s with `facts` (service and time, arrive by) and a small "I'll do it", which saves at once (a "Yours" `StatusChip` until the row leaves) with Undo in the toast.
- **"Your next Sundays" ends the same way on both homes** (one `nextSundays` snippet): a "Handed back" group (the days you said you can't make: `StatusChip` "Finding cover" or "Covered by Sam", and a quiet "I can make it" while the job is still open, confirmed in a `ConfirmSheet`), then one row, "Away on a Sunday?" (`.away-row`), to `/my/availability`.
- **"I can't make it" says which Sunday** in its title ("Can't make Sun, Dec 14?") in the sheet, on `/my/cant-make-it` and on `/go/cant`, then one compact echo row, `team/SundayEcho` (date tile, service and time, the jobs as `JobCell`s; still a description list for a screen reader). The note is folded behind "Add a note (optional)" (`team/NoteFold`, a native `details`, open when a refused send hands the note back). The foot says what sending does, "The leaders get an email with this.", over "Tell the leaders" and the quiet "I can make it after all" (which only closes). In the sheet the foot is the form's sticky actions so it still posts without scripts; on `/go/cant` and `/go/confirm` it is a real `ActionBar` (`desktop="inline"`, the button tied to its form by id), and `GoPage` pads by `--action-clear`.
- **Get set up** (`team/FirstRunCard`): two groups, "Start here" (tour, profile, learning path) and "Make it yours" (look, calendar, phone), the second folded until the first is done ("Show" opens it anyway). A to-do row is ring, title, a small grey time ("1 min"), chevron; opened, it has its control and a quiet "Skip", which ticks the step exactly as doing it does, so nobody is left with a card that cannot finish. Done rows are greyed with a tick, no strike-through. For a newcomer it also has "Read your First Sunday pack" and names their job path (2026-12-11; the separate Welcome panel is gone). On `/welcome` the two choices are equal and stacked ("Not now" is `secondary`, not quiet).
- **Swaps** (`/my/swap`): on a phone "Offered to you" comes first when it has anything, then the Sunday chips (`ChipRow kind="views"`), the job cards and "Your swaps" last (`.swap-cols`; from 1024px proposing left, the other two stacked right). A partner's Sundays are radio chips ("Dec 21, Sound"); a pick sends nothing. It fills the docked `ActionBar` with a sentence naming both sides ("Ask Jordan: you take Sound on Dec 21, Jordan takes Camera on Dec 14.") and "Send the ask" / "Cancel". "Post to everyone trained" is the card's last row, `secondary`. "Your swaps" rows always carry the date, name both sides once there are two ("Camera Dec 14 for Sound Dec 21", "With Jordan") and use short `StatusChip` words ("Waiting for Jordan", "Waiting for a leader", "Swapped", "Not this time"...).
- **When I can't serve** (`/my/availability`, hub on; `team/AwayHub`): the header status is the count ("3 days away", "Nothing marked"); two view chips, "Days away" and "How often" (`?view=often`, only while the check-in is on). Days away is the tiles, then two summary rows that show their current value and open a `Sheet` with "Clear" and "Save" in its footer ("Away for a while", "Never these weeks"), then "My times away", always shown, with the zero line. One docked save per view: "Mark 2 days away", "Take back 1 day" or, for both at once, "Save 3 days" (the count in the button, disabled with its reason until something is picked) and "Send to the rota" ("This goes to the rota Sheet."). `/my/check-in` docks "Send to the rota" the same way.
- **A docked button and no scripts.** `ActionBar` needs scripts to place itself, so a form whose send lives in the bar keeps its own submit in a `.nojs` element (hidden once `html.js` is set). `.plain-set` is a fieldset with no box (a legend over a row of choices).
- **Passkey offer** (calmer hub, 2026-12-14): no card on home. Passkeys live in Settings, and the offer is one quiet For you line ("Sign in faster on this device") at a person's third sign-in, gone at the fourth. Only for someone with no passkey, never on a shared session or while a leader looks as someone else.

## Learner journey fixes (2026-11-29, fix-learner)

- **Directory** (`profile/Directory`): one compact 64px row per person, the whole row a link; phones show the main job and "n more", from 900px the job chips and the "what I do" line in aligned columns. The profile opens in `Sheet side="right"`: a bottom sheet on phones, a side drawer on desktop. Opening pushes history (Back closes it); closing replaces. SvelteKit 3 has no `noScroll`/`keepFocus` on `goto`: use `reset: false` (`goto-options.spec.ts` guards it).
- **My details** has two views as `ui/Tabs`: Profile (picture, then About you and "What teammates can see" in ONE form with ONE docked "Save my profile", action `?/profile`, beside a live preview rail; see "Personal settings") and Availability (away days, wishes, learning, dates). Settings stays the one home for look, calendar, devices and Get set up.
- **Getting started** (history: merged into Get set up on 2026-12-11) was one short card under the hero on /my: percent, a progress bar, four whole-row steps (tour, profile, First Sunday pack, first path; `pack` is a first-run extra step), a close button. The rest of Get set up is the card that follows once it is hidden. A newcomer's planned first Sunday also appears in "Your next Sundays" (`withFirstSunday`, a row with nothing to confirm), and "first Sunday" notes show only to people who have not served.
- **Progress**: "Close to earning" (`game/CloseToEarning`, `closeToEarning` in `badges.ts`): started, counted badges nearest first with "3 of 5 Sundays" and a bar, above the shelf. Own numbers, no ranking.
- **Job path**: a trail (a line joins the steps; only the next step is lit in the job's solid colour), "n of m steps done", and `training/NextStepFab`, "Back to my next step", while the next step is off screen.
- **Lessons and quizzes**: the lesson foot's button (and the course outline in the aside) leads on; the quiz's lead button waits for an answer. Answers are marked on the server only, so a miss is shown on the calm results card, not per question.
- **Speed**: the team layout carries no XP: the rail menu's level and the moment come from `GET /my/learn/xp` after the page draws (`xpRailStore`, docs/PERFORMANCE.md "Round two"). `loadXpFacts` starts its reads together and also returns the job paths, so the Academy home takes its next step from them. The team layout shows a `Skeleton` for `/my/learn` and `/my/learn/progress` only after 300ms. Errors inside the team area use `(team)/+error.svelte` (inside the hub frame).

## Ask in turn (2026-12-03)

`components/admin/InTurn.svelte` is the one view of a running "Ask in turn" inside a cover list
(`GapCover`; the overview row `GapAsk` shows the same in one line). It says who is asked now
and the time left ("5 hours left", never a countdown), who came before in words ("Sam (said no),
Jordan (no answer)"), who started it, and one "Stop asking" button. Calm: the clock icon in blue
(`need-inturn`), nothing red, nothing pulses. The under-18 line uses the `supervision` icon and
the words "Check supervision", like the Schedule's card. With the setting off, none of it draws.

## Filling a gap, Needs you and the long lists (2026-11-29, journey audit fixes)

- **Cover list** (`admin/GapCover.svelte`): who could cover one open job, best first, with the reason for each name (trained or still learning, free that day or standby, last served, offered lately) and what it would mean ("Pat would then be on 3 Sundays this month"). People who offered ("I can do this") come first in an "Offered" block with "Put Pat in" (`acceptOffer`, so the offer is marked accepted); then one line says what Ask does ("Ask sends a request in the hub. They have 48 hours to answer. Nobody is emailed."), the first four people, and "Show n more" (up to 12). "Ask" is the in-app request, and its toast has Undo (takes the ask back); "Put in" is `fillNow` (`fillOpenSlot`, setSlot with expected ''). While one form is out every button in the list waits. A refusal stays in the sheet under the list. As a decision (`sheet`) its foot actions ("Ask in turn" when the hub setting is on, "Open in the Schedule") go to the sheet's footer through `actions`. All actions come from `gap-actions.ts`, used by `/admin` and `/admin/schedule`, so there is one write path.
- **Needs you** (`admin/NeedsYou.svelte`, rebuilt 2026-12-03, wave 2.5): one `ListRow` per piece of work, grouped Today, This Sunday, Later (`QueueItem.when`; dated rows go by their own date, so an offer for a later Sunday sits under Later), two lines of text, a kind chip and a short age ("2h") on the right. `QueueItem.decide` (gap, swap, fault, enquiry) marks a row that is settled in place: on a phone it opens ONE `Sheet` (`QueueDecision`: `GapCover`, `SwapDecision`, `gear/FaultState`, or the enquiry's "Answered"), with the main button in the sheet's footer; every other row opens the same sheet with one button to its page (since 2026-12-14, so "Remind me later" is on every row). From 1024px the list sits beside a decision pane: the first row is open, Up and Down move through the list, Enter moves into the pane, and every row opens there ("Go to it" for a page row). A settled row leaves the list and focus goes to the row that took its place. Filter chips (`ChipRow`: All, Today, This Sunday, Later, each with a count) show only with two or more groups; a group over eight rows shows eight and "Show n more". On a phone "Catch up, 5 things" is the docked `ActionBar` and walks the list in that same sheet ("1 of 5", Skip), ending on "Nothing waiting"; nothing is dismissed by it; "Remind me later" is the snooze (2026-12-14, see Coordinator overview). One open job is one row on the page: a job someone gave up is the "can't make it" row, one being asked in turn is that row, one with an offer is the offer's row, a plain one on the next Sunday is its own row, and the rest are counted in one "N more open jobs on later Sundays" row that jumps to **Later Sundays**, where each is a plain row (`GapAsk`) opening the same cover list in a `Sheet side="right"`. The page keeps the filter and the open row across Back (`snapshot`). The phone bar's Today count (`navCounts.today`, admin layout) and the rail's count come from the same queue. A flagged library document is a row too (kind Document).
- **Needs you as an inbox** (polish pass, 2026-12-05; patterns from incident.io's task rows, folk's grouped tasks and Expensify's pinned-action panel on Mobbin). A row is its kind's own icon tile (`need-<key>` in `semantics.ts`: every `QueueKey` has an entry, never the grey fallback), the title on at most two lines, then ONE muted line that starts with the kind as a word ("Gap · Nobody free and trained yet."); the kind chip and, from 1024px, the chevron are gone, and the open row carries the accent edge. From 1024px the filter chips sit in the card's header (no band of their own), the list scrolls inside the card (`--cap`, so the card never runs past the window) and the pane beside it is a steady frame: tile, "KIND · WHEN", the title, the body, then a foot that always holds the buttons in the same place with "3 of 11" at its right. A page row's button names its page ("Open Sunday prep", `OPENS` in `QueueDecision`), never "Go to it" when the page is known. A decision's facts are a two-column record (label, answer, hairline) from 640px. A row must link to a page that answers a GET: the milestones row opens People, where thanks are given.
- **Needs you on a service day** (2026-12-12; "Here at the booth" moved to Rota health on 2026-12-14): from midnight until the day's last service is over Needs you shows only today's rows. The rest sit under one line, "Later: 6 things, 2 with someone waiting", with Show and Hide; nothing is removed and the count in the nav is unchanged (`dayQueue`, `admin-queue.ts`). With nothing for today it says "Nothing for today."
- **An empty job** reads "Open" wherever it is a chip, a lamp or a face: `ui/Avatar open` draws a dashed disc with a dash, never a question mark.
- **Recap and the leaders' index** (same pass). `/admin/recap` leads with its own subject: the Sunday chips, then that Sunday's recap; "This week" and "Worth a look" follow it. "Worth a look" never repeats a line word for word: people with the same month, count and reason share one counted row ("2 people are down for 3 in December", `heavyRows`, still never a name). "Watching online" is a short optional number field, and "Share it" is as tall as its own words and stays in view beside a long recap. `/admin/all` packs its cards down the columns (`AutoGrid pack`: CSS columns, for cards of very different heights), so a short group leaves no hole under it.
- **Swap decision** (`admin/SwapDecision.svelte`): the two moves, "Agreed 2 days ago. Lapses Sun, Dec 13.", the note that approving changes both Sundays in the Sheet and emails nobody, then Approve and "Keep as it is" in the footer. "Keep as it is" toasts "Left as it was. Both of them can see that." with **Bring it back** (two minutes, the same leader, `reopenSwap`). A half-written swap links to both Sundays in the Schedule instead.
- **Fault and enquiry rows**: a stopping fault opens its words, who reported it (first name) and the three-state control (`gear/FaultState`: New, Looking into it, Fixed, an icon and a word each, Undo in the toast; never red or green). A new enquiry opens what they want to try, how to reach them and "Answered" (moves it to Contacted, Undo puts it back).
- **Schedule**: each Sunday carries its counts (needed, confirmed, not yet) and an unfilled job is a "Needed" chip. Phones already show one card per Sunday, no sideways scroll.
- **Person page**: replaced on 2026-12-01 by the record layout (see "Record pages"). Training at a glance still labels its two numbers: "Path" is steps ticked in the hub, "Sheet" is the Training tab.
- **Gear list**: one inventory table (see "Gear and panic cards"); Needs attention and Due soon are chips over it; the state lamp is on every row. A gear page with no linked help card or guide shows the ones for its job (titled "<Job> help cards") and the guides those cards point at.
- **Library**: grouped by kind, the first group open and the others folded to a count; a search groups its hits by kind; an empty box offers recent searches (this browser only) and suggested ones. A document says "Checked <date>" (its last edit or the day a coordinator answered a flag) and has "Flag as out of date": D1 only (`library_flags`, migration 0095), nobody is emailed, one open flag per person, answered on `/admin/wiki/library` with "It is still right".
- KPI strips are two across from 360px; a data table's row link is a 44px target.

## One overlay at a time, and the phone home (2026-11-30, fix-r2-team)

- **Overlay queue** (`src/lib/overlay-rules.ts`, `src/lib/overlays.svelte.ts`; shared, so the coordinator area gets it too). Four things can sit over a signed-in page: a context menu the person has just opened ("Context menus"), a toast, a running tour step and a moment (level, badge; Academy pages only, "Game layer"). Exactly one is visible. Priority, highest first: context menu, toast, tour, moment (a toast is still drawn while a menu is open; the menu sits over it). A lower one that wants to show waits (a moment is not drawn and its countdown has not started). A moment also waits 3 seconds after the app opens, and 12 seconds on a first-ever visit (no tour recorded for the person). **Never a celebration straight after a no** (flow audit 2026-12-11): an answer that declines something calls `overlays.declined()`, and for the next minute (`MOMENT_QUIET_AFTER_DECLINE_MS`, `quietAfterDecline`) no moment draws, on any page; it is not lost, it shows once the quiet has passed. Saying No to a cover ask (`CoverAsks`) does this and says it was heard in a toast ("Thanks. Pat will ask someone else."), which outlives the card if the list reloads without the ask. Any new decline (a swap's "Not for me", a rehearsal's "Can't make it") should call it too. Components claim a place with `overlays.claim('moment')` and draw only while `overlays.visible` names their kind. A new overlay kind goes in `OVERLAY_PRIORITY` with a case in `overlay-rules.spec.ts`.
- **Moment dock** (`components/game/MomentDock.svelte`, used by `Moment`, on `/my/learn` pages only): one compact card in the toast's own spot (phone: just above the tab bar; from 1024px: bottom right over the page gutter), a draining line as the countdown, never takes focus. It can still sit over the foot of a page; it is gone in 7 to 8 seconds.
- **Card header** (`ui/Card.svelte`): title, figure and link or action share ONE line at every width. On a phone the title truncates to two lines; from 720px to one. When the link's words would not fit beside the title, the link drops to its arrow (its words stay as name and tooltip).
- **Phone home** (about 1,450px for a long-serving volunteer): the hero holds date, job (one 56px row, linking to what the job involves), the two answer buttons and four 44px links; Next Sundays rows are 56px (the days away stay for screen readers unless the row has a first-Sunday note); one compact "You" card (`team/YouCard.svelte`: the two numbers, the level, the next step) replaces Your year, the level chip and Your path, which are shown from 720px; "Get set up" is a one-line card with "Show steps"; "Showing someone the ropes" shows only in the 7 days before the day. The year chart lives on Progress (`#year`). Secondary content a phone drops is `class="phone-hide"` (app.css).
- **Other tall phone pages**: Gear is one list of rows with a status line each (Needs attention narrows it); Library kinds are all folded; Progress folds the badge shelves; the Academy home drops "New in the guides" (the Guides tab is one tap away), the level stats and the Churchfront text; Job paths drop the level chip and the rank strip. For you and My details are lists and forms that need their height.

## Leaders on a phone (2026-12-06, simplify pass 4)

Nathan, walking the hub on his phone: the leaders' area "feels intimidating rather than useful", the cards need more room, and it must be obvious where a leader signs someone off. Patterns from GitHub's "My Work" rows, Cursor's headed agent list and Thumbtack's inbox on Mobbin (iOS), and Todoist's and Plain's inboxes in the local catalogue: one lead list, then calm full-width rows with one muted line each, and plenty of air.

- **One lead, nothing after it.** Under 640px `/admin` is Needs you and nothing else (2026-12-14; it was the lead, a sign-off row, status rows and folds).
- **Room, from the tokens.** The page raises `--card-pad` to `--s-5` and `--gutter` to `--s-4` on `.today` under 640px (Compact text keeps its own values), so every card, row and fold on it follows. No new token, and no size written into a child.
- **Needs you on a phone**: no chip band (the group headings already split the list; the chips stay from 640px), three rows a group then "Show n more" (eight from 1024px), a row is the title and ONE muted line with `--s-3` above and below. "Catch up" still walks every row.
- **Status rows** (`SystemsStrip rows`): under 640px the four lamps are one card of rows (lamp and label over one muted line, the number at the right), not four tiles that cut their words short. The gauge repeats the number, so a phone leaves it out. The booth lamps and the crew's stream lamp do not pass `rows` and are unchanged.
- **Sign someone off** (`admin/SignOffRow.svelte`, `src/lib/signoff-pick.ts`): always there for anyone with `rota.edit`, whether or not the queue has a sign-off row. It opens a sheet, "Ready for you" first, then "Learning a job" (a name, the job, "2 of 5 steps"); a name opens that person's Learning tab with the job in view (`?tab=learning&job=`), where the header button signs off ("Sign off the next step", or "Sign off a Sunday" when the next step is the volunteer's own but a Sunday step is still open). Two taps from Today to the person, one more for the sheet that writes. Finding only: the write is still the person page's `?/signOff`. "Someone else" opens People; "Training board" opens the board.
- **Later Sundays**: the day's heading and its "Fill" share a centre line, and the rows take the card's padding.

## Coordinator pages, second pass (2026-11-29, round two)

- **Needs you** (`NeedsYou.svelte`): a row is one line, 56px on a phone (icon, title of two lines at most, kind word, chevron), and from 640px the detail sits under the title. Each group shows its first three rows and "Show n more". From 1100px the three groups are lanes side by side under the three count tiles (every row edge lines up, rows in a lane share a height, an empty lane says "Nothing here"); on a phone they stack and an empty one is left out. The tiles are raised buttons across the card, the one in use is filled and a line says "Showing Today only" with "Show everything". A gap row opens its cover list in its own lane.
- **Fold** (`admin/Fold.svelte`): a 56px bar on a phone (title and a few words of what is inside) that opens the content in place; from 900px the bar is gone and the content shows as before. Used on /admin (last Sunday, who has confirmed, recent changes, the team numbers) and /admin/health (every question but the first). Content in a closed fold is `display: none`, so a tour step that points inside it is skipped, not shown wrongly; the team numbers carry their tour key on the fold itself. `fill` (opt in) stretches the fold and its card to the height of its grid row from 1024px, for a row of two cards that should end on one line.
- **People** on a phone (`PeopleList.svelte`): a 60px row per person (face, name, "Trained on 2, learning 1"), the whole row a link; the table takes over from 640px.
- **Schedule** on a phone: one row per Sunday (date and how it stands), four shown, "Show n more Sundays"; the jobs are in the panel a row opens. The grid is unchanged from 720px.
- **Rail speed**: the "Needs you" count, the overview it reads and the bell's list are remembered for 20 seconds per isolate (`server/short-cache.ts`). `hooks.server.ts` clears the memory before and after any request that is not a GET or HEAD, so whoever just changed something sees it at once. `/admin` itself asks for a fresh overview. The live run is never remembered.
- **Rail and a live run**: `ServiceClock` asks the server again every 20 seconds (and when the tab comes back) on a service day, and while a run is on, except on pages that follow the run over the socket (`shouldPollLive` in `top-rail.ts`). Without it a follower on another page kept the schedule's "Live in 3:26" after the run had started.

- **Round three (2026-11-30)**: a planned first Sunday that comes before any Sunday of your own leads My Sundays as `ShadowHero` ("shadowing": nothing to confirm, who you are with, the First Sunday pack). "Showing someone the ropes" shows only on a Sunday the viewer is on, with that job. `myYear` counts a special service you are on, so "Sundays ahead" says "services" when one is not a Sunday. `/my/cant-make-it` without `?id=` takes the next Sunday you are on. Academy home reuses the courses and job paths the XP read already loaded (`XpProfile.courseRead`, `jobsFrom`), and For you builds its swap offers once.

## Team pages, third audit (2026-11-30, fix-e-team)

- **Get set up, folded** (`team/FirstRunCard`; the Welcome panel half is history since 2026-12-11): a segmented meter (`SegMeter`, thin) replaces the bar and the ring. While nothing is done all steps show; once one step is done the card shows only the next step with "Show all n steps" (Welcome panel) or, for Get set up, is a slim checklist with one row open at a time (no "Show steps" fold). A phone starts folded for the Welcome panel.
- **Academy job cells** (`academy/JobProgress`): one grid of cells that answers to its card's width and fills every row for one to six jobs: full rows when narrow, two across from 30rem (an odd last cell spans the row), three across only from 56rem, where a name and its badge still fit (never a column with a hole). The whole cell links to the job's path (the name's link stretches over it); Guides and Course stay as small links above it. The meter's words are "3 of 5 steps"; "Path steps" is its accessible name.
- **Path picker** (`academy/PathPicker`): one cell per job (`JobCell`, a thin meter and "n of m"), pressed state in the job colour. A Trained job says "Trained" with no meter. A grid from 720px; one row that scrolls sideways, with an edge fade, on a phone.
- **Directory columns** (`profile/Directory`): from 1024px a `DataTable` with fixed columns (name, jobs as three chips at most then "+n", role, note), so rows line up. Below it the compact list shows each job as an icon in its colour (the words are in `title` and for screen readers, the profile has them in full). Privacy is unchanged: only what a person shares.
- **`/my` finish**: open jobs lead with the `DateTile` like "Your next Sundays" (the title is the job, the date is in the tile and read aloud); the level is the last row of "Your year" (`YourYear` `level`), not a card of its own; the job strip fills the hero when there is no arrival time; "Change my mind" on the lead is "Change answer" so it stays on one line at 390.
- **Gear item**: one report button ("Report a fault"); the help cards card is the way to "something's wrong".

## Help beside the work, day groups and setup cards (2026-11-30, fix-s2-team)

Three patterns borrowed from a commercial church dashboard (patterns only, the hub's own look and words).

- **Help for this job** (`team/HelpLinks`, `src/lib/help-links.ts`, `server/help-links.ts`): at most three links, help cards (panic cards) for the job and Academy guides tagged for it or filed in its section, taken turn about. Nothing is hard-coded and nothing shows when nothing matches. It sits in the rail on `/my/checklist` (the checklist's own setup guide is left out, it is linked in the card) and under "Your part" in the This Sunday `PageAside`. From 720px the list is open; on a phone it is one header row with the count and "Show help" opens it, so it never pushes the checklist down.
- **Day groups** (`team/DayGroups`, `src/lib/day-groups.ts`): dated rows under one small heading per day, "Today" marked by the word plus an accent edge, "Tomorrow" beside its date. Used on For you "Coming up" (`src/lib/coming-up.ts`: your Sundays, meetings and shoots you hold a spot on, in one list) and on the Shoots board (several shoots on a day, which the old date tiles repeated). Not used on `SundayList`, which already groups by Sunday.
- **Setup cards** (`ui/SetupSteps`, `src/lib/setup-steps.ts`): up to three numbered steps, each one line and one action that goes to the screen where it is done, a meter of the steps the hub can see for itself (a Sheet script setting stays open), and "Not now". Shown on `/admin/switches` to admins for phone notifications, matching `docs/SWITCH.md` (the forms and short emails cards were removed on 2026-12-09, both being on; their ids stay so stored marks still read). They switch nothing on. "Not now" is stored per person in `first_run.done` under `setup-push`, `setup-forms`, `setup-emails` (no new table; "Show Get set up again" brings them back). Folded on phones like the Get set up card.

## Editor action bar (2026-12-01, editor-pass)

Every content editor (job wording, links, order, hub settings, pages, checklists, news, emails, paths, First Sunday, courses, meetings) has the same top: back link and title, then ONE sticky bar (`content/EditorBar.svelte`, passed as `ContentEditor`'s `bar`). Patterns taken, not looks (the PR lists the screens): from the local UI catalogue, Typeform's settings panel beside a live preview, Plain's and Revolut's detail rails (label and value, status first), Apple Maps' and CapCut's character counters, Afterpay's confirming toast. The sticky bar, the written reason beside a dimmed button, the state words and the grouped fields have no catalogue screen behind them: they come from this file's own rules. Mobbin search did not load on the free account.

- **State is a word** (`src/lib/editor/doc-state.ts`, `docState({ doc, dirty })`, tested in `doc-state.spec.ts`): Built-in, Draft, Unsaved changes, Live, "Live, with unpublished changes", Archived. Unsaved words win over every state but Archived. A screen never words its own state.
- **Three buttons, always in the same place**: Preview, Save draft, Publish (primary). `barActions(state, { canPublish, hasPreview })` says which can act; one that cannot is dimmed with `aria-disabled` (still focusable) and ONE visible line under the bar, at its right on wide screens, says why ("Already live. Change something first."). Archived: the Publish slot becomes the way back ("Bring my words back"). Settings have no draft: Publish reads "Save" and Save draft says "Settings go live when saved."
- **More** holds only secondary actions: History, Publish later, Use the built-in, Archive.
- **After every action** (save, publish, restore, archive, bring back) `afterAction` (`src/lib/editor/after-action.ts`) refreshes the page data, resets the fields when the action replaced the words, and confirms with a toast through the toast store (one overlay at a time). Refusals stay inline in `Notice` beside the form.
- **"What did you change?"**: `SaveSheet`'s `kind` picks quick answers from `QUICK_NOTES_BY_KIND` (`src/lib/editor/mode.ts`); guide answers never appear on job wording, links or settings.
- **Live counters**: `Field`'s `max` (or `maxlength`) shows "142 of 400" under the control, calm warning colour and words from 90% ("nearly full", "that is the most"), never red before the limit, read aloud only from 90%. Hints keep only meaning, never "Up to N characters". Pure rules: `ui/field-count.ts`.
- **Grouped fields**: `ui/FieldGroup` (fieldset and legend) names fields by where they appear ("On the card", "On the job page"); one-liners are inputs, long fields textareas sized by their `max`.
- **Inspector**: `EditorFrame`'s side column is one "Details" card, label and value columns (Status, Last saved, Edited by, Published, Published by, Who sees it); short values never wrap mid-phrase (ellipsis with the full text in `title`). Sticky from 1100px; under 640px it folds under the form as a closed disclosure showing the state word.
- **First revision is the built-in copy**: the first save of a built-in thing (job wording, links, order, settings) stores the code default as revision one, note "The built-in copy" (`BUILT_IN_NOTE`), then the edit, so History can always go back to it. History calls that row "Built-in copy". A restore note reads "Brought back the version from 1 Dec, 4:03 pm" (`versionStamp`, `src/lib/when-words.ts`). Links and the usual order have "Use the built-in list" (archive) like job wording.

### Live previews

Job wording, training links and the usual order draw the REAL reader components from the draft in the frame's `preview` card (`content/previews/`: `JobPreview` uses `JobCardsGrid` and `JobCardsTabs`, `LinksPreview` the list's own renderer, `OrderPreview` `CueTile`), never a mock-up. `PreviewShell` makes it inert (no clicks or tab stops), turns off the public scroll reveal inside it, keeps a reader's width when folded under the form, and shows a "Your draft" / "Live" (or "Built-in") switch only when they differ. The bar's Preview moves focus to it. When a renderer needs data it does not take, give it an optional prop rather than copying its markup (Brush up is the one exception: its list is drawn inline in the checklist page, so its preview uses the same `Card` and `ListRow`).

### Content polish (2026-12-05)

- **All content** (`content/ContentMap`): the groups flow into columns (CSS columns, a card never splits), so a wide screen shows the whole map without a long scroll; one column on a phone. Nothing matching the filter gets an `EmptyState`, never a blank panel.
- **List index pages** (`content/ListIndex`, used by Training links and Social lists): a page that lists several editable lists draws each as ONE whole-row link to its editor, like All content, never a row plus an Edit button. One chip says where it stands (Built-in, Live, Changes not live); the meta line says what the list is, "Where: ..." and "Edited by ...". "Built-in" is said by the chip once, never as a sentence in each row. Social lists are grouped by what they are for (checklists, words to borrow, rules and playbook, youth account). A table drops a column nobody has anything in (the jobs list's "Last edited").
- **Hub settings saves each setting** (2026-12-10, docs/ADMIN-RETHINK-PLAN.md "Setup"; replaces "Settings saved together" and `content/ToggleRow`): no form, no Save button, no note and no editor bar. Every setting is a `ui/SettingRow` in its `SettingsGroup`: a switch is `ui/Switch box` and saves on the press; a number, the player link and the name lists are a `Field` (label kept for screen readers, the row names it) that saves when it is left with a new value; a face saves on the pick (`LeaderPhotos onchange`). Each save posts one key to `?/set` (`src/lib/hub-setting-set.ts`) and says so in a toast with Undo, which posts the old value back the same way, as Roles does. A switch that is refused goes back to what is saved; typed words stay, with the reason under the field. Only the control that is saving waits. A setting the person may not change stays on the page, disabled, its hint ending "Only a leader can change this one." A setting that belongs to a switch (voice minutes a month) sits right under it. The history at the foot brings an older version back, live at once. Never collect settings for one Save again.
- **Email words** (`content/FixedParts`): the parts the hub writes sit in their place between the fields a person types in, as a dashed block on the page colour with a lock and the heading "The hub writes this part", the parts listed in order. It must never look like a field (no white box, no input edge) and never like a card to open.
- **Fields side by side line up**: two fields in one row keep hints of the same length (one line each), so their inputs sit on one line (the news editor's "Who is it for?" and "Keep it at the top until").
- **An editor beside a list pane** (`content/PaneStack` in the brand, jobs, links and social layouts): the pane's detail side gets the page's one-gutter rhythm, so the bar, the form and History never touch. `EditorFrame previewWide` is only for an editor that has a preview; without one the Details card keeps its narrow column beside the form. The bar's saved line gives way first in a narrow column, so its buttons stay on one row, and if they wrap they wrap to the right edge. `HistoryTable` keeps a gutter above itself.
- **Nothing under a form is wider than the form**: in the news and meeting editors the cards after the form (Answers, "As the team sees it now", History) sit in a `head-col` at the form's 960px measure. A field with no partner runs the full width of the form; it is never left as half a row beside a blank.
- **Section index stays put** (`admin/SectionIndex`, Hub settings and field cards): from 1024px the list of sections is sticky under the editor bar (the same offset as `EditorFrame`'s side column), so a long section scrolls beside it and the column under a short list is never a dead end.
- **An empty list** in `ListEditor` says what to press: "This list is empty. “Add a person” starts it."

## One editor frame, share panel, sign-up steps (2026-11-30, fix-s1-editors)

Patterns borrowed from a commercial church dashboard (patterns only).

- **One editor frame** (`content/EditorFrame`): every content editor puts the writing in the main column and a side column in view: the Details inspector (see "Editor action bar"), Sharing (a `SharePanel`, where there is a link) and the Preview card where the screen has one. The saved words live in the action bar. Side by side from 1100px; below that the side column folds under the main one. The guide editor passes `wide` while it shows Markdown with the preview beside it, so its side column waits for 1536px. `TwoColumns` now splits by its own width (a container query), so the page editor's two columns still fit beside the side column.
- **Share panel** (`SharePanel`): the address in words, Copy link, and a QR code drawn in the page by `#lib/qr` (the encoder the gear stickers use; no service, no dependency). `secret` is for a private link (the calendar feed): the address stays hidden until "Show the address", and the panel says it is yours alone. On a guide it sits in the page aside, and in a Sheet from "Share" when the aside is folded.
- **Sign-up steps** (`admin/SignupSteps`): a read-only Sheet on `/admin/enquiries` listing what really happens to a Try a Sunday enquiry and whether the email step is on (no Sheet connected means it is off). It names no address.
- **Roles**: each row says when the person last signed in ("Not yet" for nobody), and people who have never signed in are their own table.

## Boards and the stats header (fix-s3-boards, 2026-11-30)

- **Board bar** (`admin/BoardBar`): a meter with words above a board ("7 of 12 joined or closed" on Enquiries, "4 of 11 trained" per job on Training), counted from the cards as the screen shows them (`StageBoard` `onshown`), so a move updates it at once. Each column carries one quiet `hint` line saying what the step means.
- **Mine** (Enquiries only, `StageBoard` `filter`): cards you last moved (`stage_changed_by`); a card has no other owner. The Training board has no owner of a card, so it has no Mine.
- **Stats header** (`/admin/report`, `report-tiles.ts`): up to three tiles per view, each a value, a word and the change on the period of the same length before it, in words ("up 3 since the 30 days before"; readings on one day say "since 30 days ago"). No arrows, no red or green. Compared only when the counting reaches back that far, else the tile says what it counts. `countByPeriod` (`server/report-data.ts`) is the one added query.
- **Who has passed** (the course grid at `/admin/training?view=courses`) is linked from `/admin/courses`, with a "Courses" back link.

## "I'm here" (2026-11-30, feat-here)

One quiet button, not a form. `team/HereButton` is a secondary full-width `Button` with the check icon under the answer row of the next-shift card, a compact one above the boards on This Sunday, and the whole of `/my/here` (the booth QR's page). It draws nothing outside the window; after the tap it becomes a `StatusMark` "You're checked in, 8:10 AM" with a quiet Undo that goes away after 5 minutes. The clock is read every 15 seconds so the button appears when the window opens without a reload. Coordinators get `admin/ArrivalsCard` ("Here at the booth", a `Ring` and two labelled rows, Here and "Not here yet" in the neutral tone: never red, the word always beside the mark) in the Today column under "Who has confirmed", and a printable `admin/BoothCode` sheet (one big QR, a line of words) at `/admin/setup/booth-code`. It is ONE tap labelled "I'm here" everywhere: the station "I'm here" in the live boards (pre-flight) and this arrival button are two stores behind one control, so the label never changes ("I've arrived" is retired). docs/REFERENCE.md "I'm here".

**The booth page on a phone (2026-12-03, wave 2.2).** `/my/here` leads with a station card ("Sam, you're on Camera", then service, time, arrive-by and room per job, read only, from the same loader as My Sundays). The tap is the docked `ActionBar` (`size="xl"`) under 1024px and a primary large `HereButton` in the card from 1024px (`HereButton` props `variant`, `size`, `formId`, `part`, `phone`; defaults unchanged everywhere else). After the tap the bar holds the checked-in line (`status`), the card says "Leaders can see you're here." and offers two rows: "Open your checklist" with its count, and "This Sunday". Opening the page (the QR link) still records nothing.

## Team picker and "What this person sees" (2026-12-02, teams step 2)

- **TeamPicker** (`components/admin/TeamPicker.svelte`): a team and a level as two `Segmented` rows (buttons, no drag, the density tokens so 44px under a coarse pointer, Large text safe). It offers only the teams and levels it is given: the Roles screen passes every team (Youth social only while the Youth account setting is on) and Member or Lead; a team lead passes their own team and Member only, so the level shows as plain text. AV has no Lead (the coordinators are AV leads): choosing AV drops the level back to Member and says why in one quiet line. It posts `team` and `level`.
- **TeamsMatrix** (`components/admin/TeamsMatrix.svelte`, with `TeamCell.svelte`): the DataTable as a matrix, one row per person and one column per team (AV, Creative, Youth social while the setting is on, Worship), each cell empty or a level chip. The DataTable gives the sticky head, aligned columns, 44px rows, a filter by team in its toolbar (only with more than one team) and, under 720px, a phone row per person with chips; pressing a row opens a `Sheet` with every control for that person (level picker, Remove, Preview), so a list never carries tiny buttons. A team the Sheet gives shows a small "Sheet" mark and has no button; the section header says once that the Sheet changes those, never on each line. A stored team has a level select (admins only) and a close icon whose Remove asks once in place ("Remove?" Yes, Keep) and then archives. The person column tags "You" (a lead's own row) and "Not on the Roster" so two people called Alex are never mistaken. Never red.
- **Preview pattern** (`TeamPreview.svelte`, `team-preview.ts`): a read-only drawing of a frame, never links, from one pure function over roles and settings that asks the same `framePlan` and `adminGroupsFor` the real Sidebar and HubNav ask. Per workspace the person may enter, a miniature of the real frame: the sidebar in its own colours (sections and places) and a small phone with its bar (three places plus More) and what sits in More, then the plain list "What their roles let them do" beside them, in words (`capability-words.ts`, one line per capability, grouped by area). The `focus` slot is where team focus will reorder the frame (today it returns the frame untouched) and `home` is where the home modules will go (today null): later steps change the function, not the screens. Contact details never appear in it.
- Preview frames (2026-12-02): `TeamPreview` has a `Segmented` switch, "Today (Team focus off)" and "With Team focus on", when the two differ (else one plain line says why focus changes nothing for them); the frame the hub shows now opens first. Both come from `focusNav`, so a focused guest reads one "Read" list and an unfocused one shows today's areas. The sidebar and the phone bar sit side by side at reading size (stacked full width on a phone); a bar place wraps to a second line and is never cut. "Other teams" is a dim group in the sidebar and a line under More. "Their home, top to bottom" is a numbered list of the persona's home modules. From 720px a row press in the matrix does nothing (the Sheet is phone only).
- Roles screen layout: headed Cards ("Add someone to a team" and "What this person sees" side by side from 1280px), and a Preview action on every row fills the preview card and scrolls to it. A lead's add picker never shows a full Roster name: first name and last initial (a number when two match), people already on the team left out, and the option values are opaque keys the server turns back into the name (`personKeyOf`, `resolvePersonKey` in `teams-screen.ts`).
- Patterns taken from: Attio and Linear invite steps and Plane's role list (a role picker beside a person), Height's team dialog (a team shown to who may see it). No catalogue screen shows "view as"; the preview is the hub's own frame, drawn flat.

## Coordinator desk, wave 2.6 (2026-12-03)

Desk work stays desktop first (designed at 1280, checked at 1024, then 768 and 375). What a
phone must still do one handed is the quick-fix list: change one slot, sign off one step, find a
person, give or take away a role. Nothing here gets a phone-only layout.

- **Say the effect, not the mechanism.** A confirm or a sign-off sheet says what changes for the person ("Pat becomes Trained on Camera and will appear on cover lists and in offers for it. This only goes up."), never "this writes to the Sheet". The sentence is built by a pure function with a spec (`signoff-words.ts`) and only claims what the write really does.
- **Undo is a toast, 10 seconds, and it is a guarded write.** After a Schedule save the toast's Undo sends the old name back through the same `?/slot` action with `expected` set to what the save wrote, so a change made meanwhile is refused ("Not undone: someone changed it since"), never overwritten. A sign-off's Undo calls the existing `?/undo`. "Take away" on Roles asks nothing and its Undo is a new grant (grants only add; no row is un-revoked).
- **Schedule warnings** (`src/lib/slot-warnings.ts`): four reasons a pick is worth a second look, in words: "Away that day", "Already on this service" (or "Already on that Sunday"), "Over their monthly limit", "Not trained yet". They are the same predicates the cover list (`admin-fill.ts`) leaves people out on; change them in that one file. Drawn as `StatusChip state="state-check"` (neutral, never red or amber) under the pick in the opened Sunday, on board cards, and as a second pill "N to check" on a Sunday's row. A warning never blocks a save: the Sheet decides what is allowed.
- **Schedule header counts:** "N open" and "N to check" are quiet buttons that open the first such Sunday with the panel scrolled to that job; "N not saved yet" stays beside them.
- **The name list in a slot** keeps the Sheet's choices as the allowed set, in two groups: "Trained and free" first, then "Everyone else" with the reason in the label ("Pat, away"). `EditCell` options take an optional `group` (an `optgroup`). On the Creative desk a Photo or Video pick saves at once (`autosave`) with Undo in the toast, and an open slot's cover list never says "Nobody free and trained" while this list has someone under "Trained and free" (2026-12-11).
- **The stale message names who and when** when the Sheet's Schedule changes log knows ("Jordan changed this 2 minutes ago. It now says ..."); otherwise it says "Someone". Read only (`whoChanged` in `admin-actions.ts`).
- **A role is previewed before it is given** (`capability-words.ts`, `RoleSees`): under the chosen role or team card, "Sees" and "Cannot see" (the private capabilities the role lacks: contact details, away dates, under-18 records, the roster). Every capability needs words there (the spec fails without them), and a role's help sentence may name only what its capabilities give. Below 1280px "Give a role" is the header button and opens a `Sheet`; from 1280px the form is a sticky right column.
- **Lists:** Roster and People show what is filtering them as `FilterBar` applied chips with Clear and a count. The Roster's "Add someone" is the header's one filled button (docked on a phone).
- **Under-18 card:** it starts with "Still to add: ..." naming the missing fields (never a value), each a button that focuses its field, and shows nothing when complete (`minor-words.ts`). Under each consent switch sits one plain sentence on what the switch does in the hub; the sentences are a document (`/admin/content/minor-words`, `minors.manage`) with code defaults, and they describe the hub, not church policy.
- **Draft rota:** "Copy into the Schedule" asks in a `ConfirmSheet` with up to three rows of numbers (fills about N, up to which Sunday, how many stay open and why) and a button that names the result; the helper says in one line when to plan a whole quarter with the draft instead. The news item offered after a copy is a draft only.
- **Schedule and draft, polish pass (2026-12-05):** a Schedule row's first cell is two lines (the day with its one badge, then a muted line: how its people stand, what to check); a job that is needed is the dashed "Needed" pill alone, with no tinted cell behind it. In the Sunday panel each job's status sits at the end of its heading line, and every `adm-select` dropdown wears the kit chevron. The draft helper is ONE "Suggestions" card with a heading row a Sunday (its "Accept all" on that row), so a reason reads across the width and every Accept shares one right edge. A number or a date field in a card sits in `adm-short`, never the card's whole width.
- **Training, polish pass (2026-12-05):** the job figures read "4 / Camera / Trained, 3 learning" (the job is the label, so no figure wraps); a person's name in a table whose row cannot be one link (its cells are edited in place) and on a Training card is `adm-rowname`: ink, medium weight, underlined only on hover and focus, never a bold blue heading in every row. "Assigned learning" has one way in: a secondary button in Training's header (it was a view under the tabs until the tabs, the views and the Table and Board switch made three rows of navigation).
- **Training board:** a move asks in a `ConfirmSheet` with the effect sentence and the Sunday as a row; the button names the result ("Yes, mark Trained").
- **All content rows** are one link each to their editor, with a `StatusChip` (Live, Draft, Scheduled, Changes not published, from `kindState` in `content-status.ts`) and the kind and last edit in the meta line; no Edit button. One `FilterBar` (search plus Status) narrows rows across the groups and shows applied chips, Clear and "n of total" (`content-list.ts`). A row with only built-in words gets no chip: there is no stored state to show.
- **Split Publish on a public page** (`EditorBar` `publishMenu`, the page editor only): the main part publishes now, the chevron's "On a day..." scrolls to the Publish later card and focuses its Day field. While a plan exists the main part reads "Publish now instead of Fri, 8 Dec" and the bar's chip says Scheduled (`plan-words.ts`). No write path changed, and without `pages.publish` there is no chevron.
- **Email words:** the locked parts are listed as chips in plain words ("First name", "Sunday", "Month", `email-token-words.ts`), never braces; Insert menus sit beside the opening and the closing; on a phone the preview frame is as tall as the email (the frame is same-origin so its height can be read, with scripts still off). There is no "Send test to me".
- **Pictures, selecting several** (`PictureGrid` `selectable`, `BulkBar` with "Select all"): a tick shows on hover and focus, and on every tile once one is ticked; on a phone "Select" starts selection and a tap ticks instead of opening; Space ticks, Shift takes a range; the selection clears when the list changes. "Archive N pictures" asks in a `ConfirmSheet` and leaves a 10 second Undo toast. "Set release and approver" works only on today's batch (the pictures the same person added on the same church day, `?batch=today`): a held picture is skipped untouched and the result is a count ("2 set, 1 held back"), never who is in a picture.
- **Course lists that fold** (`courses/FoldItem`, 2026-12-05): in the course editor every lesson, check question and exam question is a numbered row that says what it is (its words, one quiet line of facts such as "Pick one · 3 choices" or "6 min · Check of 3 questions", and "Being checked" or "Needs a change" as a text chip) and opens to its form with `transition:expand`. Rows start shut and a new one opens, so a course with thirty questions is a list to scan. Order is by the row's arrow icon buttons (no drag is needed; WCAG 2.5.7), Remove is an icon button beside them, and under 640px those buttons drop under the words and a title takes two lines. Inside a question the prompt and its Kind share a row, the choices sit in one subgrid (the "Right" mark, the box, the buttons) so every box starts and ends on the same line, and "Checked by a person" has its own ruled block with a link to the review list. "Fold them all / Open them all" appears from two questions. The courses list (`/admin/courses`) is the guide list's shape: counted views (All, Not published yet, Being checked, Archived), a search, and "Check N questions" in the toolbar for reviewers (under the search on a phone); archived courses are a view with "Bring back", not a card under the table. On the review screen the answers are one grid with a mark column (a tick and "Right", or a quiet "Not right"), and a question's two buttons are the same width.
- **Checklists and help cards for leaders** (2026-12-05): the checklists list and the help card list take the guide list's toolbar (counted views, then a search; services for checklists, In use, To check and Archived for cards) and say where things stand in the header ("6 checklists: 5 still in the Sheet", "10 cards: all still drafts to check"). In the checklist editor the two fields above the steps carry no hint, so their boxes line up, the step count reads above the editor, and beside the details panel the formatting toolbar keeps one row (Help gives up its word, never its name or tooltip). In the help card editor (`PanicEditor`) a step is one bordered row: its number, its line and the order buttons, with "Guide to open" tucked under the line, so five steps read as five rows; "What is wrong?" takes two thirds of its row beside the job; and from 1024px "What the operator sees" stays in view while the form scrolls. A help card's Edit button is secondary on every card: ten primary buttons on one screen is no primary at all.
- **Shoots, Sunday prep, songs and licences for leaders** (2026-12-05): the shoots list, the series list and the loop list take the guide list's toolbar (counted views, then a search with no label over it) instead of a labelled search beside a segmented control. A row opens its sheet (`onrowclick`), so a phone row is the thing and its facts with no buttons squeezed beside the title, and the put-away action (Archive, Remove) sits at the foot of that sheet as well as in the row from 720px. **Shoots:** the day over its time, title and place in their own columns, spots on one line, the album as a link or a "Needs a link" chip; the sheet puts Day, Starts and Ends on one row. **Series:** the next twelve Sundays are a ribbon, one block per run of Sundays and as wide as the run is long (`flex: n`), a gap drawn dashed; a block opens its series and a gap starts a series on those Sundays. Art is a status chip with its due words beside it, and the artwork shows as a small frame. **Loop:** a filmstrip frame opens its slide; the table shows each slide with a small frame of its picture, and moving is a pair of arrow `IconButton`s (the first and last are dimmed), on a phone too. **Needs:** "Add the usual four" is offered only while a Sunday has fewer than four things; on a phone the status and Edit share a line and Remove waits in the sheet. **Songs:** the "Not checked" note carries one button per song that opens it, a use can be removed on a phone, and dates read "Jun 5, 2026" like the tables beside them. **Licences:** the header names the next one to renew, the date leads its countdown chip on one line, and a filter chip shows only while it holds something (never "All" on its own). In every sheet two fields share a row only when neither carries a hint (`.pair`); the note goes on one line under the pair.
- **Course questions:** each exam question has a "Lesson this comes from" select (field `lesson`) and a preview as a learner sees it (`QuestionPreview`). On the review screen "Needs a change" takes a short note for the author; the note shows in the course editor beside its question and goes when the question's words change or it is ticked. It never reaches a learner.
- **Switches say what they do** (`switch-words.ts`, `SettingRow` `consequence` and `tag`): every row of "What's switched on" has a tag and one sentence for its present state. The Search switches answer with a 10 second Undo toast (Undo posts the opposite choice through the same action); a change to phone notifications asks in a `ConfirmSheet` that names who is reached and how to switch it off again.
- **Logs and history read as sentences** (`history-words.ts`, `HistoryTable`): one sentence per row, first names only ("Sam published Home page"; an address reads "Someone", a hub write "The hub"); the Schedule changes log reads "Jordan put Sam on Camera, Sun 13 Dec (was nobody)". Logs has a System strip (`LogsSystem`: Up to date, Checking or Late, amber at most) and a grey line under the table for what is not kept here (`NotHereLine`).
- **Insights:** "Note a decision" on a Worth a look row opens the Decision form prefilled; the recap opens with a counts-only "This week" strip (`WeekStrip`).

## Page audit rules (2026-12-03, `claude/audit-pages`)

- **Admin-only refusals**: `requireCan` marks a refusal on a capability only admins hold with `adminOnly` (`App.Error`), and the error pages word it "For the hub's admins" (same two buttons) instead of "For leaders only". `(admin)/+error.svelte` draws every error inside the leaders' frame (sidebar, rail, phone bar), never the public shell; a refusal from the `(admin)` layout itself (no `admin.enter`) still lands on the public error page.
- **One phone bar for church staff and editors off the rota** (M22): `HubNav` gives anyone with `admin.enter` and no Sundays or worship role the leaders' destinations (Today, Schedule, Insights...) on every page, `/wiki` and `/welcome` included; the guides move into More.
- **Counts on chips and tabs hide at zero** (L9): `countLabel(word, n)` in `ui/zero.ts` ("Upcoming 3", "Mine"), never "Upcoming 0".
- **Hand-written empty lines are `EmptyState variant="line"`**, never a bare `<p>` in a grey of its own (L5). A list that needs the icon form uses `EmptyState` with its icon.
- **Practice** (noun) is the one name of the practice place in copy and labels; "practise" stays only as a verb. Routes and ids keep their old spelling.
- **Phone view switches** (M19): where a page already has a row of chips or tabs, its `Segmented` view switch goes in `Toolbar`'s `end` snippet (behind "Filter" under 640px), so a phone shows one row.
- **Admin dashboards use headed `Card`s** (L10), including the Switches page, whose groups are `Card` + `SettingRow`s in a `.sw-rows` container (hairlines, `container: sgroup`).
- **Preview corners** (L11): `/preview/home` and `/preview/creative` take the home page's on-photo corner colours (`onDark` in `PublicShell`).
- **Editor bar on a phone** (T3): the three buttons wrap as whole buttons in Large text, never inside a label; the saved time wraps instead of being cut.

## Chat (2026-12-04, step 1 of `docs/CHAT-PLAN.md`)

- **Where it lives:** "Talk about this" on a shoot or event detail, a `secondary` `Button` with the `chat` icon, shown only when the page's `data.chat` is true. It opens `ChatThread`, which is one `Sheet` (`side="right"`, `size="tall"`): a bottom sheet on phones, a drawer from 1024px, opened over the detail sheet. The composer is the sheet's `footer`, so it docks above the keyboard on phones.
- **References used** (Mobbin, the local UI catalogue and the repo's own kit; patterns from several, a copy of none): WhatsApp and Messenger for the day line and the quiet "You deleted this message" line; Slack's thread view for first name over words and a footer under the last message of a run; Expensify and Productboard for a comment panel with the field docked at the foot; Canva and Superhuman Mail for a calm composer well that grows; Ladder for the hairline "new" divider. Nothing is a bubble tail, a gradient or an avatar photo.
- **Messages:** an `ol` (`aria-live="polite"`). A run is one writer's messages within five minutes: the first name and a small initial sit with the run, corners tuck together inside it, and the time (full date and time on hover) and "Take down" sit under its last message only. In the Talk about this sheet your own are on the right in `--btn` with `--btnink` words, others in `--sf2`; rooms draw rows instead (2026-12-05, below). The small initial is tinted per name (`toneOf`). A hairline day line ("Today", "Yesterday", "Mon, Dec 8", church time, `place()` in `chat.ts`) and one "New" line (in `--acc`, placed from where the person had read to when they opened it, kept while it is open) break the list. New ones `in:rise`. Words are text with links from `segments()`, never `{@html}`.
- **States:** empty (a welcome card: a chat badge, "Start the conversation", who can see the room, and three example prompts for a shoot or an event; the composer repeats who sees it in one quiet line, "Seen by this shoot's people and the leaders"; `TalkButton` is the one entry point on a shoot or event), sending (the message shows at once, dimmed, "Sending"), not sent (dashed edge, "Not sent", Try again and Edit; the words are never lost), a fixable refusal (too long, going quickly) puts the words back in the field with the reason beneath, taken down or hidden (dashed, transparent, one quiet line, no words; leaders see the words marked), closed (the messages stay, the field goes), not available.
- **Leader chip** (2026-12-05): the "Leader" chip and the Leaders group in the people column also cover a Worship leader, on the Roster or not (docs/REFERENCE.md "Team chat"); off the Roster they show as first name and last initial with no photo.
- **Calm states:** nothing red. A refusal is plain words under the field (`role="alert"`). "Leaders can read this conversation." sits at the top of every thread. A closed thread says so and keeps its messages.
- **Touch and text:** actions are `Button` `quiet` `sm` (44px under `pointer: coarse`), the field is `--input-h`, Standard, Large and Compact follow the density tokens, both themes come from the shared tokens, reduced motion drops the rise.
- **Later steps:** Sunday rooms (step 3), reports and search (step 4), below.

### Team rooms (2026-12-04, step 2)

- **References used** (Mobbin; the local catalogue had no chat screens beyond sign-up): Slack for the sectioned room rail with a flat active pill, the header (name plus one quiet line) and the welcome card with example prompts; Expensify for the neutral count badge, the hover action pill, the "3 replies · 2:14pm" link and the quick switcher with recent rooms; Fresha for the thread as a right-hand column in a dashboard; WhatsApp for the pins button in the header, the quick-reaction row on long press and the GIF sheet's two-column grid; Dropbox Dash and Expensify for the emoji picker (search, category row, Recent first, sticky headings); incident.io for the switcher's keyboard hint footer. Patterns from several, a copy of none.
- **The place** (`ChatFrame`, `RoomRail`): from 1024px the room rail (about 16rem, hairline right edge) and the room fill the page panel's height; only the columns scroll. The rail: "Jump to" with a `Ctrl K` chip, "Mentions and replies", Everyone, then rooms grouped by team (AV, Creative, Worship: team room first, then its custom rooms, then its locked Leaders room; no separate Leaders heading, no empty Everyone heading), and a closed "Other teams" disclosure (rooms read only by oversight; a team the person leads, an admin's every team, is a normal category). Unread rooms are bold with a neutral count pill (never red, "unread" for screen readers); the open room is a filled pill (2026-12-05 channel-list layout, below). Below 1024px `/my/chat` is the room list and a room takes the whole screen with a back button.
- **A room** (`ChatRoom`, `MessageList`): the step 1 bubbles and runs, plus an action pill on hover and focus (React, Reply in thread, Pin, Take down, Hide); on touch the pill hides and a More button in the run's foot or a long press opens the actions in a sheet, quick reactions first. Reactions sit under the bubble as pill chips (emoji and count; yours tinted with `--accbg` and an `--acc` edge, `aria-pressed`, first names in the label and a tooltip on focus), with a trailing add chip. "N replies" in accent text opens the thread: a right column from 1024px, a tall sheet on phones, `?thread=<id>` in the address. Pins open a right sheet.
- **Empty room** (`WelcomeCard`): a chat badge, "Welcome to AV" (a direct message says "You and Sam"), who can read it ("Leaders can read this room." wherever it applies; "Only leaders can read this room." in Leaders), and three example prompts as quiet chips that fill the field, never send.
- **Header search** is "Search this room": the hub search with `in:<room>` already filled, never a second copy of the top rail's search.
- **Previews** (mentions, lists, search rows) go through `snippetOf`, which drops the bold, italic and code marks and keeps a spoiler covered.
- **At the end stays at the end:** when the message bar grows (a reply line, a second line, a keyboard) a reader at the latest message keeps it in view, and a sent message returns the field to one line.
- **A moment never covers the message bar:** `data-chat-dock` on the bar raises `--moment-bottom` (app.css).
- **A menu inside a hover toolbar** keeps the pointer while open (`ui/Menu` sets `pointer-events: auto` on its list).
- **Composer** (`Composer`): one wide field: + for a picture, the words, GIF, emoji and a round Send (2026-12-05, below). Enter sends with a mouse, Shift Enter is a new line; on touch Enter is a new line. Typing `@` opens a listbox of first names already in the room (arrows, Enter or Tab, Esc).
- **Emoji picker** (`EmojiPicker`): a popover above its button from 1024px, a sheet on phones; search, a category row (Recent, Team, then the Unicode groups), an 8-column grid of `--icon-btn` cells with roving arrow keys. No skin tones. Recent comes from D1.
- **GIFs** (`GifShelf`, `ChatGif`): the shelf is a sheet with a two-column grid of stills. In a message a GIF keeps its box from the stored size (no layout shift), plays three loops (at most 12 seconds), then rests on a still drawn from the loaded picture; under reduced motion it starts still. Play and Pause sit in a corner. Team emoji draw inline at about one line high.
- **Mentions** draw in accent ink on `--accbg`; your own name a little stronger.
- **Jump to** (`JumpTo`): a narrow centred sheet with a filter field and a listbox of rooms, with "↑↓ to move · Enter to open · Esc to close" under it.

### Crew rooms (2026-12-04, step 3)

- **References used** (Mobbin): Airbnb's booking chat for the event facts held under the header with one action docked beside them; Rover for a confirmed booking shown as a quiet row with one button rather than a bubble; Messenger's pinned strip under the header; ClassPass for the plain centred "this conversation has ended" read-only line. The local catalogue had no system-message screens. Patterns from several, a copy of none.
- **The ticket** (`CrewTicket`): under the room header, a framed ticket: a date stub (month in caps, day in `--font-num`, accent ink) split from the body by a dashed tear line, then the service name, and a line of facts with small icons (date, start time, room). A lamp with a word sits beside the name and wraps under it when narrow: "Crew room open" (accent wash, solid dot), "Read only after pack-down" or "Archived" (grey, ring, outlined dot). Never red or green: none of these is a live state or a fault. The header reads "Traditional crew" (the ticket carries the date); the rail row shows the service over "11:00 am · Sun, Dec 6" (and "Read only").
- **Cover lines** (`CoverLines`): system rows, not bubbles, in one rounded group with hairline gaps on `--sf2`. Each row: a small square lamp in the job's colour (a dot while open; an outlined lamp with a tick once covered), a caps word ("Open", "Covered"), the sentence, and at most one action at the end ("I'll do it", which takes the job at once with Undo in the toast, or a leader's "Find cover"). Rows rise in, 44px under `pointer: coarse`, and wrap their words under the lamp at 320px and in Large text.
- **Read only:** the composer gives way to one quiet line, "Read only after pack-down. The words stay here for the crew until Wednesday." (archived: "This crew room is archived. Leaders can still read it."). The composer's placeholder in a crew room is "Message the crew".

### Changing conversation (2026-12-05)

A change of room or direct message is a swap in place, not a change of page: no slide, no cross-fade, no skeleton, and nothing arrives late that moves the messages. The frame (rail, header position, message bar) holds still and only the words change. A new strip, bar or column in a room must be there on the first paint (from the tab's copy, `chat-extras.ts`) or take no room until it is. Entering and leaving Chat keeps the ordinary page transition.

### Chat redesign: a channel-list layout (2026-12-05)

Nathan asked for chat to work like Discord's interface: channel list, rows not bubbles, a header bar of tools, a people column, and a person's card. It is an original look on the hub's own tokens, Geist and colours: never Discord's names, logos, brand colour or pixel layout. References (patterns from several, a copy of none): Discord (channel categories, rows, hover bar, people column, profile card, user panel), Slack and Linear on Mobbin (header tools, quick reactions first, the ••• menu), ChatGPT and Copilot (round Send), Telegram (unread notch and count), and the local UI catalogue's chat-detail screens (Bumble, Bump) for tinted initials. Server logic is unchanged; `semantics.ts`, `icon-paths.ts` (`hash`, `cog`, `thread`, `copy`) and `chat-ui.ts` (`roomSem`, `toneOf`) gained small helpers.

| Element                              | What it is now                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rail (`RoomRail`)                    | "Browse rooms" (the switcher, `Ctrl K`), "Mentions and replies" and "Ask the leaders" pinned above a hairline, a `dms` snippet slot for direct messages later, then collapsible categories in small caps with a chevron (Pinned, This Sunday, Everyone, then AV, Creative and Worship each holding its Leaders room, Other teams shut by default). A collapsed category still shows its open and unread rooms. Rows: `#` for a room, a lock for Leaders and asks, a calendar for a Sunday crew; the open room a filled `--accbg` pill; unread rooms bold in full ink with a small notch on the rail's edge and a neutral count (never red). "Rooms and shelf" and "Chat oversight" at the foot, then the person's own panel (their initial, first name, a settings cog) from 1024px. |
| Create a room (`CreateChannel`)      | A + on a category heading, only where `mayCreate` allows (leaders anywhere, a team lead in their own team, Everyone for leaders). A narrow sheet: room name, and "Where it goes" when there is more than one place. It posts to the existing `room` action on `/my/chat/manage` (`createRoom` re-checks), then opens the new room. Rooms have no topic field yet, so the sheet asks for none.                                                                                                                                                                                                                                                                                                                                                                                        |
| Header bar (`ChatRoom`)              | `#` (or lock, or calendar), the name, a hairline, then who can read the room as the topic line. At the end: Pinned (a count on the icon's corner), People (toggles the column; `aria-pressed` from 1280px, a sheet below), Search (the hub's search), and for custom rooms a person may manage a ••• "Room settings" menu (Rooms and shelf, Archive this room through the existing `archiveRoom` action with a confirm). Rename and topic need server support first. Phones drop the topic line.                                                                                                                                                                                                                                                                                     |
| Messages (`MessageList`)             | Rows, not bubbles. A run starts with a 32px tinted initial (`ChatAvatar`, `toneOf`, never a status hue), the first name in that tint (a button that opens the card) and a muted time; later rows in the run have no avatar and show their time in the gutter on hover or focus. The whole row takes `--sf2` on hover and focus. Day lines are a ringed pill on a hairline; the "New" line is an accent hairline with a tag. Team or role chips need the writer's team from the server, a later step.                                                                                                                                                                                                                                                                                 |
| Hover bar                            | Top end of the row: three quick reactions, More reactions, a hairline, Reply in thread, and a ••• menu (`ui/Menu`: Pin, Copy text, Report to the leaders, Hide, Take down; the danger ones last). It opens on hover and on focus; on touch a long press or the run's More button opens the same actions in a sheet (that button rests at the row's end and adds no height).                                                                                                                                                                                                                                                                                                                                                                                                          |
| Reactions                            | Pill chips with the emoji and a count; yours on `--accbg` with an inset accent edge; a trailing add chip.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Pictures and GIFs                    | Inline under the words with rounded corners, sized from the stored box (one picture a message today; a mosaic waits for messages with several).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Composer                             | One wide rounded field on `--sf2`: + (a picture) at the start, the words ("Message #AV"; crew rooms "Message the crew"), then GIF, emoji and a round Send. On focus it lifts to `--card` with an inset accent ring. An empty field keeps its hint on one line. Replies stay in threads, so there is no reply banner. Read only rooms show a calm line instead.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| People column (`MemberList`)         | A right column from 1280px (shown by default, toggled from the header), a sheet below that. Headings with a count ("In this room: 2"); today one group, the first names already seen here (writers and reactors). Each row is `ChatAvatar` with a `presence` slot (drawn only when given, with words for screen readers) and the first name. Groups by role and team wait for a served member list.                                                                                                                                                                                                                                                                                                                                                                                  |
| Profile card (`ProfileCard`)         | From a name in a message or the people column: a strip in the person's tint, the initial, the first name ("You" on your own), where they were seen, and Mention (puts @name in the field). "Message" appears only when a caller passes `onmessage`, for direct messages later. No contact details.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Thread column                        | One line, level with the header bar: "Thread" then "in AV". It takes the right column's place while open.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Talk about this sheet (`ChatThread`) | Keeps its bubbles (a short side conversation in a sheet), with the same tinted initials, day pill, accent New line and round Send.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

### Reports and chat oversight (2026-12-05, step 4)

- **References used** (Mobbin and the local UI catalogue; patterns from several, a copy of none): Slite's "Reported answers" (one list for admins, state words, who sent it shown to admins only), Searchable's "Report a bug" sheet (a short optional field, Cancel and one primary Send), Klaviyo's review list (each item a quoted card with its state and one quiet action) and Canny's portal (headed cards over an admin table of counts). The catalogue had no moderation screens worth borrowing.
- **Report to the leaders** (`ReportSheet`): a narrow `Sheet`. The message as a quote (`--sf2`, a `--ring-w-3` rule in `--ln2`, "Sam wrote"), then one line beside the `flag` icon saying who sees a report (leaders only, never the writer or the team), an optional `Field` textarea "What is wrong with it?" (300 characters, counted), and the footer Cancel plus primary "Send to the leaders". After sending, the same sheet rises into a check mark, the answer (`REPORT_WORDS`: "Sent to the leaders. Thank you for telling us.", or that the leaders already have it) and Done. Refusals are `--warn` words under the field, never red. It sits in the room's message menu and hover pill (`flag`), and as "Report" in a thread's run foot beside Take down; never on your own message.
- **The Needs you row** (`chat`, `need-chat`: flag, orange, "Reported message"): one row per open report, decided in `QueueDecision` with the same quote figure, a `dl` of Reported by (first name and how long ago), Reason and, when it changed since, Now. Actions: Hide the message (only while it shows), Keep it (Close the report once it is gone) and Open the room. A toast says what happened.
- **Chat oversight** (`/admin/chat`): a dashboard, edge to edge. A four-figure `KpiStrip` (Rooms, Messages showing, Open reports in amber only when above zero, Taken down or hidden with "1 by the writer, 1 by a leader" under it), then two full-width `.dash` cards (polish, 2026-12-05: the Rooms table used to share its row with a mostly empty Open reports card and hid half its columns). Rooms (`chat/OversightRooms`, `s-12`, a flush `DataTable`: room, kind in plain words ("Team room", "Made by a leader", "Leaders only", "Shoot"), counts, last message; the whole row opens the room). A column that would say nothing in every row is left out: the warn Reports chip while nothing is reported, the neutral "May read" chip while under-18s are not in chat, State while every room is open. One quiet line under the table says what that means ("Under-18s are not in chat while their setting is off."). With a report open the header says "1 report is waiting on Today." and holds the one primary, "Decide on Today" (docked on a phone); there is no separate reports card. Then Taken down and hidden (`s-12`, quoted cards with "Taken down by the writer" or "Hidden by a leader", how long ago, and a quiet `sm` Show again with the `history` icon for hidden ones). On a phone the cards stack and the table becomes `ListRow`s with the report chip as status. Counts only; rooms are ordered by open reports then recent activity, never people.

### Pictures, Ask the leaders and the live sheet (2026-12-05, step 5)

- **References used** (Mobbin first, then the local UI catalogue; patterns from several, a copy of none): Slack's and ChatGPT's composers (the attached picture as a thumbnail tile above the field, a round corner button to remove it), the catalogue's "Smooth chat input and attachment" interaction (the tile expands in, the field never jumps), the catalogue's Infi gallery (a picture opening into a lightbox with arrows), Braintrust's "Conversation access" (who can read it, said in plain words before anything is typed), Expensify's inbox (a list of asks with a quiet status chip), and the hub's own `GalleryGrid` dialog.
- **A picture in a message** (`PictureTile`): inside the bubble, `min(100%, 18rem)` wide, its ratio from the stored size clamped to 0.6 to 2 (no layout shift), at most 20rem tall with `object-fit: cover`, `--r-sm`, `--ring`, a grey well (`--sf2`) while loading and a `--dur-2` fade in. No shimmer. It is a button labelled "Open picture: <alt>"; hover scales the picture 1.02 (none under reduced motion). A caption sits under it as ordinary message words.
- **The composer:** an "Add a picture" `IconButton` beside the emoji and GIF buttons, paste to attach, and an attach tile above the field (`transition:expand`, thumbnail `in:rise`) with "Picture ready" and "Add words as a caption, or just send it." Its round remove button has a 44px hit area under a coarse pointer. Send is enabled with words or a picture.
- **The viewer** (`PictureViewer`): a native `dialog` (top layer, focus kept inside), the picture at its own ratio on a dark veil, who and when above it, "2 of 5" beside who and when, the caption below, round previous and next buttons at the sides from 640px and under the picture on a phone, Left and Right arrows, Esc. A leader with library rights gets a quiet "Move to the media library" (then an "In the library" mark). Entry is a short scale from 0.97 with a fade; a fade only under reduced motion.
- **Ask the leaders** (`/my/chat/ask`, `AskStart`): one card on a measure. A `lock` badge, the heading "Something you would rather not say in a room?", the who-reads line in `--ink2`, three facts each beside an icon (every leader sees it together; nobody else can read or search it; nothing is emailed), prompt chips that only fill the field, then the field and Send. In the rail it is its own row under Mentions, a `lock` tile and a second line "Only the leaders can read it"; leaders get an "Asks to the leaders" group whose rows show the asker's first name and a neutral `Waiting` chip (never amber or red). Its Needs you row is `need-ask` (chat icon, indigo, "Ask the leaders").
- **The live sheet** (`LiveChat`): a secondary `sm` "Crew chat" button in `LiveNow`'s top row (the word hides below 720px, the label stays), with a neutral count pill (`--sf2`, `--ring-firm`, `--t-xs`) and never a pulse or sound. It opens a right-side `Sheet` ("Traditional crew", close "Back to the cues") holding `ChatRoom embedded`: the who-reads line instead of the header, no ticket, no threads, the room at `min(70dvh, 40rem)`. Opening it shuts the other live sheets; Big cue shuts it.

### GIF search tab (2026-12-05, step 6)

The GIF sheet (`GifShelf`) gets two pill tabs, Search and Team shelf, only while GIF search is on (`page.data.gifSearch`); off, it is the shelf alone. `GifSearch` is a search field over a masonry of playing GIFs (two columns, three from 640px) with a polite status line, "Show more" and "Powered by GIPHY" at the foot. Tiles are real buttons (44px minimum), a roving tab stop, arrow keys, Home and End move through the grid, Down from the search box enters it and Up from the first row returns. Pictures are `GiphyGif`: sized from width and height so nothing shifts, looping in the grid as other chat apps do (Nathan, 2026-12-05; `loop`), stills under reduced motion, a few loops then a still in messages. Tokens only (raw count unchanged); the selected tab uses `--accbg` and `--acc` with a ring, never colour alone.

### Direct messages, presence, profiles and a larger chat (2026-12-05)

- **Scale.** Message words `--t-md` (through `--chat-text`, so Large and Compact still move it), names `--t-md`, times `--t-sm`; avatars 40px in messages (`ChatAvatar` `md`), 32px in the rail and people column (`sm`), 96px on the profile card (`lg`); more space between message groups (`--s-5`). Rail rows at least 40px (`--s-10`, 44px under a coarse pointer), names `--t-base`, category headings `--t-sm`. The composer is 48px tall with `--t-md` words, the header a little taller with the room name `--t-lg`, reaction pills 28px with `--t-sm`. No new tokens.
- **Presence dot** on a face: online is a filled `--acc` dot, idle a half disc, offline a hollow ring; always with the word in a tooltip and for screen readers ("Online"), never red or green alone. Never a "last seen" time.
- **Profile card** (`ProfileCard`, 26rem sheet): the directory's own fields for a `team.directory` viewer (banner in the person's hue, the face, first name and last initial, team and role chips, bio, "what I do", a fact, contacts only as the directory shares them), then "View profile" (the directory page) and "Message" (adults only, while `chatDirect` is on; the server refuses anyone else with the same words). Anyone else gets the plain card with no link.
- **Chips** beside names in messages: "Leader" or the person's first team; in the people column a leader's tag, then every team they are on; never Youth (it would hint at age).
- **People column** grouped Leaders, then each team, then the rest, each heading with its count; offline people are quieter, never hidden.
- **Direct messages** in the rail: a "Direct messages" category with a + ("New message", a picker of first name and last initial, at most nine others), "All conversations" (`/my/chat/dm`), then each conversation with the person's face and presence, or a group glyph with "N people". Group names default to first names; "Name this conversation" and "Leave conversation" sit in the room's settings.
- **Chat settings** open from the cog in the person's panel as a small sheet of self-contained sections (`chat/settings/PresenceSection.svelte`: Invisible), ready for a fuller settings menu.

### Chat on a phone (2026-12-05; one plain list since 2026-12-06)

Nathan, 2026-12-06, after walking the hub on his phone: no rail of circles down the left. The chat's first screen is one page, a plain list of channels under category headings, unread counts at the right, one tap into a room. References: Slack's iOS home (Channels and Direct Messages as two headed, collapsible lists of `#` rows, "Add channel" inside the list) and Otter's channel list, both on Mobbin; Bevel's side list for the quiet tools row above a small-caps heading. The local UI library was searched too and has no grouped channel list (its nearest are Notion's private pages list and Height's sidebar). Patterns only, on hub tokens: never another product's colour or logo.

- **The list** (`/my/chat` below 1024px): the same `RoomRail` the wide layout draws, every row showing (the frame passes no `area`). "Chat" in `--t-xl`, "Browse rooms" (Jump to), then Mentions and replies, Saved messages and "Ask the leaders" above a hairline, Direct messages (only with `chatDirect`), then each category in small caps (Everyone, each team with its Leaders room inside, Asks, Other teams shut). A row is glyph, name, and a neutral count pill at the right when unread (bold name and a notch too, never red). Rows are `--row-phone` tall.
- **Making and archiving a room** is in the list itself: a + at the end of a category heading where the person may make one there, and for anyone who manages rooms a "Manage rooms" row at the end of the list with "Make a room or archive one" under it (Chat settings, Rooms: Archive asks first, and the words stay for leaders).
- **Shelved, not deleted** (`PlacesStrip`, the area panel): the strip of round tiles, the coloured band and `?area=` are drawn by nothing; `PlacesStrip.svelte`, `RoomRail`'s `area` prop and the layout's `chatAreas` counts stay so they can come back. An old `?area=` link just opens the list. Never bring a second column back to the phone's chat home without asking Nathan.
- **Fewer rooms** (same day): one channel per team, and a room exists only because a leader made it. The rooms that appear by themselves are shelved by `SHELVED_ROOMS` in `src/lib/chat.ts` (REFERENCE.md "Team chat", "Shelved rooms"), so the list has no "This Sunday" group and no made categories.
- **Messages** (`/my/chat/dm`): its own screen on a phone, a back arrow to the list beside the title; "Messages" in `--t-xl` with Find and a filled + (New message), a sideways row of recent people (96px faces with presence on a `--sf2` tile), then conversations: face (two stacked for a group), name `--t-md`, the newest line ("You: ..."), and a short age on the right ("11d", "3mo"; the words are read out).
- **Room screen**: back, then "# name ›" with "N online" and a dot under it; tapping the name opens room info (pinned messages, the room's settings, then the people), so Pinned and People leave the tool row and Search stays. The day line is already a date on a hairline. The composer is one large pill: + at the start, GIF, emoji, a voice slot (`Composer` `voice` snippet, for the voice rooms work) and Send at the end; it squares off while a picture waits.
- **Your panel** (`UserPanel`) sits at the foot of the chat home and Messages: face with presence, first name and chip, the status word (Online, Idle, Invisible), a bell (Mentions and replies) and Chat settings; tapping the name opens the settings too. It is not on a room screen, where the composer owns the foot.
- **Replies** in this hub are threads ("N replies" under a message), so the inline "replying to" preview line does not apply.
- The hub's tab bar stays; every control is 44px under a coarse pointer; nothing scrolls sideways at 320px except the recent-people row, which scrolls on its own.

### Voice rooms (2026-12-05)

Discord's voice channels are the reference pattern (people listed under the room, a docked bar above the user panel), drawn in the hub's own look. "Join voice" is a small secondary button at the start of a room header's tools, replaced by "Leave voice" while in that call and by the calm resting line when the month's minutes are used. Under the room's rail row, `VoicePeople` lists who is in: rows at least 40px (`--s-10`), a 32px avatar (`ChatAvatar` md) in a ring span, the first name, "(you)", and "Muted" with the mic-off icon. Speaking is a 2px `--acc` outline round the avatar (`--dur-1` fade with motion, simply on or off under reduced motion) plus ", speaking" for screen readers; never colour alone, never red or green. On a phone (Discord mobile is the reference) the composer pill's last button on the right is a 44px waveform (`VoiceJoin variant="composer"` in the Composer's `voice` slot before Send, hidden from 1024px): Join voice, Hold to talk in a push-to-talk call, Mute in an open one. While connected the compact `VoiceBar` sits over the composer pill in the call's room (room, Mute, settings, Leave, and a full-width Hold to talk in a crew room; Deafen stays in the rail) and at the top of other chat screens. `VoiceBar` docks at the foot of the rail above the person's panel: the room name over a connection word, Hold to talk in a push-to-talk call, then Mute, Deafen, settings and Leave, each at least `--tap` (44px), icons with labels and tooltips, pressed states as `--sf2` with a ring. Hold to talk fills with `--btn` and says "Talking": no pulse, no sound. The bar is layout, not an overlay, so it never competes with a toast, tour or moment. `VoiceSection` (in a right sheet today) uses `Field`, `Segmented` and `Button` only, with a level meter on a `--sf2` track. Live Sunday's `LiveTalk` sits in the live bar's top row beside Crew chat and hides its word below 720px like the Screen button.

The call view (`VoiceRoom`, `VoiceStage`; Discord voice and stage channels as the reference, audio only) replaces the room's message column while the person is in its call and has it open. Tiles: `data-hue={toneOf(name)}` faces on `--huebg` (never red or green), a `ChatAvatar lg` centred, a `--sf` name chip bottom left, "Speaking" and "Muted" chips top right (words always, so colour is never alone). Speaking also draws a 2px outline in the tile's `--hue` that fades with `--dur-2` and simply shows under reduced motion. Up to 8 people the grid is all tiles (`auto-fill`, 128px minimum so a phone keeps two columns, 192px for one or two); past 8, a "Speaking" row of tiles, then "Listening · N" as 80px seats with a `ChatAvatar` and first name. The header strip names the room and counts people and speakers, with a "Messages" button. The dock is centred: `--sf2` pill buttons at least `--tap`, pressed states with `--ring-firm`, and Leave as a neutral `--sf` pill with a ring and the word "Leave" (never red). The call pane is a size container: under 560px of its own width the dock's words fold to icons with their labels kept for screen readers, except Leave. From 1024px the room's messages sit beside the call in a 352px column (`ChatRoom embedded`). The rail's voice bar is icons with labels and tooltips; its status line carries the words ("Connected, muted"), and its room name is a button that opens the call.

### Small manners (2026-12-06)

- The hover bar is never cut off: on the topmost row in view it drops into the list. One bar
  shows at a time, the hovered row winning over one that kept focus.
- A refusal in a chat sheet (poll, edit, link, schedule) goes as soon as its words change.
- An empty direct message takes the cursor, except on a phone.
- Posting in a room puts the "new messages since you were last here" bar away.
- Chat settings offers nothing that is switched off: no Voice while voice rooms are off, and
  the privacy part is plain "Privacy" while direct messages are off.

### Chat settings, the message bar and the picker (build A1, 2026-12-06)

Nathan's Discord phone screenshots, the Slack attach sheet on Mobbin (camera tile, recents, an action row) and the UI catalogue's Perplexity attachment menu and Airbnb sheets were the references: patterns only, no Discord purple or logo, hub tokens throughout (the `ui:tokens` count did not rise).

- **Chat settings** (`/my/chat/settings`, `MySettings`, `LeaderSettings`): a full-screen page (`--z-top`) over the frame. From 1024px a quiet left column (`--sf`) lists the sections under "You" and "Leaders", each with a small tile icon; the chosen section sits beside it on `--card`, its title and one lede line, then `SettingsGroup`s of `SettingRow`s. Choices are `Segmented` controls and selects that save as they change, with the row's small "Saved". Close (a round X with "Esc" under it) and Esc go back to the chat page the person came from. Below 1024px it is a stack: the list (list-height rows with a chevron, Close at the top), then a section with "Chat settings" as its Back.
- **The message bar** (`Composer`): one pill (`--sf2` with a ring; the accent ring while focused) with round 40px tools (44px under a coarse pointer): + on a raised disc that turns 45 degrees into an X while its sheet is open, the words, the emoji button that becomes a keyboard (accent tint) while the picker is open, the voice slot, Send. A reply line and a picture waiting to go sit over the pill as quiet `--sf2` strips (thumbnail, "Describe the picture", "Hide behind Tap to show"; a spoiler blurs the thumbnail).
- **The + sheet and the picker** are popovers over the bar from 1024px and the one bottom sheet (drag handle) below. The + sheet is a grid of square picture tiles (three across, four in the popover, a "Library" tag on library pictures) over one soft tray of equal actions, icon over word. The picker has segmented tabs (a raised pill on a soft track; arrow keys, Home and End), one search box per tab, GIF category tiles in two columns with a dark scrim label (AA on any picture), and a round star in a GIF's corner (gold, with the state in its label, never colour alone).
- **In messages:** a reply starts its own run with a small curved connector (`.elbow`, a hairline) and one line naming the first name and the first words; quote lines have a `--ln2` bar; inline code is `--mono` on `--sf2`; a spoiler is a solid pill "Spoiler, tap to show" that keeps the words' width. Compact density tightens rows and hides faces, Roomy adds a little space, and faces can be turned off (`data-chat-density`, `data-chat-avatars`, `data-chat-spacing` on the frame).

### Chat: composer and keys (chat parity, package 1, 2026-12-11)

References (patterns only): Slack's web composer (formatting row, helper row), Discord's autocomplete card (photo, name, role, one row highlighted, Tab or Enter accepts) and the UI catalogue's command-palette lists; the hub keeps its tokens, Geist and motion.

- **Suggestion card** (`SuggestList`): one card over the field (`--card`, ring, `--e-3`, `--z-menu`), up to 8 rows (`--input-h`, `--tap` under a coarse pointer), a quiet heading ("People in this room", "Rooms", "Emoji", "Commands"), the highlighted row on `--accbg` with an Enter hint (mouse only). People wear `ChatAvatar` with its presence dot and a role chip; rooms an `IconTile` and their team; emoji the glyph and `:name:`; commands `/name`, a mono hint and one line. It rises in with `rise` and never moves the field.
- **Format row:** a floating toolbar of eight 32px buttons over selected words (B, I, S struck, code, link, quote, bullets, numbered), `--card` with a ring; every button has a label and its key; mouse only (`display: none` under `pointer: coarse`, where the + sheet gets a "Format" row of 44px buttons).
- **Reply bar:** the "Mention them" switch is a small pill button (`aria-pressed`): @ and On or Off, accent wash when on.
- **Edit in place:** a field with an accent ring where the words were, "Enter to save, Esc to cancel" in `--t-xs` under it; Save and Cancel buttons only under a coarse pointer.
- **In messages:** code blocks are a `--sf2` box with a ring, mono, scrolling sideways inside itself, Copy at the corner (on hover and focus, always on touch); lists indent `--s-6`; room links are accent pills; one to three emoji alone use `--t-xl`. The focused message shows its toolbar and a 3px focus ring inside the row.
- **Drop overlay:** one `--card` veil inset `--s-2` over the message area with an accent ring and the words "Drop to add to #room"; it ignores the pointer so the drop lands on the room.

### Chat: the message list (chat parity, package 2, 2026-12-11)

Copied behaviour (keys, order, timing, feedback), never either product's look.

- **History:** the list opens on the latest 60; scrolling near the top, or the "Show earlier messages" button, adds pages of 50 above. A skeleton floats over the top while a page loads (it never moves a row) and the scroll position is held by the height added. The first message shows "This is the start of #room" (`RoomStart`: tile, topic, who can read it; a direct message shows the person's face and a profile button). A link to an old message loads the page around it; while you are away from the present a bar says "You're viewing older messages" with "Jump to present", and the list pages down as you scroll.
- **Unread furniture:** "N new messages since 10:14" with Jump to first unread and Mark as read; "Jump to the latest" carries a count and an @ mark when a new message mentions you. A sticky day pill (the day of the top message) and every day line open Jump to date.
- **Hover bar:** three quick reactions are the person's own most used (`frequentEmoji`, else the fixed three), add reaction, reply, thread, save, more. Hold Shift and the reactions swap for Copy link, Mark unread from here and (own) Take down now. Message hover keys count for 1.5 seconds after the pointer last moved, so a key never lands on a message the pointer only passed over.
- **Right-click menu and phone sheet:** six quick reactions and "more" in one row, then Reply, Reply in thread, Forward; Copy text, Copy link; Save, Pin, Mark unread from here; Edit; the room's other items; Report; danger items last (`chat-menu.ts`). The phone sheet shows the reaction row first and Reply, Forward and Save as three large buttons. A swipe left replies (the glyph follows the finger); a double tap reacts with the first quick reaction.
- **Take down asks first,** with the words in view; Shift+click and Shift+Delete skip the question. Unpin asks the same way.
- **Mentions:** a person's @name is a button that opens their card, a small card shows on a half-second hover, and a message that mentions you gets a tinted wash, a left bar and an @ mark (never colour alone).
- **Times:** "Today at 10:14am", "Yesterday at ...", then dates; the full date and time on hover; "(edited)" shows the edit time on hover.
- **Reactions:** a changing count rolls, your own reaction pops once (neither on first paint, both off under reduced motion); Shift+click in the picker keeps it open.
- **System lines** (hub lines) are a quiet centred line with an icon, never a bubble. Reply quotes only the selected words when some are selected.
- **Forwarded** messages are drawn with a "Forwarded" label (who, room, time) and a note above; the copy is a snapshot.
- **Screen readers:** the list is `role="log"`; a new message at the end is said once, politely.

### Chat: the room list, switcher and connection (chat parity, package 3, 2026-12-12)

Copied behaviour (keys, order, timing, feedback), never either product's look.

- **Rail rows:** the name goes bold with a dot for plain unread; unread that names you is an @ count in the button colours, apart from it (never red: red is status only). A pencil beside a room with a draft, a struck bell and the lightest ink the kit allows (`--ink3`, never opacity) for a muted room, so contrast stays AA. A fold (chevron) is remembered per person.
- **"New mentions" and "New unreads":** a pill over the top or bottom edge of the list while such a room is scrolled out of view, mentions first; it fades in with `expand` and scrolls smoothly (instantly under reduced motion).
- **Direct message rows:** 32px face, or two 24px faces overlapped for a group, then name and one quiet line (people count, last words). The hide button replaces the dot on hover and focus and is always there under a finger, where the row keeps a 44px gap for it.
- **Jump to:** one field, one list; the first row after opening is the room you came from, tagged "Back to this one". An @ count or unread pill ends each row. Hint line: up, down, Enter, @ people, # rooms, Esc.
- **Typing line:** one line high (`--s-5`), always there so the list never moves; words only, no animation; `aria-live="polite"`.
- **Connection bar:** a slim neutral row (`--sf2`, ink words, a clock glyph) spanning the whole Chat frame under the top, in at `expand` pace; on a phone it sits over the room list or the room. Not red.
- **Waiting messages:** a line you sent while offline stays in the list dimmed with "Waiting for the connection" and Edit.
- **Keyboard:** one Tab press shows the focus ring; each of the three lists is one Tab stop; F6 moves between the four parts.

### Chat: threads, status, search and the viewer (chat parity, package 4, 2026-12-12)

Copied behaviour, never either product's look. Everything below uses tokens and the shared `Sheet`, `Button`, `Field`, `IconButton`.

- **Thread footer:** up to three overlapped `xs` faces, then "N replies" in the button colour, then "Last reply 2 hours ago" in `--t-xs` quiet ink; it wraps under 480px rather than clipping. "Not following" shows beside it when you unfollowed.
- **Thread panel:** a quiet bar with Follow or Unfollow thread and the "Also send to #room" tick above the composer; the tick is a real checkbox with a label.
- **Threads row:** after Mentions in the rail, a count pill when followed threads have unread replies; the page is one plain list (a dot and the word "new" on those with news, never colour alone). On a phone it is a row in the one list, never a second column.
- **Own panel** (`OwnPanelSheet`, from the rail's name): status emoji row, words, "Clear after" select, Presence (Online, Invisible, Do not disturb) behind one row, Pause notifications buttons. A paused or Do not disturb word replaces "Online" on the rail.
- **Search panel** (`ChatSearchPanel`, `data-chat-region="search"`): beside the room from 1024px (it takes the people column's place, one column at a time), a `Sheet` below; chips are toggles with a text state; results are one plain list, matched words in `<mark>`; Escape or the Close button leaves it. F6 reaches it like the other regions.
- **Picture viewer:** the zoom controls are labelled buttons as well as wheel, pinch and double-click; it honours reduced motion.
- **People column:** headings read "Leaders, 2", "Online, 3", "Offline, 8"; the find field is quiet and sits above the first heading.
- **Quiet lines:** `pin` and `rename` hub lines use the existing centred system-line style.

### Chat: notifications and people (build B, 2026-12-05)

- **Chips** carry a word always: a leader tag, the team, a trained job (filled) or a learning job (outlined, "Sound, learning"), "New" (outlined). Hues come from the shared `data-hue` tokens through `hueOf`; never red or green. The member list shows a leader's tag beside the name and the person's team chips (outlined, one per team) under it, never reward badges (2026-12-12). A name takes the top chip's hue.
- **Profile card**: avatar, name, status line, chips, and no level, XP or badges (those stay in the Academy); a "Mute for me" button sits with the other actions. No sorting, no counts of people.
- **Room header**: a bell menu (All, Highlights, Mentions and replies, Nothing, and mute for an hour, a day or until I unmute). The unread bar sits above the list: one line, two quiet buttons, no red, dismissed by Mark all as read.
- **Toast**: first name, first words, an "Open" action; the tab title takes "(3) " in front; Sound is off by default and is two soft notes under 0.4 seconds.
- **Home card**: a headed `Card` with up to two `ListRow`s (what is waiting, the latest announcement); nothing when empty.
- **Saved messages** page uses the Mentions list's row shape with a Remove button at the row's end (44px under `pointer: coarse`).

### AI helper replies (build D, 2026-12-05)

`ChatAiPanel` draws each reply as a card above the message bar: "Hub", the tag "From Hub (AI), check it" (accent text on the accent tint, AA), "Only you see this", and a Dismiss icon button. Cards rise in (`rise`, fades under reduced motion), stack in a region capped at 45vh that scrolls, and live only in the page: nothing is posted or kept. Waiting is plain words ("Working on it"), never a spinner or a pulse; an `aria-live` status line says when it is done. Answers show sentences with small source numbers and a numbered list of source links; Catch me up is a short bullet list; a panic card shows its own steps; guide drafts and briefs are editable fields (Title, Summary, Guide or Draft) with one action each (Save as a draft guide, Copy the draft). Entry points are small: "@Hub" in the bar, "Catch me up (AI)" and "Draft a brief (AI)" in the room's ••• menu, "Find a panic card (AI)" and "Make a guide draft (AI)" in a message's ••• menu. Only tokens; fields and buttons keep the 40px and 44px coarse controls.

### Files, link previews, polls, event cards and voice messages (build A2, 2026-12-06)

References: the Slack and WhatsApp attachment trays and poll cards on Mobbin, Discord's link embeds and the UI catalogue's file rows (patterns only, hub tokens throughout).

- **Files in a message** (`ChatFiles`): pictures as a mosaic (one wide, two side by side, three as one tall and two, four as a square, "+N" on the fourth tile over more); each opens in the room's picture viewer. Other files are rows on `--card` with a kind tile (icon and word, never colour alone), the name, size or length, and Open (pictures, audio, video, PDF) and Download. Video and audio use the browser's own controls.
- **The tray** (`Composer`): files waiting to go sit over the pill as one `--sf2` strip, a row each with its kind tile, name, "Sending, 40%" with a thin progress bar, then the size; Remove on each. Send waits until every file is up. Dragging files over the bar tints it and says "Drop files to add them".
- **Link preview** (`LinkPreview`): a card with an accent rule at the start, site name, title, two lines of description and the thumbnail; a video shows a round Play over the thumbnail and turns into the player only on a press. The writer's round X removes it. A hub link is a slim card naming the place.
- **Poll** (`PollCard`, `PollMaker`): options are full-width rows with the share as a soft bar behind the words, the count and a tick on your own choice; "Closes in 2 days" or "Closed"; hidden counts say "Results show when it closes". Suggest an option is a quiet field at the end.
- **Event card** (`EventCard`): a kind tile, title, when and where, Going and Maybe by first name, places open, then Yes, Maybe and No as equal buttons (your answer pressed with a tick) and "Open the board".
- **Voice message** (`VoiceNote`, `VoiceRecorder`): a round Play, a slider and the length; "Show the words" folds the transcript open. Recording shows a still accent dot, the time counting, Cancel and Stop: nothing pulses.

### Rooms that make themselves and the Hub's tools (build C, 2026-12-06)

References: Slack's channel sections, bookmarks bar and slash-command replies, Discord's forum channels and welcome screens (patterns only, hub tokens).

- **Rail:** after the team groups, one group per category (Info, Projects, Jobs, Learning, Kit, Faith, First Sundays; #cover-and-swaps sits in This Sunday). Each made room has its own semantics tile (`chat-room-info`, `-help`, `-learn`, `-kit`, `-faith`, `-job`, `-first`, `-event`); private rooms (#prayer, First Sunday) wear the lock glyph.
- **Tool strip** (`HubStrip`, under the header): the welcome card (rules as a short list, "I've read this"), then one wrapping row of link pills (bookmarks), the room's rule words ("Leaders post here", "Slow mode: one message a minute", frozen) and quiet text buttons for the people who look after the room (Add a link, Room rules, Schedule, Pack-down note). A due reminder and a command answer are `--sf2` rows with an icon and Dismiss; the answer says "Hub · only you can see this".
- **Hub line:** the writer is "Hub" with a "Hub line" chip and an Open link under the words; never red, never a pulse.
- **Messages:** "(edited)" in `--t-xs` after the words; #help-desk roots carry a chip with the tag and "Answered". Edit, Forward, the shortcuts, Answered and Tag sit in the More menu (no new hover buttons) and open one `Sheet`.
- **Chat settings, Hub lines and tools:** a switch per line kind, Incoming webhooks (the link shown once in a `--sf2` box with Copy), Workflows (room, Starts when, Then, words).

### Chat: search filters, canvases and crew status (build E, 2026-12-06)

- **Search filters:** typed as words (`from:sam in:av-team has:file after:2026-12-01`); the results page shows the ones in use as a row of chips under the box, each with a remove control, and the empty state names the filters. Hub tokens only, 44px chips under `pointer: coarse`.
- **Canvas pill:** first in the tool strip, an outlined pill with a book icon and "Canvas: <title>" (one line, ellipsis). It opens a `Sheet`; the page is read at `--t-read`. Leaders see "Add a canvas" when there is none, and Take it down, Change it and Close in the sheet footer; Save and Cancel while writing.
- **Jump to date:** a text button in the tool strip; a sheet with a date field and Show, then the room's first page from that day, oldest first, first name and time on one line. Taken-down and hidden messages read as their state word.
- **Crew status:** under the ticket in a crew room, one calm sentence and, for people who can see booth lamps, a single lamp with a word. Never red, never a pulse, no countdown.

## Creative home and Sunday brief

- The Creative home keeps the home rule: one lead (the next Photo or Video Sunday ticket), then ONE flush card of `ListRow`s (module `creative`), then the "Go to" tiles. No zero rows, no second lead, never a card per row.
- The brief and Creative help are plain headed `Card`s of `ListRow`s in `page-col`: no station tiles, lamps or `ActionBar`.
- Team directory: a Sort `ChipRow` under the filter chips (see "Team directory"); choosing a sort replaces the address, never reloads.

## Notifications on a phone or computer (2026-12-08)

The same voice as the emails: warm, plain, short, and never another person's name, contacts or
message words (`src/lib/push-rules.ts`).

- Title says what it is; the body says what to do next ("Tap to answer.").
- Icon `static/icons/icon-192.png` (the mark on navy). Badge `static/icons/badge-96.png` (the mark
  in white on nothing, for Android's status bar; `node scripts/render-brand-assets.mjs badge`).
- One button, a verb ("Answer", "Reply", "Read", "Find cover"). It opens a page and does nothing
  else, so its words must never sound like the answer itself ("I can cover" would). iPhone shows
  no buttons; the tap does the same.
- One shared tag, so they never pile up. It buzzes again except for ordinary room chat.

### Practice page (2026-12-09)

"This week" is the second band tab (`/worship-team/band/practice`). One `Card` per Sunday: a facts list (series, readings, rehearsal, Sunday call), the week's Spotify playlist as the ONE lead action (a primary `Button` with the play icon, only when a leader added a link), then the songs as a numbered `band-list`: title, then a row of `Badge`s (key, a warning badge when the recording is in another key, tempo, "Your key"), then a quiet line with the recording and chart links, then the arrangement notes. "I've learned the set" and, for choir members, "Can you sing with the choir this Sunday?" sit under the list. Built from `ui` parts and the `BandPage` classes only (no page CSS); phone first, one column, nothing sideways. Design references (Mobbin, iOS, 2026-12-09): Suno "Best of v6" playlist page and YouTube Music playlist screens (one prominent Play-style action under the title, then a track list with a muted meta line per row), Instagram's music list (title over a quiet meta line); the setlist-specific chips (key, tempo, key differs) are original, the hub's `Badge`. The playlist also shows as a small secondary `Button` in `BandSetlist` on AV's This Sunday and as a card on the worship home.

## Band desk (2026-12-09, step 2 of the worship band rota)

- The Band destination (its own since 2026-12-10, led from the Worship workspace: "Lead group and Hub settings"), two tabs since 2026-12-11, Band rota (Schedule, Setup) and Band people (People, Choir, Sign-ups), in `admin-nav.ts` (caps `band.read`, `band.people`, `band.manage`). Built from `ui` parts only (`Table`, `Card`, `Sheet`, `Field`, `StatusChip`, `Button`, `AutoGrid`) and tokens; no new raw values.
- Schedule from 1024px: the `Table` grid with services across and seats down, the seat column sticky, a seat a 40px button (`--ctl`, so 44px on touch) holding a name, or a dashed "Open" chip. Below 1024px: one Sunday at a time (a Sunday select with Earlier and Later), a `Card` per service listing its seats. Services that do not need the band sit in one card beneath with a "Needs a band" button; Details (call time, rehearsal, notes, needed) is a `Sheet`.
- Each filled seat wears the person's answer beside the name (flow audit package 5, 2026-12-11): `StatusChip` with `state-confirmed`, `state-not-yet` or `state-cant`, the lamp words from `semantics.ts`, never colour alone. A "can't make it" seat counts as open in the column's "Short:" chip. `?day=` (a notice's "Open the Schedule") picks that Sunday below 1024px and, in the grid, scrolls its column into view, tints its heading (`--accbg`) and puts focus there.
- The seat's pick list is a `Sheet`: people who play the position first with their level in words, then the rest; warning words are `StatusChip state="state-check"` beside the name (amber, never red), shown on a held seat too. Nothing blocks a save. After a save a receipt line carries Undo, the same guarded write the other way.
- Colour is always beside a word. "Open", "Not marked as playing this" and the rest are plain sentences; no red for an empty seat. Picks from references: Square's schedule (people against days with an open-shifts row), incident.io's schedule (a cover row above the grid), Mobbin; the local catalogue held nothing for rotas.

- Sign-ups (step 6): a fourth view, "Sign-ups" (`/admin/worship/band/enquiries`, `band.enquiries`), is the AV enquiries board page itself fed the band sign-ups only (the same trick as the Creative board): same stages, cards and detail panel, no new pattern; the Try form's "Worship band" group reuses the existing choice tiles (`music` icon, the accent hue, a word on every tile) and always shows (2026-12-09), as the "Worship" group of the team-scoped form (below, "Teams block and the three-team front door").

- Choir (2026-12-09): a view of the Band destination, "Choir" (`/admin/worship/band/choir`, `choir.manage`), built from `ui` parts only: one `Card` with a select to add someone (opaque keys, first name and last initial) and one small `Card` per person with a quiet "Take off the choir list" button, in an `AutoGrid`. No rota, no seats, nothing red; an empty list is an `EmptyState`. It never shows an address. Check it at 320px like the other Band views.

- Availability and the draft helper (2026-12-10): the desk's header has a quiet "Suggest people" button (managers) that opens a `Sheet` listing, per Sunday, each seat with the suggested first name, level in words, any `state-check` chips and an **Accept** button (a 44px `Button` with the person and seat in its hidden label); seats nobody fits show a dashed "Not yet" chip. The grid has a last "Away" row (a Sunday's away people by first name, "Nobody" in muted text) and each phone card an "Away:" line. Me has a "Sundays I can't make" card: one `band-list` row per Sunday with a secondary "I can't make it" button, or the neutral "Can't make it" chip beside a quiet "I can make it"; a Sunday inside a longer stretch shows "Away, in the dates below" with no button. Built from `ui` parts only, no new tokens. Picks from references (Mobbin, 2026-12-10): Rover's per-day availability (one row per day, one tap, no calendar widget); the band desk's own Square-style grid for the Away row.

Band desk and Creative People, rethought (2026-12-10, `docs/ADMIN-RETHINK-PLAN.md`, last step): every change saves on the press with a toast and Undo (`src/lib/band-client.ts`, each post to the page's own action, which calls the existing writer; a stale answer refuses and the page refreshes). **Schedule**: a seat is a `RowSelect` on the seat (people who play the position first, each with their level in words and any `state-check` warning words in the option, then Open), a held seat shows its warning chips under the select; the pick-list sheet and the receipt line are gone. "Needs a band", the Details sheet's switch and Accept in Suggest people are presses with Undo; the Details sheet keeps ONE Save for call time, rehearsal and notes. A reader without `band.manage` sees the seats as plain words. **People (band)**: one `DataTable` of the band (person with name and email, plays or sings in words, Most a month as a row select, services), "Edit" opens a sheet where each position, Most a month, Services and Note save on the change; "Take off the band" is a row button and menu item with Undo; Add someone is the header's one button (a pick for a Roster or signed-in person, and one small form for a new person). **Creative People**: the same list for the Creative rota: Services and Most a month as row selects (only for people not on the AV rota, as the writer requires), Photo and Video marks with a "Mark Training / Trained" press (up only, so no Undo), "Sign off" in a sheet with the Sunday, "Take off" with Undo. Picks from references: Mobbin's Subframe and AirOps team lists (a role select on the person's row, a toast when it saves) and Square's team members table; this hub's own Roles and Events lists; the local catalogue held nothing for rotas.

## Band seats and numbers in Rota setup (2026-12-14)

- The seats are edited in Rota setup > Jobs (`admin/BandJobs`, a "Worship team" card like the AV and Creative ones: rows with a "More" menu for Edit, Move up, Move down; one side sheet with Name and Part; "Stop using this job" asks first and is refused while someone holds the seat).
- How many of each is on the service types: a "Worship team" group in `ServiceTypeSheet` (`admin/BandCounts`: a stepper a seat, "Not on this one" at 0, a "nice to have" box once a seat is needed, then the usual call time and rehearsal). Others read it as words. It shares the sheet's one Save and "Which dates?".
- Special services have no type, so their band is its own sheet (`admin/BandSpecialSheet`) behind the "Band" button on the "Special services" group. The old Band setup page is gone.

## Band rehearsals (2026-12-10)

- `RehearsalBlock` (member): a bordered section under the seat's facts, "Rehearsal" label, the one-line when and where in `band-lead`, the note quiet, the run order as a numbered list (free items marked "(all together)"), then one row: a neutral chip ("Not yet answered", or "You'll be at the rehearsal" / "Can't make the rehearsal" as `state-check`) and three `size="sm"` buttons, the chosen answer filled. Tokens only. It replaces the plain "Rehearsal" row when a rehearsal is set.
- `RehearsalDesk` (leaders, Setlists): a `details.band-sheet` under each service ("Add a rehearsal" or "Rehearsal: change it or the run order") holding one form (day, time, place, note, Save), the run order with Move up, Move down and Take off buttons (hidden labels name the item), "Add all the songs", a song select and a free-item field, then the answers by first name and the learned line. No drag, no red, no ranking. Picks from references: Mobbin's per-day availability toggle (Rover) for the answer row, and the setlist rows already on this page for the run order.

## Band pages (2026-12-09, step 3 of the worship band rota)

The band's own views in the Worship workspace: one "Band" item (More on a phone) and four `ui/Tabs` through `components/band/BandTabs.svelte`: My Sundays, Band rota, AV crew, Me. Every page is wrapped in `BandPage` (the page column plus the few shared layout classes, so no page carries local CSS: the ui budget) and built from `Card`, `Field`, `Button`, `EmptyState`. Calm words: "Not answered yet", never red; an answer is a plain button and its undo ("Take back my yes", "I can make it after all") sits where the first button was. "I can't make it" opens the cover list in place (first names, no reasons) before the one button that tells the worship leader. Names are first names only everywhere; your own seat on the band rota carries "(you)", not a colour. Design references: Rover's confirm-availability grid (the Me page), Headspace's confirm-before-cancel dialog (the decline step), both from Mobbin; the local UI catalogue had nothing for volunteer rotas.

Band polish (2026-12-10): add and edit forms on Setlists (song, Spotify playlist, rehearsal) open from a secondary `Button` through `band/BandDisclose` (`transition:expand`, `aria-expanded`), never a bare `<details>`. The Me page learning path puts each step in one inline span (number, words, link), so links never sit at the far edge. The leaders' Schedule grid headers carry one short chip ("Short: leader, voice") from `needsShort`, with the full rule said once above the grid.

Setlists (step 4): one `Card` per service, songs as a numbered list with key and tempo in plain words (never colour alone), links open in a new tab, "My key" a small field beside the song and "I've learned the set" one button under the list that turns into "Take back ...". Leaders see Move up, Move down, Take off, Edit and Add a song as folds (`details`) under each song and the list, so the page reads the same for everyone until they open one.

One page per Sunday (flow audit 8, 2026-12-12): the old "This week" tab is now Setlists (`/worship-team/band/practice`): per Sunday the series, call and rehearsal, the playlist, the songs with key and "My key" for a singer on that service, and "I've learned the set". The list page below is "Plan setlists", a tab only `band.manage` sees. The choir's question moved to Worship Overview as "Choir this Sunday", its `figure` the service the choir sings.

Me also ends with "How the band rota works" (a numbered `Card`, the learning path) and "Something not right?" (the four help cards in `PanicCards`), 2026-12-09.

Read first, edit in place (2026-12-10): Setlists is one page for everyone. A leader (`band.manage`) reads the same cards a member does and presses "Edit setlists" in the header (`?edit=1`, read in the page with `viewParam`, never the load, like the full rota's Edit); only then do Move up, Move down, Take off, Edit, the playlist, "Add a song" and the leader's own key field appear on those cards. Each song has a row menu (`use:contextMenu`): Open the chart, Open the recording, and for a leader Move up, Move down and Take off (`menuAction`, the same posts as the buttons). Band rota and AV crew are two aligned columns (`.band-split`: role, then who, a hairline between 44px rows) with an "Open" `StatusChip` (`state-needed`, dashed, words first, never red) for an empty seat and an "n open" figure on the card. A band leader gets a Change link on each Sunday and a row menu on each seat into the band desk's Schedule on that Sunday (`/admin/worship/band?day=`, the day read in the page); someone with `rota.edit` gets the same on AV crew into the full rota's Edit view. Neither page writes anything. On Overview the leaders' card is always there for `band.manage` ("Band needs you" when something waits, else "Band rota" with one calm line), its rows are links to the desk, and every card's way on is its header link, never a dotted run of links under it. Mobbin picks: Calendly's event type cards (one read view, a per-row kebab and copy link), Square Staff > Availability (team member then their days in aligned columns), incident.io schedules (an edit pencil on the schedule itself, not a separate screen).

People and Choir lead with the list (2026-12-10): "Add someone" is the header action (`AdminHeader` actions) and opens one `Sheet` with the ways in (People: from the Roster, someone who has signed in, someone new; Choir: one pick), closing on a save, like the AV Roster. Choir is one flush `Card` of `ListRow`s with a quiet "Take off" and the same post in the row menu; each band person's card has a row menu with "Take off the band" (`menuAction`, the card's own post). Nothing new writes. Mobbin pick: Google Classroom People (the list with an add icon on its heading, empty state inviting the add).

## Split list (2026-12-10)

`ui/SplitList` and `ui/SplitRow`: aligned two columns for facts and short lists inside a card or a
settings panel. The first column is one width for every row (`--split-term`, 11rem): the name, and
a quiet `sub` line under it; the second holds the detail; an optional `end` (one chip or one quiet
`size="sm"` action) sits right beside the detail, never at the far edge of a wide card. Rows are at
least `--row-table` tall with hairlines between them; `flush` pads the rows to a flush panel's edge.
Under 26rem of its own width a row puts the name and the `end` on one line and the detail under
them. `menu` gives a row the hub's context menu (`optionalMenu`) with the actions it offers another
way. Use it where values used to sit at the right of a `SettingRow inline` or a `space-between`
row: Rota setup, the Away check, the Creative rota cards. It is the shared form of the band pages'
`.band-split`. Mobbin picks: Air's site design panel (a label column with the value beside it),
Expensify's report settings (the value under its name, nothing flung right), Intercom's
instructions list (one row, its actions in a row menu).

`SettingsGroup` header (2026-12-10): a grid of icon, title and the chip or action, with the help
under the title, so under 30rem the count chip and an Edit button stay on the title's line instead
of each dropping onto a line of its own.

Away check (2026-12-10, removed 2026-12-11): each group was a `SplitList` (who, then the date and the state in words,
then its one or two `size="sm"` buttons beside them) and every row keeps its menu; "Copy all into
the hub" is the "Only in the rota" card's header action, with its sentence under the header.

## Service page (2026-12-14, `docs/SERVICE-PAGE-PLAN.md`, slice 1)

The calmer pass (`docs/CALMER-HUB-TAKE.md`) on the page for one service date. It is the quiet look, not the console look: labels instead of card headers, hairline rows, two weights, no tinted card and no card in a card; amber only for "Needed". The dark console look stays on the live run, the booth screens and the cue grid. Where this section differs from "This Sunday: your job first", "Cue grid and station tiles" and "Home, This Sunday and the day's pages", this one wins from the slice that moves that page (11); until then those pages are unchanged.

- **Header** (`ServiceHeader`): the shared `PageHeader` (back link "Schedule", title "Sunday 20 December", the `Menu` of plain buttons) with, under it, two bordered arrow buttons (40px, 44px under `pointer: coarse`) and one line, then the You chip, then `Tabs` (drawn only when more than one part exists). The chip is a surface with a hairline ring and the job's colour as a 3px stripe on its inline-start edge; its answer is a `StatusChip` text variant with its word.
- **People** (`PeopleTab`): one section per service under an `h2` with the room and "10 of 12 places filled"; hairline rows 44px (`--row-table`: Compact, Large and touch follow it) in a grid of job, first name, answer; your own row on `--accbg` with "(you)". A team that is not yours is a full-width button row with its count and, in amber, "2 needed"; it opens in place with a grid-rows ease (`--dur-move`, none under reduced motion), and the closed body is `inert`. From 1024px the teams sit in equal columns (three, four from 1280px), all open, the head not pressable. A full service where everyone said yes is one line with "Everyone said yes".
- **Answers** are `StatusChip` text variants with their word; under 480px the word hides behind its glyph and a `StatusKey` sits over the list. "Not answered yet" is never red.
