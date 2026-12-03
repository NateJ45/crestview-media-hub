// Every request: Better Auth's own routes under /api/auth, then who is signed in.
// Public pages are prerendered and served as static files, so they never reach this;
// they learn "signed in" from the readable cv_team hint cookie set here.
import { building } from '$app/env';
import { env } from 'cloudflare:workers';
import { awayHubOn } from '#lib/away-dates.js';
import { hubAway } from '#lib/server/away-store.js';
import { isAuthPath } from 'better-auth/svelte-kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { can } from '#lib/capabilities.js';
import { isPreviewWrite, previewBack } from '#lib/home/preview.js';
import { getAuth } from '#lib/server/auth-instance.js';
import { goHeaders, notSwitchedOn } from '#lib/server/go-links.js';
import { ownerMark } from '#lib/server/owner-mark.js';
import { OWNER_HEADER } from '#lib/sw/cache.js';
import { resolveViewer } from '#lib/server/viewer.js';
import { clearShortCache } from '#lib/server/short-cache.js';

import { HINT_COOKIE } from '#lib/team-hint.js';
import { TEXT_COOKIE, applyTextSizeToHtml, parseTextSize } from '#lib/text-size.js';
import { THEME_COOKIE, applyThemeToHtml, parseTheme } from '#lib/theme.js';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = null;
	event.locals.rota = null;
	event.locals.role = null;
	event.locals.roles = [];
	event.locals.shared = false;
	event.locals.onRota = false;
	event.locals.theme = null;
	event.locals.text = null;
	if (building) return resolve(event);

	// Away dates, hub first: readers of the rota copy join the hub's rows only while the Worker
	// secret AWAY_HUB is exactly "on" (src/lib/server/away-store.ts).
	hubAway.set(awayHubOn(env));

	// One-tap email links (go-links.ts): off without LINK_SECRET, and never cached or indexed.
	const isGo = event.url.pathname.startsWith('/go/');
	if (isGo && !env.LINK_SECRET) return notSwitchedOn();

	const auth = getAuth(event.url.origin);
	if (isAuthPath(event.url.toString(), auth.options)) {
		// Sign-in and sign-out change the sign-in list the overview counts: forget the short cache.
		const authWrite = event.request.method !== 'GET' && event.request.method !== 'HEAD';
		if (authWrite) clearShortCache();
		const res = await auth.handler(event.request);
		if (authWrite) clearShortCache();
		return res;
	}

	const viewer = await resolveViewer(auth, env.DB, event.request.headers, env.ADMIN_EMAILS);
	if (viewer) {
		event.locals.user = viewer.user;
		event.locals.rota = viewer.rota;
		event.locals.role = viewer.role;
		event.locals.roles = viewer.roles;
		event.locals.shared = viewer.shared;
		event.locals.onRota = viewer.onRota;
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
	const res = await resolve(event, {
		transformPageChunk: ({ html }) => applyTextSizeToHtml(applyThemeToHtml(html, theme), text)
	});
	if (writes) clearShortCache();
	if (isGo) goHeaders(res.headers);
	// Whose page this is, for the service worker: it never shows one person's saved pages to
	// another (src/lib/sw/cache.ts). An opaque mark, not an id, name or email.
	if (viewer) res.headers.set(OWNER_HEADER, await ownerMark(viewer.user.id));
	return res;
};
