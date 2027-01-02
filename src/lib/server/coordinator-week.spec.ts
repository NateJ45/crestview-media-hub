// The coordinator's first week over the real migrations: what ticks, when the card goes.
import { beforeEach, describe, expect, it } from 'vitest';
import { WEEK_ITEMS, weekItems } from '#lib/coordinator-week.js';
import { coordinatorWeek } from './coordinator-week';
import { memoryD1 } from './d1-sqlite.testutil';
import { markTour, setToursOff, tourCounts } from './tours';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const week = () => coordinatorWeek(db, 'Sam', 'Sam', ['coordinator']);

describe("leader's first week", () => {
	it('starts with nothing done', async () => {
		expect(await week()).toEqual({ done: [] });
	});

	it('ticks what the hub sees happen, and records it once', async () => {
		await markTour(db, 'Sam', 'tour:welcome-admin', 1, 'finished');
		await db
			.prepare(
				`INSERT INTO documents (id, kind, slug, title, created_at, created_by, updated_at, updated_by)
				 VALUES ('m1', 'meeting', 'm1', 'Placeholder', 'x', 'Sam', 'x', 'Sam')`
			)
			.run();
		expect((await week())!.done.sort()).toEqual(['post', 'tour']);
		await week();
		const n = await db
			.prepare(`SELECT COUNT(*) AS n FROM tour_marks WHERE item = 'week:post'`)
			.first<{ n: number }>();
		expect(n!.n).toBe(1);
	});

	it('goes after "Not now", when all are done, or with tips switched off', async () => {
		await markTour(db, 'Sam', 'week:card', 1, 'dismissed');
		expect(await week()).toBeNull();
		for (const i of WEEK_ITEMS) await markTour(db, 'Pat', `week:${i.id}`, 1, 'finished');
		expect(await coordinatorWeek(db, 'Pat', 'Pat', ['coordinator'])).toBeNull();
		await setToursOff(db, 'Jordan', true);
		expect(await coordinatorWeek(db, 'Jordan', 'Jordan', ['coordinator'])).toBeNull();
	});

	// A first-time tester led one small team: "Fix a help card" opened a page with no fixing.
	it('asks a team lead only for what that lead may do', async () => {
		const mine = weekItems(['creative:lead']).map((i) => i.id);
		expect(mine).toEqual(['tour', 'profile', 'needs', 'post']);
		expect(weekItems(['coordinator'])).toHaveLength(WEEK_ITEMS.length);
		for (const id of mine) await markTour(db, 'Alex', `week:${id}`, 1, 'finished');
		expect(await coordinatorWeek(db, 'Alex', 'Alex', ['creative:lead'])).toBeNull();
		expect(await coordinatorWeek(db, 'Alex', 'Alex', ['coordinator'])).not.toBeNull();
	});

	it('counts in Insights as numbers only', async () => {
		await markTour(db, 'Sam', 'week:profile', 1, 'finished');
		await markTour(db, 'Sam', 'week:card', 1, 'dismissed');
		const c = await tourCounts(db);
		expect(c.items.find((i) => i.item === 'week:profile')!.finished).toBe(1);
		expect(c.items.find((i) => i.item === 'week:card')!.notNow).toBe(1);
		expect(JSON.stringify(c)).not.toContain('Sam');
	});
});
