# Public pages lift plan (2026-12-11)

Nathan asked for the public pages (home, `/av`, `/creative`, `/worship`, `/watch`, `/learn`, `/try`) to feel premium and alive, so people want to join a team. On 2026-12-11 the live pages were reviewed at 1440px in the dark theme beside Details references, and nine changes were agreed. This plan is eleven steps (nine at first; on 2026-12-12 Nathan asked for each public page to feel distinct and like its own job, not a repeat of home with the same photo gallery section, which reshaped steps 8 and 9 and added 10 and 11): one session and one pull request each, in order, each merged and checked live before the next starts (the steps share `src/lib/blocks/registry.ts`, `types.ts`, the page defaults in `src/lib/content/pages/` and `docs/DESIGN.md`).

Earlier decisions that still hold: no knockout words, zoom runway, pin or snap on the home hero (retired 2026-11-30 for the calmer `film` hero); no tilted pictures (2026-12-05); usable first, effect second.

## Status

Each session updates its own row in its own pull request.

| Step | What                               | PR                                                              | State |
| ---- | ---------------------------------- | --------------------------------------------------------------- | ----- |
| 1    | Home hero team strip               | [#784](https://github.com/NateJ45/crestview-media-hub/pull/784) | done  |
| 2    | Closing and footer                 | [#786](https://github.com/NateJ45/crestview-media-hub/pull/786) | done  |
| 3    | Numbers band on home               | [#790](https://github.com/NateJ45/crestview-media-hub/pull/790) | done  |
| 4    | Voices on home                     | [#797](https://github.com/NateJ45/crestview-media-hub/pull/797) | done  |
| 5    | Teams block in colour              | [#802](https://github.com/NateJ45/crestview-media-hub/pull/802) | done  |
| 6    | "Why it matters" with pictures     | [#807](https://github.com/NateJ45/crestview-media-hub/pull/807) | done  |
| 7    | A year, indexed                    | [#811](https://github.com/NateJ45/crestview-media-hub/pull/811) | done  |
| 8    | Watch and Learn as their own pages | [#817](https://github.com/NateJ45/crestview-media-hub/pull/817) | done  |
| 9    | AV page as a control room          | [#818](https://github.com/NateJ45/crestview-media-hub/pull/818) | done  |
| 10   | Creative page as a portfolio       | [#826](https://github.com/NateJ45/crestview-media-hub/pull/826) | done  |
| 11   | Worship page as a music programme  | PR_PLACEHOLDER                                                  | done  |

**Reversed by Nathan on 2026-12-12 (do not bring these back).** After looking at the live home page he asked for four rollbacks: step 3's numbers band is off home (the `figures` block type stays in code), step 6's growing pictures are gone and "Why it matters" is back to its earlier look (the sticky stage with dimmed photos and the column hand-off), step 7's year section ("A year at Crestview", with its index) is off home (block type, `index` option and `EVENT_INFO` stay for other pages), and step 2's clear strip of photo above the closing words is gone: the photograph covers the whole closing band again with the dark gradient on the left and the form on its card on the right. The footer wordmark stays as step 2 left it. Later steps must not re-add any of these to home.

## Rules for every step

- Search the local UI reference library first, then Details (`get_inspiration` on the ids named in the step; read `instructions.md` and the evidence before building) and the Mobbin MCP. Take patterns from several sources, never a copy; record the picks in the PR and in DESIGN.md.
- Build in the renderers so stored `documents` pages show the change without republishing. New fields are optional with defaults. A new block or field goes through `registry.ts`, `types.ts`, `validatePageMeta`, the editor words (`CHOICE_WORDS`) and DESIGN.md "How to add a block". Check with `loadPage` whether the live page is a stored copy or the code default, and say in the PR what a leader must do in the page editor, if anything.
- Usable first: every word is in the server render, nothing is hidden until a script runs, no pin, no snap, no zoom runway. Reduced motion and Save-Data get the still version. Every playing clip has a 44px Pause.
- Only `--pub-*` spacing and tokens from `src/app.css`. No new hues; team colours come from `TEAM_INFO`; red and green stay status only. No tilted pictures. Captions and counts never name a person.
- Check 320 to 400px (no sideways scroll), 1440px, both themes, Standard and Large text. Run every gate in the repo `CLAUDE.md` as its own command, including `ui:tokens`, `ui:space`, `ui:a11y` and `ui:walk` against a local preview, and stop every server you start.
- Steps 8 to 11: each page gets its own centrepiece and its own rhythm. Search Details widely for that page's job (many free searches from different angles: hero, centrepiece, list, transition, footer lead-in), then `get_inspiration` on the picks. Home keeps the photo gallery; a team page uses it only if nothing better fits, and no two pages share the same sequence of section types. Shared parts stay shared: the corners, the Dock, the closing form, the footer and the tokens.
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

- Home only.
- Now: the photo wall has no structure.
- Change: a numbered list of the year's events in large type before the wall (`life-<event>` groups), each with a thumbnail; choosing one opens its pictures in the existing dialog. Keep the spread test.
- Reference: Harvest Hall `9091c9778ee54bc59e0069e3a6a2dc9f`.

### 8. Watch and Learn as their own pages

- Now: a title and one line on an empty dark screen. A possible fault: the h1 line and `.stage-wrap` stay hidden until an animation runs (seen in a background tab; not confirmed on a real screen).
- Change, first screens: confirm or rule out the fault on a visible tab and a throttled phone, and make the content visible without the animation. Then lead Watch with the stage itself and recent services as thumbnails, and Learn with its videos.
- Change, the whole page: Watch reads as a broadcast page (the stage first, recent services as a selector along the foot or in a side rail, and a schedule line). Learn reads as a lesson index (numbered lessons by job in large type, each with its length and a thumbnail that follows the active row).
- References: 108 Supply `0ec00d205dd24794a28ebee51fc9a377`. Further starting points: Electra Filmworks `vv6RCiVeskBADYBiCxPz7D`, Robot `VFSLvsLzQXoQpXyfirf30t`, Studio X `ad70a34ccbef4559ab74b332917ca381`, EverWonder Studio `08491176c8774263b343e939c2709fc9`, MyHealthPrac `YiJjpuxhw3jTg9w6J8oqKy`.

### 9. AV page as a control room

- Now: about 17,700px tall, ten sections, with the same photo gallery section as home.
- Change: the page takes the look of its job. A signal path section (microphone to desk to screens to stream to cameras) replaces the shared photo gallery as the page's centrepiece. The four jobs sit in a framed "deck" with one job in focus at a time. Thin guide lines, corner marks and small readout labels.
- Still under 12,000px at 1440px, merging the path, first Sunday and "Sundays you could shadow" sections, with nothing a newcomer needs removed.
- An original look, never a copy of a film or TV interface. Red and green stay status only.
- Starting points: Studio Alphonse `vv6RCiVeskBADYBiCwnjng`, TTM `bcae94937bc148d5aba5513a38c94f7d`, The Art of Documentary `47a847a035fc4834aef7ce25ae9e0309`, First Frame `YiJjpuxhw3jTg9w6J8vUcG`.

### 10. Creative page as a portfolio

- Change: the pictures are the page. An uneven two-column grid of the team's photographs and film stills with plain captions (what and when, never who), a film strip or contact-sheet section for clips, numbered figures and generous blank space. The sliding three-row gallery is not used here.
- Built 2026-12-12: a plate cover, `portfolio` (selected work), `filmStrip` (contact sheet), `jobPair` (what you would do); no index, no band of figures, no picture after every sentence (Nathan's reversal of the same day). DESIGN.md "Portfolio page".
- Starting points: Oliver Bernotat `d42aebebb88f4fe1829557f7c55d8e5d`, Internalities `udH085BpXpcmHhiDl6fgqi`, 'kin `P1Z7m8fgwpF7BuhejjA5AQ`, M. Fisher `WR96wyZF2DPfiVq1Y6PI6D`.

### 11. Worship page as a music programme

- Change: laid out like a concert programme. Band and choir as two billed line-ups of parts (instruments and voices, never names). The week's rhythm (rehearsal, sound check, Sunday) as a dated running order on ruled rows. Warm and typographic, in the worship colour. The "Three ways in" plain boxes go, and there is no shared photo gallery section.
- `/worship` stays always public.
- Built 2026-12-12: a cover hero (photograph across the section, dark gradient on the left, the band and the choir named at once), `lineups` (two billed line-ups of parts), `runningOrder` (the week on ruled rows, service times from the rota), one clips strip; no gallery, no numbered index, no giant figures. DESIGN.md "Worship programme page".
- Starting points: No Art `605dd7fe3a404f7ca114cdbdbe23ef76`, Radical Face `YiJjpuxhw3jTg9w6J4r6hI`, Pacôme Pertant `d58d9ab559864605a9fcae1311ee4997`, Paul Kalkbrenner `c49ce6d11a77496c9976bf460e79664d`.

## Waiting on Nathan

- Four to six real volunteer quotes, and how each person wants to be credited (step 4).
- Which extra counts may be shown on home (step 3). Shown now: trainings complete and under way (totals behind `/av`'s bench) and the jobs to try. Held back, each needing a new query over people: Sundays served this year, people who started in the last year, people who came back after a first Sunday.
- Whether to cut a purpose-made three-chapter hero film (step 1 works without it, using the clips already in the library).
