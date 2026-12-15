// "This date only" or "this and every later one" (flexible services step 7, part 2): a scoped
// change never touches past dates, never drops anyone, leaves dates changed on their own alone,
// and one date can be put back. Placeholder names only.
import { afterEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { catalog, needOn, roomOf, setCatalog } from '#lib/catalog.js';
import { changedOn, reshape } from '#lib/date-changes.js';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { serviceTime } from '#lib/team.js';
import { hubCatalogAction, loadCatalog, readComingRows } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

const NOW = new Date('2026-12-14T15:00:00Z');
const snap = () => structuredClone(fixture) as Snapshot;

async function hub() {
	const db = memoryD1();
	await seedRota(db, snap());
	await loadCatalog(db);
	const run = (a: Action) => hubCatalogAction(db, a, NOW);
	const rows = () => readComingRows(db, '2026-12-20');
	// Ordinary weeks: the sample data has some with no camera already.
	const dates = (await rows())
		.filter((r) => r.slots.tradCamera !== '—' && r.slots.tradCamera !== undefined)
		.map((r) => r.date);
	const row = async (date: string) => (await rows()).find((r) => r.date === date)!;
	const version = (key: string) => catalog().types.find((t) => t.key === key)!.version;
	expect(dates.length).toBeGreaterThan(2);
	return { db, run, rows, row, dates, version };
}

const camera = (
	n: number,
	more: Partial<Extract<Action, { action: 'setTypeJobs' }>> = {}
): Action => ({
	action: 'setTypeJobs',
	by: 'Sam',
	type: 'trad',
	team: 'av',
	counts: { camera: n },
	expected: { camera: 1 },
	...more
});

afterEach(() => setCatalog(null));

describe('numbers for one date only', () => {
	it('opens a seat on that date and leaves the type alone', async () => {
		const h = await hub();
		const [first, second] = h.dates;
		expect(await h.run(camera(2, { scope: 'date', date: first }))).toMatchObject({ ok: true });
		expect((await h.row(first)).slots['trad:camera:2']).toBe('');
		expect((await h.row(second)).slots['trad:camera:2']).toBeUndefined();
		expect(needOn(catalog(), 'trad', 'camera', first)).toBe(1);
		expect(changedOn(catalog(), await h.row(first))).toMatchObject([
			{ type: 'trad', jobs: [{ job: 'camera', count: 2, usual: 1 }] }
		]);
		expect(changedOn(catalog(), await h.row(second))).toEqual([]);
	});

	it('is put back, keeping anyone who is on the extra seat', async () => {
		const h = await hub();
		const [first] = h.dates;
		await h.run(camera(2, { scope: 'date', date: first }));
		const back: Action = {
			action: 'putBack',
			by: 'Sam',
			type: 'trad',
			date: first,
			teams: ['av']
		};
		expect(await h.run(back)).toMatchObject({ ok: true });
		expect((await h.row(first)).slots['trad:camera:2']).toBe('—');
		expect(changedOn(catalog(), await h.row(first))).toEqual([]);
	});

	it('is refused for a day that is not a coming Sunday', async () => {
		const h = await hub();
		for (const date of ['2026-12-06', '2026-12-23'])
			expect(await h.run(camera(2, { scope: 'date', date }))).toMatchObject({ ok: false });
	});
});

describe('numbers for this and every later date', () => {
	it('changes later dates still at the usual number, and no earlier one', async () => {
		const h = await hub();
		const [first, second, third] = h.dates;
		// The third date is given its own number first.
		await h.run(camera(3, { scope: 'date', date: third }));
		expect(await h.run(camera(2, { scope: 'later', date: second }))).toMatchObject({ ok: true });
		expect((await h.row(first)).slots['trad:camera:2']).toBeUndefined();
		expect((await h.row(second)).slots['trad:camera:2']).toBe('');
		expect((await h.row(third)).slots['trad:camera:3']).toBe('');
		expect(needOn(catalog(), 'trad', 'camera', first)).toBe(1);
		expect(needOn(catalog(), 'trad', 'camera', second)).toBe(2);
		// Dates before the change are not "changed"; the hand-made one still is.
		expect(changedOn(catalog(), await h.row(first))).toEqual([]);
		expect(changedOn(catalog(), await h.row(second))).toEqual([]);
		expect(changedOn(catalog(), await h.row(third))).toMatchObject([
			{ jobs: [{ count: 3, usual: 2 }] }
		]);
	});

	it('changes the hand-changed dates too when asked, and never takes a person off', async () => {
		const h = await hub();
		const [first] = h.dates;
		await h.run(camera(3, { scope: 'date', date: first }));
		await h.db.raw
			.prepare(
				`UPDATE assignments SET person = 'Pat' WHERE slot LIKE 'trad:camera:%' AND service_id = ?`
			)
			.run(first);
		const res = await h.run(camera(0, { scope: 'later', date: first, includeChanged: true }));
		expect(res).toMatchObject({ ok: true });
		const slots = (await h.row(first)).slots;
		expect(slots['trad:camera:2']).toBe('Pat');
		expect(slots['trad:camera:3']).toBe('Pat');
		expect(reshape(await h.row(first), 'trad', 'camera', 0).stay.length).toBeGreaterThan(0);
	});

	it('takes a later change with it, so there is never an "all"', async () => {
		const h = await hub();
		const [, second, third] = h.dates;
		expect(await h.run(camera(3, { scope: 'later', date: third }))).toMatchObject({ ok: true });
		// The sheet shows the next Sunday's number, which is still 1.
		expect(await h.run(camera(2, { scope: 'later', date: second }))).toMatchObject({ ok: true });
		expect(needOn(catalog(), 'trad', 'camera', third)).toBe(2);
		expect(needOn(catalog(), 'trad', 'camera', h.dates[0])).toBe(1);
	});
});

describe('time and place', () => {
	const when = (
		h: Awaited<ReturnType<typeof hub>>,
		more: Partial<Extract<Action, { action: 'setServiceWhen' }>>
	): Action => ({
		action: 'setServiceWhen',
		by: 'Sam',
		key: 'cont',
		version: h.version('cont'),
		scope: 'date',
		date: h.dates[1],
		...more
	});

	it('gives one date its own, and every other date keeps the usual', async () => {
		const h = await hub();
		const [first, second] = h.dates;
		const usual = serviceTime(snap().setup, 'Contemporary', first);
		expect(await h.run(when(h, { time: '10:00', placeId: 'main' }))).toMatchObject({ ok: true });
		expect(serviceTime(snap().setup, 'Contemporary', second)).toBe('10:00');
		expect(serviceTime(snap().setup, 'Contemporary', first)).toBe(usual);
		expect(roomOf('Contemporary', second)).toBe('Main Sanctuary');
		expect(roomOf('Contemporary', first)).toBe('Middle Sanctuary');
	});

	it('changes from a date on, keeping a date with its own unless asked', async () => {
		const h = await hub();
		const [first, second, third] = h.dates;
		const own = (await h.rows()).at(-1)!.date;
		expect(await h.run(when(h, { time: '12:00', date: own }))).toMatchObject({ ok: true });
		expect(await h.run(when(h, { scope: 'later', time: '10:30', date: second }))).toMatchObject({
			ok: true
		});
		const at = (d: string) => serviceTime(snap().setup, 'Contemporary', d);
		expect(at(first)).not.toBe('10:30');
		expect(at(third)).toBe('10:30');
		expect(at(own)).toBe('12:00');
		await h.run(when(h, { scope: 'later', time: '9:30', date: second, includeChanged: true }));
		expect(at(own)).toBe('9:30');
	});

	it('refuses a stale form', async () => {
		const h = await hub();
		expect(await h.run(when(h, { time: '10:00', version: 99 }))).toMatchObject({
			ok: false,
			reason: 'stale'
		});
	});
});
