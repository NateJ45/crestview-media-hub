import { describe, expect, it } from 'vitest';
import type { Photo } from '#lib/content/photos.js';
import { cellAt, figureOf, resolveFrames, resolveWork, stepFrame, WORK_MAX } from './portfolio';
import type { LibraryPhotos } from './photos';
import { validatePageMeta } from './validate';
import type { PageMeta } from './types';

const photo = (stem: string): Photo => ({ stem, alt: `Alt ${stem}`, width: 1200, height: 800 });
const lib = (ids: string[]): LibraryPhotos =>
	Object.fromEntries(ids.map((id) => [id, photo(id)])) as unknown as LibraryPhotos;
const item = (id: string, caption = '', when = '') => ({ photo: `media:${id}`, caption, when });

describe('the portfolio grid', () => {
	it('swaps the wide cell every row and rests the narrow one top, then bottom', () => {
		expect([0, 1, 2, 3, 4, 5].map((i) => cellAt(i).cell)).toEqual([
			'big',
			'small',
			'small',
			'big',
			'big',
			'small'
		]);
		expect(cellAt(0).rest).toBe('start');
		expect(cellAt(2).rest).toBe('end');
		expect(cellAt(0).shape).toBe('landscape');
		expect(cellAt(1).shape).toBe('portrait');
	});

	it('puts two narrow pictures side by side on a phone, and never one beside a hole', () => {
		const ids = Array.from({ length: WORK_MAX }, (_, i) => `p${i}`);
		const wall = (n: number) =>
			resolveWork(
				ids.slice(0, n).map((i) => item(i)),
				lib(ids)
			);
		const halves = (n: number) =>
			wall(n)
				.filter((w) => w.phone === 'half')
				.map((w) => w.index);
		expect(halves(14)).toEqual([1, 2, 5, 6, 9, 10]);
		expect(halves(7)).toEqual([1, 2]);
		expect(halves(5)).toEqual([1, 2]);
		expect(halves(2)).toEqual([]);
		for (let n = 1; n <= WORK_MAX; n++) {
			const list = wall(n);
			for (let i = 0; i < list.length; i++) {
				if (list[i].phone !== 'half') continue;
				expect(list[i + 1]?.phone).toBe('half');
				expect([list[i].shape, list[++i].shape]).toEqual(['portrait', 'portrait']);
			}
		}
	});

	it('numbers the figures from 01', () => {
		expect(figureOf(0)).toBe('01');
		expect(figureOf(11)).toBe('12');
	});

	it('drops pictures that do not resolve and keeps the order and the captions', () => {
		const w = resolveWork(
			[item('a', 'First', 'Spring'), item('gone'), item('b'), item('c'), item('d'), item('e')],
			lib(['a', 'b', 'c', 'd', 'e'])
		);
		expect(w.map((x) => x.photo.stem)).toEqual(['a', 'b', 'c', 'd', 'e']);
		expect(w[0]).toMatchObject({ caption: 'First', when: 'Spring', figure: '01' });
		// The caption falls back to the picture's own description.
		expect(w[1].caption).toBe('Alt b');
	});

	it('looks deliberate with as few as four and with twenty-four, ending on a wide cell', () => {
		const ids = Array.from({ length: 30 }, (_, i) => `p${i}`);
		const four = resolveWork(
			ids.slice(0, 4).map((i) => item(i)),
			lib(ids)
		);
		expect(four).toHaveLength(4);
		const many = resolveWork(
			ids.map((i) => item(i)),
			lib(ids)
		);
		expect(many).toHaveLength(WORK_MAX);
		const odd = resolveWork(
			ids.slice(0, 5).map((i) => item(i)),
			lib(ids)
		);
		expect(odd).toHaveLength(5);
		expect(odd[4]).toMatchObject({ cell: 'big', shape: 'landscape' });
	});

	it('tops up from the fallback below four, never repeating a picture', () => {
		const w = resolveWork([item('a')], lib(['a']), [
			photo('a'),
			photo('x'),
			photo('y'),
			photo('z')
		]);
		expect(w.map((x) => x.photo.stem)).toEqual(['a', 'x', 'y', 'z']);
	});

	it('shows nothing for an empty page with no fallback', () => {
		expect(resolveWork([item('a')], lib([]))).toEqual([]);
	});
});

describe('the contact sheet', () => {
	it('skips clips that do not resolve and numbers the rest', () => {
		const videos = {
			a: {
				src: '/a.mp4',
				poster: '/a.jpg',
				posterSet: null,
				objectPosition: '50% 50%',
				alt: 'Clip A'
			},
			b: null
		} as never;
		const f = resolveFrames(
			[
				{ media: 'media:a', caption: '' },
				{ media: 'media:b', caption: 'Hidden' },
				{ media: 'media:missing', caption: '' }
			],
			videos
		);
		expect(f).toHaveLength(1);
		expect(f[0]).toMatchObject({ figure: '01', caption: 'Clip A', src: '/a.mp4' });
	});

	it('steps through a ring', () => {
		expect(stepFrame(0, -1, 3)).toBe(2);
		expect(stepFrame(2, 1, 3)).toBe(0);
		expect(stepFrame(0, 1, 0)).toBe(0);
	});
});

describe('the portfolio blocks as stored pages', () => {
	const page = (blocks: unknown[]) =>
		({ seo: { title: 't', description: 'd', image: null }, blocks }) as unknown as PageMeta;
	const ok = (b: unknown) => validatePageMeta(page([b])).ok;
	const portfolio = {
		id: 'gallery',
		type: 'portfolio',
		title: 'Work',
		lede: '',
		items: [{ photo: 'media:a', caption: 'A' }]
	};
	const strip = {
		id: 'year',
		type: 'filmStrip',
		title: 'Clips',
		lede: '',
		items: [{ media: 'media:a', caption: '' }]
	};
	const pair = {
		id: 'jobs',
		type: 'jobPair',
		title: 'Two jobs',
		lede: '',
		columns: [
			{ job: 'photo', heading: 'H', text: 'T', facts: [{ label: 'L', text: 'W' }], cta: 'Try' },
			{ job: 'video', heading: 'H', text: 'T', facts: [], cta: '' }
		]
	};

	it('validates, with the optional fields missing', () => {
		expect(ok(portfolio)).toBe(true);
		expect(
			ok({
				...portfolio,
				eyebrow: 'Selected',
				items: [{ photo: null, caption: 'A', when: 'Spring' }]
			})
		).toBe(true);
		expect(ok(strip)).toBe(true);
		expect(ok(pair)).toBe(true);
	});

	it('refuses a bad picture, an unknown job and too many items', () => {
		expect(ok({ ...portfolio, items: [{ photo: '/x.jpg', caption: 'A' }] })).toBe(false);
		expect(ok({ ...portfolio, items: Array.from({ length: 25 }, () => portfolio.items[0]) })).toBe(
			false
		);
		expect(ok({ ...pair, columns: [{ ...pair.columns[0], job: 'organ' }] })).toBe(false);
		expect(
			ok({
				...pair,
				columns: [
					{
						...pair.columns[0],
						facts: Array.from({ length: 5 }, () => ({ label: 'a', text: 'b' }))
					}
				]
			})
		).toBe(false);
		expect(ok({ ...strip, items: Array.from({ length: 13 }, () => strip.items[0]) })).toBe(false);
	});

	it('accepts the plate hero with its marks, and refuses a mark with an unsafe link', () => {
		const hero = {
			id: 'top',
			type: 'hero',
			variant: 'plate',
			title: 'T',
			lede: '',
			photo: null,
			buttons: [],
			badges: [],
			sunday: 'hide',
			marks: [{ job: 'photo', text: 'Catch', href: '#jobs' }]
		};
		expect(ok(hero)).toBe(true);
		expect(ok({ ...hero, marks: [{ job: 'photo', text: 'x', href: 'javascript:alert(1)' }] })).toBe(
			false
		);
		expect(ok({ ...hero, marks: undefined })).toBe(true);
	});
});
