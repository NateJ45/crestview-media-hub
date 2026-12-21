// Edge cache for the public pages (docs/REFERENCE.md "Edge cache", docs/PERFORMANCE.md "Public pages,
// 2026-12-05"). Workers Caching is on (wrangler.jsonc `cache`): Cloudflare looks in its cache
// BEFORE the Worker runs, and a 200 with no Cache-Control would be kept for two hours. So every
// response leaves through `edgeCacheHeaders`, which decides one of three things:
//
// - A public page for a signed-out visitor (EDGE_PAGES, no cookie but the look and text size, no
//   Authorization): kept at the edge for EDGE_TTL seconds, `Vary: Cookie` (a session cookie never
//   matches a kept copy), tagged PUBLIC_TAG. The browser still asks every time (max-age=0).
//   After EDGE_TTL the edge may go on answering with the kept copy for EDGE_STALE seconds while
//   it asks the Worker for a new one in the background (stale-while-revalidate), so a visitor
//   after a quiet spell does not wait for the Worker. That rule rides in `CDN-Cache-Control`:
//   Cloudflare ignores stale-while-revalidate beside `s-maxage`, and the browser must not get it.
// - A response its route already marked `public` (released media, robots.txt, sitemap): the
//   route's own browser rule, plus at most EDGE_TTL at the edge and the tag.
// - Everything else with no Cache-Control of its own: `private`, never kept at the edge.
//
// A leaders' write, a planned publish and a pull that changed the rota purge PUBLIC_TAG
// (`purgesEdge`, hooks.server.ts and /api/pull), so a published page, a held-back picture or a
// new Sunday shows at once; EDGE_TTL is the safety net for anything else (scripts, the clock).
// Each deploy starts from an empty cache (the Worker version is part of the cache key).
// Kept free of `cloudflare:workers` so it is tested in node (edge-cache.spec.ts).
import { TEXT_COOKIE } from '#lib/text-size.js';
import { THEME_COOKIE } from '#lib/theme.js';

/** Seconds a public page or public file may be served from the edge before the Worker is asked. */
export const EDGE_TTL = 300;
/**
 * Seconds after EDGE_TTL in which the edge may still answer a public PAGE with its kept copy
 * while it fetches a new one. A purge empties the copy, so this never delays a leaders' change;
 * what it can delay, once, is the clock (the Sunday card after a Sunday has passed). Pages only:
 * a route's own public file keeps the plain EDGE_TTL.
 */
export const EDGE_STALE = 86400;
/** The edge's rule for a kept public page (the `CDN-Cache-Control` header). */
export const EDGE_PAGE_RULE = `max-age=${EDGE_TTL}, stale-while-revalidate=${EDGE_STALE}`;
/** The one Cache-Tag on everything kept at the edge, purged as a whole. */
export const PUBLIC_TAG = 'public';

/** The public pages a signed-out visitor may be served from the edge (route ids). */
export const EDGE_PAGES: ReadonlySet<string> = new Set([
	'/(public)',
	'/(public)/av',
	'/(public)/creative',
	'/(public)/worship',
	'/(public)/watch',
	'/(public)/learn',
	'/(public)/try',
	'/(public)/sign-in'
]);

/** Cookies that change a public page only through `Vary: Cookie`: the look and the text size. */
const LOOK_COOKIES: ReadonlySet<string> = new Set([THEME_COOKIE, TEXT_COOKIE]);

/** The request carries no cookie at all, or only the look and text size cookies. */
export function onlyLookCookies(cookie: string | null | undefined): boolean {
	if (!cookie || !cookie.trim()) return true;
	return cookie
		.split(';')
		.map((part) => part.split('=')[0].trim())
		.filter(Boolean)
		.every((name) => LOOK_COOKIES.has(name));
}

export interface EdgeRequest {
	method: string;
	/** SvelteKit's route id, or null for an unmatched path. */
	routeId: string | null;
	/** Someone is signed in (locals.user). */
	signedIn: boolean;
	cookie: string | null;
	authorization: string | null;
	/** A SvelteKit `__data.json` request (event.isDataRequest). */
	isData?: boolean;
}

export type EdgeDecision = 'page' | 'public' | 'private' | 'own';

function addVary(headers: Headers, name: string): void {
	const vary = headers.get('vary');
	if (!vary) headers.set('vary', name);
	else if (!vary.split(',').some((v) => v.trim().toLowerCase() === name.toLowerCase()))
		headers.set('vary', `${vary}, ${name}`);
}

/**
 * Sets the edge rule on a response, in place. Returns what it decided (for tests and logs):
 * `page` kept for signed-out visitors, `public` a route's public file, `private` marked
 * private here, `own` left as the route set it (private or no-store already).
 */
export function edgeCacheHeaders(headers: Headers, status: number, req: EdgeRequest): EdgeDecision {
	const own = headers.get('cache-control');
	// A response that sets a cookie is never kept (Cloudflare skips it too), whatever it says.
	if (headers.has('set-cookie')) {
		if (!own) headers.set('cache-control', 'private');
		return own ? 'own' : 'private';
	}
	// SvelteKit marks every `__data.json` `private, no-store`. For a public page's data and a
	// signed-out visitor it is the same for everyone, so it gets the page's rule (a moving
	// visitor's next page then comes from the edge too); anyone else keeps SvelteKit's.
	if (req.isData && own === 'private, no-store' && keepable(status, req)) {
		setPage(headers);
		return 'page';
	}
	if (own) {
		const directives = own.toLowerCase();
		if (/\bpublic\b/.test(directives) && !/\b(private|no-store)\b/.test(directives)) {
			if (!/s-maxage/.test(directives))
				headers.set('cache-control', `${own}, s-maxage=${EDGE_TTL}`);
			headers.set('cache-tag', PUBLIC_TAG);
			return 'public';
		}
		return 'own';
	}
	if (!keepable(status, req)) {
		headers.set('cache-control', 'private');
		return 'private';
	}
	setPage(headers);
	return 'page';
}

function keepable(status: number, req: EdgeRequest): boolean {
	return (
		status === 200 &&
		(req.method === 'GET' || req.method === 'HEAD') &&
		req.routeId !== null &&
		EDGE_PAGES.has(req.routeId) &&
		!req.signedIn &&
		!req.authorization &&
		onlyLookCookies(req.cookie)
	);
}

function setPage(headers: Headers): void {
	headers.set('cache-control', 'public, max-age=0');
	headers.set('cdn-cache-control', EDGE_PAGE_RULE);
	headers.set('cache-tag', PUBLIC_TAG);
	addVary(headers, 'Cookie');
}

/**
 * A request that may have changed what public pages show: a successful write by a signed-in
 * person in the leaders' area (pages, media, content, hub settings, Setup, Roster, Schedule).
 * Volunteers' writes (ticks, marks, answers) change nothing a signed-out visitor sees.
 */
export function purgesEdge(
	req: { method: string; routeId: string | null; signedIn: boolean },
	status: number
): boolean {
	if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return false;
	if (!req.signedIn || status >= 400) return false;
	return req.routeId !== null && req.routeId.startsWith('/(admin)');
}

/** The purge itself; never throws (a failed purge leaves EDGE_TTL as the limit). */
export async function purgePublic(
	cache: { purge(o: { tags: string[] }): Promise<{ success: boolean }> } | undefined
): Promise<boolean> {
	if (!cache) return false;
	try {
		const r = await cache.purge({ tags: [PUBLIC_TAG] });
		return r.success;
	} catch {
		return false;
	}
}
