# Media hub design system

The spec for how the hub looks and behaves. Tokens live in `src/app.css`; components in
`src/lib/components/ui/`. Change this file in the same commit as either.

## Who it is for

Two groups at once, and neither gets a lesser version:

- **Today's team, mostly 60 to 80.** They need big type, strong contrast, obvious buttons,
  words beside every icon and colour, nothing that only works on hover or swipe.
- **The people we want to recruit, 20 to 40.** They judge in seconds whether something feels
  current and cared for. They want to know exactly what a job involves, how much time it
  asks, and that they would be part of a team, not a gap-filler.

Meeting the first group's needs is what makes it feel premium to the second. Generous
type, calm space and clear hierarchy read as quality to everyone.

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
6. **Big enough for everyone.** 18px body, 52px buttons, 44px targets, AA contrast minimum
   (most text passes AAA), reduced motion respected.
7. **Alive, quick and calm.** Everything you press answers, pages glide rather than jump,
   and the phone gets the same polish as the desktop, never a cut-down version. Motion
   shows where you are and what changed; it is never decoration, and it is gone when the
   reader asks for reduced motion.
8. **A site outside, a dashboard inside, an app on phones.** Public pages (2026-11-21,
   after the fresh-eyes review): a navy top bar, a full-bleed photo hero, reading content
   in the middle of the screen and a footer, so it reads as something to join, not a back
   office. Signed-in areas (`/my`, `/admin`) from 1024px: a navy sidebar and the page edge
   to edge beside it, cards filling the whole panel in a 12-column grid with one small
   gutter, never a centred column. Below 1024px both are a header, a stacked page and a
   bottom tab bar.
9. **One lead per screen.** Every screen has one element that is plainly the biggest and
   first (the hero, the sign-up form, the next Sunday). Cards around it differ in weight:
   a photo card, a quiet list, a navy verse. If every block is the same white card at the
   same size, nothing leads the eye.
10. **Dense, not small.** Density comes from layout and hierarchy (card header rows, side by
    side cards of equal height, charts with their numbers written on them), never from
    shrinking text below the type scale.

## References (patterns taken, never branding, text or assets)

| Reference                                                                                                                                        | What we took                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Monarch Money dashboard](https://www.monarchmoney.com/)                                                                                         | Nathan's benchmark for the dashboards (2026-11-21): cards fill the whole area beside the sidebar with one small even gutter, a slim greeting header, a dense 2 to 3 column grid of data cards, each with a header row (title, an inline figure, a control on the right), charts, KPIs and lists inside, quiet surfaces. |
| [Mobbin: Monarch web](https://mobbin.com/apps/monarch-web-e2ba5380-9158-431d-be3d-d1240cac5b50/059e8286-00cd-47db-b331-53aab48b48fb/screens)     | Refinement pass (2026-11-21): the summary band from Cash flow (headline numbers in one card split by hairlines, value over label), the header link with a chevron that stays on the title row, the getting-started card with its ring beside the words.                                                                 |
| [Mobbin: Asana web and iOS](https://mobbin.com/apps/asana-ios-28e10fa0-1b70-43c7-a808-bbcd050beef2/6c0f618e-214b-44a8-a0d8-0144d588df75/screens) | Status chip beside each progress row (portfolio dashboard: "On track" plus a bar plus a figure), assignee rows (initial, name, why), and the iOS card header that keeps its control on the right at phone width.                                                                                                        |
| [Mobbin: Mercury web](https://mobbin.com/apps/mercury-web-9f5c0a65-0bb4-4978-9af1-ecefe30b4ecb/ea8d2d44-72a0-430c-a20f-040afcc09eaa/screens)     | Onboarding steps where the current step is highlighted and says it is next, the done ones stay quiet.                                                                                                                                                                                                                   |
| [Mobbin: Notion web](https://mobbin.com/apps/notion-web-33c9cc81-4dd5-46cd-8a0b-15d46b137668/17ff231d-68df-43ef-9952-f2a4d677318d/screens)       | The welcome checklist: square ticks with a title and a line of explanation, and a tinted callout with an icon for the one thing to remember.                                                                                                                                                                            |
| [Churchfront app](https://app.churchfront.com/app)                                                                                               | Dark chrome with an inset rounded page panel; greeting plus a setup checklist with a progress bar; course pages with a hero, meta pills and a numbered lesson list with "Up next".                                                                                                                                      |
| [studio-status](https://studio-status.nathanjnixon86.workers.dev/)                                                                               | Nathan's house dashboard: big page title plus date, a sentence summary with coloured counts, panels with a title, count pill and right-hand link, rows with tags and one button.                                                                                                                                        |
| [Details: Playground](https://www.details.so/inspo/tryplayground-ee8c4c)                                                                         | Friendly SaaS app shell for a care-giving audience: light content, quiet sidebar, breadcrumb and title, detail view with an activity timeline and a details side panel.                                                                                                                                                 |
| [Details: Microsoft AI team page](https://www.details.so/inspo/microsoft-uuzy2t)                                                                 | Warm editorial story cards: portrait photo, serif headline with the person's name, small tags, and a single "join us" prompt to finish.                                                                                                                                                                                 |
| [Pixlpin: dashboard screens](https://pixlpin.com/screens/dashboard)                                                                              | Airbnb Insights (large title, tabs, resource cards with a photo) for phone layouts; Shopify admin (setup card, light sidebar) for density.                                                                                                                                                                              |

Finding cover (2026-11-22), patterns only:

- "Can you cover?" (`(team)/my/CoverAsks.svelte`): one sky card at the top of My Sundays, one line saying who asked, the job badges and the date, then "Yes, I can" (primary, 52px) and "No, not this time" (secondary), full width on phones. After an answer the row stays with a plain sentence instead of the buttons. From the booking panel on Understory (Details: one panel, one strong button, one outlined secondary) and Planning Center's accept or decline request, built our way.
- The can't-make-it form lists who could cover as `ChoiceChip` radios ("No one yet" first, then "Jordan said yes"), so saying who agreed is one tap and never required.
- Gaps on `/admin` (`(admin)/admin/GapAsk.svelte`): the people who could fill a gap are 44px "Ask Jordan" buttons (Asana's assignee rows: name plus why: standby, backup, with someone beside, said no); an open ask replaces them with "Asked Jordan 2 hours ago" and "Take back the ask". A name the volunteer said agreed gets "Put Jordan in" as the one filled button.

Guides (the team wiki, 2026-11-21), patterns only:

- Notion web (Mobbin): a left tree beside one reading column. Notion iOS: search rows with a small "in <section>" line under the title.
- Mintlify and other docs sites (Details, Pixlpin): three zones (tree, article, "On this page" rail with the current heading marked), a search field with a shortcut badge, a Preview tab pair above the editor body, and a revision list with the current row marked by a bar.
- Roboto Studio (Details): a one-line breadcrumb under the top bar. Ours is 16px and underlined, not pale grey.
- What we left out: hover-only controls (the revision list showed Restore on hover), tiny rail text, icon-only buttons, Cmd+K as the only way to search.

Focused writing (the guide editor, 2026-11-22), patterns only:

- Ghost editor (its help pages): one quiet top bar with back, the save state in grey words and the primary action at the right; settings in a right-hand drawer; Cmd+K for a link.
- Medium: "Saved" as small grey text beside the title, nothing else in the bar while writing.
- Notion (keyboard shortcuts help page): shortcuts listed in one plain place, and Markdown marks as the way to format.
- GitBook and Craft: a calm centred writing column with a big title field and no frame around it.
- Details MCP searches for an editor top bar returned only marketing pages, so nothing was taken from it; Mobbin and pixlpin were not browsed this time.
- What we left out: floating selection toolbars (hard to hit for older hands and invisible until you know), autosave to the live guide (every save is a history entry with a note), icon-only toolbars.
- Formatted editor (2026-11-22): Notion (help page "Writing and editing basics": "/" opens a list of blocks that narrows as you type, Markdown marks like "## " and "- " as shortcuts), Ghost (cards inserted on their own line, each with its own small controls), Resurf via Details (an insert menu of big labelled choices with icons, not a grid of glyphs). Mobbin's free search returned "Page not found" for both searches and pixlpin had only media editors, so nothing was taken from them. The slash menu is an extra for people who like it; the big worded toolbar stays the main way in.
- Polish pass (2026-11-22): Notion (help centre and app: page icon above the title, a cover band, page tools behind one menu, "Was this helpful?" at the end, tree rows with an icon), Linear docs (breadcrumb row with the page tool on its right, title then lede then content), Stripe docs (a quiet tool row, a collapsible sidebar, pictures in a row with a caption under each), GitBook (soft tinted hints, tools on the breadcrumb row), Craft (sub-pages as cards), Apple Notes (ticks on hairline rows), Details: Ease Health and Effortel (a contents list whose current entry darkens as you scroll).

Research behind the access rules: [W3C: older users and web accessibility](https://www.w3.org/WAI/older-users/),
[NN/g on older adults](https://www.nngroup.com/alertbox/seniors.html),
[Smashing: online environments for older users](https://smashingmagazine.com/2019/11/online-environments-older-users).
On younger volunteers: clear roles and time asks, visible impact, serving with others, using
their skills ([Red Cross: Gen Z volunteer blueprint](https://www.redcross.org/red-cross-youth/news/2025/the-gen-z-volunteer-blueprint--how-nonprofits-can-recruit-and-in.html),
[VolunteerHub: recruiting young adults](https://volunteerhub.com/blog/recruit-young-adults)).

## Tokens

### Colour

| Token                   | Light                     | Dark                      | Use                                                       |
| ----------------------- | ------------------------- | ------------------------- | --------------------------------------------------------- |
| `--chrome`              | #032868                   | #00040a                   | Sidebar, phone header, frame around the page              |
| `--bg`                  | #f7f6f3                   | #091729                   | Page panel                                                |
| `--sf`                  | #ffffff                   | #122648                   | Cards                                                     |
| `--sf2`                 | #f2f0ec                   | #1c3562                   | Inset areas, table heads, quiet fills                     |
| `--ln` / `--ln2`        | #e5e1da / #d6d0c7         | #2f4d86 / #4a68a8         | Hairlines / input borders                                 |
| `--ink`                 | #1d1a18                   | #f4f6fa                   | Main text (16:1)                                          |
| `--ink2`                | #3f3935                   | #d2dceb                   | Secondary text                                            |
| `--ink3`                | #57514c                   | #a9bad3                   | Lightest text allowed (7.2:1 light, 9.1:1 dark on `--bg`) |
| `--acc` / `--accbg`     | #032868 / #e7edf7         | #8ccbf5 / sky 14%         | Links, primary button, focus ring                         |
| `--sky` / `--skybg`     | #2c7cc4 / #e3f0fb         | #8ccbf5                   | Progress, active marker, "next up"                        |
| `--ok` `--warn` `--bad` | #1a6b3c, #8a5200, #b3261e | #86dda8, #f6cd7e, #ff8a80 | State, each with a `bg` pair                              |
| `--live` / `--liveink`  | #c4281c / #ffffff         | #d93526 / #ffffff         | Status lamp "Live" (5.7:1, dark 4.7:1)                    |
| `--next` / `--nextink`  | #1a7340 / #ffffff         | #3ddc84 / #062412         | Status lamp "Next" (5.9:1, dark 9.3:1)                    |

Job colours keep to the cool side so red, amber and green mean status and nothing else: Sound
teal `--sound`, ProPresenter blue `--pp`, Camera violet `--cam`, Stream plum `--stream`. Each has
`--{job}` (text), `--{job}bg` (tint) and `--{job}solid` (dots, bars, stripes; brighter in dark so
fills keep 3:1 on the card). Services: Contemporary `--svcC`, Traditional `--svcT`, each with a
`bg`. Every job text on its tint, the card and the page is 5.8:1 or better in light and 6.4:1 or
better in dark (tints are 8% there). Plum and violet sit close for some colour-blind readers: the
job name always goes with them. In tables and schedules a job is `JobCell` (solid stripe plus name).

Status lamps own red and green, the booth's tally language: red **Live**, green **Next**, grey
**Off air**: a square-cornered solid chip with a shape and the word. A job is a round tinted pill
with its name. They differ in black and white. Older names (`--band`, `--btn`, `--card`,
`--team`, `--shadow`...) still map onto these; new code uses the names above.

### Theme

Light, Dark or System (the default: follow the device). The choice is the `data-theme` attribute
on `<html>`; absent means System.

- **How:** the dark values are checked in twice in `src/app.css`, between the `theme:dark-start`
  and `theme:dark-end` markers: the `:root[data-theme='dark']` rule (edit this one) and
  `@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) {...} }` (generated by
  `npm run theme:sync`, `scripts/theme-dark.mjs`). `npm run theme:check` and
  `src/lib/theme-dark.spec.ts` fail if they differ; the spec also checks the built CSS when a
  build exists. No build-time plugin: the first version was one and produced nothing on a CRLF
  checkout, so System on a dark device rendered light. Plain selectors, no `light-dark()`, so it
  works in every current Safari, Chrome and Firefox. `color-scheme` follows, so form controls
  and scrollbars match.
- **No flash:** the choice lives in the `theme` cookie (1 year, `SameSite=Lax`, readable by
  script). `hooks.server.ts` validates it strictly (only `light` or `dark`) and writes
  `data-theme` and a matching `theme-color` into the server-rendered page (`%theme.attr%` in
  `src/app.html`; `src/lib/theme.ts`). No inline script, no CSP change.
- **Control:** `ThemeChoice.svelte` (a `Segmented`, legend "Appearance"): sidebar foot, the phone
  "More" sheet and `SiteFooter`. It applies instantly (attribute and cookie, no reload); without
  JavaScript it posts to `/theme`, which sets the cookie and returns to the same page.
- **Rule:** a new dark style reads the tokens, or sits under the shared switch
  (`:root[data-theme='dark'] .x` plus the same inside the media query on
  `:root:not([data-theme='light'])`). Never a bare `@media (prefers-color-scheme: dark)`.
  Colour transitions on a theme change stay under 200ms and off for reduced motion.

### Type

Figtree (variable, 400 to 700) for everything you read and press, including page titles in
/my, /admin, /wiki (700). Newsreader (600) for public page titles and story headlines only.

| Token         | Size       | Use                                            |
| ------------- | ---------- | ---------------------------------------------- |
| `--t-display` | 38 to 56px | Public story hero only                         |
| `--t-2xl`     | 32 to 40px | Page title (`PageHeader`)                      |
| `--t-xl`      | 30px       | Big numbers in hero cards                      |
| `--t-lg`      | 24px       | Section titles (`SectionHeader`)               |
| `--t-md`      | 20px       | Card titles, ledes, inputs                     |
| `--t-base`    | 18px       | Body. The floor for anything people read       |
| `--t-sm`      | 16px       | Meta only: labels on tiles, badges, timestamps |

Hierarchy is weight and colour, one clear step each: page title 700 `--ink` at `--t-2xl`; card
and form-group titles 650 at `--t-md`; labels 650; body 400 `--ink` at `--t-base`; meta (dates,
counts, status lines, hints) 400 to 500 `--ink3` at `--t-sm`. Line height 1.5 body, 1.15 to 1.3
headings. Tabular numerals everywhere.

### Spacing, radius, elevation

- Spacing on a 4px base: `--s-1` 4 ... `--s-16` 64. Card padding 20px on phones, 24px from 1024px
  (a headed card's body is 20px everywhere). `--gutter` (`clamp(16px, 1.25vw, 24px)`) is the one gap
  around the page inside the panel, between cards and grid rows. No page max width.
- Radius: `--r-sm` 10 (inputs, small controls; `--r-md` is the same, kept for old pages), `--r-btn`
  12 (buttons), `--r-lg` 14 (cards), `--r-panel` 16 (the page panel), `--r-xl` 28 (hero media),
  `--r-pill` (badges and chips only).
- Dark mode steps: chrome, page, card and inset are four plainly different navies (adjacent
  steps 1.14, 1.20, 1.24:1) and the hairline is 1.8:1 on the card. Never put `--sf` on `--sf`.
- Elevation: `--e-1` hairline ring plus a 2px shadow (cards), `--e-2` lifted (hover on link
  cards), `--e-3` overlays and sheets. Dark mode uses rings only.
- Targets: `--tap` 44px, `--btn-h` 52px, `--btn-h-lg` 56px. Motion tokens: see "Motion".

## Frame

`AppShell` wraps every area. `area="hub"` is the public site; `area="team"` (with `who`)
is the signed-in shell, which holds two workspaces: the team's own pages and the
coordinator area. There is **one navigation** at any size: the sidebar (wide) or the tab
bar and its "More" sheet (phone). The views of one thing are tabs inside the page, never a
second menu.

- **Public pages from 1024px:** `TopNav`, a sticky navy bar `--top-h` (76px) tall: brand,
  the public places (the active one has a sky bar under it; "Home" appears from 1240px,
  the "Media Team" caption beside the brand from 1400px, so nothing overlaps between 1024
  and 1400px), then "For the team" and a white "Try a Sunday" button. Someone signed in
  sees "My Sundays" there instead (root layout data `signedIn`). No sidebar and no inset
  panel: the page runs edge to edge under the bar. Heroes and bands are full bleed;
  `.page-wrap` keeps reading content to `--public-max` (1320px) in the middle with
  `--public-pad` at the sides. `SiteFooter` ends every public page.
- **Signed-in areas from 1024px:** navy `Sidebar` (272px, sticky): brand, a workspace
  switcher, Search, the workspace's destinations in sentence-case groups (active item: a
  lighter fill plus a sky bar on the left), a quiet "Public site" link, and a foot card.
  The links scroll if the window is short, so the foot is always in view; below 960px of
  height the rows tighten to 44px. The page is an inset panel (`--bg`, 20px radius, 10px
  from the edges).
  - **Workspace switcher:** "My Sundays" and "Coordinators", two worded options 52px tall,
    shown only to people who can enter both (`team.enter` and `admin.enter`). The path
    decides the workspace: `/admin/**` is Coordinators, everything else My Sundays.
  - **Team workspace** (`/my`, `/wiki`, `/welcome`): My Sundays, This Sunday, Checklist
    ("Your Sundays"), then Guides, Learn, News, My details ("The team"). Data:
    `teamWorkspace` in `src/lib/team.ts`. Church staff off the rota see only Guides.
  - **Coordinator workspace:** about seven destinations, each gated by the capability of its
    pages (`adminGroupsFor` in `src/lib/admin-nav.ts`): Overview, Sundays, People, Church
    overview ("Run the team"), then Content, Report, Setup ("Manage"). A destination opens on
    its first page the viewer may open and is hidden when none is left.
  - **Foot card:** from the coordinator workspace it also carries the rota sync state
    (`SyncState`: Connecting, Up to date, Offline trying again, and "Rota copy from ...").
    Page headers no longer repeat it.
- **View tabs (`ui/Tabs`):** the coordinator pages that are views of one destination share
  a row of tabs under the page header. Defined once, as data, in `admin-nav.ts` (every old
  URL kept, grouping only):
  Sundays: Schedule, Draft rota, Worship documents. People: Everyone, Training, Learning
  paths, Roles, Roster. Content: Guides, Checklists, Team news, Public pages, Pictures,
  Emails. Setup: Setup, Logs. Overview and Report are single pages. `AdminHeader` draws the
  row from the data, drops tabs the viewer lacks, and hides the row when one tab remains.
  The tabs are plain links with `aria-current="page"`, 48px tall, with an underline that
  glides to the next tab. They never wrap: on a narrow screen the row scrolls sideways, the
  edge with more behind it fades out, and the active tab is brought into view.
  The focused editors (`/admin/wiki/<id>`, `/admin/pages/<slug>`) keep their frameless screen.
- **Below 1024px:** `SiteHeader` on the chrome (brand, plus "For the team", "My Sundays"
  for someone signed in on a public page, or Search and the person's initial in the team
  area; in the coordinator workspace the sync state sits under the logo), the page panel
  with rounded top corners, and the `HubNav` tab bar (frosted, active icon in a pill, label
  always shown). Three places and "More": My Sundays, This Sunday, Checklist in the team
  workspace; Overview, Sundays, People for coordinators. "More" opens the `Sheet` with the
  other destinations as 52px rows, the other workspace, the public site and Sign out. The
  bar is highlighted on More when the page is one of its destinations.
- A "Skip to the page" link is the first focusable element; `main#main` takes focus.
- **Measure** (decided 2026-11-22): tables, grids and dashboards run edge to edge in the
  panel; forms, detail pages and reading pages get a measure (about 62 to 72ch), never a
  full-width input; the pages are restyled to it in the later phases of `docs/REDESIGN.md`. Pages put their content in `.page-wrap`:
  in the signed-in areas the full width of the panel, a `--gutter` all round and between its
  children. On public pages from 1024px it is the centred reading width above. Text blocks
  keep their own line length (`PageHeader` ledes stop at 62ch).
- **Titles:** public pages keep the serif (Newsreader) title; signed-in page titles move to
  Figtree semibold (the type pass in the component kit PR).

## Motion

Full motion, kept fast and quiet (Nathan, 2026-11-21). The rules:

- **Fast.** UI motion stays under 300ms. Only `transform` and `opacity` animate (no layout
  properties, so no jank and no layout shift). Measured in headless Chromium: page
  transitions are ready within 60ms and finish in about 330ms at 60fps.
- **Reduced motion means nothing moves.** Page changes skip the View Transition, reveals
  never hide anything, sheets appear without sliding, presses do not scale. No exceptions.
- **Every interactive thing answers.** Press: `scale(0.97)` on buttons, tabs, summaries and
  `.tap` (global in `app.css`); link cards and tiles `scale(0.985)`. Hover (only on devices
  that hover, `@media (hover: hover)`): link cards and tiles lift `--lift` (2px) with
  `--e-2`; list rows tint and their chevron nudges 3px; a Button's `iconEnd` nudges 2px.
  Inline text links change colour only.
- **Never swipe-only.** Anything you can drag or swipe also has a button.

| Token           | Value                | Use                                      |
| --------------- | -------------------- | ---------------------------------------- |
| `--dur-1`       | 120ms                | Press, colour                            |
| `--dur-2`       | 200ms                | Hover lift, chevrons, small reveals      |
| `--dur-3`       | 280ms                | Sheets, section reveals, progress, pills |
| `--dur-page`    | 260ms                | Page transitions                         |
| `--ease-out`    | (0.16, 1, 0.3, 1)    | Things arriving                          |
| `--ease-in-out` | (0.65, 0, 0.35, 1)   | Things moving across (shared elements)   |
| `--ease-exit`   | (0.4, 0, 1, 1)       | Things leaving                           |
| `--ease-spring` | (0.34, 1.4, 0.64, 1) | Nav indicators, a small overshoot        |
| `--press`       | (0.2, 0.8, 0.2, 1)   | Press feedback                           |

### Page transitions (View Transitions)

The root layout calls `document.startViewTransition` from SvelteKit's `onNavigate`. The
two pages are never on screen together: the old one (the `root` snapshot) fades out in
`--dur-page-out` (100ms) with an 8px slide, and only then the new one fades in over
`--dur-page-in` (180ms) from 12px away. A cross-fade let the old page show through the new
one (ghosting), so do not go back to one. While the old page is gone, `::view-transition`
paints the page surface (`--bg`, with the navy frame in the signed-in areas) so the navy
behind never flashes. Going back in history reverses the direction (`data-nav="back"` on
`<html>`). Same-path changes
(query strings, form re-renders, live rota refreshes) get no transition.

| Name             | Element                      | Behaviour                       |
| ---------------- | ---------------------------- | ------------------------------- |
| `sidebar`        | `Sidebar` `aside`            | Holds still                     |
| `topnav`         | `TopNav` `header`            | Holds still (public, wide)      |
| `top-indicator`  | active top bar item's bar    | Glides to the new item (spring) |
| `site-header`    | `SiteHeader` `header`        | Holds still (phones)            |
| `tabbar`         | `HubNav` `nav.bar`           | Holds still (phones)            |
| `side-indicator` | active sidebar item's marker | Glides to the new item (spring) |
| `tab-indicator`  | active tab's pill            | Glides to the new tab (spring)  |

Two traps (vault gotchas): never put a `view-transition-name` on `<main>` or any wrapper
that holds fixed or sticky children (it becomes a stacking context and caps them), and
never on an ancestor of a `backdrop-filter` (the frosted tab bar is named on itself for
that reason). Dialogs (`Sheet`, `showModal`) live in the top layer, so names never hide
them. Write `-webkit-backdrop-filter` before `backdrop-filter`: the build's CSS minifier
keeps only the last of the pair, and Chrome ignores the prefixed one.

### Shared elements (card to detail)

Where a card opens a detail page, give the card's key part and the detail page's header
the same name so it morphs across: `style:view-transition-name={vtName('sunday', card.id)}`
on both (`vtName` from `#lib/motion.js`). Names must be unique on a page: key them by id.
Use it for a Sunday card to This Sunday, a job card to the job, an admin Sunday row to its
detail. Not for long lists (each named element costs a snapshot).

### Section reveal on scroll

`use:reveal` (or `use:reveal={{ index: i }}` for a 50ms stagger, capped at 6) from
`#lib/motion.js`. It only hides elements that start below the fold, so nothing on the first
screen flashes; they rise 14px and fade over `--dur-3`. Use it on section blocks and card
grids on long pages (public story pages, the admin overview), not on every row of a list,
never on the page header, and never on anything someone must act on straight away.

### Things appearing in place

`transition:rise` from `#lib/motion.js` for `{#if}` blocks (a saved note, an error, an
expanded row): 220ms, 8px rise, nothing under reduced motion. Progress fills animate their
width over `--dur-3`.

### Phone-native touches

- The tab bar's active pill glides between tabs; icons dip slightly on press.
- `Sheet` (in `ui/`): a native dialog that slides up as a bottom sheet on phones (drag the
  handle down to close; the Close button and Esc always work) and rises as a centred
  dialog from 1024px, over a fading backdrop. Use it for short tasks that keep context (I
  can't make it, mark away), not whole pages. Schedule cells on phones stay inline 48px
  selects in each Sunday's card (decided in the 2026-11-21 review: one tap to the native
  picker beats opening a sheet to reach the same picker).
- Taps never show the grey highlight box; press feedback replaces it.

## Components (`src/lib/components/ui/`)

Import from the barrel: `import { Button, Card } from '#lib/components/ui/index.js';`

| Component           | Props                                                                                                                                                                                                  | Use it for                                                                                                                                                                                                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PageHeader`        | `title`, `lede?`, `breadcrumb?`, `back?`, `status?`, `meta?`, `actions?`, `tabs?`, `serif?`                                                                                                            | The top of every page, one h1. One `status` line, at most one primary button in `actions` (extras in a `Menu`), view tabs or a `Segmented` in `tabs`. Sans in signed-in areas, serif on public pages.                                                                                                                    |
| `SectionHeader`     | `title`, `level? 2\|3`, `count?`, `lede?`, `link?: {href,label}`, `action?` snippet, `id?`                                                                                                             | Above a group of cards, or as a card's own head (`level={3}`).                                                                                                                                                                                                                                                           |
| `Card`              | `as?`, `href?`, `pad? md\|lg\|flush`, `tone? default\|tint\|sky\|warn`, `job?`, `label?`, `title?`, `level?`, `titleId?`, `figure?`, `figureTone?`, `link?`, `action?` snippet, `class?`               | Every surface. `href` makes the whole card one link. `job` adds that job's colour edge (still name the job). `flush` for lists and tables inside. With `title` it is a dashboard card: see "Dashboard grid and card header". `class` takes grid spans (`"s-8 m-12"`).                                                    |
| `KpiStrip`          | `items: {label, value, hint?, tone?, href?}[]`, `label`, `class?`                                                                                                                                      | A dashboard's headline numbers as one band: one card split by hairlines, the value big over its label. One figure per row under 480px, two across to 900px, then one row. See "KPI strip".                                                                                                                               |
| `StatTile`          | `label`, `value`, `hint?`, `tone?`, `href?`                                                                                                                                                            | A single number on its own; for a row of them use `KpiStrip`.                                                                                                                                                                                                                                                            |
| `Button`            | `variant? primary\|secondary\|quiet\|danger`, `size? md\|lg`, `full?`, `href?`, `icon?`, `iconEnd?`, plus button attributes                                                                            | Every button and button-styled link. One `primary` per view. External `href` opens a new tab.                                                                                                                                                                                                                            |
| `Field`             | `label`, `id`, `type?` (text, email, number, date, tel, url, `select`, `textarea`, `checkbox`), `hint?`, `error?`, `bind:value` or `bind:checked`, `options?`, `rows?`, or a `children(attrs)` snippet | Every form input; routes never use a raw `<input>`, `<select>` or `<textarea>`. Label above, hint, error, all wired with `aria-describedby`. `class="input"` on custom controls.                                                                                                                                         |
| `Badge`             | `tone?` (neutral, info, ok, warn, bad, sound, pp, stream, cam, svcC, svcT), `dot?`                                                                                                                     | Status and job/service labels. Always words inside.                                                                                                                                                                                                                                                                      |
| `StatusLamp`        | `state: live\|next\|off`, `label?`                                                                                                                                                                     | Live, Next or Off air for a service, on Watch and the My Sundays countdown. The state comes only from `serviceStatus()` in `src/lib/service-status.ts` (see "Live and next"). The live dot pulses unless reduced motion is on.                                                                                           |
| `StatusMark`        | `tone? ok\|neutral\|bad`, children (the words)                                                                                                                                                         | A short status with a small icon inside a table cell or list row: "Confirmed" (ok), "Not yet" (neutral, never red or warning: a blank answer is not a no), "Sam can't make it" (bad). The words carry the meaning.                                                                                                       |
| `EmptyState`        | `title`, `icon?`, body as children, `action?` snippet                                                                                                                                                  | Nothing yet: a plain sentence and at most one action.                                                                                                                                                                                                                                                                    |
| `Table`             | `caption`, `captionHidden?`, `stack?`                                                                                                                                                                  | Data tables. With `stack`, rows become cards under 640px; give each `td` a `data-label`. Otherwise it scrolls inside its own box.                                                                                                                                                                                        |
| `ProgressBar`       | `value`, `max`, `label`, `unit?`, `tone?` (a job), `status?`, `statusTone?`                                                                                                                            | Checklists, training, slots filled, coverage by job. Shows "3 of 8 done" in words; `tone` fills it with the job colour (the label names the job); `status` adds a word chip on the right ("Full", "1 open", "Most needed").                                                                                              |
| `SegMeter`          | `value`, `max`, `label`, `unit?`, `tone?` (a job), `hideLabel?`                                                                                                                                        | Steps of a checklist (booth piece E): one segment per step, lit in ONE colour (the job, or sky), never a desk meter's green, amber and red; "2 of 4 done" beside it. Segments light from the left, 25ms apart (nothing moves under reduced motion). Over 24 steps it draws a plain bar. Maths in `src/lib/seg-meter.ts`. |
| `BarChart`          | `data: {label, sub?, value, over?, text?, long?}[]`, `caption`, `unit?`, `overUnit?`, `max?`, `height?`, `color?`, `overColor?`, `solid?`, `current?`                                                  | One count per item over time (jobs filled per Sunday), with an optional second amount stacked on top, hatched (`over`: still open). Values written on every bar; nothing is drawn at zero. See "Charts".                                                                                                                 |
| `AreaChart`         | `data`, `caption`, `max?` (100), `format?` (percent), `height?`, `color?`, `current?`                                                                                                                  | One share over time. Not on a page that already has a bar chart of the same weeks.                                                                                                                                                                                                                                       |
| `Meter`             | `value`, `max`, `label`, `unit?`, `size?`, `color?`                                                                                                                                                    | A ring for one "x of y" (steps ready). The words sit in the middle.                                                                                                                                                                                                                                                      |
| `Sheet`             | `bind:open`, `title`, children, `footer?` snippet                                                                                                                                                      | Short tasks in a bottom sheet (phones) or a dialog (wide). `side="right"`: a full-height drawer from the right from 1024px (Page details, the editor's help). See Motion.                                                                                                                                                |
| `DataTable`         | `columns: Column[]`, `rows`, `rowKey`, `caption`, `href?`, `onrowclick?`, `bind:sort?`, `empty?`, `cell?`, `actions?`                                                                                  | Every list of records. Columns are typed (text, person, chip, job, date, number, actions, custom). From 720px a full-width table with a sticky head, below it stacked cards. A row is one link or button; sorting is a worded header button. Replaces raw `<table>`.                                                     |
| `Toolbar`           | `start?`, `search?`, `end?` snippets, `label?`                                                                                                                                                         | Above a table: primary action, search `Field`, filters. Wraps at 320px.                                                                                                                                                                                                                                                  |
| `Segmented`         | `options`, `bind:value`, `name`, `legend`                                                                                                                                                              | Two to four worded views or filters, radio semantics.                                                                                                                                                                                                                                                                    |
| `Avatar`, `JobCell` | `name`, `size? 32\|40\|56`, `label?`; `job`, `name?`                                                                                                                                                   | A person's initial beside their name; a job as a solid stripe plus its name. Colour never alone.                                                                                                                                                                                                                         |
| `Menu`              | `label? "More"`, `items: {label, href?, onselect?, danger?}[]`                                                                                                                                         | Extra actions behind a worded button; 52px items, arrows and Esc.                                                                                                                                                                                                                                                        |
| `DetailPanel`       | `bind:open`, `title`, `footer?`, `closeLabel?`                                                                                                                                                         | A record beside its list: right panel from 1024px, sheet below, worded Close.                                                                                                                                                                                                                                            |
| `FormLayout`        | `wide?`, `title?`, `lede?`, `actions?`                                                                                                                                                                 | A form page in a 720px (960 `wide`) column; `.form-row` for two fields across. Inside your own `<form>`.                                                                                                                                                                                                                 |
| `ListRow`           | `title`, `meta?`, `href?`, `current?`, `leading?` snippet, `trailing?` snippet, `status?` snippet (a `Badge` under the detail)                                                                         | Rows inside `<ul class="ui-list">` (often in a `flush` Card). `href` gives one link per row with a chevron; `trailing` for badges or a button when there is no `href`.                                                                                                                                                   |

Global helpers in `app.css`: `.measure` (720px) and `.measure-wide` (960px) for forms, detail and
reading pages only (tables, grids and dashboards stay edge to edge), `.page-wrap`, `.dash` (the
12-column dashboard grid, below), `.dash-col`, `.stack`, `.grid-2`, `.grid-3`, `.grid-main` (2fr/1fr),
`.grid-auto` (wraps at 19rem), `.grid-stats`, `.ui-list`, `.input`, `.tap`, `.visually-hidden`.
Older page classes (`.acct-*`, `.btn-main`, `.btn-quiet`, `.field-input`, `.note-*`, `admin.css`) still
work, restyled to the tokens; page sessions replace them with the components above.

Other shared pieces: `Icon` (inline stroke icons, decorative, a label always beside),
`PillLink` (older; new code uses `Button href`) and `PhotoPlaceholder` (`photo?`, `tone?`, `icon?`):
an approved photo, or a finished panel in the job's colour with a viewfinder frame around the
job's icon and no text. A live page never says a photo is to come. Frame pieces
(`src/lib/components/`): `AppShell`, `TopNav`, `SiteFooter`, `Sidebar`, `SiteHeader`, `HubNav`.

Sign-in pieces: `CodeInput` (`id`, `label`, `error?`, `describedby?`) is the 6-digit code as six 72px
boxes with a gap after the third, one real input underneath (`autocomplete="one-time-code"`,
numeric keypad, paste and autofill work; a plain big field before scripts load); an error turns
every box red, digits pop in (nothing moves under reduced motion). `SharedNotice` is the sky
strip atop every team page on a shared-computer session, words plus Sign out, never navy.
"This is a shared computer" on `/sign-in` is a full-width tick card.

`TryForm` (`public/`, props `values?`, `errors?`, `problem?`, `job?`, `idPrefix?`) is the "Try a Sunday"
sign-up: name, email or phone, and the job as five big radio cards (colour and icon beside the
name, a tick on the chosen one). It posts to `/try` from any page, works without scripts, and
is the one lifted (`--e-2`) surface wherever it sits.

Public pages only (`src/lib/components/public/`): `JoinPrompt` (`title?`, `lede?`, `primary?`, `facts?`,
`button?`, `ask?`; the `cta` block passes its own) ends every public page with what it is, the time
it asks, how to start and one "Try a Sunday" button (`primary={false}` when the page's own
primary sits in the same view); `GuideCard` (`guide`, `showJobs?`) is one free guide as a link-out card.

`.grid-main` side columns start at 1280px on every page (with the sidebar, 1024px leaves a side
column about 220px wide). `ListRow` wraps its trailing control under the text whenever the row is
narrower than 26rem (a container query). One wording per action across the app: "I can't make
it" everywhere, never a shorter variant.

### Guide components (`src/lib/editor/` and `src/lib/components/wiki/`)

| Component     | Props                                                                                                                                                                                       | Use it for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BlockBody`   | `doc: ParsedDoc`, `pageKey?`, `tickPrefix?`, `interactive?` (true)                                                                                                                          | Draws a parsed guide with Svelte elements (never `{@html}`): headings, callouts, tickable steps, expanders, zoomable pictures, the YouTube facade, tables, code. The reader and the editor preview both use it. `pageKey` names where ticks are saved on the device, under `tickPrefix` (the guide reader passes `cv-wiki-ticks`); `interactive={false}` (the preview) saves nothing. `sizes?` (width and height per picture address, from `wiki_assets`) sets `width`, `height` and `--ar` on each picture so nothing jumps as it loads; the first gallery near the top loads at once, the rest lazily. |
| `WikiSearch`  | none (state in `search-state.svelte.ts`)                                                                                                                                                    | The hub search palette (everything, role filtered: README "Search"), mounted once in `AppShell` for the signed-in areas. Open it with `openSearch(initialQuery?)`.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `GuideTree`   | `tree: WikiTreeNode[]`, `currentId?`                                                                                                                                                        | The guide tree: chevron plus words, the current guide filled and bold, the branches above it open. In the sidebar column from 1024px and in the "All guides" `Sheet` below.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `SectionIcon` | `look: SectionLook`, `size?` (`sm`, `md`, `lg`)                                                                                                                                             | A section's icon on a tinted tile (`sectionOf` in `src/lib/wiki/sections.ts`: Start here navy, Something is wrong amber, Sound teal, ProPresenter blue, Stream plum, Cameras violet, Rooms, Equipment and History grey). Decorative; the name is always beside it. The tree also takes `headings?`: the current guide's h2s under its row with scroll-spy (`.tree-toc`), titles clamped to two lines, sidebar from 1200px.                                                                                                                                                                               |
| `OnThisPage`  | `headings: WikiHeading[]`, `onpick?`                                                                                                                                                        | The h2 and h3 list; the current heading gets a bar and bold. A rail from 1280px, a disclosure below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `BlockEditor` | `value` (bindable Markdown), `tab`, `mode` (`'rich'`/`'markdown'`, bindable), `blocks?`, `links?`, `upload?`, `maxImageBytes?`, `error?`, `lead?` snippet, `previewTitle`, `previewSummary` | The sticky toolbar with its menus, tooltips and table/link row, the formatted editor (`RichBody`) or the Markdown textarea, the preview and the "How to write a guide" drawer (`src/lib/editor/BlockEditor.svelte`, `openHelp()`). See "Focused writing".                                                                                                                                                                                                                                                                                                                                                |
| `RichBody`    | `value` (bindable Markdown), `items: SlashItem[]`, `active` (bindable `RichActive`), `onunsafe`, `onlinkkey`                                                                                | The formatted editor (`src/lib/editor/RichBody.svelte`): loads ProseMirror on mount (`#lib/editor/rich/view.js`), writes Markdown back on every change (untouched blocks byte for byte), draws the "/" menu, `run(command)` for the toolbar.                                                                                                                                                                                                                                                                                                                                                             |

### Shared editor (`src/lib/editor`)

The guides editor is the one block editor for the whole app; checklists, public pages and announcements use the same parts. Import from `#lib/editor/index.js`. Nothing under `src/lib/editor` imports from `#lib/wiki`: guide-only things (sections, guide links, slugs, areas and jobs) stay in `src/lib/wiki/` and reach the editor through props.

- `BlockEditor`: `value` (bindable Markdown, the stored format), `blocks?: BlockId[]` (default all: the subset the toolbar and "/" menu offer; it limits what is offered, not what Markdown may contain), `links?` (pages the "Link to a guide" block picks from; without it that block is not offered), `upload?: (file) => Promise<{ src, alt?, width?, height? }>` (the media picker hook; without it the Picture block is not offered; the wiki passes `uploadWikiPicture` from `#lib/wiki/upload.js`), `maxImageBytes?` (the browser shrinks a picture to fit the server cap first).
- `BlockBody`: renders the parsed AST with Svelte elements, never `{@html}`. Wiki specifics come in as props (`pageKey`, `tickPrefix`, `sizes`).
- `SaveSheet` ("What did you change?" with quick answers; bindable `open` and `note`, `submitting`, `error`, `submitLabel`) and `useUnsavedGuard(dirty)` (`unsaved.svelte.ts`: cancels in-app navigation while dirty and turns `confirmLeave` on; `onUnload` for `<svelte:window onbeforeunload>`). `GuideEditor` is the worked example.
- `registry.ts` is the one list of blocks (id, label, icon, shortcut key, "/" menu keywords). The toolbar, the Boxes and More menus and the "/" menu all read it.

To add a block type:

1. Registry: add the id to `BlockId` and an entry to `BLOCKS` (label, icon in `ToolIcon.svelte`, `keywords` if it belongs in the "/" menu), then its `run` in `RUN` in `BlockEditor.svelte` (a Markdown edit in `text.ts` and a ProseMirror command in `rich/commands.ts`) and a place in the toolbar or a menu.
2. Parse and draw: the Markdown form in `markdown.ts`, the `Block` variant in `types.ts`, and its renderer in `BlockBody.svelte`.
3. Editor document: the node in `rich/schema.ts`, the AST mapping in `rich/doc.ts` and the Markdown in `rich/serialize.ts`. Untouched blocks must still save byte for byte.
4. Prove it: a round-trip case in `rich/roundtrip.spec.ts` (load, change nothing, save: identical) and one for the new block written fresh; run the live check in README "The formatted editor" before shipping.
5. Record it here (the "How to write a guide" help sheet and the Guides notes) in the same commit.

### How to add a new editable thing

Every new piece of editable content (a public page, a checklist, an announcement, an email template) follows these steps. Do not invent a new table, editor or role check.

1. **Pick a `kind`** (lower-case, e.g. `page`, `checklist`; checklists are the worked example: `src/lib/checklists.ts`, `src/lib/server/checklist-docs.ts`, `/admin/checklists`) and store it in `documents` through `src/lib/server/documents.ts`: `createDocument`, `saveDraft` (pass the `updatedAt` the editor opened as `expectedUpdatedAt`; a `conflict` keeps the editor's text on screen), `publish`, `archive` / `unarchive`, `listRevisions`, `restore`. `body` is Markdown in the editor's dialect; anything structured goes in `meta` (JSON, its shape is the kind's own). Slugs are permanent. Only add tables when the content is truly not a document (counts, ticks).
2. **Readers get `getPublished(db, kind, slug)`** only, never the working copy. Saving never changes what readers see; Publish does. Public pages render the published body with `BlockBody`, never `{@html}`.
3. **Pick capabilities** from `CAPABILITIES` in `src/lib/capabilities.ts` (add one there, with a row in `roles.spec.ts`, if none fits). Every load, form action and `+server.ts` calls `requireCan(locals, '<cap>', url)` first; layouts do not cover actions. Give the admin page a `cap` in `(admin)/admin/nav.ts` so only people who may open it see it. Pass `rota` from `requireCan` as `by`.
4. **The editing screen** uses `BlockEditor` with the `blocks` the kind needs, `SaveSheet` for "What did you change?", and `useUnsavedGuard`. It shows "Last edited by {updatedBy}, {when}" and, for published things, whether there are unpublished changes (`hasChanges`), with Preview (render the working copy with `BlockBody`) beside Publish.
5. **History**: list `listRevisions` (who, when, note, action) with Restore. Restoring makes a new revision of the working copy; it goes live only when published.
6. **Archive, never delete.** No route deletes a document or a revision.
7. **Tests** over the real migrations (`memoryD1`): the load, every action (including a 403 for a role without the capability) and anything the kind adds. Placeholder content only (Sam, Pat, Jordan).
8. **Docs**: a line here and in README, and anything that would change what volunteers get by email goes behind a flag in `docs/SWITCH.md`.

**Pictures** come from the media library (`src/lib/server/media.ts`, README "Media library"), never a new upload path: refer to a picture as `media:<id>` in a document's meta or body so "Used on" finds it, render it with `mediaImage(m)` (`src`, `srcset`, `alt`, and `objectPosition` from the focal point for `object-fit: cover` slots), and only show pictures where `isPublicReady(m)` on public pages. The library screen is a grid of headed tiles (picture, description, release badge, "Used on", last change) with the filter as an `adm-toggle` and a search box; a picture's own page puts the picture and its crop previews beside the form (pattern from ViV MGMT's tight photo grid with the count beside the filter, details.so).

The wiki's guides stay in their own tables (`wiki_pages`, `wiki_revisions`) with the same kinds of helpers; they move into `documents` only if a later feature needs it, after a backup and a lossless check.

### Learning paths (`PathSteps`)

`src/lib/components/training/PathSteps.svelte` draws a path as numbered cards: a big round step number in the job colour, a tick in green once done, the next step lifted with a job-colour edge and the word "Next", done steps quieter on `--sf2`. What can be done to a step comes in through the `action` snippet (tick on `/my/learn`, sign off or take back on a profile). Job chips above it pick the job (52px, a coloured dot beside the label, "2 of 5" in grey). References (2026-11-22, Details): The Art of Documentary (one numbered step sharp, the rest quiet) and Teamway (numbered stacked panels); taken as patterns only.

## Dashboard grid and card header

`.dash` is a 12-column grid with `--gutter` gaps and rows that stretch, so cards side by side
are the same height (a headed card's body takes the spare height; push a footer down with
`margin-top: auto`). Each child says how many columns it spans:

| Class    | Applies              | Use                                                                 |
| -------- | -------------------- | ------------------------------------------------------------------- |
| `s-3`... | from 1280px          | `s-3` KPI tiles, `s-4`/`s-5` side cards, `s-7`/`s-8` charts, `s-12` |
| `m-*`    | 640 to 1279px        | Usually `m-6` (two up) or `m-12`; a 1024px panel is only ~730px     |
| `p-6`    | phones (below 640px) | Two KPI tiles side by side; everything else is full width           |

With no class a child spans all 12. `.dash-col` stacks two cards in one cell.

**Card header** (`Card title=...`): one row over a hairline, 64px tall at least. The title
(20px, bold), then an inline figure in 18px secondary text ("6 open", "88% filled", a date;
`figureTone` colours it for state, the words still say it), then on the right a `link`
("View all", "Open the Schedule") or an `action` snippet (a select, a button). The children
sit in the body below: `pad="md"` for charts and text, `pad="flush"` for lists.

The link or control never drops under the title, on phones too: the title (and its figure)
wraps inside its own box and the control keeps the right-hand end of the row. A `link` ends
in a chevron that nudges right on hover, with a soft pill behind it, so it reads as a control
rather than a stray underline.

**KPI strip** (`KpiStrip`): the headline numbers of a dashboard as one band, not four
separate tiles. One card, the cells split by 1px hairlines, each cell the value (30 to 40px,
bold) over its label (18px, bold, with a tone dot) and a hint. A cell with `href` is the
whole link and tints on hover. Under 480px each figure is its own row, the number on the
left of its label and hint (four cramped tiles read worse than four clear rows); two across
to 900px, then all in one row. It spans the full grid.

**Status beside a bar**: when a progress row has a state, say it in a chip next to the
count (`ProgressBar status`): "Full" in `ok`, "1 open" or "Needed" in `warn`, "Most needed"
on the one that needs it most. The bar shows how much, the chip says whether to act.

**One lead per dashboard**: one card carries the weight and the rest stay quiet. On
`/admin` it is "Gaps to fill": every gap with the people who could fill it, the soonest
Sunday on a warm band with the only filled button ("Fill"), the later ones with outline
buttons. Say a thing once: one list of gaps and candidates, one chart, never two cards that
answer the same question. With no gaps the chart takes the lead span.

**People rows**: when a card lists people (who signed in, new enquiries), use rows with a
round initial, the name in bold and the detail under it, with the one action on the right.
A state that belongs to the row (an enquiry's "Coordinators emailed" in `ok`, "Email not
sent" in `warn`) is a `Badge` under the detail (`ListRow status`), never more words in the
detail line and never a second thing beside the action.

**Up next**: in a list of steps the first one not done is highlighted (`ListRow current`)
and its line starts "Up next."; done steps keep their green tick and stay quiet.

**Callout**: one thing to remember on a page (arrive 30 minutes early) sits in a tinted box
with an icon, bold 18px text, never a banner.

## Charts

Hand-made, no chart library (`BarChart`, `AreaChart`, `Meter`, `ProgressBar`). The rules:

- **Write the numbers on the chart.** Every bar carries its value; the area chart writes the
  current and the lowest point and the axis reads the rest. Nobody should hunt along an axis.
- **One colour per meaning, always labelled.** Filled uses solid `--sky` (`solid`, so no
  bar looks disabled), still open is `--warn` hatched and stacked on top with a key under
  the chart, jobs use their job colour, and the card header or row label names it.
- **One chart per question.** Two charts of the same weeks (open by week, filled by week)
  are one chart; give the second slot a different measure (sign-ins as a `Meter`).
- **Zero draws nothing.** A bar at zero is just its number, never a stray line.
- **The current point is darker** (this Sunday), its x label in `--acc`.
- **Text stays HTML.** Bars are HTML; the area chart's SVG stretches to the card and its dots,
  labels and axis sit over it, so text is crisp and 16px at any width. Month labels show only
  where the month changes, so eight Sundays fit at 320px.
- **Screen readers get a table** (`caption` plus one row per item) and the drawing is hidden.
- **Motion:** bars grow and points fade in over `--dur-3` with a 30ms stagger; nothing moves
  under reduced motion.

- **Stacked parts and own colours** (`/admin/report`): a `BarChart` item may carry `parts`
  (named segments, bottom first, hatched with `hatch`; the number above is the total, each
  segment's number sits in a small chip) and its own `color`. Used for confirmed / not yet /
  can't make it, and trained / learning in each job's colour. A key under the chart names
  each colour.

## Live and next

`src/lib/service-status.ts` decides every lamp from the church clock (America/New_York) and
the service times, never from the stream, so the words say "should be on air":

- **Live** from a service's start time until 75 minutes later (`LIVE_MINUTES`), on that
  Sunday only. Never at any other time.
- **Next** earlier the same Sunday, for the next service still to start ("in 38 min").
- **Off air** everywhere else: weekdays, between a finished service and nothing left,
  Sunday afternoon and night.

Watch shows one row per service (`components/public/OnAir.svelte`); My Sundays shows the lamp
under "Today" for the services you serve. Both tick every 30 seconds. The coordinator
header's connection badge says "Up to date", not "Live", so the word keeps one meaning.

## Tour of the desk (Learn)

`components/public/DeskTour.svelte` with the words in `src/lib/content/desk-tour.ts`. Three
drawings made in SVG from the app's tokens (ProPresenter, the sound board, the video switcher),
never product screenshots or logos. Each has numbered 44px spots over the drawing and the same
spots as a numbered list beside it (below it on phones), so it reads without tapping; tapping a
spot or a row highlights both. Exactly one spot per desk is "the one button that matters": a
warm ring, a slow pulse (none with reduced motion) and its own box above the list. The switcher
drawing reuses `--live` red and `--next` green, the same language as the status lamps.
Spots sit at least 44px apart at 390px wide. Public page: generic facts only. The "Being
checked" badge stays until `deskTourChecked` is set after Nathan checks the real booth.

## The usual order (This Sunday)

`/my/this-sunday/order`, booth piece C (2026-11-22). Borrowed from the slide software's
conventions, never its skin: a running order on the left (the playlist), the items as tiles in
sections, each tile with a solid label bar along the bottom saying what kind of item it is, and
beside it who is on each job as scribble strips (the job's solid colour as a label on top, the
name big under it). It is a fixed template per service, never this week's order, and says so in
a badge; "Being checked" stays until `orderChecked` is set.

- **Kind colours** are their own tokens, kept off the job and status hues: `--k-song` (Music),
  `--k-read` (Reading), `--k-word` (Sermon), `--k-talk` (Spoken), with `--kink` for the word
  on the bar (6.6:1 or better in both themes). The bar always carries the word; a key sits
  above the tiles.
- **Cues by job**: one "Show cues for" select (your job first, marked "(your job)"); each tile
  shows that job's cue in the job colour with a small square, or "Nothing new for <job>" in
  quiet text. A two-button service switch (Traditional, Contemporary) opens on the service you
  serve.
- **Layout**: from 1280px running order `s-3`, tiles `s-6`, team `s-3`, the side two sticky.
  Below 1280px the running order hides (the tiles are already in order) and the team comes
  before the tiles, so who is on is on the first screen of a phone.
- **Motion**: switching service brings the tiles in with `rise`; a running-order jump scrolls
  to the tile and rings it in sky for a moment (a static ring under reduced motion).
- **Counted, never who**: opens and taps go to `usage_counts`; `/admin/report` shows them in
  "The usual order" card.
- **This Sunday's order** (CMS 9, 2026-11-22): when the planner's Word order of worship for
  that Sunday has come in, its headings replace the template for that service (one section,
  "This Sunday"), each tile adding what is sung or read, who leads and where (from the blocking
  chart). The cues are the template's, matched per item (`cuesFor` in `#lib/worship.ts`); an
  item with no match shows "Nothing new". Two short badges read "From this week's order of
  worship" and "Received Wednesday 1:13pm" (one long badge ran past its edge at 320px); a service whose order has not come stays the usual order and says
  so. The blocking chart shows under the tiles as a table (columns with nothing in them hidden),
  each row a small card below 640px. Never invent an item.
- **Worship documents card** (`WorshipDocs.svelte`, on `/my/this-sunday` beside "The day"):
  one row per file, 56px tall, icon, plain name ("Order of worship", "Blocking chart") and what
  happens ("PDF, opens here", "Word file"). None yet: one calm line, "Usually here by Wednesday
  evening". Never a warning colour for "not yet".

## Checklist (booth piece E)

`/my/checklist` borrows two things from a sound desk and nothing else (no channel strips: on a
phone they are the same list). The progress is a `SegMeter`, one segment per step in the job's
colour (sky when there are several jobs); a list gets its own meter only when the page has more
than one. Each step has a numbered label beside its tick box: the number on a small solid label
in the job's colour (white on the light solids, `--kink` on the dark ones, 4.6:1 or better),
like the name strip above a fader, so "step 3" means the same thing out loud and on screen.

Checklists are edited in the hub (2026-11-22, `/admin/checklists`): a card per service and job with its state as a word badge (Live, Unpublished changes, Draft, From the Sheet), the first four steps, "Last edited by" and Edit. The editor is the shared `BlockEditor` with `CHECKLIST_BLOCKS` (steps, list, the four boxes, picture, guide link, bold, italic, link); the steps are the existing "Numbered steps" block, so there is no separate step block: what goes inside a step (a "why" paragraph, a picture, an "If this goes wrong" box) is drawn under that step on `/my/checklist`, outside the tick button, lined up with the step's words. The page says "Everything here is live" when there is nothing to publish, and the save message sits beside the buttons. Each volunteer list ends with "Last changed by {name}, {day}" and, for people who may edit, "Edit this checklist". References: the ruled numbered rows of Ruul and Ponder's numbered workflow list (Details), the Notion welcome checklist (Mobbin, already in hub-switch-refs).

Guides and checklist link both ways (2026-11-22): each list has a "Step by step guide" row to that job's setup guide for the service (`guideForJob` in `src/lib/wiki/sections.ts`, worked out on the server from the live guides, falling back to the section page); the side column has a warm "Something's wrong?" card ("Find the fix"); job guides offer "My checklist". The saving line is hidden while it has nothing to say.

## Team news and email words (2026-11-22)

Team news (`/admin/news`, `/my/news`, the "Team news" card on My Sundays) is a feed of wide rows: the day it went out on the left (with who posted it on `/my/news`), the title and words on the right, the whole row one link on the lists. Pinned items carry a "Pinned" word badge and, on `/my/news`, a warm left edge; "New" is an info badge, never colour alone. Audience shows as a plain badge ("For Sound") only when the item is not for everyone. Below 640px the day moves above the title. The editor is the checklist editor's shape: details card (title as an autogrowing field, "Who is it for?", "Keep it at the top until" with "Do not pin"), the shared `BlockEditor` with `ANNOUNCEMENT_BLOCKS`, Publish / Save as a draft through `SaveSheet`, "As the team sees it now", Archive as a quiet button, History. References: Clear Street's wide dated news rows and United Carriers' ruled dated list (Details), and the pinned-first message boards of Basecamp and Slack (recalled). Mobbin and pixlpin not browsed.

The email words editor (`/admin/emails/<kind>`) is two columns from 1200px (words left, a sticky preview right; one column below): Subject line, Opening, then the fixed live parts as a dashed, tinted, numbered list headed "Filled in for each person, always there", then Closing and the words that fill themselves in. The preview dims while it redraws (fade only with reduced motion off). Send history is a plain table in a flush card with an empty state.

## Public pages and blocks

The eight public pages (home, jobs, sunday, get-involved, learn, watch, team, try) are built from a list of blocks, so the page editor ("Page editor" below) can reorder, hide and reword them without touching code. A page is `PageMeta` (`src/lib/blocks/types.ts`): `seo` (title, description, image) plus `blocks`, each with an `id`, a `type`, an optional `hidden` and plain-data fields (words, lines, `{label, href}` links, photos as `media:<id>`, and fixed choices such as `variant` or `span`). No markup or CSS is ever stored.

- **Block types**: `hero` (photo or page header), `jobCards` (home cards or jobs tabs), `openRoles` (live), `thisSunday` (live), `photo`, `text`, `steps` (timeline, accordion, facts), `quote`, `cta` (`JoinPrompt`), `tryForm` (`TryForm`), `video`, `verse` (the NRSV notice is never a field), `guides`, `deskTour`, `news`, `signIn`. Where one type looks different on two pages it has a `variant` from a fixed list, never free CSS.
- **Renderers**: `src/lib/components/blocks/<Type>Block.svelte` (variant markup in `parts/`), drawn in order by `PageBlocks.svelte`, which skips hidden blocks, puts the photo hero outside `.page-wrap` and gives a run of blocks with a `span` (`s-3 m-6` to `s-12 m-12`) one `.dash` grid. Each renderer carries the section's own scoped CSS; anything reaching into a child component uses `:global(...)`.
- **Inline formatting**: `inline` fields take `[text](href)`, `*em*` and `**strong**` only, drawn by `InlineText.svelte` from marked's inline lexer as Svelte elements, never `{@html}`. Links starting `http` open in a new tab.
- **Links** (every `link`, `links`, address field and inline link): only `/...` (never `//`), `#...`, `https://`, `http://` or `mailto:`. `validatePageMeta` rejects anything else; `InlineText` shows an unsafe link as plain words.
- **Live values** are never frozen into words: live blocks read page data (`openRoles`, `thisSunday`, the timeline's service card), and words may hold a token from `src/lib/blocks/tokens.ts` (`{streamTimes}`, `{liveTime}`, `{job}`) filled at render.
- **Photos**: `media:<id>`, id = the photo stem (the media library's id). `resolvePhoto(ref, page.data.libraryPhotos)` in `src/lib/blocks/photos.ts` takes every id, the hub's own six included, from the ready library picture `loadPage` (and the preview's `loadWorkingPage`) put in `libraryPhotos` via `libraryPhotosFor`: `/media/<id>/<width>.jpg` src and srcset, alt, size and the focal point as `object-position`. A missing or unreleased picture is left out, so its slot draws the panel, never a broken image. The hub's own six (`builtInFromLibrary`) keep their static display size and get an inline focal point only once it is moved off the centre (so the hero's own 50% 30% crop stays); held back in the library = the panel; no library row or no D1 = the static copy in `static/photos`.
- **Defaults**: `src/lib/content/pages/<slug>.ts` build today's page from the content modules; `defaultPage(slug)`.
- **Stored pages**: a `documents` row, kind `page`, slug = the page slug. The published `meta` holds the whole `PageMeta` (`{ seo, blocks }`) and `body` stays empty: the largest default (home) is about 5,300 characters against the 20,000 cap on `meta`, and a test keeps every default under half of it. `loadPage(db, slug)` in `src/lib/server/public-pages.ts` is the single entry point: the published copy if `validatePageMeta` passes (`source: 'document'`), otherwise the code default (`source: 'code'`) for a missing page, a draft, an invalid copy or D1 being down, with the problem logged. Never an empty page.
- **Share picture**: `seo.image` is a `media:<id>`; `loadPage` hands it to `Seo` only when that picture is `isPublicReady`, otherwise the default share card shows.
- **`/admin/pages`** (`pages.edit` to view) lists the eight pages, each linking to its editor, with Published, Draft changes not live yet, or Planned for <when>. "Copy today's words in" (`pages.publish`; home also needs `pages.publish.home`, admins) makes and publishes any missing page from its default, credited to `Import`, and never touches one that exists; the card and the "Until a page is copied in" line go once all eight are in. The enhanced form handles its own result (never stuck on "Copying them in...").
- **Checks**: `validatePageMeta` is strict (known types, every field the right kind, no unknown fields, unique ids) and is driven by `src/lib/blocks/registry.ts`, which also names each type and field in plain words for the editor.

### How to add a block

1. **Type**: a `<Name>Block` in `src/lib/blocks/types.ts`, added to the `Block` union. Plain data only; a `variant` or `span` from a fixed list if it needs one.
2. **Registry**: an entry in `BLOCKS` (`registry.ts`) with a plain-words label, help and every field (`text`, `longtext`, `inline`, `lines`, `link`, `links`, `photo`, `select` with options, `items` with sub-fields). `validatePageMeta` checks against it, so nothing else is needed for validation.
3. **Renderer**: `src/lib/components/blocks/<Name>Block.svelte` built from the `ui/` components and tokens, with its CSS beside it, and a branch in `PageBlocks.svelte`.
4. **Default**: use it in a page default under `src/lib/content/pages/` if a page should show it.
5. **Test**: a case in `src/lib/blocks/blocks.spec.ts` (accepted, and rejected with a bad field); `src/lib/content/pages/pages.spec.ts` checks every default still validates and keeps its words.
6. **Record it** here in the same commit.

### Page editor (`/admin/pages/<slug>`)

A focused screen (no app frame, like the guide editor: `(admin)/+layout.svelte` lists both routes), built from the registry, so a new block type gets its form for free.

- **Layout**: a slim top bar (All pages, the page name, the save state in grey words, Live page). From 1024px two columns: the sections list, then "Search and sharing", on the left; the chosen section's fields, the preview, "Publish later" and History on the right. Phones stack them; Edit scrolls to the fields and Done goes back to the row. Publish controls sit in a sticky footer bar (Save, Save and preview, Publish; phones show Save and Publish).
- **Sections list**: a numbered, ruled list (big grey number, block label, first words from `firstWords`, a Hidden badge, "Needs fixing" when the server found a problem). Each row: Edit, Up, Down, Hide or Show, Remove (a confirm sheet says it stays in the history). "Add a section" opens a sheet of every block type with its label and help, and "Put it after" (the chosen row by default). Nothing is drag-only.
- **Fields** (`FieldForm.svelte`, recursive for `items`): `text` an input, `longtext` a textarea (its renderers print plain words, so formatting would show as marks), `inline` the shared `BlockEditor` with only Bold, Italic and Link (`INLINE_BLOCKS`; the page draws these with `InlineText`, so it is the one kind where Markdown is shown safely). BlockEditor hides Boxes and the "/" hint when the subset has none, and its element ids are per instance (`$props.id()`), so several sit on one form. Hints say tokens in plain words ("Leave {streamTimes} where the service times go: they fill in by themselves") and label style-only fields with the style's own name, `select` a list in plain words (`CHOICE_WORDS` in `src/lib/blocks/edit.ts`), `link` words plus address with the safe-address rule shown as you type, `links`, `lines` and `items` with Add, Up, Down and Remove, `photo` the picture picker.
- **Pictures** (`PhotoPicker.svelte`): a thumbnail and its description, and "Choose a picture" opening a sheet of `isPublicReady` library pictures (plus the hub's own approved photos the page already uses) and "No picture". The server refuses any other `media:<id>`. A library pick shows on the page and in the preview from `/media/<id>/...` (see Photos above).
- **Save**: `SaveSheet` ("What did you change?"), `useUnsavedGuard` with a "Leave without saving?" sheet, and the conflict message when someone saved first (the editor's changes stay on screen). The server runs `validatePageMeta` and the picture check first; `fieldProblems` turns each problem into plain words next to its field and the section's row.
- **Preview**: `/preview/<slug>` (`(public)/preview/[slug]`, `pages.edit`, `private, no-store`, noindex) draws the saved working copy in the public layout under a slim "Preview, not live" bar. The editor shows it in an iframe, Phone (390px) or Desktop (1280px scaled to fit); "Save and preview" reloads it.
- **Publish**: `pages.publish`, and for home also `pages.publish.home` (admins): checked in every action, and the button is replaced by "Only an admin can publish Home. Save your changes and an admin can publish them." Publish checks the saved copy again first.
- **Publish later**: a day and a time on the church's clock (`churchTimeToUtc` in `src/lib/service-status.ts`). The plan stores the saved copy as it was (`page_schedule`, `src/lib/server/page-schedule.ts`); one pending plan per page, a new one replaces it, Cancel ends it. The 5-minute `/api/pull` runs `runDuePageSchedules` in `waitUntil`: it re-checks the content and that the planner still holds the publish capabilities, publishes with `publishContent` (live copy only, working copy untouched, a revision), and records a problem otherwise; the editor says when a plan did not happen. Public requests never write.
- **History**: who, when, note, action, with Restore (working copy only; publishing stays a separate step; off while there are unsaved changes).
- References (2026-11-22): the numbered ruled list row; the common block-editor shape of a section list beside the selected section's fields with publish controls in a sticky footer. Details returned marketing sites only, so nothing else was taken.

## Page templates

**Report** (`/admin/report`, patterns from Monarch's summary band, Mercury Insights, Stripe
reports, Plausible): a `KpiStrip` of five numbers, each with the change since the period
start in words ("up 3 since October 21"); a 30 days / 90 days / 1 year switch; one chart per
question in a headed `Card` with one sentence under the title; a plain data table last. Time
is a line or area, categories are bars, no pies. With fewer than two days of data it shows
the five numbers and "Trends appear here as the days add up. Counting since <date>." and
never invents history. **Print**: the "Print this report" button shows a separate
`.print-only` article (church name, "Media Team report", the period, the five numbers, three
or four plain sentences from `reportSentences`, and the numbers as tables instead of charts),
US Letter portrait, one page, black on white, no sidebar, nav or buttons. Sentences are only
written when the numbers support them and never name a person. Charts have text
alternatives; the table counts too.

**Church overview** (`/admin/staff`, for the pastors and other church staff; patterns from
Playground's stacked "upcoming spots" rows and Calendly's divided feature rows, inside the
Monarch dashboard frame; 2026-11-22): read only, so no buttons that change anything. Lead
card "This Sunday, <date>" (`s-12`): one plain sentence that answers "are we covered?" in
`--t-lg` bold, then a `KpiStrip` (jobs with someone, said they will be there, not heard yet,
need someone). Then "Who is serving" (`s-7`, rows per service: job `Badge`, name, status
`Badge` Will be there `ok`, Not heard yet `neutral`, Needs someone `warn`; never red, and
"can't make it" shows as Needs someone without the name) beside "Open jobs, next 8 weeks"
(`s-5`, a date block per Sunday with the open jobs as job badges; "Every job has someone for
the next eight weeks." when none). Then training per job beside "The team at a glance"
(counts only) (`s-6` each), and guide links as bordered tiles (`s-12`). No emails, phone
numbers, away dates or enquirer names, ever.

**Dashboard** (`/my`, `/admin`): a slim `PageHeader` with a greeting (no
date chips: the date is said once, in the card that owns it), then one `.dash` grid of
headed cards. Coordinators: a `KpiStrip` of four numbers (full width), the lead card "Gaps
to fill" (`s-8`) beside jobs filled each Sunday (`BarChart`, stacked) over coverage by job
(`.dash-col`, `s-4`); with no gaps the chart leads (`s-8`) beside coverage (`s-4`). Then new
enquiries beside recent changes, and hub sign-ins (a `Meter` and the latest four) beside
training by job (`s-6` each). Team:
the next Sunday hero (countdown, arrive, service, where; `s-8`; on phones the two actions
sit straight under the countdown so "I can't make it" is on the first screen, then arrive
and service side by side with where under them) beside a `Meter` with the one next action
(`s-4`; the ring stays beside its words down to 360px), then the steps with "Up next"
(`s-5`) beside your next Sundays (`s-7`), the team
this Sunday and help full width.

**Sunday morning** (`/my` on a day you serve, booth piece D, 2026-11-22): the same theme, a
denser layout. A sky band (`s-12`) leads: the live/next lamp with its words, then three facts
split by hairlines (Arrive by in `--t-2xl`, your job and service, where), then your yes ("I'll
be there" or "You've said you'll be there") and "I can't make it". Under it three cards side by
side (`s-4` each, `m-6` on tablets): your checklist (progress and the page's one primary
button, "Open my checklist"), your team as job-coloured strips with "The usual order" in the
header, and "Something's wrong?" (a warm card: your job's most asked troubleshooting guides,
"Every troubleshooting guide" and "Search the guides"). The usual cards (countdown, ring,
steps, team, "Something not working?") step aside that day; your next Sundays and help stay.
The checklist card uses `SegMeter`, the same meter as the checklist page. No third theme: the booth mockup's charcoal was folded into the decision, not the tokens.

**Public home**: a full-bleed photo hero (headline up to 84px, one white button, and This
Sunday as a solid card on the photo, bottom right; stacked under the words on phones), the
four job cards, then a `.dash` row of three different weights: where we need people
(bars only for jobs with gaps, green ticks for covered ones, one positive line when all
are covered), news, and the verse as a navy serif card with the NRSV notice as its
footnote. Then the coordinators' story beside "Learn it at home first", and the sign-up
form itself in a tinted band to finish.

**Sign-up** (`/try`, `/try/thanks`): a serif title, what happens next in three numbered
lines and a photo on the left, `TryForm` in a lifted card on the right (sticky from
1024px). The thank-you page says who gets in touch and offers the jobs and the guides.

**List** (`/admin/roster`, `/admin/logs`, Coming up): `PageHeader` with the primary action
in `actions`; filters as secondary Buttons; a `flush` Card holding `ul.ui-list` of
`ListRow`, or a `Table stack`. `EmptyState` when the list is empty.

**Detail** (`/my/this-sunday`, a Sunday in admin): `PageHeader` with `back` and badges in
`meta`; `.grid-main`: the main column holds the timeline or team per service, the side
column a details Card (time, room, who to ask) like a profile panel.

**Form** (`/my/cant-make-it`, `/my/details`, sign-in): one `Card pad="lg"` in the main
column with `Field`s stacked 20px apart and one full-width primary `Button` at the end;
the side column explains what happens next. Errors in the field and in a `note-bad` at the
top. Never more than one form per card.

**Public story page** (home, jobs, get involved): an approved photo with a serif display
headline and one primary action ("Try a Sunday"); then the four jobs as cards with a job
edge, a photo, the time it asks and "what you need to know"; then a short story from a real
team member (name, photo, one quote); then one "join us" prompt to finish. Copy speaks to
someone who has never done it.

**Schedule editor** (`/admin/schedule`): dense through layout. From 1280px one compact
row per Sunday (56px): the date with its gap count (a warm bar on the left edge when there
is a gap), the six jobs across, and one button at the end that says what the extras hold
("Standby Riley · 1 away") and opens them in a drawer under the row (standby, learning,
away, note). The header has one pill per service over plain job names with a colour dot.
Names read as a table: a dropdown shows its border and arrow when you point at its row or
focus it; "Needed" cells (dashed, warm) and unsaved cells (sky) always stand out. The page
scrolls, never the grid, and the header row sticks. Names are 16px from 1280 to 1535px so
"Not needed" fits its column, 18px from 1536px. Below 1280px: one Sunday at a time as a
card, with Earlier and Later buttons (52px) and a jump list of every Sunday with its gap
count; the extras sit behind the same button. A link to `#week-<date>` opens that Sunday in
both layouts.

**Guides** (`/wiki`, `/wiki/<slug>`, `/admin/wiki`): the signed-in rule is edge to edge, and
long-form reading is the one place text keeps a measure (about 70ch, 18px, 19px from the
wide breakpoint, line height 1.6) while the page itself still fills the panel. Images and
tables may use the whole column.

- _Home_: `PageHeader` "Guides", then a 56px search button ("Search the guides", Ctrl K
  hint on wide screens, max 44rem) as the one lead element; "Something's wrong?" (the
  `troubleshooting` guides as large link rows); one `Card` per top-level guide (title,
  summary, count, job edge when the area maps to a job); "Recently updated" (5 rows).
  Empty: `EmptyState` "No guides yet", and coordinators get "Write the first guide".
- _Article_ (polished 2026-11-22, this replaces the older description below where they differ): the reading column is at most 50rem and centred, so body text stays near 70 characters. From 1200px a flat guide tree (272px, 300px from 1440px, sticky, own scroll, a hairline edge, no card) with "Hide" (remembered on the device as `cv-wiki-tree-hidden`; "Show the guide list" brings it back). Below 1600px the current guide's headings sit under its row in the tree with scroll-spy; from 1600px, or from 1280px with the tree hidden, they move to the "On this page" rail (232px). Under 1200px a slim sticky bar (frosted `--bg`, 44px buttons): "All guides", "On this page" (both `Sheet`s) and "Search". The header is content first: one row with the breadcrumb and quiet ghost tools (Copy link, Print, My checklist on job guides, Edit for coordinators; one "More" menu when the header is under 46rem, a container query), then a 56 to 72px cover band in the section's tint with the 64px section icon over its edge, the serif h1, the lede and one 16px meta line (section, extra job pills, "Last edited ..."), a hairline under it. Below the body: "Did this guide help?" ("Yes, it did" thanks; "No, I'm still stuck" opens who to ask, "Something is wrong", Search and the team; nothing stored or sent), child guides, Previous and Next.
- _Pictures_: pictures that follow each other are one gallery (`layoutBlocks`, `src/lib/editor/layout.ts`): 4:3 tiles in auto-fill columns from 15rem, the description as a 16px caption under each, a small "Enlarge" chip. A single picture keeps its shape (40rem wide, 32rem tall at most); phones never crop. A callout title that repeats its label word is dropped (`calloutTitle`).
- _Article, before the polish_, three zones from 1280px: guide tree 272px (sticky, own scroll), article
  column, "On this page" rail 220px (sticky, h2 and h3, current heading marked with a bar
  and bold). 1024 to 1279px: tree and article; "On this page" becomes a labelled
  disclosure under the title. Under 1024px: article only, with a row of two 52px buttons
  under the title, "All guides" (the tree in a `Sheet`) and "On this page". Above the body:
  breadcrumb, serif h1, summary as the lede, badges, "Last edited <when> by <name>" (16px,
  `--ink2`), and "Copy link", "Print", "Edit this page" (coordinators). Below it: "Who to
  ask", child guides as cards, Previous and Next as two large link cards.
- _Search palette_ (the hub search, 2026-11-22): one native `<dialog>`, full screen under 640px, a
  640px panel above. 56px input with 20px text. Results grouped by kind under plain headings
  ("Fix it now" always first, then Sundays, Guides, Checklists, People...), each row 60px or
  taller: a 36px kind icon tile (warm for fixes, accent for Sundays and actions), bold title,
  a "where" line, a two-line snippet with `<mark>`. Nothing typed: Recent pages, Fix it now, Do
  something. A warm "No signal" strip when it searches the saved copy. Arrows, Enter and Esc.
  Always reachable from a visible Search button; Ctrl/Cmd+K and "/" are extras. Patterns: the
  guide palette it grew from, docs-site palettes (grouped results, recent first) and Spotlight
  (icon per kind); Details offered only marketing pages.
- _Editor_: the focused writing screen below.

**Focused writing** (`/admin/wiki/<id>` and `/new`, 2026-11-22): editing gets its own calm,
full-height screen. The admin layout drops the sidebar, header and tab bar for this one route
(`(admin)/+layout.svelte`, the coordinator guard still runs).

- _Slim bar_ (64px, 60px on phones, sticky, `--sf` with a hairline): "Back to the guide"
  (or "All guides" for a new one), the title, the save state in words with a dot ("Saved",
  "Saved 2 minutes ago", "Saving", "Not saved yet"; amber dot when unsaved, and "A copy is kept
  on this computer" for screen readers and on hover), Preview (below 1280px only), Save, and a
  quiet menu: Page details, How to write a guide, View as the team sees it, History, Move this
  guide, Archive this guide (both open the list's own sheet via `/admin/wiki?move=<id>` or
  `?archive=<id>`), Discard changes. Bar controls are 44px; Save is 48px (the one place a
  primary button is under 52px, so the bar stays slim). Phones: the back link is the arrow
  alone, the state shows only when unsaved, and Save reads "Saved" with a tick when clean.
- _Writing column_: 46rem, centred, Title (30 to 40px, 800) and One-line summary as borderless
  fields with small labels above, then a "Page details" button with a one-line summary
  (`detailsLine`) that opens a right-hand drawer (`Sheet side="right"`, bottom sheet on
  phones): Section, Jobs, what people might type, Who to ask, and for a new guide where it goes
  and its address. The drawer opens itself when one of its fields has an error. The body is
  the formatted editor (below), 20px, line height 1.6, borderless, and grows with the text, so
  the page scrolls as one.
- _Formatted editor_ (2026-11-22, `RichBody`, ProseMirror): the guide as the team will see it,
  typed into directly. Headings, bold and italic, links, lists, Steps (a numbered list at the
  top level, or in a box, shows big numbers in circles as in the reader), the four boxes with
  their reader tints and a "Kind of box" menu, a "Title (optional)" field and "Remove box",
  expandable sections with an "Opens to show" field, tables, pictures with "Describe the
  picture" under them, YouTube videos as a thumbnail, dividing lines. Every control inside a
  block is a labelled 44px field or button. Type "/" on a line for the block menu (48px rows,
  icon plus word, arrow keys and Enter, Esc to close, filters as you type; under the cursor, or
  above it near the bottom of the screen). Markdown marks work as shortcuts ("## ", "- ", "1. ",
  "> ", "---", `**bold**`, `*italic*`). When the cursor is in a table, a second toolbar row
  offers Add a row, Add a column, Remove row, Remove column, Remove table; in a link it shows
  the address with Change link and Remove link. Toolbar buttons show `aria-pressed` for what is
  on under the cursor (only while the writing area has the keyboard). Paste from Word or Google
  Docs keeps headings, lists, bold, italic and links, drops styles, and keeps a pasted picture
  only if it is already one of ours. Word's list paragraphs (`mso-list`, with nesting), runs of
  paragraphs or plain-text lines that start with a typed bullet, and two or more numbered lines
  paste as real lists (`rich/paste.ts`, tested in `paste.spec.ts`). Markdown stays the stored format: untouched blocks save
  byte for byte (`src/lib/editor/rich/roundtrip.ts`). "Show the Markdown" in More switches to the
  plain textarea and back; a page the formatted view cannot show exactly opens as Markdown with
  a note saying nothing has changed.
- _Toolbar_ (sticky under the bar, centred, one row from 700px): Heading, Bold, Italic | List,
  Steps | Link, Picture | Boxes (Tip, Careful, If this goes wrong, Good to know, Expandable
  section) | More (Smaller heading, Link to a guide, Video, Table, Dividing line, Undo, Redo,
  Show the Markdown) and "How to write" ("Help" at
  700 to 1199px). Every button is an icon plus a word, 44px; tooltips name the shortcut after a
  short pause on hover and at once on keyboard focus. Phones: five big buttons (Bold, Italic,
  Link, Picture, More, icon over word, 56px) and More holds everything else, including the help.
  Menus close on Esc, a click outside or a pick; arrow keys move through them.
- _Preview_: the formatted editor is its own preview, so the column stays single at every
  width and the bar's Preview button (at every width) swaps in the reader's copy. In Markdown
  mode the preview sits side by side from 1280px as before.
- _Save_: Save (or Ctrl/Cmd+S) opens "What did you change?" with one-tap answers
  (`QUICK_NOTES`) and a field; "Save the guide" saves. A new guide's "Create the guide" saves
  at once. Enter in a one-line field never saves by surprise.
- _Leaving_: with unsaved changes, "Leave without saving?" offers Save first, Keep writing and
  Leave without saving (the local copy is kept). Closing the tab asks through the browser.
- _Help_: "How to write a guide" (right-hand drawer): steps, tip, careful, if this goes wrong
  and adding a picture, each with a plain sentence and an "Add" button that puts it in at the
  cursor, then the four shortcuts (Bold, Italic, Link, Save) as Ctrl or Cmd words.
- _Motion_: menus fade and drop 4px (200ms), drawers slide (280ms), tooltips fade; reduced
  motion gets none of it.
- _History_: "Added when the guides were first brought in" instead of "By Import"; a restore is noted "Restored the version from November 21, 2026" (church time). Newest first; relative time with the exact date beside it, who, the note;
  "Current" marked with a word and a bar; "View" and "Restore this version" always visible.
  The diff marks lines with + and - as well as colour.

**One-tap email link** (`/go/<kind>/<token>`, `GoPage`, `GoNotice`): a simple centred
column (max 40rem) on the public site frame. One lead card (the thanks, the Sunday, the
checklist or the team) with one primary action at most, then one calm secondary prompt: "Sign
in to see all your Sundays", or "Open My Sundays" when the visitor is already signed in as that
person. A link that has run out or no longer matches the rota is a `GoNotice` in words with a
sign-in button, never an error page.

## Do and don't

Do:

- Put the job or service name beside every colour.
- Write buttons as what happens: "Email me a sign-in link", "I can't make it".
- Use `PageHeader` on every page, `Card` for every surface, `Button` for every button, `Field`
  for every input, `DataTable` for every list. `npm run ui:budget` fails if page-local CSS or
  raw controls in `src/routes` go up; lower `scripts/ui-budget.json` when a page adopts the kit.
- Check every screen at 320px (no sideways scroll), 1024px and 1440px, in light and dark.
- Keep one primary button per view.
- Give every guide callout a label word (Tip, Good to know, Careful, If this goes wrong)
  beside its icon and colour.
- Write editor toolbar buttons as an icon plus a word, and keep Restore this version
  always visible.

Don't:

- Use text smaller than 16px, or 16px for anything people need to read. The one
  exception is a legal footnote that has to sit with its quotation (the NRSV notice, 13px).
- Put navy banners inside the page panel in the signed-in areas; the chrome is already
  navy. Use `PageHeader`. (Public pages have no navy frame, so the hero and the verse may
  be navy.)
- Show a placeholder, a dashed box or "photo to come" on a live page.
- Show a chart of zeros. When nothing is open, say so in one line.
- Use emoji as icons, sparkles, glows, gradients-for-show, shimmer or a centred SaaS hero.
- Rely on hover, swipe or colour alone.
- Use red or green for a job, or show "Live" for anything but a service on air.
- Hard-code a new hue: add a token here first. Write page-local CSS for what a kit component
  does, or round a card past `--r-lg`.
- Use em-dashes in user-facing copy.
- Render guide content with `{@html}`, or show Restore or Edit only on hover.
