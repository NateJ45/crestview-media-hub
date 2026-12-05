# UI overhaul checklist

Decided with Nathan on 2026-11-22. One piece per PR, in this order. Tick a box when its
PR has merged and the live site has been looked at.

- [x] **A. Shell and navigation.** One navigation (workspace-aware sidebar, phone bar
      with "More"), view tabs instead of the pill strip, rota sync state in the shell,
      public top bar overlap fixed. Frame section of `DESIGN.md` rewritten.
- [x] **B. Component kit and visual refresh.** Tokens and components in `DESIGN.md`,
      the type pass (signed-in titles in Figtree semibold), table rows, side panel,
      colour only on data.
- [x] **C1. `/my` screens.** My Sundays board (ticket lead card, collapsible group cards,
      one card per Sunday), This Sunday, Checklist, Learn, News, My details.
- [x] **C2. Admin overview, schedule, people.** "Needs attention" lead, Schedule Grid and
      Board views with a `DetailPanel`, People table.
- [x] **C3. Content lists and editors.** Guides, checklists, team news, public pages,
      pictures, emails, on the `ContentList` and `ContentEditor` templates.
- [x] **Boards and theme toggle.** Card boards, and the Appearance control (System, Light,
      Dark) with its System-on-dark fix.
- [x] **Retune for 14 to 50 year olds (2026-11-22).** Density tokens (16px body, 40px
      controls, 44px on touch, 44px table rows, 240px sidebar), the Text size setting
      (Standard or Large), `IconButton`, `Tooltip`, icon `Menu`, row actions, keyboard
      shortcuts (`?` help), compact phone tables, filter button, `DetailPanel` bottom
      sheet. `DESIGN.md` rewritten shorter.
- [ ] **C4. System pages.** Setup, logs, report, sign-in, error pages.
- [x] **Stage boards** for Enquiries and Training (`StageBoard`, 2026-11-22).
- [x] **E. Coordinator area made clear (2026-11-28).** Seven destinations (Today, Schedule,
      People, Academy, Site and news, Insights, Setup; no URL or capability changed), the
      overview rebuilt as "needs you first", one primary action on Schedule, People, a person,
      Enquiries and Training, and shorter phone cards on Schedule and People.
- [ ] **D. Motion pass, screenshot sweep, docs trim.** A full phone (360 to 400px) and
      light-mode screenshot sweep of every route at 320, 800, 1024 and 1440 in light and
      dark, in Standard and Large text; check the retuned sizes on pages that were built
      for 18px.

## Decisions (Nathan, 2026-11-22)

- Edge to edge stays for tables, grids and dashboards. Forms, detail pages and reading
  pages get a measure (about 62 to 72ch).
- Serif (Newsreader) titles stay on the public pages. Signed-in page titles use Figtree
  semibold.
- References were Asana, Notion, Monday and Planning Center screenshots Nathan supplied.
  Structure taken: one navigation, view tabs, table rows, a side panel, colour only on
  data. Never the skin.
- Retuned 2026-11-22 (replaces "readers are 60 to 80"): the team is trending to 14 to 50
  and phone first. 16px body, 40px controls (44px on touch), icon buttons with a label and
  tooltip, hover actions also on focus and touch, drag with a menu alternative. The old
  18px, 52px, 56px set lives on as the "Large" text size. No eyebrow capitals. Motion
  under 250ms, no layout shift, `prefers-reduced-motion` gets fades or nothing.

## Piece A: what it settled

- Sidebar destinations and phone "More" come from data: `teamWorkspace`
  (`src/lib/team.ts`) and `adminGroupsFor` (`src/lib/admin-nav.ts`), each item gated by its
  capability, never by role name.
- Coordinator view tabs (regrouped 2026-11-28, piece E; DESIGN.md "Frame" has the list). No URL
  moved.
- Page bodies were not restyled in A; the later pieces do that.

## Design critique pass (2026-11-29)

First look at how the signed-in pages feel, not how they are organised. Fixed: Today read as a
wall of cards (half-empty stretched cards, the same gap shown five times, information before
actions on a phone); My Sundays changed shape when something was waiting; the Academy had five
tabs (one too many for a phone) and six job cards of bare links; Courses led with rewards; the
Schedule and Enquiries stage strip stacked chips over the content on a phone. Left alone and
listed in the PR: see there.

## Three areas (2026-11-28)

The hub felt hard to find your way around, so the team and worship navigation is grouped
**Schedule**, **Academy**, **Team**. The Academy is one home for courses, quizzes, job paths,
guides, checklists and troubleshooting, with tabs; My Sundays lost its learning and help cards.
No address changed: courses moved from `/my/learn` to `/my/learn/courses`, and `/my/learn` is
still the way in. The coordinator area was not part of this.

## Team groups, leader tabs and the leaders' index (2026-12-05)

The 2026-12-05 audit (`HUB-AUDIT-2026-12-05.md`, H5 and H6) found the Team sidebar had grown to fourteen items and about eighteen leader pages lit a destination with no tab selected. Nathan approved the proposed reorganisation, so: the Team area is four small headed groups (Talk, Work, Kit, People) that fold and remember it per person; every leader page is a tab, a view of a tab, behind a "More" menu on the tab strip, or a sub-page with a back link; and `/admin/all` lists every leader page a person can open. No address changed. Detail in DESIGN.md "Team groups", "Leader tabs and More" and "Leaders' index".

## Top rail (2026-11-29)

Search and the person's menu moved out of the sidebar into one utility bar across the top of the
signed-in areas: the next-Sunday chip with "I'll be there", Search, the "For you" bell, one quick
action ("I can't make it" for the team, "Needs you" for coordinators), the Live or Next lamp on
Sundays, the sync state and the profile menu. It is status only: the sidebar and phone bar stay the
one navigation. Detail: DESIGN.md "Top rail". Replaces the old phone `SiteHeader`.

## Page aside and charts (2026-11-29)

The empty right side of desktop pages now holds something. Reading pages (guide, lesson, This
Sunday, job path) get a sticky page aside (`ui/PageAside`) that folds into the page below about
60rem; dashboards use the width instead (My Sundays in two columns, Today rebalanced). Charts and
touchable things: Your year by month and job, rings for paths and courses, the interactive path
track, the Today coverage strip and a confirmed ring, and hover, focus and tap details on every
bar chart. Not done: a person-by-job heat grid on People, new range switches (Report and rota health
already have theirs), asides on the editors (guide, public page, news), and the Insights/Schedule rebalance
beyond Rota health. Detail: DESIGN.md "Page aside and interactive charts".

**Console feel (2026-11-29).** The signed-in team area gets a live broadcast-console feel, original to
the hub: This Sunday as a bridge view (station panels, lamps, run-of-service timeline, "Yours" gauge),
a service clock in the top rail (call, live, pack down), readout numerals and count-ups, a press
sweep, "Station ready", a systems strip on Today, rank on job paths, optional interface sounds (off
by default) and the guide aside beside the article at 1280px. Not built: a live "confirmed" event
(the realtime room carries only rota changes). Detail: DESIGN.md "Console feel".
