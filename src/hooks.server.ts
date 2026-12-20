// Every request: Better Auth's own routes under /api/auth, then who is signed in, then the
// browser security headers (src/lib/security-headers.ts). Only files served by Workers assets
// (static/ and the build's /_app files) never reach this.
import { building } from '$app/env';
import { cache, env, waitUntil } from 'cloudflare:workers';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import {
	SLOW_MS,
	instrumentD1,
	sessionBookmark,
	setBatching,
	startSession,
	setSharedCache,
	timingFor,
	simulateD1Latency,
	withTiming
} from '#lib/server/timing.js';
import { loadCatalog } from '#lib/server/catalog.js';
import { loadTeamFeatures, loadTeamNames } from '#lib/server/teams-db.js';
import { can, isPastorOnly, pastorMayWrite } from '#lib/capabilities.js';
import { isPreviewWrite, previewBack } from '#lib/home/preview.js';
import { hasAuthCookie, isAuthRoute, loadAuth } from '#lib/server/auth-lazy.js';
import { goHeaders, notSwitchedOn } from '#lib/server/go-links.js';
import { ownerMark } from '#lib/server/owner-mark.js';
import { viewerHeaders } from '#lib/sw/cache.js';
import { expectViewer, resolveViewer, sessionOf } from '#lib/server/viewer.js';
import { setActor, withActorScope } from '#lib/server/actor.js';
import { CSP_REPORT_PATH, securityHeaders } from '#lib/security-headers.js';
import { wantsSpeculation } from '#lib/speculation.js';
import { edgeCacheHeaders, purgePublic, purgesEdge } from '#lib/server/edge-cache.js';
import { oldAddressRedirect } from '#lib/server/origin.js';
import { clearShortCache, deferAfter, setBackground } from '#lib/server/short-cache.js';
import { BOOKMARK_COOKIE, bookmarkCookie, sessionStart } from '#lib/server/d1-session.js';

// The rail's short cache answers a just-expired entry at once and rebuilds it after the response.
setBackground((p) => waitUntil(p));

import { HINT_COOKIE } from '#lib/team-hint.js';
import { TEXT_COOKIE, applyTextSizeToHtml, parseTextSize } from '#lib/text-size.js';
import { THEME_COOKIE, applyThemeToHtml, parseTheme } from '#lib/theme.js';
import { applyLookToHtml, lookFor } from '#lib/look.js';
import { analyticsOn, analyticsTag, applyAnalyticsToHtml } from '#lib/server/web-analytics.js';

type Event = Parameters<Handle>[0]['event'];
type Resolve = Parameters<Handle>[0]['resolve'];

// Every request runs inside a timing store (src/lib/server/timing.ts): the response carries
// Server-Timing (D1 calls and time) for signed-in requests only, and a slow one leaves a log line
// with counts only.
export const handle: Handle = ({ event, resolve }) => {
	// The old address sends people to the new one (docs/DOMAIN.md "Redirecting the old address").
	const moved = oldAddressRedirect(env, event.url, event.request.method);
	if (moved)
		return new Response(null, {
			status: 301,
			headers: { location: moved, 'cache-control': 'private, max-age=0' }
		});
	return withActorScope(() => handleTimed({ event, resolve }));
};

const handleTimed: Handle = ({ event, resolve }) =>
	withTiming(async (timing) => {
		const done = await deferAfter(() => handleRequest(event, resolve));
		let res = done.value;
		// Rebuilds of the rail's short cache start now, after the response is built (short-cache.ts).
		if (done.jobs.length) waitUntil(Promise.allSettled(done.jobs.map((job) => job())));
		if (building) return res;
		// The person's D1 bookmark (d1-session.ts): kept when it moved on, removed after signing out.
		const mark = bookmarkCookie(
			event.cookies.get(BOOKMARK_COOKIE),
			sessionBookmark(timing),
			hasAuthCookie(event.request.headers)
		);
		try {
			const value = timingFor(timing, !!event.locals.user);
			if (value) res.headers.set('server-timing', value);
			if (mark) res.headers.append('set-cookie', mark);
		} catch {
			// An immutable response (a fetch passed straight through): copy it so it still gets the
			// security headers below.
			res = new Response(res.body, res);
			if (mark) res.headers.append('set-cookie', mark);
		}
		// Only where a route has not set its own (file routes, the guide SVG sandbox, /go, /cal).
		securityHeaders(res.headers, event.url, {
			speculation: wantsSpeculation({
				method: event.request.method,
				routeId: event.route.id,
				signedIn: !!event.locals.user,
				status: res.status,
				contentType: res.headers.get('content-type')
			})
		});
		// The edge cache (src/lib/server/edge-cache.ts): kept only for signed-out public pages and
		// public files, everything else private; a leaders' write clears what the edge keeps.
		const edge = {
			method: event.request.method,
			routeId: event.route.id,
			signedIn: !!event.locals.user
		};
		edgeCacheHeaders(res.headers, res.status, {
			...edge,
			cookie: event.request.headers.get('cookie'),
			authorization: event.request.headers.get('authorization'),
			isData: event.isDataRequest
		});
		if (purgesEdge(edge, res.status)) waitUntil(purgePublic(cache));
		const ms = Date.now() - timing.start;
		if (ms > SLOW_MS)
			console.log(
				JSON.stringify({
					slow: event.route.id ?? 'unmatched',
					method: event.request.method,
					ms,
					queries: timing.queries,
					dbMs: Math.round(timing.dbWait)
				})
			);
		return res;
	});

// Route id, status and message only: never the URL's query, a person or a form field.
// Logs crashes (kind 'unknown') and framework errors of 500 and up; not 404s or validation.
export const handleError: HandleServerError = ({ kind, error, event }) => {
	const status = kind === 'framework' ? error.status : kind === 'unknown' ? 500 : 0;
	if (status < 500) return;
	console.error(
		JSON.stringify({
			error: event.route.id ?? 'unmatched',
			status,
			message: error instanceof Error ? error.message : kind
		})
	);
};

async function handleRequest(event: Event, resolve: Resolve): Promise<Response> {
	event.locals.user = null;
	event.locals.rota = null;
	event.locals.role = null;
	event.locals.roles = [];
	event.locals.shared = false;
	event.locals.onRota = false;
	event.locals.actor = null;
	event.locals.children = [];
	event.locals.guardianOnly = false;
	event.locals.theme = null;
	event.locals.text = null;
	if (building)
		return resolve(event, { transformPageChunk: ({ html }) => applyAnalyticsToHtml(html, '') });
	instrumentD1(env.DB);
	// Read replication (d1-session.ts, timing.ts): every statement of this request goes through one
	// D1 session, from the person's bookmark, the primary when signed in without one, else anywhere.
	startSession(
		env.DB,
		sessionStart(event.cookies.get(BOOKMARK_COOKIE), hasAuthCookie(event.request.headers))
	);
	// Measuring locally only: D1_SIM_MS in .dev.vars, and only for a localhost request.
	const local = event.url.hostname === '127.0.0.1' || event.url.hostname === 'localhost';
	setSharedCache(
		!local || (env as unknown as Record<string, string | undefined>).SHARED_CACHE !== 'off'
	);
	// Batching reads started together (timing.ts) is OFF: no gain live (docs/PERFORMANCE.md).
	// D1_BATCH=on (.dev.vars locally, a Worker secret live) turns it on to measure again.
	setBatching((env as unknown as Record<string, string | undefined>).D1_BATCH === 'on');
	simulateD1Latency(
		local ? Number((env as unknown as Record<string, string | undefined>).D1_SIM_MS) || 0 : 0
	);

	// CSP reports (src/routes/csp-report): no sign-in and no D1.
	if (event.url.pathname === CSP_REPORT_PATH) return resolve(event);

	// Current for this request, each shared-cached: the places and services' own words (catalog.ts),
	// the teams' own words (the `teams` table) and which parts each team has (`team_features`). None
	// needs another, so on a fresh Worker they are one wait, not three, and the sign-in code
	// (below) loads beside them.
	const words = Promise.all([loadCatalog(env.DB), loadTeamNames(env.DB), loadTeamFeatures(env.DB)]);

	// One-tap email links (go-links.ts): off without LINK_SECRET, and never cached or indexed.
	const isGo = event.url.pathname.startsWith('/go/');
	if (isGo && !env.LINK_SECRET) return notSwitchedOn();

	// Better Auth is loaded only for its own routes and for a request with a sign-in cookie: a
	// signed-out public page never pays for it (auth-lazy.ts, docs/PERFORMANCE.md "Worker startup").
	const authRoute = isAuthRoute(event.url.pathname);
	// The session check, and the access reads for someone this Worker knows, start here too: before,
	// they were three to five waits one after another in front of every signed-in page. What they
	// find is still decided in `resolveViewer`, once the words it needs are in.
	const signedIn = !authRoute && hasAuthCookie(event.request.headers);
	if (signedIn) expectViewer(env.DB, event.request.headers);
	const authP =
		authRoute || hasAuthCookie(event.request.headers) ? loadAuth(event.url.origin) : null;
	const asked = signedIn
		? (authP as NonNullable<typeof authP>).then((a) => sessionOf(a, event.request.headers))
		: undefined;
	asked?.catch(() => {}); // awaited in resolveViewer; never an unhandled rejection before that
	const [auth] = await Promise.all([authP, words]);
	if (auth && authRoute) {
		// Sign-in and sign-out change the sign-in list the overview counts: forget the short cache.
		const authWrite = event.request.method !== 'GET' && event.request.method !== 'HEAD';
		if (authWrite) clearShortCache();
		const res = await auth.handler(event.request);
		if (authWrite) clearShortCache();
		return res;
	}

	const viewer = auth
		? await resolveViewer(auth, env.DB, event.request.headers, env.ADMIN_EMAILS, asked)
		: null;
	if (viewer) {
		event.locals.user = viewer.user;
		event.locals.rota = viewer.rota;
		event.locals.role = viewer.role;
		event.locals.roles = viewer.roles;
		event.locals.shared = viewer.shared;
		event.locals.onRota = viewer.onRota;
		// A guardian looking at a child's hub (docs/GUARDIANS-PLAN.md): the audit log keeps who
		// really pressed (src/lib/server/actor.ts).
		event.locals.actor = viewer.actor;
		event.locals.children = viewer.children;
		event.locals.guardianOnly = viewer.guardianOnly;
		setActor(viewer.actor?.key ?? null);
		// "Show this home as of" (src/lib/home/preview.ts) is read only: a coordinator's write
		// sent from a previewed home is refused here, whatever route it hits.
		if (
			can(viewer.roles, 'rota.read') &&
			isPreviewWrite(event.request.method, event.request.headers.get('referer'), event.url.origin)
		) {
			// A plain form post goes back to the previewed home with a notice, never raw JSON.
			const back = (event.request.headers.get('accept') ?? '').includes('text/html')
				? previewBack(event.request.headers.get('referer'), event.url.origin)
				: null;
			if (back) return new Response(null, { status: 303, headers: { location: back } });
			return Response.json(
				{ message: 'This is a preview. Nothing you press here is saved.' },
				{ status: 403 }
			);
		}
		// A pastor reads every team and changes nothing but their own chat and settings
		// (capabilities.ts `isPastorOnly`, `pastorMayWrite`): one refusal here, whatever route.
		if (
			event.request.method !== 'GET' &&
			event.request.method !== 'HEAD' &&
			isPastorOnly(viewer.roles) &&
			!pastorMayWrite(event.url.pathname)
		) {
			return Response.json(
				{ message: 'Pastors can see this but not change it. Ask a leader.' },
				{ status: 403 }
			);
		}
	}
	const hint = event.cookies.get(HINT_COOKIE);
	if (viewer && hint !== '1') {
		// On a shared computer the hint ends with the browser, like the session.
		event.cookies.set(HINT_COOKIE, '1', {
			path: '/',
			httpOnly: false,
			sameSite: 'lax',
			...(viewer.shared ? {} : { maxAge: 60 * 60 * 24 * 180 })
		});
	} else if (!viewer && hint) {
		event.cookies.delete(HINT_COOKIE, { path: '/' });
	}
	// The device-theme choice goes into the first paint (src/lib/theme.ts); a bad value = system.
	const theme = parseTheme(event.cookies.get(THEME_COOKIE));
	event.locals.theme = theme;
	const text = parseTextSize(event.cookies.get(TEXT_COOKIE));
	event.locals.text = text;
	// A write may change what the rail counts: forget the few seconds it remembers, before and
	// after, so the next page load (the form's own re-render included) reads fresh numbers.
	const writes = event.request.method !== 'GET' && event.request.method !== 'HEAD';
	if (writes) clearShortCache();
	// Web Analytics: switch on, public pages only, by host and path (docs/REFERENCE.md "Web analytics").
	const beacon = analyticsTag(event.url, analyticsOn(env));
	// The hub look on the signed-in app, the warmer look on public pages (src/lib/look.ts).
	const look = lookFor(event.route.id);
	const res = await resolve(event, {
		transformPageChunk: ({ html }) =>
			applyAnalyticsToHtml(
				applyTextSizeToHtml(applyThemeToHtml(applyLookToHtml(html, look), theme, look), text),
				beacon
			)
	});
	if (writes) clearShortCache();
	if (isGo) goHeaders(res.headers);
	// Whose page this is, for the service worker: it never shows one person's saved pages to
	// another (src/lib/sw/cache.ts). An opaque mark, not an id, name or email. On a shared
	// computer it also says so, and the worker then keeps nothing.
	if (viewer)
		for (const [k, v] of viewerHeaders(
			// A guardian's own hub and each child's are different pages: never one saved copy.
			await ownerMark(viewer.actor ? `${viewer.user.id}:${viewer.rota}` : viewer.user.id),
			viewer.shared
		))
			res.headers.set(k, v);
	return res;
}
