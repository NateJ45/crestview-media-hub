// Cloudflare Web Analytics on the public pages only (docs/REFERENCE.md "Web analytics"). It counts page views
// and load speed, sets no cookies and keeps no one's identity; the privacy page's built-in words
// (src/lib/privacy.ts) say so. The beacon goes into the server-rendered page through the hook's
// transformPageChunk, so it loads only on a full page load of a listed public path, never on the
// signed-in areas, `/go`, `/preview` or sign-in. `spa: false` stops it counting the in-app moves
// that follow (home, sign in, then `/my` would otherwise be reported). `defer`: never blocks paint.
//
// Off unless the Worker secret WEB_ANALYTICS is exactly "on" (docs/SWITCH.md "Web analytics"): the
// published privacy page has to say so first.
//
// One site per host in the Cloudflare account. The token is public by design (it sits in every
// page's HTML). A host not listed here (local dev, previews) gets no beacon. Moving the address:
// docs/DOMAIN.md Step 2 says what to add.

/** Host -> Web Analytics site token. */
export const ANALYTICS_SITES: Readonly<Record<string, string>> = {
	'media.crestviewchurch.com': 'f79c59509c1b42d7a4ab18fc655be5b5',
	'crestview-media-hub.nathanjnixon86.workers.dev': '47fc29cb1d7847e48fa8bf8efe31bc7e'
};

/** The public pages that carry the beacon: the landing page and its four pages, and privacy. */
export const ANALYTICS_PATHS: ReadonlySet<string> = new Set([
	'/',
	'/av',
	'/creative',
	'/worship',
	'/watch',
	'/learn',
	'/try',
	'/privacy'
]);

/** The hub's starter that adds the beacon once the page is shown (never while prerendered). */
export const BEACON_STARTER = '/cf-beacon.js';

/** The placeholder in src/app.html that the beacon replaces (or that is removed). */
export const ANALYTICS_MARK = '%analytics%';

/** Whether the beacon is switched on: the Worker secret WEB_ANALYTICS is exactly "on". */
export function analyticsOn(env: { WEB_ANALYTICS?: string }): boolean {
	return env.WEB_ANALYTICS === 'on';
}

/** The beacon tag for this request, or '' when it is off or this host or path gets none. */
export function analyticsTag(url: URL, on: boolean): string {
	if (!on) return '';
	const token = ANALYTICS_SITES[url.hostname];
	const path = url.pathname.replace(/\/+$/, '') || '/';
	if (!token || !ANALYTICS_PATHS.has(path)) return '';
	const config = JSON.stringify({ token, spa: false });
	// A small starter of the hub's own (static/cf-beacon.js) adds Cloudflare's beacon once the page
	// is shown, so a prerendered page nobody opens is never counted (src/lib/speculation.ts).
	return `<script defer src="${BEACON_STARTER}" data-cf-beacon='${config}'></script>`;
}

/** Fills or clears the placeholder in a page chunk. */
export function applyAnalyticsToHtml(html: string, tag: string): string {
	return html.includes(ANALYTICS_MARK) ? html.replace(ANALYTICS_MARK, tag) : html;
}
