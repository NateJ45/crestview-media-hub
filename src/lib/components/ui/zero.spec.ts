import { describe, expect, it } from 'vitest';
import { chartShape, isZero, zeroWords } from './zero';

describe('the zero rule', () => {
	it('treats no value, or nothing to count, as zero', () => {
		expect(isZero(0, 5)).toBe(true);
		expect(isZero(-1, 5)).toBe(true);
		expect(isZero(3, 0)).toBe(true);
		expect(isZero(Number.NaN, 5)).toBe(true);
		expect(isZero(1, 5)).toBe(false);
		expect(isZero(5, 5)).toBe(false);
	});

	it('says "Not started" for steps and "None yet" for anything else', () => {
		expect(zeroWords(5)).toBe('Not started, 5 to go');
		expect(zeroWords(5, 'steps')).toBe('Not started, 5 to go');
		expect(zeroWords(12, 'Ticked')).toBe('Not started, 12 to go');
		expect(zeroWords(4, 'filled')).toBe('None yet, 4 to go');
		expect(zeroWords(6, 'confirmed')).toBe('None yet, 6 to go');
	});

	it('never shows a count against nothing', () => {
		expect(zeroWords(0)).toBe('Nothing to do yet');
		expect(zeroWords(0, 'filled')).toBe('Nothing to do yet');
	});

	it('never says a red word for not yet', () => {
		for (const unit of ['done', 'steps', 'filled', 'confirmed', 'jobs'])
			expect(zeroWords(3, unit)).not.toMatch(/fail|missing|behind|overdue|0%/i);
	});

	it('draws a chart only from two non-zero points', () => {
		expect(chartShape([])).toBe('empty');
		expect(chartShape([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])).toBe('empty');
		expect(chartShape([0, 0, 3, 0])).toBe('one');
		expect(chartShape([0, 1, 0, 2])).toBe('chart');
		expect(chartShape([Number.NaN, 4])).toBe('one');
	});
});
