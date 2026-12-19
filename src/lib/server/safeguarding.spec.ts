// Safeguarding training dates and serving milestones over the real migrations (node:sqlite) and the
// fixture rota (placeholder names). The privacy cases: the dates reach only people who hold
// safeguarding.manage, never search, notices, the directory or a volunteer page.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { adminQueue } from '#lib/admin-queue.js';
import { CAPABILITIES, can, type AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { forYou } from './for-you';
import { milestonesComing } from './milestones';
import { peopleQueueExtras } from './people-queue';
import {
	addDate,
	addTraining,
	dueSummary,
	endDate,
	endTraining,
	listDates,
	listTrainings
} from './safeguarding';
import { buildSearchIndex } from './search-sources';

const NOW = new Date('2026-12-04T12:00:00Z');
const TODAY = '2026-12-04';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});
afterEach(() => vi.useRealTimers());

const trainingId = async (name = 'Safeguarding course') =>
	(await listTrainings(db, 'Pat')).find((t) => t.name === name)!.id;
const add = async (person: string, expiresOn: string, name?: string) =>
	addDate(
		db,
		{ person, trainingId: await trainingId(name), doneOn: '2024-12-01', expiresOn },
		'Pat',
		NOW
	);

describe('the list of trainings', () => {
	it('starts with defaults, adds, refuses repeats and ends without deleting', async () => {
		expect((await listTrainings(db, 'Pat')).map((t) => t.name)).toEqual([
			'Safeguarding course',
			'Refresher'
		]);
		expect((await addTraining(db, ' Zebra   Course ', 'Pat', NOW)).ok).toBe(true);
		expect((await addTraining(db, 'zebra course', 'Pat', NOW)).ok).toBe(false);
		expect((await addTraining(db, '   ', 'Pat', NOW)).ok).toBe(false);
		const id = await trainingId('Zebra Course');
		expect((await endTraining(db, id, 'Pat', NOW)).ok).toBe(true);
		expect((await listTrainings(db, 'Pat')).map((t) => t.name)).not.toContain('Zebra Course');
		const row = await db
			.prepare(`SELECT ended_at FROM safeguarding_trainings WHERE id = ?`)
			.bind(id)
			.first<{ ended_at: string }>();
		expect(row?.ended_at).toBeTruthy();
	});
});

describe('dates', () => {
	it('keeps a person, a training and two dates, and nothing else', async () => {
		expect((await add('Sam', '2027-12-01')).ok).toBe(true);
		const [d] = await listDates(db);
		expect(d).toMatchObject({
			person: 'Sam',
			training: 'Safeguarding course',
			doneOn: '2024-12-01',
			expiresOn: '2027-12-01'
		});
		const cols = (await db.prepare(`PRAGMA table_info(safeguarding_dates)`).all<{ name: string }>())
			.results;
		expect(cols.map((c) => c.name).sort()).toEqual(
			[
				'created_at',
				'created_by',
				'done_on',
				'ended_at',
				'ended_by',
				'expires_on',
				'id',
				'person',
				'training_id'
			].sort()
		);
	});

	it('refuses someone off the Roster, a missing training and bad or backwards dates', async () => {
		expect((await add('Nobody Here', '2027-12-01')).ok).toBe(false);
		const base = { person: 'Sam', trainingId: await trainingId(), doneOn: '2025-01-01' };
		expect(
			(await addDate(db, { ...base, trainingId: 'x', expiresOn: '2027-01-01' }, 'Pat')).ok
		).toBe(false);
		expect((await addDate(db, { ...base, expiresOn: '2027-02-30' }, 'Pat')).ok).toBe(false);
		expect((await addDate(db, { ...base, doneOn: '', expiresOn: '2027-01-01' }, 'Pat')).ok).toBe(
			false
		);
		expect((await addDate(db, { ...base, expiresOn: '2024-01-01' }, 'Pat')).ok).toBe(false);
		expect(await listDates(db)).toEqual([]);
	});

	it('ends a date without deleting it', async () => {
		await add('Sam', '2027-12-01');
		const [d] = await listDates(db);
		expect((await endDate(db, d.id, 'Pat', NOW)).ok).toBe(true);
		expect(await listDates(db)).toEqual([]);
		expect((await endDate(db, d.id, 'Pat', NOW)).ok).toBe(false);
		const n = await db
			.prepare(`SELECT COUNT(*) AS n FROM safeguarding_dates`)
			.first<{ n: number }>();
		expect(n?.n).toBe(1);
	});

	it('writes audit rows with ids only, no name and no date', async () => {
		await add('Sam', '2027-12-01');
		const { results } = await db
			.prepare(`SELECT action, detail FROM audit WHERE action LIKE 'safeguarding.%'`)
			.all<{ action: string; detail: string }>();
		expect(results.length).toBeGreaterThan(0);
		for (const r of results) {
			expect(Object.keys(JSON.parse(r.detail))).toEqual(['id']);
			expect(r.detail).not.toMatch(/Sam|2027|2024/);
		}
	});

	it('summarises soon and lapsed, and a renewal clears the row', async () => {
		await add('Sam', '2026-12-20');
		await add('Pat', '2026-11-01');
		expect(await dueSummary(db, TODAY)).toEqual({ soon: ['Sam'], lapsed: ['Pat'] });
		await add('Pat', '2029-11-01');
		expect(await dueSummary(db, TODAY)).toEqual({ soon: ['Sam'], lapsed: [] });
	});
});

describe('who may see it', () => {
	it('is its own capability held by leaders and admins only', () => {
		expect(CAPABILITIES['safeguarding.manage']).toEqual(['coordinator', 'admin']);
		for (const r of ['volunteer', 'editor', 'viewer', 'worship:lead', 'creative:lead'] as AnyRole[])
			expect(can([r], 'safeguarding.manage')).toBe(false);
	});

	it('gives the Needs you row only to those who hold it, with first names and counts', async () => {
		await add('Sam', '2026-12-20');
		const lead = await peopleQueueExtras(db, ['coordinator'], TODAY);
		expect(lead.safeguarding.soon).toEqual(['Sam']);
		const vol = await peopleQueueExtras(db, ['volunteer'], TODAY);
		expect(vol).toEqual({
			milestones: [],
			safeguarding: { soon: [], lapsed: [] },
			mailProblems: []
		});
		const rows = adminQueue({ ...baseQueue(), safeguarding: lead.safeguarding });
		const row = rows.find((r) => r.key === 'safeguarding');
		expect(row?.href).toBe('/admin/people/safeguarding');
		expect(JSON.stringify(row)).not.toMatch(/2026-12|Safeguarding course|policy|overdue/i);
	});

	it('never reaches search or notices for anyone, volunteer or leader', async () => {
		await addTraining(db, 'Zebra Course', 'Pat', NOW);
		await add('Sam', '2026-12-20', 'Zebra Course');
		for (const [rota, roles] of [
			['Sam', ['volunteer']],
			['Jordan', ['volunteer']],
			['Pat', ['volunteer', 'coordinator']],
			['Pat', ['admin']]
		] as [string, AnyRole[]][]) {
			const seen = {
				index: await buildSearchIndex(db, { roles, rota, today: TODAY, now: NOW }),
				notices: await forYou(db, { rota, key: rota, roles, today: TODAY, now: NOW.toISOString() })
			};
			expect(JSON.stringify(seen)).not.toMatch(/Zebra Course|Safeguarding course/i);
		}
	});

	it('is read by one server module only', () => {
		const hits: string[] = [];
		const walk = (dir: string) => {
			for (const e of readdirSync(dir, { withFileTypes: true })) {
				const p = join(dir, e.name);
				if (e.isDirectory()) walk(p);
				else if (
					/\.(ts|svelte)$/.test(e.name) &&
					/safeguarding_(dates|trainings)/.test(readFileSync(p, 'utf8'))
				)
					hits.push(p.replaceAll('\\', '/'));
			}
		};
		walk('src');
		expect(hits.sort()).toEqual([
			'src/lib/server/safeguarding.spec.ts',
			'src/lib/server/safeguarding.ts'
		]);
	});

	it('every safeguarding page load and action checks the capability', () => {
		// The Dates part lives in the shared module (the page is Safeguarding, step 11); the role of the
		// page file is the one guard (any of the three capabilities) and every action checks its own.
		const src = readFileSync('src/lib/server/safeguarding-route.ts', 'utf8');
		expect(src.match(/safeguarding\.manage/g)!.length).toBeGreaterThanOrEqual(2);
		expect(src).toMatch(/function by\(/);
		for (const a of ['addDate', 'endDate', 'addTraining', 'endTraining'])
			expect(src).toMatch(new RegExp(`${a}: async[\\s\\S]{0,120}by\\(e\\)`, 's'));
	});
});

/** The queue's input with nothing in it but what a test sets. */
function baseQueue() {
	return {
		cant: [],
		asked: 0,
		inTurn: { running: [], ranOut: [] },
		offers: [],
		weeks: [],
		open: [],
		laterOpen: 0,
		events: [],
		enquiries: 0,
		signOffs: [],
		feedback: 0,
		flags: 0,
		clips: 0,
		sync: 'ok' as const
	};
}

describe('serving milestones coming up', () => {
	const snapshotWith = (past: number, name = 'Sam') => {
		const s = structuredClone(fixture) as Snapshot;
		const mk = (date: string) => ({
			id: date,
			date,
			special: false,
			note: '',
			slots: {
				...Object.fromEntries(Object.keys(s.services[0].slots).map((k) => [k, '—'])),
				tradSound: name
			},
			away: [],
			standby: '',
			learning: ''
		});
		const days = Array.from({ length: past }, (_, i) => {
			const d = new Date('2026-12-06T00:00:00Z');
			d.setUTCDate(d.getUTCDate() - 7 * (i + 1));
			return d.toISOString().slice(0, 10);
		});
		s.services = [...days.reverse(), '2026-12-06', '2026-12-13'].map(
			mk
		) as unknown as Snapshot['services'];
		return s;
	};

	it('names the 25th Sunday landing on the next service day, and only that day', async () => {
		await upsertSnapshot(db, snapshotWith(24));
		const got = await milestonesComing(db, TODAY);
		expect(got.map((m) => [m.person, m.words, m.date])).toEqual([
			['Sam', '25 Sundays', '2026-12-06']
		]);
	});

	it('is quiet when nobody reaches one', async () => {
		await upsertSnapshot(db, snapshotWith(10));
		expect(await milestonesComing(db, TODAY)).toEqual([]);
	});

	it('shows first names in the leaders row and nothing to a volunteer', async () => {
		await upsertSnapshot(db, snapshotWith(24));
		const lead = await peopleQueueExtras(db, ['coordinator'], TODAY);
		expect(lead.milestones).toEqual([{ first: 'Sam', words: '25 Sundays' }]);
		const row = adminQueue({ ...baseQueue(), milestones: lead.milestones }).find(
			(r) => r.key === 'milestones'
		);
		expect(row?.title).toBe('Sam: 25 Sundays next Sunday');
		// A page that answers a GET: thanks are given from a person's page (/admin/thanks is POST only).
		expect(row?.href).toBe('/my/team/people?team=av&view=roster');
		const vol = await peopleQueueExtras(db, ['volunteer', 'editor'], TODAY);
		expect(vol.milestones).toEqual([]);
	});
});
