// Repeating services (flexible services step 7): a special that comes round puts its dates on the
// Schedule, never makes a date twice, and never drops anyone; a regular service's rule decides
// which Sundays have its places. Placeholder names only.
import { afterEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { setCatalog } from '#lib/catalog.js';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { servicesOn } from '#lib/slots.js';
import { housekeepingPlan, runHousekeeping } from './av-housekeeping';
import { hubAvAction } from './av-rota';
import { hubCatalogAction, loadCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { repeatViews } from './repeats';
import { seedRota } from './rota-seed.testutil';

const NOW = new Date('2026-12-14T15:00:00Z');
const snap = () => structuredClone(fixture) as Snapshot;
type Db = ReturnType<typeof memoryD1>;

async function hub() {
	const db = memoryD1();
	await seedRota(db, snap());
	await loadCatalog(db);
	const av = (a: Action) => hubAvAction(db, a, NOW);
	const cat = (a: Action) => hubCatalogAction(db, a, NOW);
	return { db, av, cat };
}
const rows = (db: Db, like: string) =>
	db.raw
		.prepare(
			`SELECT service_id, date, note, archived_at FROM av_sundays WHERE note LIKE ? ORDER BY date`
		)
		.all(like) as {
		service_id: string;
		date: string;
		note: string;
		archived_at: string | null;
	}[];
const seats = (db: Db, id: string) =>
	Object.fromEntries(
		(
			db.raw.prepare(`SELECT slot, person FROM assignments WHERE service_id = ?`).all(id) as {
				slot: string;
				person: string;
			}[]
		).map((r) => [r.slot, r.person])
	);
const put = (db: Db, id: string, slot: string, person: string) =>
	db.raw
		.prepare(`UPDATE assignments SET person = ? WHERE service_id = ? AND slot = ?`)
		.run(person, id, slot);

const prayer = (more: Partial<Extract<Action, { action: 'addRepeat' }>> = {}): Action => ({
	action: 'addRepeat',
	by: 'Sam',
	name: 'Prayer evening',
	type: 'cont',
	times: '7:00 pm',
	counts: { sound: 1, pro: 0 },
	rule: 'monthly:1',
	from: '2027-01-06',
	...more
});

afterEach(() => setCatalog(null));

describe('a repeating special', () => {
	it('puts its dates on to the end of next year, with its own places', async () => {
		const h = await hub();
		expect(await h.av(prayer())).toMatchObject({ ok: true });
		const made = rows(h.db, 'Prayer evening%');
		expect(made).toHaveLength(12);
		expect(made[0]).toMatchObject({ date: '2027-01-06', note: 'Prayer evening, 7:00 pm' });
		expect(made[1].date).toBe('2027-02-03');
		const first = seats(h.db, made[0].service_id);
		expect(first.contSound).toBe('');
		expect(first.contPro).toBe('—');
		expect(first.tradSound).toBe('—');
		// Again the same: refused, and nothing is added.
		expect(await h.av(prayer())).toMatchObject({ ok: false });
		expect(rows(h.db, 'Prayer evening%')).toHaveLength(12);
	});

	it('refuses a Sunday with no time, a past first date and a wrong named day', async () => {
		const h = await hub();
		for (const bad of [
			{ times: '', from: '2027-01-03', rule: 'weekly' },
			{ from: '2026-12-01' },
			{ rule: 'daily' },
			{ rule: 'yearly:Good Friday' },
			{ counts: { sound: 0, pro: 0 } },
			{ until: '2027-01-01' }
		])
			expect(await h.av(prayer(bad))).toMatchObject({ ok: false, reason: 'invalid' });
		expect(rows(h.db, 'Prayer evening%')).toHaveLength(0);
	});

	it('skips a date only when nobody is on it, never makes it again, and brings it back', async () => {
		const h = await hub();
		await h.av(prayer());
		const [first, second] = rows(h.db, 'Prayer evening%');
		put(h.db, first.service_id, 'contSound', 'Sam');
		const off = (id: string, on = true): Action => ({
			action: 'setSpecialOff',
			by: 'Sam',
			id,
			off: on
		});
		expect(await h.av(off(first.service_id))).toMatchObject({ ok: false, reason: 'invalid' });
		expect(await h.av(off(second.service_id))).toMatchObject({ ok: true });
		const plan = await housekeepingPlan(h.db, NOW);
		expect(plan.specials.filter((s) => s.repeat)).toEqual([]);
		expect(rows(h.db, 'Prayer evening%')[1].archived_at).not.toBeNull();
		await h.av(off(second.service_id, false));
		expect(rows(h.db, 'Prayer evening%')[1].archived_at).toBeNull();
	});

	it('stops: empty later dates come off, ones with people stay', async () => {
		const h = await hub();
		await h.av(prayer());
		const [first] = rows(h.db, 'Prayer evening%');
		put(h.db, first.service_id, 'contSound', 'Sam');
		const [view] = await repeatViews(h.db, '2026-12-14');
		expect(view.dates.filter((d) => d.held)).toHaveLength(1);
		expect(
			await h.av({ action: 'stopRepeat', by: 'Sam', id: view.id, version: view.version })
		).toMatchObject({ ok: true });
		const after = rows(h.db, 'Prayer evening%');
		expect(after.filter((r) => !r.archived_at).map((r) => r.service_id)).toEqual([
			first.service_id
		]);
		expect(await repeatViews(h.db, '2026-12-14')).toEqual([]);
	});

	it('is topped up by the Monday job as the Schedule runs further', async () => {
		const h = await hub();
		await h.av(prayer());
		await runHousekeeping(h.db, new Date('2027-01-04T14:00:00Z'));
		const made = rows(h.db, 'Prayer evening%');
		expect(made).toHaveLength(24);
		expect(made.at(-1)!.date).toBe('2028-12-06');
		expect(seats(h.db, made.at(-1)!.service_id).contSound).toBe('');
	});
});

describe('which Sundays a regular service is on', () => {
	const sundays = (db: Db) =>
		db.raw
			.prepare(
				`SELECT service_id, date FROM av_sundays WHERE special = 0 AND date >= '2026-12-14'
				 ORDER BY date`
			)
			.all() as { service_id: string; date: string }[];

	async function evening(repeat?: string) {
		const h = await hub();
		const list = sundays(h.db);
		expect(
			await h.cat({
				action: 'addService',
				by: 'Sam',
				name: 'Evening',
				time: '17:00',
				placeId: '',
				streamed: false,
				from: list[0].date,
				counts: { sound: 1 },
				...(repeat ? { repeat } : {})
			})
		).toMatchObject({ ok: true });
		const type = () => loadCatalog(h.db).then((c) => c.types.find((t) => t.name === 'Evening')!);
		const key = (await type()).key;
		const on = () =>
			list.filter((s) => servicesOn(seats(h.db, s.service_id), s.date).includes(key));
		return { ...h, list, type, key, on };
	}

	it('opens only the Sundays of its rule', async () => {
		const h = await evening('fortnightly');
		expect(h.on().map((s) => s.date)).toEqual(
			h.list.filter((_, i) => i % 2 === 0).map((s) => s.date)
		);
	});

	it('moves its empty places when the rule changes, and refuses over a person', async () => {
		const h = await evening();
		const change = async (from: string) =>
			h.cat({
				action: 'setServiceRepeat',
				by: 'Sam',
				key: h.key,
				version: (await h.type()).version,
				rule: 'fortnightly',
				from
			});
		const [first, second, third] = h.list;
		put(h.db, second.service_id, `${h.key}:sound:1`, 'Sam');
		expect(await change(first.date)).toMatchObject({ ok: false, reason: 'invalid' });
		expect(h.on()).toHaveLength(h.list.length);
		// From the third Sunday: the first two stay as they were.
		expect(await change(third.date)).toMatchObject({ ok: true });
		expect(h.on().map((s) => s.date)).toEqual([
			first.date,
			second.date,
			...h.list
				.slice(2)
				.filter((_, i) => i % 2 === 0)
				.map((s) => s.date)
		]);
		expect((await h.type()).repeatFrom).toBe(third.date);
	});

	it('is what the Monday job opens on new Sundays', async () => {
		const h = await evening('monthly:1');
		await runHousekeeping(h.db, new Date('2027-01-04T14:00:00Z'));
		const later = h.db.raw
			.prepare(
				`SELECT service_id, date FROM av_sundays WHERE special = 0 AND date >= '2028-01-01'
				 ORDER BY date`
			)
			.all() as { service_id: string; date: string }[];
		expect(later.length).toBeGreaterThan(50);
		const withIt = later.filter((s) =>
			servicesOn(seats(h.db, s.service_id), s.date).includes(h.key)
		);
		expect(withIt.every((s) => Number(s.date.slice(8)) <= 7)).toBe(true);
		expect(withIt).toHaveLength(12);
	});
});
