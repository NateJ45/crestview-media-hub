# Who owns what: accounts, services and secrets

Written 2026-11-21, checked against the code and the live secret names that day. Names only: no secret values, IDs or addresses live in this file.

Today the whole system runs from one volunteer's personal accounts (called "the maintainer"
below). This page lists every account, service and secret it depends on, and how each one
moves to an account the church owns. Where I could not confirm something in the code or
docs, it says "not confirmed".

**Update 2026-12-09: the Google Sheet and its Apps Script are retired.** The hub is the rota master (since 2026-12-08) and nothing calls the Sheet or the script. Sections 3 to 5 below describe what is left to delete, not a half to move. `SHEET_SECRET` stays only for `POST /api/worship-docs` until the Resend inbound test passes and that route is removed; `SHEET_URL`, `SITE_HOOK_URL` and `/api/hook` are gone.

## The system in one picture

```
Hub Worker (SvelteKit + D1, the rota master) <--service binding--> Realtime Worker
   |                                                    (Durable Object + 5-minute cron)
   v
Volunteers' inboxes (Resend), phones (web push), calendar feeds
```

What moves: the Cloudflare half (two Workers, one D1 database, GitHub), the mail service account and its domain records, and the other accounts below. The old Google half (Sheet, Apps Script, forms, calendar) is only to be deleted.

## 1. Cloudflare

| Item                                             | What it does                                                                                                                                                                | Where it lives today                                                                                             |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Account                                          | Holds everything below, plus the account-level `workers.dev` subdomain                                                                                                      | The maintainer's personal account                                                                                |
| Worker `crestview-media-hub`                     | The hub: public pages, signed-in areas, `/api/pull`, sign-in                                                                                                                | Same account; deployed on every push to `main` by `.github/workflows/deploy.yml`                                 |
| Worker `crestview-hub-realtime`                  | Live "rota changed" pushes to open screens, and the 5-minute fallback pull                                                                                                  | Same account; deployed by `deploy.yml` when `workers/realtime/` changed                                          |
| D1 database `crestview-media-hub`                | The rota (master since 2026-12-08), sign-in accounts, checklist ticks, audit log, "Try a Sunday" enquiries, "I'll be there" confirmations, daily counts for the Report page | Same account; schema in `migrations/` (seven files)                                                              |
| Durable Object class `RotaRoom` (sidecar)        | Holds the open WebSockets; its alarm triggers the pull                                                                                                                      | Created by the sidecar's migration tag `v1`; no data worth keeping                                               |
| Cron trigger `*/5 * * * *` (sidecar)             | Rebuild the rota mirror every 5 minutes (the pull)                                                                                                                          | In `workers/realtime/wrangler.jsonc`, so it is recreated by a deploy                                             |
| Service bindings                                 | Hub reaches the sidecar as `REALTIME`; the sidecar reaches the hub as `APP`                                                                                                 | In the two `wrangler.jsonc` files; both Workers must be in one account                                           |
| `workers.dev` address                            | Today's public address and the sidecar's WebSocket address                                                                                                                  | Named in `vars` in `wrangler.jsonc`                                                                              |
| Custom domain                                    | Planned address on a church domain                                                                                                                                          | Not set up yet; plan in `docs/DOMAIN.md`                                                                         |
| Monitor "Crestview Media hub: Worker 5xx errors" | Emails the maintainer when the hub Worker answers 5 or more 5xx in 5 minutes                                                                                                | Same account, Observability, Monitors (dashboard only); recipient is the maintainer's email: change it on a move |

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
| `SHEET_SECRET`             | Hub                  | Kept only for `POST /api/worship-docs` (the script's Gmail import) until Nathan's Resend inbound test passes; then the route and this secret are removed. Delete the secret after that                       |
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
   migration 0045, so use the backup (or drop `search_fts`, export, and re-run that migration). Everything the Sheet held now lives in D1 and is in the daily backup. These hold things nothing else can rebuild:
   `checklist_ticks`, `audit`, `enquiries`, `confirmations`, `daily_stats`, and the Better Auth tables (`user`, `session`,
   `account`, `verification`, `passkey`, `rateLimit`). The rota tables (`people`, `services`,
   `away`, `draft`, `training`, `checklists`, `logs`, `meta`) come back with the restore, which includes them (the Sheet no longer exists to refill them).
5. Put the new database ID in `wrangler.jsonc`. Set the Worker secrets on the new
   Workers (re-enter them: secrets cannot be read back or exported).
6. Deploy the sidecar first, then the hub (the hub's service binding needs the sidecar to
   exist).
7. The new account has a different `workers.dev` subdomain, so `PUBLIC_ORIGIN`,
   `REALTIME_URL`, and the sidecar address all change. Do the custom domain first if you can: then only the host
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
| Repo for the rota Sheet's script and docs       | Source of the Apps Script (retired), kept as a record                                                     | A second private repo in the maintainer's account; archive it with the Sheet                                                                                                      |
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

## 3. Google: the Sheet and the Apps Script (retired 2026-12-09)

Nothing calls either of them. What Nathan still does:

- Set the inbound secrets (`RESEND_INBOUND_SECRET`, `WORSHIP_INBOUND_FROM`) and run the Resend inbound test (docs/REFERENCE.md "Resend inbound").
- Delete the `worshipTick` trigger and the web app deployment, then delete the Apps Script project and its other triggers.
- Delete the Worker secrets `SHEET_URL` and (after `/api/worship-docs` is removed) `SHEET_SECRET`.
- Archive the Sheet. Its Drive copies are a frozen record, never a restore source (docs/BACKUPS.md).

The Google Forms, the "Crestview AV Rota" calendar and the Gmail sending identity went with it: every email is the hub's, sent through the mail service.

## 4. Google Forms (retired)

The forms are closed and the hub links none. Nothing to move; delete them with the Sheet.

## 5. Calendar (retired)

The script's "Crestview AV Rota" invite calendar ended with the cutover. People use the hub's calendar feed (`/cal/<token>.ics`, docs/REFERENCE.md "Calendar feed"). Delete the old calendar with the Sheet.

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

| Tool                                         | Holds                                                                                            | Handover                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `wrangler login`                             | A login to the Cloudflare account                                                                | Log out; the new owner logs in. Use a church-held login or an account-scoped token, never a personal one |
| `.dev.vars` (gitignored)                     | Local test values for `NOTIFY_SECRET`, `BETTER_AUTH_SECRET`, `ADMIN_EMAILS`, `ROTA_SEED=fixture` | Dummy values only; delete on the old machine                                                             |
| Password manager "Crestview Media hub" items | The live secrets                                                                                 | Move to a church-held vault shared with two people                                                       |

## Order to move things in

1. Church makes its accounts: Google (Workspace or Gmail), Cloudflare, GitHub organization,
   a shared password vault. Two people on each.
2. Add the church as administrator on the current accounts. Nothing moves yet.
3. Put the hub on a church domain (`docs/DOMAIN.md`). Keep the old address alive.
4. Move GitHub (transfer the repo).
5. (Retired: there is no Google half to move.)
6. Move the mail service account if it is not already church-held.
7. Move Cloudflare (new D1, new Workers, secrets). Keep the old Workers up for rollback.
8. Rotate every secret to new values; record them only in the church vault.
9. Remove the maintainer's personal logins and personal calendar links.

Web push uses no account of its own: each browser's push service (Google, Apple, Mozilla,
Microsoft) takes the messages, signed with the VAPID pair. Moving the Worker means entering a
pair on the new one; with a new pair or a new address, people switch notifications on again.

## What to check afterwards

- [ ] Next Wednesday's email arrives once, from the church address, with reply-to working.
- [ ] A test sign-in email reaches an On-rota address and the link works on the new address.
- [ ] Change a Schedule cell: the hub updates within seconds and within five minutes at worst (cron).
- [ ] `/my` shows the live update dot or refresh; a ticked checklist step survives a reload.
- [ ] Hub `/admin` lists the old "Try a Sunday" enquiries (D1 import worked).
- [ ] `/robots.txt` and `/sitemap.xml` name the church address.
- [ ] The CI jobs `build` and `test` still gate merges.
- [ ] The password vault holds every secret named above and two people can open it.
