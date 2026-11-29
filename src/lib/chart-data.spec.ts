import { describe, expect, it } from 'vitest';
import { coverageCells, coverageWords, monthWords, yearByMonth } from './chart-data.js';
import type { YearDay } from './my-year.js';

const d = (date: string, state: YearDay['state'], job?: YearDay['job']): YearDay =>
	job ? { date, state, job } : { date, state };

describe('yearByMonth', () => {
	const days: YearDay[] = [
		d('2026-01-04', 'served', 'sound'),
		d('2026-01-11', 'served', 'sound'),
		d('2026-01-18', 'served', 'pp'),
		d('2026-02-01', 'off'),
		d('2026-02-08', 'away'),
		d('2026-03-01', 'served'),
		d('2026-12-06', 'ahead', 'stream')
	];
	const y = yearByMonth(days, 2026);

	it('keeps all twelve months', () => {
		expect(y.months).toHaveLength(12);
		expect(y.months[1].served).toEqual([]);
	});
	it('splits served Sundays by job in the usual job order', () => {
		expect(y.months[0].served).toEqual([
			{ job: 'sound', count: 2 },
			{ job: 'pp', count: 1 }
		]);
	});
	it('counts ahead separately and ignores off and away days', () => {
		expect(y.months[11].ahead).toBe(1);
		expect(y.aheadTotal).toBe(1);
		expect(y.servedTotal).toBe(4);
	});
	it('totals the legend by job (a served day with no job stays out of the split)', () => {
		expect(y.jobs).toEqual([
			{ job: 'sound', count: 2 },
			{ job: 'pp', count: 1 }
		]);
	});
	it('ignores days from another year', () => {
		expect(yearByMonth([d('2025-12-28', 'served', 'sound')], 2026).servedTotal).toBe(0);
	});
	it('says each month in words', () => {
		expect(monthWords(y.months[0])).toBe('January: 3 Sundays (2 Sound, 1 ProPresenter)');
		expect(monthWords(y.months[1])).toBe('February: none');
		expect(monthWords(y.months[11])).toBe('December: 1 Sunday (1 still ahead)');
	});
});

describe('coverageCells', () => {
	const weeks = [
		{ date: '2026-12-06', needed: 6, filled: 6, open: 0 },
		{ date: '2026-12-13', needed: 6, filled: 4, open: 2 },
		{ date: '2026-12-20', needed: 0, filled: 0, open: 0 },
		{ date: '2026-12-27', needed: 4, filled: 0, open: 4 }
	];
	const cells = coverageCells(weeks);
	it('drops a Sunday that needs nothing and keeps date order', () => {
		expect(cells.map((c) => c.date)).toEqual(['2026-12-06', '2026-12-13', '2026-12-27']);
	});
	it('names the state in words, never only a colour', () => {
		expect(cells.map((c) => c.state)).toEqual(['full', 'open', 'empty']);
		expect(coverageWords(cells[1])).toBe('4 of 6 jobs filled, 2 open');
		expect(coverageWords(cells[0])).toBe('6 of 6 jobs filled, all filled');
	});
	it('gives a fraction from 0 to 1 and honours the limit', () => {
		expect(cells[1].fraction).toBeCloseTo(4 / 6);
		expect(coverageCells(weeks, 1)).toHaveLength(1);
	});
});
