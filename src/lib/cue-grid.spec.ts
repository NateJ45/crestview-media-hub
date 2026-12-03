import { describe, expect, it } from 'vitest';
import {
	boardColumns,
	columnsFromTops,
	indexFromHash,
	inspectorJobs,
	isSectionStart,
	itemIcon,
	keyToStep,
	pickColumns,
	fitGrid,
	COMPACT_ROW,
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

describe('board columns', () => {
	it('is ceil(stations / 2), at least one', () => {
		expect([0, 1, 2, 3, 4, 5, 6].map(boardColumns)).toEqual([1, 1, 1, 2, 2, 3, 3]);
	});
	it('keeps every board two rows of the same tiles', () => {
		for (const n of [2, 3, 4, 5, 6]) expect(Math.ceil(n / boardColumns(n))).toBe(2);
	});
});

describe('fitGrid', () => {
	const o = { minTile: 150, niceTile: 160 };
	it('keeps the usual rows when they fit the height', () => {
		expect(fitGrid(21, 1430, 400, o)).toEqual({ cols: 7, compact: false });
	});
	it('goes compact in a short window so every item shows without scrolling', () => {
		const f = fitGrid(21, 1000, 290, o);
		expect(f).toEqual({ cols: 7, compact: true });
		const rows = Math.ceil(21 / f.cols);
		expect(rows * COMPACT_ROW + (rows - 1) * 8).toBeLessThanOrEqual(290);
	});
	it('prefers narrower full-height tiles over compact ones when the width allows', () => {
		// Wide and short: 11 narrower tiles across make two rows tall enough to stay usual.
		expect(fitGrid(21, 1430, 290, o)).toEqual({ cols: 11, compact: false });
		// Tall enough for four usual rows once the tiles go narrower.
		expect(fitGrid(17, 713, 582, o)).toEqual({ cols: 5, compact: false });
	});
	it('stays compact with the widest count when even compact rows do not fit', () => {
		expect(fitGrid(40, 700, 150, o)).toEqual({ cols: 5, compact: true });
	});
	it('lets compact tiles go narrower so a narrow, short grid still fits', () => {
		// 780 wide: 4 usual tiles across, 6 compact ones, so 17 items take 3 rows.
		expect(fitGrid(17, 780, 320, o)).toEqual({ cols: 6, compact: true });
	});
	it('copes with no items', () => {
		expect(fitGrid(0, 700, 400, o)).toEqual({ cols: 4, compact: false });
	});
});

describe('pickColumns', () => {
	it('uses the widest count that fits when only the width limits it', () => {
		expect(pickColumns(17, 320, 5000)).toBe(2);
	});
	it('avoids a lone orphan row when the height allows', () => {
		// 800 wide: 6 columns of 120 leaves one empty cell in 3 rows
		expect(pickColumns(17, 800, 560)).toBe(6);
	});
	it('keeps the widest count when fewer columns would need scrolling', () => {
		expect(pickColumns(17, 710, 545)).toBe(5);
	});
	it('falls back to the widest count when nothing fits', () => {
		expect(pickColumns(40, 700, 200)).toBe(5);
	});
	it('copes with no items', () => {
		expect(pickColumns(0, 700, 400)).toBe(5);
	});
});

describe('itemIcon', () => {
	it('reads a spoken item by its title', () => {
		expect(itemIcon('Welcome video', 'talk')).toBe('screen');
		expect(itemIcon('Holy communion', 'talk')).toBe('cup');
		expect(itemIcon("The Lord's prayer", 'talk')).toBe('pray');
		expect(itemIcon('Prayer of reflection', 'talk')).toBe('pray');
		expect(itemIcon('Blessing', 'talk')).toBe('hand');
		expect(itemIcon('Benediction', 'talk')).toBe('hand');
		expect(itemIcon('Prayers and offering', 'talk')).toBe('gift');
		expect(itemIcon('Welcome and announcements', 'talk')).toBe('megaphone');
		expect(itemIcon('Countdown', 'talk')).toBe('clock');
	});
	it('keeps music, readings and the sermon to their kind', () => {
		expect(itemIcon('Sermon meditation', 'song')).toBe('music');
		expect(itemIcon('Opening scripture & prayer', 'read')).toBe('book');
		expect(itemIcon('Sermon', 'word')).toBe('lectern');
	});
	it('falls back to the kind icon for a title it does not know', () => {
		expect(itemIcon('Affirmation of faith', 'talk')).toBe('chat');
	});
});
