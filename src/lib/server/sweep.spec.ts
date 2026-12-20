// Lists read beside the "close what is past its time" sweep (docs/PERFORMANCE.md "The last three").
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { coverData, nextDayStates, overviewData, scheduleData } from './admin-data';
import { memoryD1 } from './d1-sqlite.testutil';
import { expireRequests } from './requests';
import { seedRota } from './rota-seed.testutil';
import { besideSweep } from './sweep';

describe('besideSweep', () => {
	it('reads once when the sweep wrote nothing', async () => {
		let reads = 0;
		expect(
			await besideSweep(
				async () => false,
				async () => ++reads
			)
		).toBe(1);
		expect(reads).toBe(1);
	});

	it('reads again after a sweep that wrote, so nothing it closed shows as open', async () => {
		let open = ['late'];
		const got = await besideSweep(
			async () => {
				await Promise.resolve();
				open = [];
				return true;
			},
			async () => [...open]
		);
		expect(got).toEqual([]);
	});

	it('fails when the sweep or the read fails', async () => {
		const no = () => Promise.reject(new Error('no'));
		await expect(besideSweep(no, async () => 1)).rejects.toThrow('no');
		await expect(besideSweep(async () => false, no)).rejects.toThrow('no');
	});
});

describe('over the fixture rota', () => {
	const TODAY = '2026-11-21';
	const NOW = new Date('2026-11-21T15:00:00.000Z');
	let db: ReturnType<typeof memoryD1>;
	beforeEach(async () => {
		db = memoryD1();
		await seedRota(db, structuredClone(fixture) as Snapshot);
	});

	it('expireRequests says whether it wrote', async () => {
		expect(await expireRequests(db, NOW.toISOString())).toBe(false);
		await db
			.prepare(
				`INSERT INTO slot_requests (id, service_id, slot, asked, asked_by, asked_at, expires_at)
				 VALUES ('late', '2026-12-06', 'contSound', 'Pat', 'Sam', ?, ?)`
			)
			.bind('2026-11-18T15:00:00.000Z', '2026-11-20T15:00:00.000Z')
			.run();
		expect(await expireRequests(db, NOW.toISOString())).toBe(true);
		expect(await expireRequests(db, NOW.toISOString())).toBe(false);
	});

	it('For you reads the same cover as the overview, without the rest of it', async () => {
		const cover = await coverData(db, TODAY, NOW.toISOString());
		const all = await overviewData(db, TODAY, NOW.toISOString());
		expect(cover.weeks.length).toBeGreaterThan(0);
		expect(cover.weeks).toEqual(all.weeks);
		expect(cover.confirmCard).toEqual(all.confirmCard);
	});

	it('the next day states are the whole schedule’s own', async () => {
		const next = await nextDayStates(db, TODAY, NOW);
		const all = await scheduleData(db, TODAY, undefined, NOW);
		const first = next.services[0];
		expect(first?.id).toBe(all.services[0]?.id);
		expect(next.states[first.id]).toEqual(all.states[first.id]);
	});
});
