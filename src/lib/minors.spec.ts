// The pure rules for under-18s. Placeholder names; no real ages.
import { describe, expect, it } from 'vitest';
import {
	contactLocked,
	flagsFor,
	isUnder18,
	monthWords,
	namesAny,
	namesOf,
	supervisionFlags,
	teamPhotoAllowed,
	validTurns18,
	type SupervisionInput
} from './minors';
import type { Slots } from './rota-types';

describe('the turns-18 month', () => {
	it('keeps someone under 18 through that whole month, not after', () => {
		expect(isUnder18('2027-03', '2027-02-28')).toBe(true);
		expect(isUnder18('2027-03', '2027-03-31')).toBe(true);
		expect(isUnder18('2027-03', '2027-04-01')).toBe(false);
	});

	it('records only a month that is not over and not absurdly far off', () => {
		expect(validTurns18('2026-11', '2026-11-29')).toBe(true);
		expect(validTurns18('2026-10', '2026-11-29')).toBe(false);
		expect(validTurns18('2040-01', '2026-11-29')).toBe(false);
		for (const bad of ['2027', '2027-13', '2027-3', '2027-03-04', '', null])
			expect(validTurns18(bad, '2026-11-29')).toBe(false);
		expect(monthWords('2027-03')).toBe('March 2027');
	});
});

describe('sharing and team photos', () => {
	it('locks contact sharing unless a guardian agreed', () => {
		expect(contactLocked(null)).toBe(false);
		expect(contactLocked({ sharing: null })).toBe(true);
		expect(contactLocked({ sharing: false })).toBe(true);
		expect(contactLocked({ sharing: true })).toBe(false);
	});

	it('shows a team photo unless team area was answered no', () => {
		expect(teamPhotoAllowed(undefined)).toBe(true);
		expect(teamPhotoAllowed({ team: null })).toBe(true);
		expect(teamPhotoAllowed({ team: true })).toBe(true);
		expect(teamPhotoAllowed({ team: false })).toBe(false);
	});
});

describe('words that name someone', () => {
	it('matches whole words only', () => {
		expect(namesAny('Sam at the desk', ['Sam'])).toBe(true);
		expect(namesAny("Sam's first Sunday", ['Sam'])).toBe(true);
		expect(namesAny('The same Samuel', ['Sam'])).toBe(false);
		expect(namesAny('we will sing', ['Will'])).toBe(false);
		expect(namesAny('we will sing', ['Will'], true)).toBe(true);
		expect(namesOf('Sam', 'Samantha Placeholder', 'Sammy')).toEqual([
			'Sam',
			'Samantha Placeholder',
			'Samantha',
			'Sammy'
		]);
	});
});

const slots = (o: Partial<Slots>): Slots => ({
	tradStream: '',
	tradSound: '',
	tradPro: '',
	tradCamera: '',
	contSound: '',
	contPro: '',
	...o
});
const minors = new Set(['jordan', 'riley']);
const input = (o: Partial<SupervisionInput>): SupervisionInput => ({
	isMinor: (n) => minors.has(n.toLowerCase()),
	services: [],
	plans: [],
	day: (d) => d,
	...o
});

describe('supervision prompts', () => {
	const date = '2026-12-06';

	it('flags a service where everyone on the rota is under 18, per service', () => {
		const flags = supervisionFlags(
			input({
				services: [
					{
						date,
						away: [],
						slots: slots({ tradSound: 'Jordan', tradPro: 'Riley', contSound: 'Pat' })
					}
				]
			})
		);
		expect(flags.map((f) => f.key)).toEqual([`booth:${date}:Traditional`]);
		expect(flags[0].text).toContain('Jordan and Riley');
	});

	it('flags a lone under-18, and an adult who is away does not count', () => {
		const flags = supervisionFlags(
			input({
				services: [{ date, away: ['Pat'], slots: slots({ contSound: 'Jordan', contPro: 'Pat' }) }]
			})
		);
		expect(flags).toHaveLength(1);
		expect(flags[0].text).toContain('only name on the rota');
	});

	it('is quiet with an adult beside, with only adults, or with not-needed slots', () => {
		expect(
			supervisionFlags(
				input({
					services: [
						{ date, away: [], slots: slots({ tradSound: 'Jordan', tradPro: 'Pat' }) },
						{ date, away: [], slots: slots({ contSound: 'Sam', contPro: '—' }) }
					]
				})
			)
		).toEqual([]);
	});

	it('flags a one-to-one pairing with one or two under-18s, never two adults', () => {
		const plans = [
			{ date, person: 'Jordan', buddy: 'Pat' },
			{ date, person: 'Sam', buddy: 'Pat' },
			{ date, person: 'Riley', buddy: 'Jordan' },
			{ date, person: 'Jordan', buddy: '' }
		];
		const flags = supervisionFlags(input({ plans }));
		expect(flags.map((f) => f.people.join('+')).sort()).toEqual(['Jordan+Pat', 'Riley+Jordan']);
		expect(flagsFor(flags, 'pat')).toHaveLength(1);
	});

	it('states facts, never a rule', () => {
		const flags = supervisionFlags(
			input({
				plans: [{ date, person: 'Jordan', buddy: 'Pat' }],
				services: [{ date, away: [], slots: slots({ tradSound: 'Jordan' }) }]
			})
		);
		for (const f of flags) expect(f.text).not.toMatch(/must|should|policy|not allowed|required/i);
	});
});
