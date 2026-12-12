// The three showcase blocks (moments, manifesto, guides fly): registry, validation and the pure
// maths behind them (src/lib/blocks/moments.ts, manifesto.ts, fly.ts).
import { describe, expect, it } from 'vitest';
import { mediaRefs, emptyBlock } from './edit';
import {
	FLY,
	canFly,
	cardFrame,
	driftAt,
	easeOutQuart,
	flyRanks,
	flyStart,
	smoothTo,
	statementFrame,
	totalUnits,
	unitsAt
} from './fly';
import {
	CREST_POINTS,
	FAINT,
	crestClip,
	crestPoints,
	crestProgress,
	crestWidth,
	inkAt,
	inkProgress,
	inkTotal,
	letterCount,
	quantize,
	splitWords
} from './manifesto';
import {
	ARRIVE_EASE,
	arrangeTiles,
	counterOf,
	cubicBezier,
	fallbackMoments,
	featuredCount,
	litTile,
	planMoments,
	resolveMoments,
	GALLERY_MAX,
	STRIP_MAX,
	stepIndex,
	stripDrift,
	stripFocus,
	stripMoments,
	stripTilt
} from './moments';
import { BLOCKS } from './registry';
import { validatePageMeta } from './validate';
import { photos, type Photo } from '#lib/content/photos.js';
import { defaultPage } from '#lib/content/pages/index.js';
import type { LibraryPhotos } from './photos';
import type { LibraryVideos } from './videos';

const page = (blocks: unknown[]) => ({
	seo: { title: 'T', description: '', image: null },
	blocks
});
const problems = (blocks: unknown[]) => {
	const r = validatePageMeta(page(blocks));
	return r.ok ? [] : r.problems;
};

const photo = (stem: string, alt = `alt ${stem}`): Photo => ({
	stem,
	alt,
	width: 1200,
	height: 800,
	src: `/media/${stem}/1200.jpg`,
	srcset: `/media/${stem}/600.jpg 600w`,
	position: '50% 50%'
});
const video = (id: string) => ({
	id,
	src: `/media/${id}/video.mp4`,
	poster: `/media/${id}/poster.jpg`,
	posterSet: `/media/${id}/480.webp 480w, /media/${id}/poster.jpg 1920w`,
	width: 1920,
	height: 1080,
	duration: 8,
	alt: `clip ${id}`,
	objectPosition: '50% 50%'
});

describe('moments block', () => {
	const ok = {
		id: 'm',
		type: 'moments',
		title: 'Sundays at Crestview',
		items: [{ media: 'media:moment-01', caption: '' }],
		featured: 8
	};

	it('is in the registry, so the editor gets its form', () => {
		expect(BLOCKS.moments.fields.map((f) => f.name)).toEqual([
			'title',
			'items',
			'featured',
			'layout',
			'index'
		]);
		const b = emptyBlock('moments', []);
		expect(b).toMatchObject({ type: 'moments', title: '', items: [] });
		expect('featured' in b).toBe(false);
	});

	it('validates: items are media refs with a caption, at most 40, featured 1 to 12', () => {
		expect(problems([ok])).toEqual([]);
		expect(problems([{ ...ok, featured: undefined }])).toEqual([]);
		const { featured: _f, ...noFeatured } = ok;
		expect(problems([noFeatured])).toEqual([]);
		expect(problems([{ ...ok, items: [{ media: 'photo.jpg', caption: '' }] }]).join()).toContain(
			'media:<id>'
		);
		expect(problems([{ ...ok, items: [{ media: null, caption: '' }] }]).length).toBe(1);
		expect(problems([{ ...ok, items: [{ media: 'media:a-1' }] }]).join()).toContain('caption');
		const many = Array.from({ length: 41 }, (_, i) => ({ media: `media:m-${i}`, caption: '' }));
		expect(problems([{ ...ok, items: many }]).join()).toContain('at most 40');
		expect(problems([{ ...ok, featured: 0 }]).join()).toContain('whole number');
		expect(problems([{ ...ok, featured: 13 }]).join()).toContain('whole number');
		expect(problems([{ ...ok, featured: 2.5 }]).join()).toContain('whole number');
		expect(problems([{ ...ok, colour: 'red' }]).join()).toContain('unknown field');
	});

	it('names every media ref (photo or video) for the loader and the save check', () => {
		const meta = page([
			ok,
			{ ...ok, id: 'n', items: [{ media: 'media:moment-clip-01', caption: 'x' }] }
		]);
		expect(mediaRefs(meta as never).map((r) => r.ref)).toEqual([
			'media:moment-01',
			'media:moment-clip-01'
		]);
	});

	it('drops items that are not public ready (not in the library maps) and keeps order', () => {
		const lib: LibraryPhotos = { a: photo('a'), c: photo('c'), d: null };
		const vids: LibraryVideos = { clip: video('clip'), gone: null };
		const items = ['a', 'b', 'clip', 'gone', 'c', 'd', 'bad id'].map((id) => ({
			media: `media:${id}`,
			caption: ''
		}));
		expect(resolveMoments(items, lib, vids).map((m) => m.id)).toEqual([
			'media:a',
			'media:clip',
			'media:c'
		]);
	});

	it('titles an item with its caption, else the media alt text; alt is always that title', () => {
		const lib: LibraryPhotos = { a: photo('a', 'People at the desk') };
		const [one, two] = resolveMoments(
			[
				{ media: 'media:a', caption: '' },
				{ media: 'media:a', caption: '  The booth  ' }
			],
			lib
		);
		expect(one.caption).toBe('People at the desk');
		expect(one.alt).toBe('People at the desk');
		expect(two.caption).toBe('The booth');
		expect(two.alt).toBe('The booth');
		const [v] = resolveMoments([{ media: 'media:clip', caption: '' }], null, {
			clip: video('clip')
		});
		expect(v).toMatchObject({ kind: 'video', caption: 'clip clip' });
		expect(v.still?.src).toBe('/media/clip/poster.jpg');
	});

	it('shows the stage from 5 items; tops up with the approved photos below that', () => {
		const lib: LibraryPhotos = Object.fromEntries(
			['a', 'b', 'c', 'd', 'e'].map((s) => [s, photo(s)])
		);
		const five = resolveMoments(
			['a', 'b', 'c', 'd', 'e'].map((s) => ({ media: `media:${s}`, caption: '' })),
			lib
		);
		expect(planMoments(five).mode).toBe('stage');
		const fb = fallbackMoments(Object.values(photos));
		// None resolve (dev, fixture mode): the six approved photos stand in.
		const dev = planMoments([], fb);
		expect(dev.mode).toBe('stage');
		expect(dev.moments.length).toBe(Object.values(photos).length);
		// Two resolve: they come first, the approved photos follow, none twice.
		const mixed = planMoments(five.slice(0, 2), fb);
		expect(mixed.moments.slice(0, 2).map((m) => m.id)).toEqual(['media:a', 'media:b']);
		expect(new Set(mixed.moments.map((m) => m.id)).size).toBe(mixed.moments.length);
	});

	it('without a fallback: a plain grid for 1 to 4 items, nothing for none', () => {
		const lib: LibraryPhotos = { a: photo('a'), b: photo('b') };
		const two = resolveMoments(
			[
				{ media: 'media:a', caption: '' },
				{ media: 'media:b', caption: '' }
			],
			lib
		);
		expect(planMoments(two).mode).toBe('grid');
		expect(planMoments([]).mode).toBe('none');
	});

	it('strip: tiles with a still or a clip, at most 24, in order; drift capped at 12% of overflow', () => {
		const m = (id: string, still: boolean, video: boolean) => ({
			id,
			kind: video ? ('video' as const) : ('photo' as const),
			caption: id,
			alt: id,
			still: still ? { src: id, position: '50% 50%' } : null,
			...(video ? { video: { src: id, poster: null, position: '50% 50%' } } : {})
		});
		const many = Array.from({ length: 30 }, (_, i) => m(`m${i}`, true, false));
		expect(stripMoments(many)).toHaveLength(STRIP_MAX);
		expect(STRIP_MAX).toBe(24);
		const out = stripMoments([m('a', false, false), m('b', false, true), m('c', true, false)]);
		expect(out.map((x) => x.id)).toEqual(['b', 'c']);
		expect(stripDrift(1000)).toBeCloseTo(120);
		expect(stripDrift(-50)).toBe(0);
		expect(litTile([100, 400, 700], 380)).toBe(1);
		expect(litTile([], 0)).toBe(0);
		expect(stripTilt(0)).toBe(-1.5);
		expect(stripTilt(6)).toBe(stripTilt(0));
		for (let i = 0; i < 24; i++) expect(Math.abs(stripTilt(i))).toBeLessThanOrEqual(1.5);
		expect(stripFocus(500, 500, 300)).toBe(1);
		expect(stripFocus(1000, 500, 300)).toBe(0);
		expect(stripFocus(650, 500, 300)).toBeGreaterThan(stripFocus(800, 500, 300));
		expect(stripFocus(0, 0, 0)).toBe(1);
	});

	it('counts the featured items (default 8, 1 to 12, never more than there are)', () => {
		expect(featuredCount(undefined, 30)).toBe(8);
		expect(featuredCount(3, 30)).toBe(3);
		expect(featuredCount(12, 30)).toBe(12);
		expect(featuredCount(8, 6)).toBe(6);
	});

	it('lays out five columns with item 0 on the centre tile, every tile an item', () => {
		for (const n of [5, 6, 20, 30, 34, 40]) {
			const { grid, centre } = arrangeTiles(n);
			expect(grid.length).toBe(5);
			expect(grid.every((c) => c.length === grid[0].length)).toBe(true);
			expect(grid.flat().length).toBeGreaterThanOrEqual(20);
			expect(grid[centre.col][centre.row]).toBe(0);
			expect(grid.flat().every((i) => i >= 0 && i < n)).toBe(true);
			// Item 0 is only the centre tile; the rest cycle through the others.
			expect(grid.flat().filter((i) => i === 0).length).toBe(1);
			expect(new Set(grid.flat()).size).toBe(Math.min(n, grid.flat().length));
		}
	});

	it('steps around a ring and counts from 1', () => {
		expect(stepIndex(0, -1, 8)).toBe(7);
		expect(stepIndex(7, 1, 8)).toBe(0);
		expect(stepIndex(3, 1, 8)).toBe(4);
		expect(counterOf(0, 8)).toEqual({ now: 1, total: 8 });
		expect(counterOf(7, 8)).toEqual({ now: 8, total: 8 });
	});

	it('has the arrival curve cubic-bezier(0.8, 0, 0.1, 1)', () => {
		expect(ARRIVE_EASE(0)).toBe(0);
		expect(ARRIVE_EASE(1)).toBe(1);
		expect(ARRIVE_EASE(0.2)).toBeLessThan(0.1); // slow start
		expect(ARRIVE_EASE(0.7)).toBeGreaterThan(0.9); // fast, then long settle
		const linear = cubicBezier(0, 0, 1, 1);
		expect(linear(0.37)).toBeCloseTo(0.37, 4);
		let last = 0;
		for (let t = 0; t <= 1; t += 0.05) {
			const v = ARRIVE_EASE(t);
			expect(v).toBeGreaterThanOrEqual(last - 1e-9);
			last = v;
		}
	});

	it('home shows one moments section, with every picture and clip', () => {
		const blocks = defaultPage('home').blocks;
		expect(blocks.filter((b) => b.type === 'moments')).toHaveLength(1);
		const m = blocks.find((b) => b.type === 'moments');
		// Exactly what the gallery layout shows: nothing is stored that never appears.
		expect(m?.type === 'moments' && m.items.length).toBe(GALLERY_MAX);
		// A year, not one weekend: at least eight different services and events.
		const events = new Set(
			m?.type === 'moments'
				? m.items.map((i) => i.media.match(/^media:life-([a-z]+)-\d/)?.[1]).filter(Boolean)
				: []
		);
		expect(events.size).toBeGreaterThanOrEqual(8);
		expect(m?.type === 'moments' && m.items.filter((i) => i.media.includes('clip')).length).toBe(
			10
		);
		// Every third item is a clip.
		expect(
			m?.type === 'moments' &&
				m.items.slice(0, 30).every((i, k) => i.media.includes('clip') === (k % 3 === 2))
		).toBe(true);
	});
});

describe('manifesto block', () => {
	const ok = {
		id: 'mf',
		type: 'manifesto',
		photo: 'media:1-home-hero-sanctuary',
		lines: ['One.', 'Two.']
	};

	it('is in the registry and validates', () => {
		expect(BLOCKS.manifesto.fields.map((f) => f.name)).toEqual(['photo', 'lines']);
		expect(problems([ok])).toEqual([]);
		expect(problems([{ ...ok, photo: null }])).toEqual([]);
		expect(problems([{ ...ok, photo: 'sanctuary.jpg' }]).join()).toContain('media:<id>');
		expect(problems([{ ...ok, lines: ['a', 'b', 'c', 'd', 'e', 'f'] }]).join()).toContain(
			'at most 5'
		);
		expect(problems([{ ...ok, lines: [1] }]).length).toBe(1);
		expect(problems([{ ...ok, extra: 1 }]).join()).toContain('unknown field');
	});

	it('crest progress: 0 at the bottom edge, 1 after 72% of a screen, clamped', () => {
		expect(crestProgress(1000, 1000)).toBe(0);
		expect(crestProgress(1000, 1200)).toBe(0);
		expect(crestProgress(1000, 640)).toBeCloseTo(0.5, 5);
		expect(crestProgress(1000, 280)).toBe(1);
		expect(crestProgress(1000, -500)).toBe(1);
	});

	it('crest points: 121 samples, a small centred hump that spreads and flattens', () => {
		const start = crestPoints(0.05, false);
		const mid = crestPoints(0.5, false);
		const end = crestPoints(1, false);
		expect(start.length).toBe(CREST_POINTS);
		expect(start[0][0]).toBe(0);
		expect(start[CREST_POINTS - 1][0]).toBe(100);
		const centre = (pts: [number, number][]) => pts[60][1];
		const edge = (pts: [number, number][]) => pts[0][1];
		// Nothing risen at p = 0: the whole curve sits on the bottom edge.
		expect(crestPoints(0, false).every(([, y]) => y === 100)).toBe(true);
		// It rises (smaller y is higher), symmetrical, and the edges stay low while it is small.
		expect(centre(mid)).toBeLessThan(centre(start));
		expect(edge(start)).toBeGreaterThan(99);
		expect(Math.abs(start[30][1] - start[90][1])).toBeLessThan(1e-9);
		// At p = 1 it has flattened: the dip from centre to edge is a few percent.
		expect(centre(end)).toBeCloseTo(0, 5);
		expect(edge(end)).toBeLessThan(5);
		expect(edge(end)).toBeLessThan(edge(mid));
		// The width factor is 12 + 310 p^4, doubled on phones.
		expect(crestWidth(0, false)).toBe(12);
		expect(crestWidth(1, false)).toBe(322);
		expect(crestWidth(1, true)).toBe(644);
		expect(crestPoints(0.5, true)[0][1]).toBeLessThan(crestPoints(0.5, false)[0][1]);
	});

	it('crest clip is a polygon of the curve plus the two bottom corners', () => {
		const clip = crestClip(0.6, false);
		expect(clip.startsWith('polygon(0% ')).toBe(true);
		expect(clip.endsWith(',100% 100%,0% 100%)')).toBe(true);
		expect(clip.split(',').length).toBe(CREST_POINTS + 2);
	});

	it('splits a sentence into words of letters and counts letters, not spaces', () => {
		expect(splitWords('You  could be')).toEqual([
			['Y', 'o', 'u'],
			['c', 'o', 'u', 'l', 'd'],
			['b', 'e']
		]);
		expect(letterCount('You could be one of them.')).toBe(20);
		expect(letterCount('')).toBe(0);
	});

	it('maps scroll to progress between 80% down the first top and the last bottom', () => {
		const H = 1000;
		expect(inkProgress(800, 2800, H)).toBe(0); // first top at 80%
		expect(inkProgress(1200, 3200, H)).toBe(0);
		expect(inkProgress(-1200, 800, H)).toBe(1); // last bottom at 80%
		expect(inkProgress(-200, 1800, H)).toBeCloseTo(0.5, 5);
	});

	it('inks in: paragraph fade (40 units), then letters 0.2 to 1 over 10 units each, left to right', () => {
		const counts = [10, 20];
		const total = inkTotal(counts);
		expect(total).toBe(40 + 10 + 10 + 40 + 20 + 10);
		const at = (units: number) => inkAt(units / total, counts);
		// Before anything: nothing shown.
		expect(at(0)[0].opacity).toBe(0);
		// Halfway through the fade: the paragraph is half way to faint, letters faint.
		expect(at(20)[0].opacity).toBeCloseTo(0.5, 5);
		expect(at(20)[0].letters.every((o) => o === FAINT)).toBe(true);
		// Fade done, no letter started.
		expect(at(40)[0].opacity).toBe(1);
		expect(at(40)[0].letters.every((o) => o === FAINT)).toBe(true);
		// 5 units into the letters: letter 0 half inked, letter 5 only just starting, 6+ faint.
		const s = at(45)[0].letters;
		expect(s[0]).toBeCloseTo(0.6, 5);
		expect(s[5]).toBe(FAINT);
		expect(s[9]).toBe(FAINT);
		// Left to right: never darker to the right of a lighter letter.
		for (let i = 1; i < s.length; i++) expect(s[i]).toBeLessThanOrEqual(s[i - 1]);
		// All of paragraph one inked at 40 + 10 + 10 units, paragraph two not yet begun.
		expect(at(60)[0].letters.every((o) => o === 1)).toBe(true);
		expect(at(60)[1].opacity).toBe(0);
		// The second paragraph starts after the first (its fade begins at 60).
		expect(at(80)[1].opacity).toBeCloseTo(0.5, 5);
		// The end: everything inked.
		expect(
			at(total)
				.flatMap((p) => p.letters)
				.every((o) => o === 1)
		).toBe(true);
		expect(at(total).every((p) => p.opacity === 1)).toBe(true);
	});

	it('quantises to 0.02', () => {
		expect(quantize(0.2)).toBeCloseTo(0.2, 10);
		expect(quantize(0.2149)).toBeCloseTo(0.22, 10);
		expect(quantize(0.2099)).toBeCloseTo(0.2, 10);
		const s = inkAt(0.333, [30]);
		for (const o of s[0].letters)
			expect(Math.abs(o / 0.02 - Math.round(o / 0.02))).toBeLessThan(1e-6);
	});
});

describe('guides fly variant', () => {
	const guide = {
		id: 'g',
		type: 'guides',
		variant: 'fly',
		title: 'Start here',
		lede: '',
		figure: '',
		link: null
	};

	it('is a guides variant with an optional statement field', () => {
		const spec = BLOCKS.guides.fields;
		expect(spec.find((f) => f.name === 'variant')?.options).toContain('fly');
		expect(spec.find((f) => f.name === 'statement')?.leaveOut).toBe(true);
		expect(problems([guide])).toEqual([]);
		expect(problems([{ ...guide, statement: 'Learn at home.' }])).toEqual([]);
		expect(problems([{ ...guide, statement: 3 }]).length).toBe(1);
		expect(problems([{ ...guide, variant: 'swoop' }]).length).toBe(1);
	});

	it('/learn no longer uses it (one starter video per job since 2026-11-30); the variant stays for stored pages', () => {
		const b = defaultPage('learn').blocks.find((x) => x.id === 'start');
		expect(b?.type === 'guides' && b.variant).toBe('startHere');
	});

	it('orders cards from the centre top, then its neighbours, outward', () => {
		const r = flyRanks(9);
		// Cell (row 0, col 1) is first; then left, right, below; then the row below its sides.
		expect(r[1]).toBe(0);
		expect(r[0]).toBe(1);
		expect(r[2]).toBe(2);
		expect(r[4]).toBe(3);
		expect(r[3]).toBe(4);
		expect(r[5]).toBe(5);
		expect(r[7]).toBe(6);
		expect([...r].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
		// A last row of one card (10 cards): ranks are still a permutation.
		expect([...flyRanks(10)].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
	});

	it('staggers each rank by 0.06 progress units', () => {
		expect(flyStart(1) - flyStart(0)).toBeCloseTo(0.06, 10);
		expect(flyStart(5) - flyStart(2)).toBeCloseTo(0.18, 10);
		expect(FLY.stagger).toBe(0.06);
	});

	it('eases out quartically', () => {
		expect(easeOutQuart(0)).toBe(0);
		expect(easeOutQuart(1)).toBe(1);
		expect(easeOutQuart(0.5)).toBeCloseTo(1 - 0.5 ** 4, 10);
		expect(easeOutQuart(2)).toBe(1);
	});

	it('smooths with blend = 1 - 0.82^dt', () => {
		expect(smoothTo(0, 1, 1)).toBeCloseTo(0.18, 10);
		expect(smoothTo(0, 1, 2)).toBeCloseTo(1 - 0.82 ** 2, 10);
		expect(smoothTo(0.5, 0.5, 3)).toBe(0.5);
		expect(smoothTo(0, 1, 0)).toBe(0);
	});

	it('flies only above 1000px with 6 or more cards and no reduced motion', () => {
		expect(canFly(1440, 10, false)).toBe(true);
		expect(canFly(1001, 6, false)).toBe(true);
		expect(canFly(1000, 10, false)).toBe(false);
		expect(canFly(1440, 5, false)).toBe(false);
		expect(canFly(1440, 10, true)).toBe(false);
	});

	it('a card starts small, far, tilted and blurred, and lands exactly in place', () => {
		const rank = flyRanks(9);
		const w = 1400;
		const h = 900;
		const first = cardFrame(0, 1, rank, w, h);
		expect(first.opacity).toBe(0);
		expect(first.scale).toBeCloseTo(FLY.startScale, 10);
		expect(first.z).toBe(FLY.depth);
		expect(first.blur).toBe(FLY.blur);
		expect(Math.abs(first.rotateX)).toBe(FLY.tilt);
		expect(Math.abs(first.rotateY)).toBe(FLY.swing);
		expect(Math.abs(first.rotateZ)).toBe(FLY.bank);
		// The top row comes from above, the others from below, the outer columns from the side.
		expect(first.y).toBeLessThan(0);
		expect(cardFrame(0, 4, rank, w, h).y).toBeGreaterThan(0);
		expect(cardFrame(0, 0, rank, w, h).x).toBeLessThan(0);
		expect(cardFrame(0, 2, rank, w, h).x).toBeGreaterThan(0);
		// Landed.
		const end = cardFrame(totalUnits(9), 1, rank, w, h);
		expect(end).toMatchObject({ scale: 1, blur: 0, opacity: 1 });
		expect(Math.abs(end.x) + Math.abs(end.y)).toBeLessThan(1e-9);
		expect(Math.abs(end.z)).toBe(0);
		expect(Math.abs(end.rotateX) + Math.abs(end.rotateY) + Math.abs(end.rotateZ)).toBe(0);
		// The centre top starts before its neighbours, which start before the next row.
		const u = flyStart(4) + 0.05;
		expect(cardFrame(u, 1, rank, w, h).t).toBeGreaterThan(cardFrame(u, 0, rank, w, h).t);
		expect(cardFrame(u, 0, rank, w, h).t).toBeGreaterThan(cardFrame(u, 3, rank, w, h).t);
	});

	it('the statement holds, then blurs to 6px, fades and shrinks to 0.82; the grid then drifts', () => {
		expect(statementFrame(0)).toEqual({ blur: 0, opacity: 1, scale: 1 });
		const gone = statementFrame(1);
		expect(gone.blur).toBe(6);
		expect(gone.opacity).toBe(0);
		expect(gone.scale).toBeCloseTo(0.82, 10);
		expect(driftAt(0, 9)).toBe(0);
		expect(driftAt(totalUnits(9), 9)).toBeCloseTo(1, 10);
		expect(unitsAt(0, 9)).toBe(0);
		expect(unitsAt(1, 9)).toBe(totalUnits(9));
		expect(unitsAt(2, 9)).toBe(totalUnits(9));
	});
});
