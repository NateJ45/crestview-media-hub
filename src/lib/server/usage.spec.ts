// Feature counters: counts only, known keys only, over the real migrations (node:sqlite).
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { reportData } from './report-data';
import { loadThisSunday } from './team-sundays';
import { loadOrder } from './team-order';
import { countUse, listUsage, recordUse } from './usage';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('usage counters', () => {
	it('adds one per call to that day and key', async () => {
		await countUse(db, 'order.view', '2026-11-22');
		await countUse(db, 'order.view', '2026-11-22');
		await countUse(db, 'order.job', '2026-11-22');
		await countUse(db, 'order.view', '2026-11-23');
		expect(await listUsage(db, '2026-11-01')).toEqual([
			{ day: '2026-11-22', counts: { 'order.view': 2, 'order.job': 1 } },
			{ day: '2026-11-23', counts: { 'order.view': 1 } }
		]);
		expect(await listUsage(db, '2026-11-23')).toHaveLength(1);
	});

	it('records only known keys from the posted body, and stores no one', async () => {
		expect(await recordUse(db, { key: 'order.jump' }, '2026-11-22')).toBe(true);
		expect(await recordUse(db, { key: 'nope' }, '2026-11-22')).toBe(false);
		expect(await recordUse(db, null, '2026-11-22')).toBe(false);
		expect(await recordUse(db, 'order.view', '2026-11-22')).toBe(false);
		const cols = db.raw.prepare(`PRAGMA table_info(usage_counts)`).all() as { name: string }[];
		expect(cols.map((c) => c.name)).toEqual(['day', 'key', 'n']);
		expect(await listUsage(db, '2026-01-01')).toEqual([
			{ day: '2026-11-22', counts: { 'order.jump': 1 } }
		]);
	});

	it('reaches /admin/report', async () => {
		await countUse(db, 'order.view', '2026-11-20');
		const r = await reportData(db, '2026-11-21');
		expect(r.usage).toEqual([{ day: '2026-11-20', counts: { 'order.view': 1 } }]);
	});
});

describe('the usual order page load', () => {
	beforeEach(async () => {
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	});

	it('gives each service its team this Sunday and the jobs you hold', async () => {
		const t = await loadThisSunday(db, '', '2026-11-21');
		const someone = t.rows[0].groups[0].members.find((m) => !m.needed)!;
		const o = await loadOrder(db, someone.name, '2026-11-21');
		expect(o.date).toBe(t.date);
		const anyTeam = o.teams.Traditional ?? o.teams.Contemporary;
		expect(anyTeam?.length).toBeGreaterThan(0);
		expect(o.served.length).toBeGreaterThan(0);
		expect(o.mine).toContain(someone.tone);
	});

	it('serves nothing for someone not on that day', async () => {
		const o = await loadOrder(db, 'Nobody At All', '2026-11-21');
		expect(o.served).toEqual([]);
		expect(o.mine).toEqual([]);
	});

	it('has no date and no teams when the rota is empty', async () => {
		const o = await loadOrder(db, 'Sam', '2099-01-01');
		expect(o).toEqual({
			date: null,
			teams: { Traditional: null, Contemporary: null },
			served: [],
			mine: []
		});
	});
});
