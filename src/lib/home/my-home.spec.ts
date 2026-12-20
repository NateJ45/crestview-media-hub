import { describe, expect, it } from 'vitest';
import {
	acceptPlan,
	answerCards,
	comingUp,
	dayPlans,
	leadOf,
	declinePlan,
	marks,
	monthGrid,
	shiftMonth,
	shootsOn,
	splitCard,
	undoPost,
	type BandSeatWithTime,
	type HomeIn
} from './my-home.js';
import type { SundayCard } from '#lib/server/team-sundays.js';
import type { MyRequest } from '#lib/server/requests.js';

const FROM = '2026-12-20';

function card(over: Partial<SundayCard> & { id: string; date: string }): SundayCard {
	return {
		special: false,
		note: '',
		jobs: [
			{
				slot: 'sound1' as never,
				role: 'Sound',
				service: 'Traditional',
				tone: 'sound',
				time: '11:00',
				arrive: '10:15',
				room: 'Sanctuary'
			}
		],
		standby: false,
		learning: false,
		away: false,
		when: 'In 8 days',
		confirmed: false,
		...over
	};
}

const seat = (over: Partial<BandSeatWithTime> = {}): BandSeatWithTime => ({
	date: '2026-12-27',
	serviceKey: 'svc-1:trad',
	name: 'Traditional',
	position: 'Keys',
	confirmed: false,
	declined: false,
	time: '11:00',
	...over
});

const ask = (over: Partial<MyRequest> = {}): MyRequest => ({
	id: 'req-1',
	serviceId: 'svc-9',
	date: '2026-12-27',
	slot: 'camera1' as never,
	job: 'Camera',
	service: 'Traditional',
	askedBy: 'Pat',
	expiresAt: '2026-12-24T00:00:00Z',
	special: false,
	note: '',
	tone: 'cam',
	time: '11:00',
	arrive: '10:15',
	room: 'Sanctuary',
	with: [],
	answerBy: '2026-12-24',
	...over
});

const base = (over: Partial<HomeIn> = {}): HomeIn => ({
	from: FROM,
	cards: [],
	handed: [],
	band: [],
	choir: null,
	requests: [],
	events: [],
	...over
});

describe('answer cards', () => {
	it('shows each team that waits on the person, one card per date', () => {
		const cards = answerCards(
			base({
				cards: [card({ id: 'svc-1', date: '2026-12-27' })],
				band: [seat()],
				choir: { date: '2026-12-27', answer: '', when: 'Traditional, 11:00 am' },
				requests: [ask()]
			})
		);
		expect(cards).toHaveLength(1);
		expect(cards[0].date).toBe('2026-12-27');
		expect(cards[0].items.map((i) => i.kind)).toEqual(['job', 'band', 'choir', 'cover']);
		expect(cards[0].items.map((i) => i.team)).toEqual(['av', 'worship', 'worship', 'av']);
		expect(cards[0].when).toBe('Traditional, 11:00 am');
	});

	it('orders dates soonest first and splits teams that ask on different dates', () => {
		const cards = answerCards(
			base({
				cards: [card({ id: 'svc-2', date: '2027-01-03' })],
				band: [seat({ date: '2026-12-27' })]
			})
		);
		expect(cards.map((c) => c.date)).toEqual(['2026-12-27', '2027-01-03']);
	});

	it('leaves out what is already answered, declined or away', () => {
		const cards = answerCards(
			base({
				cards: [
					card({ id: 'a', date: '2026-12-27', confirmed: true }),
					card({ id: 'b', date: '2026-12-28', away: true }),
					card({ id: 'c', date: '2026-12-29', jobs: [] })
				],
				band: [seat({ confirmed: true }), seat({ date: '2026-12-28', declined: true })],
				choir: { date: '2026-12-27', answer: 'yes', when: '' }
			})
		);
		expect(cards).toEqual([]);
	});

	it('never lets a past date wait for an answer', () => {
		const cards = answerCards(
			base({
				cards: [card({ id: 'old', date: '2026-12-19' })],
				band: [seat({ date: '2026-12-13' })],
				choir: { date: '2026-12-19', answer: '', when: '' },
				requests: [ask({ date: '2026-12-10' })]
			})
		);
		expect(cards).toEqual([]);
		// the day itself still can be answered
		expect(
			answerCards(base({ cards: [card({ id: 'today', date: FROM })] })).map((c) => c.date)
		).toEqual([FROM]);
	});

	it("answers go through today's actions and never carry a person", () => {
		const cards = answerCards(
			base({
				cards: [card({ id: 'svc-1', date: '2026-12-27' })],
				band: [seat()],
				choir: { date: '2026-12-27', answer: '', when: '' },
				requests: [ask()]
			})
		);
		const urls = acceptPlan(cards).map((p) => p.url);
		expect(urls).toEqual([
			'/my?/confirm',
			'/worship-team/band?/confirm',
			'/worship-team?/sing',
			'/my?/answer'
		]);
		for (const p of acceptPlan(cards))
			expect(Object.keys(p.fields).join()).not.toMatch(/person|rota|who|email|name/i);
	});
});

describe('Accept all', () => {
	it('answers exactly the waiting ones, each once', () => {
		const cards = answerCards(
			base({
				cards: [
					card({ id: 'svc-1', date: '2026-12-27' }),
					card({ id: 'done', date: '2027-01-03', confirmed: true }),
					card({
						id: 'svc-3',
						date: '2027-01-10',
						jobs: [
							{ ...card({ id: 'x', date: 'x' }).jobs[0], slot: 'sound1' as never },
							{
								...card({ id: 'x', date: 'x' }).jobs[0],
								slot: 'pp1' as never,
								role: 'ProPresenter'
							}
						]
					})
				],
				// two seats in one service are one answer
				band: [
					seat(),
					seat({ position: 'Vocals' }),
					seat({ date: '2027-01-17', serviceKey: 'svc-4:trad', confirmed: true })
				]
			})
		);
		const plan = acceptPlan(cards);
		expect(plan).toEqual([
			{ url: '/my?/confirm', fields: { id: 'svc-1' } },
			{ url: '/worship-team/band?/confirm', fields: { serviceKey: 'svc-1:trad' } },
			{ url: '/my?/confirm', fields: { id: 'svc-3' } }
		]);
	});

	it('is empty when nothing waits', () => {
		expect(acceptPlan(answerCards(base()))).toEqual([]);
	});
});

describe("Can't make it", () => {
	it('opens the leaders form for the AV row and posts the other teams answers', () => {
		const [c] = answerCards(
			base({
				cards: [card({ id: 'svc-1', date: '2026-12-27' })],
				band: [seat(), seat({ position: 'Vocals' })],
				choir: { date: '2026-12-27', answer: '', when: '' },
				requests: [ask()]
			})
		);
		const plan = declinePlan(c);
		expect(plan.sheet?.id).toBe('svc-1');
		expect(plan.posts).toEqual([
			{ url: '/worship-team/band?/decline', fields: { serviceKey: 'svc-1:trad' } },
			{ url: '/worship-team?/sing', fields: { date: '2026-12-27', answer: 'no' } },
			{ url: '/my?/answer', fields: { request: 'req-1', answer: 'no' } }
		]);
	});

	it('has no form for a card with no AV or Creative job', () => {
		const [c] = answerCards(base({ band: [seat()] }));
		expect(declinePlan(c).sheet).toBeNull();
	});
});

describe('coming up', () => {
	it('lists answered dates, one row each, and not the waiting ones', () => {
		const rows = comingUp(
			base({
				cards: [
					card({ id: 'a', date: '2027-01-10', confirmed: true }),
					card({ id: 'b', date: '2027-01-03' })
				],
				band: [seat({ date: '2027-01-10', confirmed: true, position: 'Keys' })]
			})
		);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			date: '2027-01-10',
			title: 'Sound, Keys',
			state: 'yes',
			words: 'Yes'
		});
	});

	it('says standby, learning and handed back in words, and lets a handed job come back', () => {
		const rows = comingUp(
			base({
				cards: [
					card({ id: 's', date: '2027-01-10', jobs: [], standby: true }),
					card({ id: 'l', date: '2027-01-17', jobs: [], learning: true })
				],
				handed: [
					{
						id: 'h',
						date: '2027-01-24',
						slot: 'sound1' as never,
						role: 'Sound',
						service: 'Traditional',
						tone: 'sound',
						when: 'Traditional, 11:00 am',
						coveredBy: null
					}
				]
			})
		);
		// standby and learning say it in the title; only a handed-back job needs a word beside it
		expect(rows.map((r) => r.title)).toEqual(['On standby', 'Learning', 'Sound']);
		expect(rows.map((r) => r.words)).toEqual(['', '', 'Handed back']);
		expect(rows[2].back).toBe('h');
	});
});

describe('a date that is part yes, part handed back', () => {
	it('is two rows, so neither is mislabelled', () => {
		const rows = comingUp(
			base({
				cards: [card({ id: 'a', date: '2027-01-03', confirmed: true })],
				handed: [
					{
						id: 'h',
						date: '2027-01-03',
						slot: 'camera1' as never,
						role: 'Camera',
						service: 'Traditional',
						tone: 'cam',
						when: 'Traditional, 11:00 am',
						coveredBy: 'Pat'
					}
				]
			})
		);
		expect(rows.map((r) => [r.title, r.words])).toEqual([
			['Sound', 'Yes'],
			['Camera', 'Handed back']
		]);
	});
});

const shoot = { id: 's1', date: '2027-01-12', title: 'Baptism', sub: '2:00 pm, Sanctuary' };

describe('shoots', () => {
	it('a shoot on its own day is a date of its own, opening the shoot', () => {
		const [row] = comingUp(base({ shoots: [shoot] }));
		expect(row).toMatchObject({
			title: 'Baptism',
			sub: '2:00 pm, Sanctuary',
			state: 'shoot',
			words: 'On',
			href: '/my/shoots?open=s1'
		});
	});

	it('a shoot on a date they are on is a line on that date, not a second row', () => {
		const rows = comingUp(
			base({
				cards: [card({ id: 'a', date: shoot.date, confirmed: true })],
				shoots: [shoot]
			})
		);
		expect(rows.map((r) => r.title)).toEqual(['Sound']);
		expect(shootsOn([shoot]).get(shoot.date)).toEqual([shoot]);
	});
});

describe('split', () => {
	it('gives each ask its own answer, and the same posts as answering together', () => {
		const [c] = answerCards(
			base({
				cards: [card({ id: 'w', date: '2026-12-27' })],
				band: [seat()],
				requests: [ask()]
			})
		);
		const parts = splitCard(c);
		expect(parts).toHaveLength(3);
		expect(parts.flatMap((p) => acceptPlan([p]))).toEqual(acceptPlan([c]));
		// Only the AV part opens the leaders' form; the rest say no by themselves.
		expect(parts.map((p) => !!declinePlan(p).sheet)).toEqual([true, false, false]);
		expect(parts.flatMap((p) => declinePlan(p).posts)).toEqual(declinePlan(c).posts);
	});

	it('has nothing to split when one answer covers it all', () => {
		const c = card({ id: 'w', date: '2026-12-27' });
		c.jobs.push({ ...c.jobs[0], slot: 'camera1' as never, role: 'Camera' });
		expect(splitCard(answerCards(base({ cards: [c] }))[0])).toHaveLength(1);
	});
});

describe('the month', () => {
	it('marks waiting, on and away, and away wins', () => {
		const cards = answerCards(base({ cards: [card({ id: 'w', date: '2027-01-03' })] }));
		const coming = comingUp(
			base({
				cards: [
					card({ id: 'a', date: '2027-01-10', confirmed: true }),
					card({ id: 'b', date: '2027-01-17', confirmed: true })
				]
			})
		);
		const m = marks(cards, coming, ['2027-01-17']);
		expect(m.get('2027-01-03')).toBe('wait');
		expect(m.get('2027-01-10')).toBe('on');
		expect(m.get('2027-01-17')).toBe('away');
	});

	it('keeps the mark of a day with a job inside a stretch away', () => {
		const coming = comingUp(
			base({ cards: [card({ id: 'a', date: '2027-01-10', confirmed: true })] })
		);
		const m = marks([], coming, ['2027-01-09', '2027-01-10'], new Set(['2027-01-10']));
		expect(m.get('2027-01-09')).toBe('away');
		expect(m.get('2027-01-10')).toBe('on');
	});

	it('says what is on a day, with the row behind a job', () => {
		const cards = answerCards(base({ requests: [ask()] }));
		const coming = comingUp(
			base({ events: [{ id: 'e1', title: 'Concert', date: '2027-01-08', roles: ['Sound'] }] })
		);
		const p = dayPlans(
			[{ date: '2027-01-10', words: 'Sound, Traditional', rowId: 'a' }],
			cards,
			coming,
			[shoot]
		);
		expect(p.get('2027-01-10')).toMatchObject({ words: 'Sound, Traditional', rowId: 'a' });
		expect(p.get('2026-12-27')).toMatchObject({ rowId: null });
		expect(p.get('2026-12-27')?.words).toContain('Camera');
		expect(p.get('2027-01-08')?.words).toBe('Concert');
		expect(p.get(shoot.date)?.words).toBe('Baptism');
	});

	it('draws Sunday first, with blanks before the 1st', () => {
		const grid = monthGrid('2027-01', new Map(), '2027-01-05');
		expect(grid[0].map((c) => c.day)).toEqual([0, 0, 0, 0, 0, 1, 2]);
		expect(grid.flat().find((c) => c.today)?.day).toBe(5);
		expect(grid.every((r) => r.length === 7)).toBe(true);
	});

	it('moves between months across a year end', () => {
		expect(shiftMonth('2026-12', 1)).toBe('2027-01');
		expect(shiftMonth('2027-01', -1)).toBe('2026-12');
	});
});

describe('taking an answer back', () => {
	it('says the other thing through the same action, or nothing when it cannot be undone', () => {
		expect(undoPost({ url: '/my?/confirm', fields: { id: 'a' } })).toEqual({
			url: '/my?/unconfirm',
			fields: { id: 'a' }
		});
		expect(
			undoPost({ url: '/worship-team/band?/confirm', fields: { serviceKey: 'k' } })?.fields
		).toEqual({
			serviceKey: 'k',
			on: 'no'
		});
		expect(
			undoPost({ url: '/worship-team?/sing', fields: { date: 'd', answer: 'yes' } })?.fields.answer
		).toBe('clear');
		expect(undoPost({ url: '/my?/answer', fields: { request: 'r', answer: 'yes' } })).toBeNull();
	});
});

describe('the lead card ("You are next on")', () => {
	it('is the soonest service they said yes to, even a band seat with no rota row', () => {
		const rows = comingUp(
			base({
				cards: [card({ id: 'svc-2', date: '2027-01-03', confirmed: true })],
				band: [seat({ date: '2026-12-27', confirmed: true })]
			})
		);
		expect(rows.map((r) => r.date)).toEqual(['2026-12-27', '2027-01-03']);
		expect(leadOf(rows)?.date).toBe('2026-12-27');
	});

	it('still leads on a date that also has an event on it', () => {
		const rows = comingUp(
			base({
				cards: [card({ id: 'svc-1', date: '2026-12-27', confirmed: true })],
				events: [{ id: 'ev-1', title: 'Carols', date: '2026-12-27', roles: ['Sound'] }]
			})
		);
		expect(rows[0].state).toBe('event');
		expect(leadOf(rows)?.date).toBe('2026-12-27');
	});

	it('is never a request, a handed-back job, a standby or a lone shoot', () => {
		const rows = comingUp(
			base({
				cards: [card({ id: 'svc-3', date: '2026-12-29', jobs: [], standby: true })],
				handed: [
					{
						id: 'svc-4',
						date: '2026-12-28',
						role: 'Sound',
						when: 'Traditional',
						coveredBy: null
					} as never
				],
				shoots: [{ id: 'sh-1', date: '2026-12-26', title: 'Portraits', sub: '' }]
			})
		);
		expect(leadOf(rows)).toBeNull();
	});
});

describe('an event or shoot later today, once the services are over', () => {
	// `from` is tomorrow by then (today's services are done), but the evening is still ahead.
	const late = { from: '2026-12-21', today: '2026-12-20' };
	it('keeps an evening event on the list', () => {
		const rows = comingUp(
			base({
				...late,
				events: [{ id: 'ev-1', title: 'Carol service', date: '2026-12-20', roles: ['Sound'] }]
			})
		);
		expect(rows.map((r) => r.title)).toEqual(['Carol service']);
	});
	it('keeps an afternoon shoot on the list', () => {
		const rows = comingUp(
			base({
				...late,
				shoots: [{ id: 'sh-1', date: '2026-12-20', title: 'Portraits', sub: '3:00 pm, Lobby' }]
			})
		);
		expect(rows).toMatchObject([{ state: 'shoot', title: 'Portraits' }]);
	});
	it('still drops yesterday, and a service waits for no one once it is over', () => {
		const rows = comingUp(
			base({
				...late,
				cards: [card({ id: 'svc-0', date: '2026-12-20', confirmed: true })],
				events: [{ id: 'ev-0', title: 'Old', date: '2026-12-19', roles: [] }]
			})
		);
		expect(rows).toEqual([]);
	});
});

describe('when to be there', () => {
	const job = (service: string, arrive: string) => ({
		slot: `s-${arrive}` as never,
		role: 'Sound',
		service,
		tone: 'sound' as const,
		time: '11:00',
		arrive,
		room: 'Sanctuary'
	});
	it('says the earliest arrival by the clock, not by the letters', () => {
		const rows = comingUp(
			base({
				cards: [
					card({
						id: 'svc-1',
						date: '2026-12-27',
						confirmed: true,
						jobs: [job('Traditional', '10:15'), job('Contemporary', '8:15')]
					})
				]
			})
		);
		expect(rows[0].arrive).toBe('8:15 am');
	});
	it('puts an evening service after a morning one', () => {
		const rows = comingUp(
			base({
				cards: [
					card({
						id: 'svc-2',
						date: '2026-12-24',
						confirmed: true,
						jobs: [job('Traditional', '4:30'), job('Contemporary', '10:15')]
					})
				]
			})
		);
		expect(rows[0].arrive).toBe('10:15 am');
	});
});

describe('two rows on one date', () => {
	it('gives the earliest arrival of both, whichever comes first in the list', () => {
		const at = (arrive: string) => [
			{
				slot: `s-${arrive}` as never,
				role: 'Sound',
				service: 'Traditional',
				tone: 'sound' as const,
				time: '11:00',
				arrive,
				room: 'Sanctuary'
			}
		];
		const rows = comingUp(
			base({
				cards: [
					card({ id: 'svc-a', date: '2026-12-24', confirmed: true, jobs: at('8:15') }),
					card({ id: 'svc-b', date: '2026-12-24', confirmed: true, jobs: at('4:30') })
				]
			})
		);
		expect(rows).toHaveLength(1);
		expect(rows[0].arrive).toBe('8:15 am');
	});
});
