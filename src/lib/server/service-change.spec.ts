// Making and changing services (docs/REFERENCE.md "Making services", "Changing a service"): several
// dates at once with nobody on them, one date or every later one, and the undo. Placeholder names.
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { catalog, setCatalog } from '#lib/catalog.js';
import type { Action, ActionResult, ServiceChangeAsk, Snapshot } from '#lib/rota-types.js';
import { serviceTime } from '#lib/team.js';
import { runHousekeeping } from './av-housekeeping';
import { loadCatalog } from './catalog';
import { getMeta } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { planChange } from './service-change';
import { callAction } from './sheet';

// The fixture's services stop on 2027-01-17, so the clock is pinned while they are still ahead.
// Hoisted: the dates below are worked out as the file loads. `callAction` reads the same clock.
vi.hoisted(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T17:00:00Z') }));
afterAll(() => {
	vi.useRealTimers();
});

const snap = () => {
	const s = structuredClone(fixture) as Snapshot;
	return s;
};
type Db = ReturnType<typeof memoryD1>;
type Row = { id: string; date: string; note: string; place_id: string };

const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const addDays = (d: string, n: number) =>
	new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const nextSunday = (from: string) =>
	addDays(from, (7 - new Date(`${from}T12:00:00Z`).getUTCDay()) % 7);
const WED = addDays(nextSunday(addDays(TODAY, 14)), 3);

async function hub() {
	const db = memoryD1();
	await seedRota(db, snap());
	await runHousekeeping(db);
	await loadCatalog(db);
	const act = (a: Action) => callAction({ DB: db }, a);
	const change = async (ask: ServiceChangeAsk): Promise<ActionResult> => {
		const plan = await planChange(db, ask);
		if (typeof plan === 'string') return { ok: false, reason: 'invalid', message: plan };
		return act({ action: 'changeService', by: 'Sam', stamp: plan.stamp, ...ask });
	};
	return { db, act, change };
}
const sundays = (db: Db, from = TODAY) =>
	db.raw
		.prepare(
			`SELECT service_id AS id, date, note, place_id FROM av_sundays
			 WHERE special = 0 AND archived_at IS NULL AND date >= ? ORDER BY date`
		)
		.all(from) as Row[];
const named = (db: Db, like: string) =>
	db.raw
		.prepare(
			`SELECT service_id AS id, date, note, place_id FROM av_sundays
			 WHERE note LIKE ? AND archived_at IS NULL ORDER BY date, service_id`
		)
		.all(like) as Row[];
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
const everything = (db: Db) =>
	JSON.stringify(
		['av_sundays', 'assignments', 'service_changes', 'date_changes', 'type_jobs', 'repeats'].map(
			(t) =>
				(db.raw.prepare(`SELECT * FROM ${t}`).all() as Record<string, unknown>[])
					.map(({ version: _v, changed_at: _a, changed_by: _b, ...r }) => JSON.stringify(r))
					.sort()
		)
	);
const timeOn = async (db: Db, date: string) =>
	serviceTime((await getMeta(db))?.setup, 'Contemporary', date);

const dates = (more: Partial<Extract<Action, { action: 'addServiceDates' }>> = {}): Action => ({
	action: 'addServiceDates',
	by: 'Sam',
	name: 'Prayer evening',
	type: 'cont',
	times: '7:00 pm',
	counts: { sound: 1, pro: 0 },
	dates: [WED, addDays(WED, 7), addDays(WED, 14)],
	...more
});
const ask = (more: Partial<ServiceChangeAsk>): ServiceChangeAsk => ({
	date: '',
	type: '',
	id: '',
	scope: 'date',
	...more
});

afterEach(() => setCatalog(null));

describe('a service on several dates', () => {
	it('opens its jobs on each date with nobody on them, and says which rows it made', async () => {
		const h = await hub();
		const r = await h.act(dates());
		expect(r).toMatchObject({ ok: true });
		const made = named(h.db, 'Prayer evening%');
		expect(made.map((m) => m.date)).toEqual([WED, addDays(WED, 7), addDays(WED, 14)]);
		expect((r as { ids: string[] }).ids).toEqual(made.map((m) => m.id));
		for (const m of made) {
			const s = seats(h.db, m.id);
			expect(s.contSound).toBe('');
			expect(Object.values(s).filter((p) => p && p !== '—')).toEqual([]);
		}
	});

	it('asks and tells nobody', async () => {
		const h = await hub();
		const tables = (
			h.db.raw.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as {
				name: string;
			}[]
		)
			.map((t) => t.name)
			.filter((t) => /mail|push|notice|request|nudge|send|alert|chat|message/.test(t));
		const count = () =>
			tables.map(
				(t) => (h.db.raw.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n
			);
		const before = count();
		expect(tables.length).toBeGreaterThan(3);
		await h.act(dates());
		expect(count()).toEqual(before);
	});

	it('leaves a date that already has it alone, and refuses when every date does', async () => {
		const h = await hub();
		await h.act(dates({ dates: [WED] }));
		expect(await h.act(dates())).toMatchObject({ ok: true });
		expect(named(h.db, 'Prayer evening%')).toHaveLength(3);
		expect(await h.act(dates())).toMatchObject({ ok: false, reason: 'invalid' });
	});

	it('refuses a past date, a Sunday with no time, and nothing to do', async () => {
		const h = await hub();
		for (const bad of [
			{ dates: [] },
			{ dates: [addDays(TODAY, -1)] },
			{ dates: ['2026-02-31'] },
			{ times: '', dates: [nextSunday(WED)] },
			{ name: 'One, two' },
			{ counts: { sound: 0, pro: 0 } }
		])
			expect(await h.act(dates(bad))).toMatchObject({ ok: false, reason: 'invalid' });
		expect(named(h.db, 'Prayer evening%')).toHaveLength(0);
	});
});

describe('just this date, or from now on, for a Sunday service', () => {
	it('changes one date only', async () => {
		const h = await hub();
		const [, b, c] = sundays(h.db, addDays(TODAY, 7));
		const was = await timeOn(h.db, c.date);
		expect(
			await h.change(ask({ date: b.date, type: 'cont', time: '15:00', counts: { sound: 2 } }))
		).toMatchObject({ ok: true });
		expect(await timeOn(h.db, b.date)).toBe('15:00');
		expect(await timeOn(h.db, c.date)).toBe(was);
		expect(seats(h.db, b.id)['cont:sound:2']).toBe('');
		expect(seats(h.db, c.id)['cont:sound:2']).toBeUndefined();
	});

	it('from now on starts at that date, and keeps a date changed by hand, saying so', async () => {
		const h = await hub();
		const [a, b, c, d] = sundays(h.db, addDays(TODAY, 7));
		const was = await timeOn(h.db, a.date);
		await h.change(ask({ date: c.date, type: 'cont', time: '16:00' }));
		const later = ask({ date: b.date, type: 'cont', scope: 'later', time: '15:00' });
		const plan = await planChange(h.db, later);
		if (typeof plan === 'string') throw new Error(plan);
		expect(plan.dates.some((x) => x.date < b.date)).toBe(false);
		expect(plan.dates.find((x) => x.date === c.date)).toMatchObject({
			changes: [],
			keeps: ['starts 4:00 pm']
		});
		expect(await h.change(later)).toMatchObject({ ok: true });
		expect(await timeOn(h.db, a.date)).toBe(was);
		expect(await timeOn(h.db, b.date)).toBe('15:00');
		expect(await timeOn(h.db, c.date)).toBe('16:00');
		expect(await timeOn(h.db, d.date)).toBe('15:00');
		// Told to, it takes that date as well.
		await h.change({ ...later, time: '17:00', includeChanged: true });
		expect(await timeOn(h.db, c.date)).toBe('17:00');
	});

	it('never takes anyone off, and names who stays before it is saved', async () => {
		const h = await hub();
		const [, b, c] = sundays(h.db, addDays(TODAY, 7));
		put(h.db, b.id, 'contSound', '');
		put(h.db, c.id, 'contSound', 'Sam');
		const none = ask({ date: b.date, type: 'cont', scope: 'later', counts: { sound: 0 } });
		const plan = await planChange(h.db, none);
		if (typeof plan === 'string') throw new Error(plan);
		expect(plan.dates.find((x) => x.date === c.date)!.stays).toEqual(['Sam']);
		expect(await h.change(none)).toMatchObject({ ok: true });
		expect(seats(h.db, c.id).contSound).toBe('Sam');
		expect(seats(h.db, b.id).contSound).toBe('—');
	});

	it('saves nothing when the dates moved on after they were shown', async () => {
		const h = await hub();
		const [, b, c] = sundays(h.db, addDays(TODAY, 7));
		const later = ask({ date: b.date, type: 'cont', scope: 'later', time: '15:00' });
		const plan = await planChange(h.db, later);
		if (typeof plan === 'string') throw new Error(plan);
		await h.change(ask({ date: c.date, type: 'cont', time: '16:00' }));
		const before = everything(h.db);
		expect(
			await h.act({ action: 'changeService', by: 'Sam', stamp: plan.stamp, ...later })
		).toMatchObject({ ok: false, reason: 'stale' });
		expect(everything(h.db)).toBe(before);
	});

	it('refuses a past date', async () => {
		const h = await hub();
		expect(
			await h.change(ask({ date: addDays(nextSunday(TODAY), -7), type: 'cont', time: '15:00' }))
		).toMatchObject({ ok: false });
	});

	it('undo puts every date back', async () => {
		const h = await hub();
		const [, b, c] = sundays(h.db, addDays(TODAY, 7));
		await h.change(ask({ date: c.date, type: 'cont', time: '16:00', counts: { sound: 2 } }));
		const before = everything(h.db);
		const r = await h.change(
			ask({
				date: b.date,
				type: 'cont',
				scope: 'later',
				time: '15:00',
				place: 'main',
				counts: { sound: 3 },
				includeChanged: true
			})
		);
		expect(r).toMatchObject({ ok: true });
		expect(everything(h.db)).not.toBe(before);
		const undo = {
			action: 'undoServiceChange',
			by: 'Sam',
			id: (r as { undo: number }).undo
		} as const;
		expect(await h.act(undo)).toMatchObject({ ok: true, message: 'Undone.' });
		expect(await timeOn(h.db, c.date)).toBe('16:00');
		const left = (id: string) =>
			Object.entries(seats(h.db, id))
				.filter(([s, p]) => s.startsWith('cont') && s.includes('ound') && p !== '—')
				.map(([s]) => s)
				.sort();
		expect(left(b.id)).toEqual(['contSound']);
		expect(left(c.id)).toEqual(['cont:sound:2', 'contSound']);
		expect(catalog().typeJobs.find((x) => x.type === 'cont' && x.job === 'sound')!.need).toBe(1);
		expect(await h.act(undo)).toMatchObject({ ok: false });
	});

	it('undo keeps whoever has been put on since, and refuses after a newer change', async () => {
		const h = await hub();
		const [, b] = sundays(h.db, addDays(TODAY, 7));
		const r = await h.change(ask({ date: b.date, type: 'cont', counts: { sound: 2 } }));
		put(h.db, b.id, 'cont:sound:2', 'Pat');
		const undone = await h.act({
			action: 'undoServiceChange',
			by: 'Sam',
			id: (r as { undo: number }).undo
		});
		expect(undone).toMatchObject({ ok: true });
		expect((undone as { message: string }).message).toContain('someone on it');
		expect(seats(h.db, b.id)['cont:sound:2']).toBe('Pat');
		const t1 = await h.change(ask({ date: b.date, type: 'cont', time: '15:00' }));
		await h.change(ask({ date: b.date, type: 'cont', time: '16:00' }));
		expect(
			await h.act({ action: 'undoServiceChange', by: 'Sam', id: (t1 as { undo: number }).undo })
		).toMatchObject({ ok: false, reason: 'invalid' });
		expect(await timeOn(h.db, b.date)).toBe('16:00');
	});
});

describe('a special service', () => {
	const weekly = (more = {}): Action => ({
		action: 'addRepeat',
		by: 'Sam',
		name: 'Prayer evening',
		type: 'cont',
		times: '7:00 pm',
		counts: { sound: 1, pro: 0 },
		rule: 'weekly',
		from: WED,
		until: addDays(WED, 28),
		...more
	});

	it('changes one date of a repeat, then every later one but that', async () => {
		const h = await hub();
		await h.act(weekly());
		const [a, b, c, d] = named(h.db, 'Prayer evening%');
		expect(
			await h.change(ask({ date: c.date, id: c.id, time: '18:00', placeOther: 'The hall' }))
		).toMatchObject({ ok: true });
		const later = ask({
			date: b.date,
			id: b.id,
			scope: 'later',
			time: '19:30',
			counts: { sound: 2 }
		});
		const plan = await planChange(h.db, later);
		if (typeof plan === 'string') throw new Error(plan);
		expect(plan.dates.find((x) => x.id === c.id)!.keeps).toEqual(['starts 6:00 pm']);
		const before = everything(h.db);
		const r = await h.change(later);
		expect(r).toMatchObject({ ok: true });
		expect(named(h.db, 'Prayer evening%').map((x) => x.note.split(', ')[1])).toEqual([
			'7:00 pm',
			'7:30 pm',
			'6:00 pm',
			'7:30 pm',
			'7:30 pm'
		]);
		expect(seats(h.db, a.id)['cont:sound:2']).toBeUndefined();
		expect(seats(h.db, d.id)['cont:sound:2']).toBe('');
		// The hub makes the repeat's next dates with the new time, and never a second one.
		await runHousekeeping(h.db);
		expect(named(h.db, 'Prayer evening%')).toHaveLength(5);
		await h.act({ action: 'undoServiceChange', by: 'Sam', id: (r as { undo: number }).undo });
		expect(JSON.parse(everything(h.db))[0]).toEqual(JSON.parse(before)[0]);
		expect(JSON.parse(everything(h.db))[5]).toEqual(JSON.parse(before)[5]);
	});

	it('is one date only when it does not repeat, and never takes another service’s words', async () => {
		const h = await hub();
		await h.act(dates({ dates: [WED], times: '5:00 pm, 7:00 pm' }));
		const [five] = named(h.db, 'Prayer evening, 5%');
		expect(
			await h.change(ask({ date: WED, id: five.id, scope: 'later', time: '18:00' }))
		).toMatchObject({ ok: false });
		expect(await h.change(ask({ date: WED, id: five.id, time: '19:00' }))).toMatchObject({
			ok: false
		});
		expect(await h.change(ask({ date: WED, id: five.id, time: '18:00' }))).toMatchObject({
			ok: true
		});
	});
});

describe('templates', () => {
	const template: Action = {
		action: 'saveServiceTemplate',
		by: 'Sam',
		name: 'Carols',
		type: 'cont',
		times: '7:00 pm',
		counts: { sound: 2, pro: 1 },
		items: [
			{
				id: 'abc12345',
				title: 'Welcome',
				kind: 'talk',
				who: 'Sam',
				section: 'Gathering',
				length: 60,
				setlistId: 4
			}
		]
	};
	it('keeps the numbers and the order, never a name', async () => {
		const h = await hub();
		expect(await h.act(template)).toMatchObject({ ok: true });
		const row = h.db.raw.prepare(`SELECT * FROM service_templates`).get() as Record<string, string>;
		expect(JSON.parse(row.counts)).toEqual({ sound: 2, pro: 1 });
		expect(JSON.parse(row.items)).toMatchObject([{ title: 'Welcome', who: '' }]);
		expect(row.items).not.toContain('Sam');
		expect(await h.act(template)).toMatchObject({ ok: false, reason: 'invalid' });
	});
	it('comes off the list without being deleted, and its name is free again', async () => {
		const h = await hub();
		await h.act(template);
		const { id } = h.db.raw.prepare(`SELECT id FROM service_templates`).get() as { id: string };
		expect(
			await h.act({ action: 'retireServiceTemplate', by: 'Sam', id, retired: true })
		).toMatchObject({ ok: true });
		expect(await h.act(template)).toMatchObject({ ok: true });
	});
});
