import { describe, expect, it } from 'vitest';
import {
	EDGE_PAGES,
	EDGE_PAGE_RULE,
	EDGE_STALE,
	EDGE_TTL,
	PUBLIC_TAG,
	edgeCacheHeaders,
	onlyLookCookies,
	purgePublic,
	purgesEdge,
	type EdgeRequest
} from './edge-cache';

const visitor = (over: Partial<EdgeRequest> = {}): EdgeRequest => ({
	method: 'GET',
	routeId: '/(public)',
	signedIn: false,
	cookie: null,
	authorization: null,
	...over
});

function decide(over: Partial<EdgeRequest> = {}, status = 200, init: Record<string, string> = {}) {
	const headers = new Headers(init);
	const decision = edgeCacheHeaders(headers, status, visitor(over));
	return { decision, headers };
}

describe('edge cache: what may be kept', () => {
	it('keeps every public page for a signed-out visitor with no cookie', () => {
		for (const routeId of EDGE_PAGES) {
			const { decision, headers } = decide({ routeId });
			expect(decision).toBe('page');
			expect(headers.get('cache-control')).toBe('public, max-age=0');
			// Stale-while-revalidate only works at the edge without s-maxage, and never reaches
			// the browser's own cache rule.
			expect(headers.get('cdn-cache-control')).toBe(EDGE_PAGE_RULE);
			expect(EDGE_PAGE_RULE).toBe(`max-age=${EDGE_TTL}, stale-while-revalidate=${EDGE_STALE}`);
			expect(EDGE_PAGE_RULE).not.toMatch(/s-maxage|must-revalidate|proxy-revalidate/);
			expect(headers.get('cache-tag')).toBe(PUBLIC_TAG);
			expect(headers.get('vary')).toBe('Cookie');
		}
	});

	it('keeps a page whose only cookies are the look and text size, varied by cookie', () => {
		const { decision, headers } = decide({ cookie: 'theme=dark; text=large' }, 200, {
			vary: 'Accept-Encoding'
		});
		expect(decision).toBe('page');
		expect(headers.get('vary')).toBe('Accept-Encoding, Cookie');
	});

	it('never keeps a signed-in request, a session cookie or an Authorization header', () => {
		expect(decide({ signedIn: true }).decision).toBe('private');
		expect(decide({ cookie: 'theme=dark; better-auth.session_token=abc' }).decision).toBe(
			'private'
		);
		expect(decide({ cookie: '__Secure-better-auth.session_token=abc' }).decision).toBe('private');
		expect(decide({ cookie: 'cv_hint=1' }).decision).toBe('private');
		expect(decide({ authorization: 'Bearer x' }).decision).toBe('private');
		const { headers } = decide({ signedIn: true });
		expect(headers.get('cache-control')).toBe('private');
		expect(headers.get('cache-tag')).toBeNull();
		// The edge reads CDN-Cache-Control before Cache-Control: a private answer must not carry it.
		expect(headers.get('cdn-cache-control')).toBeNull();
	});

	it('never keeps signed-in areas, previews, unmatched paths, errors, redirects or writes', () => {
		for (const routeId of [
			'/(team)/my',
			'/(admin)/admin',
			'/(public)/preview/[slug]',
			'/(public)/go/confirm/[token]',
			'/(public)/sign-in/code',
			'/search.json'
		])
			expect(decide({ routeId }).decision).toBe('private');
		expect(decide({ routeId: null }).decision).toBe('private');
		expect(decide({}, 404).decision).toBe('private');
		expect(decide({}, 500).decision).toBe('private');
		expect(decide({}, 303).decision).toBe('private');
		expect(decide({ method: 'POST' }).decision).toBe('private');
	});

	it('never keeps a response that sets a cookie', () => {
		const { decision, headers } = decide({}, 200, { 'set-cookie': 'cv_hint=; Max-Age=0' });
		expect(decision).toBe('private');
		expect(headers.get('cache-control')).toBe('private');
		expect(
			decide({}, 200, { 'set-cookie': 'a=b', 'cache-control': 'public, max-age=60' }).headers.get(
				'cache-tag'
			)
		).toBeNull();
	});

	it("leaves a route's own private or no-store rule alone", () => {
		for (const cc of ['private, no-store', 'no-store', 'private, max-age=3600']) {
			const { decision, headers } = decide({ routeId: '/avatar/[id]/[size]' }, 200, {
				'cache-control': cc
			});
			expect(decision).toBe('own');
			expect(headers.get('cache-control')).toBe(cc);
			expect(headers.get('cache-tag')).toBeNull();
		}
	});

	it('caps a public file at the edge TTL and tags it, keeping the browser rule', () => {
		const { decision, headers } = decide({ routeId: '/media/[id]/[file]', signedIn: true }, 200, {
			'cache-control': 'public, max-age=86400, must-revalidate'
		});
		expect(decision).toBe('public');
		expect(headers.get('cache-control')).toBe(
			`public, max-age=86400, must-revalidate, s-maxage=${EDGE_TTL}`
		);
		expect(headers.get('cache-tag')).toBe(PUBLIC_TAG);
	});
});

describe('edge cache: page data', () => {
	const kit = { 'cache-control': 'private, no-store' };

	it("gives a public page's data the page rule for a signed-out visitor", () => {
		const { decision, headers } = decide({ isData: true }, 200, kit);
		expect(decision).toBe('page');
		expect(headers.get('cache-control')).toBe('public, max-age=0');
		expect(headers.get('cdn-cache-control')).toBe(EDGE_PAGE_RULE);
		expect(headers.get('vary')).toBe('Cookie');
	});

	it("keeps SvelteKit's no-store for anyone else and for other routes", () => {
		for (const over of [
			{ signedIn: true },
			{ cookie: 'better-auth.session_token=abc' },
			{ routeId: '/(team)/my' },
			{ routeId: '/(public)/preview/[slug]' }
		]) {
			const { decision, headers } = decide({ isData: true, ...over }, 200, kit);
			expect(decision).toBe('own');
			expect(headers.get('cache-control')).toBe('private, no-store');
			expect(headers.get('cache-tag')).toBeNull();
		}
		// A page route that chose no-store itself is not data: left alone.
		expect(decide({}, 200, kit).decision).toBe('own');
	});
});

describe('edge cache: cookies', () => {
	it('accepts no cookie or only the look cookies', () => {
		expect(onlyLookCookies(null)).toBe(true);
		expect(onlyLookCookies('')).toBe(true);
		expect(onlyLookCookies('theme=dark')).toBe(true);
		expect(onlyLookCookies('text=large; theme=light')).toBe(true);
		expect(onlyLookCookies('theme=dark; other=1')).toBe(false);
		expect(onlyLookCookies('themes=dark')).toBe(false);
	});
});

describe('edge cache: purge', () => {
	it("purges after a leaders' successful write only", () => {
		const w = { method: 'POST', routeId: '/(admin)/admin/pages/[slug]', signedIn: true };
		expect(purgesEdge(w, 200)).toBe(true);
		expect(purgesEdge(w, 303)).toBe(true);
		expect(purgesEdge(w, 400)).toBe(false);
		expect(purgesEdge({ ...w, method: 'GET' }, 200)).toBe(false);
		expect(purgesEdge({ ...w, signedIn: false }, 200)).toBe(false);
		expect(purgesEdge({ ...w, routeId: '/(team)/my/learn/mark' }, 200)).toBe(false);
		expect(purgesEdge({ ...w, routeId: '/(public)/try' }, 200)).toBe(false);
	});

	it('purges the public tag and never throws', async () => {
		const seen: string[][] = [];
		const ok = await purgePublic({
			purge: async (o) => {
				seen.push(o.tags);
				return { success: true };
			}
		});
		expect(ok).toBe(true);
		expect(seen).toEqual([[PUBLIC_TAG]]);
		expect(await purgePublic(undefined)).toBe(false);
		expect(
			await purgePublic({
				purge: async () => {
					throw new Error('down');
				}
			})
		).toBe(false);
	});
});

describe('edge cache: every public page is kept', () => {
	// The three team pages (AV, Creative, Worship) are the front door's targets: /av and /worship
	// once answered `private` on every visit because they were not on the list.
	it.each([
		'/(public)',
		'/(public)/av',
		'/(public)/creative',
		'/(public)/worship',
		'/(public)/watch',
		'/(public)/learn',
		'/(public)/try',
		'/(public)/sign-in'
	])('%s is in EDGE_PAGES and kept for a signed-out visitor', (routeId) => {
		expect(EDGE_PAGES.has(routeId)).toBe(true);
		expect(decide({ routeId }).decision).toBe('page');
	});
});
