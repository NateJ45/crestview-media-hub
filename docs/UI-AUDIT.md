# UI audit (2026-12-01)

A whole-hub look at the interface, to set the next round of design passes. It judges against
`docs/DESIGN.md` and outside references, groups findings by the shared component or template
where the fix belongs, and ends with a ranked list of passes that can each run as their own
session. No product code changed in this audit.

## Verdict

The bones are good: the tokens, the kit, the console tiles, the phone tab bar and the `/my`
ticket are better than most volunteer tools. What lets it down is the layer in between. Kit
pieces that each look fine (a grey field, an empty bar, a well inside a card, a header with
five things in it) add up to pages that read as an internal admin tool, especially on wide
screens and on every empty or zero state. The fixes are mostly in about ten shared components
and five page templates, not in a hundred pages.

Three things matter most:

1. **Zero and empty states are drawn as data.** Grey bars at 0%, charts of ten zeros, 36
   locked badges, a grey well inside a white card. New volunteers and a quiet week see this
   first.
2. **Width is not used outside the dashboards.** Forms, settings, detail and help pages sit in
   one 500 to 560px column with the right half of a 1280 panel empty, then scroll for 2,500 to
   3,300px.
3. **Record pages are walls of forms.** The person page, the path editor and the roles page put
   every possible action on screen at once, at equal weight.

## How this was done

- Routes: 119 `+page.svelte` files in `src/routes`, grouped below by template.
- Pictures: about 210 full-page screenshots of every reachable route at 390 and 1280 wide (768
  as well for dashboards), light theme, on a local fixture build with three local sessions: a
  coordinator, a plain volunteer and a worship-only person. A few pages that fixtures leave
  empty (a guide, a course) were read on the live site, read only. Pictures stayed outside the
  repo.
- No route scrolled sideways at 390. Twelve dynamic routes (a guide, a course and lesson, a
  news item, a meeting, a picture, a gear item, a checklist) could not be reached because the
  fixture has none of them; see pass 8.
- References: the local UI catalogue (Quicken, Mixpanel, Midday, Attio, Plain, Height,
  Todoist, Monzo, Duolingo, Brilliant, a getting-started checklist widget, two task tables and
  a support board), with Monarch Money as the benchmark for the signed-in dashboards. Details
  only holds marketing sites, so it added nothing for app templates. Mobbin was not used this
  round; settings and editor references are the thinnest and worth a Mobbin look when those
  passes start.

## Route inventory by template

| Template                       | Routes                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public landing and inner pages | `/`, `/creative`, `/watch`, `/learn`, `/try`, `/try/thanks`, `/preview/<slug>`                                                                                                                                                                                                                                                                                                                                 |
| Sign-in and email links        | `/sign-in` (+ `check-email`, `code`), `/sign-out`, `/go/<kind>/<token>`                                                                                                                                                                                                                                                                                                                                        |
| Team board (one lead)          | `/my`, `/worship`, `/welcome`                                                                                                                                                                                                                                                                                                                                                                                  |
| Console                        | `/my/this-sunday`, `/my/this-sunday/order`, `/worship/order`, `/my/checklist`, `/admin/live`                                                                                                                                                                                                                                                                                                                   |
| Coordinator dashboard          | `/admin`, `/admin/health`, `/admin/report`, `/admin/staff`, `/admin/recap`                                                                                                                                                                                                                                                                                                                                     |
| List or table                  | `/admin/people`, `/admin/roster`, `/admin/training`, `/admin/draft`, `/admin/schedule`, `/admin/content`, `/admin/news`, `/admin/media`, `/admin/wiki`, `/admin/courses`, `/admin/checklists`, `/admin/gear`, `/admin/faults`, `/admin/shoots`, `/admin/meetings`, `/admin/emails/history`, `/admin/logs`, `/admin/search`, `/admin/feedback`, `/my/team`, `/my/news`, `/my/for-you`, `/my/shoots`, `/my/gear` |
| Board                          | `/admin/enquiries`, `/admin/training?view=board`, schedule Board view                                                                                                                                                                                                                                                                                                                                          |
| Record (detail)                | `/admin/people/<name>`, `/admin/paths/<job>`, `/my/gear/<id>`, `/my/recap/<date>`                                                                                                                                                                                                                                                                                                                              |
| Form or settings               | `/my/details`, `/my/settings`, `/my/availability`, `/my/calendar`, `/my/cant-make-it`, `/my/swap`, `/my/check-in`, `/my/problem`, `/admin/setup`, `/admin/people/roles`, `/admin/people/under-18`, `/admin/content/settings`, `/admin/first-sunday`                                                                                                                                                            |
| Editor (being rebuilt now)     | `/admin/pages/<slug>`, `/admin/news/<slug>`, `/admin/wiki/<id>`, `/admin/content/*/<x>`, `/admin/emails/<kind>`, `/admin/panic/<slug>`, `/admin/courses/<slug>`, `/admin/checklists/<slug>`, `/admin/meetings/<slug>`, `/admin/media/<id>`                                                                                                                                                                     |
| Reading                        | `/wiki`, `/wiki/<slug>`, `/wiki/library`, `/my/help`, `/my/first-sunday`                                                                                                                                                                                                                                                                                                                                       |
| Learning                       | `/my/learn` and its tabs, `/my/learn/c/...`, `/my/learn/practice/...`, desk, slides and stream trainers                                                                                                                                                                                                                                                                                                        |

## Findings by shared component

Severity: **High** hurts most pages or the first impression, **Med** a template, **Low** polish.

### Field and FormLayout (`ui/Field.svelte`, `ui/FormLayout.svelte`, field rules in `src/app.css`)

- **High. Inputs look disabled.** Text inputs and textareas are filled with the warm page beige
  and carry grey "Type here" placeholders, so an empty form reads as switched off (`/my/details`,
  `/my/cant-make-it`, sign-in, every sign-off form, the editors). Better: a white or `--sf`
  fill with the hairline border, a darker border on hover, the focus ring as now, and
  placeholders only where they show a real example. Reference: Plain and Linear forms; the
  sign-in card already does it better than the team pages.
- **Med. Every field has equal weight.** Optional fields (pronouns, fun fact, notes) are full
  size and in line with required ones; textareas are 127px tall for one sentence. Better:
  optional fields grouped under a quiet "More about you" or a two-up row, textareas that grow
  from two lines.
- **Med. Checkboxes are 20px with the label far from the help text** (`/admin/content/settings`,
  `/my/details`). Make the whole row the target (as the sign-in "shared computer" row already
  does) and reuse that row everywhere.

### EmptyState (`ui/EmptyState.svelte`) and zero states (`ui/ProgressBar`, `SegMeter`, `Meter`, `BarChart`, `AreaChart`, `Ring`)

- **High. Empty states are framed twice.** A grey well inside a white `Card`, inside the panel,
  with the action far away in the header (`/admin/news`, Guides, Courses, Meetings, Shoots, Gear,
  Faults, Documents, `/my/calendar`, `/my/shoots`, the "No thanks yet" cards). Better: one
  surface, the icon, one sentence, and the header's action repeated as the button when the
  list is empty (DESIGN.md already allows this for `ContentList`). Reference: Plain's empty
  Companies table keeps its column headers and says one line; Attio's Home gives each empty
  section one reason and one button.
- **High. Zero is drawn as data.** Empty segmented bars ("Checklist, 0% ready", "Get set up 0 of
  5", "Your first week", the Confirmations tile, eleven identical "0 of 5 steps" on the Training
  board), a "Your year" chart of ten zeros, an XP chart of five zeros, a "0/6" ring. DESIGN.md
  says never a chart of zeros. Better: a rule in the components themselves: at zero a bar or
  meter draws nothing and shows the words ("Not started"), a chart with fewer than two non-zero
  points shows a sentence instead, a ring at zero shows the count only.
- **Med. Contradictory states.** A job chip says "Trained" beside "0 of 5 steps" (Academy home,
  the person page). When the Training tab says Trained, the path should read "Signed off" and
  hide its step bar.

### PageHeader (`ui/PageHeader.svelte`) and the tour invitation (`tours/TourSlot.svelte`)

- **High. Headers wrap raggedly.** Title, help icon, a count line, a subtitle, actions and
  sometimes the tour invitation share one cluster. On `/my` the subtitle floats right of the
  greeting while the tour strip sits under it; on `/my/this-sunday` at 390 the help icon drops
  to the subtitle line; on Enquiries and Report the subtitle truncates; some pages have a count
  line and a subtitle that repeat each other, Setup and Worship documents have neither. Better:
  a fixed grid of title row (icon, title, help, actions right), then ONE meta line, and the tour
  invitation as its own slim row under the header (or in the top rail), never inside it. The
  help icon always sits after the title on the title row.
- **Low. Mixed date formats.** The top rail says "Sun 20 Dec", cards say "Sun, Dec 6". Pick one
  formatter in `src/lib/team.ts` and use it in `TopRail`.

### DataTable on phones and at 1280 (`ui/DataTable.svelte`, `ui/data-table.ts`, `ui/Toolbar.svelte`, `ui/Tabs.svelte`)

- **High. Phone cards print every column, empty or not.** Roster, Training, Staff, Draft rota,
  Job wording and Pages become key and value cards of three to seven lines each, including
  blank "State", "Last edited", "Preferences: None", so `/admin/roster` is 3,700px and
  `/admin/staff` 4,370px at 390. Better: a compact card (`ListRow` shape: title, one meta line,
  one status chip, chevron) by default, empty values dropped, and `Column.phoneHide` used more.
  Reference: Plain's thread list.
- **Med. Wide tables clip with no cue at 1280.** Schedule, Training, Draft and Staff run off the
  right edge; only the edge fade hints at more. Better: on Schedule, a service switch
  (Traditional, Contemporary, Both) so one service fits; elsewhere a visible "more columns"
  shadow plus sticky first column (DESIGN.md already describes it; check every table has it).
- **Med. Filter layers stack.** People has tabs, then a Segmented (Everyone, Under 18s), then
  search and a job select: three rows before the table. Documents and Emails add a second and
  third pill row under the tabs. Better: one `Toolbar` row (search, one Segmented, a Filters
  menu) inside the table card, as in the task-table reference.
- **Med. Tabs clip at 390 with no cue** (Academy: Progress is cut off; content tabs). Add the
  edge fade and scroll the active tab into view.

### Card grids and the dashboard (`ui/Card.svelte`, `.dash` in `src/app.css`, `ui/KpiStrip.svelte`)

- **High. Cards in a row are not equal height, so the shorter one leaves a hole.** Today
  (Training by job beside "Hub use"), Rota health, Staff, the person page, Progress. DESIGN.md
  asks for equal-height cards; the `.dash` rows need `align-items: stretch` and the card body
  to fill, with the short card taking a second item or a smaller span.
- **Med. Striped card headers.** The hatched background on every `Card` header reads as texture
  for its own sake on pages with eight cards. A flat `--sf` header band would be calmer.

### AppShell, Sidebar and TopRail (`AppShell.svelte`, `Sidebar.svelte`, `HubNav.svelte`, `TopRail.svelte`)

- **Med. The workspace switcher is the heaviest thing in the sidebar.** Three stacked pills (My
  Sundays, Worship, Coordinators) with a white active pill outweigh the page links under them.
  Better: one row with the workspace name and a switch menu, as in the Plain and Quicken rails.
- **Low. The phone tab bar sat over content in full-page captures.** Probably a capture
  artefact of a fixed bar, but check that every page's last item clears the bar plus the
  safe area (DESIGN.md "Fixed strips never cover content").

### PageAside (`ui/PageAside.svelte`)

- **Med. Stacked aside cards clip.** On a guide at 1280 the aside stacks five cards (This guide,
  Share, Practise, On this page, Did this help); their contents are cut off ("Edit this page"
  half hidden, "Practise on a practice..." truncated, a raw URL wrapping over three lines).
  Better: at most three aside cards, the share link as a button with no raw URL, and no card
  with its own clipped height.

## Findings by template and page

### Team board (`/my`)

- **High at 1280.** The ticket is a 560px column and the right column holds one 130px "Your
  path" card, so two thirds of the panel is empty while "Get set up" runs the page to 1,870px.
  Better: from 1024px, ticket left, and "Your next Sundays" plus "Your path" in the right column;
  "Get set up" as a slim checklist widget (pill "Get set up 1 of 5" that opens, done steps
  ticked and greyed) instead of five open blocks with live Appearance and Text size controls
  inside. Reference: the getting-started widget in the catalogue; Monzo's home for one dominant
  card and a short list below.
- **Med.** "Your next Sundays" shows three identical outlined "Confirm" buttons; one "Confirm all
  three" (or a single row action) keeps the ticket's "I'll be there" as the only strong button.
- Phone (390) is the best screen in the hub. Keep it.

### Coordinator overview (`/admin`, `components/admin/*`)

- **High. The same fact appears five times.** Sunday Dec 6's gap is in Needs you, the Coverage
  tile, "Next up", "Cover and gaps" and "Jobs filled each Sunday"; confirmations are in a tile
  and in "Who has confirmed". The page is 2,680px at 1280. Better (Monarch, Quicken): Needs you
  first, then one row of four tiles, then a two-column body where each card answers a different
  question; drop "Next up" (Needs you and Cover and gaps hold it) and fold "Who has confirmed"
  into the tile's detail.
- **Med. "Your first week" outranks real work.** It sits above the status tiles; move it under
  Needs you as the slim checklist widget, or into the top rail.
- **Med. Needs you's empty columns** ("Nothing here." twice) take two thirds of its width.
  When a column is empty, collapse it to a one-line "Today: nothing" and give the space to the
  column with rows.
- **Low.** "Jobs filled each Sunday" wraps one bar onto a second row; "Hub ..." title truncates.

### Record pages (`/admin/people/<name>`, `/admin/paths/<job>`)

- **High. The person page is a wall of forms.** At 1280 it is 3,290px: three identical sign-off
  forms (Which Sunday, Note, Sign off) for steps 3 to 5, an Under 18 form, a First Sunday form,
  then lists, while the left column ends a third of the way down. DESIGN.md says only the next
  step's "Sign off" is primary. Better (Attio and Height record pages): a header with the key
  facts as chips (jobs, status, last signed in), tabs (Overview, Learning, Sundays, Care), and
  one "Sign off <next step>" action that opens a `Sheet`; later steps listed, not formed. The
  Under 18 form belongs behind a "Mark as under 18" button.
- **Med. `/admin/paths/<job>`** stacks five step cards of equal-weight fields under a blank
  intro editor. Same fix: a step list with one open step at a time.
- **Med. `/admin/people/roles` leads with a red error panel** for a normal setup condition, then
  two near-identical forms. Use a calm `Notice` and one "Grant a role" form.

### Forms and settings (`/my/details`, `/my/settings`, `/my/cant-make-it`, `/admin/setup`, `/admin/content/settings`)

- **High at 1280. One narrow column, half the panel empty**, privacy choices last, Save at the
  bottom of 1,600px. Better: the settings-grid pattern DESIGN.md already has ("Settings grid"),
  section title and help on the left third, fields on the right, so the page is wide and short;
  on `/my/details` a live preview of the profile card in the right rail (how teammates see you),
  Save in a sticky footer. Reference: Height's detail with a right panel; Todoist's
  setting-and-value rows.
- **Med. Raw values on screen.** Setup shows environment variable names, Hub settings shows full
  form URLs, Logs shows ISO timestamps. Show words ("Forms in the hub: off"), a link button
  instead of a URL, and the shared date formatter.

### Reading and help (`/wiki`, `/wiki/<slug>`, `/my/help`)

- **Med. Guide cover band is an empty pale strip with an icon.** It reads as a placeholder.
  Either a real cover (job colour band with the job icon and name, like the cue tiles) or none.
- **Med. `/my/help`'s right half is a "Pick what is wrong" placeholder.** Open the most common
  card for the person's job by default, and drop the repeated "Draft to check" from every row
  (say it once at the top while cards are unchecked).
- **Low. Guides home** is two long text lists; the troubleshooting list could be the "Something's
  wrong" large rows DESIGN.md describes, with the guide tree as cards.

### Learning (`/my/learn/*`, `components/game`, `components/academy`)

- **High. Progress is 3,300px at 1280** with two zero charts, a level ladder, a "No thanks yet"
  card, then 36 badges of which 34 are grey locks. Better: level card and "Close to earning" up
  top, earned badges as a shelf, locked ones behind "See all 36"; the year as a sentence until
  there are three served months. Keep the never-cross rules (own numbers only, nothing red).
- **Med. `/my/learn/paths` stacks three progress devices before step one** (path bar, step
  meter, ring); keep one. Course page: the current lesson should be the big card with "Carry
  on" in it (Brilliant's path), not a small aside button.
- **Med. Desk trainer at 390** lists 29 controls in one column; group them by area with a
  folded list per group.

### Console (`/my/this-sunday`, order, checklist)

- Strong at 1280 (`CueTile` grid). **Med at 390:** "Schedule of service" becomes one tile plus a
  "Full order" button in a sideways scroller; show the next three items as a list instead. The
  "Run of service" timeline shows empty grey segments before the day; show only the times.

### Public and sign-in

- The landing page was redesigned recently and reads well; keep notes short. **Med:** on
  `/sign-in` at 1280 the `Dock` floats in the middle of the page under the form card, beside
  the side cards; it should sit at the bottom edge as on other public pages. **Low:** `/go/*`
  without the link secret is a bare 404 by design (dormant); when the switch goes on, check the
  `GoNotice` path, not this one.

### Typography consistency

- **Low.** Serif headings appear on worship, search and the 404 but sans on volunteer pages, so
  `/worship/order` and `/my/this-sunday/order` are the same screen in two type styles. Pick one
  rule in DESIGN.md (serif for reading pages only) and apply it.

## Editor issues for the editor pass

The editor overhaul (`EditorFrame`, `SaveSheet`, `ListEditor`, the content editors) is being
built in another session; it is not planned again here. Things it may miss:

- `/admin/pages/home` at 1280: the section table is squeezed into the left column with its Edit
  and More buttons clipped at the right edge, cells wrapping to four or five lines, and a gap
  above the sticky bar.
- `/admin/pages/home` at 390 is 3,800px with Status and "Publish later" at the bottom and the
  "Change the words" hint mid-page; status belongs under the top bar.
- `ListEditor` rows (Usual order, Learn guides links) leave 30 to 40% of the row empty and use
  four unlabelled 24px icon buttons (up, down, archive, remove); at 390 the titles wrap to four
  or five lines. One labelled overflow menu per row plus a move handle with a button
  alternative.
- `/admin/emails/<kind>` preview at 390 is a 700px blank box; the "These fill themselves in"
  list shows raw `{firstName}` braces.
- `/admin/content/jobs/<key>` is seven tall textareas for one sentence each; a two-column field
  grid or a live preview of the job card would halve it.
- `/admin/wiki/new` toolbar wraps "How to write" onto a second line at 1280.
- Save is a greyed button beside a loud Publish in several editors: the save state should be
  words, Publish the one primary.
- The field fill and empty-state findings above apply to every editor; take them from pass 1
  rather than restyling inside the editor.

## Ranked passes

Each pass can run as its own session. File sets are chosen so passes do not collide; where two
touch the same area the order is stated.

1. **Kit states: fields, empty, zero (M).** Field fill and placeholder rule, whole-row
   checkboxes, single-surface `EmptyState` with its action, the zero rule in bars, meters,
   rings and charts, contradictory "Trained, 0 of 5". Files: `src/app.css` (field and card
   header rules), `ui/Field.svelte`, `ui/FormLayout.svelte`, `ui/EmptyState.svelte`,
   `ui/ProgressBar.svelte`, `ui/SegMeter.svelte`, `ui/Meter.svelte`, `ui/Ring.svelte`,
   `ui/BarChart.svelte`, `ui/AreaChart.svelte`, `ui/Card.svelte`, `academy/JobProgress.svelte`,
   DESIGN.md "Fields" and "Charts". Lifts every page; coordinate with the editor session only
   on `src/app.css` (merge, do not race).
2. **Header and shell (S).** `PageHeader` grid (title row, one meta line), tour invitation out of
   the header, help icon placement, sidebar workspace switcher, shared date format in the rail,
   tab-bar clearance. Files: `ui/PageHeader.svelte`, `ui/SlimHeader.svelte`,
   `tours/TourSlot.svelte`, `Sidebar.svelte`, `HubNav.svelte`, `TopRail.svelte`,
   `AppShell.svelte`, `src/lib/team.ts` (date formatter only). Pages that pass a second
   subtitle get a one-line fix each.
3. **Coordinator Today (M).** De-duplicate the overview, Needs you empty columns, first-week
   widget, equal-height `.dash` rows. Files: `src/routes/(admin)/admin/+page.svelte`,
   `components/admin/NeedsYou.svelte`, `NextUp.svelte`, `CoverageStrip.svelte`,
   `SystemsStrip.svelte`, `TrainingGlance.svelte`, `GapCover.svelte`,
   `tours/CoordinatorWeekCard.svelte`, the `.dash` rules in `src/app.css` (after pass 1 lands).
4. **Record pages (L).** Person page as header, tabs and one sign-off sheet; paths editor as a
   step list; roles page calm. Files: `src/routes/(admin)/admin/people/[name]/*`,
   `src/routes/(admin)/admin/paths/[job]/*`, `src/routes/(admin)/admin/people/roles/*`,
   `components/admin/TrainingCard.svelte`, `TrainingCell.svelte`, `FirstSundayPlan.svelte`,
   `components/minors/*`, `components/profile/ProfilePanel.svelte`. No server logic changes:
   `signOff` and its guards stay as they are.
5. **Lists on phones and wide tables (M).** Compact phone cards with empty values dropped, the
   more-columns cue and sticky first column, one-row toolbars, tab overflow cue, Schedule
   service switch. Files: `ui/DataTable.svelte`, `ui/data-table.ts` (+ spec),
   `ui/Toolbar.svelte`, `ui/Tabs.svelte`, `ui/FilterBar.svelte`,
   `src/routes/(admin)/admin/schedule/+page.svelte`, the column definitions in the roster,
   training, staff and draft pages.
6. **Team pages use the width (M).** `/my` two-column board from 1024px and the Get set up
   widget, `/my/details` settings grid with a live profile preview and sticky save,
   `/my/settings`, `/my/cant-make-it`, `/my/help` default card, `/admin/setup` and Hub settings
   in words. Files: `src/routes/(team)/my/+page.svelte`, `my/details`, `my/settings`,
   `my/cant-make-it`, `my/help`, `components/team/FirstRunCard.svelte`, `SundayList.svelte`,
   `components/profile/PictureEditor.svelte`, `ProfileCards.svelte`,
   `src/routes/(admin)/admin/setup/+page.svelte`. Leave `/admin/content/settings` to the
   editor session.
7. **Academy and reading (M).** Progress restructure (shelf, "See all", sentence for the year),
   one progress device on paths, course page with the current lesson as the lead, desk control
   groups, guide cover and aside, guides home rows, the serif rule. Files:
   `src/routes/(team)/my/learn/progress`, `my/learn/paths`, `my/learn/c/[course]`,
   `components/game/*`, `components/courses/*` (not `CourseEditor.svelte`),
   `components/desk/DeskExplore.svelte`, `ui/PageAside.svelte`, `components/wiki/*` (reading
   side only), `src/routes/(team)/wiki/*`.
8. **Audit fixtures (S).** A local seed for one item of each content kind (guide, course and
   lesson, news, meeting, picture placeholder, gear item, checklist, shoot) with placeholder
   text, so the next audit and the Playwright checks see filled lists. Files: `fixtures/`, a
   new `scripts/dev-seed.mjs` beside `scripts/dev-session.mjs`, README "Signed-in local dev".
   Local D1 only.

Order: 1 and 2 first (they change what every other pass sees), then 3 to 7 in parallel, 8 at
any time. Pass 3 waits for pass 1's `src/app.css` change.
