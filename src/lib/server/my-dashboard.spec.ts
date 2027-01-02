// "Your year" and "Your next learning step" over the real migrations and the fixture rota
// (placeholder names only).
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { aheadFrom, aheadJobs, loadMyYear, nextLearningStep, orderArrived } from './my-dashboard';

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

	// "Where do I start?" (a first-time tester, 2027-01-01).
	it('starts with a job they are down for and not trained on, and says which day', async () => {
		const s = await nextLearningStep(db, 'Pat', undefined, [
			{ job: 'camera', date: '2026-11-22' },
			{ job: 'pro', date: '2026-11-29' },
			{ job: 'sound', date: '2026-12-06' }
		]);
		// Pat is Trained on Camera, Not trained on ProPresenter and Training on Sound.
		expect(s).toMatchObject({ job: 'pro', on: '2026-11-29', done: 0 });
		expect(s?.outline).toHaveLength(s!.total);
		expect(s?.outline[0]).toMatchObject({ state: 'next' });
		expect(s?.outline.slice(1).every((o) => o.state === 'todo')).toBe(true);
	});

	it('never tells somebody to start a job nobody has said they are new to', async () => {
		// No Training row: they may have done it for years. The path can still be their next step.
		const s = await nextLearningStep(db, 'Drew', undefined, [{ job: 'sound', date: '2026-11-22' }]);
		expect(s).toMatchObject({ job: 'sound', on: '' });
	});

	it('has no day on a path picked for another reason', async () => {
		expect((await nextLearningStep(db, 'Pat'))?.on).toBe('');
	});

	it('reads the coming jobs in date order, leaving out the days they are away', async () => {
		const rows = await aheadJobs(db, 'Pat', '2026-11-22');
		expect(rows[0]).toEqual({ job: 'sound', date: '2026-11-22' });
		expect(rows.map((r) => r.date)).toEqual([...rows.map((r) => r.date)].sort());
		expect(
			aheadFrom([
				{ date: '2026-11-22', away: true, jobs: [{ role: 'Sound' }] },
				{ date: '2026-11-29', away: false, jobs: [{ role: 'ProPresenter' }, { role: 'Lighting' }] }
			])
		).toEqual([
			{ job: 'pro', date: '2026-11-29' },
			{ job: 'Lighting', date: '2026-11-29' }
		]);
	});
});

describe('orderArrived', () => {
	it('is false with no documents or no date', async () => {
		expect(await orderArrived(db, '2026-11-29')).toBe(false);
		expect(await orderArrived(db, null)).toBe(false);
	});
});
