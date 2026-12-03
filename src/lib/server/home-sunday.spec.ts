// Sunday mode's reads, over the real migrations (node:sqlite) and the fixture rota (placeholder
// names): which phase each person is in at a fixed clock, what the blocks read, and that none of
// it writes (the "show this home as of" preview shares this code, so a read here is a read there).
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { modulesFor, personaOf } from '#lib/home/index.js';
import type { HomeData } from '#lib/home/types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { homePhaseFor, loadSundayData } from './home-sunday';
import { loadMySundays, loadThisSunday } from './team-sundays';

// 2026-12-06 is a Sunday (EST, UTC-5). In the fixture Lee has Contemporary Sound (9:00) and
// Morgan has Traditional Sound (11:00).
const at = (utc: string) => new Date(`2026-12-06T${utc}:00Z`);
const SUN = '2026-12-06';

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

/** Run `fn` and fail if it issued anything but a read. */
async function readOnly<T>(fn: () => Promise<T>): Promise<T> {
	const real = db.prepare.bind(db);
	const writes: string[] = [];
	(db as { prepare: unknown }).prepare = (sql: string) => {
		if (!/^\s*(select|with|pragma)\b/i.test(sql)) writes.push(sql.trim().slice(0, 60));
		return real(sql);
	};
	try {
		const out = await fn();
		expect(writes).toEqual([]);
		return out;
	} finally {
		(db as { prepare: unknown }).prepare = real;
	}
}

describe('the phase for a person', () => {
	it('goes by their own services: a second-service person is arriving while the first is on', async () => {
		// 9:30 am church time: the 9:00 service is on, the 11:00 has not started.
		expect(await homePhaseFor(db, 'Lee', at('14:30'), null)).toBe('during');
		expect(await homePhaseFor(db, 'Morgan', at('14:30'), null)).toBe('arrive');
		// Someone with no job sees the whole day: on from the first start.
		expect(await homePhaseFor(db, 'Nobody Placeholder', at('14:30'), null)).toBe('during');
		// 8 am: everyone is arriving.
		expect(await homePhaseFor(db, 'Lee', at('13:00'), null)).toBe('arrive');
		// Lee is finished by 10:45 (9:00 + 75 + 30 minutes): after, while Morgan is still on.
		expect(await homePhaseFor(db, 'Lee', at('16:00'), null)).toBe('after');
		expect(await homePhaseFor(db, 'Morgan', at('16:00'), null)).toBe('during');
	});
	it('is eve from 5 pm the day before, none on a plain day, and a live run is during', async () => {
		const sat = (utc: string) => new Date(`2026-12-05T${utc}:00Z`);
		expect(await homePhaseFor(db, 'Lee', sat('21:59'), null)).toBe('none'); // 4:59 pm
		expect(await homePhaseFor(db, 'Lee', sat('22:00'), null)).toBe('eve'); // 5 pm
		expect(await homePhaseFor(db, 'Lee', new Date('2026-12-02T15:00:00Z'), null)).toBe('none');
		expect(await homePhaseFor(db, 'Lee', new Date('2026-12-02T15:00:00Z'), { state: 'live' })).toBe(
			'during'
		);
	});
});

async function sundayFor(rota: string, now: Date, phase: 'eve' | 'arrive' | 'during' | 'after') {
	const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
	const [sundays, team] = await Promise.all([
		loadMySundays(db, rota, today, now),
		loadThisSunday(db, rota, today)
	]);
	return loadSundayData(db, {
		rota,
		roles: ['volunteer'],
		phase,
		now,
		today,
		sundays,
		team,
		run: null,
		arrivals: false
	});
}

describe('what Sunday mode reads', () => {
	it('gives an on-duty person their own job and the day with first names only', async () => {
		const d = await readOnly(() => sundayFor('Lee', at('13:00'), 'arrive'));
		expect(d.date).toBe(SUN);
		expect(d.jobs.map((j) => j.role)).toEqual(['Sound']);
		expect(d.jobs[0].time).toBeTruthy();
		expect(d.jobs[0].arrive).toBeTruthy();
		expect(d.services.length).toBeGreaterThan(0);
		const names = d.services.flatMap((s) => s.people.map((p) => p.name));
		expect(names.length).toBeGreaterThan(0);
		expect(names.every((n) => !/\s/.test(n))).toBe(true);
		expect(d.stream?.state).toBe('next');
	});
	it('on the eve the day is tomorrow', async () => {
		const d = await sundayFor('Lee', new Date('2026-12-05T23:00:00Z'), 'eve');
		expect(d.date).toBe(SUN);
		expect(d.jobs.length).toBeGreaterThan(0);
	});
	it('an off-duty person has no jobs, and the blocks are who, the stream and the order', async () => {
		const d = await sundayFor('Nobody Placeholder', at('13:00'), 'arrive');
		expect(d.jobs).toEqual([]);
		const data = {
			today: SUN,
			live: false,
			next: null,
			welcome: false,
			deskPosts: 0,
			since: '2026-11-29T00:00:00.000Z',
			quietBefore: false,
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
			resume: null,
			nexts: [],
			setUp: null
		} satisfies HomeData;
		const person = {
			rota: 'Nobody Placeholder',
			roles: ['volunteer' as const],
			teams: [{ team: 'av' as const, level: 'member' as const, derived: false }]
		};
		expect(personaOf(person)).toBe('av');
		const mods = modulesFor({ person, now: at('13:00'), data, phase: 'arrive', sunday: d });
		const v = mods.find((m) => m.id === 'sunday-arrive')?.view;
		expect(v && v.kind === 'sunday' ? v.blocks.map((b) => b.type) : null).toEqual([
			'who',
			'stream',
			'order'
		]);
	});
	it('reads only: the phase and every block issue nothing but selects', async () => {
		await readOnly(async () => {
			await homePhaseFor(db, 'Lee', at('14:30'), null);
			await sundayFor('Lee', at('14:30'), 'during');
			await sundayFor('Lee', at('16:00'), 'after');
		});
		const marks = db.raw.prepare('SELECT COUNT(*) AS n FROM home_marks').get() as { n: number };
		expect(marks.n).toBe(0);
	});
});
