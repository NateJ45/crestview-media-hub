// The look-back's pure rules: months, the numbers a poster types, the chart bars and the calm
// words. Placeholder content only.
import { describe, expect, it } from 'vitest';
import {
	LOOKBACK_HINTS,
	LOOKBACK_PROBLEM_WORDS,
	addMonths,
	cleanHighlight,
	cleanMonthInput,
	isMonth,
	lastMonth,
	monthFrom,
	monthRun,
	monthWords,
	trendWords,
	viewsBars,
	viewsSentence,
	wholeNumber
} from './social-lookback.js';

describe('months', () => {
	it('walks across a year edge', () => {
		expect(addMonths('2026-01', -1)).toBe('2025-12');
		expect(addMonths('2026-12', 1)).toBe('2027-01');
		expect(lastMonth('2026-12-02')).toBe('2026-11');
		expect(lastMonth('2026-01-15')).toBe('2025-12');
	});
	it('defaults to the last finished month and reads the words', () => {
		expect(monthFrom(null, '2026-12-02')).toBe('2026-11');
		expect(monthFrom('nonsense', '2026-12-02')).toBe('2026-11');
		expect(monthFrom('2026-09', '2026-12-02')).toBe('2026-09');
		expect(isMonth('2026-13')).toBe(false);
		expect(monthWords('2026-11')).toBe('November 2026');
		expect(monthRun('2026-02', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
	});
});

describe('what the poster types', () => {
	it('reads whole numbers with commas, and blank as none', () => {
		expect(wholeNumber('1,250')).toBe(1250);
		expect(wholeNumber(' 40 ')).toBe(40);
		expect(wholeNumber('')).toBeNull();
		expect(wholeNumber('12.5')).toBe('bad');
		expect(wholeNumber('-3')).toBe('bad');
		expect(wholeNumber('lots')).toBe('bad');
	});
	it('checks the month numbers', () => {
		expect(cleanMonthInput({ viewsPerDay: '300', note: ' ok ' })).toEqual({
			ok: true,
			value: { viewsPerDay: 300, note: 'ok' }
		});
		expect(cleanMonthInput({ viewsPerDay: '', note: '' })).toMatchObject({
			ok: true,
			value: { viewsPerDay: null }
		});
		expect(cleanMonthInput({ viewsPerDay: 'x' })).toEqual({ ok: false, problem: 'per-day' });
		expect(cleanMonthInput({ note: 'a'.repeat(301) })).toEqual({ ok: false, problem: 'note-long' });
	});
	it('checks a best post: a name, where, a real day, views, and the reposting toggle', () => {
		const ok = cleanHighlight({
			title: ' Sam clip ',
			platform: 'facebook',
			views: '10',
			repost: 'on'
		});
		expect(ok).toEqual({
			ok: true,
			value: {
				title: 'Sam clip',
				platform: 'facebook',
				postedOn: null,
				views: 10,
				note: '',
				repost: true
			}
		});
		expect(cleanHighlight({ title: '', views: '1' })).toEqual({ ok: false, problem: 'title' });
		expect(cleanHighlight({ title: 'a', platform: 'tiktok', views: '1' })).toEqual({
			ok: false,
			problem: 'platform'
		});
		expect(cleanHighlight({ title: 'a', postedOn: '2026-02-31', views: '1' })).toEqual({
			ok: false,
			problem: 'date'
		});
		expect(cleanHighlight({ title: 'a', views: '' })).toEqual({ ok: false, problem: 'views' });
		expect(cleanHighlight({ title: 'a', views: '1' })).toMatchObject({
			ok: true,
			value: { repost: false }
		});
	});
});

describe('the chart and its words', () => {
	const months = [
		{ month: '2026-09', viewsPerDay: 100 },
		{ month: '2026-10', viewsPerDay: null },
		{ month: '2026-11', viewsPerDay: 180 }
	];
	it('gives a bar per month with a number and a word, and marks the current one', () => {
		const { data, current } = viewsBars(months, '2026-11');
		expect(current).toBe(2);
		expect(data.map((d) => [d.label, d.text])).toEqual([
			['Sep', '100'],
			['Oct', 'none yet'],
			['Nov', '180']
		]);
		expect(data[2].long).toBe('November 2026');
		expect(data.map((d) => d.said)).toEqual([undefined, 'none yet', undefined]);
	});
	it('has a text version and never says better or worse', () => {
		expect(viewsSentence(months)).toBe('Views per day: September 2026, 100. November 2026, 180.');
		expect(viewsSentence([{ month: '2026-11', viewsPerDay: null }])).toBe(
			'No monthly numbers yet.'
		);
		expect(trendWords(180, 100)).toBe('180 views a day, up from 100 the month before.');
		expect(trendWords(80, 100)).toBe('80 views a day, down from 100 the month before.');
		expect(trendWords(100, 100)).toContain('the same');
		expect(trendWords(null, 100)).toBe('No number for this month yet.');
		expect(trendWords(50, null)).toBe('50 views a day.');
		const all = [trendWords(180, 100), trendWords(80, 100), ...LOOKBACK_HINTS].join(' ');
		expect(all).not.toMatch(/better|worse|bad|poor|fail|behind/i);
	});
	it('keeps no em-dashes and no likes talk in the words', () => {
		const all = JSON.stringify([LOOKBACK_HINTS, LOOKBACK_PROBLEM_WORDS]);
		expect(all).not.toContain('—');
		expect(all).not.toMatch(/\blikes\b/i);
	});
});
