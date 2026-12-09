import { describe, expect, it } from 'vitest';
import {
	daysSince,
	overlapFigure,
	overlapLead,
	overlapLine,
	type OverlapView
} from './av-check-words';

const now = Date.parse('2026-12-10T12:00:00Z');
const counts = { sundays: 0, people: 0, training: 0, setup: 0, specials: 0 };
const base: OverlapView = {
	checkedAt: '2026-12-10T11:55:00Z',
	total: 0,
	counts,
	cleanSince: '2026-12-07T09:00:00Z',
	hubSince: null
};
const day = (iso: string) => iso.slice(0, 10);

describe('Schedule check words', () => {
	it('counts whole clean days', () => {
		expect(daysSince('2026-12-07T09:00:00Z', now)).toBe(3);
		expect(overlapFigure(base, now)).toBe('Clean for 3 days');
		expect(overlapFigure({ ...base, cleanSince: '2026-12-10T08:00:00Z' }, now)).toBe(
			'Clean since today'
		);
		expect(overlapLead(base, day, now)).toBe('Clean since 2026-12-07');
		expect(overlapLine(base)).toContain('every check since then');
	});

	it('words differences calmly, area by area', () => {
		const o = { ...base, total: 3, cleanSince: null, counts: { ...counts, sundays: 2, people: 1 } };
		expect(overlapFigure(o, now)).toBe('3 places differ');
		expect(overlapLine(o)).toBe(
			'At the last check they differed: 2 in Sundays, 1 in Roster. The clean run starts again once they agree.'
		);
		expect(overlapFigure({ ...o, total: 1 }, now)).toBe('1 place differs');
	});

	it('says what to expect before the first check and after the switch', () => {
		expect(overlapFigure(null, now)).toBe('Not checked yet');
		expect(overlapLine(null)).toContain('next sync');
		expect(overlapLine({ ...base, hubSince: '2026-12-20T00:00:00Z' })).toContain('frozen copy');
	});
});
