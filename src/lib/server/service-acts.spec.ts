// A service's title, "Clear this service" and "Delete this service" (docs/REFERENCE.md "Title, clear
// and delete"), over the real migrations: one of a Sunday's two services goes and comes back with its
// people while the other is never touched, nobody is told, and nothing is lost. Placeholder names.
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { catalog, serviceName, setCatalog } from '#lib/catalog.js';
import type { Action, ActionResult, Service, Snapshot } from '#lib/rota-types.js';
import { quietBefore } from '#lib/service-acts.js';
import { servicesOn } from '#lib/slots.js';
import { runHousekeeping } from './av-housekeeping';
import { ensureBandServices } from './band-rota';
import { loadCatalog } from './catalog';
import { getService, servicesInRange } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { actData, findService } from './service-acts-read';
import { startServiceOrder } from './service-orders';
import { callAction } from './sheet';
import { refreshMirror } from './sync';

type Db = ReturnType<typeof memoryD1>;
// A fixed day: which Sunday is "well ahead" moved with the calendar, onto one where the fixture has
// people away, and then past the fixture's last date. The clock still runs: the mirror's refresh
// looks at how long ago the last one was.
const RealDate = Date;
const shift = RealDate.parse('2026-12-19T17:00:00.000Z') - RealDate.now();
vi.stubGlobal(
	'Date',
	class extends RealDate {
		constructor(...a: [] | [string | number | Date]) {
			super(a.length ? a[0] : RealDate.now() + shift);
		}
		static override now() {
			return RealDate.now() + shift;
		}
	}
);
afterAll(() => void vi.unstubAllGlobals());

const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const addDays = (d: string, n: number) =>
	new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

async function hub() {
	const db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	await runHousekeeping(db);
	await loadCatalog(db);
	// `callAction` reads the clock itself, so the Sunday is well ahead of it.
	const { id, date } = db.raw
		.prepare(
			`SELECT service_id AS id, date FROM av_sundays WHERE special = 0 AND archived_at IS NULL
			 AND date > ? ORDER BY date LIMIT 1`
		)
		.get(addDays(TODAY, 14)) as { id: string; date: string };
	const put = (slot: string, person: string, at = '2026-11-01T10:00:00.000Z') =>
		db.raw
			.prepare(
				`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
				 VALUES (?1, ?2, ?3, ?4, 'Pat') ON CONFLICT (service_id, slot) DO UPDATE SET
				   person = excluded.person, changed_at = excluded.changed_at`
			)
			.run(id, slot, person, at);
	put('tradSound', 'Sam');
	put('tradCamera', 'Alex');
	put('contSound', 'Jordan');
	put('photo', 'Casey');
	const sync = async () => {
		await refreshMirror({ DB: db } as never, { who: 'test' });
		return getService(db, id);
	};
	await refreshMirror({ DB: db } as never, { who: 'test', force: true });
	db.raw.prepare(`DELETE FROM notifications`).run();
	const act = async (a: Action): Promise<ActionResult & { undo?: number; message?: string }> => {
		const r = await callAction({ DB: db }, a);
		await sync();
		return r;
	};
	const stamp = async (key: string) => (await findService(db, key, new Date()))?.stamp ?? 'gone';
	const del = async (key: string) =>
		act({ action: 'deleteService', by: 'Pat', key, stamp: await stamp(key) });
	const clear = async (key: string, parts: string[], teams = ['av', 'creative', 'band']) =>
		act({
			action: 'clearService',
			by: 'Pat',
			key,
			parts,
			teams,
			order: true,
			stamp: await stamp(key)
		});
	const undo = (n: number | undefined) => act({ action: 'undoServiceAct', by: 'Pat', id: n ?? 0 });
	return {
		db,
		id,
		date,
		put,
		sync,
		act,
		del,
		clear,
		undo,
		trad: `${id}|Traditional`,
		cont: `${id}|Contemporary`
	};
}
const seats = (db: Db, id: string) =>
	db.raw
		.prepare(
			`SELECT slot, person, changed_at, changed_by FROM assignments WHERE service_id = ? ORDER BY slot`
		)
		.all(id);
const count = (db: Db, sql: string, ...args: string[]) =>
	(db.raw.prepare(sql).get(...args) as { n: number }).n;
const told = (db: Db) => count(db, `SELECT count(*) AS n FROM notifications`);
const slot = (s: Service | null | undefined, k: string) => (s?.slots as Record<string, string>)[k];

afterEach(() => setCatalog(null));

describe('deleting one of a Sunday’s two services', () => {
	it('takes it off the rota, leaves the other alone, and tells nobody', async () => {
		const h = await hub();
		const before = seats(h.db, h.id);
		const r = await h.del(h.trad);
		expect(r).toMatchObject({ ok: true, message: 'Traditional is deleted. Nobody has been told.' });
		const s = await h.sync();
		expect(servicesOn(s!.slots, h.date)).toEqual(['Contemporary']);
		expect(slot(s, 'tradSound')).toBe('—');
		expect(slot(s, 'contSound')).toBe('Jordan');
		expect(slot(s, 'photo')).toBe('Casey');
		// What is stored is as it was: that is what Undo needs.
		expect(seats(h.db, h.id)).toEqual(before);
		expect(told(h.db)).toBe(0);
		// Another Sunday still has both.
		const next = (await servicesInRange(h.db, addDays(h.date, 1), addDays(h.date, 13))).find(
			(x) => !x.special
		)!;
		expect(servicesOn(next.slots, next.date)).toHaveLength(2);
	});

	it('brings it back with the same people, and tells nobody', async () => {
		const h = await hub();
		const before = seats(h.db, h.id);
		const was = await h.sync();
		const r = await h.del(h.trad);
		expect(await h.undo(r.undo)).toMatchObject({
			ok: true,
			message: 'Traditional is back, as it was.'
		});
		const s = await h.sync();
		expect(s!.slots).toEqual(was!.slots);
		expect(seats(h.db, h.id)).toEqual(before);
		expect(told(h.db)).toBe(0);
		expect(await h.undo(r.undo)).toMatchObject({ ok: false });
	});

	it('does not come back by itself', async () => {
		const h = await hub();
		await h.del(h.trad);
		await runHousekeeping(h.db);
		await ensureBandServices(h.db, h.date, h.date, 'system');
		await loadCatalog(h.db);
		const s = await h.sync();
		expect(servicesOn(s!.slots, h.date)).toEqual(['Contemporary']);
		expect(
			count(
				h.db,
				`SELECT count(*) AS n FROM band_services WHERE archived_at IS NULL AND service_key = ?`,
				`${h.id}:trad`
			)
		).toBe(0);
		expect(
			count(
				h.db,
				`SELECT count(*) AS n FROM band_services WHERE archived_at IS NULL AND service_key = ?`,
				`${h.id}:cont`
			)
		).toBe(1);
	});

	it('takes the whole Sunday off when both are deleted, and back one at a time', async () => {
		const h = await hub();
		const a = await h.del(h.trad);
		const b = await h.del(h.cont);
		expect(b).toMatchObject({ ok: true });
		expect(await h.sync()).toBeNull();
		await runHousekeeping(h.db);
		expect(await h.sync()).toBeNull();
		const left = (await actData(h.db, rolesOf('admin'), h.date, false)).deleted;
		expect(left.map((d) => d.name)).toEqual(['Traditional', 'Contemporary']);
		await h.undo(b.undo);
		const s = await h.sync();
		expect(servicesOn(s!.slots, h.date)).toEqual(['Contemporary']);
		expect(slot(s, 'contSound')).toBe('Jordan');
		await h.undo(a.undo);
		expect(slot(await h.sync(), 'tradSound')).toBe('Sam');
		expect(told(h.db)).toBe(0);
	});

	it('counts the whole day’s people with the only service left, never with one of two', async () => {
		const h = await hub();
		h.db.raw.prepare(`UPDATE av_sundays SET standby = 'Jamie' WHERE service_id = ?`).run(h.id);
		await refreshMirror({ DB: h.db } as never, { who: 'test', force: true });
		h.db.raw.prepare(`DELETE FROM notifications`).run();
		const who = async (key: string) =>
			(await findService(h.db, key, new Date()))!.seats.map((s) => s.person);
		expect(await who(h.cont)).not.toEqual(expect.arrayContaining(['Casey']));
		await h.del(h.trad);
		expect(await who(h.cont)).toEqual(expect.arrayContaining(['Casey', 'Jamie', 'Jordan']));
		const r = await h.clear(h.cont, ['people']);
		const s = await h.sync();
		expect([slot(s, 'photo'), s!.standby]).toEqual(['', '']);
		await h.undo(r.undo);
		const back = await h.sync();
		expect([slot(back, 'photo'), back!.standby, slot(back, 'contSound')]).toEqual([
			'Casey',
			'Jamie',
			'Jordan'
		]);
		console.log(h.db.raw.prepare('SELECT * FROM notifications').all());
		expect(told(h.db)).toBe(0);
	});

	it('closes its open asks, offers and swaps, and never the other service’s', async () => {
		const h = await hub();
		const ask = (id: string, k: string) =>
			h.db.raw
				.prepare(
					`INSERT INTO slot_requests (id, service_id, slot, asked, asked_by, asked_at, expires_at, status)
					 VALUES (?, ?, ?, 'Jamie', 'Pat', ?, ?, 'open')`
				)
				.run(id, h.id, k, new Date().toISOString(), addDays(TODAY, 30));
		ask('r1', 'tradPro');
		ask('r2', 'contPro');
		const swap = (id: string, k: string) =>
			h.db.raw
				.prepare(
					`INSERT INTO swaps (id, person, service_id, slot, status, created_at, expires_at)
					 VALUES (?, 'Sam', ?, ?, 'open', ?, ?)`
				)
				.run(id, h.id, k, new Date().toISOString(), addDays(TODAY, 30));
		swap('s1', 'tradSound');
		swap('s2', 'contSound');
		const r = await h.del(h.trad);
		const status = (t: string, id: string) =>
			(h.db.raw.prepare(`SELECT status FROM ${t} WHERE id = ?`).get(id) as { status: string })
				.status;
		expect([status('slot_requests', 'r1'), status('slot_requests', 'r2')]).toEqual([
			'withdrawn',
			'open'
		]);
		expect([status('swaps', 's1'), status('swaps', 's2')]).toEqual(['withdrawn', 'open']);
		const back = await h.undo(r.undo);
		expect(back.message).toContain('One ask was closed and is not sent again.');
		expect(status('slot_requests', 'r1')).toBe('withdrawn');
	});

	it('takes its band with it and brings the same people back, with their answers', async () => {
		const h = await hub();
		await ensureBandServices(h.db, h.date, h.date, 'system');
		const at = '2026-11-01T10:00:00.000Z';
		const place = h.db.raw.prepare(
			`SELECT id, position_id FROM band_slots WHERE service_key = ? AND archived_at IS NULL LIMIT 1`
		);
		const seat = (key: string) => {
			const made = place.get(key) as { id: number; position_id: string } | undefined;
			if (!made) throw new Error(`no band place for ${key}`);
			h.db.raw.prepare(`UPDATE band_slots SET person = 'Robin' WHERE id = ?`).run(made.id);
			h.db.raw
				.prepare(
					`INSERT INTO band_confirmations (service_key, rota, position_id, confirmed_at)
					 VALUES (?, 'Robin', ?, ?)`
				)
				.run(key, made.position_id, at);
		};
		seat(`${h.id}:cont`);
		const read = () =>
			h.db.raw
				.prepare(
					`SELECT s.service_key, s.person, b.archived_at, c.archived_at AS answer FROM band_slots s
					 JOIN band_services b ON b.service_key = s.service_key
					 JOIN band_confirmations c ON c.service_key = s.service_key AND c.rota = s.person
					 WHERE s.person = 'Robin'`
				)
				.all();
		const before = read();
		const r = await h.del(h.cont);
		expect((read()[0] as { archived_at: string | null }).archived_at).toBeTruthy();
		await h.undo(r.undo);
		expect(read()).toEqual(before);
	});

	it('refuses when the service has changed since it was looked at', async () => {
		const h = await hub();
		const s = await findService(h.db, h.trad, new Date());
		h.put('tradCamera', 'Jamie');
		expect(
			await h.act({ action: 'deleteService', by: 'Pat', key: h.trad, stamp: s!.stamp })
		).toMatchObject({ ok: false, reason: 'stale' });
		expect(servicesOn((await h.sync())!.slots, h.date)).toHaveLength(2);
	});

	it('takes no new seat or name while it is deleted', async () => {
		const h = await hub();
		await h.del(h.trad);
		expect(
			await h.act({
				action: 'setCell',
				by: 'Pat',
				id: h.id,
				field: 'tradSound',
				value: 'Alex',
				expected: 'Sam'
			} as unknown as Action)
		).toMatchObject({ ok: false });
		expect(
			await h.act({ action: 'addSeat', by: 'Pat', id: h.id, part: 'trad', job: 'sound' })
		).toMatchObject({ ok: false });
	});
});

describe('a past or running service', () => {
	it('is never cleared or deleted', async () => {
		const h = await hub();
		const after = new Date(`${addDays(h.date, 1)}T15:00:00Z`);
		expect((await findService(h.db, h.trad, after))!.blocked).toMatch(/is over/);
		const during = new Date(`${h.date}T23:30:00Z`);
		expect((await findService(h.db, h.trad, during))!.blocked).toMatch(/has started/);
		const early = new Date(`${h.date}T10:00:00Z`);
		expect((await findService(h.db, h.trad, early))!.blocked).toBe('');
		h.db.raw
			.prepare(
				`INSERT INTO live_runs (id, date, service, state, order_json, current, started_by, started_at,
				   caller, caller_seen_at, ends_at) VALUES ('l', ?, 'Traditional', 'live', '[]', 0, 'Pat', 'x', 'Pat', 'x', 'x')`
			)
			.run(h.date);
		expect((await findService(h.db, h.trad, early))!.blocked).toMatch(/live now/);
		expect((await findService(h.db, h.cont, early))!.blocked).toBe('');
		expect(await h.del(h.trad)).toMatchObject({ ok: false, reason: 'invalid' });
	});
});

describe('a special service', () => {
	const made = async () => {
		const h = await hub();
		const WED = addDays(h.date, 3);
		const r = await h.act({
			action: 'addServiceDates',
			by: 'Pat',
			name: 'Prayer evening',
			type: 'cont',
			times: '7:00 pm',
			counts: { sound: 1 },
			dates: [WED]
		});
		const id = (r as { ids: string[] }).ids[0];
		const place = (
			h.db.raw
				.prepare(`SELECT slot FROM assignments WHERE service_id = ? AND person = ''`)
				.get(id) as {
				slot: string;
			}
		).slot;
		h.db.raw
			.prepare(`UPDATE assignments SET person = 'Sam' WHERE service_id = ? AND slot = ?`)
			.run(id, place);
		await refreshMirror({ DB: h.db } as never, { who: 'test', force: true });
		h.db.raw.prepare(`DELETE FROM notifications`).run();
		return { h, id, place, key: `${id}|special` };
	};

	it('is deleted with people on it, and comes back with them', async () => {
		const { h, id, place, key } = await made();
		const r = await h.del(key);
		expect(r).toMatchObject({ ok: true });
		expect(await getService(h.db, id)).toBeNull();
		await h.undo(r.undo);
		expect(slot(await getService(h.db, id), place)).toBe('Sam');
		expect(told(h.db)).toBe(0);
	});

	it('is called by its title, and its own words are kept', async () => {
		const { h, id, key } = await made();
		const r = await h.act({
			action: 'setServiceTitle',
			by: 'Pat',
			key,
			title: 'Night of prayer',
			was: ''
		});
		expect((await getService(h.db, id))!.note).toBe('Night of prayer, 7:00 pm');
		expect(
			h.db.raw.prepare(`SELECT note FROM av_sundays WHERE service_id = ?`).get(id)
		).toMatchObject({ note: 'Prayer evening, 7:00 pm' });
		await h.undo(r.undo);
		expect((await getService(h.db, id))!.note).toBe('Prayer evening, 7:00 pm');
	});
});

describe('a title', () => {
	it('is for one service on one date', async () => {
		const h = await hub();
		const set = (title: string, was = '') =>
			h.act({ action: 'setServiceTitle', by: 'Pat', key: h.trad, title, was });
		expect(await set('Lessons, and Carols')).toMatchObject({ ok: false });
		const r = await set('Lessons and Carols');
		expect(serviceName('Traditional', h.date)).toBe('Traditional: Lessons and Carols');
		expect(serviceName('Contemporary', h.date)).toBe('Contemporary');
		expect(serviceName('Traditional', addDays(h.date, 7))).toBe('Traditional');
		expect(await set('Something else', '')).toMatchObject({ ok: false, reason: 'stale' });
		await h.undo(r.undo);
		expect(serviceName('Traditional', h.date)).toBe('Traditional');
		expect(catalog().dated ?? []).toEqual([]);
	});
});

describe('clearing', () => {
	it('opens the places of the teams picked, only at that service, and Undo fills them again', async () => {
		const h = await hub();
		const before = seats(h.db, h.id);
		const r = await h.clear(h.trad, ['people'], ['av']);
		expect(r).toMatchObject({ ok: true, message: 'Cleared. Nobody has been told.' });
		const s = await h.sync();
		expect([slot(s, 'tradSound'), slot(s, 'contSound'), slot(s, 'photo')]).toEqual([
			'',
			'Jordan',
			'Casey'
		]);
		expect(told(h.db)).toBe(0);
		expect(await h.undo(r.undo)).toMatchObject({ ok: true, message: 'Undone.' });
		expect(seats(h.db, h.id)).toEqual(before);
		expect(told(h.db)).toBe(0);
	});

	it('never puts anyone back over somebody else, or on a day they are away', async () => {
		const h = await hub();
		const r = await h.clear(h.trad, ['people']);
		h.put('tradSound', 'Jamie');
		h.db.raw.prepare(`UPDATE av_sundays SET away = 'Alex' WHERE service_id = ?`).run(h.id);
		const u = await h.undo(r.undo);
		expect(u.message).toContain('places were not filled again');
		const s = await h.sync();
		expect([slot(s, 'tradSound'), slot(s, 'tradCamera')]).toEqual(['Jamie', '']);
	});

	it('puts an order away and brings it back as people saw it', async () => {
		const h = await hub();
		const order = { serviceId: h.id, service: 'Traditional' };
		const made = await startServiceOrder(h.db, {
			...order,
			items: [{ id: 'a', section: 'Service', kind: 'talk', title: 'Welcome' }],
			source: 'usual',
			by: 'Pat'
		} as never);
		expect(made.ok).toBe(true);
		h.db.raw.prepare(`UPDATE service_orders SET shared_items = items, shared_at = 'x'`).run();
		const live = () =>
			count(
				h.db,
				`SELECT count(*) AS n FROM service_orders WHERE archived_at IS NULL AND shared_items IS NOT NULL`
			);
		const r = await h.clear(h.trad, ['order']);
		expect(r).toMatchObject({ ok: true, message: 'Cleared.' });
		expect(live()).toBe(0);
		await h.undo(r.undo);
		expect(live()).toBe(1);
		expect(
			count(
				h.db,
				`SELECT count(*) AS n FROM service_order_history WHERE kind IN ('archive', 'restore')`
			)
		).toBe(2);
	});

	it('takes off the times set for that date, and puts them back', async () => {
		const h = await hub();
		h.db.raw
			.prepare(`INSERT INTO date_changes VALUES (?, 'trad', 'time', '9:30', 'x', 'Pat')`)
			.run(h.date);
		await loadCatalog(h.db);
		const r = await h.clear(h.trad, ['times']);
		expect(catalog().dated ?? []).toEqual([]);
		await h.undo(r.undo);
		expect(catalog().dated).toMatchObject([{ type: 'trad', field: 'time', value: '9:30' }]);
	});

	it('says so when there is nothing to clear', async () => {
		const h = await hub();
		expect(await h.clear(h.trad, ['order'])).toMatchObject({ ok: false, reason: 'invalid' });
		expect(await h.clear(h.trad, [])).toMatchObject({ ok: false, reason: 'invalid' });
	});
});

describe('what the panels are given', () => {
	it('names only the people of the teams a leader leads', async () => {
		const h = await hub();
		const worship = rolesOf('volunteer', [], ['worship:member', 'worship:lead']) as AnyRole[];
		const see = async (roles: AnyRole[]) =>
			(await actData(h.db, roles, h.date, false)).services.find((s) => s.key === h.trad)!.teams;
		const av = (await see(rolesOf('coordinator')))[0];
		expect(av).toMatchObject({ team: 'av', mine: true });
		expect(av.people).toContain('Sam');
		const other = (await see(worship))[0];
		expect(other).toMatchObject({ team: 'av', mine: false, people: [], count: av.count });
	});
});

describe('quietBefore', () => {
	const row = (slots: Record<string, string>) =>
		({ id: 'a', date: '2027-01-03', special: false, standby: '', learning: '', slots }) as never;
	it('hides only exactly what was cleared', () => {
		const out = quietBefore(
			[row({ tradSound: 'Sam', contSound: 'Jordan' })],
			[row({ tradSound: '', contSound: '' })],
			[{ kind: 'clear', serviceId: 'a', undone: false, seats: [['tradSound', 'Sam']] }]
		);
		expect(out[0].slots).toEqual({ tradSound: '', contSound: 'Jordan' });
	});
});
