import { describe, expect, it } from 'vitest';
import { makeNeeds, makeWords, type MakeForm } from './service-make-form.js';

const form = (over: Partial<MakeForm> = {}): MakeForm => ({
	name: 'Ash Wednesday',
	dates: ['2027-02-10'],
	times: ['19:00'],
	untimed: false,
	repeats: false,
	...over
});
const fields = (f: MakeForm) => makeNeeds(f).map((n) => n.field);

describe('what a new service still needs', () => {
	it('needs nothing once it has a name, a date and a time', () => {
		expect(makeNeeds(form())).toEqual([]);
	});
	it('asks for what is missing in the order the panel does', () => {
		expect(fields(form({ name: ' a ', dates: [], times: [''] }))).toEqual([
			'name',
			'dates',
			'times'
		]);
	});
	it('takes no time only when somebody said so', () => {
		expect(fields(form({ times: [''] }))).toEqual(['times']);
		expect(fields(form({ times: [] }))).toEqual(['times']);
		expect(fields(form({ times: [''], untimed: true }))).toEqual([]);
	});
});

describe('what the foot says', () => {
	const told = 'Every place starts open. Nobody is asked or told.';
	it('says the day and the time', () => {
		expect(makeWords(form())).toBe(`Wed, Feb 10 at 7:00 pm. ${told}`);
	});
	it('says every time of the day', () => {
		expect(makeWords(form({ times: ['15:00', '', '19:00'] }))).toBe(
			`Wed, Feb 10 at 3:00 pm and 7:00 pm. ${told}`
		);
	});
	it('counts several dates, and says when it has no time or repeats', () => {
		expect(makeWords(form({ dates: ['2027-02-10', '2027-02-17'] }))).toBe(
			`2 dates at 7:00 pm. ${told}`
		);
		expect(makeWords(form({ times: [''], untimed: true }))).toBe(
			`Wed, Feb 10, no time yet. ${told}`
		);
		expect(makeWords(form({ repeats: true }))).toBe(
			`Wed, Feb 10 at 7:00 pm, and it repeats. ${told}`
		);
	});
	it('says only who is told until there is a day and a time', () => {
		expect(makeWords(form({ dates: [] }))).toBe(told);
		expect(makeWords(form({ times: [''] }))).toBe(told);
	});
});
