// The palette's ranking, grouping, dates and recent pages. Invented items only.
import { describe, expect, it } from 'vitest';
import { groupResults, searchItems } from './rank';
import {
	dateMatches,
	pageTitle,
	pushRecent,
	resultsFor,
	startGroups,
	withoutCurrentLook
} from './palette';
import { SEARCH_KINDS, type SearchItem } from './types';

describe('withoutCurrentLook', () => {
	const run = (r: SearchItem['run']): SearchItem => ({
		kind: 'action',
		key: `action:${r}`,
		href: '#',
		title: String(r),
		text: '',
		run: r
	});
	const all = [
		run('theme-dark'),
		run('theme-light'),
		run('text-large'),
		run('text-standard'),
		run('text-compact')
	];
	it('hides the action that would change nothing', () => {
		const shown = withoutCurrentLook(all, { dark: true, large: false, compact: false }).map(
			(i) => i.run
		);
		expect(shown).toEqual(['theme-light', 'text-large', 'text-compact']);
	});
	it('offers Standard and Large while Compact is on', () => {
		const shown = withoutCurrentLook(all, { dark: false, large: false, compact: true }).map(
			(i) => i.run
		);
		expect(shown).toEqual(['theme-dark', 'text-large', 'text-standard']);
	});
});

const item = (
	kind: SearchItem['kind'],
	key: string,
	title: string,
	extra: Partial<SearchItem> = {}
) => ({ kind, key, href: `/${key}`, title, text: '', ...extra }) as SearchItem;

const items: SearchItem[] = [
	item('guide', 'guide:sound/mics', 'Wireless microphone', { text: 'Change the batteries.' }),
	item('fix', 'guide:troubleshooting', 'Troubleshooting', { text: 'Start here.' }),
	item('fix', 'guide:troubleshooting/no-sound', 'No sound in the room', {
		keywords: ['no sound', 'silent speakers']
	}),
	item('checklist', 'checklist:Traditional|Sound', 'Traditional Sound checklist', {
		text: 'Turn on the desk. Check the microphone batteries.'
	}),
	item('sunday', 'sunday:2026-11-29', 'Sun, Nov 29', {
		date: '2026-11-29',
		keywords: ['november 29', 'nov 29', '11/29']
	}),
	item('sunday', 'sunday:2026-12-24', 'Thu, Dec 24, Christmas Eve', { date: '2026-12-24' }),
	item('screen', 'screen:/admin/schedule', 'Schedule', { text: 'Pick a name for any job.' }),
	item('action', 'action:schedule', "Open this Sunday's schedule", { keywords: ['schedule'] })
];

describe('searchItems', () => {
	it('is typo tolerant and puts keyword hits first', () => {
		const hits = searchItems(items, 'no sond');
		expect(hits[0].key).toBe('guide:troubleshooting/no-sound');
	});

	it('finds checklist steps and marks the words in the snippet', () => {
		const hits = searchItems(items, 'batteries');
		expect(hits.map((h) => h.kind)).toEqual(expect.arrayContaining(['guide', 'checklist']));
		const c = hits.find((h) => h.kind === 'checklist')!;
		expect(c.marks.length).toBeGreaterThan(0);
		const [a, b] = c.marks[0];
		expect(c.snippet.slice(a, b).toLowerCase()).toBe('batteries');
	});

	it('leads with the row named exactly what was typed', () => {
		const rows = [
			item('screen', 'screen:trainer', 'Stream trainer', {
				keywords: ['camera', 'phone', 'notices']
			}),
			item('screen', 'screen:plan', 'Camera plan'),
			item('screen', 'screen:camera', 'Camera'),
			item('screen', 'screen:phones', 'Phone notices'),
			item('screen', 'screen:desk', 'Sound desk trainer', { keywords: ['sound', 'desk'] }),
			item('screen', 'screen:sound', 'Sound', { keywords: ['sound', 'job'] })
		];
		expect(searchItems(rows, 'camera').map((h) => h.title)).toEqual([
			'Camera',
			'Stream trainer',
			'Camera plan'
		]);
		expect(searchItems(rows, 'phone notices')[0].title).toBe('Phone notices');
		// Also before a longer name that starts with the word and has it as a keyword.
		expect(searchItems(rows, 'sound').map((h) => h.title)).toEqual(['Sound', 'Sound desk trainer']);
		// Half typed, the names that start with it come before one that has the word elsewhere.
		expect(searchItems(rows, 'cam').map((h) => h.title)).toEqual([
			'Camera plan',
			'Camera',
			'Stream trainer'
		]);
	});

	it('needs every word to match somewhere', () => {
		expect(searchItems(items, 'microphone zebra')).toEqual([]);
	});
});

describe('groupResults', () => {
	it('leads with Fix it now, then groups by their best hit', () => {
		const hits = searchItems(items, 'schedule sound');
		const fixy = [
			...hits,
			{ ...items[2], snippet: '', marks: [], score: 0.1 } // a weak fix still leads
		];
		const groups = groupResults(fixy, SEARCH_KINDS);
		expect(groups[0].kind).toBe('fix');
	});
});

describe('dates in the palette', () => {
	it('finds the rota row for a day, and the Sunday after a weekday', () => {
		expect(dateMatches(items, 'Dec 24', '2026-11-25').map((h) => h.key)).toEqual([
			'sunday:2026-12-24'
		]);
		expect(dateMatches(items, 'nov 27', '2026-11-25').map((h) => h.key)).toEqual([
			'sunday:2026-11-29'
		]);
		expect(dateMatches(items, 'this sunday', '2026-11-25')[0].key).toBe('sunday:2026-11-29');
		expect(dateMatches(items, 'microphone', '2026-11-25')).toEqual([]);
	});

	it('puts the date row first, without repeating it', () => {
		const groups = resultsFor(items, 'nov 29', '2026-11-25');
		expect(groups[0].kind).toBe('sunday');
		expect(groups[0].hits.filter((h) => h.key === 'sunday:2026-11-29')).toHaveLength(1);
	});
});

describe('startGroups', () => {
	it('lists the fixes (not the section front page) and the actions', () => {
		const groups = startGroups(items);
		expect(groups.map((g) => g.kind)).toEqual(['fix', 'action']);
		expect(groups[0].hits.map((h) => h.key)).toEqual(['guide:troubleshooting/no-sound']);
	});
});

describe('recent pages', () => {
	it('keeps team and leader pages, newest first, no repeats', () => {
		let list = pushRecent([], { href: '/my', title: 'My Sundays' });
		list = pushRecent(list, { href: '/wiki/sound', title: 'Sound' });
		list = pushRecent(list, { href: '/my', title: 'My Sundays' });
		list = pushRecent(list, { href: '/jobs', title: 'The jobs' });
		expect(list.map((r) => r.href)).toEqual(['/my', '/wiki/sound']);
		for (let i = 0; i < 9; i++) list = pushRecent(list, { href: `/wiki/p${i}`, title: `P${i}` });
		expect(list).toHaveLength(5);
	});

	it('trims the site name from the page title', () => {
		expect(pageTitle('Schedule | Crestview Media Team')).toBe('Schedule');
		expect(pageTitle('My Sundays')).toBe('My Sundays');
		expect(pageTitle('(5) My Schedule · Crestview Media & Worship')).toBe('My Schedule');
	});
});
