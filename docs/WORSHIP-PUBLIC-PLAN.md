# Worship on the public site, and what the hub is called (plan)

Status: plan only, nothing built (2026-12-09). Nothing here is a decision yet: the open questions
at the end are Nathan's and Leslie's. Every line of page wording below is a **guess for Leslie to
check**, written from the shape of the orders of worship, not from anything Leslie has told us.

Related: the band rota build (`docs/REFERENCE.md` "Worship band rota", hub setting `bandRota`,
tables `band_*`) is a separate session. Its later step 6 adds "Sing" and "Play an instrument" to
the Try form and a band enquiries board. This plan leans on that and does not edit those files.

## 1. What this adds

A public page that invites people to sing or play with the worship band, or to join a choir, with
Leslie (Worship Director) as the contact. It sits beside `/creative` and follows the same rules
(CLAUDE.md "Public pages are one landing page" and "Public pages from blocks"). Enquiries from it
go to the **worship leaders only**, never the AV leaders.

### 1.1 Where it lives

`/worship` is the signed-in worship workspace, so it is taken. Options considered:

| Option         | Verdict                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `/sing`        | Leaves out instrumentalists.                                                                                                    |
| `/band`        | Leaves out the choir.                                                                                                           |
| Blocks on home | Home is the Media pitch and already carries Jobs, Path, Sunday, Join; a second team there breaks "one lead element per screen". |
| **`/music`**   | **Recommended.** Plain word, covers singers, players and a choir.                                                               |

So: page slug `music`, path `/music`, Menu label "Worship music" (blurb "Sing or play on Sunday").
`/sing`, `/band` and `/choir` become 308s in `src/lib/content/moved.ts` (query kept), so a flyer
that says any of them lands in the right place. If Leslie prefers other words, only the label and
the aliases change.

Registering a public page touches the same places `/creative` does (each found by grep for
`'/creative'`): `PAGE_SLUGS`, `PAGE_INFO` and the builders map in `src/lib/content/pages/index.ts`,
a new `pages/music.ts`, `pageDocks` and `morePages` in `src/lib/content/hub.ts`, the sitemap list
(`src/routes/sitemap.xml/+server.ts`), the analytics path list (`src/lib/server/web-analytics.ts`),
`TopLine`, `Dock`, `PublicShell`, `TryDialog` and `site/helpers.ts` where they special-case a page,
a route folder `src/routes/(public)/music/` (copy of `creative`'s two files), and a share card
(1.5). The page is a stored `documents` page like the others, so Nathan or a leader edits it at
`/admin/pages/music` and publishing follows the existing `pages.publish` rules. A spec in
`pages.spec.ts` and `hub.spec.ts` covers the default blocks and the Dock ids.

### 1.2 Blocks (all existing types, no new block type)

| Id        | Type and variant                                                               | Purpose                                                                                                                   |
| --------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `top`     | `hero`, variant `page` (a plain header; no film until approved footage exists) | One lead: "Come and sing or play with us" and one button, "Say hello", to the form.                                       |
| `ways`    | `perks` (first card is the big one) or `steps` variant `facts`                 | The three ways in: Choir, Sing in the band, Play in the band.                                                             |
| `sundays` | `steps` variant `day`                                                          | What a Sunday looks like for the team (arrive, run through, serve, done).                                                 |
| `first`   | `steps` variant `process`                                                      | From first rehearsal to the rota (reuses the Creative "How" shape).                                                       |
| `year`    | `moments` layout `strip`                                                       | A year of worship pictures, only when approved pictures exist; otherwise omitted by the loader, never a placeholder wall. |
| `faq`     | `steps` variant `faq`, `faces: 'worshipLeads'`                                 | Questions, then Leslie's face and role under the note (needs a small `faces` option, 1.4).                                |
| `join`    | `tryForm`, variant `closing`                                                   | The same closing band as every public page.                                                                               |

Why no new type: the Creative page proves `hero`, `steps`, `moments`, `faq` and `tryForm` carry a
team page. `jobCards` is deliberately **not** used: it is keyed to AV job keys (`jobsByTeam` in
`hub.ts`, plus photos, colours and wording documents per job). Giving Sing, Play and Choir job
keys would pull them into This Sunday, training paths, the rota and colour tokens, which the band
rota session owns. If a later pass wants job cards, it adds the keys then.

### 1.3 Dock and Menu

Dock for `/music`: Ways, Sunday, How, Join (icons from the existing set: `layers`, `calendar`,
`route`, `plus`), `sections: ['ways','sundays','first','year','faq','join']`, owner map giving
`year` to Sunday and `faq` to Join, exactly as `/creative` does. Every renderer already puts
`id={block.id}` on its root. The Menu gets the new page row. Home's Menu and `Closing` footer do
not repeat it. The home page gets one quiet line in its "Join" block pointing to `/music` ("Play
or sing instead?"), not a second lead.

### 1.4 The Try form, and who is told

The band rota session plans "Sing" and "Play an instrument" choices in `TryForm` (`content/hub.ts`
jobs, `ENQUIRY_JOBS` in `src/lib/server/enquiries.ts`) routed to worship leaders. This plan asks
that session to add a third, **"Choir"**, in the same step, and to confirm three things the public
page depends on:

1. Enquiry keys: suggest `sing`, `play` and `choir` (today the list is `any, sound, pp, stream,
cam, photo, video`). `job` stays the first pick for older readers, as now.
2. Routing: `enquiry-notify.ts` emails "the picked team's leads". Worship picks must resolve to
   `worship:lead` people, and a mixed pick (say Sound plus Sing) emails each team's leads about its
   own part only. Never the AV leaders for a worship-only pick. A spec for it.
3. Where the page links: `/try?job=sing`, `/try?job=play`, `/try?job=choir` open `TryDialog` with
   the box ticked, the same way `?job=sound` works. The page's own words say "Leslie" through a
   `{worshipLeads}` token (Hub settings `worshipLeads`, first names, default `['Leslie']` in
   `content/involved.ts`), so no name sits in copy. This mirrors `{creativeLeads}` and its
   `LeaderFaces`; a second `faces` value `worshipLeads` is the only code the page adds outside
   content. The thank-you in the dialog names Leslie when opened from `/music` or for a worship
   pick (as it names the Creative leads today).

Until the band session's step 6 lands, the `/music` page can ship with its form block set to the
existing "Not sure yet" pick and a line "Say Sing, Play or Choir in the question box", so the page
does not wait. That is a fallback; the proper choices are the plan.

### 1.5 Share card and search

One new card in `src/lib/share-cards.ts`: key `music`, eyebrow "Crestview worship", title "Sing or
play with us", line "The band and the choir", icon `mic` (exists), with a drawn fallback until a
picture is approved. Render with `node scripts/render-share-cards.mjs`; the spec checks the file
exists. Seo title "Worship music", description a single plain sentence. The page is
public, so it joins the sitemap and the public search palette entry list (`src/lib/search/palette.ts`).

## 2. Starting words (all guesses, for Leslie)

Rules for the words: first person plural for the team, plain and warm, no em-dashes, no song
titles or lyrics, no hymnal text, no names. Every item marked **(guess)** is something the plan
cannot know. In the hub these are `documents` page copy, edited at `/admin/pages/music`; the code
default is only the starting point.

What the guesses stand on, honestly:

- The two services and rooms come from the hub's own schedule words: Contemporary 9:00 in the
  Middle Sanctuary and Traditional 11:00 in the Main Sanctuary (hub `content/hub.ts`; since
  2026-11-29 the earlier service is the Contemporary). The AV Rota's `README` and Setup call the
  band's usual service the Contemporary and the organ and choir the Traditional.
- The shape of a Sunday comes from how the hub reads orders of worship (`src/lib/worship.ts`:
  headings such as Prelude, Anthem, with "who" labels like Chancel Choir, Choir + All, Piano,
  Organ, Loft). That tells us a choir (called the Chancel Choir in the Traditional order) and a
  band both exist; it does not tell us rehearsal nights, sizes or who may join.
- The AV checklist drafts mention piano mic and **choir monitors**, so a choir sings in the
  Traditional service (guess: the Chancel Choir). Nothing in the repos describes a band rehearsal.
- I read no real order of worship for this plan (they are private documents in `worship_docs`);
  everything about order content is from the code's own tests and headings.

### 2.1 Page words (draft)

**Hero**

- Title: Come and sing or play with us
- Lede: The worship team leads our singing on Sunday, and there is room for more voices and more
  instruments. If you sing in the car or play in your bedroom, we would love to hear from you.
  (guess)
- Button: Say hello. Second link: See how it works.

**Ways in** (three cards, `{worshipLeads}` in the lede)

- _Sing in the choir._ The choir sings in our 11:00 Traditional service in the Main Sanctuary and
  rehearses once a week. You do not need to read music. (guess: service; "rehearses weekly"; "no
  need to read music" only if Leslie agrees)
- _Sing with the band._ Lead vocals and harmonies in our 9:00 Contemporary service in the Middle
  Sanctuary. Tell us what you sing and we will find a spot. (guess)
- _Play with the band._ Guitar, keys, bass, drums, or something else. Tell us what you play and
  how long you have played, and we will talk it through. (guess; instruments unknown)

**A Sunday** (`day` variant, times are guesses)

- Early: come in, say hello, plug in or find your seat.
- Run-through: a short rehearsal in the room with the sound and screen team, so nothing is a
  surprise. (guess: some run-through before the service exists; time unknown)
- Serve: lead the singing for about thirty minutes of the service. (guess)
- After: put things away, a quick thank you, and you are free. (guess)

**How it works** (`process` variant)

1. Say hello. Tell us whether you sing or play, and what.
2. Come to a rehearsal and just sit in. Nobody asks you to perform. (guess; only if true)
3. Sit in on a Sunday, beside someone who knows the set.
4. Join the rota. You pick the Sundays you can do, and you will not be asked for every one.
   (guess; matches the band rota's "most a month" idea)
5. Use the hub: your rota, the songs for the week, and the team chat. (true once the band rota
   ships; do not publish before then)

**Questions** (faq)

- Who is it for? Anyone who loves to sing or play and wants to serve. Young and old. (guess)
- Do I need to audition? Say "no audition panel" **only if Leslie confirms**. A safe fallback line:
  "We will have a friendly chat and hear you sing or play, so we can find the right fit."
- Can I join under 18? "You are welcome. A parent signs off first." (copies Creative; confirm the
  worship rule with Leslie)
- How much time is it? "A rehearsal a week for the choir and for the band, plus Sunday. You pick
  the Sundays you can do." (guess)
- Do I need my own instrument? Open question; draft: "Tell us what you have. We will sort the
  rest." Do not state what the church supplies.
- Who do I talk to? "{worshipLeads} leads the worship team. Find them after a service, or ask in
  the form." (use neutral wording, or "Leslie, our Worship Director", and let Leslie fix it)
- Will I get to choose the songs? Do not answer in drafts. Ask Leslie.

Never in this page: song titles or lyrics, anyone's full name, a phone number, an email,
any rehearsal address, a "no experience needed" claim for the band, or a number of members.

## 3. Renaming

The app presents itself as the Media Team in many places. Where the words now mean **both teams**
(a worship member signs in to the same app, gets the same emails, installs the same icon), they
should change. The list below comes from grepping `src` for "Media hub", "Media Team" and
"Crestview Media" (about 180 hits in 133 files, most of them not user-facing).

### 3.1 Recommendation

Call the app **"Crestview Teams hub"**, with "Teams" as the short name in tight places (icon label,
sidebar foot) and each team keeping its own name inside: "Media Team", "Worship team". Reasons:
it is true for both, it does not rank one team above the other (so Leslie's team is not a guest in
a Media app), and it keeps "hub", which volunteers already say. Alternative considered: keep
"Media hub" and put "Worship" beside it. It is cheaper and risks nothing, but a band singer signs
in to something that says "Media" in the corner every day. That is the case against it.

A middle path worth offering Nathan: **split the words by audience.** The public site keeps
"Crestview Media Team" on its Media pages and gets "Crestview worship" on `/music`; only the
signed-in hub, its emails and the install name change to "Teams hub". This is smaller and makes
sense because the two public pages recruit for different teams.

### 3.2 Every user-facing place (the change list)

Public side

- `TopLine` and `Closing` use `Logo` (the Media Team logo SVG, `src/lib/components/site/Logo.svelte`,
  `src/lib/assets/media-team-logo-ondark.svg`). Needs a team-neutral logo (church mark and
  "Teams") or the page-specific one; a design task, not a text swap.
- `Closing` statement line ("who the team is") and the Menu rows (`morePages` in `hub.ts`).
- `src/lib/components/Seo.svelte` `SITE = 'Crestview Media Team'` (the suffix on every page title).
- Share cards: `src/lib/share-cards.ts` (the `TEAM` and `COORD` eyebrows, "Crestview Media Team"
  titles at lines 65 to 105) and the PNGs under `static/share/`, redrawn by the render script.
- `static/og-image.png`, `static/offline.html`.
- Page copy in `content/pages/home.ts` (four hits), `try.ts`, the Try form (`TryForm.svelte`, two
  hits) and `TryDialog.svelte`; these are documents, so Leaders can edit them after a publish.
- Error pages (`ErrorBody.svelte`, three hits).
- `privacy.ts` (the built-in privacy words say "Media hub"; keep them true to what the hub stores).

Signed-in side

- `Sidebar.svelte` and `TopRail.svelte`: logo image, `alt="Crestview Media Team"` and
  `aria-label="Media Team, hub home"`.
- `HubError.svelte` (five hits), `PasskeyOffer.svelte`, `PasskeyRow.svelte`, `OrderSheet.svelte`,
  `TodoDesk.svelte`, `ProfileCards.svelte`, the social and gear components that say "Media" in
  prose, and `team.ts` (`'/my/requests'` "Ask the Media Team for work": this one stays, because
  it really means the Media team; check each hit as "both" or "Media only").
- Tours (`src/lib/tours/data`), glossary defaults and the capability words
  (`capability-words.ts`, `capabilities.ts`): wording only; raise a tour `version` if a page tour
  changes.
- `app.html`: `apple-mobile-web-app-title` "Media Team".

Emails and calendar

- `src/lib/server/email-kit.ts`: `TEAM_NAME = 'Crestview Media Team'` and
  `HUB_NAME = 'Crestview Media hub'` (the footer and header of every hub email), the dark logo
  embed, and `hub-mail.ts` subjects and bodies ("Sign in to the Crestview Media hub", six hits;
  the enquiry email's "for the Crestview Media ${team}", which already branches by team and gains
  a worship branch).
- The sender display name, `MAIL_FROM` ("Crestview Media" `<media@...>`), a Worker secret: see 3.3.
- `member-mail.ts`, `friday-mail.ts`, `go-links.ts`, `calendar-feed.ts` (`PRODID` and
  `SUMMARY:Crestview Media: ...`), `signin-code.ts`, `auth.ts`: strings only.
- Push (`src/lib/sw/push.ts`): the title word.

Docs and repo

- README (the public page of the repo), CLAUDE.md's first line, `docs/REFERENCE.md` headings and
  the `docs/SWITCH.md` and `docs/OWNERSHIP.md` names, and the repo name itself
  (`NateJ45/crestview-media-hub`). Do not rename the repo (3.3).

### 3.3 Risk notes

- **PWA name and icons.** `static/manifest.webmanifest` has `"name": "Crestview Media Team"` and
  `"short_name": "Media Team"`, plus shortcut names. An installed app keeps the name and icon it
  was installed with on many phones, so renaming is not retroactive: people keep a "Media Team"
  icon until they reinstall. Keep the manifest `id` and `start_url` unchanged so the install is
  treated as the same app (a changed `id` creates a second install on Chrome). The launch screen
  splash pictures in `static/splash` and `#launch` in `app.html` must change together, and
  `launch.spec.ts` checks the colours; if the icon art changes, regenerate every size. Apple
  caches the home-screen title from install time, so tell people the label may not update on its
  own. Test with `scripts/pwa-check.mjs` in a built app, not dev.
- **The address `media.crestviewchurch.com`: do not move it in this work.** It is the live origin
  for sign-in links, passkeys (a passkey is bound to its host), calendar feed tokens, signed
  `/go` and gallery links in emails already sent, Better Auth cookies, CSP, `PUBLIC_ORIGIN` and
  `EXTRA_ORIGINS` (`docs/DOMAIN.md` has the move steps). A new host would break every passkey and
  every link in a delivered email. Treat "a team-neutral address" as a separate, later decision
  with its own plan, and keep the old host answering with a redirect for a long time if it ever
  happens. The name can change without it.
- **The sender `media@crestviewchurch.com`.** Resend verified that domain's records on 2026-12-08
  and sign-in email already goes out from it. Changing the _display name_ ("Crestview Teams hub")
  is a one-line secret change and safe. Changing the _address_ means new SPF and DKIM records
  with the agency Josh deals with, a fresh deliverability warm-up, and replies to `media@`
  (which the vault flags as "where should replies go?") need a decision first. Recommendation:
  keep `media@` for now, change only the display name, and decide the address later. Per hub
  rules, never create or set a `MAIL_*` secret without Nathan.
- **Words that stay Media.** The AV and Creative jobs, the Media Team logo on the Media pages, the
  Media requests feature ("Ask the Media Team for work"), `/learn` (the AV job videos), and the
  Media enquiry email. A blanket find-and-replace would make these wrong.
- **Public repo hygiene.** The rename is a pure wording change: no new names of volunteers, only
  "Leslie" as a first name in copy (and that comes from Hub settings, not a constant).
- **Order of work.** Rename last. It is cosmetic and wide, and the band rota build is changing
  many of the same files; renaming first would conflict with it for no gain. Do the manifest,
  logo and email name in one PR with its own visual check (320px sweep, light and dark, Standard
  and Large text) and the privacy words re-read.

## 4. Pictures

Public pictures follow CLAUDE.md "Public pictures show a year, not one weekend", "Photos" and
"Media library": proper camera only (no phone pictures), library items only through
`media:<id>`, shown only when `isPublicReady` (release ticked, approver recorded, no under-18
hold), captions never name a person or a child's full name, and **Nathan checks every new batch**
for people who must not appear before it goes live. Nothing here uploads anything; until the
library has approved worship pictures the slots draw `PhotoPlaceholder`'s drawn panel (colour and
icon, no words). There are no "photo to come" captions.

Shots the page would want (a request list for the Creative team and Leslie, in the order the page
uses them):

1. **Hero:** a wide, warm shot of the band from the congregation's side during a Contemporary
   service, backs and instruments rather than faces if releases are not in hand.
2. **Hands:** a guitarist's, a keyboard player's and a drummer's hands, no faces needed.
3. **Voices:** singers from the side or back, mid-song, mouth shapes not required.
4. **The choir loft:** the choir in the Main Sanctuary, a wide shot from the back, robes and
   music folders, so no one is identifiable.
5. **A rehearsal:** the band or choir during a weeknight rehearsal, informal, casual clothes,
   which is the shot that tells a nervous newcomer what a first night feels like.
6. **Set-up:** cables, a monitor, the stage before anyone arrives (also usable for Media).
7. **The room:** the Middle Sanctuary and the Main Sanctuary empty, so a newcomer knows which door.
8. **A year strip:** eight to twelve frames across Advent, Lent, Easter and ordinary Sundays so the
   page shows the year, as the Creative page does.
9. **Leader face:** Leslie's headshot, already in the `leader-*` set if one exists; otherwise the
   face-size drawn panel (`LeaderFaces` does this already).
10. **Share card:** one of the above, picked after the batch is approved (`media` plus `fallback`
    in `ShareCard`).

Under-18s are the hard part for a music team: choir and band youth are likely. Use the existing
`isPublicReady` hold and the guardian rules unchanged, and do not caption by age or role. A short
clip (an instrument being tuned, a hymnal page turning) may be added later through `resolveVideo`,
never in a photo slot.

## 5. Design references

Searched the local UI catalogue (`G:\03 Projects\_UI-Reference`, `data/designs.jsonl` and
`apps.jsonl`): it holds product and app designs and has no church or choir recruiting pages (one
hit for "church" or "choir" in the whole file, not relevant). Searched Mobbin's sections for
join-the-team and volunteer sign-up layouts: again no worship or choir sites. Details was not
queried; the page leans on the hub's own `/creative` page, which is already the studio's approved
shape for a team page. Picks to borrow, patterns only, never a copy:

- **Figma, "Want to get involved?"** (a calm band with one short sentence and one button): the
  shape for the hero's single button and the `cta` rhythm. Mobbin section
  `74941c96-6f81-43e4-aafd-cbfd6fd0a647`.
- **Runway, "Join our roster of creatives"**: a heading with one plain paragraph beside a spare
  form, nothing that pushes a deadline. Mobbin section `da679b05-a3c1-497f-b786-8b4a49922cf5`.
- **Tidal, "Get involved and stay connected"**: a music brand's way of saying "join" without
  hype; take the quiet copy, not the colour. Mobbin section `8f941023-2c6d-449f-9d50-faa286102ff0`.

Honest limit: these are all product sites. A real check against two or three church worship-team
pages (for tone and what rehearsal details they show) is worth ten minutes in Nathan's Chrome
before Leslie reviews the words; I could not do that from here.

## 6. Build order, when approved

1. After the band rota's step 6 has landed: confirm the three Try choices and their routing (1.4).
2. `pages/music.ts`, the route, `hub.ts` entries, sitemap, analytics, `moved.ts` aliases, share card
   draft, specs. The loader shows the code default as soon as the page exists, so ship the route
   dark: leave it out of the Menu, sitemap and Dock links until Leslie has checked the words, then
   switch those on in one small change.
3. `worshipLeads` setting and `faces` value; `{worshipLeads}` token.
4. Leslie reviews the words at `/admin/pages/music` (draft and publish are separate steps).
5. Pictures through the media library, Nathan's batch check, then the share card and year strip.
6. The rename (3), in its own PR, last.

Docs to update in the same pieces of work: `docs/REFERENCE.md` (a "Worship music page" section),
`docs/DESIGN.md` ("Public shell" shape list and the Dock list), `docs/CONTENT-PLAN.md` if the page
registry changes, `docs/SWITCH.md` if a switch is added, README's "What it does" with one line, and
CLAUDE.md's "Public pages are one landing page" bullet (add `/music` to the list).

## 7. Open questions

For **Leslie** (the words are all guesses until Leslie answers):

1. Which services and rooms do the band and the choir actually serve, and does the choir sing
   every Sunday?
2. Rehearsal day, time and place for each, and how long a Sunday call is.
3. Is there an audition or a "come and sit in" first? Can we say "no audition panel"?
4. Who may join: ages, experience, do singers need to read music, does the choir take new
   members at any time of year?
5. Instruments the band needs most; whether the church supplies any.
6. Is the title "Worship Director" right in public, and is she happy to be the named contact and
   to have a photo on the page?
7. Is "choir" the right word, or "Chancel Choir" for the Traditional service only?

For **Nathan**:

1. `/music` as the path, "Worship music" as the label? (or `/sing`, `/band`)
2. Rename: one app name for both teams ("Crestview Teams hub"), keep "Media hub", or the middle
   path (public pages keep their own team names, only the signed-in hub and emails change)?
3. Keep the `media.crestviewchurch.com` address and `media@` sender for now? (recommended)
4. Should the home page carry one line pointing to `/music`, or leave home purely Media?
5. Who takes the worship photos, and who checks them for people who must not appear?

Not for this plan: moving the address, a new logo (needs its own design pass), or building
the band rota itself.
