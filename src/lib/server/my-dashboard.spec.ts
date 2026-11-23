// "Your year" and "Your next learning step" over the real migrations and the fixture rota
// (placeholder names only).
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { loadMyYear, nextLearningStep, orderArrived } from './my-dashboard';

let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

describe('loadMyYear', () => {
	it("reads the person's own year and Roster number", async () => {
		const y = await loadMyYear(db, 'Sam', '2026-11-22');
		expect(y.year).toBe(2026);
		// Christmas Eve rows are special, so not service days.
		expect(y.days.map((d) => d.date)).not.toContain('2026-12-24');
		expect(y.days.find((d) => d.date === '2026-12-06')?.state).toBe('away');
		expect(y.days.find((d) => d.date === '2026-12-20')?.state).toBe('ahead');
		expect(y).toMatchObject({ served: 0, ahead: 1, maxPerMonth: 2, over: [] });
		expect(y.pace?.over).toBe(false);
	});
});

describe('nextLearningStep', () => {
	it('picks the first step of a job the Training tab says you are learning', async () => {
		// Pat Example is "Training" on Sound; nobody has published a path, so the starter shows.
		const s = await nextLearningStep(db, 'Pat');
		expect(s).toMatchObject({ job: 'sound', label: 'Sound', done: 0, kind: 'Watch a video' });
		expect(s?.total).toBeGreaterThan(1);
	});

	it('is null for someone with no Training row', async () => {
		expect(await nextLearningStep(db, 'Drew')).toBeNull();
	});
});

describe('orderArrived', () => {
	it('is false with no documents or no date', async () => {
		expect(await orderArrived(db, '2026-11-29')).toBe(false);
		expect(await orderArrived(db, null)).toBe(false);
	});
});
