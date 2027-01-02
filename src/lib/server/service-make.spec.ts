// The panels behind "Add a service" and "Change this service", and the history of people and times
// (docs/REFERENCE.md "Making services"): who may do what, what a copy brings (never a person), and
// what each leader may read afterwards. Over the real migrations. Placeholder names.
import { afterEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { setCatalog } from '#lib/catalog.js';
import type { Snapshot } from '#lib/rota-types.js';
import type { ServiceItem } from '#lib/service-order.js';
import { dayDate } from '#lib/team.js';
import { runHousekeeping } from './av-housekeeping';
import { loadCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { getServiceOrder, startServiceOrder } from './service-orders';

const env = { DB: null as never, PUBLIC_ORIGIN: 'https://hub.example' } as {
	DB: ReturnType<typeof memoryD1>;
	PUBLIC_ORIGIN: string;
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { serviceMakeActions } = await import('./service-make-actions');
const { makeData } = await import('./service-make');
const { dayHistory, placeLine, seesHistory } = await import('./service-page/history');

const av = rolesOf('coordinator');
const creative = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const worship = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
const admin = rolesOf('admin');
const volunteer = rolesOf('volunteer');

const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const addDays = (d: string, n: number) =>
	new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const SUN = addDays(TODAY, 21 - new Date(`${TODAY}T12:00:00Z`).getUTCDay());
const WED = addDays(SUN, 3);

async function hub() {
	const db = memoryD1();
	env.DB = db;
	await seedRota(db, structuredClone(fixture) as Snapshot);
	await runHousekeeping(db);
	await loadCatalog(db);
	let pulls = 0;
	const actions = serviceMakeActions(() => ({
		env: { DB: db },
		db,
		refresh: async () => void pulls++
	})) as unknown as Record<string, (e: unknown) => Promise<Record<string, unknown>>>;
	const post = async (
		name: string,
		fields: Record<string, string>,
		roles: AnyRole[] = admin,
		who = 'Sam Lee'
	): Promise<any> => {
		const f = new FormData();
		for (const [k, v] of Object.entries(fields)) f.set(k, v);
		const url = new URL('https://hub.example/my/schedule');
		const role = roles.includes('admin')
			? 'admin'
			: roles.includes('coordinator')
				? 'coordinator'
				: 'volunteer';
		const locals = {
			user: { id: 'u1', email: 'sam@example.org', name: who },
			rota: who,
			role,
			roles,
			shared: false,
			onRota: true
		};
		try {
			const r = await actions[name]({
				request: new Request(url, { method: 'POST', body: f }),
				locals,
				url
			});
			return 'status' in r ? { status: r.status, ...(r.data as object) } : { status: 200, ...r };
		} catch (e) {
			return { status: (e as { status?: number }).status ?? 0 };
		}
	};
	return { db, post, pulls: () => pulls };
}
type Db = ReturnType<typeof memoryD1>;
const rowsOn = (db: Db, date: string) =>
	db.raw
		.prepare(
			`SELECT service_id AS id, note FROM av_sundays WHERE date = ? AND archived_at IS NULL
			 ORDER BY service_id`
		)
		.all(date) as { id: string; note: string }[];
const people = (db: Db, id: string) =>
	(
		db.raw
			.prepare(
				`SELECT person FROM assignments WHERE service_id = ? AND person NOT IN ('', '—')
				 ORDER BY slot`
			)
			.all(id) as { person: string }[]
	).map((r) => r.person);
const count = (db: Db, table: string) =>
	(db.raw.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;

const evening = {
	name: 'Prayer evening',
	type: 'cont',
	times: '19:00',
	place: '',
	from: '',
	order: '0',
	need_sound: '1',
	dates: `${WED},${addDays(WED, 7)}`
};

afterEach(() => setCatalog(null));

describe('adding', () => {
	it('puts it on every date with nobody on it, and takes it off again', async () => {
		const h = await hub();
		const r = (await h.post('addDates', evening)) as {
			status: number;
			ids: string[];
			message: string;
		};
		expect(r.status).toBe(200);
		expect(r.ids).toHaveLength(2);
		expect(r.message).toBe(`${evening.name} is on 2 dates. Its places are open.`);
		expect(rowsOn(h.db, WED)[0].note).toBe('Prayer evening, 7:00 pm');
		expect(people(h.db, r.ids[0])).toEqual([]);
		expect(await h.post('addUndo', { ids: r.ids.join(',') })).toMatchObject({ status: 200 });
		expect(rowsOn(h.db, WED)).toEqual([]);
	});

	it('asks nobody and tells nobody', async () => {
		const h = await hub();
		const tables = ['notifications', 'confirmations', 'service_order_sends'].filter((t) =>
			h.db.raw.prepare(`SELECT 1 FROM sqlite_master WHERE name = ?`).get(t)
		);
		expect(tables.length).toBeGreaterThan(0);
		const before = tables.map((t) => count(h.db, t));
		await h.post('addDates', evening);
		expect(tables.map((t) => count(h.db, t))).toEqual(before);
	});

	it('is for leaders who may change the services, and each team sets its own numbers', async () => {
		const h = await hub();
		expect((await h.post('addDates', evening, volunteer)).status).not.toBe(200);
		expect(await h.post('addDates', evening, creative)).toMatchObject({ status: 403 });
		const { need_sound: _s, ...noNumbers } = evening;
		expect(await h.post('addDates', noNumbers, worship)).toMatchObject({ status: 200 });
	});

	it('copies a service without the people on it, and its order as a draft with no names', async () => {
		const h = await hub();
		const made = (await h.post('addDates', { ...evening, dates: WED })) as { ids: string[] };
		const id = made.ids[0];
		h.db.raw
			.prepare(
				`UPDATE assignments SET person = 'Pat Kim' WHERE service_id = ? AND slot = 'contSound'`
			)
			.run(id);
		const items: ServiceItem[] = [
			{
				id: 'a1',
				section: 'gathering',
				title: 'Welcome',
				kind: 'talk',
				who: 'Jordan',
				length: 60,
				notes: {},
				cues: {},
				songId: null,
				songKey: '',
				setlistId: null
			}
		];
		const started = await startServiceOrder(h.db, {
			serviceId: id,
			service: 'special',
			items,
			source: 'usual',
			by: 'Sam Lee'
		});
		expect(started.ok).toBe(true);
		const to = addDays(WED, 14);
		const r = (await h.post('addDates', {
			...evening,
			dates: to,
			from: `${id}|special`,
			order: '1'
		})) as { ids: string[]; message: string };
		expect(r.message).toContain(`is on for ${dayDate(to)}. Its places are open.`);
		expect(r.message).toContain('draft');
		expect(people(h.db, r.ids[0])).toEqual([]);
		const order = await getServiceOrder(h.db, r.ids[0], 'special');
		expect(order?.items.map((i) => [i.title, i.who])).toEqual([['Welcome', '']]);
		expect(JSON.stringify(order)).not.toContain('Jordan');
		// Not shown: nobody has pressed Show.
		const shown = h.db.raw
			.prepare(`SELECT shared_at AS at FROM service_orders WHERE service_id = ?`)
			.get(r.ids[0]) as { at: string | null };
		expect(shown.at ?? '').toBe('');
	});

	it('gives the panel no name of anyone who serves', async () => {
		const h = await hub();
		const all = JSON.stringify(await makeData(h.db, admin, TODAY, SUN));
		const names = (
			h.db.raw
				.prepare(`SELECT DISTINCT person FROM assignments WHERE length(person) > 2`)
				.all() as { person: string }[]
		).map((r) => r.person);
		expect(names.length).toBeGreaterThan(0);
		for (const n of names) expect(all).not.toContain(n);
	});
});

describe('changing', () => {
	const ask = { date: SUN, type: 'cont', id: '', scope: 'later', time: '10:45' };
	it('shows first and writes nothing, saves what was shown, and undoes it', async () => {
		const h = await hub();
		const before = count(h.db, 'service_changes');
		const p = (await h.post('previewChange', ask)) as {
			preview: { stamp: string; dates: { date: string }[] };
		};
		expect(p.preview.dates.every((d) => d.date >= SUN)).toBe(true);
		expect(count(h.db, 'service_changes')).toBe(before);
		expect(await h.post('changeService', { ...ask, stamp: 'old' })).toMatchObject({
			status: 409,
			stale: true
		});
		const r = (await h.post('changeService', { ...ask, stamp: p.preview.stamp })) as {
			undo: number;
		};
		expect(r.undo).toBeGreaterThan(0);
		const times = (await dayHistory(h.db, admin, SUN)).times;
		expect(times).toHaveLength(1);
		expect(times[0]).toMatchObject({ by: 'Sam', undo: r.undo });
		expect(await h.post('undoChange', { id: String(r.undo) })).toMatchObject({ status: 200 });
		const after = (await dayHistory(h.db, admin, SUN)).times;
		expect(after).toHaveLength(1);
		expect(after[0].words).toContain('(undone)');
		expect(after[0].undo).toBeUndefined();
	});

	it("leaves another team's numbers, and their undo, to that team", async () => {
		const h = await hub();
		const numbers = { date: SUN, type: 'cont', id: '', scope: 'date', need_sound: '3' };
		expect(await h.post('previewChange', numbers, creative)).toMatchObject({ status: 403 });
		const p = (await h.post('previewChange', numbers, av)) as { preview: { stamp: string } };
		const r = (await h.post('changeService', { ...numbers, stamp: p.preview.stamp }, av)) as {
			undo: number;
		};
		expect(
			await h.post('undoChange', { id: String(r.undo) }, creative, 'Jordan Fox')
		).toMatchObject({ status: 403 });
		expect(await h.post('undoChange', { id: String(r.undo) }, av)).toMatchObject({ status: 200 });
	});
});

describe('the history of people and times', () => {
	const row = (db: Db, field: string, was: string, is: string, who: string) =>
		db.raw
			.prepare(
				`INSERT INTO av_history (at, who, source, area, row_key, field, old_value, new_value)
				 VALUES (?, ?, 'hub', 'sundays', ?, ?, ?, ?)`
			)
			.run(new Date().toISOString(), who, SUN, field, was, is);

	it('never says someone took themselves off, or said no', () => {
		expect(placeLine('Sound', 'Pat Kim', '', 'Pat Kim')).toEqual({
			words: 'Pat Kim came off Sound',
			by: ''
		});
		expect(placeLine('Sound', 'Pat Kim', '', 'Sam Lee')).toEqual({
			words: 'Pat Kim came off Sound',
			by: 'Sam'
		});
		expect(placeLine('Sound', '', '', 'Sam Lee')).toBeNull();
	});

	it('never reads a day away', async () => {
		const h = await hub();
		row(h.db, 'away', '', 'Pat Kim', 'Pat Kim');
		row(h.db, 'contSound', '', 'Pat Kim', 'Sam Lee');
		const all = await dayHistory(h.db, admin, SUN);
		expect(all.people?.filter((l) => l.words.includes('Pat Kim'))).toHaveLength(1);
	});

	it("gives each team's lines to its own leaders only", async () => {
		const h = await hub();
		row(h.db, 'contSound', '', 'Pat Kim', 'Sam Lee');
		h.db.raw
			.prepare(
				`INSERT INTO service_history (at, who, service_id, team, field, old_value, new_value)
				 VALUES (?, 'Jordan Fox', ?, 'creative', 'photo', '', 'Alex Moss')`
			)
			.run(new Date().toISOString(), SUN);
		const words = async (roles: AnyRole[]) =>
			JSON.stringify((await dayHistory(h.db, roles, SUN)).people);
		expect(await words(av)).toContain('Pat Kim');
		expect(await words(av)).not.toContain('Alex Moss');
		expect(await words(creative)).toContain('Alex Moss');
		expect(await words(creative)).not.toContain('Pat Kim');
		expect(await words(worship)).not.toMatch(/Pat Kim|Alex Moss/);
		expect(await words(admin)).toMatch(/Alex Moss/);
		expect(seesHistory(volunteer)).toBe(false);
		expect(seesHistory(av)).toBe(true);
	});

	it('changes nothing about the orders', async () => {
		const h = await hub();
		const before = [count(h.db, 'service_orders'), count(h.db, 'service_order_history')];
		await dayHistory(h.db, admin, SUN);
		expect([count(h.db, 'service_orders'), count(h.db, 'service_order_history')]).toEqual(before);
	});
});
