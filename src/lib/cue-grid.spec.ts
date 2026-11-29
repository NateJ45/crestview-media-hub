import { describe, expect, it } from 'vitest';
import {
	columnsFromTops,
	indexFromHash,
	inspectorJobs,
	isSectionStart,
	keyToStep,
	lastSpan,
	sectionChips,
	sectionIcon,
	sectionOf,
	sectionTone,
	stepIndex
} from './cue-grid.js';

const items = [
	{ section: 'Gathering' },
	{ section: 'Gathering' },
	{ section: 'The Word' },
	{ section: 'Response' },
	{ section: 'Response' }
];

describe('sections', () => {
	it('makes one chip per section with its first item and count', () => {
		const c = sectionChips(items);
		expect(c.map((x) => [x.title, x.first, x.count, x.tone])).toEqual([
			['Gathering', 0, 2, 1],
			['The Word', 2, 1, 2],
			['Response', 3, 2, 3]
		]);
	});
	it('cycles six colours', () => {
		expect(sectionTone(0)).toBe(1);
		expect(sectionTone(5)).toBe(6);
		expect(sectionTone(6)).toBe(1);
	});
	it('names the section only on its first tile', () => {
		expect(items.map((_, i) => isSectionStart(items, i))).toEqual([true, false, true, true, false]);
		expect(isSectionStart(items, 9)).toBe(false);
	});
	it('finds the section of an item', () => {
		const c = sectionChips(items);
		expect([0, 1, 2, 3, 4].map((i) => sectionOf(c, i))).toEqual([0, 0, 1, 2, 2]);
	});
	it('has an icon for the usual sections and a fallback', () => {
		expect(sectionIcon('The Word')).toBe('book');
		expect(sectionIcon('This Sunday')).toBe('list');
	});
});

describe('stepping', () => {
	it('moves one step and stops at the ends', () => {
		expect(stepIndex(0, 5, 'prev')).toBe(0);
		expect(stepIndex(4, 5, 'next')).toBe(4);
		expect(stepIndex(2, 5, 'next')).toBe(3);
		expect(stepIndex(2, 5, 'first')).toBe(0);
		expect(stepIndex(2, 5, 'last')).toBe(4);
	});
	it('moves a row up and down and stays when there is no row', () => {
		expect(stepIndex(5, 17, 'down', 4)).toBe(9);
		expect(stepIndex(15, 17, 'down', 4)).toBe(15);
		expect(stepIndex(5, 17, 'up', 4)).toBe(1);
		expect(stepIndex(1, 17, 'up', 4)).toBe(1);
	});
	it('copes with an empty list and a stale index', () => {
		expect(stepIndex(3, 0, 'next')).toBe(0);
		expect(stepIndex(99, 5, 'prev')).toBe(3);
	});
	it('maps keys', () => {
		expect(keyToStep('ArrowRight')).toBe('next');
		expect(keyToStep('Home')).toBe('first');
		expect(keyToStep('a')).toBeNull();
	});
	it('counts the columns from tile tops', () => {
		expect(columnsFromTops([10, 10, 10, 10, 120, 120])).toBe(4);
		expect(columnsFromTops([10, 10])).toBe(2);
		expect(columnsFromTops([])).toBe(1);
	});
});

describe('deep links and the inspector', () => {
	it('reads #item-N as a 0-based index', () => {
		expect(indexFromHash('#item-6', 17)).toBe(5);
		expect(indexFromHash('#item-18', 17)).toBeNull();
		expect(indexFromHash('#item-0', 17)).toBeNull();
		expect(indexFromHash('#other', 17)).toBeNull();
	});
	it('puts your job first, and nobody first on the worship page', () => {
		const jobs = ['sound', 'pp', 'cam', 'stream'] as const;
		expect(inspectorJobs(jobs, ['cam']).map((x) => x.job)).toEqual([
			'cam',
			'sound',
			'pp',
			'stream'
		]);
		expect(inspectorJobs(jobs, ['cam'])[0].yours).toBe(true);
		const w = inspectorJobs(jobs, ['cam'], true);
		expect(w.map((x) => x.job)).toEqual(['sound', 'pp', 'cam', 'stream']);
		expect(w.some((x) => x.yours)).toBe(false);
	});
});

describe('last tile span', () => {
	it('spans the leftover columns', () => {
		expect(lastSpan(3, 2)).toBe(2);
		expect(lastSpan(5, 4)).toBe(4);
		expect(lastSpan(4, 4)).toBe(1);
		expect(lastSpan(7, 3)).toBe(3);
		expect(lastSpan(3, 1)).toBe(1);
	});
});
