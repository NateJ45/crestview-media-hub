// Serving milestones: the pure rules, and the badges that carry them to the game layer.
import { describe, expect, it } from 'vitest';
import { BADGES, badgeFacts, earnedBadges } from './badges.js';
import { MILESTONES, anniversary, milestonesOn, yearsOnTeam } from './milestones.js';
import { emptyFacts, xpEvents, xpTotals } from './xp.js';

const sundays = (n: number, from = '2025-01-05') =>
	Array.from({ length: n }, (_, i) => {
		const d = new Date(`${from}T00:00:00Z`);
		d.setUTCDate(d.getUTCDate() + i * 7);
		return d.toISOString().slice(0, 10);
	});

describe('anniversary and years on the team', () => {
	it('adds calendar years and moves Feb 29 to Mar 1', () => {
		expect(anniversary('2025-03-02', 1)).toBe('2026-03-02');
		expect(anniversary('2024-02-29', 1)).toBe('2025-03-01');
	});

	it('counts whole years from the first Sunday', () => {
		expect(yearsOnTeam('2025-12-07', '2026-12-06')).toBe(0);
		expect(yearsOnTeam('2025-12-07', '2026-12-07')).toBe(1);
		expect(yearsOnTeam('2023-01-01', '2026-12-06')).toBe(3);
		expect(yearsOnTeam('', '2026-12-06')).toBe(0);
	});
});

describe('milestonesOn', () => {
	it('names the 25th Sunday when the one coming up would be it', () => {
		const days = sundays(24);
		const next = '2026-01-04';
		expect(milestonesOn(days, next).map((m) => m.id)).toEqual(['sundays-25']);
		expect(milestonesOn(sundays(23), next)).toEqual([]);
	});

	it('names 50 and 100 the same way', () => {
		expect(milestonesOn(sundays(49), '2027-01-01').map((m) => m.id)).toContain('sundays-50');
		expect(milestonesOn(sundays(99), '2027-01-01').map((m) => m.id)).toContain('sundays-100');
	});

	it('names a year on the first service day on or after the anniversary, once', () => {
		const days = ['2025-12-07', '2025-12-14', '2026-11-29'];
		expect(milestonesOn(days, '2026-12-13').map((m) => m.id)).toEqual(['year-1']);
		// Already passed: a Sunday served after the anniversary means it was named then.
		expect(milestonesOn([...days, '2026-12-13'], '2026-12-20')).toEqual([]);
		// Not yet.
		expect(milestonesOn(days, '2026-11-29')).toEqual([]);
	});

	it('says nothing for someone with no past Sundays', () => {
		expect(milestonesOn([], '2026-12-06')).toEqual([]);
	});

	it('uses plain words with no dates of birth or birthdays', () => {
		for (const m of MILESTONES) expect(m.words).not.toMatch(/birth|—/i);
	});
});

describe('the badges', () => {
	const build = (days: string[], today: string) => {
		const facts = { ...emptyFacts(), sundays: days };
		const xp = xpTotals(xpEvents(facts)).total;
		return earnedBadges(badgeFacts(facts, xp, today));
	};

	it('has a year badge and a hundred Sundays badge, each in the registry once', () => {
		for (const id of ['year-1', 'sundays-100']) {
			expect(BADGES.filter((b) => b.id === id)).toHaveLength(1);
		}
	});

	it('earns A year on the team a year after the first Sunday', () => {
		const days = ['2025-12-07', '2026-11-29'];
		expect(build(days, '2026-12-06')).not.toContain('year-1');
		expect(build(days, '2026-12-07')).toContain('year-1');
	});

	it('earns 100 Sundays only at 100', () => {
		expect(build(sundays(99), '2027-12-01')).not.toContain('sundays-100');
		expect(build(sundays(100), '2027-12-01')).toContain('sundays-100');
	});
});
