// The public This Sunday card over the real migrations and the fixture snapshot.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { thisSunday } from '#lib/content/hub.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { loadOpenRoles, loadPublicSunday } from './public-sunday';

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
