// Browser security headers for every response the Worker sends (docs/REFERENCE.md "Security headers").
// Set once in hooks.server.ts, and only where a route has not set its own: the file routes'
// nosniff, the guide SVG sandbox CSP, /go's same-origin referrer and /cal's no-referrer win.

import { SPECULATION_HEADER } from './speculation.js';

// Powerful features the hub never uses. Fullscreen, autoplay, clipboard, picture in picture,
// wake lock, web share and passkeys are left out on purpose: their default (this page, plus
// what an iframe's `allow` hands the Subsplash, YouTube and Vimeo players) is what the hub needs.
// Fullscreen stays at that default on purpose: a list naming only the chat players would take it
// from the Watch page's Subsplash player, whose host is a Hub setting.
export const PERMISSIONS_POLICY = [
	'accelerometer=()',
	'bluetooth=()',
	'browsing-topics=()',
	// The hub's own pages only: the chat + sheet's Camera tile (`<input capture>`, build A1).
	'camera=(self)',
	'display-capture=()',
	'geolocation=()',
	'gyroscope=()',
	'hid=()',
	'magnetometer=()',
	// The hub's own pages only (voice rooms, live captions, voice search), never a framed player.
	'microphone=(self)',
	'midi=()',
	'payment=()',
	'serial=()',
	'usb=()'
].join(', ');

// Where browsers send Content-Security-Policy reports (the `report-uri` directive and the
// /csp-report route). A path on the hub itself, so a change of address needs nothing here.
export const CSP_REPORT_PATH = '/csp-report';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** HTTPS and not a local machine: HSTS would pin a dev browser to https://localhost. */
export function wantsHsts(url: URL): boolean {
	if (url.protocol !== 'https:') return false;
	return !LOCAL_HOSTS.has(url.hostname) && !url.hostname.endsWith('.localhost');
}

/**
 * The basic headers, each only if the response does not carry it already. SAMEORIGIN, not
 * DENY: the page editor's preview (`PreviewFrame`) and the library's file viewer (`DocViewer`)
 * frame the hub's own pages. No other site may frame it.
 */
export function securityHeaders(h: Headers, url: URL, opts: { speculation?: boolean } = {}): void {
	const put = (name: string, value: string) => {
		if (!h.has(name)) h.set(name, value);
	};
	put('x-content-type-options', 'nosniff');
	put('referrer-policy', 'strict-origin-when-cross-origin');
	put('x-frame-options', 'SAMEORIGIN');
	put('cross-origin-opener-policy', 'same-origin');
	put('permissions-policy', PERMISSIONS_POLICY);
	if (wantsHsts(url)) put('strict-transport-security', 'max-age=31536000; includeSubDomains');
	// A route with its own CSP (the guide SVG sandbox) keeps it; every other response gets
	// frame-ancestors enforced now. The page CSP itself is enforced (src/lib/csp.ts, docs/REFERENCE.md "Security headers").
	put('content-security-policy', "frame-ancestors 'self'");
	// Public pages loaded before the tap (src/lib/speculation.ts): signed-out public pages only.
	if (opts.speculation) put('speculation-rules', SPECULATION_HEADER);
}
