# Booth map plan (drafted 2026-12-04; slice 1 built 2026-12-04)

A drawn picture of the booth inside Gear: the boxes in the rack and on the desk, and the
cables between them, so someone can follow the signal path when something stops working.
It extends Gear; it is not a second equipment list.

## What it is

- **Maps, not one map.** A map per room or rack (`Main Sanctuary booth`, `Stream rack`).
  Each map has boxes and lines.
- **A box is a gear item** (`gear.id`), or a plain label for something not worth a gear
  card (a wall plate, "Stage left"). A gear box shows the kind icon on its job tint, the
  name, and the `GearState` lamp when it is not Working. Tapping it opens the gear item
  (sheet on a phone, the side panel from 1024px).
- **A line is a signal**, from a box to a box, with a type (audio, video, network, power,
  other) and a short label ("Ch 1-16", "HDMI"). Types are told apart by word and dash
  pattern, never by colour alone.
- **Trace.** Pick a box and "Show the path": everything upstream and downstream of it
  lights, the rest dims. This is the reason the feature exists: "no sound on the stream"
  becomes "follow the line from the desk to the stream PC".
- **Faults show on the map.** An item that is Watch it or Out, or has an open fault, wears
  its lamp on the map. Never red or green.
- **Links outward.** A panic card's linked gear can open the map with that box picked
  (`/my/gear/map/<map>?pick=<gear id>`). The gear item page gets "Show on the map" when the
  item is on one.

## Who

- Read: `gear.read` (the AV team, leaders, admins), same as Gear.
- Edit: `gear.manage` (leaders, admins). New capability words only if a new capability is
  added; the plan is to reuse these two.

## Screens

- `/my/gear/map` lists maps (one map goes straight to it). A `Gear` tab pair: List, Map,
  via `ui/Tabs`, never a second menu.
- `/my/gear/map/<id>`: the viewer. Fills the window on desktop (pan, zoom, fit, minimap
  only if a map is big), a list version below it ("Text version": each box and what it
  connects to, the chart rule).
- **Phone (the audience):** no free canvas panning as the main way in. The phone gets the
  picture fitted to width with pinch zoom, plus the text version as a `ListRow` list:
  tap a box row, see "Gets signal from" and "Sends signal to" as rows you can follow.
  Trace works from the list too.
- `/admin/gear/map/<id>`: the editor (focused screen, `Editor action bar`). Add a box from
  the gear list or as a label, drag to place on a snap grid, draw a line from a box's
  edge handle to another box. Every drag has a button or menu alternative (WCAG 2.5.7):
  arrow keys move a picked box one grid step, "Connect to..." opens a picker. Save once;
  nothing writes on a keystroke.

## Data (one migration)

- `gear_maps` (id, name, room, width, height, created/updated/archived by and at).
- `gear_map_boxes` (id, map_id, gear_id or empty, label, x, y, w, h, archived_at).
- `gear_map_lines` (id, map_id, from_box, to_box, kind, label, archived_at).
- App-owned, so they survive the sync and back up automatically. Archive, never delete.
  Saves are audited with ids only.
- No new fields for serials, passwords, IP addresses or prices (the Gear rule). Labels are
  short plain text, never `{@html}`. The real booth is typed into the hub, never into
  code, fixtures or tests (placeholders: "Desk", "Stagebox", "Stream PC").

## Build

- Draw it in SVG inside Svelte, no diagram library (ask Nathan before adding one).
  Lines are simple orthogonal paths between box edges. Motion from `src/lib/motion.ts`
  only: trace fades, picked box lifts; reduced motion gets fades or nothing. No GSAP.
- Tokens only (`npm run ui:tokens` must not rise). Geist, console look: dark face boxes,
  station-style labels, consistent with `CueTile` without copying it.
- Search: maps are indexed by name only (kind `gear-map`, `gear.read`), with a golden
  query and a privacy case.
- Offline: add the viewer to `isSavedPath` with a test, so the map opens in the booth with
  no signal. That covers the ad's "No WiFi needed".

## Slices

1. **Done.** Tables, server module (`server/gear-maps.ts`) with guarded saves and specs, the
   read-only viewer and text version, seeded only through the editor. Gear photos
   (column, `/admin/gear` picker, gear card and item page).
2. **Done.** The editor with keyboard and menu alternatives, Save, Undo.
3. Trace, fault lamps and photos on the map, links from gear items and panic cards,
   "Suggest a change" and the editor's suggestions list.
4. Offline saving, search kind, a tour step for the viewer, docs.

Each slice: lint, check, test, build, `ui:budget`, `ui:tokens`, a 320px sweep, both themes,
Standard and Large text. docs/REFERENCE.md "Gear, faults and panic cards" and DESIGN.md "Gear and
panic cards" grow a "Booth map" part in the same PRs.

## Design references (2026-12-04)

Mobbin has no AV patch or rack apps, so these are patterns from neighbours, not a product
to clone:

- Node canvas editors (OpenAI Platform agent builder, Plain workflows, WRITER blueprints):
  boxes with a small type icon and a name, thin connectors, a floating zoom and fit bar,
  a minimap for big canvases, a right-hand panel for the picked node. Take the bar, the
  panel and the quiet connectors; leave the infinite canvas and the run controls.
- Indoor and store maps (Fly Delta terminal map, Woolworths store map): a fixed plan with
  one picked item and a bottom sheet with its details and one action. This is the phone
  viewer: fixed picture, tap a box, sheet with "Open gear card" and "Show the path".
- Local UI library: "Dark Mode Logistics Node Flow Canvas" and "Cloud Infrastructure
  Topology and Monitoring Flow" for showing state on nodes in a dark UI.

## Decided (Nathan, 2026-12-04)

- **One map per room.** `gear_maps.room` is unique among live maps; the list page shows
  one map per room, and a room's rack and stream gear sit on that room's map. "Maps, not
  one map" above means one per room, nothing finer.
- **Volunteers suggest changes.** The viewer has "Suggest a change" (`faults.report`
  people, so the AV team): pick a box or line, or none, and write a short note ("this
  cable moved to input 4"). It is a Feedback item (`feedback.send`, its daily limit,
  person `locals.rota`) carrying the map id and the box or line id, so nothing new to
  triage: leaders see it in Insights, Feedback, and the map editor lists open
  suggestions for that map beside the canvas, each with "Show it" (picks the box) and
  "Done". A suggestion never changes the map; only a leader's save does. No email, no
  push. Slice 3.
- **Gear gets photos.** One photo per gear item, chosen from or uploaded into the media
  library (`gear.photo` holds a `media:<id>`, migration with slice 1; location stripped
  as on every upload path). Signed-in only, never on a public page, so it needs no
  release, but a gear photo shows equipment, never people. Shown on the gear card, the
  gear item page and as a thumbnail in the map's picked-box sheet; a gear item with no
  photo keeps its kind icon (no placeholder words). Edit on `/admin/gear` (`gear.manage`).
  Slice 1 adds the column and the gear page photo; the map uses it from slice 3.

## Upgrades and planning, decided 2026-12-04

Nathan approved these after slice 1 merged. The schema parts landed in migration 0143 (slice 3).

- **Kinds.** `gear_maps.kind` is `signal` (default) or `shots`; one live map per (room, kind). Only `signal` is built. Loaders, the list page and the viewer are kind-aware so the Creative "shots" map can be added later.
- **Status.** Boxes and lines carry `installed`, `planned` or `retiring`. The viewer has a "Today / With plans" switch. Planned is dashed and says "Planned"; retiring has a strike pattern and says "Retiring". Never amber, never colour alone.
- **Ports.** Lines carry `from_port`, `to_port` and `tag`, shown in the picked-line sheet and the text version. `gear.installed_year` is an optional year (still no serial, address or price).
- **Slice 5, Plans.** `gear_plans` and `gear_plan_checks`, `plan_id` on planned parts, a plan picker on the map, "Mark installed" as one guarded write. No price or cost field; link the shopping sheet.
- **Slice 6, Plan sheet.** `/admin/gear/plans/<id>/sheet`: before and after drawings, parts list, checklist, link; Letter landscape; no volunteers named.
- **Slice 7, Impact.** `downstreamOf` (pure, cycle-safe), "If this is out" on the gear page and beside open faults, and a neutral "Worth replacing?" list for leaders.
- **Slice 8, Ties.** "Show on the map" from panic cards and Live Sunday, map links in guides (`HUB_PLACES`), and the opt-in `trace-the-signal` practice drill.

## Decisions made overnight (slice 3)

- The photo on a box is chosen from existing library images; uploading from inside the editor is deferred.
- "Suggest a change" reuses Feedback (`feedback.map_id`, `map_part`): leaders see open ones in the editor with "Show it" and "Done"; the public `/feedback` endpoint ignores a `map` field.
- An existing map keeps its stored kind on save, so a signal map can never be turned into another kind by a stale draft.
- Faults on the map use the same lamp words as the gear list; a working item with open faults shows a ring and "N open faults", never red.
- Panic cards show "Show on the map" beside a gear chip only when the item is on a live signal map (`mapLinksFor`, one query).

## Decisions made overnight (slice 4)

- Search indexes a map by name and room only, so no box or cable wording is searchable; a map with gear detail stays behind the viewer.
- Offline saving covers the viewer and its list; the editor and Plans stay network-only (`/admin` is never saved).
- Migration 0144 adds the search triggers on their own so slice 3 could ship before it.

## Decisions made overnight (slice 5)

- Stage Installed and Dropped come only from Mark installed and Drop, so a stage select cannot skip the part changes.
- A planned box with no gear item becomes a gear item of kind other with the box name, so a leader can then correct its kind and job on the gear card.
- A dropped plan archives its planned parts and returns retiring parts to installed; an installed or dropped plan can be archived off the list.
- Plans are read in the viewer by anyone with `gear.read` (names only); the plan pages are leaders only.

## Decisions made overnight (slice 6)

- The sheet is a normal page printed by the browser (`@page` Letter landscape), not a generated PDF: no dependency, and Save as PDF is in the print window.
- A check shows "Checked" or "Not yet" and never who ticked it, because the sheet is handed round a meeting.
- Parts lists only boxes tied to this plan that are not yet installed, with how each connects.

## Decisions made overnight (slice 7)

- "If this is out" counts only what is installed today: planned parts are ignored, and a box that is itself only planned says it is not on the map yet.
- On the gear page the line sits under "Show on the map" (visible to anyone with `gear.read`; it names equipment, never people). On `/admin/faults` it shows beside each open fault whose item is on a signal map.
- "Worth replacing?" lives under the map editor for leaders (`gear.manage`), signal maps only. A box appears only when it has an open report, fixed reports in the last 365 days, or an install year five or more years back; its reasons are written as words and it never shows a price, a person or a colour. The order is open reports first, then recent reports and age, with a small nudge when three or more boxes depend on it.
- "Start a plan" opens the Plans page with the map and the name "Replace <item>" filled in; nothing is created until a leader presses Start.

## Decisions made overnight (slice 8)

- Panic cards already carried "Show on the map" (slice 3), and the Live Sunday help sheet draws those same cards, so Live needed no second button. Inside Live the link now opens in a new tab so the run, the caller and the clock stay on screen.
- The booth map is a hub place (`HUB_PLACES`, `gear.read`) under the words "booth map" and "signal map", so a guide that names it links to the viewer for readers who may open it. A guide can also hold a plain Markdown link to `/my/gear/map/<id>?trace=<box>`; it renders as any same-site link.
- `trace-the-signal` is built at play time from the live signal maps as they are today (planned parts ignored). Each question offers one real neighbour and boxes that are not on that side at all, so any honest answer is right; fewer than three possible questions shows an empty state instead. It reuses `PickDrill`, the practice tables and `PRACTICE_XP`, with no notification, streak or goal.

## Drag control (2026-12-06)

Phase 1 of the pro-tool pass, built over the existing engine (no data or server change):

- Pan by dragging empty canvas (mouse, pen; one finger in the editor), Space or middle-button drag over a box. The phone viewer keeps native scroll and pinch.
- The wheel (with or without Ctrl/Cmd) and trackpad pinch zoom round the pointer (Shift+wheel scrolls); `+`, `-`, `0` on the focused canvas; the zoom bar stays.
- Smoother box drag: pointer capture, lift style (tokens, none under reduced motion), live lines, snap on drop, auto-pan at the frame edge.
- Multi-select: Shift/Ctrl/Cmd-click, Shift+drag rectangle, Ctrl/Cmd+A, group drag and arrow keys, Delete, Escape. "N selected" pane for 2 or more.
- Align (6 ways) and space evenly across/down as buttons, the WCAG 2.5.7 twin of dragging; pure functions in `gear-map-edit.ts`.
- Drag a picked line's end handle onto another box to reconnect; the line controls stay.
- Redo (Ctrl+Y, Ctrl+Shift+Z, button); the redo stack clears on a new change.
- Minimap only when the drawing is bigger than the frame; hidden from the viewer under 640px.
- Not built: dragging a gear item from the Add list onto the canvas. The add control is a plain select, so Add stays the way in.

## Lines that read clearly (2026-12-06)

Phase 2 of the pro-tool pass. Migration 0176 adds `gear_map_lines.display` and `channels`; routing is pure (`routeLines`) and stores nothing.

- Decided: lines sharing a box side get evenly spaced attach points ordered by the far box (no crossings from the order alone); parallel middle runs get lanes one step (10 units) apart; a label takes the longest horizontal run just above the line, then other runs and positions, and is cut with an ellipsis only when nothing else fits. The anchor takes an optional slot per end, so Phase 3 can pass a port order.
- Jump tags: two 28-unit stubs, tags "to X" and "from Y". The line sheet has "Show as jump tags". Trace lights both stubs (one path). The label of a jump line is left to the sheet and the text version.
- Bundles: `channels` over 1 gives a thicker stroke and "N ch" in the label; the text version says "N channels".
- Signal colour tokens `--sig-*` are a second cue beside dash and word (never alone, no red or green, not job hues), 4.5:1 or better on the canvas face in both themes.
- Not done: a jump line does not carry its own label on the canvas; ports are Phase 3.

## Device ports, checks and numbering (2026-12-06)

Phase 3 of the pro-tool pass. Migration 0177 adds `gear_ports` and `gear.ports_at`.

- Decided: a port is name, direction (in, out, both) and kind; the line's `fromPort` and `toPort` stay text so older maps keep working and a name is matched, not an id. A save replaces one item's whole list, guarded by `gear.ports_at` (a gear item with no ports has no stamp row, so the stamp lives on `gear`); a list that did not change writes nothing.
- Sockets: inputs and "in and out" ports down the left edge, outputs down the right. A box is a 60 unit head plus a 20 unit row per socket, height snapped up to the grid, never shorter than the height saved. Growth happens only when drawing; saved box sizes are untouched.
- Lines attach at their socket (a short stub, then a plain Z or L), ports taking no part in spreading or lanes; jump lines leave from the socket too. Anything unmatched falls back to the Phase 2 routing.
- Checks are hints: they speak about ports only for a device that lists ports, and never block Save.
- "Number the cables" never touches a written tag and continues after the highest "Kind n" per kind.
- Not done: the plan sheet (`PlanSheet`) still draws boxes without sockets; dragging a line end onto a socket (ports are chosen in the line sheet); a port table on the printed map (Phase 4's cable schedule).

## Tidy, cable schedule and new maps (2026-12-06)

Phase 4 of the pro-tool pass. No migration.

- Decided: Tidy is layered by signal depth with loops cut at the closing line (never a hang), rows by a barycentre sweep, boxes with no line stay where they are and the layout steers round them; boxes with ports count their taller height. It may grow the map (within the size limits) rather than push a box off the edge.
- Decided: the cable schedule is a page of its own (the third view beside List and Map), not a panel, so it prints and downloads cleanly; the CSV is one endpoint beside it. A tag-less cable sorts last in its kind. A CSV cell that starts with = + - or @ is made plain text.
- Decided: "Find the fault" works from the box that has no signal and walks upstream, nearest first; each cable is shown before the box it plugs into, because that is the order you check them in. Planned parts are left out and retiring ones read as installed, so the list matches what is on the wall today.
- Decided: starter layouts get fresh box ids every time (a box id is the table's primary key across all maps); a copy turns gear that is not in the chosen room into a label box with the gear's name, so a new map never points at kit in another room.
- Decided: the parts list has name, kind, ports and counts only. There is no price, cost or link-to-shop field.
- Not done: the viewer itself has no print layout (the cable schedule and plan sheet do); the plan sheet's boxes still draw without sockets.

## Learn the kit, part 1 (2026-12-06)

Phase 5a of the pro-tool pass (panel trainers are 5b, in their own files). One migration (0178): `gear.links`, `gear.model`, `gear.panel`.

- Decided: links are https only with no sign-in details and no tracking parameters, up to 8 a item, checked by one pure function and checked again on read. They are links, never embeds, so the CSP is untouched. Links and model are not indexed in search.
- Decided: `model` refuses a run of eight or more digits, so a serial number does not slip in as a "model". `panel` is a bare slug and needs no lookup; the gear page links to the panel only when it is set, and the form offers the list in `PANEL_IDS`.
- Decided: Walk the signal is breadth-first from a start box, so a split lists each branch in turn, and it walks installed parts only (the same set "Find the fault" uses). A loop ends where it comes back. It is a viewer mode, not a new page, and `?walk=` is read in the page so a gear page link costs no server trip.
- Decided: the picked-box sheet gets a "Manual" button from the first manual link; the full list lives on the gear page.
- Not done: nothing in the Academy Library lists the kit yet (comes with the panel trainers).

## Panel trainers (2026-12-06)

Phase 5b of the pro-tool pass. No migration. Built beside phase 5a (gear links, the gear page's "Learn the controls" link to `/my/learn/panels/<id>`, Walk the signal), which owns the gear files; this phase touches none of them.

- Decided: a panel is data (`src/lib/panels`), and the flat drawing, the 3D view and the Find it drill all read it, so a second unit is one file and its id in `PANEL_IDS`.
- Decided: labels are real HTML over the SVG, not SVG text, so a label never shrinks below its token size; the face scrolls sideways inside its own box under 0.64 px a unit and the grouped list is the full alternative on a phone.
- Decided: groups are a select, not chips (no pill strip); the 3D view reuses three.js by dynamic import with no new dependency and has its own small orbit maths in `panel3d.ts` so the mesh list can be tested without WebGL.
- Decided: the "Being checked" mark for panels lives with the others in Hub settings as `checked['panel-<id>']` (the settings type and form follow `PANEL_IDS`), so a new panel needs no settings code.
- Decided: Find it is one drill (`find-on-panel`), on the Stream and camera shelf; the switcher's words are generic (no input or camera names, no church wiring) and stay "Being checked" until a leader ticks them off at the booth.
- Not done: a search row for the trainers, a resume mark on the home page, and further panels (the booth's other units).

## Dry run fixes (2026-12-06)

A leader built a map from blank. Nine things came out of it, no migration.

1. Lines through boxes: a port end keeps its side and a short stub; when the plain Z or L would cut a box, `detour` picks the shortest orthogonal path round both boxes (or through the gap), with a spec for a camera right of a desk (level, lower, higher).
2. First Save of a new map: the editor remounts from the saved map (`{#key}`), marks the draft as saved before the redirect, and shows "Map saved."
3. "Connect to..." has Leaves from and Plugs into pickers; `kindAfterPortPick` sets the Type from the port unless a person set it by hand.
4. The gear picker in Add a box is grouped: this map's room, then Other rooms.
5. The ports editor is one compact row a port with labelled icon buttons, and the fillers sit above the list.
6. Toasts: from 1024px they stand above the sticky foot ActionBar (`--action-foot`); phones already did (`--above-bar`). Decided: the "at most 3" stack rule in DESIGN.md stays, so two toasts still show together but no longer sit over Save.
7. Fit frames the boxes plus a margin (taken at the first view, on Fit and when the first box is added, never during a drag); an empty map keeps the whole canvas.
8. A new map's name starts as "<Room> booth"; an empty canvas says how to add the first box.
9. The Panel trainer select shows each panel's name, the id stays the value.
