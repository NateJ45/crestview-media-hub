// The places open on each row of the Services list (open-places.ts): the number is the one the
// service page itself shows, for every team on it, before and after the band's places are made, and
// the list costs the same reads however many Sundays it holds. For a leader, the jobs those places
// are: their own teams' only, each one a place the fill panel finds. Over the real migrations.
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { rolesOf } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { seatsNamed, type OpenLine } from '#lib/open-jobs.js';
import type { Service, Snapshot } from '#lib/rota-types.js';
import { openWords } from '#lib/service-page.js';
import { memoryD1 } from '../d1-sqlite.testutil';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';

const env: Record<string, unknown> = { DB: null, PUBLIC_ORIGIN: 'https://hub.example' };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { addDays, servicesInRange } = await import('../db');
const { leadOn, loadServicePage } = await import('./index');
const { NAMED_DAYS, openOn, openPlacesOn } = await import('./open-places');
const { ensureBandDay } = await import('./people');
const weeks = await import('../../../routes/(team)/my/schedule/+page.server.js');

const TODAY = '2026-11-30';
const SUNDAY = '2026-12-06';
const member = { roles: rolesOf('volunteer'), rota: 'Sam', person: 'Sam', acting: false };
let db: ReturnType<typeof memoryD1>;
let rows: Service[];

/** What the service page itself says of a date, by rota row. */
async function onPage(date: string) {
	const { people } = await loadServicePage(db, member, date, TODAY);
	const out: Record<string, { open: number; total: number }> = {};
	for (const s of people?.services ?? []) {
		const n = (out[s.rowId] ??= { open: 0, total: 0 });
		n.open += s.total - s.filled;
		n.total += s.total;
	}
	return out;
}

beforeEach(async () => {
	db = memoryD1();
	env.DB = db;
	await seedRota(db, structuredClone(fixture) as Snapshot);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	rows = (await servicesInRange(db, TODAY, addDays(TODAY, 60))).filter((r) => r.date >= TODAY);
});

describe('places open on the Services list', () => {
	it('counts what the service page counts, on every coming date', async () => {
		const list = await openPlacesOn(db, rows, TODAY);
		const dates = [...new Set(rows.map((r) => r.date.slice(0, 10)))];
		expect(dates.length).toBeGreaterThan(2);
		for (const date of dates)
			for (const [id, n] of Object.entries(await onPage(date))) expect(list[id], date).toEqual(n);
	});

	it('is the same before and after someone opens the date and the band places are made', async () => {
		const before = await openPlacesOn(db, rows, TODAY);
		await ensureBandDay(db, SUNDAY, TODAY, member);
		const made = db.raw.prepare('SELECT COUNT(*) AS c FROM band_slots').get() as { c: number };
		expect(made.c).toBeGreaterThan(0);
		expect(await openPlacesOn(db, rows, TODAY)).toEqual(before);
	});

	it('goes down when a band place is filled and up again when that person says no', async () => {
		await ensureBandDay(db, SUNDAY, TODAY, member);
		const id = rows.find((r) => r.date.startsWith(SUNDAY) && !r.special)!.id;
		const open = async () => (await openPlacesOn(db, rows, TODAY))[id].open;
		const start = await open();
		const slot = db.raw
			.prepare(`SELECT id FROM band_slots WHERE person = '' AND service_key LIKE ?1 LIMIT 1`)
			.get(`${id}%`) as { id: number };
		await db.prepare(`UPDATE band_slots SET person = 'Jordan' WHERE id = ?1`).bind(slot.id).run();
		expect(await open()).toBe(start - 1);
		await db
			.prepare(
				`INSERT INTO band_declines (service_key, rota, position_id, seat, declined_at)
				 SELECT service_key, person, position_id, seat, '2026-11-30' FROM band_slots WHERE id = ?1`
			)
			.bind(slot.id)
			.run();
		expect(await open()).toBe(start);
	});

	it('costs the same reads for one Sunday as for all of them', async () => {
		const reads = async (some: Service[]) => {
			let n = 0;
			const spy = Object.create(db) as typeof db;
			spy.prepare = (q: string) => (n++, db.prepare(q));
			await openPlacesOn(spy, some, TODAY);
			return n;
		};
		expect(await reads(rows)).toBeLessThanOrEqual(await reads(rows.slice(0, 1)));
	});

	it('holds numbers only, never a name', async () => {
		const all = JSON.stringify(Object.values(await openPlacesOn(db, rows, TODAY)));
		expect(all.replace(/"(open|total)"/g, '')).not.toMatch(/[a-z]/i);
	});
});

describe('the jobs a leader may fill from the list', () => {
	const EVERY = ['av', 'creative', 'band'];
	const gaps = async (leads: string[], some = rows) => (await openOn(db, some, TODAY, leads)).gaps;
	const jobs = (lines: OpenLine[] = []) => lines.flatMap((l) => l.jobs);
	const sunday = () => rows.find((r) => r.date.startsWith(SUNDAY) && !r.special)!;
	/** Empties Sound at the Contemporary service on the Sunday, so there is a place to talk about. */
	async function openSound() {
		const { id } = sunday();
		await db.prepare(`UPDATE services SET cont_sound = '' WHERE id = ?1`).bind(id).run();
		rows = (await servicesInRange(db, TODAY, addDays(TODAY, 60))).filter((r) => r.date >= TODAY);
		return id;
	}

	it('names every open place the count counts', async () => {
		const { places, gaps: named } = await openOn(db, rows, TODAY, EVERY);
		const last = addDays(TODAY, NAMED_DAYS);
		for (const r of rows.filter((x) => x.date.slice(0, 10) <= last)) {
			const keys = jobs(named[r.id]).flatMap((j) => j.keys);
			expect(keys.length, r.id).toBe(places[r.id]?.open ?? 0);
			expect(new Set(keys).size).toBe(keys.length);
		}
	});

	it('names places the fill panel finds, band places that were not made yet too', async () => {
		const admin = { ...member, roles: rolesOf('admin') };
		const { id } = sunday();
		const named = jobs((await gaps(EVERY))[id]);
		expect(named.some((j) => j.team === 'band')).toBe(true);
		const made = db.raw.prepare('SELECT COUNT(*) AS c FROM band_slots').get() as { c: number };
		expect(made.c).toBe(0);
		const lead = await leadOn(db, admin, SUNDAY, TODAY);
		for (const j of named) {
			const seats = seatsNamed(lead?.seats, id, j.keys);
			expect(seats.length, `${j.team} ${j.job}`).toBe(j.keys.length);
			for (const s of seats) expect([s.team, s.person]).toEqual([j.team, '']);
		}
	});

	it('says which service, and nothing where the row is one service', async () => {
		const at = Object.values(await gaps(EVERY)).flatMap((l) => l.map((x) => x.at));
		expect(at).toContain('Contemporary');
		const special = rows.find((r) => r.special);
		if (special) for (const l of (await gaps(EVERY))[special.id] ?? []) expect(l.at).toBe('');
	});

	it('gives a leader their own teams only, and nobody else any', async () => {
		await openSound();
		const teams = (g: Record<string, OpenLine[]>) =>
			new Set(Object.values(g).flatMap((l) => jobs(l).map((j) => j.team)));
		expect([...teams(await gaps(['av']))]).toEqual(['av']);
		expect([...teams(await gaps(['band']))]).toEqual(['band']);
		expect(await gaps([])).toEqual({});
	});

	it('counts a leader’s own teams by themselves, beside everyone’s', async () => {
		const id = await openSound();
		const av = await openOn(db, rows, TODAY, ['av']);
		expect(av.own[id].open).toBeGreaterThan(0);
		expect(av.own[id].total).toBeLessThan(av.places[id].total);
		const all = await openOn(db, rows, TODAY, EVERY);
		expect(all.places).toEqual(av.places);
		expect(all.own).toEqual(all.places);
		expect((await openOn(db, rows, TODAY, [])).own).toEqual({});
	});

	it('says who can’t and who was asked, by first name, to that team’s leader only', async () => {
		const id = await openSound();
		await db
			.prepare(
				`INSERT INTO declines (service_id, slot, person, suggested, at)
				 VALUES (?1, 'contSound', 'Riley Example', '', '2026-11-29T10:00:00Z')`
			)
			.bind(id)
			.run();
		const sound = async (leads: string[]) =>
			jobs((await gaps(leads))[id]).find((j) => j.keys.includes('contSound'));
		expect((await sound(['av']))?.no).toBe('Riley');
		expect((await sound(['av']))?.asked).toBeUndefined();
		await db
			.prepare(
				`INSERT INTO slot_requests (id, service_id, slot, asked, asked_by, asked_at, expires_at)
				 VALUES ('q', ?1, 'contSound', 'Casey Example', 'Pat', '2026-11-30T09:00:00Z', '2099-01-01T00:00:00Z')`
			)
			.bind(id)
			.run();
		expect((await sound(['av']))?.asked).toBe('Casey');
		expect(JSON.stringify(await gaps(['creative', 'band']))).not.toMatch(/Riley|Casey|Example/);
	});

	it('says which band member can’t, without their key or surname', async () => {
		await ensureBandDay(db, SUNDAY, TODAY, member);
		const slot = db.raw
			.prepare(`SELECT id FROM band_slots WHERE person = '' AND service_key LIKE ?1 LIMIT 1`)
			.get(`${sunday().id}%`) as { id: number };
		await db
			.prepare(`UPDATE band_slots SET person = 'Jordan Example' WHERE id = ?1`)
			.bind(slot.id)
			.run();
		await db
			.prepare(
				`INSERT INTO band_declines (service_key, rota, position_id, seat, declined_at)
				 SELECT service_key, person, position_id, seat, '2026-11-30' FROM band_slots WHERE id = ?1`
			)
			.bind(slot.id)
			.run();
		const all = await gaps(['band']);
		expect(jobs(all[sunday().id]).some((j) => j.no === 'Jordan')).toBe(true);
		expect(JSON.stringify(all)).not.toMatch(/Example|"cant"/);
		expect(JSON.stringify(await gaps(['av']))).not.toContain('Jordan');
	});

	it('stops naming them eight weeks out, and goes on counting', async () => {
		const far = { ...sunday(), id: 'far', date: addDays(TODAY, NAMED_DAYS + 1) };
		const { places, gaps: named } = await openOn(db, [...rows, far], TODAY, EVERY);
		expect(places.far.total).toBeGreaterThan(0);
		expect(named.far).toBeUndefined();
	});
});

describe('the list page', () => {
	type Got = { places: Record<string, unknown>; gaps: Record<string, unknown> };
	const load = (roles: AnyRole[], actor = false) =>
		(weeks.load as unknown as (e: unknown) => Promise<Got>)({
			locals: {
				user: { id: 'u-1', email: 'x@example.org', name: 'Sam' },
				rota: 'Sam',
				role: 'volunteer',
				roles,
				onRota: true,
				shared: false,
				...(actor ? { actor: { rota: 'Pat' } } : {})
			},
			url: new URL('https://hub.example/my/schedule'),
			depends: () => {},
			setHeaders: () => {}
		});

	it('gives the counts to someone who may open the service page', async () => {
		expect(Object.keys((await load(member.roles)).places).length).toBeGreaterThan(0);
	});

	it('gives none on a child’s hub', async () => {
		const got = await load(rolesOf('admin'), true);
		expect([got.places, got.gaps]).toEqual([{}, {}]);
	});

	it('names the open jobs for a leader, and never for a volunteer', async () => {
		expect((await load(member.roles)).gaps).toEqual({});
		expect(Object.keys((await load(rolesOf('admin'))).gaps).length).toBeGreaterThan(0);
	});
});

describe('openWords', () => {
	it('says how many, and "All filled" only when nothing is open', () => {
		expect(openWords({ open: 4, total: 12 })).toBe('4 places open');
		expect(openWords({ open: 1, total: 12 })).toBe('1 place open');
		expect(openWords({ open: 0, total: 12 })).toBe('All filled');
		expect(openWords({ open: 0, total: 0 })).toBe('');
		expect(openWords(undefined)).toBe('');
	});
});
