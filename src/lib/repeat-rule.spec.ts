import { describe, expect, it } from 'vitest';
import {
	isRule,
	namedDay,
	planRepeat,
	ruleDates,
	ruleHas,
	ruleWords,
	weeksFrom
} from './repeat-rule.js';

// 2027-01-03 is a Sunday.
const START = '2027-01-03';

describe('ruleDates', () => {
	it('runs every week and every other week from the first date', () => {
		expect(ruleDates('weekly', START, START, '2027-01-20')).toEqual([
			'2027-01-03',
			'2027-01-10',
			'2027-01-17'
		]);
		expect(ruleDates('fortnightly', START, '2027-01-04', '2027-02-01')).toEqual([
			'2027-01-17',
			'2027-01-31'
		]);
	});

	it('picks weeks of the month, the last one included', () => {
		expect(ruleDates('monthly:1', START, START, '2027-03-31')).toEqual([
			'2027-01-03',
			'2027-02-07',
			'2027-03-07'
		]);
		expect(ruleDates('monthly:1,last', START, START, '2027-02-28')).toEqual([
			'2027-01-03',
			'2027-01-31',
			'2027-02-07',
			'2027-02-28'
		]);
	});

	it('comes back once a year, on a date or on a named day that moves', () => {
		expect(ruleDates('yearly', '2027-12-24', '2027-01-01', '2028-12-31')).toEqual([
			'2027-12-24',
			'2028-12-24'
		]);
		expect(ruleDates('yearly:Good Friday', '2027-03-26', '2027-01-01', '2028-12-31')).toEqual([
			'2027-03-26',
			'2028-04-14'
		]);
		expect(ruleDates('yearly', '2028-02-29', '2028-01-01', '2029-12-31')).toEqual(['2028-02-29']);
	});

	it('stops at the last day and never starts early', () => {
		expect(ruleDates('weekly', START, '2026-12-01', '2027-06-01', '2027-01-10')).toEqual([
			'2027-01-03',
			'2027-01-10'
		]);
		expect(ruleHas('weekly', START, '2026-12-27')).toBe(false);
	});
});

describe('words and choices', () => {
	it('reads as a sentence', () => {
		expect(ruleWords('weekly', START)).toBe('Every Sunday');
		expect(ruleWords('fortnightly', START)).toBe('Every other Sunday');
		expect(ruleWords('monthly:1,3', START)).toBe('The first and third Sunday of the month');
		expect(ruleWords('yearly', '2027-12-24')).toBe('Every year on December 24');
		expect(ruleWords('yearly:Good Friday', '2027-03-26')).toBe('Every year on Good Friday');
	});

	it('knows a rule, a named day and a first date’s own week', () => {
		for (const r of ['weekly', 'fortnightly', 'monthly:2,last', 'yearly', 'yearly:Christmas Eve'])
			expect(isRule(r)).toBe(true);
		for (const r of ['', 'daily', 'monthly:', 'monthly:5', 'monthly:3,1', 'yearly:Nope'])
			expect(isRule(r)).toBe(false);
		expect(namedDay('2027-03-26')).toBe('Good Friday');
		expect(namedDay('2027-03-27')).toBeNull();
		expect(weeksFrom(START)).toEqual(['1']);
		expect(weeksFrom('2027-01-31')).toEqual(['last']);
	});
});

describe('planRepeat', () => {
	it('skips dates it has made and rows already there, one row a time', () => {
		const plan = planRepeat(
			{
				id: 'r',
				name: 'Prayer',
				times: '6:00 pm, 7:00 pm',
				rule: 'weekly',
				start: START,
				until: '2027-01-17',
				made: ['2027-01-03']
			},
			new Set(['2027-01-10|prayer, 6:00 pm']),
			'2027-01-01',
			'2027-12-31'
		);
		expect(plan).toEqual([
			{ date: '2027-01-10', note: 'Prayer, 7:00 pm' },
			{ date: '2027-01-17', note: 'Prayer, 6:00 pm' },
			{ date: '2027-01-17', note: 'Prayer, 7:00 pm' }
		]);
	});
});
