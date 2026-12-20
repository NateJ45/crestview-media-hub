// The places open on each row of the Services list (open-places.ts): the number is the one the
// service page itself shows, for every team on it, before and after the band's places are made, and
// the list costs the same reads however many Sundays it holds. Over the real migrations.
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { rolesOf } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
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
const { loadServicePage } = await import('./index');
const { openPlacesOn } = await import('./open-places');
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

describe('the list page', () => {
	const load = (roles: AnyRole[], actor = false) =>
		(weeks.load as unknown as (e: unknown) => Promise<{ places: Record<string, unknown> }>)({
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
		expect((await load(member.roles, true)).places).toEqual({});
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
