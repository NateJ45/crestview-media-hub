// Rota health on the server: the loader over the fixture, the recruiting goal (joined
// enquiries since the start day) and the decisions list (add, edit, archive, order).
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import {
	addDecision,
	archiveDecision,
	goalView,
	healthData,
	listDecisions,
	parseDecision,
	parseGoal,
	saveGoal,
	teamHealth,
	updateDecision
} from './rota-health';
import { computeStats } from './stats';

const TODAY = '2026-11-21';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return f;
};

describe('healthData', () => {
	it('builds the report, bench and team numbers from the fixture', async () => {
		const h = await healthData(db, TODAY);
		expect(h.report.years.length).toBeGreaterThan(0);
		expect(h.report.team.serviceDays).toBeGreaterThan(0);
		expect(h.bench.map((b) => b.job)).toEqual(['sound', 'pro', 'stream', 'camera']);
		expect(h.goal).toBeNull();
		const t = await teamHealth(db, TODAY);
		expect(JSON.stringify(t)).not.toMatch(/Sam|Pat|Jordan/);
	});

	it('adds the ahead share to the daily stats, with no names', async () => {
		const s = await computeStats(db, TODAY);
		expect(s.load?.aheadShare).toBeGreaterThan(0);
	});
});

describe('recruiting goal', () => {
	it('checks the form', () => {
		expect(
			parseGoal(form({ target: '0', soundTarget: '0', since: '2026-11-08', by: '2027-03-28' }))
		).toMatchObject({ field: 'target' });
		expect(
			parseGoal(form({ target: '6', soundTarget: '7', since: '2026-11-08', by: '2027-03-28' }))
		).toMatchObject({ field: 'soundTarget' });
		expect(
			parseGoal(form({ target: '6', soundTarget: '3', since: '2027-04-01', by: '2027-03-28' }))
		).toMatchObject({ field: 'by' });
	});

	it('counts joined enquiries since the start day', async () => {
		const parsed = parseGoal(
			form({ target: '6', soundTarget: '3', since: '2026-11-08', by: '2027-03-28' })
		);
		if (!('goal' in parsed)) throw new Error('bad goal');
		await saveGoal(db, parsed.goal, 'Nathan');
		const insert = db.raw.prepare(
			`INSERT INTO enquiries (name, contact, job, created_at, stage, stage_changed_at, ip_hash) VALUES (?, ?, ?, ?, ?, ?, 'x')`
		);
		insert.run(
			'A',
			'a@example.com',
			'any',
			'2026-11-01T10:00:00Z',
			'joined',
			'2026-11-10T10:00:00Z'
		);
		insert.run(
			'B',
			'b@example.com',
			'any',
			'2026-10-01T10:00:00Z',
			'joined',
			'2026-10-05T10:00:00Z'
		);
		insert.run(
			'C',
			'c@example.com',
			'any',
			'2026-11-12T10:00:00Z',
			'tried',
			'2026-11-13T10:00:00Z'
		);
		const g = await goalView(db, TODAY);
		expect(g).toMatchObject({ target: 6, soundTarget: 3, joined: 1, daysLeft: 127 });
		// Saving again edits the same row.
		await saveGoal(db, { ...parsed.goal, target: 8 }, 'Nathan');
		expect((await goalView(db, TODAY))?.target).toBe(8);
	});
});

describe('decisions', () => {
	it('adds, orders, edits and archives', async () => {
		const a = parseDecision(form({ title: 'Later one', by: '2027-02-01', status: 'open' }));
		const b = parseDecision(form({ title: 'Sooner one', by: '2026-12-31', status: 'open' }));
		const c = parseDecision(form({ title: 'Finished', status: 'done' }));
		for (const d of [a, b, c]) {
			if ('problem' in d) throw new Error(d.problem);
			await addDecision(db, d, 'Nathan');
		}
		let list = await listDecisions(db);
		expect(list.map((d) => d.title)).toEqual(['Sooner one', 'Later one', 'Finished']);
		const edit = parseDecision(form({ title: 'Sooner one', status: 'agreed', owner: 'Pat' }));
		if ('problem' in edit) throw new Error(edit.problem);
		await updateDecision(db, list[0].id, edit, 'Nathan');
		list = await listDecisions(db);
		expect(list.find((d) => d.title === 'Sooner one')).toMatchObject({
			status: 'agreed',
			owner: 'Pat'
		});
		await archiveDecision(db, list[0].id, 'Nathan');
		expect((await listDecisions(db)).length).toBe(2);
	});

	it('refuses a decision with no title or a bad status', () => {
		expect(parseDecision(form({ title: '' }))).toMatchObject({ field: 'title' });
		expect(parseDecision(form({ title: 'X', status: 'maybe' }))).toMatchObject({ field: 'status' });
	});
});
