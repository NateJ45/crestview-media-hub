// The page editor's pure helpers: new sections, moving, first words, pictures, and the
// validator's problems in plain words. Placeholder content only.
import { describe, expect, it } from 'vitest';
import { defaultPage } from '#lib/content/pages/index.js';
import {
	emptyBlock,
	fieldProblems,
	choiceWords,
	firstWords,
	insertedAfter,
	moved,
	newBlockId,
	photoRefs
} from './edit';
import { BLOCK_TYPES } from './registry';
import type { PageMeta } from './types';
import { validatePageMeta } from './validate';

const page = (blocks: PageMeta['blocks']): PageMeta => ({
	seo: { title: 'Test', description: '', image: null },
	blocks
});

describe('emptyBlock', () => {
	it('gives every type a fresh id and fields the validator knows', () => {
		for (const t of BLOCK_TYPES) {
			const b = emptyBlock(t, [`${t}-1`]);
			expect(b.id).toBe(`${t}-2`);
			const r = validatePageMeta(page([b]));
			// Only a required link left empty may fail (it needs words and an address).
			if (!r.ok) expect(r.problems.every((p) => /should link to/.test(p))).toBe(true);
		}
	});
	it('a new text section passes as it is', () => {
		expect(validatePageMeta(page([emptyBlock('text', [])])).ok).toBe(true);
	});
	it('picks the first free number', () => {
		expect(newBlockId('quote', ['quote-1', 'quote-3'])).toBe('quote-2');
	});
});

describe('moving and inserting', () => {
	it('moves one place and stops at the ends', () => {
		expect(moved(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
		expect(moved(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
		expect(moved(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
	});
	it('inserts after a row, at the top, or at the end', () => {
		expect(insertedAfter(['a', 'b'], 0, 'x')).toEqual(['a', 'x', 'b']);
		expect(insertedAfter(['a', 'b'], -1, 'x')).toEqual(['x', 'a', 'b']);
		expect(insertedAfter(['a', 'b'], 9, 'x')).toEqual(['a', 'b', 'x']);
	});
});

describe('firstWords', () => {
	it('reads the first words, plain, and cuts them short', () => {
		const b = { ...emptyBlock('text', []), text: 'Come and **try** a [Sunday](/try) with Sam' };
		expect(firstWords(b as never)).toBe('Come and try a Sunday with Sam');
		expect(firstWords(b as never, 12)).toBe('Come and tr…');
	});
	it('looks inside the first item when the section has no words of its own', () => {
		const b = emptyBlock('steps', []);
		(b as { items: unknown[] }).items = [{ title: 'Arrive early', text: '' }];
		expect(firstWords(b)).toBe('Arrive early');
	});
});

describe('photoRefs', () => {
	it('finds every picture, inside items and the share picture too', () => {
		const home = defaultPage('home');
		home.seo.image = 'media:share-test';
		const refs = photoRefs(home);
		expect(refs[0]).toEqual({ at: 'seo.image', ref: 'media:share-test' });
		expect(refs.some((r) => /^blocks\[\d+\]\.jobs\[\d+\]\.photo$/.test(r.at))).toBe(true);
	});
});

describe('fieldProblems', () => {
	it('puts each problem next to its field in plain words', () => {
		const r = fieldProblems([
			'blocks[2] (hero).buttons: should link to /..., #..., https://, http:// or mailto:',
			'blocks[0] (text).text: "javascript:alert(1)" should link to /..., #..., https://, http:// or mailto:',
			'blocks[1] (steps).items[0].link: should be a link (label and address)',
			'seo.title: should be words',
			'blocks: should be a list'
		]);
		expect(r[0]).toMatchObject({ block: 2, field: 'buttons' });
		expect(r[0].message).toMatch(/starts with \/ for a page on this site/);
		expect(r[1]).toMatchObject({ block: 0, field: 'text' });
		expect(r[1].message).toMatch(/The link to "javascript:alert\(1\)" will not work/);
		expect(r[2]).toMatchObject({ block: 1, field: 'items[0].link' });
		expect(r[3]).toEqual({ block: null, field: 'seo.title', message: 'Give the page a title.' });
		expect(r[4]).toMatchObject({ block: null, field: '' });
	});
	it('matches the paths validatePageMeta really gives', () => {
		const b = { ...emptyBlock('cta', []) };
		const r = validatePageMeta(page([b]));
		expect(r.ok).toBe(false);
		if (!r.ok) expect(fieldProblems(r.problems)[0]).toMatchObject({ block: 0, field: 'button' });
	});
});

describe('choiceWords', () => {
	it('reads photo as a job, except in a Style select', () => {
		expect(choiceWords('photo', 'key')).toBe('Photo');
		expect(choiceWords('photo', 'tone')).toBe('Photo');
		expect(choiceWords('photo', 'variant')).toBe('Big photo');
		expect(choiceWords('video')).toBe('Video');
	});

	it('offers photo and video as job keys and crews', async () => {
		const { CREWS, JOB_KEYS, NEWS_TONES } = await import('./types');
		for (const k of ['photo', 'video']) {
			expect(JOB_KEYS).toContain(k);
			expect(CREWS).toContain(k);
			expect(NEWS_TONES).toContain(k);
		}
	});
});
