// Service types (docs/REFERENCE.md "Service types"): what migration 0221 seeds, who may change a
// type's numbers, and that only new dates read them. Placeholder names only.
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_TYPE_JOBS, needOf, setCatalog } from '#lib/catalog.js';
import { openSeats, slotKeyFor } from '#lib/slots.js';
import { NOT_NEEDED, type Action } from '#lib/rota-types.js';
import type { HkPlan } from '#lib/rota-housekeeping.js';
import { applyHousekeeping, hubAvAction } from './av-rota';
import { hubCatalogAction, readCatalog, readTypeJobs } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { setupActions } from './roster-setup-route';

const NOW = new Date('2026-12-14T15:00:00Z');
type Db = ReturnType<typeof memoryD1>;
const set = (db: Db, counts: Record<string, number>, more: Record<string, unknown> = {}) =>
	hubCatalogAction(
		db,
		{
			action: 'setTypeJobs',
			by: 'Sam',
			type: 'trad',
			team: 'av',
			counts,
			expected: Object.fromEntries(Object.keys(counts).map((k) => [k, 1])),
			...more
		} as Action,
		NOW
	);
const refused = (reason: string) => expect.objectContaining({ ok: false, reason });
const rows = (db: Db, date: string) =>
	db.raw
		.prepare(`SELECT * FROM av_sundays WHERE date = ? ORDER BY service_id`)
		.all(date)
		.map((r) => ({ ...r }) as Record<string, unknown>);
const special = (db: Db, date: string, type?: 'trad' | 'cont') =>
	hubAvAction(
		db,
		{ action: 'addSpecialService', by: 'Sam', date, name: 'Carols', times: '7 pm', type },
		NOW
	);
const sunday = (db: Db, date: string) =>
	applyHousekeeping(
		db,
		{ sundays: [date], specials: [], times: [], leavers: [], training: [] } as unknown as HkPlan,
		NOW
	);

afterEach(() => setCatalog(null));

describe('service types', () => {
	it('seeds the code defaults, with no whole-day job', async () => {
		const got = await readTypeJobs(memoryD1());
		const sort = (list: readonly { type: string; job: string }[]) =>
			[...list].sort((a, b) => `${a.type}${a.job}`.localeCompare(`${b.type}${b.job}`));
		expect(sort(got)).toEqual(sort(DEFAULT_TYPE_JOBS));
		expect(openSeats(got).size).toBe(6);
		expect([...openSeats(got, 'cont')].sort()).toEqual(['contPro', 'contSound']);
		expect(slotKeyFor('cont', 'camera')).toBe('cont:camera:1');
	});

	it('never deletes a row, and keeps history', async () => {
		const db = memoryD1();
		expect(await set(db, { camera: 0, sound: 1 })).toMatchObject({ ok: true });
		const all = await readTypeJobs(db);
		expect(all).toHaveLength(DEFAULT_TYPE_JOBS.length);
		expect(needOf(all, 'trad', 'camera')).toBe(0);
		expect(
			db.raw
				.prepare(`SELECT area, row_key, field, old_value, new_value FROM catalogue_history`)
				.all()
				.map((r) => ({ ...r }))
		).toEqual([
			{ area: 'types', row_key: 'trad', field: 'job:camera', old_value: '1', new_value: '0' }
		]);
	});

	it('refuses a stale number, another team’s job, a whole-day job and a bad count', async () => {
		const db = memoryD1();
		expect(await set(db, { camera: 2 }, { expected: { camera: 3 } })).toEqual(refused('stale'));
		expect(await set(db, { camera: 2 }, { team: 'creative' })).toEqual(refused('not_found'));
		expect(await set(db, { photo: 2 }, { team: 'creative' })).toEqual(refused('invalid'));
		for (const n of [10, -1, 1.5]) expect(await set(db, { camera: n })).toEqual(refused('invalid'));
		expect(needOf((await readCatalog(db)).typeJobs, 'trad', 'camera')).toBe(1);
	});

	it('leaves a removed job not needed on new dates only', async () => {
		const db = memoryD1();
		await sunday(db, '2027-01-03');
		await set(db, { camera: 0 });
		await sunday(db, '2027-01-10');
		await special(db, '2027-01-12', 'trad');
		await special(db, '2027-01-13', 'cont');
		await special(db, '2027-01-14');
		const of = (date: string) => rows(db, date)[0];
		expect(of('2027-01-03')).toMatchObject({ trad_camera: '', cont_sound: '' });
		for (const date of ['2027-01-10', '2027-01-14'])
			expect(of(date)).toMatchObject({ trad_camera: NOT_NEEDED, trad_sound: '', cont_sound: '' });
		expect(of('2027-01-12')).toMatchObject({ trad_camera: NOT_NEEDED, cont_sound: NOT_NEEDED });
		expect(of('2027-01-13')).toMatchObject({ trad_sound: NOT_NEEDED, cont_sound: '' });
	});

	it('takes a team’s numbers from that team’s leaders only', async () => {
		const locals = {
			user: { id: 'u', email: 'e', name: 'Sam' },
			rota: 'Sam',
			role: 'leader',
			roles: ['leader', 'creative:lead']
		} as unknown as App.Locals;
		const request = new Request('https://hub.example/admin/setup', {
			method: 'POST',
			body: new URLSearchParams({ key: 'trad', need_av_camera: '0', was_av_camera: '1' })
		});
		const actions = setupActions(() => {
			throw new Error('nothing may be saved');
		});
		const out = await actions.service({ request, locals, url: new URL(request.url) });
		expect(out).toMatchObject({ status: 403 });
	});
});
