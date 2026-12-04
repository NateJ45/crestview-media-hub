# Public pages: redesign plan (recruitment site)

Status: **built and live 2026-11-30** (all eleven stages, PR #119).
The ten decisions in section 14 were all decided as recommended. It covers home, `/creative`,
`/watch`, `/learn`, `/try` and sign in. Wireframes:
[`docs/public-redesign/home-phone.html`](public-redesign/home-phone.html) and
[`docs/public-redesign/home-desktop.html`](public-redesign/home-desktop.html).

The brief: a full rethink, closer to the qualities of the best product pages (restraint, big
type, full-bleed media, a story told by scrolling, generous space), built to recruit new team
members: what the jobs are, why they matter, that learning is easy and has a path, a glimpse of
the signed-in hub, and Crestview itself through the approved clips and pictures. "Apple type"
here means those qualities, never that company's look, wording or assets.

## 1. The promise and who it serves

**The promise, in one sentence:** you can help Sunday happen at Crestview, and the team will teach
you how, one Sunday at a time, with someone beside you.

Every section either proves a part of that sentence or asks for the next step. Anything that does
neither goes.

| Visitor                                       | Where they are                             | What they need from the page                                                                 | The section that serves them                                         |
| --------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| A curious teenager on a phone after a service | Standing in the foyer, 60 seconds          | To see that it looks good, that people their age do it, and one tap to say "I'd like to try" | Film hero, jobs carousel, the hub glimpse, the sticky Join           |
| A parent                                      | Phone or tablet, reading more slowly       | Is it supervised, how much time, what does my child learn, who do I talk to                  | First Sunday, the path, Questions (under 18s, time), Join            |
| An adult with ten minutes on a laptop         | At home, comparing it to other commitments | Which job fits me, how long until I am useful, what a Sunday asks                            | Jobs story (learn time per job), the path, First Sunday              |
| A creative who shoots photo or video          | Arrives from a link or the Menu            | To see the standard of the work, that a phone is enough, what happens to their pictures      | The Crestview film strip, the two Creative job chapters, `/creative` |

## 2. What exists today

Captured on 2026-11-30 from a local build in fixture mode (`SHEET_URL` unset, an empty local
media library), at 390x844 and 1440x900, into the git-ignored
`.claude/review-shots/public-redesign/` (12 top-of-page shots, 12 full-page shots).

### Block types (19)

`hero` (variants `photo`, `page`, `reel`), `jobCards` (`cards`, `fan`, `tabs`), `openRoles`,
`thisSunday`, `photo`, `text`, `steps` (`timeline`, `accordion`, `facts`, `faq`), `gallery`,
`quote`, `cta`, `tryForm` (`home`, `page`), `video`, `verse`, `guides` (`starters`, `startHere`,
`byJob`, `general`, `fly`, `creative`), `deskTour`, `news`, `signIn`, `moments`, `manifesto`.

### Media

- **Local library: empty.** The local D1 has no ready pictures or videos, so every library-only
  slot draws its panel in fixture mode. `/creative` shows no pictures at all locally.
- **Static fallbacks (6 photos, in `static/photos`):** the sanctuary from the back, a worship
  leader singing, "Call to Worship" on the big screen, communion at the table, people in their
  seats before a service, Christmas Eve from the balcony. All six show worship, none shows the
  team or the booth.
- **Ids the code defaults reference (served from the live library, not checked here):**
  `hub-hero-16x9-v2` and `hub-hero-9x16-v2` (the hero film), `moment-01` to `moment-24` (photos),
  `moment-clip-01` to `moment-clip-10` (clips), `creative-hero-kickball`,
  `creative-worship-from-back`, `creative-action-kickball-run`, `creative-candid-welcome` and the
  rest of the `creative-*` gallery set.
- The Camera job has no photo (a drawn panel today).

### Size of today's pages

| Page     | Phone height (390 wide)   | Desktop height (1440 wide) | Words | Notes                                          |
| -------- | ------------------------- | -------------------------- | ----- | ---------------------------------------------- |
| Home     | 7,724px (about 9 screens) | 5,534px                    | 569   | Jobs section alone is 2,485px on a phone (32%) |
| Creative | 6,693px                   | 6,001px                    | 593   | No pictures locally: 12 panels                 |
| Watch    | 3,445px                   | 2,951px                    | 160   |                                                |
| Learn    | 14,371px (17 screens)     | 9,366px                    | 1,250 | The longest page by far                        |
| Try      | 2,342px                   | 1,929px                    | 220   |                                                |
| Sign in  | 1,913px                   | 1,208px                    | 135   |                                                |

No page scrolls sideways at either width.

## 3. What is wrong with it, for recruiting

Judged only against the job of getting someone to say "I'd like to try".

1. **First impression.** The first screen is a still of a cross and a choir with a modest
   headline in the lower left third, and three floating controls on top (sign in, Pause and Skip,
   the Dock). It reads as a church page, not as an invitation to a team. On a laptop the headline
   is about 60px on a 1440px screen: the biggest type on the whole page is the wordmark in the
   footer. The scroll effect (giant letters zooming) spends the visitor's first scroll on a trick
   instead of a message.
2. **Story order.** Hero, jobs, a Sunday in three text columns, three photos, a small "where we
   need people" card, the form. There is no "why this matters", no people, no proof that learning
   is easy, and nothing about what happens after you sign up. It is a list of sections, not an
   argument that builds.
3. **The jobs.** They appear twice within one screen (the film strip under the hero, then the
   cards). The figures row ("4 AV jobs, 0 experience needed, 1 Sunday at a time") is decoration.
   The cards are small and equal, with body text that feels like fine print on a laptop, and each
   job is illustrated by a photo of worship rather than the job. Nothing says why a job matters or
   how long it takes to learn. The two Creative jobs are a text link away. On a phone the four
   cards stack into a third of the page.
4. **Proof that it is easy to learn.** One phrase in the hero and one in the form. The hub has a
   learning path, lessons, quizzes, badges and a This Sunday view, and the public page shows none
   of it. `/learn` is 17 phone screens of outside videos, which says "homework", the opposite of
   easy.
5. **Crestview and its people.** Three photos, all of worship from a distance. No moving picture
   in fixture mode, no face of anyone on the team, no booth, no hands on a desk. A visitor cannot
   picture themselves doing it.
6. **The call to action.** "Try a Sunday" is in the hero and then not again in the page body until
   the form nine screens later on a phone (the Dock's Join is there, but quiet). The form itself is
   fine, but it sits in a white card beside bullet facts and looks like an admin form, not the
   moment the page was building to. "Where we need people" looks like a dashboard widget.
7. **Phone versus desktop.** The phone page is the desktop page stacked. Nothing is designed for a
   thumb: no swipeable jobs, no full-screen pictures, long text cards one after another. The
   desktop page wastes its width on four narrow cards and three narrow columns.

What is good and stays: the block system and the page editor, the media library and its
public-ready gate, the two-corner top with "Team sign in" always there, the Try dialog, the live
open-roles and This Sunday data, the reduced-motion discipline, and the words themselves, which
are plain and warm.

## 4. References

Patterns only. Nothing is copied from any one source: every section below mixes at least two.

### Local UI library (`ui-catalogue` on the G: library; 45 images opened)

| Pick (catalogue id prefix)                     | What to borrow                                                                                         | Where it goes                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| Waabi (01M4S0X8HG)                             | Full-bleed warm footage, one two-line headline bottom left, a tiny floating nav, nothing else          | Hero                                    |
| Sensei (01M4RRSSF8)                            | Light headline anchored bottom left over graded footage, one small action                              | Hero                                    |
| Apple home (app 01M7WNM46T)                    | Black stage, one centred headline, a filled and an outline button, the product bleeding off the bottom | The hub glimpse opener                  |
| Daylight Computer (01M4QZQKN5)                 | Video as an inset rounded "window" in a pale frame, a small video chip in the corner                   | Crestview film strip, inner page heroes |
| Software agency hero (01M50TCGYV)              | A tight crop used as mood rather than as information                                                   | Job chapters (hands, faders)            |
| Until Labs (01M50ZRYZ8)                        | One sentence per screen over a full-bleed picture, the join pill pinned                                | Why it matters, sticky Join             |
| Alura "What we do" (01M50SRVXK)                | Small index label, big left heading, a paragraph that fills in word by word on scroll                  | Why it matters                          |
| Arquen mobile (01M4Z870ED)                     | Light, dark, light by whole screens; a big numeral ring and a dashed connector for steps               | Phone rhythm, First Sunday              |
| Three Step How It Works (01M5NZM3WF)           | Heading left, short paragraph right, three equal cards: picture, small grey 01/02/03, title, two lines | First Sunday (desktop)                  |
| Apex finance responsive (01M4ZT40XD)           | Three steps as a row on desktop and a plain vertical list on a phone, numerals in colour               | First Sunday (phone)                    |
| Unclaimed-property carousel (01M4YH0CXY)       | Large cards in a row, the active one centred and full, neighbours dimmed and peeking                   | Jobs (phone)                            |
| Brilliant web landing (app 01M8KHSEVJ)         | A learner and a parent button pair; a subject strip as the bottom row of the first screen              | Hero second line, Questions             |
| Brilliant path (app 01M8KHSEVJ)                | A path as tiles on one connector line, the "start here" tile larger and tinted                         | The path                                |
| Brilliant lesson map (app 01M8KHSEVJ)          | Current step lit, future steps greyed, a floating Start card                                           | Hub glimpse: path screen                |
| Brilliant mobile level picker (app 01M4ZY5BXH) | A 2x2 grid of large tappable cards with a picture, a title and one line                                | Job picker in the form                  |
| Mimo daily goal (app 01M68BVR9Z)               | One question per screen, name left and time right ("Casual, 5 min"), full-width pill                   | Join step one                           |
| Headspace web (app 01M8KJVQ77)                 | Two big rounded cards each with a headline and a phone-frame preview that overlaps the edge            | Hub glimpse (desktop)                   |
| Bloom "Learn to invest" (01M4QTK5J9)           | A learning product sold on black: phone frame, lesson cards, a small "Day 1" chip, huge cropped type   | Hub glimpse                             |
| Stamp collection (01M4ZV123H)                  | Badges as stamps: earned ones saturated, unearned ones quiet grey, nothing red                         | Hub glimpse: badges screen              |
| Fine Acts mobile About (01M81WKBPZ)            | A headline a quarter of the screen wide, one landscape photo of people, a statement in mixed weights   | The team (phone)                        |
| Job listing card stacks (01M4YD1H3J)           | Rounded cards with the role at about 28px, one small line and a dark pill                              | Jobs index                              |
| C_17 Films mobile (01M50E2A7B)                 | Gallery with a centred card and peeking neighbours, then a dark statement slide                        | Crestview film strip (phone)            |
| Design Engineering Studio mobile (01M4Y8N685)  | A swipe row bleeding past the right edge with a small caption over each card                           | Jobs and film strip (phone)             |
| Audyr hero with email (01M4YZ63ZK)             | A pill field with the send arrow inside it, a product frame directly beneath                           | Join                                    |
| Book Now sheet (01M4YX28T6)                    | A floating bottom action bar: label, value, one round action                                           | Sticky Join on phones                   |
| Photos that travel (01M4QJHR9Z)                | One large tile and two stacked small ones                                                              | Crestview (kept from today)             |

Passed over on purpose: fanned cards (the old fan overlapped and cut text), avatar stacks and
"182 joined" counters (we will not show counts of real people), any hero with a glow.

### Live sites (browsed only, 2026-11-30; 9 pages)

| Site                    | What stills could not show                                                                                                                                                                                                                                                                                                                                                                                                | Where it goes                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Apple, AirPods Pro page | Pacing: about 30 screens, one idea each. Media on top, headline bottom left with the buy pill opposite. A slim bar with the product name and one action appears after the hero. Chapter openers: a small grey label over a 3-line centred headline, then a paragraph where only the key phrase is dark. Big figures ("2x more") under hairlines. Body 17px, intro paragraphs 28px. Every film has a visible pause button. | Hero, sticky Join, chapter openers    |
| Apple, Fitness+ page    | People filmed head to toe in a full-bleed film as the first screen; further down, a phone frame inside a pale rounded card with the words beside it                                                                                                                                                                                                                                                                       | Hero, hub glimpse                     |
| Linear home             | A dark page that stays calm: 64px headline, real product screens instead of illustrations, four chapters each with a two-line heading left and a paragraph right, 48px headings                                                                                                                                                                                                                                           | Hub glimpse                           |
| Duolingo home           | Alternating picture and three or four words ("free. fun. effective."), one action repeated top and bottom, very few words per screen                                                                                                                                                                                                                                                                                      | The path (tone, brevity)              |
| Headspace home          | "What kind of headspace are you looking for?": a grid of six plain choices straight under the hero                                                                                                                                                                                                                                                                                                                        | Jobs index ("Which sounds like you?") |
| Life at Spotify         | "Join the band": a 128px headline over one photo with dimmed neighbours either side, then photo and colour panels of equal size                                                                                                                                                                                                                                                                                           | The team, film strip                  |
| charity: water, jobs    | A dark hero with one sentence and one button, then one photo of the whole team beside one paragraph                                                                                                                                                                                                                                                                                                                       | The team                              |
| Team Rubicon, volunteer | Split hero: film of volunteers at work on the left, a red eyebrow, headline, two lines and one button on the right; the film has a visible pause                                                                                                                                                                                                                                                                          | Jobs chapters                         |
| Life.Church, serve      | The whole page is the form: a 64px "I'm interested in serving", numbered steps, one black button pinned at the bottom                                                                                                                                                                                                                                                                                                     | Join, `/try`                          |

## 5. Home, section by section

Ten sections. The ids `jobs`, `sunday`, `roles` and `join` stay, because the Dock and the old
addresses land on them. Each section has one lead element.

### 5.1 `hero`: the film

- **Says:** "Help Sunday happen." One line under it: the team runs the sound, the screens, the
  stream and the cameras, and you learn it one Sunday at a time with someone beside you.
- **Lead element:** the film, edge to edge, one screen tall.
- **Media:** the approved hero film (`hub-hero-16x9-v2`, `hub-hero-9x16-v2`), poster first. Ideally
  recut so the first five seconds show people on the team (see the shot list).
- **Layout:** headline bottom left, very large; one filled button "Try a Sunday" and one text
  link "See the jobs". The wordmark and "Team sign in" stay in the corners. Pause sits beside the
  buttons, not as a third floating pill. No giant knockout letters, no zoom runway, no Skip (there
  is nothing to skip).
- **Motion:** the film plays muted; the headline rises once on load (under 600ms); on scroll the
  film eases to 0.96 scale with rounded corners as the next section rises over it.
- **Draws on:** Waabi, Sensei, Apple Fitness+ (film as the screen), AirPods (headline left,
  action opposite).

### 5.2 `why`: why it matters

- **Says:** three sentences, one at a time: "Someone at home hears every word because of the
  sound desk." "The room sings together because the words are on the screen." "A family who could
  not come still shares the service." Then: "That is the Media Team."
- **Lead element:** the sentence itself, at display size on the plain page colour.
- **Media:** none on a phone; on desktop one still fades behind each sentence at low contrast
  (the six approved worship photos are right for this: they show what the work serves).
- **Motion:** words darken from grey to ink as they cross the middle of the screen (scroll
  linked). Reduced motion: all ink, no change.
- **Draws on:** Alura (word fill), Until Labs (one sentence per screen), AirPods (key phrase dark,
  the rest grey).

### 5.3 `jobs`: six jobs, pick one

- **Says:** "Six jobs. Pick the one that sounds like you." Each job gets the same four facts:
  **what you do** (one sentence), **why it matters** (one sentence), **how long to learn** (for
  example "Running it yourself after about four Sundays beside someone"; the real figures are an
  open decision) and **what a Sunday asks** (the existing time line).
- **Lead element:** one job at a time, large: its clip or picture, its name at display size, the
  four facts, "Try Sound" as the action. AV and Creative jobs sit in one set of six (today the
  Creative two are a link away); the Creative chapters also link to `/creative`.
- **Media:** one short silent loop per job (hands on faders, a slide being clicked, the stream
  laptop going live, a camera move, a photographer at an event, a phone filming). Until a loop is
  approved, the job's approved still; until that, the drawn panel in the job colour with its icon.
- **Motion:** desktop: the job names stay in a sticky left column while the media and facts on
  the right change as you scroll (one job per 70vh of scroll, never pinned or snapped; clicking a
  name jumps). Phone: a swipe row of tall cards.
- **Draws on:** Headspace (a plain grid of choices), Team Rubicon (film left, words right),
  Unclaimed-property carousel and Design Engineering Studio (phone row with a peeking neighbour),
  Job listing card stacks.

### 5.4 `path`: there is a path, and it is fun (the hub glimpse)

- **Says:** "You will never be guessing." Three steps: **Watch** a short lesson at home,
  **Shadow** someone for a few Sundays, **Run it** with the checklist beside you. Then: "The team
  has its own app that walks you through it."
- **Lead element:** a phone frame showing the signed-in hub, on a dark section.
- **Media:** no photos. Four honest product previews drawn by the real hub components from
  placeholder data (Sam, Pat, Jordan; never a real volunteer, never a screenshot of real data):
  1. a learning path as a trail with the current step lit,
  2. a lesson with one quiz question answered,
  3. badges, some earned and some still grey,
  4. the This Sunday view: your job, your time, your checklist.
- **Motion:** desktop: the frame is sticky in the centre while the three steps scroll past on the
  left and the screen inside the frame cross-fades to match. Phone: the frame sits under the
  heading and the screens are a swipe row inside it with dots and Previous and Next buttons.
- **Draws on:** Bloom (a learning product on black), Brilliant path and lesson map (lit step,
  "start here"), Stamp collection (calm badges), Linear (real screens, not illustrations),
  Headspace and Fitness+ (frame inside a rounded card).

### 5.5 `sunday`: your first Sunday

- **Says:** what actually happens the first time. "Before": a coordinator replies and you pick a
  Sunday. "On the day": arrive at the time shown, sit beside the person doing the job, watch, try
  one small thing. "After": no pressure; if you liked it, you get your own sign-in and your path.
- **Lead element:** a three-step line with real times (live from the service times, never typed).
- **Media:** one still per step (the booth before a service, a checklist on the desk, two people
  at a desk seen from behind). Fallback: the numeral alone on a tinted card, which is a finished
  design, not a placeholder.
- **Motion:** each step rises once; the connecting line fills as you scroll.
- **Draws on:** Three Step How It Works, Apex finance responsive, Arquen (numeral and connector).

### 5.6 `moments`: Sundays at Crestview

- **Says:** almost nothing. A heading and the pictures.
- **Lead element:** a strip of large clips and photos, the church showing itself.
- **Media:** the 24 approved moment photos and 10 clips already referenced, shown large: a row of
  tall tiles (4:5) that bleeds off the right edge, one clip playing at a time when it is centred.
- **Motion:** desktop: the row drifts sideways slowly with the scroll (and has Previous and Next
  buttons and arrow keys). Phone: a native swipe row with a count. A tile opens the existing
  bigger view.
- **Draws on:** C_17 Films, Life at Spotify (centre lit, neighbours dimmed), Daylight (video in a
  rounded window).

### 5.7 `team`: the people

- **Says:** "You would be in good company." Two or three short quotes from people on the team
  about what it is like, each signed with a job and a length of service only ("On Sound for two
  years"), never a name.
- **Lead element:** one wide photo of the team together (adults with releases), with the quotes
  beside or under it.
- **Media:** the team photo does not exist yet. Until it does, the section is the quotes alone on
  a tinted band; until there are approved quotes, the block is hidden (the editor's Hidden switch),
  so nothing invented ever ships.
- **Motion:** a plain reveal.
- **Draws on:** charity: water (one team photo, one paragraph), Fine Acts (mixed-weight
  statement), Life at Spotify.

### 5.8 `questions`: the five things people ask

- **Says:** Do I need experience? How much time is it? What if I get it wrong? I am under 18, can
  I join? What happens after I send the form?
- **Lead element:** five ruled rows that open (the existing `steps` `faq`).
- **Media:** none. **Motion:** the existing 200ms open.
- **Draws on:** already in the system (GKC Architecture pick from 2026-11-23); Brilliant's parent
  button pair is the reason the under-18 answer is here and not buried on `/creative`.

### 5.9 `roles`: where the help is needed (folded into the ask)

- **Says:** one live line above the form: "Right now we need the most help on Stream" or "Every
  job is covered for the next 8 Sundays, so you would start by shadowing."
- **Lead element:** none of its own; it is the eyebrow of the next section. It keeps `id="roles"`.
- **Draws on:** AirPods chapter eyebrow. Replaces today's dashboard-style card.

### 5.10 `join`: I'd like to try

- **Says:** "Come and try a Sunday." Under it: nothing to sign, no pressure to come back.
- **Lead element:** the form, large, on the dark closing band. Step one: "Which sounds like you?"
  six job tiles plus "Not sure yet" (already chosen). Step two: your name, and an email or a
  phone number. One button, "Send it". The stored fields and the server action do not change.
- **Media:** none; the band uses the job colours on the tiles.
- **Motion:** the heading rises by lines; choosing a tile ticks it; sending swaps the form for
  the thanks without a page change (as today).
- **Draws on:** Life.Church serve (the page becomes the form), Mimo (one question per step),
  Brilliant level picker (2x2 tiles), Audyr (field and action as one shape).

The footer (`Closing`) stays short and navy but loses the poster-size wordmark, so the last big
thing a visitor reads is the invitation, not the name.

## 6. Phone and desktop, as two layouts

| Section      | Phone (designed at 390, checked at 320)                                                                                                                                                                        | Desktop (designed at 1440, checked at 1024 and 1920)                                                                                                             |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hero         | 9:16 film, 100svh. Headline 44 to 52px in three lines at the bottom, one full-width button, "See the jobs" as a link under it                                                                                  | 16:9 film, 100svh. Headline up to 112px in two lines bottom left, button and link beside each other, Pause at the far right                                      |
| Why          | One sentence per screen-height at 34px, left aligned, no pictures                                                                                                                                              | Sentences centred at 64px in a 16em column, a faint still behind each                                                                                            |
| Jobs         | Heading, then a swipe row: cards 80vw wide and 4:5, the next card peeking, name over the picture, the four facts under it, a count and Previous and Next. About one and a half screens in total (today: three) | Two columns, 4fr and 8fr. Left, sticky: the six names as a list, the current one large and in ink. Right: media 16:10 with the four facts in a 2x2 grid under it |
| Path         | Dark band. Heading, the three steps as a short numbered list, then the phone frame at 78vw with the four screens as a swipe row inside                                                                         | Dark band. Three columns: steps left (scrolling), the frame sticky in the centre at 360px, a caption for the current screen on the right                         |
| First Sunday | A vertical line down the left with three numbered steps, each a picture (16:9) and three lines                                                                                                                 | A row of three equal cards under a heading left and a paragraph right, a hairline connecting the numerals                                                        |
| Crestview    | Full-bleed swipe row, tiles 78vw at 4:5, count and buttons                                                                                                                                                     | A row of tiles 28vw wide bleeding off both edges, drifting with the scroll, the centre tile at full strength                                                     |
| Team         | The photo full width at 4:3, quotes stacked under it at 22px                                                                                                                                                   | The photo 7 columns, the quotes 5 columns at 28px                                                                                                                |
| Questions    | Full-width rows, 56px tall                                                                                                                                                                                     | Heading left (4 columns), rows right (8 columns)                                                                                                                 |
| Join         | Dark band, 100svh min. "Not sure yet" full width over six tiles in a 2x3 grid, then two fields, button full width                                                                                              | Heading and reassurance left (5 columns), the form right (7 columns) with the tiles in one row of seven                                                          |
| Sticky Join  | After the hero and until the form is on screen, the Dock's Join is the filled item                                                                                                                             | The same rule, in the Dock's text link form                                                                                                                      |

Target lengths: about 9 phone screens (the wireframe is 7,650px; today is 7,724px with four fewer
sections, a third of it one stack of job cards) and about 9 to 10 laptop screens, each with one
idea. The page does not get shorter; it gets more said per screen.

## 7. The other pages and the shell

- **The one-page shape stays.** Home is the site; the other pages are side rooms. `/jobs`,
  `/sunday`, `/get-involved` and `/team` keep redirecting as they do now.
- **`TopLine`** stays as two corners, with "Team sign in" in the corner at every width.
- **`Dock`** stays as the one navigation, with one change proposed (open decision 6): its places
  become Jobs, Path, Sunday, Join and Menu. The wordmark already goes home, so "Home" gives its
  place to the new path section. Join becomes the filled item once the hero has scrolled away.
- **`FullMenu`** stays as it is (Creative team, Watch live, Learn the jobs, sign in, Appearance,
  Text size).
- **`Closing`** loses the poster wordmark; otherwise unchanged.
- **`/creative`:** stays a page, because a creative arrives by a direct link and deserves a page
  that shows work. Reordered to lead with pictures: film or photo hero, the gallery second (not
  fifth), then the two jobs in the new chapter layout, how it works, questions, join. The "Who it's
  for" panel with a large empty picture slot goes; its words move into the hero lede and the
  questions.
- **`/watch`:** stays, slimmed to the player or the next service time, one line, and the join
  band. No change in what it does.
- **`/learn`:** becomes "Have a look before you come". Top: one starter video per job (six
  cards). Everything else (the desk tour, the deeper courses, the photo and video link lists)
  moves behind a job switch (the existing `guides` `byJob` idea, as tabs) so the page is about
  three screens until someone asks for more. It must stop reading as homework.
- **`/try`:** stays as the page behind the Try dialog and for links from outside. It takes the
  same two-step form on the same dark band, so the dialog, the page and home's last section are
  one design.
- **Sign in:** out of scope for the story, kept quiet on purpose. It only takes the new type scale
  and the shell so it feels like the same place. No change to how sign-in works.

## 8. Visual system for the public side

**Type.** Two families, both already loaded: Figtree and Newsreader.

| Role                | Proposed                                                                           | Today                                       |
| ------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------- |
| Display 1 (hero)    | Figtree 800, `clamp(2.75rem, 8.2vw, 7rem)`, line height 0.98, tracking -0.03em     | Newsreader, about 60px                      |
| Display 2 (section) | Figtree 700, `clamp(2.125rem, 5.2vw, 4.5rem)`, line height 1.02, tracking -0.025em | Newsreader `clamp(2.25rem, 5.5vw, 4.25rem)` |
| Statement           | Figtree 600, `clamp(1.75rem, 4.4vw, 4rem)`, grey with the key phrase in ink        | none                                        |
| Eyebrow             | Figtree 600, 14px, sentence case, in the section's accent colour                   | none                                        |
| Lede                | `clamp(1.125rem, 1.7vw, 1.5rem)`, line height 1.4, max 34em                        | the same                                    |
| Body                | 16px on phones, 18px from 1024px; 14px for captions; never smaller in public       | 16px                                        |
| Quotes and verse    | Newsreader, as now                                                                 | Newsreader                                  |

The serif stays for the human voice (quotes, the verse); the sans carries the headlines. This is
open decision 1, because it is the single biggest change in feel.

**Colour.** From the existing tokens only: navy, sky, the page colour `--bg`, ink, the four AV
job colours and the two Creative ones. No new hues. A small **public-only alias set** in
`src/app.css` keeps public rules from reaching into console tokens:

- `--pub-stage` (the dark sections: the existing navy at its deepest step),
- `--pub-paper` (`--bg`) and `--pub-tint` (the pale tint already used for bands),
- `--pub-ink`, `--pub-quiet` (grey that still passes AA on paper and on stage),
- `--pub-accent` (sky), `--pub-rule` (hairlines).

Each alias has a value in both themes through the shared switch. Red and green stay status only.
Job colour always sits beside the job's name and icon.

**Spacing.** One section rhythm: `clamp(4.5rem, 10vw, 10rem)` above and below every section;
text blocks keep a measure (34em); media is either full bleed or inset to a 1280px frame with
`--gutter`. Fewer boxes: cards only where something is tappable.

**Media treatment.** Three shapes only: 16:9 (film, desktop chapters), 4:5 (tiles and phone
cards), 1:1 (small supports). Full-bleed media has no radius; inset media uses `--r-xl` (28px).
No filters, no duotone, no text baked into pictures. Text over media always sits on a scrim that
passes AA against the darkest and lightest frame.

**Device frames.** Drawn in CSS, generic and unbranded: a phone is a rounded rectangle
(radius 40px, 10px bezel in near-black, no notch or island, no buttons), a laptop is a 16:10
screen with a thin base. They hold live components, not pictures, so they stay sharp and follow
the theme.

**Dark sections.** Three: the hero (film), the path (the hub glimpse) and the join band. The
page alternates dark, light, light, dark, light, light, light, dark, so each dark section is an
event.

**How it differs from the signed-in hub, on purpose.** The hub is a console: dense, lamps,
readouts, tiles, a sidebar. The public side is a magazine: one idea per screen, no lamps, no
gauges, no sidebar, no cards unless tappable. The only place the console look appears in public is
inside the device frame in the path section, which is the point: a window into the place you
would be joining. Same typefaces, same navy and sky, same job colours, same button shapes, so
signing in feels like walking through a door in the same building.

## 9. Motion

| Kind           | Where                                                                                                                                                                          | How                                                                                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scroll driven  | Hero settle (scale and radius), the word fill in Why, the job chapter swap (desktop), the frame's screen swap (desktop), the film strip drift (desktop), the First Sunday line | GSAP ScrollTrigger through `loadMotion()`, `scrub`, inside `gsap.matchMedia()`, reverted on destroy. Sticky is CSS `position: sticky`. Never pinned, never snapped: wheel, swipe, keys and End stay the browser's own |
| Simple reveal  | Every heading and block otherwise                                                                                                                                              | The existing `scrollReveal`: once, 24px rise, under 400ms                                                                                                                                                             |
| Plays as video | Hero film; job loops; the centred clip in the film strip                                                                                                                       | Muted, `playsinline`, looped, poster first. One video plays at a time; a clip plays only while at least half is on screen (IntersectionObserver) and is paused when it leaves                                         |
| Micro          | Buttons, tiles, the Dock                                                                                                                                                       | The existing press and hover tokens                                                                                                                                                                                   |

**Fallbacks.**

- `prefers-reduced-motion`: nothing autoplays (posters with a Play button), no scrub, no sticky
  swaps (the jobs and the hub screens become plain stacked lists), no drift, nothing is ever
  hidden waiting for an animation.
- Save-Data, a slow connection (`effectiveType` 2g or 3g) or a low battery signal where the
  browser gives one: posters only, with Play buttons; the hero keeps its poster.
- No scripts, or GSAP fails to load: the server render is the full page with posters; every
  section reads top to bottom.
- Every playing video has a visible Pause control (WCAG 2.2.2); the hero's is beside its buttons.

**Performance budget (phone on 4G is the test).**

| Measure                   | Budget                                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| LCP                       | Under 2.5s; the LCP element is the hero poster, preloaded, 100 KB or less at 9:16                                                              |
| CLS                       | Under 0.02: every media slot has its width and height from the library                                                                         |
| First-screen transfer     | Under 600 KB before any scroll (poster, CSS, fonts, the page's own scripts)                                                                    |
| Hero film                 | Phone cut 720x1280, 8 to 12 seconds, 2.5 MB or less; desktop cut 1920x1080, 5 MB or less; fetched only after the poster has painted            |
| Job loops and strip clips | 4 to 6 seconds, 720p, 1.2 MB or less each, `preload="none"`, fetched when within one screen                                                    |
| Photos                    | The library's `srcset`; only the first screen is eager                                                                                         |
| Scripts                   | GSAP stays lazy and public-only; no new dependency; the hub preview components are imported lazily when the path section is within two screens |
| Interaction               | INP under 200ms; scroll handlers are rAF-coalesced and write only `transform` and `opacity`                                                    |

The media library's own limit (MP4, H.264, 20 MB) is far above these; the budgets above are
checked in the page editor's help text and in a test on the defaults.

## 10. Blocks

Plain data throughout: no markup or CSS in a block, media as `media:<id>`, inline copy through
`InlineText`, live values as tokens or live blocks, links only `/...`, `#...`, `https://`,
`http://` or `mailto:`.

### New or changed

| Block                            | Fields (all plain data)                                                                                                                                                               | Notes                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `hero`, new variant `film`       | Existing `title`, `lede`, `buttons`, `video`, `videoTall`, `photo` (the poster and the fallback). No `knockout`, no `jobs` strip                                                      | The `reel` variant stays in the code for stored pages                                                               |
| `statement` (new)                | `eyebrow`, `lines` (up to 4 sentences, each `inline` so one phrase can be strong), `closing` (text), `photos` (up to 4, optional)                                                     | Replaces what `manifesto` tried to do, without the crest                                                            |
| `jobCards`, new variant `story`  | Existing `title`, `lede`, `jobs`; each job item gains `why` (text) and `learn` (text); optional `clip` (`media`)                                                                      | Job names, colours and icons still come from `jobs.ts` and `semantics.ts`, never typed                              |
| `hubPreview` (new)               | `title`, `lede`, `steps` (3 items of `title` and `text`), `screens` (a list chosen from the fixed set `path`, `lesson`, `badges`, `thisSunday`, each with a `caption`), `note` (text) | The screens are drawn by code from a placeholder fixture in the repo; the block stores only which and in what order |
| `steps`, new variant `day`       | Existing `title`, `items` (`title`, `text`), plus optional `photo` and `time` (a token such as `{arriveTime}`) per item                                                               | New tokens come from the same service-time source as `{streamTimes}`                                                |
| `moments`, new field `layout`    | `layout`: `band` (today's lead and two) or `strip`                                                                                                                                    | Stored pages without the field keep `band`                                                                          |
| `voices` (new)                   | `title`, `photo` (optional), `items` (up to 4 of `quote` and `role`; `role` is free text such as "On Sound for two years")                                                            | Help text in the editor: never a name, never a child. Fewer than one item draws nothing                             |
| `openRoles`, new variant `line`  | Existing `coveredText`, `neededText`                                                                                                                                                  | Draws the one live sentence, no card                                                                                |
| `tryForm`, new variant `closing` | Existing `title`, `lede`, `items`, `formTitle`                                                                                                                                        | The same `TryForm` and server action; only the layout and the two-step order change                                 |

### Reused as they are

`steps` `faq` (Questions), `gallery` (Creative), `guides` (Learn), `video` (Watch), `cta`
(inner-page join bands), `signIn`, `verse`, `quote`, `photo`, `text`.

No longer in any default (kept for stored pages): `hero` `reel`, `jobCards` `fan`, `steps`
`facts` on home, `thisSunday` on home's hero.

### What the page editor needs

- **Nothing for the forms:** they come from the registry, so each new block and field appears by
  itself once it has its registry entry with plain-words labels and help.
- **A video picker.** Today a `video` or `media` field is a text box for an id. With six job
  loops and a film strip, coordinators need the same sheet the photo picker has, listing
  public-ready clips with their posters. This is the one real piece of editor work.
- **A fixed-list field for `screens`** (a `select` inside `items`, which exists).
- **Preview:** the Phone and Desktop preview already exists; the reduced-motion layout of the
  sticky sections should be what the preview iframe shows when scaled, so editors see every job
  and every screen.
- **Stored home page.** The new default reaches visitors only if no person has published home.
  If a person has, the plan is to tell them and let them choose "Copy today's words in"; nothing
  a person edited is overwritten.

## 11. Media shot list

What the design needs that is not in hand (or not confirmed in the live library). Every item
needs the usual approval and releases before it can be marked public ready. The fallback column
is what ships if it never arrives, and each fallback is a finished design.

| #   | Shot                                                                                                                     | Shape and length                | Used in              | Fallback if it never arrives                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------- | -------------------- | ------------------------------------------------------------------------------------------ |
| 1   | Hero film recut: the first 5 seconds show the team (hands on a desk, a screen changing, a camera turning), then the room | 16:9 and 9:16, 8 to 12 s        | Hero                 | Today's hero film; then the six stills as the existing reel; then the sanctuary photo      |
| 2   | Sound: fingers moving faders during a song, shallow focus                                                                | 16:9 loop 5 s, plus a 4:5 still | Jobs                 | The approved worship-leader photo; then the teal panel with the mic icon                   |
| 3   | ProPresenter: a hand clicking to the next slide, the screen changing beyond                                              | the same                        | Jobs                 | The approved "Call to Worship" photo; then the blue panel                                  |
| 4   | Stream: the laptop showing the stream going live, a hand on the trackpad                                                 | the same                        | Jobs                 | The approved communion photo; then the violet panel                                        |
| 5   | Camera: a slow pan seen from behind the camera                                                                           | the same                        | Jobs                 | The plum panel with the camera icon (as today)                                             |
| 6   | Photo: a volunteer photographing an event, seen from the side or behind                                                  | the same                        | Jobs, Creative       | A `creative-*` library picture; then the ochre panel                                       |
| 7   | Video: a phone on a small grip filming the room                                                                          | the same                        | Jobs, Creative       | A `creative-*` library picture; then the coral panel                                       |
| 8   | The booth before a service: empty chairs, desks lit                                                                      | 16:9 still                      | First Sunday 1       | The numeral on a tinted card                                                               |
| 9   | A checklist on the desk beside a hand                                                                                    | 16:9 still                      | First Sunday 2       | The numeral on a tinted card                                                               |
| 10  | Two people at a desk from behind, one pointing something out                                                             | 16:9 still                      | First Sunday 3, Team | The numeral on a tinted card                                                               |
| 11  | The team together (adults with releases), relaxed, in the sanctuary or the booth                                         | 3:2 still, wide                 | Team                 | Quotes alone on a tinted band; the block hidden until quotes exist                         |
| 12  | Two or three short quotes from team members, with their agreement, signed by job and length of service                   | text                            | Team                 | The block stays hidden                                                                     |
| 13  | Confirm the 24 moment photos and 10 clips are in the live library and public ready; pick the 8 clips that work at 4:5    | 4:5 crops (focal points)        | Crestview            | Missing items are dropped; fewer than five tops up from the six approved photos (as today) |
| 14  | Creative gallery set and hero in the live library, public ready                                                          | as the gallery needs            | `/creative`          | Drawn panels (as today)                                                                    |

Notes that go with the list: the existing job photos show worship, so they are never captioned as
the team at work; the new job loops are the first media that shows the booth, and they show hands,
desks and backs, which keeps faces (and anyone under 18) out of frame by design. No hub preview
needs a photo.

## 12. Accessibility and the rules this must keep

- **Audience 14 to 50, phone first.** 16px body minimum, 14px captions, controls 44px under a
  coarse pointer. Standard and Large text both work: sizes come from the density tokens.
- **AA contrast everywhere,** including text over film (scrim measured against the lightest
  frame) and the grey "unlit" words in the Why section (the unlit grey must itself pass 4.5:1,
  so the effect is ink versus grey, never visible versus invisible).
- **Reduced motion honoured** as in section 9; nothing is hidden behind an animation; no pinning,
  no scroll snapping on the page axis.
- **Nothing swipe-only or drag-only:** every row has Previous and Next buttons, a count and
  arrow keys (WCAG 2.5.7). Sticky chapter lists are real links.
- **Keyboard and screen reader:** one `h1`, a heading per section, the swipe rows are lists, the
  device frame is a labelled figure whose screens are described in text, decorative film is
  `aria-hidden` with a text equivalent in the section.
- **Video:** muted, a visible Pause, no flashing, captions not needed for silent loops; the hero
  film has no speech.
- **"Team sign in" in the top corner at every width,** never hidden; signed-in people see "Back to
  the hub".
- **Public-safe repo:** placeholder names only in fixtures and previews; no emails, phones or
  away dates; no children's full names anywhere; coordinators by first name only where they
  already appear.
- **Media:** only library items that are public ready (release ticked, approver recorded, no
  under-18 hold); a slot with no ready picture draws `PhotoPlaceholder`'s panel, never "photo to
  come"; captions never name a person; the job photos are never captioned as the team at work.
- **Hub previews** are built from a placeholder fixture and never read D1, the rota or a session.
- **Blocks stay plain data;** inline copy only through `InlineText`, never `{@html}`; safe links
  only; live values as tokens; every new block has a registry entry and a test.
- **GSAP stays public-only** through `loadMotion()`; the signed-in areas never import it.
- **The form** keeps its trap field, its per-sender and per-day limits and its background
  email; public requests never write to D1 before the server action has checked them.
- **No AI-slop:** no emoji as icons, no sparkles, no glow blobs, no shimmer, no generic centred
  hero. No em-dashes in copy.
- **No clone:** every section mixes at least two references and uses our own type, colour and
  words.
- Checked at 320 to 400px (no sideways scroll), 1024, 1440 and 1920; both themes; Standard and
  Large text; with scripts off.

## 13. Build order

Stages are file-disjoint after stage 1, so stages 2 to 8 can run in parallel sessions. Effort is
hands-on plus agent time, as a rough guide. Total: about 11 to 13 working days.

| #   | Stage                                                                                                                                        | Files it owns                                                                                                                                                                | Effort   | Verified by                                                                                                                                                    |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Schema and tokens.** Every new type, variant and field; registry entries; the `--pub-*` aliases; the public type scale; DESIGN.md sections | `src/lib/blocks/types.ts`, `registry.ts`, `edit.ts`, `tokens.ts`, `blocks.spec.ts`, the public part of `src/app.css`, `docs/DESIGN.md`                                       | 1 day    | Unit tests (accepted and rejected cases per block), `npm run check`, `ui:budget`                                                                               |
| 2   | **Hero film**                                                                                                                                | `parts/HeroFilm.svelte`, a branch in `HeroBlock.svelte`                                                                                                                      | 1 day    | Screenshots at 5 widths, LCP measured on a throttled phone profile, reduced motion, scripts off                                                                |
| 3   | **Why (statement)**                                                                                                                          | `StatementBlock.svelte`, `src/lib/blocks/statement.ts` and its spec                                                                                                          | 0.5 day  | Contrast of the unlit grey measured; reduced motion shows all ink                                                                                              |
| 4   | **Jobs story**                                                                                                                               | `parts/JobCardsStory.svelte`, `src/lib/content/jobs.ts` (the `why` and `learn` words)                                                                                        | 2 days   | Keyboard through all six jobs; phone row has buttons and a count; 320px sweep                                                                                  |
| 5   | **Hub glimpse**                                                                                                                              | `HubPreviewBlock.svelte`, `components/public/DeviceFrame.svelte`, `components/public/preview/*`, `src/lib/content/preview-fixture.ts`                                        | 2.5 days | A test that the fixture holds only placeholder names and that the block imports no server module; both themes                                                  |
| 6   | **First Sunday, Team, Questions**                                                                                                            | `parts/StepsDay.svelte`, `VoicesBlock.svelte`                                                                                                                                | 1 day    | Hidden when empty; live times render from fixture data                                                                                                         |
| 7   | **Crestview strip and play-in-view video**                                                                                                   | `MomentsBlock.svelte` (the `strip` layout), `components/public/play-in-view.ts` and its spec                                                                                 | 1.5 days | Only one video playing (test); Save-Data and reduced motion show posters                                                                                       |
| 8   | **Join, roles line, shell**                                                                                                                  | `parts/TryFormClosing.svelte`, `TryForm.svelte` (two steps), `OpenRolesBlock.svelte` (the `line` variant), `site/Dock.svelte`, `site/Closing.svelte`, `hub.ts` (`dockItems`) | 1.5 days | The form's existing tests stay green; a local test submit in fixture mode; Dock marks one item                                                                 |
| 9   | **Home default and the editor's video picker**                                                                                               | `src/lib/content/pages/home.ts`, `pages.spec.ts`, `PageBlocks.svelte`, the editor's `VideoPicker.svelte` and `FieldForm.svelte`                                              | 1 day    | Every default validates and stays under half the `meta` cap; the editor opens, saves and previews home                                                         |
| 10  | **Inner pages**                                                                                                                              | `src/lib/content/pages/creative.ts`, `learn.ts`, `watch.ts`, `try.ts`, `parts/HeroPage.svelte`, the sign-in page's styles                                                    | 1.5 days | Screenshots of all five at both sizes; `/learn` under four phone screens before any switch is used                                                             |
| 11  | **Whole-site pass**                                                                                                                          | none of its own                                                                                                                                                              | 1 day    | All gates (`lint`, `check`, `test`, `build`, `ui:budget`), 320px reflow sweep on every public route, both themes, Large text, a real phone, Lighthouse on home |

**What can ship first:** stages 1, 2 and 8 together already change the first and last impression
(film hero, new type, the invitation as the closing screen) with no new media. Stages 3 to 7 then
land one at a time, each adding a section to the home default behind its own commit. Stage 10 can
wait until home has settled.

**Things to know before building.**

- This branch sits on the local `claude/wave-one` work, which is not live. The redesign should be
  built on top of whichever of the two goes live first (open decision 9).
- `ui:budget` has little headroom on style lines; stage 1 should agree a new baseline for the
  public side rather than let each stage fight it.
- The hub preview reuses signed-in components. If one of them pulls in page data or a store, the
  preview gets a small presentational copy instead; the console components are not changed for it.

## 14. Decisions (all decided 2026-11-30)

Every recommendation below was accepted on 2026-11-30 ("go with them"): the recommended option in
each item is the decision, and the alternatives are kept only as a record of what was weighed.

1. **Headline typeface.** Recommended: Figtree (the sans already loaded) for all public
   headlines, heavy and tight, with the serif kept for quotes and the verse. Alternatives: keep
   the serif headlines and only make them much larger; or sans on home and serif on inner pages.
2. **The hero.** Recommended: a calm film hero (film, one headline, one button) and retire the
   giant-letter zoom and the Skip pill. Alternatives: keep the zoom but shorten it; or keep
   today's hero and only change what follows.
3. **"How long to learn" per job.** The page needs a real, honest figure for each of the six
   jobs. Recommended: I draft them as "about N Sundays beside someone" and the coordinators
   correct the numbers before launch. Alternative: one team-wide line ("most people run a job
   themselves within two months") instead of per-job figures.
4. **The hub glimpse.** Recommended: the real hub components drawn inside a device frame from
   placeholder data. Alternatives: still screenshots of a placeholder account (less work, goes
   stale); or a short screen recording as a clip (smoothest, but another video to keep current).
5. **The team section.** Recommended: gather two or three short quotes with each person's
   agreement, signed by job and length of service, and take one team photo of adults with
   releases; keep the block hidden until then. Alternatives: first names on quotes; or drop the
   section and let the film strip carry the people.
6. **The Dock.** Recommended: Jobs, Path, Sunday, Join, Menu (the wordmark is Home), and Join
   filled once the hero has gone. Alternatives: keep Home and leave the path out of the Dock; or
   keep Join unfilled as decided on 2026-11-29.
7. **Job media.** Recommended: shoot six short loops of hands, desks and backs (no faces), which
   is the first public media of the booth itself. Alternative: keep the approved worship photos
   for the jobs and rely on the drawn panels where there is none.
8. **`/learn`.** Recommended: cut the visible page to one starter video per job with the rest
   behind a job switch. Alternative: leave it as it is and only restyle.
9. **Order of going live.** Recommended: the signed-in rebuild goes live first, then this is
   built on top of it and reviewed locally before any deploy. Alternative: build the public pages
   on `main` now so they can go live independently (the hub glimpse would then wait for the
   rebuild's components).
10. **Collapsing "Where we need people" into one line above the form.** Recommended: yes.
    Alternative: keep the card with its per-job chips.

## 15. Elevate pass (2026-11-30)

A last polish over the finished page, one reference pair per part. Patterns only: nothing of their text, images, fonts, colours or code was used.

- **Nav:** https://www.details.so/inspo/dobre-72a8f6 and https://www.details.so/inspo/apple-9f281c. A small bar that grows into the full menu panel instead of opening a separate screen.
- **Hero:** https://www.details.so/inspo/wearekaleida-amubtq and https://www.details.so/inspo/studioalphonse-cwnije. A film opening with one big headline and one action, calm type over moving picture.
- **Why:** https://www.details.so/inspo/primeasialeather-y6rrvl and https://www.details.so/inspo/nrg-c19f22. One sentence at a time over a dimmed full-bleed photo, ending with the next section rising over it.
- **Jobs:** https://www.details.so/inspo/jobyaviation-rl4al6 and https://www.details.so/inspo/mastercard-cyligq. One sticky stage with a column of thumbnails, the next opening into the big panel.
- **Path:** https://www.details.so/inspo/ponder-317708. A numbered list that drives one device frame as the page scrolls.
- **Strip:** https://www.details.so/inspo/meech213-100470. A row of slightly tilted, curved tiles in a sideways scroller.
- **Closing and footer:** https://www.details.so/inspo/chochoicreative-9434db and https://www.details.so/inspo/antimetal-3b5a52. One wide inset rounded panel for the invitation, then a quiet footer on the page colour with a faint oversized wordmark.

Built notes are in `docs/DESIGN.md` "Elevate pass (2026-11-30)". This plan's earlier lines about `FullMenu` and the navy footer describe the plan at the time, not the code now.

### Round two

Patterns only, no copying:

- First Sunday: https://www.details.so/inspo/trionn-3c815b
- Questions: https://www.details.so/vault/accordion
- Gallery captions: https://www.details.so/inspo/oliverbernotat-5d8e5d
- Cards: https://www.details.so/inspo/butter-e4fb2f
- Page transitions: https://www.details.so/vault/page-transition-08 and https://www.details.so/vault/page-transition-13
- Buttons: https://www.details.so/vault/button-05 and https://www.details.so/vault/button-01
- Headline reveal: https://www.details.so/vault/text-reveal-01
