// The public This Sunday card over the real migrations and the fixture snapshot.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { thisSunday } from '#lib/content/hub.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import {
	benchFrom,
	loadBench,
	loadOpenRoles,
	loadPublicSunday,
	loadShadowSundays
} from './public-sunday';

let db: ReturnType<typeof memoryD1>;

beforeEach(() => {
	db = memoryD1();
});

describe('loadPublicSunday', () => {
	it('falls back to the hand-kept card when the mirror is empty', async () => {
		expect(await loadPublicSunday(db, '2026-11-21')).toEqual(thisSunday);
	});

	it('picks the next Sunday with the times before the swap, earlier service first', async () => {
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		const s = await loadPublicSunday(db, '2026-11-21');
		expect(s.isoDate).toBe('2026-11-22');
		expect(s.date).toBe('November 22');
		expect(s.services.map((x) => `${x.name} ${x.time}`)).toEqual([
			'Traditional 9:30',
			'Contemporary 11:00'
		]);
		expect(s.services.find((x) => x.streamed)?.name).toBe('Traditional');
	});

	it('uses the swapped times from the swap date on', async () => {
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		const s = await loadPublicSunday(db, '2026-11-23');
		expect(s.isoDate).toBe('2026-11-29');
		expect(s.services.map((x) => `${x.name} ${x.time}`)).toEqual([
			'Contemporary 9:00',
			'Traditional 11:00'
		]);
	});

	it('counts today when today is a Sunday', async () => {
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		expect((await loadPublicSunday(db, '2026-11-22')).isoDate).toBe('2026-11-22');
	});
});

describe('loadOpenRoles', () => {
	it('counts, per job, the Sundays in the next 8 weeks that still need someone', async () => {
		const snap = structuredClone(fixture) as Snapshot;
		await upsertSnapshot(db, snap);
		const roles = await loadOpenRoles(db, '2026-11-21');
		expect(roles.map((r) => r.key)).toEqual(['sound', 'pp', 'stream', 'cam']);
		const soundDates = new Set(
			snap.services
				.filter((s) => s.date >= '2026-11-21' && s.date <= '2027-01-15')
				.filter((s) => s.slots.tradSound === '' || s.slots.contSound === '')
				.map((s) => s.date)
		);
		expect(roles.find((r) => r.key === 'sound')?.sundays).toBe(soundDates.size);
	});

	it('is all zeros on an empty mirror', async () => {
		const roles = await loadOpenRoles(db, '2026-11-21');
		expect(roles.every((r) => r.sundays === 0)).toBe(true);
	});
});

describe('bench depth', () => {
	const person = (rota: string, until: string | null = null, status = 'On rota') => ({
		rota,
		full: `${rota} Example`,
		status,
		until
	});
	const row = (name: string, sound: string, pro = '', stream = '', camera = '') => ({
		name,
		sound,
		pro,
		stream,
		camera
	});

	it('counts trained and learning people per job, on the rota at the end of the window', () => {
		const people = [
			person('Sam'),
			person('Pat'),
			person('Jordan', '2026-12-27'),
			person('Alex', null, 'Off rota')
		];
		const training = [
			row('Sam Example', 'Trained', 'Training'),
			row('Pat Example', 'Trained'),
			row('Jordan Example', 'Trained'),
			row('Alex Example', 'Trained'),
			row('Nobody Else', 'Trained')
		];
		const bench = benchFrom(people, training, '2027-01-27');
		expect(bench.map((b) => b.key)).toEqual(['sound', 'pp', 'stream', 'cam']);
		// Jordan steps back on Dec 27, Alex is off the rota, Nobody is not on the Roster.
		expect(bench[0]).toEqual({ key: 'sound', job: 'Sound', trained: 2, learning: 0 });
		expect(bench[1]).toMatchObject({ trained: 0, learning: 1 });
		// Before Jordan's last day, Jordan still counts.
		expect(benchFrom(people, training, '2026-12-20')[0].trained).toBe(3);
	});

	it('carries counts only, never a name', async () => {
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		const bench = await loadBench(db, '2026-11-21');
		expect(bench.length).toBe(4);
		const text = JSON.stringify(bench);
		for (const p of (fixture as Snapshot).people) expect(text).not.toContain(p.rota);
	});

	it('is empty when the mirror is empty', async () => {
		expect(await loadBench(db, '2026-11-21')).toEqual([]);
	});
});

describe('loadShadowSundays', () => {
	it('lists ordinary Sundays a few days ahead with Setup times, earlier first', async () => {
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		const list = await loadShadowSundays(db, '2026-11-19', 3);
		expect(list.length).toBeGreaterThan(0);
		expect(list.length).toBeLessThanOrEqual(3);
		for (const s of list) {
			expect(new Date(`${s.isoDate}T12:00:00Z`).getUTCDay()).toBe(0);
			expect(s.isoDate >= '2026-11-23').toBe(true);
			expect(s.services.length).toBeGreaterThan(0);
			expect(Object.keys(s).sort()).toEqual(['date', 'day', 'isoDate', 'month', 'services']);
		}
		// Nov 22 is only three days off: too soon to offer.
		expect(list.some((s) => s.isoDate === '2026-11-22')).toBe(false);
	});

	it('is empty when the mirror is empty', async () => {
		expect(await loadShadowSundays(db, '2026-11-21')).toEqual([]);
	});
});
