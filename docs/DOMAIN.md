# Moving the hub to a church address

Today the hub answers on its Cloudflare `workers.dev` address. This page is the plan for
moving it to a subdomain of the church's own domain, written as `media.<church-domain>`.
The app side is already one setting (`PUBLIC_ORIGIN`); the rest is DNS.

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
5. Apps Script: change the Script property `SITE_HOOK_URL` to
   `https://media.<church-domain>/api/hook` (the property is read in `modules/site.gs`
   in the rota repo; `docs/sheet-contract.md` describes the hook as `POST https://<hub>/api/hook`
   and is unchanged). Until that is done the Sheet keeps telling the old address, which still
   works because it stays deployed, so there is no gap. Then change a cell and watch the
   new address update.
6. Leave `EXTRA_ORIGINS` for a few weeks. Remove it, redeploy, and the old address stops
   signing people in.
7. Turnstile (README "Bot check (Turnstile)"): the widget "Crestview Media hub forms" already
   lists `media.<church-domain>` beside the `workers.dev` address, so the sign-up and sign-in
   forms work on the new address from the first minute. Keep both hostnames on the widget while
   `EXTRA_ORIGINS` names the old one; the server accepts a token only from a hostname in
   `PUBLIC_ORIGIN` or `EXTRA_ORIGINS`. If the church domain turns out different, add it to the
   widget (Cloudflare dashboard, Turnstile, the widget, Hostname Management) BEFORE step 3.
8. Emails load the Media Team logo from `<address>/email/media-team-logo.png`. Emails sent
   before the move keep asking the old address for it, so check the old address still serves
   that file before retiring it, and point the Sheet's script at the new address.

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
