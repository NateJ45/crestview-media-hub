import { describe, expect, it } from 'vitest';
import { mediaRefs, videoRefs } from '#lib/blocks/edit.js';
import { resolvePhoto } from '#lib/blocks/photos.js';
import { validatePageMeta } from '#lib/blocks/validate.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { DOC_LIMITS } from '#lib/server/documents.js';
import { joinFacts } from '../involved';
import { AV_HASHES } from '../moved';
import { jobsByTeam } from '../hub';
import { jobDetails, jobLearn, jobTime, jobWhy } from '../jobs';
import { defaultPage, PAGE_SLUGS, type PageSlug } from './index';

/** Every string in the page, in order (keys in the order the defaults write them). */
function words(meta: PageMeta): string {
	const out: string[] = [];
	const walk = (v: unknown) => {
		if (typeof v === 'string') out.push(v);
		else if (Array.isArray(v)) v.forEach(walk);
		else if (v && typeof v === 'object') Object.values(v).forEach(walk);
	};
	walk(meta.blocks);
	return out.join('\n');
}

/** Each needle appears, and after the one before it. */
function inOrder(hay: string, needles: string[]) {
	let at = 0;
	for (const n of needles) {
		const i = hay.indexOf(n, at);
		expect(i, `missing or out of order: ${n}`).toBeGreaterThanOrEqual(0);
		at = i + n.length;
	}
}

const facts = joinFacts.flatMap((f) => [f.label, f.text]);
// The Creative page shows the two Creative jobs in full.
const copyOf = (team: 'av' | 'creative') => {
	const keys: string[] = jobsByTeam(team).map((j) => j.key);
	return jobDetails
		.filter((j) => keys.includes(j.key))
		.flatMap((j) => [j.name, j.text, jobTime[j.key], j.when, j.need, j.cta]);
};
const creativeCopy = copyOf('creative');
// The AV Team page tells its four jobs as a story: name, text, time, why and what you learn.
const storyCopy = ['av'].flatMap((team) => {
	const keys: string[] = jobsByTeam(team as 'av' | 'creative').map((j) => j.key);
	return jobDetails
		.filter((j) => keys.includes(j.key))
		.flatMap((j) => [j.name, j.text, jobTime[j.key], jobWhy[j.key], jobLearn[j.key]]);
});

// What each page shows from the content modules.
const fromModules: Record<PageSlug, string[]> = {
	home: facts,
	av: [...storyCopy, ...facts],
	learn: facts,
	watch: facts,
	try: ['A leader from your team will find a Sunday'],
	creative: creativeCopy,
	// Page words live in the page itself; the leaders come from the token, never a typed name.
	worship: ['{worshipLeads} will help you find the right fit']
};

describe('public page defaults', () => {
	it('makes home the front door: the three teams as equals, then the one form asking which team', () => {
		const blocks = defaultPage('home').blocks;
		expect(blocks.map((b) => [b.id, b.type])).toEqual([
			['hero', 'hero'],
			['teams', 'teams'],
			['numbers', 'figures'],
			['voices', 'voices'],
			['heart', 'statement'],
			['pictures', 'moments'],
			['first', 'steps'],
			['questions', 'steps'],
			['join', 'tryForm']
		]);
		const teams = blocks.find((b) => b.type === 'teams');
		expect(teams?.type === 'teams' && teams.items.map((i) => [i.team, i.link.href])).toEqual([
			['av', '/av'],
			['creative', '/creative'],
			['worship', '/worship']
		]);
		const join = blocks.find((b) => b.id === 'join');
		expect(join?.type === 'tryForm' && join.team).toBe('all');
		// Old home addresses for AV sections are forwarded to /av: home must not take their ids.
		for (const b of blocks) expect(AV_HASHES).not.toContain(b.id);
	});

	it('scopes each team page form to its own team', () => {
		for (const [slug, team] of [
			['av', 'av'],
			['creative', 'creative'],
			['worship', 'worship']
		] as const) {
			const join = defaultPage(slug).blocks.find((b) => b.id === 'join');
			expect(join?.type === 'tryForm' && join.team).toBe(team);
		}
	});

	it('keeps the AV Team page as the old home story, each section with its anchor', () => {
		expect(defaultPage('av').blocks.map((b) => [b.id, b.type])).toEqual([
			['hero', 'hero'],
			['why', 'statement'],
			['jobs', 'jobCards'],
			['bench', 'bench'],
			['path', 'hubPreview'],
			['sunday', 'steps'],
			['shadow', 'shadowSundays'],
			['moments', 'moments'],
			['team', 'voices'],
			['perks', 'perks'],
			['questions', 'steps'],
			['roles', 'openRoles'],
			['join', 'tryForm']
		]);
	});

	it('leads Creative with pictures: hero, the gallery, jobs, a year of pictures, one process, questions, the closing form', () => {
		const blocks = defaultPage('creative').blocks;
		expect(blocks.map((b) => b.id)).toEqual([
			'top',
			'gallery',
			'jobs',
			'year',
			'how',
			'faq',
			'join'
		]);
		// The film hero (2026-12-03): library-only videos with the still as poster and fallback.
		const top = blocks.find((b) => b.id === 'top');
		expect(top).toMatchObject({
			type: 'hero',
			variant: 'film',
			photo: 'media:creative-hero-kickball',
			video: 'media:creative-hero-16x9-v2',
			videoTall: 'media:creative-hero-9x16-v2'
		});
		const year = blocks.find((b) => b.id === 'year');
		expect(year?.type === 'moments' && year.layout).toBe('strip');
		expect(year?.type === 'moments' && year.items.length).toBe(24);
		const how = blocks.find((b) => b.id === 'how');
		expect(how?.type === 'steps' && how.variant).toBe('process');
		const join = blocks.find((b) => b.id === 'join');
		expect(join?.type === 'tryForm' && join.variant).toBe('closing');
	});

	it('keeps Learn short: our desk tour, one starter row, then every deeper block a browse row', () => {
		const blocks = defaultPage('learn').blocks;
		expect(blocks.map((b) => b.id)).toEqual([
			'top',
			'desk',
			'start',
			'deep',
			'creative',
			'room',
			'credit',
			'join'
		]);
		const rows = blocks.filter((b) => 'fold' in b && b.fold === 'browse').map((b) => b.id);
		expect(rows).toEqual(['deep', 'creative', 'room']);
	});

	it('uses the closing band for /try, the same as home', () => {
		const [b] = defaultPage('try').blocks;
		expect(b.type === 'tryForm' && b.variant).toBe('closing');
	});

	it.each(PAGE_SLUGS)('%s validates (known types, right fields, unique ids)', (slug) => {
		const r = validatePageMeta(defaultPage(slug));
		expect(r.ok ? [] : r.problems).toEqual([]);
	});

	it.each(PAGE_SLUGS)('%s keeps every word from the content modules, in order', (slug) => {
		inOrder(words(defaultPage(slug)), fromModules[slug]);
	});

	it.each(PAGE_SLUGS)('%s names only photos that exist', (slug) => {
		// Videos and the moments' photos-or-videos live in the media library only.
		const videos = new Set(
			[...videoRefs(defaultPage(slug)), ...mediaRefs(defaultPage(slug))].map((v) => v.ref)
		);
		const refs = words(defaultPage(slug))
			.split('\n')
			.filter((s) => s.startsWith('media:') && !videos.has(s));
		// The Creative team's pictures and the 2026-12-03 `life-*` set live in the library only
		// (scripts/creative-media-import.mjs).
		const known = (ref: string) =>
			resolvePhoto(ref) !== undefined || /^media:(creative|life)-/.test(ref);
		expect(refs.every(known)).toBe(true);
	});

	it('gives every page a title and description, and a fresh copy each time', () => {
		for (const slug of PAGE_SLUGS) {
			const a = defaultPage(slug);
			expect(a.seo.title.length).toBeGreaterThan(0);
			expect(a.seo.description.length).toBeGreaterThan(0);
			expect(defaultPage(slug)).not.toBe(a);
		}
	});

	it('keeps live values as tokens, never frozen words', () => {
		const all = PAGE_SLUGS.map((s) => words(defaultPage(s))).join('\n');
		expect(all).toContain('{streamTimes}');
		// Where to go is the Sheet's rooms, never a room typed into the page.
		expect(all).toContain('{rooms}');
		expect(all).not.toMatch(/Sanctuary/);
		expect(all).not.toMatch(/stream live: Contemporary at/);
	});

	it('has no em-dashes in the copy', () => {
		for (const slug of PAGE_SLUGS) expect(words(defaultPage(slug))).not.toContain('—');
	});

	// Pages are stored whole in documents.meta (DOC_LIMITS.meta, raised to 100,000 for courses).
	// Largest today: home, about 11,300 since the recruiting blocks (2026-12-02). Keep every default
	// under 15,000 so a page stays quick to load and save.
	it.each(PAGE_SLUGS)('%s fits in a document meta with room to spare', (slug) => {
		expect(JSON.stringify(defaultPage(slug)).length).toBeLessThan(15_000);
		expect(DOC_LIMITS.meta).toBeGreaterThan(15_000);
	});
});
