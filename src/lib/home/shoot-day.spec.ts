// Shoot day on home (docs/SHOOT-DAY-PLAN.md part 6): which part of the day a shoot is in, which
// shoot leads, when the home module draws, and how it joins a station instead of being a second
// lead. Pure: a fixed clock and placeholder names.
import { describe, expect, it } from 'vitest';
import { cellsFor } from './layout.js';
import { modulesFor } from './index.js';
import {
	arriveByOf,
	carriedBySunday,
	pickShootDay,
	shootDayState,
	shootDayWords,
	type ShootDayData,
	type ShootDayRow
} from './shoot-day.js';
import { sundayBlocks } from './sunday/blocks.js';
import type { SundayData, SundayJob } from './sunday/types.js';
import type { HomeData, HomeInput, HomePerson } from './types.js';

const row = (over: Partial<ShootDayRow> = {}): ShootDayRow => ({
	id: 's1',
	title: 'Candlelight service',
	date: '2026-12-24',
	start: '16:00',
	endTime: '18:00',
	place: 'Fellowship hall',
	brief: 'Fellowship 4:00:\nPhoto: Welcome table',
	situations: ['candlelight'],
	uploadBy: '2026-12-27',
	job: 'photo',
	uploaded: false,
	...over
});
const at = (date: string, h: number, m = 0) => ({ date, minutes: h * 60 + m });

const day = (over: Partial<ShootDayData> = {}): ShootDayData => ({
	...row(),
	state: 'day',
	arriveBy: '15:45',
	crew: [{ name: 'Pat', job: 'video' }],
	ticks: {},
	learning: { sheets: [], guides: [] },
	at: '16:30',
	today: '2026-12-24',
	...over
});

describe('which part of the day', () => {
	it('is the day from midnight until the end time, and after once it has ended', () => {
		expect(shootDayState(row(), at('2026-12-24', 8))).toBe('day');
		expect(shootDayState(row(), at('2026-12-24', 17, 59))).toBe('day');
		expect(shootDayState(row(), at('2026-12-24', 18))).toBe('after');
	});

	it('treats a shoot with no end time as three hours long', () => {
		const open = row({ endTime: null });
		expect(shootDayState(open, at('2026-12-24', 18, 59))).toBe('day');
		expect(shootDayState(open, at('2026-12-24', 19))).toBe('after');
	});

	it('is the eve from 5pm the evening before, and coming up until then', () => {
		expect(shootDayState(row(), at('2026-12-23', 16, 59))).toBe('soon');
		expect(shootDayState(row(), at('2026-12-23', 17))).toBe('eve');
		expect(shootDayState(row(), at('2026-12-23', 23, 59))).toBe('eve');
	});

	it('comes up three days out, and is gone the day after', () => {
		expect(shootDayState(row(), at('2026-12-20', 20))).toBeNull();
		expect(shootDayState(row(), at('2026-12-21', 0))).toBe('soon');
		expect(shootDayState(row(), at('2026-12-22', 20))).toBe('soon');
		expect(shootDayState(row(), at('2026-12-25', 9))).toBeNull();
	});

	it('arrive by is the start minus 15 minutes', () => {
		expect(arriveByOf('16:00')).toBe('15:45');
		expect(arriveByOf('09:05')).toBe('08:50');
		expect(arriveByOf('00:10')).toBe('23:55');
	});
});

describe('which shoot leads', () => {
	it('is none with no shoot', () => {
		expect(pickShootDay([], at('2026-12-24', 9))).toBeNull();
	});

	it('picks one on now over tomorrow evening over one just ended', () => {
		const now = row({ id: 'now', date: '2026-12-24', start: '10:00', endTime: '20:00' });
		const ended = row({ id: 'ended', date: '2026-12-24', start: '07:00', endTime: '08:00' });
		const tomorrow = row({ id: 'tomorrow', date: '2026-12-25' });
		const clock = at('2026-12-24', 17, 30);
		expect(pickShootDay([ended, tomorrow, now], clock)?.row.id).toBe('now');
		expect(pickShootDay([ended, tomorrow], clock)?.row.id).toBe('tomorrow');
		expect(pickShootDay([ended], clock)?.state).toBe('after');
	});

	it('takes the earlier of two on the same day', () => {
		const a = row({ id: 'a', start: '15:00', endTime: '17:00' });
		const b = row({ id: 'b', start: '10:00', endTime: '20:00' });
		expect(pickShootDay([a, b], at('2026-12-24', 9))?.row.id).toBe('b');
	});
});

describe('the words', () => {
	it('names the eve "Tomorrow" and leaves a plain title the rest of the day', () => {
		expect(shootDayWords('eve').title('Concert')).toBe('Tomorrow: Concert');
		expect(shootDayWords('day').title('Concert')).toBe('Concert');
		expect(shootDayWords('after').label).toBe('Shoot finished');
	});
});

// ---------- the home module ----------

const NOW = new Date('2026-12-24T21:00:00Z');
const person = (roles: HomePerson['roles'] = ['volunteer']): HomePerson => ({
	rota: 'Sam Placeholder',
	roles,
	teams: [{ team: 'creative', level: 'member', derived: false }]
});
const home = (over: Partial<HomeData> = {}): HomeData => ({
	today: '2026-12-24',
	live: false,
	next: null,
	welcome: false,
	deskPosts: 0,
	since: '2026-12-01T00:00:00.000Z',
	quietBefore: true,
	news: [],
	recapNew: null,
	guides: [],
	courses: [],
	welcomed: [],
	shoots: [],
	posts: [],
	photos: [],
	recap: null,
	together: { sundays: 0, posts: 0, lessons: 0, shoots: 0 },
	helpCards: 0,
	setUp: null,
	resume: null,
	nexts: [],
	...over
});
const job = (tone: SundayJob['tone'], role: string): SundayJob => ({
	role,
	tone,
	service: 'Contemporary',
	time: '9:30',
	arrive: '8:45',
	room: 'Sanctuary'
});
const sunday = (jobs: SundayJob[] = []): SundayData => ({
	date: '2026-12-24',
	jobs,
	services: [],
	confirmed: false,
	checklist: null,
	orderIn: false,
	stream: null,
	run: null,
	arrivals: null,
	shoot: null,
	shots: [],
	desk: [],
	clips: 0,
	thanks: 0,
	recap: null,
	served: false
});
const input = (over: Partial<HomeInput> = {}): HomeInput => ({
	person: person(),
	now: NOW,
	data: home(),
	phase: 'none',
	sunday: null,
	shootDay: day(),
	...over
});
const ids = (i: HomeInput) => modulesFor(i).map((m) => m.id);

describe('the shoot-day module', () => {
	it('is not drawn with no claim on a shoot', () => {
		expect(ids(input({ shootDay: null }))).not.toContain('shoot-day');
	});

	it('leads on a day with no rota service, straight under the greeting', () => {
		const order = ids(input());
		expect(order).toContain('shoot-day');
		expect(order.indexOf('shoot-day')).toBe(order.indexOf('greeting') + 1);
		const view = modulesFor(input()).find((m) => m.id === 'shoot-day')!.view;
		expect(view).toMatchObject({ kind: 'shoot-day', day: { id: 's1', state: 'day' } });
	});

	it('is a full-width cell, with no second lead beside it', () => {
		const cells = cellsFor(modulesFor(input()), { hasLater: false, hasNeeds: false });
		const cell = cells.find((c) => c.key === 'shoot-day')!;
		expect(cell.d).toBe(12);
		expect(cell.t).toBe(12);
	});

	it('draws for the eve and after states too', () => {
		for (const state of ['eve', 'after'] as const)
			expect(ids(input({ shootDay: day({ state }) }))).toContain('shoot-day');
	});

	it('folds away during a live run (the home shows only its few modules)', () => {
		expect(ids(input({ data: home({ live: true }) }))).not.toContain('shoot-day');
	});
});

describe('with a station the same day', () => {
	const station = sunday([job('photo', 'Photo')]);

	it('is carried by Sunday mode before and during the service, never after', () => {
		expect(carriedBySunday(station, 'eve')).toBe(true);
		expect(carriedBySunday(station, 'arrive')).toBe(true);
		expect(carriedBySunday(station, 'during')).toBe(true);
		expect(carriedBySunday(station, 'after')).toBe(false);
		expect(carriedBySunday(station, 'none')).toBe(false);
		expect(carriedBySunday(sunday(), 'arrive')).toBe(false);
		expect(carriedBySunday(null, 'arrive')).toBe(false);
	});

	it('draws one lead, not two: the home module stands down and the station block carries the day', () => {
		const i = input({ phase: 'arrive', sunday: station });
		expect(ids(i)).not.toContain('shoot-day');
		const arrive = modulesFor(i).find((m) => m.id === 'sunday-arrive')!.view;
		expect(arrive.kind).toBe('sunday');
		if (arrive.kind !== 'sunday') return;
		const shoots = arrive.blocks.filter((b) => b.type === 'shoot');
		expect(shoots).toHaveLength(1);
		expect(shoots[0]).toMatchObject({ type: 'shoot', day: { id: 's1' } });
		// The station is still first.
		expect(arrive.blocks[0].type).toBe('station');
	});

	it('also rides the evening-before and during blocks, and the coordinator with a job', () => {
		const eve = sundayBlocks('duty', 'eve', station, day({ state: 'eve' }));
		expect(eve.map((b) => b.type)).toEqual(['tomorrow', 'shoot']);
		const during = sundayBlocks('duty', 'during', station, day());
		expect(during.some((b) => b.type === 'shoot' && !!b.day)).toBe(true);
		const lead = sundayBlocks('coordinator', 'arrive', station, day());
		expect(lead.map((b) => b.type)).toEqual(['station', 'who', 'shoot', 'coordinator']);
	});

	it('keeps the old starting shots when there is no shoot of the viewer', () => {
		const starting = { ...station, shots: ['A wide shot'] };
		const blocks = sundayBlocks('duty', 'arrive', starting, null);
		expect(blocks.find((b) => b.type === 'shoot')).toMatchObject({ shots: ['A wide shot'] });
		expect(blocks.find((b) => b.type === 'shoot')).not.toHaveProperty('day');
	});

	it('gives a person with no station that day the home module, even on a service day', () => {
		const i = input({ phase: 'arrive', sunday: sunday([]) });
		expect(ids(i)).toContain('shoot-day');
	});

	it('draws the after card on its own once the services are over', () => {
		const i = input({
			phase: 'after',
			sunday: station,
			shootDay: day({ state: 'after' })
		});
		expect(ids(i)).toContain('shoot-day');
	});
});
