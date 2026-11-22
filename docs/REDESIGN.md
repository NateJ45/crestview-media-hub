# UI overhaul checklist

Decided with Nathan on 2026-11-22. One piece per PR, in this order. Tick a box when its
PR has merged and the live site has been looked at.

- [x] **A. Shell and navigation.** One navigation (workspace-aware sidebar, phone bar
      with "More"), view tabs instead of the pill strip, rota sync state in the shell,
      public top bar overlap fixed. Frame section of `DESIGN.md` rewritten.
- [ ] **B. Component kit and visual refresh.** Tokens and components in `DESIGN.md`,
      the type pass (signed-in titles in Figtree semibold), table rows, side panel,
      colour only on data.
- [ ] **C1. `/my` screens.** My Sundays, This Sunday, Checklist, Learn, News, My details.
- [ ] **C2. Admin overview, schedule, people.**
- [ ] **C3. Content lists and editors.** Guides, checklists, team news, public pages,
      pictures, emails.
- [ ] **C4. System pages.** Setup, logs, report, sign-in, error pages.
- [ ] **D. Motion pass, screenshot sweep, docs trim.** Every route at 320, 800, 1024
      and 1440 in light and dark; `DESIGN.md` and `CLAUDE.md` trimmed to what is true.

## Decisions (Nathan, 2026-11-22)

- Edge to edge stays for tables, grids and dashboards. Forms, detail pages and reading
  pages get a measure (about 62 to 72ch).
- Serif (Newsreader) titles stay on the public pages. Signed-in page titles use Figtree
  semibold.
- References were Asana, Notion, Monday and Planning Center screenshots Nathan supplied.
  Structure taken: one navigation, view tabs, table rows, a side panel, colour only on
  data. Never the skin.
- Readers are 60 to 80: 18px body, 44px+ targets, nothing icon-only or hover-only,
  no eyebrow capitals. Motion under 300ms, no layout shift, `prefers-reduced-motion`
  gets fades or nothing.

## Piece A: what it settled

- Sidebar destinations and phone "More" come from data: `teamWorkspace`
  (`src/lib/team.ts`) and `adminGroupsFor` (`src/lib/admin-nav.ts`), each item gated by its
  capability, never by role name.
- Coordinator view tabs: Sundays (Schedule, Draft rota, Worship documents), People
  (Everyone, Training, Learning paths, Roles, Roster), Content (Guides, Checklists, Team
  news, Public pages, Pictures, Emails), Setup (Setup, Logs). No URL moved.
- Page bodies were not restyled in A; the later pieces do that.
