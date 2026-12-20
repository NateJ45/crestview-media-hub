import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { servicesInRange } from './db';
import { futureJobs, openFutureJobs } from './leaving';
import { seedRota } from './rota-seed.testutil';
import { refreshMirror } from './sync';

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await seedRota(db);
});

const TODAY = '2026-11-01';

/** A person with jobs on at least two later days, from the placeholder rota. */
async function busy() {
	const all = await futureJobs(db, TODAY);
	const found = Object.values(all).find((l) => new Set(l.map((j) => j.date)).size > 1);
	if (!found) throw new Error('the fixture has nobody on two days');
	return { name: found[0].held, jobs: found };
}

const deps = () => ({
	env: { DB: db },
	db,
	refresh: () => refreshMirror({ DB: db }, { force: true, who: 'test' })
});

const holds = async (name: string, from: string) =>
	(await servicesInRange(db, from, '2030-01-01')).flatMap((s) =>
		Object.values(s.slots).filter((v) => v === name)
	).length;

describe('leaving the rota', () => {
	it('opens every job from today on, and leaves the past alone', async () => {
		const { name, jobs } = await busy();
		const later = jobs[1].date;
		const before = await holds(name, '2020-01-01');
		const ahead = await holds(name, later);
		const r = await openFutureJobs(deps(), 'Pat', name, { today: later });
		expect(r).toEqual({ opened: ahead, failed: 0 });
		expect(await holds(name, later)).toBe(0);
		expect(await holds(name, '2020-01-01')).toBe(before - ahead);
	});

	it('names a special service by its own name', async () => {
		const { name, jobs } = await busy();
		db.raw
			.prepare(`UPDATE services SET special = 1, note = 'Christmas Eve, 5:00 pm' WHERE id = ?`)
			.run(jobs[0].id);
		const job = (await futureJobs(db, TODAY))[name.toLowerCase()].find((j) => j.id === jobs[0].id);
		expect(job?.job).toMatch(/, Christmas Eve 5:00 pm$/);
	});

	it('keeps the Sundays up to their last one', async () => {
		const { name, jobs } = await busy();
		const last = jobs[0].date;
		await openFutureJobs(deps(), 'Pat', name, { after: last, today: TODAY });
		const left = (await futureJobs(db, TODAY))[name.toLowerCase()] ?? [];
		expect(left.length).toBeGreaterThan(0);
		expect(left.every((j) => j.date <= last)).toBe(true);
	});

	it('does nothing for someone with no jobs', async () => {
		expect(await openFutureJobs(deps(), 'Pat', 'Nobody', { today: TODAY })).toEqual({
			opened: 0,
			failed: 0
		});
	});
});
