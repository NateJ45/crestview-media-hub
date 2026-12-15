// Tour progress over the real migrations (node:sqlite): per person, only ever added, counts
// without names.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	loadTourState,
	markTour,
	NEW_ACCOUNT_MS,
	setToursOff,
	tourCounts,
	tourStateFor
} from './tours';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const rows = async () =>
	(await db.prepare('SELECT COUNT(*) AS n FROM tour_marks').first<{ n: number }>())!.n;

describe('brand new', () => {
	const now = new Date('2026-12-14T12:00:00Z');
	const account = (id: string, age: number) =>
		db
			.prepare(
				`INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt)
				 VALUES (?, ?, ?, 1, ?, ?)`
			)
			.bind(
				id,
				id,
				`${id}@example.com`,
				new Date(now.getTime() - age).toISOString(),
				now.toISOString()
			)
			.run();

	it('is a new account with no tour recorded, and nobody else', async () => {
		await account('u-new', 60_000);
		await account('u-old', NEW_ACCOUNT_MS + 1);
		expect((await loadTourState(db, 'Jordan', 'u-new', now)).fresh).toBe(true);
		expect((await loadTourState(db, 'Sam', 'u-old', now)).fresh).toBe(false);
		expect((await loadTourState(db, 'Pat', 'u-none', now)).fresh).toBe(false);
		await markTour(db, 'Jordan', 'tour:welcome-team', 1, 'shown');
		expect((await loadTourState(db, 'Jordan', 'u-new', now)).fresh).toBeUndefined();
	});
});

describe('tour progress', () => {
	it('starts empty and switched on', async () => {
		expect(await tourStateFor(db, 'Pat')).toEqual({ off: false, seen: {}, live: false });
	});

	it('keeps what each person did, once each, and only their own', async () => {
		await markTour(db, 'Pat', 'tour:progress', 1, 'shown');
		await markTour(db, 'Pat', 'tour:progress', 1, 'finished');
		await markTour(db, 'Pat', 'tour:progress', 1, 'finished');
		await markTour(db, 'Pat', 'tour:my-sundays', 1, 'dismissed');
		const pat = await tourStateFor(db, 'Pat');
		expect(pat.seen['tour:progress']).toEqual({ version: 1, outcomes: ['shown', 'finished'] });
		expect(pat.seen['tour:my-sundays'].outcomes).toEqual(['dismissed']);
		expect((await tourStateFor(db, 'Sam')).seen).toEqual({});
		expect(await rows()).toBe(3);
	});

	it('refuses things that are not on the list', async () => {
		expect(await markTour(db, 'Pat', 'tour:nope', 1, 'finished')).toBe(false);
		expect(await markTour(db, 'Pat', 'switch', 1, 'finished')).toBe(false);
		expect(await markTour(db, 'Pat', 'tour:progress', 99, 'finished')).toBe(false);
		expect(await markTour(db, '', 'tour:progress', 1, 'finished')).toBe(false);
		expect(await rows()).toBe(0);
	});

	it('turns everything off and on again, adding a row each change', async () => {
		await setToursOff(db, 'Pat', true);
		await setToursOff(db, 'Pat', true);
		expect((await tourStateFor(db, 'Pat')).off).toBe(true);
		await setToursOff(db, 'Pat', false);
		await setToursOff(db, 'Pat', true);
		await setToursOff(db, 'Pat', false);
		expect((await tourStateFor(db, 'Pat')).off).toBe(false);
		expect(await rows()).toBe(4);
	});

	it('counts people, never names: finished beats skipped beats not now', async () => {
		await markTour(db, 'Pat', 'tour:progress', 1, 'skipped');
		await markTour(db, 'Pat', 'tour:progress', 1, 'finished');
		await markTour(db, 'Sam', 'tour:progress', 1, 'skipped');
		await markTour(db, 'Jordan', 'tour:progress', 1, 'dismissed');
		await markTour(db, 'Jamie', 'tour:progress', 1, 'shown');
		await setToursOff(db, 'Sam', true);
		await setToursOff(db, 'Pat', true);
		await setToursOff(db, 'Pat', false);
		const c = await tourCounts(db);
		const row = c.items.find((i) => i.item === 'tour:progress')!;
		expect([row.finished, row.skipped, row.notNow]).toEqual([1, 1, 1]);
		expect(c.off).toBe(1);
		expect(JSON.stringify(c)).not.toMatch(/Pat|Sam|Jordan|Jamie/);
	});

	it('knows when a service is being called', async () => {
		await db
			.prepare(
				`INSERT INTO live_runs (id, date, service, state, order_json, current, started_by,
				   started_at, caller, caller_seen_at, ends_at)
				 VALUES ('r1', '2026-11-29', 'Traditional', 'live', '[]', 0, 'Sam',
				   '2026-11-29T14:00:00Z', 'Sam', '2026-11-29T14:00:00Z', '2026-11-29T16:00:00.000Z')`
			)
			.run();
		const during = await tourStateFor(db, 'Pat', new Date('2026-11-29T14:30:00Z'));
		const after = await tourStateFor(db, 'Pat', new Date('2026-11-29T17:00:00Z'));
		expect(during.live).toBe(true);
		expect(after.live).toBe(false);
	});
});
