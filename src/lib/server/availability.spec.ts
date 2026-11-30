// The availability picker and what it sends, over the fixture rota (placeholder names) with a
// fake Sheet: nothing here can reach a real one, so nobody is emailed.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getMeta, listPeople, servicesInRange, upsertSnapshot } from './db';
import { CHECK_IN_LAST_DAY, checkInDates, formsInApp } from './forms';
import { availabilityTiles, saveAvailability, weekOfMonth } from './availability';

const TODAY = '2026-11-21';
const NOW = new Date('2026-11-21T15:00:00.000Z');
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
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

function fakeSheet() {
	const sent: Action[] = [];
	const fetcher = (async (_url: string, init: RequestInit) => {
		sent.push(JSON.parse((JSON.parse(String(init.body)) as { payload: string }).payload));
		return new Response(JSON.stringify({ ok: true, version: 'v2' }), {
			headers: { 'content-type': 'application/json' }
		});
	}) as unknown as typeof fetch;
	const sheet = { SHEET_SECRET: 'test-secret', SHEET_URL: 'https://sheet.example/exec' };
	return {
		sent,
		deps: { db, sheet, fetcher, team: { db, sheet, fetcher } }
	};
}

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

	it('sends one check-in with no note, as /my/check-in does', async () => {
		const ctx = await context('Sam');
		const { deps, sent } = fakeSheet();
		const r = await saveAvailability(deps, 'Sam', input, ctx);
		expect(r.state).toBe('ok');
		expect(sent).toEqual([
			{
				action: 'checkIn',
				by: 'Sam',
				services: 'Both',
				often: 2,
				contact: 'Email',
				away: ['2026-11-29', '2026-12-13']
			}
		]);
	});

	it('writes the never weeks only when they changed, keeping the other wishes', async () => {
		const ctx = await context('Sam');
		const { deps, sent } = fakeSheet();
		await saveAvailability(deps, 'Sam', { ...input, never: ['1st', '3rd'] }, ctx);
		expect(sent.map((a) => a.action)).toEqual(['checkIn', 'setMyWishes']);
		expect(sent[1]).toMatchObject({
			by: 'Sam',
			maxPerMonth: '2',
			prefs: { never: '1st, 3rd', with: '', notWith: '', fav: '' }
		});
	});

	it('never sends a day the person has a job on, or one already away', async () => {
		const ctx = await context('Sam');
		for (const day of ['2026-12-20', '2026-12-06', '2026-11-28']) {
			const { deps, sent } = fakeSheet();
			const r = await saveAvailability(deps, 'Sam', { ...input, away: [day] }, ctx);
			expect(r.state).toBe('invalid');
			expect(sent).toEqual([]);
		}
	});

	it('is behind the same switch as the check-in form', () => {
		expect(formsInApp({})).toBe(false);
		expect(formsInApp({ FORMS_IN_APP: 'on' })).toBe(true);
	});
});
