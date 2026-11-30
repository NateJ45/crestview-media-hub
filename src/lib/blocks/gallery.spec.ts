import { describe, expect, it } from 'vitest';
import { creativeGallery, creativePage } from '#lib/content/pages/creative.js';
import {
	galleryTiles,
	keyStep,
	nearestTile,
	openable,
	riseDelay,
	stepIndex,
	swipeStep
} from './gallery';
import { BLOCKS } from './registry';
import type { GalleryItem } from './types';
import { validatePageMeta } from './validate';

const photo = (id: string) => ({
	stem: id,
	alt: `Alt ${id}`,
	width: 2400,
	height: 1600,
	src: `/media/${id}/1200.jpg`,
	srcset: `/media/${id}/1200.jpg 1200w, /media/${id}/2400.jpg 2400w`
});
const item = (id: string | null, caption = 'A caption'): GalleryItem => ({
	photo: id ? `media:${id}` : null,
	caption,
	size: 'normal'
});
const page = (blocks: unknown[]) => ({
	seo: { title: 'Test', description: '', image: null },
	blocks
});
const gallery = (items: unknown[]) => ({
	id: 'g',
	type: 'gallery',
	title: 'Look',
	lede: '',
	items
});

describe('gallery block data', () => {
	it('validates against the registry, with up to nine pictures of a fixed size', () => {
		const ok = (items: unknown[]) => validatePageMeta(page([gallery(items)])).ok;
		const one = { photo: 'media:a-b', caption: 'Hi', size: 'wide' };
		expect(ok([one, { ...one, photo: null }])).toBe(true);
		expect(ok(Array.from({ length: 9 }, () => one))).toBe(true);
		expect(ok(Array.from({ length: 10 }, () => one))).toBe(false);
		expect(ok([{ ...one, size: 'huge' }])).toBe(false);
		expect(ok([{ ...one, photo: '/x.jpg' }])).toBe(false);
		expect(ok([{ ...one, extra: 1 }])).toBe(false);
		expect(BLOCKS.gallery.fields.find((f) => f.name === 'items')?.max).toBe(9);
	});

	it('is on the Creative page default, valid, with public-safe captions', () => {
		expect(validatePageMeta(creativePage()).ok).toBe(true);
		expect(creativeGallery.length).toBeGreaterThanOrEqual(2);
		expect(creativeGallery.length).toBeLessThanOrEqual(9);
		for (const g of creativeGallery) expect(g.caption).not.toMatch(/—|–/);
	});
});

describe('galleryTiles', () => {
	const lib = { a: photo('a'), c: photo('c') };

	it('draws a panel, never a broken image, for a missing or unreleased picture', () => {
		const tiles = galleryTiles([item('a'), item('missing'), item(null), item('c')], lib);
		expect(tiles.map((t) => !!t.photo)).toEqual([true, false, false, true]);
		// The lightbox steps through the real pictures only, in order.
		expect(tiles.map((t) => t.shown)).toEqual([0, -1, -1, 1]);
		expect(openable(tiles).map((t) => t.index)).toEqual([0, 3]);
	});

	it('keeps the stored width and height, so nothing shifts while pictures load', () => {
		const [t] = galleryTiles([item('a')], lib);
		expect([t.photo?.width, t.photo?.height]).toEqual([2400, 1600]);
	});

	it('stops at nine', () => {
		expect(
			galleryTiles(
				Array.from({ length: 12 }, () => item('a')),
				lib
			)
		).toHaveLength(9);
	});

	it('treats a picture the library marked not ready as a panel', () => {
		expect(galleryTiles([item('a')], { a: null })[0].photo).toBeUndefined();
	});
});

describe('lightbox movement', () => {
	it('wraps around in both directions', () => {
		expect(stepIndex(0, -1, 5)).toBe(4);
		expect(stepIndex(4, 1, 5)).toBe(0);
		expect(stepIndex(2, 1, 5)).toBe(3);
		expect(stepIndex(0, 1, 0)).toBe(0);
	});

	it('answers arrow keys, Home and End, and nothing else', () => {
		expect(keyStep('ArrowRight', 1, 4)).toBe(2);
		expect(keyStep('ArrowLeft', 0, 4)).toBe(3);
		expect(keyStep('Home', 2, 4)).toBe(0);
		expect(keyStep('End', 0, 4)).toBe(3);
		expect(keyStep('Escape', 0, 4)).toBeNull();
		expect(keyStep('Tab', 0, 4)).toBeNull();
		expect(keyStep('ArrowRight', 0, 0)).toBeNull();
	});

	it('swipes only on a clear sideways drag', () => {
		expect(swipeStep(-80, 5)).toBe(1);
		expect(swipeStep(80, -5)).toBe(-1);
		expect(swipeStep(20, 0)).toBeNull();
		expect(swipeStep(60, 60)).toBeNull();
	});
});

describe('phone row count', () => {
	it('names the tile nearest the left edge', () => {
		const offsets = [0, 352, 704, 1056];
		expect(nearestTile(offsets, 0)).toBe(0);
		expect(nearestTile(offsets, 340)).toBe(1);
		expect(nearestTile(offsets, 1000)).toBe(3);
		expect(nearestTile([], 0)).toBe(0);
	});
});

describe('tile rise', () => {
	it('staggers tiles and caps the wait', () => {
		expect(riseDelay(0)).toBe(0);
		expect(riseDelay(3)).toBe(210);
		expect(riseDelay(40)).toBe(560);
		expect(riseDelay(-2)).toBe(0);
	});
});
