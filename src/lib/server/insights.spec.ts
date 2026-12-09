// Insights over the real migrations and the fixture rota (placeholder names only). The privacy
// rules: the team half never carries a name, an under-18 viewer gets no other person's name,
// and no away day leaves the server.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { aheadOf, besideYou, servedDates, servicesServed, teamYear } from '#lib/insights.js';
import { yearByMonth } from '#lib/chart-data.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { markMinor } from './minors';
import { loadInsights } from './insights';

const TODAY = '2026-12-21';
let db: ReturnType<typeof memoryD1>;
let snap: Snapshot;

beforeEach(async () => {
	db = memoryD1();
	snap = structuredClone(fixture) as Snapshot;
	await upsertSnapshot(db, snap);
});

/** Every name on the fixture Roster and rota, full and first. */
function allNames(): string[] {
	const names = new Set<string>();
	for (const p of snap.people) {
		names.add(p.rota);
		for (const w of p.full.split(/\s+/)) names.add(w);
	}
	for (const s of snap.services)
		for (const v of Object.values(s.slots)) if (v && v !== '—') names.add(v);
	return [...names].filter((n) => n.length > 2 && n !== 'Example');
}

describe('loadInsights, the team half', () => {
	it('carries counts only, never a name', async () => {
		const { team } = await loadInsights(db, { rota: 'Pat', person: 'Pat' }, TODAY);
		const text = JSON.stringify(team);
		for (const name of allNames()) expect(text).not.toContain(name);
		expect(team.year.sundays).toBeGreaterThan(0);
		expect(team.year.jobsDone).toBeGreaterThan(0);
		expect(team.size).toBeGreaterThan(0);
	});

	it('is the same for every viewer', async () => {
		const a = await loadInsights(db, { rota: 'Pat', person: 'Pat' }, TODAY);
		const b = await loadInsights(db, { rota: 'Sam', person: 'Sam' }, TODAY);
		expect(a.team).toEqual(b.team);
	});
});

describe('loadInsights, the you half', () => {
	it("is the viewer's own numbers, with no away day", async () => {
		const { you } = await loadInsights(db, { rota: 'Sam', person: 'Sam' }, TODAY);
		// Sam is away on 2026-12-06 in the fixture: that day never leaves the server.
		expect(you?.year.days.some((d) => d.state === 'away' || d.date === '2026-12-06')).toBe(false);
		expect(JSON.stringify(you)).not.toContain('away');
	});

	it('gives "Served this year" the same number as the chart, the jobs and the services', async () => {
		const { you } = await loadInsights(db, { rota: 'Pat', person: 'Pat' }, TODAY);
		const served = you!.year.served;
		expect(served).toBeGreaterThan(0);
		const chart = yearByMonth(you!.year.days, you!.year.year);
		expect(chart.servedTotal).toBe(served);
		expect(chart.months.reduce((n, m) => n + m.served.reduce((t, s) => t + s.count, 0), 0)).toBe(
			served
		);
		expect(chart.jobs.reduce((n, j) => n + j.count, 0)).toBe(served);
		expect(chart.aheadTotal).toBe(you!.year.ahead);
		// The fixture rota is all one year, so the all-time milestone matches too.
		expect(you!.milestones.total).toBe(served);
		expect(you!.ahead.of).toBe(served);
	});

	it('names people beside you by first name, alphabetically', async () => {
		const { you } = await loadInsights(db, { rota: 'Pat', person: 'Pat' }, TODAY);
		expect(you?.beside.length).toBeGreaterThan(0);
		expect(you?.beside).toEqual([...(you?.beside ?? [])].sort((a, b) => a.localeCompare(b)));
		for (const n of you?.beside ?? []) expect(n).not.toMatch(/\s/);
		expect(you?.beside).not.toContain('Pat');
	});

	it('gives an under-18 viewer no other name at all', async () => {
		expect((await markMinor(db, 'Pat', '2029-03', 'Sam')).ok).toBe(true);
		const { you, team } = await loadInsights(db, { rota: 'Pat', person: 'Pat' }, TODAY);
		expect(you?.beside).toEqual([]);
		const text = JSON.stringify({ you, team });
		for (const name of allNames().filter((n) => n !== 'Pat')) expect(text).not.toContain(name);
	});

	it('is null for someone with no rota name', async () => {
		const r = await loadInsights(db, { rota: null, person: 'guest:1' }, TODAY);
		expect(r.you).toBeNull();
	});
});

describe('the pure rules', () => {
	const rows = [
		{
			id: 'a',
			date: '2026-01-04',
			special: false,
			slots: {
				tradStream: 'Sam Lee',
				tradSound: 'Pat',
				tradPro: 'Sam Kay',
				tradCamera: '—',
				contSound: '',
				contPro: 'Pat',
				photo: 'Jo'
			}
		},
		{
			id: 'b',
			date: '2026-01-11',
			special: false,
			slots: {
				tradStream: 'Jo',
				tradSound: 'Pat',
				tradPro: 'Ali',
				tradCamera: 'Ru',
				contSound: 'Pat',
				contPro: 'Bo'
			}
		},
		{
			id: 'c',
			date: '2026-02-01',
			special: false,
			slots: {
				tradStream: 'Ru',
				tradSound: 'Pat',
				tradPro: 'Ali',
				tradCamera: 'Bo',
				contSound: 'Ali',
				contPro: 'Bo'
			}
		}
	] as never[];

	it('counts a day once per service', () => {
		expect(servedDates(rows, 'Pat', '2026-01-20')).toEqual(['2026-01-04', '2026-01-11']);
		expect(servicesServed(rows, 'Pat', '2026-01-20')).toEqual([
			{ name: 'Traditional', count: 2 },
			{ name: 'Contemporary', count: 2 }
		]);
	});

	it('keeps beside-you short, first names, a last initial for a shared first name', () => {
		expect(besideYou(rows, 'Pat', '2026-03-01', 3)).toEqual(['Ali', 'Bo', 'Jo']);
		expect(besideYou(rows, 'Pat', '2026-03-01', 10)).toEqual(
			expect.arrayContaining(['Sam L.', 'Sam K.'])
		);
	});

	it('counts "I\'ll be there" only when it came before the day', () => {
		const c = [
			{ service_id: 'a', at: '2026-01-02T10:00:00Z' },
			{ service_id: 'b', at: '2026-01-11T08:00:00Z' }
		];
		expect(aheadOf(rows, 'Pat', '2026-03-01', c)).toEqual({ said: 1, of: 3 });
	});

	it('counts new people only once the rota reaches back before this year', () => {
		const older = [
			{ id: 'z', date: '2025-12-28', special: false, slots: { tradSound: 'Pat', contPro: 'Bo' } },
			...rows
		] as never[];
		// Pat and Bo served in 2025; the other five are new in 2026.
		expect(teamYear(older, '2026-03-01').newThisYear).toBe(5);
	});

	it('sums the team year without people in it', () => {
		const y = teamYear(rows, '2026-03-01');
		expect(y).toEqual({
			year: 2026,
			sundays: 3,
			fullyCovered: 2,
			jobsDone: 17,
			served: 7,
			// The rows start this year, so nobody can be told apart as new.
			newThisYear: null
		});
	});
});
