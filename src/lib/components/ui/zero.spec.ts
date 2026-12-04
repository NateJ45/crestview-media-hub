import { describe, expect, it } from 'vitest';
import { chartShape, countLabel, isZero, zeroReason, zeroSentence, zeroWords } from './zero';

describe('zeroReason and zeroSentence', () => {
	it('a filter wins, then started decides between a real zero and none yet', () => {
		expect(zeroReason([0, 0], { filtered: true, started: true })).toBe('filtered');
		expect(zeroReason([0, 0], { started: true })).toBe('real-zero');
		expect(zeroReason([0, 0], {})).toBe('none-yet');
		expect(zeroReason([], { started: false })).toBe('none-yet');
	});
	it('words each reason, and a volunteer own zero', () => {
		expect(zeroSentence('none-yet', 'Sundays')).toBe('Fills in after your first Sunday');
		expect(zeroSentence('real-zero', 'confirmations')).toBe('No confirmations yet');
		expect(zeroSentence('filtered', 'Sundays')).toBe('No Sundays in this range');
		expect(zeroSentence('none-yet', 'Sundays', { own: true })).toBe(
			'Your first one will show here'
		);
		expect(zeroSentence('real-zero', 'Sundays', { own: true })).toBe('No Sundays yet');
	});
});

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

describe('countLabel', () => {
	it('leaves a zero count off a chip', () => {
		expect(countLabel('Upcoming', 0)).toBe('Upcoming');
		expect(countLabel('Mine', 3)).toBe('Mine 3');
	});
});
