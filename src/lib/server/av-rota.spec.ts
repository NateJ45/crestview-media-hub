// The AV rota in the hub, step A1 (docs/REFERENCE.md "AV rota in the hub"): the import, the
// comparison and the switch. Placeholder names only; never a real Sheet.
import { describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { syncFromSheet } from './sync';
import { avCheck, compareAv, importAv, readAvOverlap } from './av-rota';

const snap = () => structuredClone(fixture) as Snapshot;
const zero = { sundays: 0, people: 0, training: 0, setup: 0, specials: 0 };
type Db = ReturnType<typeof memoryD1>;
const all = <T>(db: Db, sql: string) => db.raw.prepare(sql).all() as T[];
const history = (db: Db) =>
	all<Record<string, string | null>>(
		db,
		'SELECT area, row_key, field, old_value, new_value FROM av_history ORDER BY id'
	).map((r) => ({ ...r }));

describe('importAv', () => {
	it('copies every area, past Sundays included, and a second run writes nothing', async () => {
		const db = memoryD1();
		const s = snap();
		const first = await importAv(db, s);
		expect(first.sundays).toBe(s.services.length);
		expect(first.people).toBe(s.people.length);
		expect(first.training).toBe(s.training.length * 4);
		expect(first.setup).toBe(9);
		expect(first.specials).toBe(s.setup.specials.length);
		expect(await importAv(db, s)).toEqual(zero);
		expect(await compareAv(db, s)).toEqual(zero);
		expect(history(db)).toEqual([]);
	});

	it('keeps the first of a repeated key, so it stays idempotent', async () => {
		const db = memoryD1();
		const s = snap();
		s.setup.specials.push({ ...s.setup.specials[0], times: 'another time' });
		await importAv(db, s);
		expect(await importAv(db, s)).toEqual(zero);
		expect(await compareAv(db, s)).toEqual(zero);
	});

	it('finds a changed slot, then takes it with a version and a history row', async () => {
		const db = memoryD1();
		await importAv(db, snap());
		const s = snap();
		const was = s.services[0].slots.tradSound;
		s.services[0].slots.tradSound = 'Alex';
		expect(await compareAv(db, s)).toEqual({ ...zero, sundays: 1 });
		expect(await importAv(db, s)).toEqual({ ...zero, sundays: 1 });
		expect(await compareAv(db, s)).toEqual(zero);
		const [row] = all<{ trad_sound: string; version: number; changed_by: string }>(
			db,
			`SELECT trad_sound, version, changed_by FROM av_sundays WHERE service_id = '${s.services[0].id}'`
		);
		expect({ ...row }).toEqual({ trad_sound: 'Alex', version: 2, changed_by: 'import' });
		expect(history(db)).toEqual([
			{
				area: 'sundays',
				row_key: s.services[0].id,
				field: 'trad_sound',
				old_value: was,
				new_value: 'Alex'
			}
		]);
	});

	it('never keeps an address in the history', async () => {
		const db = memoryD1();
		await importAv(db, snap());
		const s = snap();
		s.people[0].email = 'new@example.com';
		await importAv(db, s);
		expect(history(db)).toEqual([
			{
				area: 'people',
				row_key: s.people[0].rota,
				field: 'email',
				old_value: null,
				new_value: null
			}
		]);
	});

	it('archives what the Sheet stops sending, never deletes, and brings it back', async () => {
		const db = memoryD1();
		const full = snap();
		await importAv(db, full);
		const s = snap();
		const gone = s.services.shift()!;
		expect(await compareAv(db, s)).toEqual({ ...zero, sundays: 1 });
		await importAv(db, s);
		expect(await compareAv(db, s)).toEqual(zero);
		const archived = () =>
			all<{ service_id: string }>(
				db,
				'SELECT service_id FROM av_sundays WHERE archived_at IS NOT NULL'
			).map((r) => r.service_id);
		expect(archived()).toEqual([gone.id]);
		expect(all(db, 'SELECT 1 FROM av_sundays')).toHaveLength(full.services.length);
		await importAv(db, full);
		expect(archived()).toEqual([]);
		expect(history(db).map((h) => [h.field, h.new_value])).toEqual([
			['archived', 'yes'],
			['archived', 'no']
		]);
	});

	it('holds no phone or Roster notes column', () => {
		const cols = all<{ name: string }>(
			memoryD1(),
			`SELECT name FROM pragma_table_info('av_people')`
		);
		expect(cols.map((c) => c.name).filter((n) => /phone|note/.test(n))).toEqual([]);
	});
});

describe('avCheck', () => {
	it('stores counts, and holds the first clean time until a difference', async () => {
		const db = memoryD1();
		await avCheck(db, snap(), false, new Date('2026-01-01T00:00:00Z'));
		await avCheck(db, snap(), false, new Date('2026-01-02T00:00:00Z'));
		expect(await readAvOverlap(db)).toEqual({
			checkedAt: '2026-01-02T00:00:00.000Z',
			total: 0,
			counts: zero,
			cleanSince: '2026-01-01T00:00:00.000Z',
			hubSince: null
		});
	});

	it('stops importing for good once the switch has been seen on', async () => {
		const db = memoryD1();
		await avCheck(db, snap(), false);
		const s = snap();
		s.services[0].slots.tradSound = 'Alex';
		await avCheck(db, s, true);
		expect((await readAvOverlap(db))!.counts.sundays).toBe(1);
		await avCheck(db, s, false);
		const o = (await readAvOverlap(db))!;
		expect(o.total).toBe(1);
		expect(o.cleanSince).toBeNull();
		expect(o.hubSince).not.toBeNull();
	});

	it('runs on every pull, and a failure never stops the pull', async () => {
		const db = memoryD1();
		const env = {
			DB: db,
			SHEET_SECRET: 's'.repeat(64),
			SHEET_URL: 'https://script.example/exec'
		};
		const fetcher = vi.fn(
			async () =>
				new Response(JSON.stringify(snap()), { headers: { 'content-type': 'application/json' } })
		) as unknown as typeof fetch;
		await syncFromSheet(env, { fetcher });
		expect((await readAvOverlap(db))!.total).toBe(0);
		db.raw.exec('DROP TABLE av_sundays');
		const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
		await expect(syncFromSheet(env, { fetcher, force: true })).resolves.toMatchObject({
			changed: true
		});
		spy.mockRestore();
	});
});
