# Public pages lift plan (2026-12-11)

Nathan asked for the public pages (home, `/av`, `/creative`, `/worship`, `/watch`, `/learn`, `/try`) to feel premium and alive, so people want to join a team. On 2026-12-11 the live pages were reviewed at 1440px in the dark theme beside Details references, and nine changes were agreed. This plan is nine steps: one session and one pull request each, in order, each merged and checked live before the next starts (the steps share `src/lib/blocks/registry.ts`, `types.ts`, the page defaults in `src/lib/content/pages/` and `docs/DESIGN.md`).

Earlier decisions that still hold: no knockout words, zoom runway, pin or snap on the home hero (retired 2026-11-30 for the calmer `film` hero); no tilted pictures (2026-12-05); usable first, effect second.

## Status

Each session updates its own row in its own pull request.

| Step | What                           | PR                                                              | State       |
| ---- | ------------------------------ | --------------------------------------------------------------- | ----------- |
| 1    | Home hero team strip           | [#784](https://github.com/NateJ45/crestview-media-hub/pull/784) | done        |
| 2    | Closing and footer             | [#786](https://github.com/NateJ45/crestview-media-hub/pull/786) | done        |
| 3    | Numbers band on home           | [#790](https://github.com/NateJ45/crestview-media-hub/pull/790) | in review   |
| 4    | Voices on home                 |                                                                 | not started |
| 5    | Teams block in colour          |                                                                 | not started |
| 6    | "Why it matters" with pictures |                                                                 | not started |
| 7    | A year, indexed                |                                                                 | not started |
| 8    | Watch and Learn first screens  |                                                                 | not started |
| 9    | Shorter `/av`                  |                                                                 | not started |

## Rules for every step

- Search the local UI reference library first, then Details (`get_inspiration` on the ids named in the step; read `instructions.md` and the evidence before building) and the Mobbin MCP. Take patterns from several sources, never a copy; record the picks in the PR and in DESIGN.md.
- Build in the renderers so stored `documents` pages show the change without republishing. New fields are optional with defaults. A new block or field goes through `registry.ts`, `types.ts`, `validatePageMeta`, the editor words (`CHOICE_WORDS`) and DESIGN.md "How to add a block". Check with `loadPage` whether the live page is a stored copy or the code default, and say in the PR what a leader must do in the page editor, if anything.
- Usable first: every word is in the server render, nothing is hidden until a script runs, no pin, no snap, no zoom runway. Reduced motion and Save-Data get the still version. Every playing clip has a 44px Pause.
- Only `--pub-*` spacing and tokens from `src/app.css`. No new hues; team colours come from `TEAM_INFO`; red and green stay status only. No tilted pictures. Captions and counts never name a person.
- Check 320 to 400px (no sideways scroll), 1440px, both themes, Standard and Large text. Run every gate in the repo `CLAUDE.md` as its own command, including `ui:tokens`, `ui:space`, `ui:a11y` and `ui:walk` against a local preview, and stop every server you start.
- Open the PR from an app worktree, turn Auto-fix on, merge when `build` and `test` are green, watch the deploy, open the live page yourself, then update the Status table here and the vault note.

## Steps

### 1. Home hero team strip

- Now: the film, a headline bottom left, one button.
- Change: the three team names along the foot of the hero with a progress line. The footage plays in three chapters (AV, Creative, Worship); each name lights as its chapter plays; a click or Enter jumps to that chapter, and a second link goes to the team page.
- References (Details ids): Electra Filmworks `vv6RCiVeskBADYBiCxPz7D`, Casa Momo hero `5d709a0f59cd4f349d32e6944ef657f3`, Freshman `hQiVE6pILvyqpi183Jnj5Q`.

### 2. Closing and footer

- Now: the Try form on navy, then a thin strip.
- Change: the form over a full-bleed approved photo or clip of church life with a scrim that keeps AA contrast, and a footer that ends on a very large "Crestview" wordmark. `StudioCredit`, the theme and the text-size controls stay.
- References: Build Australia `2a7b11df546145f3b64f5c58b24e75fb`, Casa Momo footer `769391e5c22f4517b6ecc107f6df113e`, Joinvoy `f05f0c0347054f32bc0f4ca0d1dc4421`, Vault "Footer 2".

### 3. Numbers band on home

- Now: none.
- Change: three or four live counts in very large numerals on ruled rows, the digits rolling in once. Start with what `/av` already shows publicly through `loadBench` (people trained, people learning); propose any further count to Nathan before showing it. Counts only.
- References: Revelatio `144aa5163bfc45ce9ed6096df74e11e3`, Vault "Number Flow".

### 4. Voices on home

- Now: `/av` has a `voices` block, home has none, and a block with no quotes is skipped.
- Change: one oversized quote at a time, in serif (the allowed place for Newsreader), with Previous and Next. Add it to home's default; it stays skipped until leaders enter quotes in the page editor. Never invent a quote or a name.
- References: Sundae Creative `TypQQGtcZ5mURB4DlLDZwr`, Casa Momo reviews `9cf792648724436385f54ffab3a1ed53`.

### 5. Teams block in colour

- Now: dark photo panels with a thin colour stripe.
- Change: each team's colour is the face of its panel, with a very large team name, staggered heights from 1024px and the photo inset. Hover and focus still unfold the words. No tilt.
- Reference: Emblematica `3ad0e43ad26e488ab6c1653b471e1562`.

### 6. "Why it matters" with pictures

- Now: sentences over a photo at 0.12 opacity, about three screens tall.
- Change: each sentence is followed by its photo, growing from a rounded card to full bleed as it scrolls (CSS sticky and transforms only), and the section gets shorter.
- References: Casa Momo text and picture `c647f25f424a47018f9b5d83fa23aa54`, The Art of Documentary `99fcf1586e0547809c6f117bf15ede42`.

### 7. A year, indexed

- Now: the photo wall has no structure.
- Change: a numbered list of the year's events in large type before the wall (`life-<event>` groups), each with a thumbnail; choosing one opens its pictures in the existing dialog. Keep the spread test.
- Reference: Harvest Hall `9091c9778ee54bc59e0069e3a6a2dc9f`.

### 8. Watch and Learn first screens

- Now: a title and one line on an empty dark screen. A possible fault: the h1 line and `.stage-wrap` stay hidden until an animation runs (seen in a background tab; not confirmed on a real screen).
- Change: first confirm or rule out the fault on a visible tab and a throttled phone, and make the content visible without the animation. Then lead Watch with the stage itself and recent services as thumbnails, and Learn with its videos.
- Reference: 108 Supply `0ec00d205dd24794a28ebee51fc9a377`.

### 9. Shorter `/av`

- Now: about 17,700px tall, ten sections.
- Change: merge the path, first Sunday and "Sundays you could shadow" sections into one, trim the statement, and re-measure. Aim for under 12,000px at 1440 with nothing a newcomer needs removed.

## Waiting on Nathan

- Four to six real volunteer quotes, and how each person wants to be credited (step 4).
- Which extra counts may be shown on home (step 3). Shown now: trainings complete and under way (totals behind `/av`'s bench) and the jobs to try. Held back, each needing a new query over people: Sundays served this year, people who started in the last year, people who came back after a first Sunday.
- Whether to cut a purpose-made three-chapter hero film (step 1 works without it, using the clips already in the library).
