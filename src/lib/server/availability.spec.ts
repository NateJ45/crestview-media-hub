// The availability picker and what it sends, over the fixture rota (placeholder names),
// answered by the hub's own tables: nobody is emailed.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getMeta, listPeople, servicesInRange } from './db';
import { seedRota } from './rota-seed.testutil';
import { CHECK_IN_LAST_DAY, checkInDates, formsInApp } from './forms';
import { availabilityTiles, saveAvailability, weekOfMonth } from './availability';

const TODAY = '2026-11-21';
const NOW = new Date('2026-11-21T15:00:00.000Z');
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
});

async function context(rota: string) {
	const [meta, rows, people] = await Promise.all([
		getMeta(db),
		servicesInRange(db, TODAY, CHECK_IN_LAST_DAY),
		listPeople(db)
	]);
	return {
		me: people.find((p) => p.rota === rota),
		tiles: availabilityTiles(rows, rota, meta!.setup, TODAY, NOW),
		check: {
			servicesChoices: meta!.choices!.services,
			contactChoices: meta!.choices!.contact,
			dates: checkInDates(rows, TODAY)
		}
	};
}

/** The hub answers the writes itself (the Sheet is gone); nobody is emailed. */
function hubDeps() {
	const sheet = { DB: db };
	return { db, sheet, team: { db, sheet } };
}
const samRow = () =>
	db.raw
		.prepare(
			`SELECT services, max_per_month, best, pref_never, pref_fav FROM av_people WHERE rota = 'Sam'`
		)
		.get() as Record<string, string>;
const awayOn = (id: string) =>
	(db.raw.prepare(`SELECT away FROM av_sundays WHERE service_id = ?`).get(id) as { away: string })
		.away;

describe('the tiles', () => {
	it('lists twelve Sundays and the special days among them', async () => {
		const { tiles } = await context('Sam');
		const sundays = tiles.filter((t) => t.week);
		expect(sundays).toHaveLength(12);
		expect(sundays[0].date).toBe('2026-11-22');
		expect(tiles.map((t) => t.date)).toContain('2026-12-24');
	});

	it('tells away, on the rota and free apart, from the person’s own rows only', async () => {
		const { tiles } = await context('Sam');
		const by = Object.fromEntries(tiles.map((t) => [t.date, t]));
		expect(by['2026-12-06'].state).toBe('away');
		expect(by['2026-12-20']).toMatchObject({ state: 'on', jobs: 'Camera, Traditional' });
		expect(by['2026-11-29'].state).toBe('free');
	});

	it('drops today once its services are over', async () => {
		const rows = await servicesInRange(db, '2026-11-22', CHECK_IN_LAST_DAY);
		const setup = (await getMeta(db))!.setup;
		const evening = new Date('2026-11-23T00:00:00.000Z'); // 7 pm on the 22nd at church
		const tiles = availabilityTiles(rows, 'Sam', setup, '2026-11-22', evening);
		expect(tiles[0].date).toBe('2026-11-29');
	});

	it('names the Sunday of the month', () => {
		expect(weekOfMonth('2026-12-06')).toBe('1st');
		expect(weekOfMonth('2027-01-31')).toBe('5th');
		expect(weekOfMonth('2026-12-24')).toBe('');
	});
});

describe('saving', () => {
	const input = {
		away: ['2026-11-29', '2026-12-13'],
		often: '2',
		services: 'Both',
		contact: 'Email',
		never: [] as string[]
	};

	it('saves one check-in in the hub, as /my/check-in does', async () => {
		const ctx = await context('Sam');
		const r = await saveAvailability(hubDeps(), 'Sam', input, ctx);
		expect(r.state).toBe('ok');
		expect(samRow()).toMatchObject({ services: 'Both', max_per_month: '2', best: 'Email' });
		for (const id of ['2026-11-29', '2026-12-13']) expect(awayOn(id)).toContain('Sam');
	});

	it('writes the never weeks only when they changed, keeping the other wishes', async () => {
		const ctx = await context('Sam');
		const before = samRow();
		await saveAvailability(hubDeps(), 'Sam', input, ctx);
		expect(samRow().pref_never).toBe(before.pref_never);
		await saveAvailability(hubDeps(), 'Sam', { ...input, never: ['1st', '3rd'] }, ctx);
		expect(samRow()).toMatchObject({
			max_per_month: '2',
			pref_never: '1st, 3rd',
			pref_fav: before.pref_fav
		});
	});

	it('never sends a day the person has a job on, or one already away', async () => {
		const ctx = await context('Sam');
		for (const day of ['2026-12-20', '2026-12-06', '2026-11-28']) {
			const before = samRow();
			const r = await saveAvailability(hubDeps(), 'Sam', { ...input, away: [day] }, ctx);
			expect(r.state).toBe('invalid');
			expect(samRow()).toEqual(before);
		}
	});

	it('is behind the same switch as the check-in form', () => {
		expect(formsInApp({})).toBe(false);
		expect(formsInApp({ FORMS_IN_APP: 'on' })).toBe(true);
	});
});
