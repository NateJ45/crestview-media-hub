// The AV rota in the hub, step A1 (docs/REFERENCE.md "AV rota in the hub"): the seed. Placeholder names only; never a real Sheet.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedAv } from './av-rota';

const snap = () => structuredClone(fixture) as Snapshot;
const zero = { sundays: 0, people: 0, training: 0, setup: 0, specials: 0 };
type Db = ReturnType<typeof memoryD1>;
const all = <T>(db: Db, sql: string) => db.raw.prepare(sql).all() as T[];
const history = (db: Db) =>
	all<Record<string, string | null>>(
		db,
		'SELECT area, row_key, field, old_value, new_value FROM av_history ORDER BY id'
	).map((r) => ({ ...r }));

describe('seedAv', () => {
	it('copies every area, past Sundays included, and a second run writes nothing', async () => {
		const db = memoryD1();
		const s = snap();
		const first = await seedAv(db, s);
		expect(first.sundays).toBe(s.services.length);
		expect(first.people).toBe(s.people.length);
		expect(first.training).toBe(s.training.length * 4);
		expect(first.setup).toBe(9);
		expect(first.specials).toBe(s.setup.specials.length);
		expect(await seedAv(db, s)).toEqual(zero);
		expect(history(db)).toEqual([]);
	});

	it('keeps the first of a repeated key, so it stays idempotent', async () => {
		const db = memoryD1();
		const s = snap();
		s.setup.specials.push({ ...s.setup.specials[0], times: 'another time' });
		await seedAv(db, s);
		expect(await seedAv(db, s)).toEqual(zero);
	});

	it('finds a changed slot, then takes it with a version and a history row', async () => {
		const db = memoryD1();
		await seedAv(db, snap());
		const s = snap();
		const was = s.services[0].slots.tradSound;
		s.services[0].slots.tradSound = 'Alex';
		expect(await seedAv(db, s)).toEqual({ ...zero, sundays: 1 });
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
		await seedAv(db, snap());
		const s = snap();
		s.people[0].email = 'new@example.com';
		await seedAv(db, s);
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
		await seedAv(db, full);
		const s = snap();
		const gone = s.services.shift()!;
		await seedAv(db, s);
		const archived = () =>
			all<{ service_id: string }>(
				db,
				'SELECT service_id FROM av_sundays WHERE archived_at IS NOT NULL'
			).map((r) => r.service_id);
		expect(archived()).toEqual([gone.id]);
		expect(all(db, 'SELECT 1 FROM av_sundays')).toHaveLength(full.services.length);
		await seedAv(db, full);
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
