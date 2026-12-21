// The top of the service page (your-day.ts): the one line that says whether you are on, the jobs
// with when to arrive, and what still asks for an answer. Placeholder names only.
import { describe, expect, it } from 'vitest';
import type { CallTimeRow } from './service-times.js';
import type { YouChip } from './service-page.js';
import { asksNow, dayFromChips, dayFromPart, dayHeadline, withCallTimes } from './your-day.js';
import type { OwnRota, OwnSeat, YourPart } from './your-part.js';

const part = (o: Partial<YourPart> = {}): YourPart => ({
	date: '2026-12-27',
	today: false,
	past: false,
	acting: false,
	rota: [],
	seats: [],
	choir: null,
	here: null,
	extras: null,
	open: [],
	...o
});
const row = (o: Partial<OwnRota> = {}): OwnRota => ({
	id: 'r1',
	confirmed: false,
	lapsed: false,
	away: false,
	cover: {},
	jobs: [
		{
			slot: 'contSound',
			job: 'Sound',
			service: 'Contemporary',
			time: '9:00',
			arrive: '8:00',
			room: 'Sanctuary',
			tone: 'sound'
		}
	],
	...o
});
const seat = (o: Partial<OwnSeat> = {}): OwnSeat => ({
	serviceKey: 'r1:cont',
	name: 'Contemporary',
	position: 'Keys',
	callTime: '07:30',
	confirmed: false,
	declined: false,
	learned: false,
	rehearsal: null,
	songs: [],
	...o
});
const call = (key: string, value: string): CallTimeRow => ({
	key,
	team: 'av',
	label: 'AV Team',
	words: value,
	value,
	edit: null
});
const chip: YouChip = {
	job: 'Keys',
	service: 'Contemporary',
	time: '9:00 am',
	answer: 'wait',
	tone: null
};
const ahead = { past: false, today: false };

describe('the day from Your part', () => {
	it('says the job, the service with its time, when to arrive and where', () => {
		const [a] = dayFromPart(withCallTimes(part({ rota: [row()] }), []));
		expect(a.jobs[0]).toEqual({
			job: 'Sound',
			when: 'Contemporary, 9:00 am',
			time: '9:00',
			arrive: '8:00 am',
			room: 'Sanctuary',
			tone: 'sound'
		});
		expect(a).toMatchObject({ kind: 'rota', state: 'wait', key: 'r1' });
	});

	it('takes the time a leader gave that team for the day over the usual minutes', () => {
		const p = part({ rota: [row()] });
		const arrive = (rows: CallTimeRow[]) => withCallTimes(p, rows).rota[0].jobs[0].arrive;
		expect(arrive([call('r1|av', '07:45')])).toBe('7:45 am');
		expect(arrive([call('r1|creative', '07:45')])).toBe('8:00 am');
		expect(arrive([call('r1|av', '')])).toBe('8:00 am');
		expect(arrive([call('r2|av', '07:45')])).toBe('8:00 am');
	});

	it('gives a band place its service time from the header and its own call time', () => {
		const [a] = dayFromPart(part({ seats: [seat()] }), [chip]);
		expect(a.jobs[0]).toMatchObject({ when: 'Contemporary, 9:00 am', arrive: '7:30 am' });
	});

	it('asks for each thing by itself', () => {
		const asks = dayFromPart(
			part({ rota: [row({ confirmed: true })], seats: [seat()], choir: { answer: '' } })
		);
		expect(asks.map((a) => [a.kind, a.state])).toEqual([
			['rota', 'yes'],
			['seat', 'wait'],
			['choir', 'wait']
		]);
	});

	it("says a special service's time once, when its name carries it", () => {
		const job = { ...row().jobs[0], service: 'Christmas Eve 5:00 pm', time: '5:00' };
		const [ask] = dayFromPart(part({ rota: [row({ jobs: [job] })] }), []);
		expect(ask.jobs[0].when).toBe('Christmas Eve 5:00 pm');
	});

	it('puts the earlier service first, whichever team asks', () => {
		const late = row({ jobs: [{ ...row().jobs[0], service: 'Traditional', time: '11:00' }] });
		const asks = dayFromPart(part({ rota: [late], seats: [seat()], choir: { answer: '' } }), [
			chip
		]);
		expect(asks.map((a) => a.kind)).toEqual(['seat', 'rota', 'choir']);
	});

	it('asks nothing on a day gone, or on a child’s hub', () => {
		const [a] = dayFromPart(part({ rota: [row()] }));
		expect(asksNow(a, { past: false, acting: false })).toBe(true);
		expect(asksNow(a, { past: true, acting: false })).toBe(false);
		expect(asksNow(a, { past: false, acting: true })).toBe(false);
	});
});

describe('the line that says whether you are on', () => {
	const said = (p: Partial<YourPart>, at: { past: boolean; today: boolean } = ahead) =>
		dayHeadline(dayFromPart(part(p)), { ...at, acting: !!p.acting });

	it('says it plainly either way', () => {
		expect(said({ rota: [row()] })).toBe("You're on this day");
		expect(said({})).toBe("You're not on this day");
		expect(said({ rota: [row()] }, { past: false, today: true })).toBe("You're on today");
		expect(said({ rota: [row()] }, { past: true, today: false })).toBe('You were on this day');
	});

	it('does not count a place given back, a day away or an unanswered choir Sunday', () => {
		expect(said({ seats: [seat({ declined: true })] })).toBe("You're not on this day");
		expect(said({ rota: [row({ away: true })] })).toBe("You're not on this day");
		expect(said({ choir: { answer: '' } })).toBe("You're not on this day");
		expect(said({ choir: { answer: 'yes' } })).toBe("You're on this day");
	});

	it('speaks of the child on a child’s hub', () => {
		expect(said({ acting: true, rota: [row()] })).toBe("They're on this day");
	});
});

describe('before Your part is in', () => {
	it('shows the jobs from the header, and asks only when one is waiting', () => {
		expect(dayFromChips([])).toEqual([]);
		expect(dayFromChips([chip])[0]).toMatchObject({ state: 'wait' });
		expect(dayFromChips([{ ...chip, answer: 'yes' }])[0]).toMatchObject({ state: 'yes' });
	});

	it('keeps a job held only through a shoot: on the day, nothing left to answer', () => {
		// The header chip says Video (the shoot's crew fills the empty place); Your part has no rota row.
		const crew: YouChip = { ...chip, job: 'Video', answer: 'yes', crew: true };
		const asks = dayFromPart(part({}), [crew]);
		expect(dayHeadline(asks, { past: false, today: false })).toBe("You're on this day");
		expect(asks).toHaveLength(1);
		expect(asks[0]).toMatchObject({ state: 'yes', jobs: [{ job: 'Video' }] });
		expect(asksNow(asks[0], { past: false, acting: false })).toBe(false);
		// A chip for a rota job is still not drawn twice: the rota row already says it.
		expect(dayFromPart(part({ rota: [row()] }), [chip])).toHaveLength(1);
	});
});
