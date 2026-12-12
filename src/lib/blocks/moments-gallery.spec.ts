import { describe, expect, it } from 'vitest';
import {
	GALLERY_MAX,
	galleryEcho,
	galleryMoments,
	galleryPan,
	galleryRows,
	galleryShape,
	galleryZoom,
	eventKey,
	yearEvents,
	type Moment
} from './moments';

const m = (i: number, still = true): Moment => ({
	id: `m${i}`,
	kind: 'photo',
	caption: '',
	alt: `Picture ${i}`,
	still: still ? { src: `/p${i}.jpg`, position: '50% 50%' } : null
});

describe('moments gallery', () => {
	it('keeps only items with a still, up to the cap', () => {
		const list = Array.from({ length: 40 }, (_, i) => m(i, i !== 2));
		const g = galleryMoments(list);
		expect(g).toHaveLength(GALLERY_MAX);
		expect(g.some((x) => x.id === 'm2')).toBe(false);
	});
	it('deals tiles into rows in turn', () => {
		expect(galleryRows(7)).toEqual([
			[0, 3, 6],
			[1, 4],
			[2, 5]
		]);
		expect(galleryRows(2)).toEqual([[0], [1]]);
		expect(galleryRows(0)).toEqual([]);
	});
	it('fixes shapes by index', () => {
		expect(galleryShape(0)).toBe(galleryShape(9));
		expect(galleryShape(1)).toBe(1.5);
	});
	it('pans rows in turn, the middle row the other way and slower', () => {
		expect(galleryPan(0, 1000, 0)).toBe(0);
		expect(galleryPan(1, 1000, 0)).toBe(-1000);
		expect(galleryPan(0, 1000, 1)).toBe(-800);
		expect(galleryPan(1, 1000, 1)).toBe(0);
		expect(galleryPan(2, -50, 0)).toBe(0);
	});
	it('settles the opening zoom over the first quarter', () => {
		expect(galleryZoom(0)).toBe(1.3);
		expect(galleryZoom(0.25)).toBe(1);
		expect(galleryZoom(0.9)).toBe(1);
		expect(galleryZoom(0.1)).toBeLessThan(1.3);
	});
});

describe('galleryEcho', () => {
	it('fills a short row up to the least, cycling through every tile', () => {
		expect(galleryEcho(2, 6, 0)).toEqual([1, 2, 3, 4, 5, 0]);
		expect(galleryEcho(2, 6, 1)).toEqual([3, 4, 5, 0, 1, 2]);
	});
	it('adds nothing to a long row or with no tiles', () => {
		expect(galleryEcho(8, 18, 0)).toEqual([]);
		expect(galleryEcho(0, 0, 0)).toEqual([]);
	});
	it('works with a single tile', () => {
		expect(galleryEcho(1, 1, 2, 3)).toEqual([0, 0]);
	});
});

describe('the year index', () => {
	const at = (id: string): Moment => ({ ...m(0), id });
	it('groups life-<event>-NN pictures, in church-year order, and skips clips and unknowns', () => {
		const tiles = [
			'media:life-vbs-02',
			'media:life-easter-04',
			'media:life-clip-violin',
			'media:moment-04',
			'media:life-vbs-23',
			'media:life-nothing-01',
			'media:life-ash-01'
		].map(at);
		const ev = yearEvents(tiles);
		expect(ev.map((e) => e.key)).toEqual(['ash', 'easter', 'vbs']);
		expect(ev[2].tiles).toEqual([0, 4]);
		expect(ev.every((e) => !/[0-9]/.test(e.name))).toBe(true);
	});
	it('is empty with no known events', () => {
		expect(yearEvents([at('media:moment-04')])).toEqual([]);
		expect(eventKey('media:life-sunday-03')).toBe('sunday');
	});
});
