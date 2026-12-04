# UI audit, wave 2.9: the app as one thing (2026-12-03)

The last wave of `docs/UI-UNITY-PLAN.md`. Eight sessions restyled the hub area by area; this
audit walked every screen afterwards and judged it as one app. It replaces the 2026-12-01
audit (see "Earlier audits" at the end).

## How it was done

- The app ran locally in fixture mode (`SHEET_URL` unset, placeholder people, a local D1 with
  the dev seed). Nothing touched a real Sheet and nothing was emailed.
- A Playwright walk loaded every reachable page for six kinds of visitor: signed out, a
  volunteer, a leader, an admin, a worship-only reader and church staff. 146 routes, 311
  distinct URLs, 3,293 page loads.
- Each URL was loaded in nine of the twelve combinations of width (320, 375, 1280), theme
  (light, dark) and text size (Standard, Large): all three widths in light Standard and in
  dark with one of the two text sizes, plus 320 and 375 in light Large. Not walked: the three remaining
  pairings of dark with a text size, and Compact text. Every load recorded
  horizontal scroll, console errors, font families, radii, text sizes, small touch targets,
  red text and the number of docked bars. Full-page pictures were kept for five combinations
  (375 light Standard, 1280 light Standard, 1280 dark Standard, 375 dark Large, 375 dark
  Standard) and read as contact sheets, by a person-style review of each role's set.
- A second pass opened things a page load does not show: the More sheet, a `Menu` on touch,
  `ConfirmSheet`, the bell, search, a toast with Undo, the sign-in code screen, focus rings,
  and where the docked `ActionBar` sits against the tab bar.

## What is sound

- **No horizontal scroll anywhere**: 0 of 3,293 loads, at 320, 375 and 1280, Large text included.
- **One docked bar a page**: no page draws two `ActionBar`s; the bar sits exactly on the phone
  tab bar (bar bottom = tab bar top) and toasts sit above both.
- **`ConfirmSheet`**: the safe choice on the left, the action on the right, a 44px Close.
- **Type**: Figtree everywhere except the places listed under M3; body 16, secondary 14, 13 only
  on chips and table meta. Text under 13px exists only inside the drawn phone mock-ups.
- **Tokens**: `npm run ui:tokens` is at zero in all five areas; no inline raw style values.
- **Red**: no red text for "not yet", "waiting" or "not here yet" on any walked page.
- **Focus**: a 3px ring on the first tab stop of the public, team and leaders' frames.
- **Console**: a second pass loaded every URL one at a time and found no uncaught error on any
  page (one harmless ResizeObserver notice on a quiz). Three development warnings are listed as L13.
- **Empty slots stay empty**: `/privacy` is a 404 until a person publishes it (it is published on the
  live hub; the local copy had none), the "How to find us" line has no default and draws nothing,
  and nothing invented stands in for either.

## Findings

Severity: **High** is broken, unreadable or an action hidden. **Medium** is plainly unlike
another screen or against a rule in `docs/DESIGN.md`. **Low** is polish. "Fixed" names the
pull request; "Left" says why.

### High

| Id  | Where                                                    | Width     | What is wrong                                                                                                                | State      |
| --- | -------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------- |
| H1  | `/go/cant`, `/go/checklist`, `/go/confirm`, `/go/sunday` | 375, 1280 | The page title sits under the public corners: the logo and "Team sign in" print over it; at 1280 the card is under the pills | Fixed #360 |
| H2  | `/go/cant`, `/go/confirm`                                | 375       | The page's docked bar is drawn behind the floating Dock, so its button is half covered                                       | Fixed #360 |
| H3  | `/try`, signed in with page editing                      | 375, 1280 | "Edit this page" prints over the "Try a Sunday" heading                                                                      | Fixed #360 |
| H4  | `/watch`, light theme                                    | all       | "Crestview on YouTube" is navy text on the navy band                                                                         | Fixed #360 |
| H5  | `/admin/pages`                                           | 1280      | The header's long status line runs under the "Copy today's words in" button and past the panel edge                          | Fixed #360 |

### Medium

| Id  | Where                                                                                                                                                                                             | Width     | What is wrong                                                                                                                           | State                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| M1  | `/try`                                                                                                                                                                                            | 375, 1280 | The navy form card starts above the corners' line and cuts the logo in half                                                             | Fixed #360                                                                   |
| M2  | `/worship`, `/worship/order`                                                                                                                                                                      | 375       | Service card headers break inside a word ("Contem/porary", "Tradition/al")                                                              | Fixed #360                                                                   |
| M3  | `/go/*`, `/sign-out`, `/try/thanks`, the desk tour on `/learn`, job cards, a lesson page (signed in)                                                                                              | all       | Newsreader on headings that are not quotations; the rule keeps it for quotations only                                                   | Fixed #360                                                                   |
| M4  | Every `SlimHeader` page against every `PageHeader` page                                                                                                                                           | phone     | Two back affordances: an arrow on one, a chevron on the other                                                                           | Fixed #360                                                                   |
| M5  | `/admin/content/links/*`, `/admin/content/social/*`, `/admin/media/<id>`, `/admin/people/<name>`                                                                                                  | 375       | In the previous and next bar the "2 of 8" count prints over the next record's title                                                     | Fixed #359                                                                   |
| M6  | `/admin/logs`                                                                                                                                                                                     | all       | A raw timestamp (`2026-11-15T12:10:00.000Z`) as a row title and a raw date for the Sunday                                               | Fixed #359                                                                   |
| M7  | `/admin/courses/review`                                                                                                                                                                           | all       | No page title or way back; the page starts with a bare sentence                                                                         | Fixed #359                                                                   |
| M8  | `/admin/roster`                                                                                                                                                                                   | 375       | A stray chevron on a line of its own in every row                                                                                       | Fixed #359                                                                   |
| M9  | Leaders' pages with five tabs (`/admin/roster`, `/admin/logs`, `/admin/schedule`)                                                                                                                 | 375       | The tab strip is cut mid-word ("Rost", "Feedba") with nothing to say it scrolls                                                         | Fixed #360                                                                   |
| M10 | `/admin` "Needs you", `/admin/enquiries`                                                                                                                                                          | 375       | Filter chips wrap into two rows (three on Enquiries); the rule is one row that scrolls                                                  | Fixed #359                                                                   |
| M11 | `/admin/people/<name>`, "What they see"                                                                                                                                                           | 1280      | The second preview frame is squeezed until "My Sundays" stands one letter a line, and "In More" is cut off                              | Fixed #359                                                                   |
| M12 | `/admin/training`                                                                                                                                                                                 | 1280      | "Learning" breaks as "Learnin/g" in every row; the Video column is cut at the panel edge; a stray dot starts the header line            | Fixed #359                                                                   |
| M13 | Academy pages                                                                                                                                                                                     | 1280      | The sidebar shows the "Team" group heading with nothing under it                                                                        | Fixed #359                                                                   |
| M14 | `/my/calendar`                                                                                                                                                                                    | 375       | "Copy link" is both in a card and in the docked bar; the two half-width cards break their buttons over two lines                        | Fixed #359                                                                   |
| M15 | `/my/problem`                                                                                                                                                                                     | 1280      | Lights "Academy home" in the sidebar; it belongs to "Something's wrong?"                                                                | Fixed #359                                                                   |
| M16 | `/my/learn/desk?mode=try`, `/my/rota` special services, `/my/news`                                                                                                                                | 375, 1280 | Card header titles cut to a letter or two ("G...") because the action beside them is long                                               | Fixed #359                                                                   |
| M17 | Library, for a worship-only reader                                                                                                                                                                | all       | "Glossary" is offered and bounces back to `/worship` (the guest allowlist in `(team)/+layout.server.ts` leaves `/my/learn/terms` out)   | Left: who may read it is an access call, see "For Nathan"                    |
| M18 | `/admin/people/roles`, `/admin/people/team`, opened by a leader                                                                                                                                   | all       | Says "For leaders only" to a leader (the pages are for admins), in the public frame                                                     | Left: new words needed, see "For Nathan"                                     |
| M19 | `/wiki`, `/wiki/library`, `/my/learn/library`, `/my/learn/paths`, the trainers, `/my/this-sunday/order`, `/my/social`, `/admin/schedule`, `/admin/health`, `/admin/report`, `/admin/wiki/library` | 375, 1280 | More than one row of controls: tabs plus view chips, or two chip rows. The phone rule is one chip row and never tabs plus view chips    | Left: each page needs its own call on which control goes in a "Filter" sheet |
| M20 | Sub-pages across the team area                                                                                                                                                                    | all       | Three shapes of trail: a chevron trail that ends in a chevron ("Academy >"), a single "< Parent" link, and a slash trail on guide pages | Left: one shape needs choosing first                                         |
| M21 | Every `Menu` ("More" in a page header)                                                                                                                                                            | touch     | Still a popover that covers the lede; the phone kit meant it to open as a sheet                                                         | Left: a kit behaviour change, wants a device check                           |
| M22 | Church staff: `/admin/staff` against `/wiki`                                                                                                                                                      | 375       | The phone bar changes its three places between the two (Today, Schedule, Insights against Overview, Guides)                             | Left: see "For Nathan"                                                       |
| M23 | `/admin/panic` ("Draft to check"), `/admin/media` ("Needs a release"), `/admin/new-people` ("Needs a day"), fresh editors ("Unsaved changes")                                                     | all       | Amber for things that are only waiting; the rule keeps waiting neutral                                                                  | Left: which of these is a real warning is a `semantics.ts` call              |
| M24 | Tables on `/admin/checklists`, `/admin/meetings`, `/admin/news`, `/admin/roster`, the Library                                                                                                     | all       | The same state drawn three ways: a chip with an icon, a chip with a dot, a chip with neither                                            | Left: with M23                                                               |
| M25 | `/admin/content/jobs/*`, `/admin/content/invites`, `/admin/wiki/library/add`, `/my/gear`, `/my/news`                                                                                              | 1280      | Form and list measure differs between sibling pages (a 160px form column, a full-width form, a 250px form in an empty panel)            | Left: needs the editor template settled first                                |
| M26 | `/admin/events`                                                                                                                                                                                   | all       | Says "0 coming up" above a list that shows shoot-board rows                                                                             | Left: the count is right for events; the words need a decision               |
| M27 | `/my/social`, `/my/social?account=youth`                                                                                                                                                          | 1280      | Several filled buttons on one screen; row actions do not line up; four buttons crowd the youth title                                    | Left: social desk layout pass                                                |

### Low

| Id  | Where                                                                    | What is wrong                                                                                                                                                     | State                                                |
| --- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| L1  | Every `Sheet`                                                            | Top corners 28px (`--r-xl`); surfaces are 14px                                                                                                                    | Fixed #360                                           |
| L2  | Moments gallery                                                          | Uses `--r-panel`, a token that no longer exists                                                                                                                   | Fixed #360                                           |
| L3  | Library shelves, `/my/settings`, `/my/rota`, Library table               | Touch targets under 44px on phones (20 to 40px high)                                                                                                              | Fixed #360                                           |
| L4  | Local dev seed                                                           | A quiz line says "coordinator"; the seeded gear ids fail the id pattern, so gear pages are a 404 locally                                                          | Fixed #359                                           |
| L5  | About 18 lists across the team area                                      | "Nothing here" lines written by hand in two different greys instead of `EmptyState`'s line                                                                        | Left: mechanical, wide, low value                    |
| L6  | Academy                                                                  | "Practise" and "Practice" both used as the name of the same place                                                                                                 | Left: wording, see "For Nathan"                      |
| L7  | `/my/team`                                                               | Rows of two heights; the Jobs column wraps with room to spare                                                                                                     | Left                                                 |
| L8  | `/my/shoots`                                                             | "Take a spot" buttons end at different places from row to row                                                                                                     | Left                                                 |
| L9  | `/my/events`, `/my/shoots`                                               | Chips show zero counts ("Upcoming 0")                                                                                                                             | Left                                                 |
| L10 | `/admin/switches`                                                        | Plain headings where every other dashboard uses headed cards                                                                                                      | Left                                                 |
| L11 | `/preview/<slug>` on a dark hero                                         | With the preview strip up, the corners are drawn in their light-page colours over the photo                                                                       | Left                                                 |
| L12 | `src/**`                                                                 | 239 `raw-ok` marks; about 75 are coloured rings, a gap in the scale rather than one-offs                                                                          | Done 2026-12-03: ring width tokens, 240 to 155 marks |
| L13 | `/my/learn/desk`, home job cards, two pages with `export const snapshot` | Development warnings: a renamed SvelteKit link option (`data-sveltekit-noscroll`), a non-reactive `bind:this` in `JobCardsCarousel`, a deprecated snapshot export | Done 2026-12-03                                      |

### Large text and dark theme

Dark theme: no fault found. No white cards, no dark-on-dark labels and no unreadable text on
the leader's, the volunteer's or the admin's screens. Large text holds on almost every page;
the slips are these.

| Id  | Where                                     | Width     | What is wrong                                                                                | State                                                                             |
| --- | ----------------------------------------- | --------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| T1  | `/admin/pages/home`, `/admin/pages/learn` | 375 Large | In the page editor the "13 on this page" count prints over the "Add a section" link (Medium) | Left: the page editor is a focused screen with its own layout; wants its own pass |
| T2  | `/my/calendar`                            | 375 Large | "Subscribe" breaks as "Subscrib/e" because two cards sit side by side (Medium)               | Fixed #359 (with M14)                                                             |
| T3  | `/admin/content/settings`                 | 375 Large | "Last saved 20 mi..." is cut and "Save draft" wraps to two lines (Low)                       | Left                                                                              |
| T4  | `/admin/people/roles` (admin)             | 1280      | The "Give someone a role" panel covers the end of the table's last column (Low)              | Left                                                                              |

### Not faults

- A long header line ending in an ellipsis from 640px is the design (one meta line; the whole
  line is in the tooltip).
- `/privacy` 404 in the local copy (nothing published there), `/my/social` 403 for a volunteer outside the Creative team,
  an unmatched signed-in URL showing the public 404 with "Back to the hub".
- In the walk only: "Connecting" in the leaders' top rail and broken pictures in email
  previews (the walk blocked the live address), editors caught on "Opening the editor...",
  counters caught mid count-up, the preview strip caught before it had measured itself.

## For Nathan

Calls only the owner can make. None blocks the app.

1. **"I can make it after all"** writes the Sheet in the first Setup C10 leader's name (the
   audit row keeps the real person). Left as it is.
2. **Under-18 consent sentences** are still the built-in drafts, and the card says "Placeholder
   wording, to be replaced with the church's own policy." They want the church's words
   (`/admin/content/minor-words`).
3. **"How to find us"** on the home page is still empty, so nothing is drawn. It wants one sentence
   of directions. The privacy page shows only what a person published.
4. **`Menu` on touch** is still a popover (M21). Say if it should become a sheet.
5. **The keyboard-aware sheet and the docked Send on `/try`** have only been seen in emulation,
   never on a real phone with a real keyboard.
6. **Glossary for worship-only readers** (M17): allow it, or hide the link?
7. **Admin-only pages opened by a leader** (M18): the words should say admins. Suggested: "For
   the hub's admins" with the same two buttons.
8. **Church staff phone bar** (M22): which three places should it hold everywhere?
9. **"Practise" or "Practice"** (L6) as the one name.
10. **Amber for waiting** (M23): which of "Draft to check", "Needs a release", "Needs a day" are
    warnings and which are just not done yet.

## Earlier audits

The 2026-12-01 audit (before the unity waves) and the audits before it are in this file's git
history: `git log --follow docs/UI-AUDIT.md`. The plan they fed is `docs/UI-UNITY-PLAN.md`;
the wave briefs and decisions are in `docs/ui-unity/`.
