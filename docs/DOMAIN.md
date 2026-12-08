# Moving the hub to a church address

The hub moved to `https://media.crestviewchurch.com` on 2026-12-08 (Case B below: Cloudflare for
SaaS on the studio zone, the church's CNAME `media` to `hub-origin.nixoncreativestudio.com`).
`PUBLIC_ORIGIN` is the new address and `EXTRA_ORIGINS` keeps the old `workers.dev` address
working for the settling weeks (Step 2, item 6). This page is the record of how, written with
`media.<church-domain>` for the new address.

The current address lives in two places only: the `vars` block in `wrangler.jsonc`
(`PUBLIC_ORIGIN`, and `REALTIME_URL` for the live-update sidecar) and this paragraph. Nothing
else in the code names it. The uptime check (`.github/workflows/health.yml`) reads
`PUBLIC_ORIGIN` from `wrangler.jsonc` too, so it follows a move.

## What the settings do

| Setting (`vars` in `wrangler.jsonc`) | Meaning                                                                                                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_ORIGIN`                      | The address people use, no trailing slash. Canonical and Open Graph tags, the sitemap and `robots.txt` use it, and it is always trusted for sign-in.                      |
| `EXTRA_ORIGINS`                      | Comma list of other addresses that must keep working, normally the old one during a change-over. Trusted for sign-in too.                                                 |
| `REALTIME_URL`                       | The sidecar Worker's WebSocket address (`wss://.../ws`). It stays on `workers.dev` unless the sidecar gets its own domain; browsers may open a WebSocket to another host. |

Sign-in links and passkeys are built from the address the person actually opened, so each
address signs in on its own host. Preview URLs and `localhost` keep working as before.

## Step 1: get `media.<church-domain>` pointing at the Worker

Pick the case that matches where the church's DNS is.

### Case A: the church's domain is a zone in the same Cloudflare account as the Worker

Use a Workers Custom Domain (docs: <https://developers.cloudflare.com/workers/configuration/routing/custom-domains/>).

1. In `wrangler.jsonc` add:

   ```jsonc
   "routes": [{ "pattern": "media.<church-domain>", "custom_domain": true }]
   ```

   or in the dashboard: Workers & Pages, `crestview-media-hub`, Settings, Domains & Routes,
   Add, Custom Domain.

2. Cloudflare creates the DNS record for you (it points straight at the Worker) and issues
   an Advanced Certificate for the hostname with no separate subscription. Nothing to
   create by hand.
3. Limits from the docs: the hostname must not already have a CNAME record, and the zone
   must be one you own in Cloudflare. The match is exact (no wildcards). Deleting a Custom
   Domain later does not delete its certificate; remove that by hand.

Do not add a hand-made CNAME for the same name; it blocks the Custom Domain.

### Case B: the church's DNS stays at another provider

A plain CNAME from `media.<church-domain>` to the `workers.dev` address is not a supported
route: the Custom Domains page requires a zone you own in Cloudflare, and Cloudflare's own
error page for CNAMEs between accounts (1014, "CNAME Cross-User Banned") points at
Cloudflare for SaaS as the fix. I did not find a page that tests `workers.dev` specifically,
so treat a plain CNAME as unproven and do not plan around it.

Subdomain-only zones (making `media.<church-domain>` its own zone while the parent stays
elsewhere) are Enterprise only. They are not available on Free, Pro or Business
(<https://developers.cloudflare.com/dns/zone-setups/subdomain-setup/>).

What does work without Enterprise:

1. **Cloudflare for SaaS custom hostname (recommended).** It is available on the Free plan
   with 100 custom hostnames included
   (<https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/>).
   Set it up in a zone Nathan controls (any domain he owns on Cloudflare):
   - Add a fallback origin: a proxied, originless DNS record such as `AAAA 100::` on a
     helper name in that zone.
   - Add a Workers route on that zone, `*/*` pointing at `crestview-media-hub`
     (<https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/worker-as-origin/>).
     Add a more specific route with Worker set to None for any hostname in that zone that
     should not reach the hub.
   - Add `media.<church-domain>` as a custom hostname in that zone, then give the church's
     DNS host one CNAME: `media` to the CNAME target Cloudflare shows (the helper name).
   - Certificate and hostname validation: Cloudflare lists HTTP (automatic), TXT and
     delegated validation
     (<https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/>).
     The hostname is ready when its status and its certificate status both read `active`.
     With automatic validation, a short outage after the CNAME is added is possible, so do
     it when no service is running.
   - The Worker sees the custom hostname as the request address, which is what the app's
     per-request sign-in origin expects. The Worker-as-origin page implies this but does not
     state it outright, so confirm with one test sign-in on the new address before telling
     anyone.
2. **Move the domain's nameservers to Cloudflare.** Then it is Case A. This is the church's
   decision, since it moves all of its DNS.

## Step 2: app side, in this order

1. Set `PUBLIC_ORIGIN` to `https://media.<church-domain>` and `EXTRA_ORIGINS` to the old
   `workers.dev` origin, in `wrangler.jsonc`.
2. Delete `.svelte-kit`, run `npm run gen` and commit `worker-configuration.d.ts`.
3. Run the gates, then `npx wrangler deploy` (add the `routes` entry first in Case A).
4. Open the new address and check: home page, a public page's source shows the new
   `canonical`, `/robots.txt` and `/sitemap.xml` name the new host, sign in with an email
   link, and `/my` shows live updates.
5. Apps Script, AT THE SAME TIME AS THE DEPLOY, not after: change the Script property
   `SITE_HOOK_URL` to `https://media.<church-domain>/api/hook` (`docs/sheet-contract.md`
   describes the hook as `POST https://<hub>/api/hook` and is unchanged). The script takes the
   hub's address from this one property for more than the hook: `sendSignIn` refuses any link
   that is not on that address ("the link must be on the Media hub"), and the email logo, the
   slim emails' links and the enquiry email's link are built from it. So until it changes,
   nobody signing in on the new address gets a code (seen on 2026-12-08), and once it changes a
   sign-in started on the old address is refused instead. Then change a cell and watch the new
   address update.
6. Keep `EXTRA_ORIGINS` naming the old address: it is what the redirect below keys on (and it
   keeps Turnstile tokens and sign-in origins from the old host trusted while it still answers).
   Remove it only when the old address is closed ("After the switch", item 4).
7. Turnstile (docs/REFERENCE.md "Bot check (Turnstile)"): the widget "Crestview Media hub forms" already
   lists `media.<church-domain>` beside the `workers.dev` address, so the sign-up and sign-in
   forms work on the new address from the first minute. Keep both hostnames on the widget while
   `EXTRA_ORIGINS` names the old one; the server accepts a token only from a hostname in
   `PUBLIC_ORIGIN` or `EXTRA_ORIGINS`. If the church domain turns out different, add it to the
   widget (Cloudflare dashboard, Turnstile, the widget, Hostname Management) BEFORE step 3.
8. Web Analytics: in the Cloudflare dashboard (Analytics, Web analytics, Add a site) add
   `media.<church-domain>` as its own site and copy its token into `ANALYTICS_SITES` in
   `src/lib/server/web-analytics.ts` beside the `workers.dev` line (a host not listed gets no
   beacon). If the church's zone is on this Cloudflare account, turn its automatic setup OFF: the
   app adds the beacon itself, public pages only. Deploy, then check home's source has the
   `cloudflareinsights` script and `/my` does not. Drop the old line when the old address retires.
9. Emails load the Media Team logo from `<address>/email/media-team-logo.png`. Emails sent
   before the move keep asking the old address for it, so check the old address still serves
   that file before retiring it, and point the Sheet's script at the new address.
10. The SaaS zone's own settings apply to the custom hostname: the hostname rides on
    `nixoncreativestudio.com`, so that zone's Scrape Shield, speed and security switches run on
    the hub's traffic even though `workers.dev` never had them. On 2026-12-08 the zone's Hotlink
    Protection refused every picture with a same-host Referer (error 1011, a plain 403), so no
    photo showed on the new address while `curl` without a Referer saw 200. The fix is one
    Configuration Rule in that zone, "Crestview hub: hotlink off" (Rules, Configuration Rules;
    match `http.host eq "media.<church-domain>"`): Hotlink Protection, Browser Integrity Check,
    Email Obfuscation and Rocket Loader off, RUM and Zaraz disabled, so the hub behaves as it
    did on `workers.dev` and the studio site keeps its settings. After any change to that zone,
    fetch a `/media/...` picture with `-H "Referer: https://media.<church-domain>/"` and check
    for 200.

### Redirecting the old address

Since 2026-12-08 (Nathan) the old `workers.dev` address answers every GET and HEAD with a 301 to
the same path and query on `PUBLIC_ORIGIN` (`oldAddressRedirect` in `src/lib/server/origin.ts`,
the first thing `handle` in `hooks.server.ts` does; marked `private` so the edge never keeps it).
What stays on the old host, on purpose:

- `/api/*`: machine callers (the desktop companion's bearer token would be dropped on a
  cross-host redirect; the Sheet's script posts to the new address since item 5).
- Every other method (POST and so on): a redirected form post would fail SvelteKit's origin check.
- Static files (`/_app/`, `/share/`, `/email/`, `/photos/`): the assets binding answers them before
  the Worker runs, so emails sent before the move still load their logo.

The Worker's edge cache does not tell the two hosts apart: once the new address's home page is
kept, the old address is answered with that copy before the Worker runs, so the 301 never
happens for a kept public page (seen 2026-12-08). The browser finishes the job: `hooks.client.ts`
calls `oldAddressMove` (`src/lib/old-address.ts`), and a page on a `*.workers.dev` host whose
canonical address is elsewhere replaces itself with the same path there. Only `workers.dev`, so
localhost and dev builds (which carry the live canonical) never jump.

Sessions do not move with the redirect (cookies belong to a host): people sign in once on the new
address. Bookmarks, old email links (`/go/...`) and calendar feed links (`/cal/...`) land on the
same page there.

### After the switch: edge protection

Written for the Cloudflare for SaaS route (Case B, option 1) with the zone
`nixoncreativestudio.com` and the custom hostname `media.crestviewchurch.com`. All of it is
free-plan dashboard work in that zone; nothing here changes the app. Do it once the new
address is live and signed in on, not before.

Done 2026-12-08 (items 1 to 3; item 4 waits): the zone's one rate limiting rule is now
"Crestview hub: sign-in and /try POSTs" (it replaced a "Leaked credential check" rule, which only
matters for password logins and the studio site has none; Nathan's call), the Free Managed
Ruleset is deployed for `http.host eq "media.crestviewchurch.com"` only (it was not deployed on
the zone at all, so the studio's hosts are unchanged), and `bot_management` reads
`fight_mode: false, enable_js: false`. Checked after: public sweep clean, the Sheet's signed
calls still reach the app (401 from the app, not the edge), one sign-in POST reaches the app.
The zone also has an "AI Crawl Control" custom rule that blocks a list of AI crawlers by user
agent on every host, the hub included; link previews (`facebookexternalhit`, Slack, WhatsApp,
Google) are not on it.

1. **One rate limiting rule.** The Free plan has one rule. Security, WAF, Rate limiting rules,
   Create:
   - Match (Edit expression):

     ```text
     http.host eq "media.crestviewchurch.com" and http.request.method eq "POST"
     and (starts_with(http.request.uri.path, "/sign-in") or http.request.uri.path eq "/try")
     ```

   - Count by IP, a short period (10 seconds is the Free choice), a threshold well above a
     person typing (for example 10), action Block for the period.
   - This sits in front of the app's own limits (`signin-limits.ts`, the `/try` per-sender and
     daily caps), which stay. Check after: sign in once with a code and send one test
     enquiry with `SITE_ENQUIRY_TEST` on (docs/REFERENCE.md "Sign-up form"); both must still work.
2. **Cloudflare Free Managed Ruleset.** Security, WAF, Managed rules: make sure the free
   managed ruleset is deployed for the zone (it is on by default on new zones). It covers the
   custom hostname because the traffic comes through this zone.
3. **Leave Bot Fight Mode and JavaScript Detections OFF.** Bot Fight Mode cannot be skipped
   per path, so it would challenge the Sheet's signed calls (`/api/hook`, `/api/links`,
   `/api/emails`, `/api/worship-docs`) and phones' service worker fetches. JavaScript
   Detections is a separate switch that stays on after Bot Fight Mode is turned off and
   injects a script into every HTML page (which a Content-Security-Policy would also block).
   Check both after any change in Security, Settings; the dashboard on Free only shows the
   first, so read the zone's `bot_management` object and confirm `enable_js` is `false`. The
   vault gotcha `gotchas/cloudflare-js-detections-outlives-bot-fight-mode.md` has the call.
   Bots on the forms are handled by the app (the trap field, the limits, and Turnstile once it
   is on), not the edge.
4. **Close the old address after a settling period** (the same few weeks as step 6, once
   `EXTRA_ORIGINS` is empty and nobody uses the old address). The edge rules above only run
   on the custom hostname: the `workers.dev` address and preview URLs reach the Worker
   without them. In `wrangler.jsonc` set `"workers_dev": false` (`"preview_urls"` is already `false`, since 2026-12-04),
   delete `.svelte-kit`, run `npm run gen`, run the gates and merge (the deploy workflow
   ships it). Before that, check the old address is no longer needed for anything:
   `EXTRA_ORIGINS` is empty, `SITE_HOOK_URL` and the email logo point at the new address
   (steps 5 and 7), and `REALTIME_URL` is unaffected (it is the sidecar's own address, and
   the sidecar reaches the hub through its service binding `APP`, not the old address).
   After deploying, open the old address: it should answer with Cloudflare's "not found",
   and the new address should sign in as before. Rollback: set both back to `true` and
   merge again.

## What people will notice

- **Passkeys.** A passkey is tied to the hostname it was created on (the app sets the
  WebAuthn relying party ID to the host). Passkeys made on the `workers.dev` address do
  not work on `media.<church-domain>`. People sign in once with an email link on the new
  address; the welcome screen then offers to add a passkey again. Their old passkeys can stay; they keep
  working on the old address while it is up.
- **Sessions.** Cookies belong to one host, so everyone is signed out on the new address
  and signs in once with an email link. The old address keeps its own sessions.
- **Sign-in emails.** The link in the email uses the address the person asked from. Someone
  who asks from the old address gets an old-address link until it is retired.
- **Calendar files.** `this-sunday.ics` and `/my/calendar.ics` are downloads, not
  subscriptions, and contain no web addresses. The event IDs end in `@crestview-media-hub`
  and are deliberately not tied to the host, so an event added before the move and one added
  after are the same event. Nothing to redo.
- **Home-screen icons.** An app added to the home screen from the old address stays on the
  old address. People remove it and add it again from the new one.
- **Bookmarks and shared links** to the old address keep working while it stays up. To send
  people across, tell them in the usual team message.
- **Share cards** (DESIGN.md "Share cards") need no redraw: no card has the address drawn
  in, and the tags follow `PUBLIC_ORIGIN`. Links shared before the move keep the preview the
  chat app saved. To refresh a public page's preview on Facebook or LinkedIn after the move,
  paste the new address into their sharing debugger (Facebook Sharing Debugger, LinkedIn Post
  Inspector) once.

## Rollback

1. Set `PUBLIC_ORIGIN` back to the `workers.dev` address and empty `EXTRA_ORIGINS`.
2. Redeploy.
3. Set `SITE_HOOK_URL` back to `https://<workers.dev address>/api/hook`.
4. Optionally remove the Custom Domain, or the custom hostname and the church's CNAME.
   The old address never stopped working, so people on it are unaffected.

## Sources

- Workers Custom Domains: <https://developers.cloudflare.com/workers/configuration/routing/custom-domains/>
- Subdomain setup (Enterprise): <https://developers.cloudflare.com/dns/zone-setups/subdomain-setup/>
- Cloudflare for SaaS: <https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/>, <https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/>
- Worker as origin: <https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/worker-as-origin/>
- Error 1014: <https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-1xxx-errors/error-1014>
