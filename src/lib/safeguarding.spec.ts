// Safeguarding dates: the pure rules (states, words, the summary a renewal clears).
import { describe, expect, it } from 'vitest';
import {
	DUE_SOON_DAYS,
	cleanName,
	dateState,
	stateWords,
	summarise,
	validDay,
	type SafeguardingDate
} from './safeguarding.js';

const TODAY = '2026-12-04';
const row = (person: string, trainingId: string, expiresOn: string): SafeguardingDate => ({
	id: `${person}-${trainingId}-${expiresOn}`,
	person,
	trainingId,
	training: 'T',
	doneOn: '2024-01-01',
	expiresOn
});

describe('dateState', () => {
	it('is soon from 60 days ahead and lapsed the day after it runs out', () => {
		expect(DUE_SOON_DAYS).toBe(60);
		expect(dateState('2027-02-03', TODAY)).toBe('current');
		expect(dateState('2027-02-02', TODAY)).toBe('soon');
		expect(dateState(TODAY, TODAY)).toBe('soon');
		expect(dateState('2026-12-03', TODAY)).toBe('lapsed');
	});

	it('words it calmly and never says what is required', () => {
		expect(stateWords('2027-03-01', TODAY)).toBe('Up to date');
		expect(stateWords('2026-12-24', TODAY)).toBe('Runs out in 20 days');
		expect(stateWords('2026-12-05', TODAY)).toBe('Runs out in 1 day');
		expect(stateWords(TODAY, TODAY)).toBe('Runs out today');
		expect(stateWords('2026-12-01', TODAY)).toBe('Ran out 3 days ago');
		for (const e of ['2027-03-01', '2026-12-24', '2026-12-01']) {
			expect(stateWords(e, TODAY)).not.toMatch(/must|require|policy|overdue|expired|—/i);
		}
	});
});

describe('input checks', () => {
	it('accepts real calendar days only', () => {
		expect(validDay('2026-02-28')).toBe(true);
		expect(validDay('2026-02-30')).toBe(false);
		expect(validDay('26-02-28')).toBe(false);
		expect(validDay('')).toBe(false);
	});

	it('keeps a training name to one short line', () => {
		expect(cleanName('  Safeguarding   course ')).toBe('Safeguarding course');
		expect(cleanName('   ')).toBeNull();
		expect(cleanName('x'.repeat(61))).toBeNull();
	});
});

describe('summarise', () => {
	it('lists first-come people once, soon and lapsed apart', () => {
		const s = summarise(
			[row('Sam', 'a', '2026-12-20'), row('Pat', 'a', '2026-11-01'), row('Lee', 'a', '2028-01-01')],
			TODAY
		);
		expect(s).toEqual({ soon: ['Sam'], lapsed: ['Pat'] });
	});

	it('lets a newer date for the same training clear the old one', () => {
		const s = summarise([row('Sam', 'a', '2026-11-01'), row('Sam', 'a', '2028-11-01')], TODAY);
		expect(s).toEqual({ soon: [], lapsed: [] });
	});

	it('keeps a different training separate', () => {
		const s = summarise([row('Sam', 'a', '2028-11-01'), row('Sam', 'b', '2026-11-01')], TODAY);
		expect(s.lapsed).toEqual(['Sam']);
	});
});
