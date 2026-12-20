# The switch: the hub becomes the front door

**2026-12-02, Nathan: "turn it all on".** Hub forms are on (`FORMS_IN_APP` and `SITE_FORMS`; tried
first with `SITE_FORMS_TEST`, a test problem report reached Nathan only, then the test switch was
removed). The short emails are on: the Sheet's Script property `SLIM_EMAILS` = `on` makes the
Wednesday email and the Friday reminders hub-built, one per person, with the old emails as the
fallback for anyone the hub does not build (rota commit `28e986c`, web app version 6). Way back:
delete `SLIM_EMAILS`. The monthly update is sent by the hub since 2026-12-09 under `MAIL_FRIDAY`
(docs/REFERENCE.md "Monthly update from the hub"); leaders switch it off on its email page.

Written 2026-11-21. Everything below is built and waiting. Nothing here has been turned on
for volunteers: today they get the same emails, forms and calendar invites as before. Each
step is turned on by a person, on purpose, in the order below, and each has a way back.

The idea: the emails get short and send people into the hub (one tap to say "I'll be
there", one tap to open the checklist), the Google Forms are replaced by hub screens one at
a time, and the Sheet keeps running the rota behind it. The longer plan for the hub owning
the rota itself is `docs/ROTA-MASTER-PLAN.md`; who owns which account is `docs/OWNERSHIP.md`.

Leaders can also turn a switched-on email off, or move its day and time, at `/admin/emails` (docs/REFERENCE.md "Email controls"). The Worker secret stays the master off.

## Retired on 2026-12-09

The Google Sheet and its Apps Script are retired ("no fallbacks, nothing"). The hub has been the rota master since 2026-12-08, and nothing fetches the Sheet or calls the script now. These switches are gone and read by nothing; delete any that are still set:

| Retired                                                                                  | What it was                                                                                                                                                   |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SHEET_URL`, `SHEET_PULL`                                                                | Where the hub fetched the Sheet's snapshot, and the way back to it                                                                                            |
| `AV_IN_HUB`, `CREATIVE_IN_HUB` (hub secrets and the script properties of the same names) | Made the hub the rota master                                                                                                                                  |
| `MAIL_RELAY`, `MAIL_SIGNIN`, `MAIL_ENQUIRY`                                              | The script's mail relay, and the sign-in and enquiry email switches (they now always send when a sender exists)                                               |
| `SHEET_SECRET` (hub secret)                                                              | Signed the script's worship import, `POST /api/worship-docs` (route removed 2026-12-09; orders now come by Resend inbound or "Add a file"; delete the secret) |
| `AWAY_HUB`                                                                               | Made away dates hub first (now always: the hub saves first, then `callAction`)                                                                                |
| `SITE_FORMS`, `SITE_FORMS_TEST`, `SLIM_EMAILS`, `SITE_TEAM_MAIL`                         | The script's own switches                                                                                                                                     |

Nothing else in this file can be turned back to the Sheet: steps below that mention script triggers, `clasp push`, Apps Script properties or "the way back" to the script are history. A lost database comes back from a backup (docs/BACKUPS.md).

## Switch inventory (2026-12-09, "get everything on the hub switched on")

Read live that day from `wrangler secret list` and the D1 settings tables; individual sections below may still carry older "off" wording, this table wins. `AV_IN_HUB`, `CREATIVE_IN_HUB` and `AWAY_HUB` were on that day and are now retired ("Retired on 2026-12-09" above).

| State                                   | Switches                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **On**                                  | Worker secrets: `ARRIVALS`, `FORMS_IN_APP`, `LINK_SECRET`, `WEB_ANALYTICS`, `BIBLE_API_KEY`, `GIPHY_API_KEY`, `REALTIME_SFU_*`, `VAPID_*`, `TURNSTILE_*`, `WEATHER_LAT`/`WEATHER_LON`, `RESEND_INBOUND_*` with `WORSHIP_INBOUND_FROM`, every mail kind (`MAIL_SIGNIN`, `MAIL_ENQUIRY`, `MAIL_COVER`, `MAIL_ROTA`, `MAIL_FRIDAY`, `MAIL_SPECIAL`, `MAIL_WEEK`, `MAIL_DATES`, `MAIL_POSTER`, `MAIL_LEADERS`, `MAIL_AWAY`, `MAIL_ALERTS`, `MAIL_YEAR`, `MAIL_DIGEST`, `MAIL_NEWS`, `MAIL_ACADEMY`, `MAIL_MEETINGS`, `MAIL_GEAR`, `MAIL_SHOOTS`, `MAIL_EVENTS`, `MAIL_WELCOME`) and `CREATIVE_EMAILS`. `MAIL_TEST_TO` is not set (test mode over). Hub settings: `teamFocus`, `coverCascade`, `teamChat`, `chatDirect`, `chatHubRooms`, `chatVoice`, `gifSearch`, `subsplashFeed` (inert until its keys exist). Outside services: all nine. Push: on for everyone. Worship AI reader, Speak a search: on. Email controls: shoot-week and First Sunday on. |
| **Held, approved by Nathan 2026-12-09** | `chatMinors`: Nathan turned it on himself the same day. `youthAccount`, `chatAi`, the search AI switches (`ai.ocr`, `ai.meaning`, `ai.ask`) and `worship.ai` were already on and he said to keep them on; spend limits stay at their defaults. Still off: live captions (no `caption_settings` row; an admin presses "Switch on" at `/my/captions`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Needs a key or a person**             | Planning Center (`PCO_APP_ID`, `PCO_SECRET`, then the card on `/admin/worship`); Subsplash credentials and the reader (`SUBSPLASH_*`); YouTube stream numbers (`YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID`; the `youtubeEvents` line is on but quiet); booth links (`BRIDGE_SECRET` on the sidecar and the bridge on the booth PC); stage message needs the booth PC's `allowStageMessage`; optional `VAPID_SUBJECT`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Shelved on purpose**                  | Live run, problem report, recap, crew rooms (Nathan, 2026-12-06).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## Already live (no switch)

| What                                                                                                                                                       | Where                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| "I'll be there" and "Change answer" on My Sundays; who has confirmed on `/admin` and in Schedule                                                           | `confirmations` table, `src/lib/server/confirmations.ts`  |
| Daily counts and the coordinators' Report page with a print version and CSV                                                                                | `daily_stats`, `src/lib/server/stats.ts`, `/admin/report` |
| One `PUBLIC_ORIGIN` setting, share tags, home-screen icons                                                                                                 | `docs/DOMAIN.md`                                          |
| Previews of the short emails, with real rota data, for coordinators                                                                                        | `/admin/emails` (nothing is sent from it)                 |
| Checklists edited and published in the hub; volunteers' checklists read the published version                                                              | `/admin/checklists`, `src/lib/server/checklist-docs.ts`   |
| Team news on My Sundays and `/my/news`, posted by coordinators and editors (emailed and pushed only when a leader ticks "Email and push this to the team") | `/admin/news`, `src/lib/server/announcements.ts`          |
| The short emails' words (subject, opening, closing) edited in the hub, with live previews                                                                  | `/admin/emails/<kind>`, `src/lib/email-templates.ts`      |

**The Sheet's Checklists tab is now a copy** (2026-11-22). Once a checklist is published in the
hub, the hub never reads that Sheet row again, and nothing writes hub edits back to the Sheet.
The Friday reminder email still lists the steps from the Checklists tab, so until step 3 the
email can show older steps than the hub. Nothing in the script has changed. When the short
emails go on (step 3), they carry a `/go/checklist` link that opens the hub's published steps
instead of listing them, and the Checklists tab can then be left alone or hidden. Until then,
coordinators who change a checklist in the hub can copy the change into the tab by hand if they
want the Friday email to match.

**Asking someone to cover lives in the hub only** (2026-11-22, docs/REFERENCE.md "Finding cover"). A
coordinator's "Ask Jordan" on `/admin` shows on Jordan's My Sundays with Yes and No; nobody is
emailed or texted, so it only reaches people who open the hub. When the short emails go on
(step 3), the Wednesday email would carry it like this, built dormant first and tried on the
maintainer only:

- The hub's link builder (`linksFor`) gains a kind `cover` (a signed, expiring, one-action token for one
  `slot_requests` row), and `/go/cover/<token>` shows the ask with "Yes, I can" and "No, not
  this time". Like `cant`, nothing acts on a GET; the buttons POST and call the same
  `answerRequest`, so the `expected ''` refusal and the 48-hour expiry hold.
- The hub's link builder returns open asks with each person's links, and the Wednesday email
  adds one line above the rota: "Josh asked if you can do Sound, Traditional on Sunday,
  December 6", with the Yes button as the email's one primary button that week.
- Nothing new in the Sheet writes: a yes still goes through `setSlot`.
- No text messages: the hub has no texting service, and none is planned.

## AV rota in the hub (retired switch, master since 2026-12-08)

`AV_IN_HUB` is retired (2026-12-09): the hub is the master with no switch and no way back to the Sheet. What it does: docs/REFERENCE.md "AV rota in the hub" and "Rota sync".

## The switches

The hub's `/admin/switches` (admins) shows a "Switching it on" card for phone notifications only (the forms and short emails cards went on 2026-12-09: both are on and their open steps were the retired Sheet script's): these steps in short, each with a link to its screen. The cards switch nothing; "Not now" puts one away for that person.

| Switch          | Kind                              | Today         | When on                                                                               |
| --------------- | --------------------------------- | ------------- | ------------------------------------------------------------------------------------- |
| `LINK_SECRET`   | Hub Worker secret                 | set           | `/go/<confirm\|cant\|checklist\|sunday>/<token>` links work. Nobody has been sent one |
| `FORMS_IN_APP`  | Hub Worker secret, `on` or absent | on 2026-12-02 | `/my/check-in`, `/my/training`, `/my/problem` exist and the hub links to them         |
| `EXTRA_ORIGINS` | Hub `vars`                        | empty         | Keeps the old address trusted during a domain move                                    |

The form switch is `FORMS_IN_APP` alone since 2026-12-09 (the Sheet's `SITE_FORMS` is retired). Off, the hub page says the feature is not switched on yet.

## "I'm here": booth check-in (`ARRIVALS` on since 2026-12-03)

One switch, `ARRIVALS`, a Hub Worker secret that is either exactly `on` or absent (read by `arrivalsOn`, `src/lib/arrivals.ts`; not in `wrangler.jsonc`, like `FORMS_IN_APP`). Absent: no button on My Sundays or This Sunday, no "Here at the booth" card for coordinators, and `/my/here` and `/admin/setup/booth-code` are a plain 404.

To turn it on: apply migration `0105`, then `wrangler secret put ARRIVALS` and enter `on`. Print the code from `/admin/switches` ("Booth check-in code") and put it up in the booth. Nothing else is needed: the Sheet is never written and nobody is emailed. Way back: delete the secret; the `arrivals` rows stay, unseen.

## Web analytics (`WEB_ANALYTICS`, built 2026-12-03, off)

One switch, `WEB_ANALYTICS`, a Hub Worker secret that is either exactly `on` or absent (read by `analyticsOn`, `src/lib/server/web-analytics.ts`; not in `wrangler.jsonc`). Absent: no beacon anywhere. On: the Cloudflare Web Analytics beacon on the five public pages and `/privacy` only (docs/REFERENCE.md "Web analytics"); numbers in the Cloudflare dashboard, Analytics, Web analytics.

Order, because the published privacy page must say so first:

1. On `/admin/content/privacy` the working copy needs the analytics wording (the built-in words have it since PR 317: "No adverts, and nothing that follows you from one website to another." and, under "Where it is kept", "On the public pages (not once you sign in), Cloudflare Web Analytics counts page views and how quickly pages load. It sets no cookies and does not record who you are."). A person publishes it.
2. `wrangler secret put WEB_ANALYTICS` and enter `on`. No deploy needed.
3. Check: home's page source has `static.cloudflareinsights.com/beacon.min.js`; `/my` does not.

Way back: delete the secret (`wrangler secret delete WEB_ANALYTICS`), then put the privacy wording back if it should no longer mention analytics.

## Hub mail (`MAIL_*`, sign-in and enquiry emails always on when a sender exists)

**Since 2026-12-09 the script is retired**: the hub is the only sender and there is one transport, Resend's API (`MAIL_API_KEY` plus `MAIL_FROM`). Sign-in and enquiry emails have no switch and always go when a sender exists; with no sender nothing is sent. `MAIL_SIGNIN`, `MAIL_ENQUIRY` and `MAIL_RELAY` are retired. Leader alerts need `MAIL_ALERTS` = `on` and a sender. docs/REFERENCE.md "Hub mail".

Setting up the sender (done 2026-12-08: the Resend domain is verified, with a DKIM TXT and the `send` and `rsend` CNAMEs):

1. **Account (Nathan).** The mail service account (Resend, free plan) under a church-held login, with the sending domain added. Never paste the key into chat.
2. **DNS (the agency).** The DKIM TXT record, and the SPF TXT plus the MX record on the `send` subdomain. Wait until Resend says the domain is Verified.
3. **Key.** An API key with sending access to that domain only, straight in: `npx wrangler secret put MAIL_API_KEY`, then `npx wrangler secret put MAIL_FROM` with `Crestview Media <address on that domain>`. Keep the key in the password manager and write who owns the account in docs/OWNERSHIP.md.
4. **Test on yourself.** `npx wrangler secret put MAIL_TEST_TO` with your own address, sign in (sign-in ignores test mode) and send yourself a test "Try a Sunday" from a phone: one `[TEST]` email per lead it would have gone to. Check the Worker log shows no address.
5. **On for everyone.** `npx wrangler secret delete MAIL_TEST_TO`.

Way back for a bad sender: delete `MAIL_API_KEY`; nothing is sent and sign-in codes then print only in the dev log, so fix it quickly.

## Order of service and music emails (`MAIL_ORDER`, on since 2026-12-19)

`MAIL_ORDER` set to exactly `on` (a Worker secret) lets two emails be switched on, and sends neither by itself. Each then needs its own switch on Emails, off until it is turned on: "Order of service" and "Music for a service". All three have been on since 2026-12-19, so Send and "Send the music" email real people. An email goes only when a worship leader presses Send and confirms who gets it. Try it with `MAIL_TEST_TO` first. Way back: the leaders' switch, or delete `MAIL_ORDER`; a press still waiting is stopped for good.

## Creative emails (`CREATIVE_EMAILS`, built 2026-12-06, off)

The Creative week email (every Wednesday) and Creative leader alerts (docs/REFERENCE.md "Creative emails"). Needs a sender first ("Hub mail" above).

1. Check `/admin/emails?view=creative`.
2. Set `MAIL_TEST_TO` to your own address, then `npx wrangler secret put CREATIVE_EMAILS` and enter `on`. Everything arrives tagged `[TEST]`. A test send counts as sent, so that week's shoot email does not go again once test mode is off: switch test mode off before the Wednesday you want it to reach people. `MAIL_TEST_TO` also redirects enquiry emails the hub sends (never sign-in).
3. `npx wrangler secret delete MAIL_TEST_TO`.

## Worship band rota (hub setting `bandRota`, built 2026-12-09, off)

This switch is for the band rota only. The public `/worship` page, the band and choir choices on the Try form and the band sign-up board are always on (Nathan, 2026-12-09) and never depend on it.

Turns on the band's side of the hub (docs/REFERENCE.md "Worship band rota"): the leaders' Band desk under Schedule (Schedule, People, Setup), the "Band" place in the Worship workspace (My Sundays, Band rota, Setlists, AV crew, Me), the band tours, learning path and help cards, and the band's songs on This Sunday. Off, every band page is a 404 and nothing shows anywhere. It sends no email by itself ("Worship band emails" below is its own switch).

1. In Hub settings, check `bandRota` is off, then get ready before turning it on: Leslie opens Rota setup and checks the Worship jobs and the Worship team numbers on each service (Contemporary first).
2. Leslie adds the band on Band, People ("Add someone from the Roster", or "Add someone new"), and says what each person plays or sings.
3. Turn `bandRota` on in Hub settings. Leslie opens Band, Schedule (this makes the next Sundays) and fills the next few Sundays, then adds songs on Setlists.
4. Tell the band to open Band in the Worship workspace. Each page has a short tour offered under "Tours and help".

Way back: turn `bandRota` off in Hub settings. Nothing is deleted; the band's data stays and comes back when it is turned on again. `BAND_EMAILS` (below) is Nathan's secret and stays his.

## Worship band emails (`BAND_EMAILS`, built 2026-12-09, off)

The band week email, the Friday reminder for an unanswered seat (with a phone notice when push is on) and worship leader alerts (docs/REFERENCE.md "Worship band rota", "Band emails and phone notices"). Needs a sender first ("Hub mail" above), and the hub setting `bandRota` on in Hub settings. Both must be on: either one off sends and writes nothing.

1. Check the emails at `/admin/emails` ("Worship band week", "Worship band Friday reminder", "Worship band leader alert", "Worship band welcome", "Worship band month") and send yourself a test of each. They all go out as "Crestview Worship". Worship leads and band people who are not on the Roster are emailed at their own sign-in address once they have signed in; the first run notes the current band as already welcomed, so only people added later get the welcome.
2. Set `MAIL_TEST_TO` to your own address, then `npx wrangler secret put BAND_EMAILS` and enter `on`. Everything arrives tagged `[TEST]`. A test send counts as sent for that week, so switch test mode off before the Wednesday you want it to reach people. The first run marks anything already waiting for the leaders as seen, so old declines are never sent.
3. `npx wrangler secret delete MAIL_TEST_TO`.

The choir emails ride on the same two switches (no new secret): "Choir welcome", "Choir this Sunday" (Thursday from 9) and "Choir month" (the 1st from 9), sent as "Crestview Worship" to the people on the choir list (`/my/team/people?team=worship&view=choir`, kept by worship leads). Send yourself a test of each at `/admin/emails` first. People already on the list when the first run happens are noted as welcomed. They are emails only, never a phone notice. People stop them with the stop link ("Choir" in My settings for anyone on the Roster).

Since 2026-12-19 two more ride on the same switches: "Can you cover a band seat?" and "Can you sing that Sunday?", one email to a person somebody suggested when they said "I can't" (docs/REFERENCE.md "Asking the person suggested"). Each has its own switch at `/admin/emails`. The AV rota's, "Can you cover an AV job?" (`av-cover`), rides on `MAIL_COVER`.

Way back: `npx wrangler secret delete BAND_EMAILS` (or leave `bandRota` off). People can stop their own with "Worship band" in My settings.

## Rota change and cover emails (`MAIL_ROTA`, `MAIL_COVER`, built 2026-12-08, off)

The script sends neither of these, so there is no trigger to remove. Needs the mail service, and `LINK_SECRET` for the cover buttons.

1. `npx wrangler secret put MAIL_TEST_TO` (your own address), then `npx wrangler secret put MAIL_COVER` and `MAIL_ROTA`, each `on`. Change one job on a far Sunday and wait about 20 minutes.
2. `npx wrangler secret delete MAIL_TEST_TO`.

Way back: `npx wrangler secret delete` the switch.

## Wednesday and special-service emails (`MAIL_WEEK`, `MAIL_SPECIAL`, built 2026-12-08, off)

**Never both.** The hub cannot see the script's triggers, so each switch goes on only after its trigger is deleted (Apps Script, Triggers). Before `MAIL_WEEK`, the script push for contract 1.17 must be live (the hub then follows Roster D "Gets rota").

1. Test: set `MAIL_TEST_TO` to your own address and the switch to `on`, on a Wednesday (or two days before a special service). Real sends are claimed apart from test ones.
2. Delete the trigger: `sendWeeklyEmail` for `MAIL_WEEK`, `sendSpecialReminders` for `MAIL_SPECIAL`.
3. `npx wrangler secret delete MAIL_TEST_TO`.

Way back: delete the switch and recreate the trigger (Wednesday 9 am; daily 9 am).

The Friday standby and learning notes come with `MAIL_FRIDAY` below.

## News, learning, meetings and Monday summary (`MAIL_DIGEST`, `MAIL_NEWS`, `MAIL_ACADEMY`, `MAIL_MEETINGS`, built 2026-12-08, off)

New emails, so there is no script trigger to remove. Set `MAIL_DIGEST` first (weekly lines wait for it), then each of the others when wanted. **Team news needs no secret** (2026-12-08): a leader's tick on the post is the switch, and it goes out as soon as the mail service is configured; `MAIL_NEWS` set to exactly `off` is the master off, and `MAIL_NEWS` = `on` changes nothing. Test with `MAIL_TEST_TO` set to your own address. Way back: delete the secret.

## Gear, shoots, events and welcome (`MAIL_GEAR`, `MAIL_SHOOTS`, `MAIL_EVENTS`, `MAIL_WELCOME`, built 2026-12-08, off)

New emails: no script trigger to remove. Switch on one at a time. `MAIL_WELCOME`'s first run sends nothing (it notes who is already on a rota), so switch it on before adding the next person. Way back: delete the secret.

## Leaders' summary and dated emails (`MAIL_LEADERS`, `MAIL_DATES`, `MAIL_POSTER`, `MAIL_AWAY`, `MAIL_YEAR`, built 2026-12-08, off)

**Never both.** Delete the script's trigger before each switch: `sendMyDates` (`MAIL_DATES`), `sendMonthlyPoster` (`MAIL_POSTER`), `sendAvailabilityRequest` (`MAIL_AWAY`), `sendThankYous` (`MAIL_YEAR`), `sendMonthlyDigest` (`MAIL_LEADERS`). Type Setup C12's extra addresses into `/admin/emails` ("Month summary: extra addresses") before switching `MAIL_LEADERS`. Test each with `MAIL_TEST_TO` on its day. Way back: delete the secret and recreate the trigger.

## Friday reminder from the hub (`MAIL_FRIDAY`, built 2026-12-06, off)

The hub sends the short Friday reminder itself (docs/REFERENCE.md "Friday reminder from the hub"). Needs the mail service ("Hub mail", steps 1 to 3) and `LINK_SECRET`.

**The hub cannot tell whether the script has stopped.** No contract action or snapshot field says so. With `MAIL_FRIDAY` on and the Apps Script trigger `sendFridayReminders` still there, everyone gets two emails. `SLIM_EMAILS` does not stop it (deleting that only brings back the long email).

**What stops with the trigger and has no hub copy** (decide before switching on):

- the "nothing is scheduled" and "some emails did not go" alerts to the leaders for Fridays. A send the mail service refuses is tried 3 times, 15 minutes apart, and then dropped.

Special-service reminders are another trigger (`sendSpecialReminders`) and stay.

1. Test: set `MAIL_TEST_TO` to your own address and `MAIL_FRIDAY` = `on`, on a Friday between 9 and 8. The script's own reminders still go as usual; the hub's arrive tagged `[TEST]`. A test does not use up the real send.
2. On a Saturday to Thursday, delete the trigger `sendFridayReminders` (Apps Script, Triggers), then `npx wrangler secret delete MAIL_TEST_TO`. Running `installTriggers` later puts the trigger back: delete it again.
3. On Friday check `/admin/emails?view=history` (people tried, emails sent).

Way back: `npx wrangler secret delete MAIL_FRIDAY`, then recreate the Friday 9 am trigger for `sendFridayReminders`.

## Moving the Sunday emails off the script: the ordered checklist (done; history)

The script and its triggers are retired, so any "delete the trigger" step below is moot. Only the switches matter now.

**Never both.** For each kind: delete the script trigger (Apps Script, Triggers), then run the command. Do them one at a time and check `/admin/emails?view=history` after the next send. Nothing that touches a Sunday email moves within three weeks of a special service.

**Done 2026-12-08.** The script (contract 1.17) is pushed, web app Version 22, and the hub reads "Gets rota". `MAIL_TEST_TO` is set. A sample of every email was sent to a leader in test mode; that checks the sender and the look, not what each switch picks up from live data. No kind switch has been on yet.

**Before the first real switch.** `MAIL_TEST_TO` must be gone (`npx wrangler secret delete MAIL_TEST_TO`), and no kind switch you have not gone live with may be set: removing test mode starts every switch that is on.

| Order | Delete this trigger                                | Then run                                                 |
| ----- | -------------------------------------------------- | -------------------------------------------------------- |
| 1     | none                                               | `npx wrangler secret put MAIL_ENQUIRY`                   |
| 2     | none                                               | `npx wrangler secret put MAIL_COVER`, then `MAIL_ROTA`   |
| 3     | `sendFridayReminders`                              | `npx wrangler secret put MAIL_FRIDAY`                    |
| 4     | `sendSpecialReminders`                             | `npx wrangler secret put MAIL_SPECIAL`                   |
| 5     | `sendWeeklyEmail`                                  | `npx wrangler secret put MAIL_WEEK`                      |
| 6     | `sendMyDates`, `sendMonthlyPoster`                 | `npx wrangler secret put MAIL_DATES`, then `MAIL_POSTER` |
| 7     | `sendMonthlyDigest` (type the C12 addresses first) | `npx wrangler secret put MAIL_LEADERS`                   |
| 8     | `sendAvailabilityRequest`                          | `npx wrangler secret put MAIL_AWAY`                      |
| 9     | none (the hub tells the script to stay quiet)      | `npx wrangler secret put MAIL_ALERTS`                    |
| 10    | `sendThankYous` (for December 2027)                | `npx wrangler secret put MAIL_YEAR`                      |

Enter `on` each time. Way back: delete the secret and recreate the trigger.

**Done 2026-12-08 (Nathan: "turn them all on").** `MAIL_TEST_TO` deleted. Rows 1 to 10 are live: their triggers (`sendWeeklyEmail`, `sendFridayReminders`, `sendSpecialReminders`, `sendMyDates`, `sendMonthlyPoster`, `sendAvailabilityRequest`, `sendThankYous`) are deleted and the switches are `on`. Also on, with no trigger to remove: `MAIL_DIGEST`, `MAIL_NEWS`, `MAIL_ACADEMY`, `MAIL_MEETINGS`, `MAIL_GEAR`, `MAIL_SHOOTS`, `MAIL_EVENTS`, `MAIL_WELCOME` and `CREATIVE_EMAILS`. Row 7 followed the same day: Setup C12 was empty (no extra addresses to type), so `sendMonthlyDigest` is deleted and `MAIL_LEADERS` is on. Every script email trigger is gone; the form, calendar, backup and housekeeping triggers stay.

## Still sent by the script

Nothing. The script's only remaining job is `worshipTick`, the Gmail import of the worship planner's files; it goes when the Resend inbound route is proven (docs/REFERENCE.md "Worship documents", "Resend inbound"). Its other emails (new volunteer, check-in request, housekeeping and error alerts) went with the Sheet.

## Away dates in the hub (retired switch, always on since 2026-12-09)

`AWAY_HUB` is retired: away dates are always hub first, with no way back. A save lands in `away_dates`, then `setAway` and `setMyWishes` go through `callAction` (the hub answers) and the answer is kept on the row. `/admin/away` and the nightly count in `away_checks` stay, to catch a second write that failed. If the Worker secret `AWAY_HUB` is still set, `npx wrangler secret delete AWAY_HUB` removes it; nothing reads it. docs/REFERENCE.md "Away dates in the hub" has what it does.

## Creative rota in the hub (retired switch, master since 2026-12-08)

`CREATIVE_IN_HUB` is retired (2026-12-09): the Creative rota is the hub's with no switch and no way back. What it does: docs/REFERENCE.md "Creative rota in the hub".

## NIV daily verse (`BIBLE_API_KEY`, built 2026-12-03, off)

One switch, `BIBLE_API_KEY`, a Hub Worker secret holding an API.Bible Starter key (free, non-commercial, 5,000 calls a month; the app on api.bible has the NIV added). Absent: no request to API.Bible is ever made and the daily verse shows the verse list as it is (the built-in BSB). docs/REFERENCE.md "Daily verse" has what it does.

To turn it on:

1. Check migration `0129` is applied on the live database (it goes live with the deploy).
2. Copy the key from the API.Bible dashboard and run `npx wrangler secret put BIBLE_API_KEY` in the hub repo, pasting it at the prompt (never into a file or a chat). No deploy is needed.
3. Wait for the top of the next hour (the pull fetches in its first five minutes), then open `/my`: the verse should read "..., NIV" with API.Bible's notice and "Text from API.Bible." under it.

The hub calls API.Bible about twice a week (one passage per new reference, kept 7 days), far under the plan. Each view of a fetched verse reports one anonymous count to API.Bible's FUMS (no person, random ids), which the plan requires.

Way back: `npx wrangler secret delete BIBLE_API_KEY`. The page goes back to the list's wording at once; cached rows stop being read and the pull removes them after 30 days (or run `DELETE FROM verse_cache`).

## Booth links (`BRIDGE_SECRET` plus a switch per link, built 2026-12-04, off)

docs/REFERENCE.md "Booth bridge" has what it does; `bridge/README.md` installs the bridge on the booth PC. Read only, with one exception: a stage message to ProPresenter (see "Outside services").

To turn it on:

1. Make a long random value and run `npx wrangler secret put BRIDGE_SECRET --config workers/realtime/wrangler.jsonc`, pasting it at the prompt. Without it `/bridge` answers 401 to everyone.
2. Put the same value in the bridge's `config.json` on the booth PC (or `BOOTH_BRIDGE_SECRET`), fill in the gear addresses there, run `node bridge.mjs --check`, then `.\install-windows.ps1` as administrator.
3. An admin opens Switches, "Booth links" (`/admin/switches?show=booth`): "Last heard" shows the bridge is there. Switch on each link wanted; the lamps appear on This Sunday and the order page within a minute.

Way back: switch a link off (its last state is forgotten at once), or `npx wrangler secret delete BRIDGE_SECRET --config workers/realtime/wrangler.jsonc` to shut the door, or `.\install-windows.ps1 -Uninstall` on the booth PC.

## Outside services (built 2026-12-05, all off)

docs/REFERENCE.md "Hub integrations" has what each does. Nothing posts to chat yet: each only fills an outbox the chat build will read. An admin switches each on at Switches, "Outside services" (`/admin/switches?show=booth`); the ones with secrets do nothing until Nathan sets them (`npx wrangler secret put NAME`, or the Worker's variables for the two weather values; never in chat or the repo).

| Service (switch)                                    | What Nathan must set                                                                                                                                | Notes                                                                                                                                  |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Stage message (`stageMessage`)                      | `BRIDGE_SECRET` already on the sidecar; on the booth PC, `"allowStageMessage": true` under `propresenter` in `config.json`, then restart the bridge | Also needs the ProPresenter booth link on. Deploy the sidecar (`npm run deploy:realtime`) and update the bridge on the booth PC first. |
| ProPresenter playlist checks (`ppChecks`)           | Nothing; needs the ProPresenter booth link on and the updated bridge                                                                                | The bridge reads the active playlist's titles every 30 seconds.                                                                        |
| Planning Center extras (`pcoExtras`)                | `PCO_APP_ID`, `PCO_SECRET` (already set for plans)                                                                                                  | The token needs read access to Calendar and Check-ins as well as Services; if one refuses, only that line is missing.                  |
| Subsplash sermon and live lines (`subsplashEvents`) | Nothing                                                                                                                                             | Reads what the Subsplash feed already stored; needs that feed on.                                                                      |
| YouTube live lines (`youtubeEvents`)                | `YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID` (the stream report's)                                                                                       | Counts only.                                                                                                                           |
| Weather for outdoor events (`weather`)              | `WEATHER_LAT`, `WEATHER_LON` as Worker variables (the church's coordinates)                                                                         | Open-Meteo, no key. Only events whose place or title says outdoors.                                                                    |
| Website and stream page checks (`monitor`)          | Optional `WATCH_MONITOR_URL` (https, the stream page)                                                                                               | The website is `PUBLIC_ORIGIN`.                                                                                                        |
| Bible reference cards (`bibleCards`)                | `BIBLE_API_KEY` (the daily verse's)                                                                                                                 | Used by the chat build when it shows a card.                                                                                           |
| Monthly songs-used summary (`songSummary`)          | Nothing                                                                                                                                             | Counts from `song_uses`, on the 1st to 3rd.                                                                                            |

Not built: Canva thumbnails (no key-free source) and Subsplash API reads (their documents are gated).

Way back: switch a service off; a stage message line already up is cleared with the Clear button, or by switching the booth PC's `allowStageMessage` off.

## Subsplash feed (built 2026-12-04, off; waiting on Subsplash)

Two halves: the Worker secrets `SUBSPLASH_CLIENT_ID` and `SUBSPLASH_CLIENT_SECRET`, and the Hub setting "Subsplash feed" (Switches, `/admin/switches?show=links`). Both on, the Watch page shows the latest sermons and the next live stream from Subsplash (docs/REFERENCE.md "Subsplash feed"). Either off: no request to Subsplash, and `/watch` is as it was. Who owns Subsplash and the stream schedule is on the Dec 8 planning meeting agenda.

1. **Jess asks Subsplash** (her Client Success Manager) for API access for the church, and someone with the church's say-so fills in the documents form at developer.subsplash.com/form. The form gives the API documents only; the credentials come from the account manager.
2. **Finish the reader** (a session in this repo): read the documents, fill in `readFromSubsplash` and `WEBHOOK_SCHEME` in `src/lib/server/subsplash-api.ts` (its top note lists what), rename the secrets if Subsplash calls them something else (`src/app.d.ts`, `docs/OWNERSHIP.md`, this step), add any picture host that is not on `subsplash.com` to `img-src` in `src/lib/csp.ts`, and test with placeholder fixtures. Merge.
3. **The secrets**: put the credentials in 1Password ("Crestview Media hub - Subsplash"), then run `npx wrangler secret put SUBSPLASH_CLIENT_ID` and `npx wrangler secret put SUBSPLASH_CLIENT_SECRET` in the hub repo, pasting each at the prompt (never into a file or a chat).
4. **Turn it on**: Hub settings, tick "Subsplash feed", Save. Within 15 minutes the hint under it reads "Last read from Subsplash ..."; then open `/watch` and check the cards open the right sermons.
5. **Webhook (optional, faster updates)**: in Subsplash make a webhook for the media and event changes pointing at `<hub address>/api/subsplash`, copy its secret, and run `npx wrangler secret put SUBSPLASH_WEBHOOK_SECRET`. Without it the pull still reads every 15 minutes.

Way back: untick "Subsplash feed" (the block goes from `/watch` at once). To remove the keys too: `npx wrangler secret delete SUBSPLASH_CLIENT_ID` and the same for the other two; the cached rows are only read while it is on (or run `DELETE FROM subsplash_items`).

## Planning Center (`PCO_APP_ID`, `PCO_SECRET`, built 2026-12-04, off)

Reads Planning Center Services plans into this Sunday's order (docs/REFERENCE.md "Planning Center"). Two things must both be true: the token secrets are set and an admin has switched it on. Nothing is sent to Planning Center: the hub only reads plan and item titles, lengths and order.

To turn it on, once the church has Planning Center Services:

1. Check migration `0144` is applied on the live database (it goes live with the deploy).
2. A church Planning Center admin signs in at api.planningcenteronline.com, makes a Personal Access Token, and puts it straight into the hub: `npx wrangler secret put PCO_APP_ID` then `npx wrangler secret put PCO_SECRET` (pasted at the prompt, never a file or a chat). Keep a copy in the church's password manager.
3. Open `/admin/worship` as an admin and press "Switch on" on the Planning Center card. Within 10 minutes the card lists the service types and how many plans are coming; if a type was not worked out from its name, pick it there and Save.
4. Open `/my/this-sunday/order`: a Sunday with a plan says "From this week's Planning Center plan".
5. Optional, for changes at once: in Planning Center's Webhooks page, subscribe `https://<hub address>/api/pco` to the `services.v2.events.plan` events, then `npx wrangler secret put PCO_WEBHOOK_SECRET` with that subscription's authenticity secret.

Way back: "Switch off" on the card (the emailed orders are used again at once), then `npx wrangler secret delete PCO_SECRET` if the token should go too.

## Roster and Setup edits (built 2026-12-02, contract 1.8)

No switch on the hub: `/admin/roster` and `/admin/setup` show their edit buttons to coordinators and admins (`roster.edit`, `setup.edit`). The hub answers the edits itself; Setup C10 (AV leaders) changes only on Roles, by admins.

## Availability picker and swaps (rota tools)

- **Before deploying:** apply migration `0060` (`npm run db:migrate`).
- **Days away** are pressed on the month on My Schedule and need no switch (2026-12-19; `/my/availability` forwards there). The check-in still needs the Worker secret `FORMS_IN_APP` = `on`.
- **Swaps and the draft rota helper** need no switch. The hub writes the rota only through `setSlot` when a coordinator approves or accepts. No email is sent by the hub.

## Before step 1

Pick a quiet stretch: not within three weeks of a special service, and never between Thursday and Monday. Tell the coordinators what is changing and when. (The old Apps Script push is retired.)

## Step 1: the church address (optional, best first)

Follow `docs/DOMAIN.md`. Do it before any links go out, so the links people get never
change address. Passkeys and sign-ins do not carry over to a new host name: everyone signs
in once by email link.

After the move, `docs/DOMAIN.md` "After the switch: edge protection" adds the free edge rules
(one rate limiting rule on the sign-in and `/try` posts, the free managed ruleset, Bot Fight
Mode and JavaScript Detections left off) and, after a settling period, turns off the old
`workers.dev` address (`workers_dev` set to `false`; preview URLs are already off) so nobody
can skip the rules by using the old address.

## Steps 2 to 5 (retired)

These steps tried the short emails through the script's preview functions, turned them on in the script, switched on the hub forms with `SITE_FORMS` and closed the Google Forms. The script is gone: the emails are the hub's own ("Hub mail" above and the `MAIL_*` sections), the hub forms need only `FORMS_IN_APP` = `on` (way back: `npx wrangler secret delete FORMS_IN_APP`; people tell a leader instead), and the hub links no Google Form.

## Notifications to phones (on for everyone since 2026-12-03)

Web push is built and does nothing until both halves are on: the VAPID secrets on the Worker and
the switch on `/admin/switches`. docs/REFERENCE.md "Install and push" says how it behaves.

Shoot reminders (2026-12-06) ride the same switch: a few days before, the day before, 90 minutes
before, an hour after, the day before pictures are due and the morning after, only for people
holding a spot on a shoot, with the shoot's own title, time and place. No new secret or switch;
each person can turn them off in Settings, Notifications, and the words are edited under All
content, Shoot reminders.

Under-18 volunteers may get notifications like everyone else (Nathan, 2026-12-03). Before
"On for everyone", try it on your own iPhone and Android phone.

### Step A: the database

```powershell
npm run db:migrate
```

Then deploy as usual. Until step B every screen says "Notifications to phones are not switched on
yet" and nothing can subscribe. Installing to the home screen works from this deploy on.

### Step B: the keys (once)

From the repo folder, signed in to Wrangler. The first line only checks that a pair can be made.

```powershell
node scripts/vapid-setup.mjs --check
```

```powershell
node scripts/vapid-setup.mjs
```

The script makes the pair and pipes it into `wrangler secret put` for `VAPID_PUBLIC_KEY` and
`VAPID_PRIVATE_KEY`. Neither key is shown or written to a file. There is no copy to keep: if the
Worker loses them, make a new pair (`--replace`) and people switch their phones on again.

Optional: a contact address for the push services (without it they get the hub's own address).

```powershell
npx wrangler secret put VAPID_SUBJECT
```

(enter it as `mailto:` followed by an address a church person reads).

### Step C: test on yourself

1. `/admin/switches`, "Notifications to phones", choose **Test on my devices**.
2. On your phone: add the hub to the home screen, open it from the icon, sign in with the code,
   Settings, "Turn on notifications".
3. Back on Setup, **Send me a test**. Tap the notification: it should open Settings.
4. On an iPhone and an Android phone if you can. Nobody else can be sent anything in this mode.

### Step D: on for everyone

Choose **On for everyone**. Each person turns it on per phone. Watch the "Reach to phones" card
on `/admin/report`.

### Way back

Choose **Off** on Setup: nothing more is sent and nothing subscribes (stored devices stay, unused).
To remove the keys as well: `npx wrangler secret delete VAPID_PRIVATE_KEY`.

## Youth account (default off)

- **Where:** `/admin/switches?show=links`, the yes/no control "Youth account" (hub setting
  `youthAccount`, saved and live at once, with history). Default **off**.
- **Turn on only after** church leadership has approved the youth Instagram and TikTok account,
  the account lead and the child protection lead are named, and the approvers have been told how
  "People checked" works.
- **What it shows:** a "Youth board" tab on `/my/social`; the Youth social entry for people with a
  youth grant; TikTok as a platform on youth cards; the youth lists under `/admin/content/social`;
  Youth creator and Youth approver on `/admin/people/roles`. Migration 0117 must be applied first.
- **Also shows** (2026-12-02, migration 0124 first): the OK to post list (`/my/social/ok-list`)
  and the term review (`/my/social/term`) for youth approvers, coordinators and admins, the
  "Who can be recognised" picker on youth cards for approvers, and approver rows in Needs you and
  For you. With no youth grants yet, only coordinators and admins see anything new.
- **Off again:** hides all of that and every youth page and action answers 404. Youth cards,
  grants, the OK to post list and term reviews stay in the database, unused.
- **Local testing:** the dev seed turns it on in the local database only.

## Ask in turn (default off; on since 2026-12-03, 24 hours a turn)

- **Where:** `/admin/switches?show=links`, the group "Ask in turn" (hub setting `coverCascade`, and
  "Hours each person gets", `coverCascadeHours`, 1 to 48, default 24). Only someone with
  `rota.edit` (coordinators, admins) can change it; saving writes an audit row
  (`coverCascadeSetting`) as well as the settings history. Default **off**.
- **What it does** (docs/REFERENCE.md "Finding cover"): adds "Ask in turn" beside Ask on an open job. The hub
  asks the cover list one at a time in the hub (no email, no text), moving on after a no or when
  a turn runs out. Phones hear about it only through the existing `ask` push, which stays under
  the Notifications switch.
- **Before turning it on:** nothing to set up. Try it on a job far ahead, watch Needs you, then
  press Stop. Never test with a real "I can't make it".
- **Off again:** untick it and save. Running cascades end at the next pull ("Ask in turn was
  switched off"); the ask already open stays an ordinary ask and runs out by itself, or take it
  back on `/admin`. Nothing else changes: the screens are exactly as before.

## Order change alerts (on since they were built, 2026-12-19)

- **What sends:** a leader pressing "Show the changes" on an order people have already seen. The
  people on that service get an alert in the hub, and on their phone if they turned push on.
  Never an email. There is no switch of its own: phones stay under the Notifications switch.
- **The late hour:** `/admin/switches?show=links`, "When an order change is late"
  (`orderLateHour`, 18 is 6pm, the evening before the service). Leaders with `worship.manage`.
- **The release sent nothing:** the tables start empty and only a later press adds to them.

## Team focus (default off)

- **Where:** `/admin/switches?show=links`, the yes/no control "Team focus" (hub setting `teamFocus`,
  saved and live at once, with history). Default **off**; `teamFocusOnFor` reads any error as off.
- **What it does** (`docs/TEAMS-PLAN.md`): each person's teams order the sidebar, the phone bar and
  the home (`/my`); pages they may open but that are not their teams sit under More, "Other
  teams". Each person can choose "Show everything" on `/my/settings` (coordinators and admins start with it on). It never opens or closes a page: capabilities stay the only lock.
- **Before turning it on:** check the personas with "What this person sees" on
  `/admin/people/roles` and the home with "Show this home as of". Never between Saturday noon and
  Sunday 1pm.
- **Off again:** one tap; everyone sees the hub as before. Stored team rows stay, unused by the frame.
- **Local testing:** the dev seed turns it on in the local database only.

## Notifications by email (a plan only, nothing built)

- **"View in the hub" in the emails**: pass `viewInHub` where the hub's senders build them,
  after a test send to one address. The previews already show it.
- **"Also email me"** is only a stored wish (`notification_prefs.email`). Sending would need: a
  decision on which kinds and how often (a daily digest, not one email per change), a sender (the
  Sheet's script, as the other emails), an unsubscribe line, a sent-log so nothing goes twice, and
  a note to the people who ticked the box before the first one. Never email another person's name
  or contact details.

## The AI reader for worship orders (built 2026-12-02)

Nathan's decision of 2026-12-02. When the code readers cannot pick the items out of an order
of worship, a Workers AI model reads that document's stored words and names the items
(docs/REFERENCE.md "Worship documents", `src/lib/server/worship-ai.ts`). The code readers always go
first, the reply is checked against the document, and the result is marked "Read by AI,
check it".

Two things must both be true, as with every AI feature:

1. The Workers AI binding `AI` in `wrangler.jsonc` (added 2026-12-02). No key: the words
   stay inside the hub's Cloudflare account.
2. The switch: an admin (`worship.ai`) opens `/admin/worship` and presses "Switch on" on
   the "AI reader" card. It is stored in `worship_ai_settings` and audited.

Cost: Workers AI has a free daily allowance and a read is a small part of it. The hub stops
at 12 reads a day and 4 in one "Read every file again", and a normal week needs none.
A paid model key is a different decision: ask Nathan first.

Check after switching on: "Read again" on a file the code readers already read; its line
still says "items read" (not "by AI") and the card's count for the day has not moved.

Way back: "Switch off" on the same card stops it at once. Rows already read by AI keep
their mark until "Read again", which then gives the code readers' result alone (no items,
so the page opens on the document's words). The binding can stay.

This switch covers the worship-order reader only. The search AI switches below are separate
and stay off.

## Live captions (built 2026-12-04, off)

Nathan's decision of 2026-12-04: automatic captions for the sermon and service, read by a
Whisper model on the existing Workers AI binding (`AI`, `@cf/openai/whisper-large-v3-turbo`).
No other model, no key, no new binding. Plan: `docs/CAPTIONS-PLAN.md`; docs/REFERENCE.md "Live captions".

Two things must both be true: the binding (already in `wrangler.jsonc`) and the switch. An
admin (`captions.switch`) opens `/my/captions` and presses "Switch on". It is stored in
`caption_settings` and audited. Built off.

What leaves the booth: about six seconds of audio at a time, to the hub, then to the AI
service inside the same Cloudflare account, then dropped. Nothing is recorded or logged.
Words live in a ten-minute buffer and vanish when the run ends, unless a leader pressed "Keep
the transcript" (then leaders only, `captions.transcripts`).

Cost: Workers AI has a free daily allowance. The hub stops at 6000 pieces a day and 4800 in
one run (about eight hours). Watch the day's count on the booth page after the first Sunday
and adjust `CAPTION_LIMITS` if the allowance is too tight.

Before switching on, Nathan decides:

1. Whether the congregation may be heard by an AI service (prayers, children's voices from
   the room mic). A desk feed with only the preacher and worship leaders is the safe choice.
2. Who may keep transcripts (default coordinators and admins).
3. Whether to make the watch and OBS links (they need `LINK_SECRET`, already set for the
   other links).

Check after switching on: start a run with a quiet input and nothing appears (silence is
skipped); speak a sentence and it shows on `/captions/watch` within about ten seconds; Stop,
and the words are gone from the page.

Way back: "Switch live captions off" stops it at once and ends a live run. "Reset the links"
kills every watch and OBS link.

## Search AI (on since 2026-12-03; costs money)

No key is set up. The Workers AI binding has been in `wrangler.jsonc` since 2026-12-02 for
the worship-order reader above, so "Search by meaning" shows as ready on Setup, but it stays
off until its own switch is pressed: do not press it without Nathan. `docs/SEARCH.md` says
what each feature sends and the estimate (under $1 a month typical, about $2 at the ceiling,
for about 30 people; the Ask figure is out of date since it moved to Sonnet 5.5 with web search). Turn on only what is wanted. Reading pictures and "Ask the hub" need
the Claude key; "Search by meaning" needs the Workers AI binding. "Let answers search the web"
(`ai.web`) is on by default but only works while "Ask the hub" is on, and needs web search enabled
for the key's organisation in the Claude Console (if it is not, answers fall back to the guides
and general knowledge and the Worker log says "web search was refused").

1. Decide who is billed. For Claude: an Anthropic account with a spend limit set.
2. Claude key: `npx wrangler secret put ANTHROPIC_API_KEY`.
3. Workers AI: already there (`"ai": { "binding": "AI" }` in `wrangler.jsonc`, 2026-12-02).
   `npm run dev` and the tests never reach it (`remoteBindings: false` in `vite.config.ts`);
   `npm run preview` (wrangler dev) does, needs a Cloudflare sign-in and is billed.

4. Run the gates and deploy.
5. An admin opens Switches, Search, and presses "Switch on" for each feature wanted.
6. Check: a question on `/search`, and the day's counts in `search_ai_counts`.

Way back: "Switch off" in Setup stops it at once. To remove it altogether:
`npx wrangler secret delete ANTHROPIC_API_KEY`. Leave the binding: the worship-order reader uses it.

Before step 5, tell the team that questions are sent to an outside company, and check with
the coordinators because some volunteers are under 18.

## Speak a search (on since 2026-12-03; free)

A mic in the search palette and on `/search` (`docs/SEARCH.md` "Speak a search"). Nothing to
set up: an admin opens Switches, Search, and presses "Switch on" under "Speak a search"; "Switch
off" hides it at once. It stores the word `voice` in `search_settings` and nothing else.

What it sends where: the browser's own speech service does the listening, so in Chrome the
sound goes to Google (in Edge to Microsoft, in Safari to Apple). The hub never receives,
records or keeps the sound or the words; they only fill the search box. It costs nothing.
Before switching it on, tell the team and check with the coordinators, because some
volunteers are under 18. Switched on live 2026-12-03 by Nathan.

## Live Sunday mode (go-live order, no switch)

Nothing to turn on, no new secret, but deploy in this order:

1. `npm run db:migrate` (migration `0050_live_runs.sql`).
2. `npm run deploy:realtime` (the sidecar's new `/live` route).
3. Deploy the app.

Then check on the live site with two devices on a service day: start, one Go, End. Nothing is emailed and the Sheet is not touched.

## Stream report (built 2026-12-04; sources off until you set their secrets)

`/admin/stream` and the recap's stream line work today with no switch: a leader types the numbers. A source fills them in by itself only after you do the steps below, and a typed number always wins over an automatic one. Counts only; nothing is public and nothing is emailed.

**YouTube (free, read only, an API key and no sign-in):**

1. In Google Cloud (the church's own project, see `docs/OWNERSHIP.md`), enable "YouTube Data API v3" and create an API key. Restrict it to that API.
2. Find the channel id (starts with `UC`, 24 characters) in YouTube Studio, Settings, Channel, Advanced.
3. Store both as Worker secrets (never in chat or the repo): `wrangler secret put YOUTUBE_API_KEY` and `wrangler secret put YOUTUBE_CHANNEL_ID`. Either one unset keeps it off.
4. On a service day, check `/admin/stream` after the service: the busiest moment fills in by itself, views after a day and a week fill in on Monday and the next Sunday. The Data API gives no watch time, so type that if you want it.

Quota: about 2 units a pull on service mornings and about 2 an hour otherwise, far under the free 10,000 a day.

**Subsplash:** not connected. It comes with the `/watch` read; until then type the numbers.

**Way back:** delete the secrets. Typed rows and what was already read stay; take a row off with "Take off" (archived, never deleted).

## Sunday recap: online viewer numbers

The recap keeps its own "Watching online" box a leader types into; the stream report above is the fuller version and feeds the recap's starting words.

## Linked children (built 2026-12-06; script push needed)

1. `npm run db:migrate` (migration `0179_linked_children.sql`), then deploy the app. Nothing is on by default: with no Roster Guardian column the snapshot has no `guardian` key and the ask still works, only the Sheet write answers `invalid`.
2. (The old script push is retired: the hub holds the Roster Guardian cell in `av_people`.)
3. Test with a placeholder child and the enquiry-style test redirect so no real family is emailed. Never email a real guardian while testing.

## After each step

- [ ] `/admin` and `/admin/report` look right the next morning.
- [ ] A coordinator, not only the maintainer, has tried the new path.
- [ ] The step and its date are recorded in this file.

### GIF search in chat (`gifSearch`, off, built 2026-12-05)

Typed words go to Giphy, results are locked to the G rating, and nothing is stored. Status 2026-12-05: Nathan has set `GIPHY_API_KEY` (a beta key, created as "API", kept in his 1Password), so only the `gifSearch` setting is left (step 3). Needs all three: `teamChat` on, `gifSearch` on, and the Worker secret `GIPHY_API_KEY`. To turn it on:

1. Nathan creates a Giphy developer account and an app at developers.giphy.com (API, not SDK) and copies the API key.
2. From the repo folder, run `npx wrangler secret put GIPHY_API_KEY` and paste the key at the prompt (never into chat or a file).
3. Admin, Content, Hub settings, Team chat: tick "GIF search" and Save.
4. Open Chat, tap GIF, pick the Search tab, and send one GIF.

A new key is a beta key: 100 calls an hour for the whole church, shared by everyone. Each search or "Show more" is one call; trending is kept five minutes. If the team uses it a lot, apply for production status on the Giphy dashboard (reviewed individually, may carry a cost, so ask Nathan first). Off again: untick the setting; the Search tab and the endpoint go (404) and old messages keep drawing their GIFs.

### Voice rooms in chat (`chatVoice`, off, built 2026-12-05)

Audio-only calls in the team rooms, Leaders and each Sunday crew room, through Cloudflare Realtime SFU. Status 2026-12-05: the Realtime app is `crestview-media-hub-voice` and both Worker secrets, `REALTIME_SFU_APP_ID` and `REALTIME_SFU_TOKEN`, are set on `crestview-media-hub` (never print or commit them). Only the setting is left. Needs all three: `teamChat` on, `chatVoice` on, and both secrets. To turn it on:

1. Admin, Content, Hub settings, Team chat: tick "Voice rooms" and Save. "Voice minutes a month" (`voiceMinutesCap`) starts at 20000 participant-minutes, far inside the free 1,000 GB a month of SFU traffic for audio.
2. Open Chat, a team room, Join voice, allow the microphone; a second person joins from another device and you hear each other.
3. Check `/admin/feedback?show=chat` shows the month's voice minutes.

Under-18s follow chat: out while `chatMinors` is off. Once the month reaches the cap, voice says "Voice is resting until the 1st." until the next month (raise the cap in Hub settings if needed, after checking the Realtime usage in the Cloudflare dashboard). Off again: untick the setting; Join voice, the bar and `/my/chat/voice` go (404), and calls end at their next beat.

### Rooms that make themselves (`chatHubRooms`, off, built 2026-12-06)

The Hub's own rooms (#announcements, #help-desk, #academy, #gear-and-faults and the rest), job rooms, First Sunday rooms, event rooms, Hub lines, slash commands, webhooks and workflows (docs/REFERENCE.md "Build C"). Needs `teamChat` on. Nothing is emailed; Hub lines never push.

1. Admin, Content, Hub settings, Team chat: tick "Rooms that make themselves" and Save. Migration `0173` must be applied (the deploy does this).
2. Open Chat: the new categories appear in the rail. Open #help-desk, read the rules card, press "I've read this".
3. Chat settings, Hub lines and tools: switch off any line kind you do not want. Try `/whos-on` in a room.
4. Off again: untick it; the rooms close (their words stay, nothing is deleted).

### AI helpers in chat (`chatAi`, off, built 2026-12-05)

@Hub (ask the hub's own guides), Catch me up, guide drafts from a thread, a panic card finder for Sunday crew rooms and a brief helper, all through Claude. The Worker secret `ANTHROPIC_API_KEY` is already set (it also serves Ask the hub). To turn on: Admin, Content, Hub settings, Chat: tick "AI helpers", check "AI spend a day (cents)" (starts at 25, a quarter of a dollar; 0 stops them) and "AI requests a person a day" (starts at 8), and Save. Then:

1. In a team room type "@Hub how do I power on the mixing desk" and send: a private answer with sources appears above the bar.
2. Have someone post two messages, then open the room menu and choose "Catch me up (AI)".
3. As a coordinator, open a message's menu in a thread, "Make a guide draft (AI)", edit it and "Save as a draft guide"; it appears unpublished in Guides.

Costs a little each time (the estimate is in docs/REFERENCE.md "AI helpers"). It stays out of direct messages and out of every room a young person can read: with `chatMinors` on, only Leaders keeps the helpers. Turning `chatAi` off removes every button at once.

## Later: joining the fault log to the Sheet's problem report (not built, no switch)

Gear faults (`faults` table, `/admin/faults`) and the Sheet's `reportProblem` form (`/my/problem`, `FORMS_IN_APP`) are separate on purpose: reporting a fault emails nobody and writes nothing to the Sheet. To join them: after storing a fault with "is it stopping you" = yes, call the existing `reportProblem` action in the background (`waitUntil`) with the item's name and the words, only while `FORMS_IN_APP` and the Sheet's `SITE_FORMS` are on; record "sent" or "failed" on the fault row (a new column); never make the reporter wait; never send for a repeat tap. Test with Nathan only.

## Team chat (`teamChat` ON since 2026-12-05, `chatMinors` off; built 2026-12-04)

- **State (2026-12-05):** Nathan turned `teamChat` on (Hub settings, note "Turned on team chat"). `chatMinors` stays off, so under-18s are in no room or thread yet; the church safeguarding questions in `docs/CHAT-PLAN.md` are still open.

- **Where:** `/admin/switches?show=links`, the group "Team chat": "Team chat" (hub setting `teamChat`) and "Include under-18s" (`chatMinors`). Leaders only (`settings.safeguarding`), saved and live at once, with history and an audit row. Both default **off**; an error reads as off.
- **What it does** (`docs/CHAT-PLAN.md`, steps 1 and 2): adds "Talk about this" to shoots and events (a conversation beside the thing, for the people who can already see it), and the Chat place (`/my/chat`, a "Chat" item in the Team area and More): a room per Team (AV, Creative, Worship; Youth social only while the youth account is on), a Leaders room, rooms team leads make inside their team and Everyone rooms leaders make, with threads, @mentions, pins, reactions, an emoji picker, team emoji and the team GIF shelf. Step 3 adds a crew room per service each Sunday (the people on that service's slots and leaders, open from the Wednesday before, read only after pack-down) with calm lines for open jobs, linked from This Sunday and the My Sundays ticket. Step 5 adds pictures in rooms (location stripped, served only to people who can open the room, kept out of search and public pages; a leader may move one to the media library as a draft), "Ask the leaders" (a private room per person read by every leader together, with a Needs you row while it waits; never pushed or emailed) and the crew room in a sheet over the cue screen during a live run. Leaders can read every room. Nothing is emailed. A mention is the one thing that may go to a phone, with words that name nobody ("You were mentioned in AV"), under the usual quiet hours and daily cap.
- **Before turning it on:** the church should have agreed the safeguarding section of the plan (questions 1 and 2). Leave "Include under-18s" off until it has: young people are then in no conversation at all, "Ask the leaders" included. Once the church agrees, turning "Include under-18s" on is the first thing to do (it opens Ask the leaders to young people too; their picture button still follows the "team area" photo answer). Realtime needs the sidecar deployed with the `CHAT` Durable Object (the deploy workflow does it when `workers/realtime` changes); without it screens still refresh every 20 seconds.
- **Off again:** untick and save. Every chat page and door answers 404 and every button goes; messages stay in the database for leaders' records.

### Worship orders by email (Resend inbound, built 2026-12-09)

- **What:** `POST /api/worship-inbound` takes Resend's `email.received` event and imports the planner's attached orders (docs/REFERENCE.md "Worship documents"). It replaces the Apps Script's `worshipTick` once proven.
- **Worker secrets:** `RESEND_INBOUND_SECRET` (the webhook's signing secret from Resend, `whsec_...`) and `WORSHIP_INBOUND_FROM` (the planner's address); `RESEND_INBOUND_KEY` only if `MAIL_API_KEY` cannot read received mail. Without the first the route is a 404.
- **Turn on:** Resend, Receiving, add the inbound address on the church domain (DNS records from the church's DNS person), webhook `email.received` to the hub's `/api/worship-inbound`. The planner then emails her files to that address.
- **Prove it:** a test email from Nathan only (add his address to `WORSHIP_INBOUND_FROM` for the test, remove it after); the file shows on /admin/worship as "Email". Keep `worshipTick` running until then, then delete its trigger.
- **Off again:** delete the webhook in Resend or unset `RESEND_INBOUND_SECRET`.

### Bounces and spam complaints (delivery tracking, built 2026-12-09)

- **What:** `POST /api/mail-events` takes Resend's `email.bounced` and `email.complained` events (docs/REFERENCE.md "Hub mail" "Delivery tracking"). A leader sees a Needs you row and marks it fixed; a complaint stops that person's non-essential email until then.
- **Worker secret:** `MAIL_EVENTS_SECRET`, the signing secret (`whsec_...`) of this webhook. Resend gives every webhook endpoint its own secret, so it is not `RESEND_INBOUND_SECRET`. Put it straight in with `npx wrangler secret put MAIL_EVENTS_SECRET`, never in chat.
- **Turn on:** Resend, Webhooks, Add webhook, endpoint `https://media.crestviewchurch.com/api/mail-events`, events `email.bounced` and `email.complained` only, then the secret above.
- **Prove it:** send a test email to `bounced@resend.dev` (Resend's own bounce address) from the hub's key; the hub finds no person for that address, so it answers 200 with `matched: 0`. To see a row, put the test address on a placeholder Roster row.
- **Off again:** delete the webhook in Resend or unset `MAIL_EVENTS_SECRET` (the route answers 404).

### Direct messages (`chatDirect`, off; built 2026-12-05)

- **Where:** the same Team chat group: "Direct messages", with the sentence "Private messages between adults. Leaders cannot read them; a reported message is shown to leaders. Under-18s are never in them."
- **On:** a Direct messages section in the chat rail, a Messages tile on phones, "Message" on profile cards. Adults only, whatever "Include under-18s" says. Tell the church first (`docs/CHAT-PLAN.md` "Safeguarding").
- **Off again:** untick and save. DM pages answer 404 and the section goes; the messages stay in the database (leaders still cannot read them, except a reported one).
