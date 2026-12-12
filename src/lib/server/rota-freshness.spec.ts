// A rota write through the hub shows on the next load, with no sync in between (flow audit
// 2026-12-11, package 2). Each case writes through the same path the page uses, with the
// `refresh` every write path is given (`requestPull`, here with no realtime room, as in local
// dev), then reads what the leader's screen and the member's screen read: the mirror.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Snapshot } from '#lib/rota-types.js';
import fixture from '../../../fixtures/snapshot.json';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { getService, servicesInRange } from './db';
import { requestPull } from './sync';
import { cantMakeIt } from './team-actions';
import { answerRequest, askToCover } from './requests';
import { askableFor, scheduleData } from './admin-data';
import { runEdit } from './admin-actions';
import { availabilityTiles, saveDaysHub } from './availability';
import { liveAway } from './away-store';
import { loadMySundays } from './team-sundays';

const TODAY = '2026-11-23';
const NOW = new Date('2026-11-23T15:00:00.000Z');
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
});

/** What a live write path is given: rebuild now, then ask the (absent) room. */
const deps = () => ({
	db,
	sheet: { DB: db },
	env: { DB: db },
	refresh: () => requestPull({ DB: db }, true, 'test'),
	now: () => NOW
});
const syncs = () =>
	(db.raw.prepare(`SELECT COUNT(*) AS n FROM audit WHERE action = 'sync'`).get() as { n: number })
		.n;

describe('a rota write shows on the next load', () => {
	it('"I can\'t make it", then a leader\'s ask and a yes: the Schedule and My Sundays follow each step', async () => {
		const id = '2026-12-20';
		expect((await getService(db, id))?.slots.tradCamera).toBe('Sam');

		// Sam can't make it.
		const r = await cantMakeIt(deps(), 'Sam', id, '', TODAY);
		expect(r.ok).toBe(true);
		// The leader's Schedule (the mirror) shows the job open and Sam away, at once.
		const desk = await scheduleData(db, TODAY, 8, NOW, 'av');
		const row = desk.services.find((s) => s.id === id)!;
		expect(row.slots.tradCamera).toBe('');
		expect(row.away).toContain('Sam');
		expect(desk.gaps[`${id}:tradCamera`]).toBeTruthy();
		// Sam's own Sundays no longer list the job.
		const mine = await loadMySundays(db, 'Sam', TODAY);
		const card = [mine.next, ...mine.upcoming].find((c) => c?.id === id);
		expect(card?.jobs ?? []).toEqual([]);
		expect((mine.handedBack ?? []).map((h) => h.id)).toContain(id);

		// A leader asks someone on the cover list, and they say yes.
		const candidates = await askableFor(db, TODAY, id, 'tradCamera');
		expect(candidates.length).toBeGreaterThan(0);
		const asked = candidates[0];
		const ask = await askToCover(
			db,
			'Pat',
			{ serviceId: id, slot: 'tradCamera', asked, candidates },
			TODAY
		);
		expect(ask.ok).toBe(true);
		if (!ask.ok) return;
		const yes = await answerRequest(deps(), asked, ask.request.id, 'yes', TODAY);
		expect(yes.ok).toBe(true);
		// The leader's row is settled: the job holds the name and there is no gap to "Find cover".
		const after = await scheduleData(db, TODAY, 8, NOW, 'av');
		expect(after.services.find((s) => s.id === id)!.slots.tradCamera).toBe(asked);
		expect(after.gaps[`${id}:tradCamera`]).toBeUndefined();
	});

	it('a Creative leader puts someone on Photo: the grid shows it, and the next save is not refused', async () => {
		const id = '2026-12-20';
		expect((await getService(db, id))?.slots.photo).toBe('');
		const f = new FormData();
		f.set('id', id);
		f.set('slot', 'photo');
		f.set('value', 'Casey');
		f.set('expected', '');
		const r = await runEdit('slot', f, 'Pat', deps());
		expect(r.ok).toBe(true);
		const desk = await scheduleData(db, TODAY, 8, NOW, 'creative');
		expect(desk.services.find((s) => s.id === id)!.slots.photo).toBe('Casey');
		// The grid's own value is what the next save expects: it goes through.
		const g = new FormData();
		g.set('id', id);
		g.set('slot', 'photo');
		g.set('value', '');
		g.set('expected', 'Casey');
		expect((await runEdit('slot', g, 'Pat', deps())).ok).toBe(true);
		expect((await getService(db, id))?.slots.photo).toBe('');
	});

	it('an away day marked and taken back sticks in both stores, with no sync between', async () => {
		const day = '2026-12-27';
		const rows = () => servicesInRange(db, TODAY, '2027-02-28');
		const tile = async () =>
			availabilityTiles(await rows(), 'Sam', null, TODAY, NOW).find((t) => t.date === day)!;
		const awayCol = () =>
			(
				db.raw.prepare(`SELECT away FROM av_sundays WHERE service_id = ?`).get(day) as {
					away: string;
				}
			).away;
		expect((await tile()).state).toBe('free');
		const before = syncs();

		const mark = await saveDaysHub(
			deps(),
			'Sam',
			{ away: [day], back: [] },
			{ tiles: availabilityTiles(await rows(), 'Sam', null, TODAY, NOW), rows: await rows() },
			NOW
		);
		expect(mark.ok).toBe(true);
		expect(awayCol()).toContain('Sam');
		expect((await tile()).state).toBe('away');

		const back = await saveDaysHub(
			deps(),
			'Sam',
			{ away: [], back: [day] },
			{ tiles: availabilityTiles(await rows(), 'Sam', null, TODAY, NOW), rows: await rows() },
			NOW
		);
		expect(back.ok).toBe(true);
		// Both stores let the day go, and the page reads it as free.
		expect(awayCol()).not.toContain('Sam');
		expect(await liveAway(db, { person: 'Sam', from: day, to: day })).toEqual([]);
		expect((await tile()).state).toBe('free');
		// The rebuilds were the write's own, not a sync someone ran.
		expect(syncs()).toBe(before + 2);
	});

	it('a take-back still reaches the rota when the mirror lagged the mark (the old bug)', async () => {
		const day = '2026-12-27';
		const rows = () => servicesInRange(db, TODAY, '2027-02-28');
		const lagging = { ...deps(), refresh: undefined };
		// Marked away with no rebuild afterwards: the mirror still says Sam is free.
		await saveDaysHub(
			lagging,
			'Sam',
			{ away: [day], back: [] },
			{ tiles: availabilityTiles(await rows(), 'Sam', null, TODAY, NOW), rows: await rows() },
			NOW
		);
		const tiles = availabilityTiles(await rows(), 'Sam', null, TODAY, NOW);
		expect(tiles.find((t) => t.date === day)!.state).toBe('away'); // the hub's away_dates row
		await saveDaysHub(
			lagging,
			'Sam',
			{ away: [], back: [day] },
			{ tiles, rows: await rows() },
			NOW
		);
		const away = (
			db.raw.prepare(`SELECT away FROM av_sundays WHERE service_id = ?`).get(day) as {
				away: string;
			}
		).away;
		expect(away).not.toContain('Sam');
	});
});
