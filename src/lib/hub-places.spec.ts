import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { adminPages } from './admin-nav.js';
import { CAPABILITIES, type AnyRole, type Capability } from './capabilities.js';
import { parseWiki } from './editor/markdown.js';
import type { Inline } from './editor/types.js';
import { safeHref } from './blocks/inline.js';
import { traceHref } from './gear-map.js';
import { termMatcher, type GlossaryTerm } from './glossary.js';
import {
	HUB_PLACES,
	markLinks,
	markLinkTexts,
	placeMatcher,
	placesFor,
	splitLinks,
	type LinkPiece
} from './hub-places.js';

const volunteer: AnyRole[] = ['volunteer', 'av:member'];
const term = (id: string, t: string, aliases: string[] = []): GlossaryTerm =>
	({ id, term: t, aliases, short: 'x', long: '', see: [] }) as unknown as GlossaryTerm;

/** The route folder for a path, in either signed-in group. */
function routeExists(path: string) {
	const bare = path.replace(/^\//, '');
	return ['(team)', '(admin)', ''].some((g) =>
		existsSync(`src/routes/${g ? g + '/' : ''}${bare}/+page.svelte`)
	);
}

const linksIn = (m: Map<Inline, LinkPiece[]>) =>
	[...m.values()]
		.flat()
		.filter((p) => p.place)
		.map((p) => `${p.text}->${p.place!.path}`);

describe('the registry', () => {
	it('every place is a real signed-in page with real capabilities', () => {
		const ids = new Set<string>();
		for (const p of HUB_PLACES) {
			expect(ids.has(p.id), p.id).toBe(false);
			ids.add(p.id);
			expect(p.path, p.id).toMatch(/^\/(my|wiki|admin)(\/|#|$)/);
			expect(routeExists(p.path.split(/[?#]/)[0]), p.path).toBe(true);
			expect(p.caps.length, p.id).toBeGreaterThan(0);
			for (const c of p.caps) expect(CAPABILITIES[c as Capability], `${p.id} ${c}`).toBeDefined();
		}
	});

	it('a leaders page uses the same capability as its menu item', () => {
		for (const p of HUB_PLACES.filter((x) => x.path.startsWith('/admin'))) {
			const item = adminPages.find((a) => a.href === p.path);
			if (item?.cap) expect(p.caps, p.path).toContain(item.cap);
		}
	});

	it('no word belongs to two places', () => {
		const seen = new Map<string, string>();
		for (const p of HUB_PLACES)
			for (const w of p.words) {
				const k = w.toLowerCase().replace(/’/g, "'");
				expect(seen.get(k) ?? p.id, w).toBe(p.id);
				seen.set(k, p.id);
			}
	});

	it('nothing behind a switch', () => {
		const switched = ['/my/here', '/my/problem', '/my/check-in', '/my/home'];
		for (const p of HUB_PLACES) expect(switched).not.toContain(p.path);
	});
});

describe('placesFor', () => {
	it('signed out (no roles) gets nothing', () => {
		expect(placesFor(undefined)).toEqual([]);
		expect(placesFor([])).toEqual([]);
	});

	it('a volunteer never gets a leaders page', () => {
		const paths = placesFor(volunteer).map((p) => p.path);
		expect(paths).toContain('/my/learn/desk');
		expect(paths.some((p) => p.startsWith('/admin'))).toBe(false);
	});

	it('Sign-ups is linked for the leaders whose cards it holds, and Creative leaders gain nothing else', () => {
		const admin = (...roles: Parameters<typeof placesFor>[0] & object) =>
			placesFor(roles)
				.map((p) => p.path)
				.filter((p) => p.startsWith('/admin'));
		expect(admin('volunteer', 'av:lead')).toContain('/admin/enquiries');
		// Pictures was theirs already.
		expect(admin('volunteer', 'creative:lead')).toEqual(['/admin/media', '/admin/enquiries']);
		expect(admin('guest', 'worship:lead')).not.toContain('/admin/enquiries');
		expect(admin('volunteer', 'editor')).not.toContain('/admin/enquiries');
	});

	it('the worship team gets the Academy but not the trainers or the help page', () => {
		const paths = placesFor(['guest', 'worship:member']).map((p) => p.path);
		expect(paths).toContain('/my/learn/terms');
		expect(paths).not.toContain('/my/learn/desk');
		expect(paths).not.toContain('/my/help');
	});

	it('leaves out the page the reader is on', () => {
		const paths = placesFor(volunteer, '/my/learn/desk').map((p) => p.path);
		expect(paths).not.toContain('/my/learn/desk');
	});
});

describe('splitLinks and markLinks', () => {
	const pm = placeMatcher(placesFor(volunteer));

	it("links Nathan's sentence to the desk trainer", () => {
		const doc = parseWiki(
			'The sound desk trainer in the Academy (Practice) lets you find them on a picture of the desk.'
		);
		expect(linksIn(markLinks(doc, pm, null))).toEqual([
			'sound desk trainer->/my/learn/desk',
			'Academy->/my/learn'
		]);
	});

	it('links the first mention only', () => {
		const pieces = splitLinks(
			'Use the slides trainer. Then the slides trainer again.',
			pm,
			null,
			new Set(),
			new Set()
		);
		expect(pieces.filter((p) => p.place)).toHaveLength(1);
		expect(pieces.map((p) => p.text).join('')).toBe(
			'Use the slides trainer. Then the slides trainer again.'
		);
	});

	it('exact names need their capitals', () => {
		const lower = splitLinks("I think something's wrong", pm, null, new Set(), new Set());
		expect(lower.some((p) => p.place)).toBe(false);
		const right = splitLinks('Open the For you page in the hub', pm, null, new Set(), new Set());
		expect(right.find((p) => p.place)?.place?.path).toBe('/my/for-you');
		const other = splitLinks('For you, that means less', pm, null, new Set(), new Set());
		expect(other.some((p) => p.place)).toBe(false);
	});

	it('takes a curly apostrophe and a line break', () => {
		const a = splitLinks('Open Something’s wrong now', pm, null, new Set(), new Set());
		expect(a.find((p) => p.place)?.place?.path).toBe('/my/help');
		const b = splitLinks('the sound desk\ntrainer', pm, null, new Set(), new Set());
		expect(b.find((p) => p.place)?.place?.path).toBe('/my/learn/desk');
	});

	it('never in headings, links, code or tickable steps', () => {
		const doc = parseWiki(
			[
				'## The sound desk trainer',
				'',
				'Open [the slides trainer](/my/learn/slides) or `stream trainer`.',
				'',
				'1. Open the gear list'
			].join('\n')
		);
		expect(linksIn(markLinks(doc, pm, null))).toEqual([]);
	});

	it('a place already linked by hand is not linked again, wherever the link sits', () => {
		const doc = parseWiki(
			'The slides trainer is good.\n\nOpen [it here](/my/learn/slides?x=1) to practise.'
		);
		expect(linksIn(markLinks(doc, pm, null))).toEqual([]);
	});

	it('marks inside bold and lists', () => {
		const doc = parseWiki("- Use **I can't make it** early.");
		expect(linksIn(markLinks(doc, pm, null))).toEqual(["I can't make it->/my/cant-make-it"]);
	});

	it('a place link wins over a glossary term on the same words, and the term comes later', () => {
		const tm = termMatcher([term('desk', 'desk'), term('trainer', 'sound desk trainer')]);
		const doc = parseWiki('The sound desk trainer shows the desk.');
		const pieces = [...markLinks(doc, pm, tm).values()].flat();
		expect(pieces.find((p) => p.place)?.text).toBe('sound desk trainer');
		expect(pieces.filter((p) => p.term).map((p) => p.text)).toEqual(['desk']);
		expect(pieces.some((p) => p.place && p.term)).toBe(false);
	});

	it('terms still mark with no places (signed out or switched off)', () => {
		const tm = termMatcher([term('desk', 'desk')]);
		const pieces = [...markLinks(parseWiki('The desk.'), null, tm).values()].flat();
		expect(pieces.find((p) => p.term)?.text).toBe('desk');
	});

	it('several strings share first mentions (help card lines)', () => {
		const out = markLinkTexts(
			["Open Something's wrong.", "Then Something's wrong again."],
			pm,
			null
		);
		expect(out[0].some((p) => p.place)).toBe(true);
		expect(out[1].some((p) => p.place)).toBe(false);
	});
});

describe('the booth map', () => {
	it('is a hub place for anyone who can read gear', () => {
		const place = HUB_PLACES.find((p) => p.id === 'booth-map');
		expect(place?.path).toBe('/my/gear/map');
		expect(place?.caps).toEqual(['gear.read']);
	});

	it('can be linked from a guide to one box, as an ordinary same-site link', () => {
		const href = traceHref('mp4k2a', 'bxstg01');
		expect(href).toBe('/my/gear/map/mp4k2a?trace=bxstg01');
		expect(safeHref(href)).toBe(true);
		const doc = parseWiki('Check the [Stagebox](' + href + ') first.');
		expect(JSON.stringify(doc)).toContain(href);
	});
});
