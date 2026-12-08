# Who owns what: accounts, services and secrets

Written 2026-11-21, checked against the code and the live secret names that day. Names only: no secret values, IDs or addresses live in this file.

Today the whole system runs from one volunteer's personal accounts (called "the maintainer"
below). This page lists every account, service and secret it depends on, and how each one
moves to an account the church owns. Where I could not confirm something in the code or
docs, it says "not confirmed".

## The system in one picture

```
Church Google Sheet (master) <--signed calls--> Hub Worker (SvelteKit + D1)
   |  Apps Script "Rota Emails"                    |  service binding
   |  emails, forms, calendar                      v
   v                                          Realtime Worker (Durable Object + 5-minute cron)
Volunteers' inboxes, Google Forms, Calendar
```

Two halves, two owners to move: the Google half (Sheet, Apps Script, forms, calendar, the
Gmail identity that sends) and the Cloudflare half (two Workers, one D1 database, GitHub).
They are joined by two shared secrets and two web addresses. Keep that in mind in the
order of moves at the bottom.

## 1. Cloudflare

| Item                                             | What it does                                                                                                                                                      | Where it lives today                                                                                             |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Account                                          | Holds everything below, plus the account-level `workers.dev` subdomain                                                                                            | The maintainer's personal account                                                                                |
| Worker `crestview-media-hub`                     | The hub: public pages, signed-in areas, `/api/hook`, `/api/pull`, sign-in                                                                                         | Same account; deployed on every push to `main` by `.github/workflows/deploy.yml`                                 |
| Worker `crestview-hub-realtime`                  | Live "rota changed" pushes to open screens, and the 5-minute fallback pull                                                                                        | Same account; deployed by `deploy.yml` when `workers/realtime/` changed                                          |
| D1 database `crestview-media-hub`                | Synced copy of the Sheet, sign-in accounts, checklist ticks, audit log, "Try a Sunday" enquiries, "I'll be there" confirmations, daily counts for the Report page | Same account; schema in `migrations/` (seven files)                                                              |
| Durable Object class `RotaRoom` (sidecar)        | Holds the open WebSockets; its alarm triggers the pull                                                                                                            | Created by the sidecar's migration tag `v1`; no data worth keeping                                               |
| Cron trigger `*/5 * * * *` (sidecar)             | Pull the Sheet every 5 minutes in case a "changed" hook was missed                                                                                                | In `workers/realtime/wrangler.jsonc`, so it is recreated by a deploy                                             |
| Service bindings                                 | Hub reaches the sidecar as `REALTIME`; the sidecar reaches the hub as `APP`                                                                                       | In the two `wrangler.jsonc` files; both Workers must be in one account                                           |
| `workers.dev` address                            | Today's public address and the sidecar's WebSocket address                                                                                                        | Named in `vars` in `wrangler.jsonc`                                                                              |
| Custom domain                                    | Planned address on a church domain                                                                                                                                | Not set up yet; plan in `docs/DOMAIN.md`                                                                         |
| Monitor "Crestview Media hub: Worker 5xx errors" | Emails the maintainer when the hub Worker answers 5 or more 5xx in 5 minutes                                                                                      | Same account, Observability, Monitors (dashboard only); recipient is the maintainer's email: change it on a move |

Turnstile widget "Crestview Media hub forms" (same account, Turnstile in the dashboard): the bot
check on "Try a Sunday" and the sign-in email form, managed mode, drawn only when a visitor must
press something. Hostnames: the `workers.dev` address, `media.<church-domain>` and `localhost`.
Its two keys are the `TURNSTILE_*` secrets below and the password manager item "Crestview Media
hub - Turnstile keys". A widget does not move between accounts: after a move, make a new one with
the same hostnames and replace both secrets.

Backups: the same R2 bucket as the media (`crestview-media-hub-media`), under `backups/<date>/`,
written daily by the hub Worker (`docs/BACKUPS.md`). They hold real contact details and move with
the account: after a move, download the latest first (`scripts/restore-backup.mjs --download-only`).

Not set up, only needed for the search AI features (`docs/SWITCH.md`): the Workers AI binding
`AI` (billed by Cloudflare) and the secret `ANTHROPIC_API_KEY` (billed by Anthropic).

Settings (not secret, plain `vars` in `wrangler.jsonc`): `PUBLIC_ORIGIN`, `EXTRA_ORIGINS`,
`REALTIME_URL`. Wrangler config also holds the D1 binding `DB` and the database ID.

Secrets (Worker secrets, set with `wrangler secret put`; the values belong in a password
manager item that two church people can open):

| Secret name                | On which Worker      | Must match                                                                                                                                                                                                   |
| -------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SHEET_SECRET`             | Hub                  | Apps Script property `SITE_SECRET`                                                                                                                                                                           |
| `SHEET_URL`                | Hub                  | The Apps Script web app `/exec` address (a setting, but kept as a secret)                                                                                                                                    |
| `NOTIFY_SECRET`            | Hub and sidecar      | Each other (same value on both)                                                                                                                                                                              |
| `BRIDGE_SECRET`            | Sidecar              | The booth bridge's `config.json` `secret` (or `BOOTH_BRIDGE_SECRET` on the booth PC)                                                                                                                         |
| `BETTER_AUTH_SECRET`       | Hub                  | Nothing else; signs sessions and tokens                                                                                                                                                                      |
| `ADMIN_EMAILS`             | Hub                  | Nothing; comma list of people who get the admin role                                                                                                                                                         |
| `LINK_SECRET`              | Hub                  | Nothing; signs the one-tap `/go` email links. Changing it voids every link already sent                                                                                                                      |
| `FORMS_IN_APP`             | Hub (not set today)  | Nothing; `on` shows the in-app check-in, training and problem screens. A switch, see `docs/SWITCH.md`                                                                                                        |
| `BIBLE_API_KEY`            | Hub (not set today)  | Nothing; the API.Bible Starter key (account at api.bible). Set, the daily verse shows in the NIV                                                                                                             |
| `SUBSPLASH_CLIENT_ID`      | Hub (not set today)  | `SUBSPLASH_CLIENT_SECRET` (one pair) from the church's Subsplash account manager (Jess asks). With the Hub setting, `/watch` shows sermons                                                                   |
| `SUBSPLASH_CLIENT_SECRET`  | Hub (not set today)  | The client id above. Kept only as a secret and in 1Password                                                                                                                                                  |
| `SUBSPLASH_WEBHOOK_SECRET` | Hub (not set today)  | The signing secret of the webhook made in Subsplash for `/api/subsplash`. Unset, that address is a 404                                                                                                       |
| `VAPID_PUBLIC_KEY`         | Hub (not set today)  | `VAPID_PRIVATE_KEY` (one pair). Web push, `docs/SWITCH.md`                                                                                                                                                   |
| `VAPID_PRIVATE_KEY`        | Hub (not set today)  | The public key. No copy is kept; a new pair means phones are switched on again                                                                                                                               |
| `VAPID_SUBJECT`            | Hub (optional)       | Nothing; a `mailto:` the push services can reach. The hub address when unset                                                                                                                                 |
| `TURNSTILE_SITE_KEY`       | Hub                  | The Turnstile widget "Crestview Media hub forms" (its public key, sent to the browser)                                                                                                                       |
| `TURNSTILE_SECRET`         | Hub                  | That widget's secret. Either one unset switches the bot check off (docs/REFERENCE.md "Bot check (Turnstile)")                                                                                                |
| `MAIL_API_KEY`             | Hub (set 2026-12-08) | The mail service account (Resend, under Nathan's own login for now) that owns the sending domain. With `MAIL_FROM` set, the hub sends its own email (docs/REFERENCE.md "Hub mail")                           |
| `MAIL_FROM`                | Hub (set 2026-12-08) | An address on the domain verified in that account, e.g. `Crestview Media <media@example.org>`; its SPF and DKIM records at the church DNS                                                                    |
| `MAIL_RELAY`               | Hub (not set today)  | `on` or absent: the script's `sendTeamMail` as the sender when no service is set (needs Script property `SITE_TEAM_MAIL` = `on`)                                                                             |
| `MAIL_TEST_TO`             | Hub (not set today)  | Nothing; one address. Set, every hub email goes there only (test mode)                                                                                                                                       |
| `MAIL_SIGNIN`              | Hub (not set today)  | Nothing; `on` or absent. The hub sends the sign-in email itself                                                                                                                                              |
| `MAIL_ENQUIRY`             | Hub (not set today)  | Nothing; `on` or absent. The hub sends the enquiry email to the picked team's leads                                                                                                                          |
| `CREATIVE_EMAILS`          | Hub (not set today)  | Nothing; `on` or absent. The hub sends the shoot-week email and Creative leader alerts (needs a sender)                                                                                                      |
| `PCO_APP_ID`               | Hub (not set today)  | `PCO_SECRET` (one Planning Center personal access token, made by a church Planning Center admin at api.planningcenteronline.com, Personal Access Tokens). Read only use; docs/REFERENCE.md "Planning Center" |
| `PCO_SECRET`               | Hub (not set today)  | `PCO_APP_ID`. Either unset = no request to Planning Center. A new token means both are put again                                                                                                             |
| `PCO_WEBHOOK_SECRET`       | Hub (not set today)  | The authenticity secret of the Planning Center webhook subscription to `/api/pco`. Unset = the webhook is a 404                                                                                              |
| `COMPANION_TOKEN`          | Hub (optional)       | The desktop console's copy of the token. Unset = `/api/companion` is always a 401 (docs/REFERENCE.md "Desktop companion")                                                                                    |
| `COMPANION_MEMBER`         | Hub (optional)       | The rota name the companion feed answers for                                                                                                                                                                 |

Moving to a church Cloudflare account. A Worker does not transfer between accounts: it is
re-deployed into the new one. Membership is the easy route and the better first step.

1. The church makes (or already has) a Cloudflare account. Add the maintainer as a member
   and a second church person as Super Administrator, so the church is never locked out.
2. Easiest option: stay in the current account, but have the church account's owner invited
   as an administrator. Nothing moves, nothing breaks. Use this while the church decides.
3. To move for real: in the new account, make the D1 database
   (`wrangler d1 create`), then apply the migrations to it.
4. The hub's own tables can also be moved with the daily backup (`docs/BACKUPS.md`). `wrangler d1 export` refuses a database with a full-text table, as this one has since
   migration 0045, so use the backup (or drop `search_fts`, export, and re-run that migration). Only these tables hold things the Sheet cannot rebuild:
   `checklist_ticks`, `audit`, `enquiries`, `confirmations`, `daily_stats`, and the Better Auth tables (`user`, `session`,
   `account`, `verification`, `passkey`, `rateLimit`). The rota tables (`people`, `services`,
   `away`, `draft`, `training`, `checklists`, `logs`, `meta`) refill from the Sheet on the first pull.
5. Put the new database ID in `wrangler.jsonc`. Set the Worker secrets on the new
   Workers (re-enter them: secrets cannot be read back or exported).
6. Deploy the sidecar first, then the hub (the hub's service binding needs the sidecar to
   exist).
7. The new account has a different `workers.dev` subdomain, so `PUBLIC_ORIGIN`,
   `REALTIME_URL`, the Apps Script `SITE_HOOK_URL` and (after the Apps Script half moves)
   `SHEET_URL` all change. Do the custom domain first if you can: then only the host
   behind the name changes and the address people use stays put.
8. Delete the old Workers and database only after the checks at the bottom pass and the
   old address has been quiet for a few weeks.

What breaks: signed-in people if `BETTER_AUTH_SECRET` changes (they sign in again by email
link, which is fine); passkeys, because they are tied to the host name (see `docs/DOMAIN.md`);
home-screen icons made from the old address. What must be re-created, not moved: the
Workers, the secrets, the cron trigger (comes back with the sidecar deploy), the Durable
Object (comes back with the migration tag).

## 2. GitHub

| Item                                            | What it does                                                                                              | Where it lives today                                                                                                                                                              |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repo for the hub (public since 2026-12-03)      | Source, migrations, docs                                                                                  | The maintainer's personal GitHub account. Public so Actions minutes are free; secret scanning and push protection are on. Keep it public-safe: no secrets, real names or contacts |
| Repo for the rota Sheet's script and docs       | Source of the Apps Script, tests, runbook                                                                 | A second private repo in the maintainer's personal GitHub account                                                                                                                 |
| Actions workflow `.github/workflows/ci.yml`     | Jobs `build` and `test` run on pull requests and pushes to `main`                                         | In the hub repo; uses no repository secrets (none referenced)                                                                                                                     |
| Actions workflow `.github/workflows/deploy.yml` | Migrates D1, deploys both Workers, smoke check, on every push to `main`                                   | In the hub repo; uses the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Never runs on pull requests                                                      |
| Actions workflow `.github/workflows/health.yml` | Checks `/` and `/api/health`; a failure opens or comments on an issue labelled `health`, a pass closes it | In the hub repo; uses only the built-in `GITHUB_TOKEN` (issues: write)                                                                                                            |
| Branch rules on `main`                          | Require `build` and `test` to pass before merge                                                           | Ruleset "main: PR + green CI" (added 2026-12-03): PR required, `build` and `test` must pass, no force push or deletion                                                            |
| Outside contributors                            | Their PRs run CI only after the maintainer approves                                                       | Repo Settings, Actions: approval for all outside contributors (2026-12-03)                                                                                                        |
| Security reports                                | People report holes privately; `SECURITY.md` explains how                                                 | Repo Settings: private vulnerability reporting on, secret scanning and push protection on (2026-12-03)                                                                            |
| Issues and comments                             | Only collaborators may open or comment, so the public cannot spam them                                    | Interaction limit `collaborators_only`, set 2026-12-03, EXPIRES 2027-06-03: renew it (Settings, Moderation options)                                                               |
| License                                         | PolyForm Strict 1.0.0, the same file as the other web projects                                            | `LICENSE` in the repo                                                                                                                                                             |
| Deploy token                                    | Lets `deploy.yml` deploy                                                                                  | Repository secret `CLOUDFLARE_API_TOKEN`, see "Deploy token" below                                                                                                                |

### Deploy token

- **Name**: `crestview-media-hub GitHub Actions deploy`, a Cloudflare user API token on the
  maintainer's login, created 2026-12-03, no expiry.
- **Scope**: this account only; Workers Scripts Edit, D1 Edit, Account Settings Read. Nothing
  for zones, DNS, R2 or other accounts.
- **Lives in**: the maintainer's password manager (Crestview items) and the GitHub repository
  secret `CLOUDFLARE_API_TOKEN`; `CLOUDFLARE_ACCOUNT_ID` beside it. Nowhere else.
- **Rotate**: Cloudflare dashboard, My Profile, API Tokens, "Roll" on that token; put the new
  value in the password manager item, then pipe it into `gh secret set CLOUDFLARE_API_TOKEN`
  straight from the password manager (never paste it into a chat or a file). Re-run the
  `deploy` workflow by hand to prove it.
- **On a move**: the new owner creates the same token on a church-held login (or as an account
  API token) and replaces the secret; then deletes the old one.

Moving: GitHub's own "Transfer ownership" (Settings, General, Danger zone) moves the repo
to a church organization with its issues, pull requests and history. Steps:

1. The church creates a GitHub organization and gives it two owners.
2. The maintainer transfers the repo(s) to the organization. GitHub redirects the old URL.
3. Re-create the branch rule on `main` (rules do not always carry over; check the Settings).
4. Fix any local clones: `git remote set-url origin <new address>`.
5. Dependabot and Actions settings come with the repo; re-check them once.

What breaks: nothing in production (the Workers do not read from GitHub). A Cloudflare git
link, if one exists, would need reconnecting: not confirmed that one exists.

## 3. Google: the Sheet and the Apps Script

| Item                              | What it does                                                                                               | Where it lives today                                                                                  |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Google Sheet "Crestview AV Rota"  | The master rota: Schedule, Roster, Training, Setup, Checklists, Draft Rota, logs, formula tabs             | The maintainer's personal Google account (owner); coordinators are editors                            |
| Apps Script project "Rota Emails" | All emails, forms, calendar sync, housekeeping, and the hub link (`doGet` / `doPost`)                      | Bound to the Sheet, so owned by the Sheet's owner                                                     |
| Web app deployment "Media hub"    | The address the hub calls. Runs as the person who deployed it, open to anyone, gated by the signed request | Deployed by the maintainer. The manifest says `executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS` |
| Advanced service: Calendar API v3 | Removes auto-added Meet links from invites                                                                 | Listed in `deploy/appsscript.json`; travels with the script                                           |
| Drive folder and files            | Weekly backup copies (newest 8 kept), monthly poster PDF, form header image                                | The maintainer's Drive                                                                                |
| Cloud logging                     | Script logs (`exceptionLogging: STACKDRIVER`)                                                              | Default project of the script                                                                         |

Script properties (names only; set in Apps Script, Project Settings, Script properties):

| Property                                                                                                  | Meaning                                                                                                         | Move note                                                                                        |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `SITE_SECRET`                                                                                             | Signing secret; equals the hub's `SHEET_SECRET`                                                                 | Re-enter; make a fresh value and change both sides together                                      |
| `SITE_HOOK_URL`                                                                                           | The hub's `/api/hook` address; unset means no "changed" events                                                  | Change when the hub address changes                                                              |
| `SITE_ENQUIRY_SENT`                                                                                       | The script's own hourly count of "Try a Sunday" emails                                                          | Clears itself; do not copy                                                                       |
| `SITE_ENQUIRY_TEST`                                                                                       | Normally absent; `yes` sends those emails to the test address only                                              | Test switch                                                                                      |
| `SITE_FORMS`                                                                                              | Absent today; `on` lets the hub call `checkIn`, `trainingUpdate`, `reportProblem`                               | A switch, see `docs/SWITCH.md`                                                                   |
| `SITE_FORMS_TEST`                                                                                         | Absent; `yes` sends those actions' emails to the test address only                                              | Test switch                                                                                      |
| `SWAP_FORM_ID`, `AVAIL_FORM_ID`, `CHECKIN_FORM_ID`, `JOIN_FORM_ID`, `TRAINING_FORM_ID`, `PROBLEM_FORM_ID` | Which Google Form each feature uses                                                                             | Stay valid if the form file is transferred (IDs do not change). They break if you copy the forms |
| `CAL_ID`, `CAL_EVENTS` (stored in chunks), `CAL_RSVP`, `CALENDAR_LIVE`                                    | The rota calendar, the map of events already made, invite replies seen, and the on/off switch for guest invites | See Calendar below                                                                               |
| `MY_CAL_ID`, `CAL_MINE`                                                                                   | The maintainer's own personal calendar and its events                                                           | Do not move; clear on handover with `stopUsingChurchCalendar`                                    |
| `DRAFT_FILLED_AT`                                                                                         | When the draft rota was last filled                                                                             | Harmless; moves with the script                                                                  |

The docs/REFERENCE.md's property list leaves out `TRAINING_FORM_ID`, `PROBLEM_FORM_ID`, `CAL_RSVP` and
`DRAFT_FILLED_AT`. Add them there when this page is final.

In-code settings that name a person: `TEST_TO` in `weekly_email.gs` (where test and preview
emails go) must be changed to a church tester. The coordinators' addresses are not in code:
they come from Setup C10 names and the Roster email column.

### Triggers: the Google half's biggest trap

Installed triggers belong to the account that created them and do not transfer with the
Sheet. There are 19 once everything is installed. Anyone running `installTriggers` gets a
fresh set under their own name; `removeTriggers` only removes the runner's own.

| Kind           | Functions                                                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Weekly         | `sendWeeklyEmail` (Wed), `sendFridayReminders` (Fri), `swap_refreshChoices` (Mon, also refreshes every form), `mondayHousekeeping` (Mon), `weeklyBackup` (Sun night) |
| Daily          | `sendSpecialReminders`, `syncCalendar`                                                                                                                               |
| Monthly        | `sendMonthlyDigest` (1st), `sendAvailabilityRequest` (1st), `sendThankYous` (20th, acts in December), `sendMonthlyPoster` (25th), `sendMyDates` (25th)               |
| On form submit | `onSwapSubmit`, `onAvailSubmit`, `onCheckInSubmit`, `onJoinSubmit`, `onTrainingSubmit`, `onProblemSubmit`                                                            |
| On edit        | `siteEditNotify` (tells the hub); `onEdit` is a simple trigger and needs no install                                                                                  |

### The sending identity (this is the sign-in email path too)

Every email, including the hub's sign-in links, is sent by Apps Script `MailApp` from the
account that owns the running trigger or the web app deployment. Sender display name is
"Crestview Media Team"; replies go to the coordinators. The hub has no email service of its
own yet: `sendMagicLink` calls the Sheet's `sendSignIn` action (`src/lib/server/auth-instance.ts`). Its own sender is built
(docs/REFERENCE.md "Hub mail", the `MAIL_*` secrets above) and off; once on, the mail service account
and the sending domain's DNS records join this list, and sign-in and enquiry email stop depending on
this Gmail account.
So the Gmail or Workspace account that owns the triggers and the web app deployment IS the
sender for everything. Daily sending limits apply to it (documented in the RUNBOOK:
about 100 recipients a day on a free Gmail account, 1,500 on Workspace). Use a church
Workspace account, or a dedicated church Gmail held by two people.

### Moving the Google half (extends RUNBOOK "Moving ownership to a church account")

1. Choose the account (church Workspace is best). Two people hold its recovery details.
2. Take a backup copy of the Sheet and write down today's trigger list.
3. Free Gmail to free Gmail: transfer ownership of the Sheet and each form (the new owner
   accepts). Personal account to Workspace: transfers are blocked, so use a church shared
   drive and move the files in (needs the church admin to allow it). If blocked, a copy is
   the fallback, and then forms, calendar and every form link are rebuilt (a rebuild, not a move).
4. Share the rota calendar with the new account with "make changes and manage sharing".
   Whether Google lets a personal secondary calendar change owner: not confirmed.
5. New owner opens Extensions, Apps Script, runs `installTriggers`, then `setupAll`.
6. New owner makes a NEW web app deployment (Deploy, New deployment, Web app, execute as
   me, access anyone). It has a new `/exec` address. Whether the old deployment follows the
   file is not confirmed: assume it does not. Put the new address in the hub as `SHEET_URL`.
7. Set `SITE_SECRET` and `SITE_HOOK_URL` in the new owner's Script properties if missing.
8. The maintainer runs `removeTriggers` (otherwise every email goes out twice) and then
   leaves the editor list if they are stepping away.
9. Optional: set the maintainer's address out of `TEST_TO`, push the change with clasp.

What breaks: emails double up between steps 5 and 8; the hub cannot reach the Sheet between
the deployment change and `SHEET_URL` (the hub keeps showing the last copy; sign-in emails fail
in that gap, so do it when no one is signing in); forms that were copied have new links.
What must be re-created, not transferred: all triggers, the web app deployment, the
invite calendar if ownership cannot change (and then all invites are sent again).

## 4. Google Forms

Six forms, each a separate Drive file the script made: swap ("Can't make it?"), quarterly
away dates, team check-in, join the team, training, and "Something went wrong on Sunday".
Their response sheets are tabs in the master Sheet, not separate files.

- The join, training and problem form links are hub settings (`/admin/content/settings`); `JOIN_FORM_URL`, `TRAINING_FORM_URL` and `PROBLEM_FORM_URL` in `src/lib/team.ts` are only the defaults.
  A transferred form keeps its link, so nothing changes there. A copied form gets a new
  link: update the file, and the emails pick up the new ones when the script reads the IDs.
- Form themes (header image, colour, fonts) are set by hand in each form, not by script.
  A transfer keeps them; a copy loses them.
- The header image file sits in Drive and moves with the folder.

## 5. Calendar

The script makes a calendar named "Crestview AV Rota" and sends invites to rota volunteers
(only when `CALENDAR_LIVE` is `yes`). Invite replies are read back. It needs the Calendar
service and its advanced API. Event IDs live in `CAL_EVENTS`; if the calendar changes
owner by a copy, clear that property and let the sync rebuild, understanding that guests
get new invites. The hub's own calendar files (`this-sunday.ics`, `/my/calendar.ics`) are
downloads and need no account.

## 6. Domain and DNS

Nothing is on a church domain yet. `docs/DOMAIN.md` has the plan: a Workers Custom Domain
if the church's domain is in the same Cloudflare account as the Worker, otherwise a
Cloudflare for SaaS custom hostname plus one CNAME at the church's DNS host. Owner to
record: who controls the church's DNS today (not confirmed). Order matters: do the custom
domain before any account move so the address people use never changes twice.

## 7. Fonts, images and other outside services

| Item                                                                                          | Used by                       | Note                                                                                                           |
| --------------------------------------------------------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Google Fonts (Figtree, Newsreader), loaded from the Google fonts address in `src/app.html`    | Hub pages                     | No account. The hub could self-host them to drop the outside call                                              |
| Google Fonts reference in the email design                                                    | Emails                        | Gmail ignores most web fonts and falls back; no account                                                        |
| Church website logo image, loaded from the church's own site                                  | Email header                  | Owned by the church; emails break their logo if that file moves                                                |
| Photos in `static/photos`                                                                     | Hub                           | Part of the repo; approved photos only                                                                         |
| YouTube Data API key and channel id (`YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID`, Worker secrets) | Stream report (optional)      | Read only, counts only. Key lives in the church's Google Cloud project; unset = off. Steps in `docs/SWITCH.md` |
| Churchfront, YouTube, Subsplash links                                                         | Hub "Learn" and "Watch" pages | Plain links; no accounts, no keys                                                                              |
| Passkeys and sign-in                                                                          | Hub                           | Better Auth in D1; no outside identity provider                                                                |

## 8. Local tooling (the maintainer's machine)

| Tool                                         | Holds                                                                                       | Handover                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `wrangler login`                             | A login to the Cloudflare account                                                           | Log out; the new owner logs in. Use a church-held login or an account-scoped token, never a personal one |
| `clasp login`                                | A login to the Google account; `deploy/.clasp.json` holds the script ID                     | The script ID does not change on a transfer. The new owner runs `clasp login` and must be an editor      |
| `.dev.vars` (gitignored)                     | Local test values for `SHEET_SECRET`, `NOTIFY_SECRET`, `BETTER_AUTH_SECRET`, `ADMIN_EMAILS` | Dummy values only; delete on the old machine                                                             |
| Password manager "Crestview Media hub" items | The live secrets                                                                            | Move to a church-held vault shared with two people                                                       |

## Order to move things in

1. Church makes its accounts: Google (Workspace or Gmail), Cloudflare, GitHub organization,
   a shared password vault. Two people on each.
2. Add the church as administrator on the current accounts. Nothing moves yet.
3. Put the hub on a church domain (`docs/DOMAIN.md`). Keep the old address alive.
4. Move GitHub (transfer the repo).
5. Move the Google half (sections 3 to 5) in a quiet week, not near a special service.
6. Point the hub at the new web app address and secret (`SHEET_URL`, `SHEET_SECRET`), and
   the Sheet at the hub (`SITE_HOOK_URL`).
7. Move Cloudflare (new D1, new Workers, secrets). Keep the old Workers up for rollback.
8. Rotate every secret to new values; record them only in the church vault.
9. Remove the maintainer's personal logins and personal calendar links.

Web push uses no account of its own: each browser's push service (Google, Apple, Mozilla,
Microsoft) takes the messages, signed with the VAPID pair. Moving the Worker means entering a
pair on the new one; with a new pair or a new address, people switch notifications on again.

## What to check afterwards

- [ ] The Triggers page for the new owner shows the full list; the old owner's is empty.
- [ ] Next Wednesday's email arrives once, from the church account, with reply-to working.
- [ ] A test sign-in email reaches an On-rota address and the link works on the new address.
- [ ] Change a Schedule cell: the hub updates within seconds (hook) and within five minutes
      at worst (cron).
- [ ] `/my` shows the live update dot or refresh; a ticked checklist step survives a reload.
- [ ] Hub `/admin` lists the old "Try a Sunday" enquiries (D1 import worked).
- [ ] A form answer lands in its log tab and emails the coordinators (warn them first).
- [ ] The Sunday backup copy appears in the church Drive.
- [ ] Calendar invites update without sending duplicates.
- [ ] `/robots.txt` and `/sitemap.xml` name the church address.
- [ ] The CI jobs `build` and `test` still gate merges.
- [ ] The password vault holds every secret named above and two people can open it.
