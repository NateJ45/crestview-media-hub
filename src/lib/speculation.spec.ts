import { afterEach, describe, expect, it } from 'vitest';
import { securityHeaders } from './security-headers';
import {
	SPECULATION_HEADER,
	SPECULATION_PAGES,
	SPECULATION_PATH,
	speculationRules,
	speculationTarget,
	wantsSpeculation
} from './speculation';
import { forgetPress, notePress, opensPrerendered } from './components/site/prerender-press';
import { EDGE_PAGES } from './server/edge-cache';

const page = (routeId: string | null, over: Partial<Parameters<typeof wantsSpeculation>[0]> = {}) =>
	wantsSpeculation({
		method: 'GET',
		routeId,
		signedIn: false,
		status: 200,
		contentType: 'text/html',
		...over
	});

describe('speculation rules', () => {
	it('prerender only the six public pages, on hover or press', () => {
		const rules = speculationRules();
		expect(rules.prerender).toHaveLength(1);
		const r = rules.prerender[0];
		expect(r.eagerness).toBe('moderate');
		expect(r.where.and[0].href_matches).toEqual([
			'/',
			'/av',
			'/creative',
			'/worship',
			'/watch',
			'/learn'
		]);
		expect(JSON.stringify(rules)).not.toMatch(/\/(try|sign-in|my|admin|go)\b/);
	});

	it('never names a page with a form or a signed-in page', () => {
		for (const p of SPECULATION_PAGES)
			expect(p).not.toMatch(/^\/(try|sign-in|my|admin|go|privacy)/);
	});

	it('is a header on signed-out public pages only', () => {
		expect(page('/(public)')).toBe(true);
		expect(page('/(public)/av')).toBe(true);
		expect(page('/(public)/try')).toBe(true);
		expect(page('/(public)', { signedIn: true })).toBe(false);
		expect(page('/(team)/my')).toBe(false);
		expect(page('/(admin)/admin')).toBe(false);
		expect(page('/(public)/go/[...rest]')).toBe(false);
		expect(page('/(public)', { method: 'POST' })).toBe(false);
		expect(page('/(public)', { status: 404 })).toBe(false);
		expect(page('/(public)', { contentType: 'application/json' })).toBe(false);
		expect(page(null)).toBe(false);
	});

	it('every page the edge keeps for visitors can carry it (the kept copy is signed out)', () => {
		for (const id of EDGE_PAGES) expect(page(id)).toBe(true);
	});

	it("rides on securityHeaders as a quoted URL, and never replaces a route's own", () => {
		const h = new Headers();
		securityHeaders(h, new URL('https://example.org/'), { speculation: true });
		expect(h.get('speculation-rules')).toBe(`"${SPECULATION_PATH}"`);
		expect(SPECULATION_HEADER).toBe('"/speculation-rules.json"');
		const off = new Headers();
		securityHeaders(off, new URL('https://example.org/'));
		expect(off.has('speculation-rules')).toBe(false);
	});

	it('knows a link to one of the six', () => {
		const o = 'https://example.org';
		expect(speculationTarget(new URL(`${o}/av/`), o)).toBe('/av');
		expect(speculationTarget(new URL(`${o}/?x=1#teams`), o)).toBe('/');
		expect(speculationTarget(new URL(`${o}/try`), o)).toBe(null);
		expect(speculationTarget(new URL('https://elsewhere.org/av'), o)).toBe(null);
	});
});

describe('opening a prerendered page', () => {
	afterEach(() => forgetPress());
	const o = 'https://example.org';
	const press = (href: string, now: number) => {
		const a = { href } as HTMLAnchorElement;
		notePress({ target: { closest: () => a } } as unknown as PointerEvent, now);
	};
	const opts = { signedIn: false, follows: true, now: 1000 };

	it('a pointer press on a link to another public page loads the whole page', () => {
		press(`${o}/av`, 900);
		expect(opensPrerendered(new URL(`${o}/av`), new URL(`${o}/`), opts)).toBe(true);
	});

	it('keeps the router for keyboard, other browsers, signed-in people and same-page links', () => {
		expect(opensPrerendered(new URL(`${o}/av`), new URL(`${o}/`), opts)).toBe(false);
		press(`${o}/av`, 900);
		expect(
			opensPrerendered(new URL(`${o}/av`), new URL(`${o}/`), { ...opts, follows: false })
		).toBe(false);
		expect(
			opensPrerendered(new URL(`${o}/av`), new URL(`${o}/`), { ...opts, signedIn: true })
		).toBe(false);
		expect(opensPrerendered(new URL(`${o}/av#jobs`), new URL(`${o}/av`), opts)).toBe(false);
		expect(opensPrerendered(new URL(`${o}/av`), new URL(`${o}/`), { ...opts, now: 9000 })).toBe(
			false
		);
		press(`${o}/try`, 900);
		expect(opensPrerendered(new URL(`${o}/try`), new URL(`${o}/`), opts)).toBe(false);
		press(`${o}/creative`, 900);
		expect(opensPrerendered(new URL(`${o}/av`), new URL(`${o}/`), opts)).toBe(false);
	});
});
