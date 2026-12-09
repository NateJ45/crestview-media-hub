// The weekly housekeeping run (step A6, docs/REFERENCE.md "Housekeeping"). Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { avCheck, importAv } from './av-rota';
import { housekeepingPlan, recentHousekeeping, runHousekeeping } from './av-housekeeping';

const MONDAY = new Date('2026-12-14T14:00:00Z');
const ON = { AV_IN_HUB: 'on' };
const OFF = {};

function snap(): Snapshot {
	const s = structuredClone(fixture) as Snapshot;
	s.setup.specials = [
		{ service: 'Christmas Eve', when: 'Christmas Eve', times: '7:00 pm' },
		{ service: 'Maundy Thursday', when: 'Maundy Thursday', times: '' }
	];
	// Sam left last week; Pat has no Training row.
	Object.assign(
		s.people.find((p) => p.rota === 'Sam')!,
		{
			status: 'On rota',
			until: '2026-12-06'
		}
	);
	Object.assign(
		s.people.find((p) => p.rota === 'Pat')!,
		{ status: 'On rota', until: null }
	);
	s.training = s.training!.filter((t) => t.name !== s.people.find((p) => p.rota === 'Pat')!.full);
	return s;
}

async function ready(hub = false) {
	const db = memoryD1();
	const s = snap();
	await importAv(db, s, new Date('2026-12-01T00:00:00Z'));
	if (hub) await avCheck(db, s, true, new Date('2026-12-08T00:00:00Z'));
	return db;
}
type Db = ReturnType<typeof memoryD1>;
const all = (db: Db, sql: string) => db.raw.prepare(sql).all() as Record<string, string>[];
const tables = (db: Db) =>
	JSON.stringify(
		['av_sundays', 'av_people', 'av_training', 'av_history'].map((t) =>
			all(db, `SELECT * FROM ${t}`)
		)
	);

describe('the church clock decides the day', () => {
	it('runs on a Monday in the church time zone only', async () => {
		const db = await ready();
		// Sunday 11pm and Tuesday just after midnight there, though Monday and Tuesday in UTC.
		expect(await runHousekeeping(db, OFF, new Date('2026-12-14T04:00:00Z'))).toBeNull();
		expect(await runHousekeeping(db, OFF, new Date('2026-12-15T05:30:00Z'))).toBeNull();
		expect(await recentHousekeeping(db)).toEqual([]);
		// Monday 11pm there.
		expect((await runHousekeeping(db, OFF, new Date('2026-12-15T04:00:00Z')))?.weekOf).toBe(
			'2026-12-14'
		);
	});
});

describe('switch off: report only', () => {
	it('stores what it would do, writes nothing to the rota, once a week', async () => {
		const db = await ready();
		const before = tables(db);
		const run = await runHousekeeping(db, OFF, MONDAY);
		expect(run).toMatchObject({ mode: 'report', state: 'done' });
		expect(run!.counts.sundays).toBeGreaterThan(40);
		expect(run!.counts).toMatchObject({ leavers: 1, training: 1 });
		expect(run!.counts.specials).toBeGreaterThanOrEqual(3);
		expect(tables(db)).toBe(before);
		expect(await runHousekeeping(db, OFF, new Date('2026-12-14T20:00:00Z'))).toBeNull();
		expect(await recentHousekeeping(db)).toHaveLength(1);
	});

	it('a run that failed is taken again', async () => {
		const db = await ready();
		await runHousekeeping(db, OFF, MONDAY);
		db.raw.exec(`UPDATE rota_housekeeping SET state = 'failed'`);
		expect(await runHousekeeping(db, OFF, MONDAY)).toMatchObject({ state: 'done' });
	});
});

describe('switch on: the jobs', () => {
	it('waits for the pull that stops the import', async () => {
		const db = await ready();
		expect(await runHousekeeping(db, ON, MONDAY)).toBeNull();
	});

	it('adds Sundays to the end of next year, once', async () => {
		const db = await ready(true);
		const first = await runHousekeeping(db, ON, MONDAY);
		expect(first).toMatchObject({ mode: 'write', state: 'done' });
		const sundays = all(db, `SELECT * FROM av_sundays WHERE special = 0 ORDER BY date`);
		expect(sundays.at(-1)!.date).toBe('2027-12-26');
		expect(sundays.at(-1)).toMatchObject({ trad_sound: '', changed_by: 'housekeeping' });
		expect(new Set(sundays.map((s) => s.date)).size).toBe(sundays.length);
		const count = all(db, `SELECT * FROM av_sundays`).length;
		expect(await runHousekeeping(db, ON, MONDAY)).toBeNull();
		const next = await runHousekeeping(db, ON, new Date('2026-12-21T14:00:00Z'));
		expect(next!.counts).toMatchObject({
			sundays: 0,
			specials: 0,
			times: 0,
			leavers: 0,
			training: 0
		});
		expect(all(db, `SELECT * FROM av_sundays`)).toHaveLength(count);
	});

	it('adds the yearly specials, and fills a time once it is known', async () => {
		const db = await ready(true);
		await runHousekeeping(db, ON, MONDAY);
		const maundy = () => all(db, `SELECT * FROM av_sundays WHERE note LIKE 'Maundy Thursday%'`);
		expect(maundy()).toMatchObject([
			{
				date: '2027-03-25',
				note: 'Maundy Thursday, time to be confirmed',
				trad_sound: '—',
				cont_sound: ''
			}
		]);
		db.raw.exec(`UPDATE av_specials SET times = '7:00 pm' WHERE service = 'Maundy Thursday'`);
		const run = await runHousekeeping(db, ON, new Date('2026-12-21T14:00:00Z'));
		expect(run!.counts).toMatchObject({ times: 1, specials: 0 });
		expect(maundy()).toMatchObject([{ note: 'Maundy Thursday, 7:00 pm' }]);
	});

	it('does not bring back a special someone took off', async () => {
		const db = await ready(true);
		await runHousekeeping(db, ON, MONDAY);
		db.raw.exec(
			`UPDATE av_sundays SET archived_at = '2026-12-15' WHERE note LIKE 'Maundy Thursday%'`
		);
		expect((await housekeepingPlan(db, MONDAY)).specials).toEqual([]);
	});

	it('retires a leaver and adds a missing Training row, with system history', async () => {
		const db = await ready(true);
		await runHousekeeping(db, ON, MONDAY);
		expect(all(db, `SELECT status FROM av_people WHERE rota = 'Sam'`)[0].status).toBe(
			'Not on rota'
		);
		const full = snap().people.find((p) => p.rota === 'Pat')!.full;
		expect(db.raw.prepare(`SELECT value FROM av_training WHERE name = ?`).all(full)).toHaveLength(
			4
		);
		expect(
			all(db, `SELECT * FROM av_history WHERE source = 'system' AND field = 'status'`)
		).toMatchObject([{ who: 'housekeeping', old_value: 'On rota', new_value: 'Not on rota' }]);
	});

	it('never throws', async () => {
		const db = await ready(true);
		db.raw.exec(`DROP TABLE av_specials`);
		await expect(runHousekeeping(db, ON, MONDAY)).resolves.toBeNull();
		expect(await recentHousekeeping(db)).toMatchObject([{ state: 'failed' }]);
	});
});
