// The live run's state machine over the real migrations (node:sqlite): start, standby, go,
// back, jump, take over, idempotence, the stale end, pre-flight, flags, the summary and the
// finished boards. Placeholder names only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ORDERS } from '#lib/content/order.js';

// Calling a service is shelved (src/lib/sunday-shelf.ts). The feature keeps its tests: these
// run with the shelf lifted, and sunday-shelf.spec.ts covers what the shelf hides.
vi.mock('#lib/sunday-shelf.js', () => ({
	SHELVED_SUNDAY: [],
	SHELVED_ADMIN: [],
	sundayShelved: () => false
}));

import { runItems } from '#lib/live-run.js';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil.js';
import { upsertSnapshot } from './db.js';
import { phaseOf } from './live-board.js';
import { lastRunSummary } from './live-summary.js';
import { liveState } from './live-view.js';
import { publish } from './documents.js';
import { getUsualOrder, saveOrder } from './order-docs.js';
import { defaultOrder, metaFromOrder } from '#lib/order-doc.js';
import {
	back,
	clearFlag,
	currentRun,
	endRun,
	endsAt,
	getRun,
	go,
	heartbeat,
	preflightOn,
	raiseFlag,
	resumeRun,
	saveReport,
	setPreflight,
	setStandby,
	startRun,
	takeOver,
	visitsOf
} from './live.js';

const DATE = '2026-11-29';
/** 9:00 am church time (EST) is 14:00 UTC. */
const at = (minutes: number, seconds = 0) => new Date(Date.UTC(2026, 10, 29, 14, minutes, seconds));
const plan = {
	date: DATE,
	service: 'Traditional' as const,
	serviceId: DATE,
	order: ORDERS.Traditional,
	time: '9:00'
};
const count = runItems(ORDERS.Traditional).length;

let db: D1Database;
let id: string;

beforeEach(async () => {
	db = memoryD1();
	const r = await startRun(db, 'Sam', plan, at(0));
	if (!r.ok) throw new Error(r.message);
	id = r.run.id;
});

const run = async (now = at(5)) => (await getRun(db, id, now))!;

describe('start', () => {
	it('begins on the first item, called by whoever started it', async () => {
		const r = await run();
		expect([r.state, r.current, r.standby, r.caller, r.startedBy]).toEqual([
			'live',
			0,
			null,
			'Sam',
			'Sam'
		]);
		expect(await visitsOf(db, id)).toEqual([
			{ seq: 1, item: 0, startedAt: at(0).toISOString(), leftAt: null }
		]);
	});

	it('refuses a second live service, another day and an empty order', async () => {
		const second = await startRun(db, 'Pat', { ...plan, service: 'Contemporary' }, at(1));
		expect(second.ok === false && second.reason).toBe('busy');
		await endRun(db, 'Pat', id, at(2));
		const day = await startRun(db, 'Sam', { ...plan, date: '2026-12-06' }, at(3));
		expect(day.ok).toBe(false);
		const empty = await startRun(
			db,
			'Sam',
			{ ...plan, order: { ...ORDERS.Traditional, sections: [] } },
			at(3)
		);
		expect(empty.ok).toBe(false);
	});
});

describe('standby, go, back and jump', () => {
	it('stands by, goes, goes back and jumps, keeping a real timeline', async () => {
		expect((await setStandby(db, 'Sam', id, 0, 1, at(1))).ok).toBe(true);
		expect((await run()).standby).toBe(1);
		expect((await go(db, 'Sam', id, 0, 1, at(2))).ok).toBe(true);
		expect([(await run()).current, (await run()).standby]).toEqual([1, null]);
		expect((await back(db, 'Sam', id, 1, at(3))).ok).toBe(true);
		expect((await run()).current).toBe(0);
		expect((await go(db, 'Sam', id, 0, 5, at(4))).ok).toBe(true);
		expect((await visitsOf(db, id)).map((v) => [v.item, !!v.leftAt])).toEqual([
			[0, true],
			[1, true],
			[0, true],
			[5, false]
		]);
		expect((await run()).rev).toBe(5);
	});

	it('cannot skip an item on a double tap or a retry', async () => {
		const [a, b] = [await go(db, 'Sam', id, 0, 1, at(1)), await go(db, 'Sam', id, 0, 1, at(1, 1))];
		expect(a.ok).toBe(true);
		expect(b.ok === false && b.reason).toBe('moved');
		expect((await run()).current).toBe(1);
		expect(await visitsOf(db, id)).toHaveLength(2);
		const stale = await setStandby(db, 'Sam', id, 0, 3, at(2));
		expect(stale.ok === false && stale.reason).toBe('moved');
	});

	it('keeps the order it started with when the usual order is edited mid-run', async () => {
		const before = await run();
		// A coordinator removes most items and renames the first one, then publishes.
		const rows = metaFromOrder(defaultOrder('Traditional')).items.map((i, k) =>
			k === 0 ? { ...i, title: 'Renamed opening' } : k > 2 ? { ...i, archived: true } : i
		);
		const saved = await saveOrder(db, 'Traditional', rows, 'Shorter order', 'Pat');
		if (!saved.ok) throw new Error('save failed');
		expect((await publish(db, saved.doc.id, 'Pat')).ok).toBe(true);
		const next = await getUsualOrder(db, 'Traditional');
		expect(runItems(next).map((i) => i.title)[0]).toBe('Renamed opening');
		expect(runItems(next)).toHaveLength(3);
		// The run still has every item, by the same guarded moves.
		const after = await run();
		expect(after.order).toEqual(before.order);
		expect(runItems(after.order)).toHaveLength(count);
		expect((await go(db, 'Sam', id, 0, count - 1, at(2))).ok).toBe(true);
		expect((await run()).current).toBe(count - 1);
	});

	it('refuses anyone who is not calling, and items that are not there', async () => {
		const other = await go(db, 'Pat', id, 0, 1, at(1));
		expect(other.ok === false && other.reason).toBe('not-caller');
		for (const to of [-1, 0, count + 1, 1.5])
			expect((await go(db, 'Sam', id, 0, to, at(1))).ok).toBe(false);
		expect((await back(db, 'Sam', id, 0, at(1))).ok).toBe(false);
		expect((await run()).current).toBe(0);
	});

	it('ends on the last item’s Go, once', async () => {
		await go(db, 'Sam', id, 0, count - 1, at(1));
		expect((await go(db, 'Sam', id, count - 1, count, at(2))).ok).toBe(true);
		const r = await run();
		expect([r.state, r.endReason, r.current]).toEqual(['ended', 'last', count - 1]);
		expect((await visitsOf(db, id)).every((v) => v.leftAt)).toBe(true);
		const again = await go(db, 'Sam', id, count - 1, count, at(3));
		expect(again.ok === false && again.reason).toBe('gone');
	});
});

describe('one caller at a time', () => {
	it('hands the call over only against the caller that was shown, and records it', async () => {
		const crossed = await takeOver(db, 'Pat', id, 'Alex', at(1));
		expect(crossed.ok).toBe(false);
		expect((await takeOver(db, 'Pat', id, 'Sam', at(2))).ok).toBe(true);
		const r = await run();
		expect(r.caller).toBe('Pat');
		expect(r.takeovers).toEqual([{ at: at(2).toISOString(), from: 'Sam', to: 'Pat' }]);
		const old = await go(db, 'Sam', id, 0, 1, at(3));
		expect(old.ok === false && old.reason).toBe('not-caller');
		expect((await go(db, 'Pat', id, 0, 1, at(3))).ok).toBe(true);
		const { results } = await db
			.prepare(`SELECT action FROM audit ORDER BY id`)
			.all<{ action: string }>();
		expect(results.map((a) => a.action)).toContain('live.takeover');
	});

	it('lets any leader end it', async () => {
		expect((await endRun(db, 'Pat', id, at(1))).ok).toBe(true);
		const r = await run();
		expect([r.endReason, r.endedBy]).toEqual(['ended', 'Pat']);
		expect((await endRun(db, 'Pat', id, at(2))).ok).toBe(false);
	});

	it('takes an End back within two minutes, on the item it was on', async () => {
		expect((await go(db, 'Sam', id, 0, 3, at(1))).ok).toBe(true);
		expect((await endRun(db, 'Sam', id, at(2))).ok).toBe(true);
		const back = await resumeRun(db, 'Pat', id, at(3));
		expect(back.ok).toBe(true);
		const r = await run(at(3));
		expect([r.state, r.current, r.caller, r.endedAt, r.endReason]).toEqual([
			'live',
			3,
			'Pat',
			null,
			null
		]);
		const visits = await visitsOf(db, id);
		expect(visits.at(-1)?.leftAt).toBeNull();
		// A second take-back, or one after two minutes, does nothing.
		expect((await resumeRun(db, 'Pat', id, at(3, 10))).ok).toBe(false);
		await endRun(db, 'Pat', id, at(4));
		const late = await resumeRun(db, 'Pat', id, at(7));
		expect(late.ok === false && late.reason).toBe('invalid');
	});

	it('will not take an End back while another service is live', async () => {
		await endRun(db, 'Sam', id, at(1));
		const other = await startRun(db, 'Pat', { ...plan, service: 'Contemporary' }, at(2));
		expect(other.ok).toBe(true);
		const r = await resumeRun(db, 'Sam', id, at(2, 30));
		expect(r.ok === false && r.reason).toBe('busy');
	});

	it('knows when the caller has gone quiet and come back', async () => {
		const seen = async (now: Date) =>
			(await liveState(db, { rota: 'Jordan', roles: ['volunteer'] }, now)).run!.callerAway;
		expect(await seen(at(0, 10))).toBe(false);
		expect(await seen(at(0, 40))).toBe(true);
		expect(await heartbeat(db, 'Sam', id, at(0, 41))).toEqual({ ok: true, wasAway: true });
		expect(await seen(at(0, 45))).toBe(false);
		expect((await heartbeat(db, 'Pat', id, at(0, 46))).ok).toBe(false);
	});
});

describe('the stale end', () => {
	it('waits for pack down on the day, and never less than a whole service', () => {
		// 9:00 start + 75 live + 30 pack = 10:45 church time.
		expect(endsAt(at(-30), DATE, '9:00')).toBe(at(105).toISOString());
		// Started very late: a service and pack down from Start.
		expect(endsAt(at(60), DATE, '9:00')).toBe(at(165).toISOString());
		expect(endsAt(at(0), DATE, null)).toBe(at(105).toISOString());
	});

	it('ends itself at that time, whoever looks first', async () => {
		expect((await currentRun(db, at(104)))!.state).toBe('live');
		const r = (await currentRun(db, at(106)))!;
		expect([r.state, r.endReason, r.endedAt]).toEqual(['ended', 'stale', at(105).toISOString()]);
		const late = await go(db, 'Sam', id, 0, 1, at(107));
		expect(late.ok === false && late.reason).toBe('gone');
	});
});

describe('who is told what', () => {
	it('shows flags to callers and to whoever raised one, first names only', async () => {
		await raiseFlag(db, 'Jordan K', 'Sound', at(1));
		await raiseFlag(db, 'Jordan K', 'Sound', at(2));
		const as = (rota: string, roles: ('volunteer' | 'coordinator' | 'worship' | 'guest')[]) =>
			liveState(db, { rota, roles }, at(3));
		const caller = await as('Sam', ['coordinator']);
		expect(caller.flags).toEqual([
			{ id: expect.any(String), first: 'Jordan', job: 'Sound', item: 0, mine: false }
		]);
		expect(caller.run!.youAreCaller).toBe(true);
		expect((await as('Lee', ['volunteer'])).flags).toEqual([]);
		expect((await as('Jordan K', ['volunteer'])).flags[0].mine).toBe(true);
		// A worship-team name typed by an admin never matches a Roster person.
		expect((await as('Jordan K', ['guest', 'worship'])).flags).toEqual([]);
		const flag = caller.flags[0].id;
		expect(await clearFlag(db, 'Lee', flag, true, at(4))).toBe(false);
		expect(await clearFlag(db, 'Sam', flag, false, at(4))).toBe(true);
		expect((await as('Sam', ['coordinator'])).flags).toEqual([]);
	});

	it('keeps pre-flight per person and service, ready also meaning here', async () => {
		await setPreflight(db, 'Jordan', DATE, 'Traditional', 'ready', at(-20));
		await setPreflight(db, 'Pat', DATE, 'Traditional', 'here', at(-20));
		await setPreflight(db, 'Pat', DATE, 'Traditional', 'ready', at(-10));
		await setPreflight(db, 'Pat', DATE, 'Traditional', 'not-ready', at(-5));
		const rows = await preflightOn(db, DATE);
		expect(rows.map((r) => [r.person, r.hereAt === at(-20).toISOString(), !!r.readyAt])).toEqual([
			['Jordan', true, true],
			['Pat', true, false]
		]);
	});

	it('reads a finished or packed-down service as done', () => {
		expect(phaseOf(at(-180), DATE, '9:00', null)).toBe('before');
		expect(phaseOf(at(-60), DATE, '9:00', null)).toBe('preflight');
		expect(phaseOf(at(50), DATE, '9:00', 'live')).toBe('live');
		expect(phaseOf(at(50), DATE, '9:00', 'ended')).toBe('done');
		expect(phaseOf(at(105), DATE, '9:00', null)).toBe('done');
		expect(phaseOf(at(-60), '2026-12-06', '9:00', null)).toBe('before');
	});
});

describe('afterwards', () => {
	it('summarises the run with its faults and report, and no names', async () => {
		await go(db, 'Sam', id, 0, 2, at(2));
		await db
			.prepare(
				`INSERT INTO faults (id, what, happened_at, stopping, person, created_at, updated_at,
				 updated_by) VALUES ('f1', 'No sound at the desk', '2026-11-29T09:03', 1, 'Jordan', ?1, ?1,
				 'Jordan')`
			)
			.bind(at(3).toISOString())
			.run();
		expect((await saveReport(db, 'Sam', id, { good: 'x' }, at(4))).ok).toBe(false);
		await endRun(db, 'Sam', id, at(10));
		expect((await saveReport(db, 'Sam', id, { good: ' Smooth ', fix: 3 }, at(11))).ok).toBe(true);
		const s = (await lastRunSummary(db, at(12)))!;
		expect([s.minutes, s.planned, s.reached, s.skipped.length]).toEqual([10, count, 2, count - 2]);
		expect(s.report).toEqual({ good: 'Smooth', bad: '', fix: '' });
		expect(s.faults).toEqual([
			{
				id: 'f1',
				what: 'No sound at the desk',
				item: 2,
				itemTitle: runItems(ORDERS.Traditional)[2].title,
				stopping: true,
				fixed: false
			}
		]);
		expect(JSON.stringify(s)).not.toMatch(/Sam|Jordan/);
	});

	it('has nothing to say before any service was called', async () => {
		expect(await lastRunSummary(memoryD1(), at(0))).toBeNull();
	});

	it('changes nothing outside its own tables', async () => {
		const before = async () =>
			Promise.all(
				['services', 'confirmations', 'checklist_ticks', 'faults'].map(async (t) =>
					db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>()
				)
			);
		const was = await before();
		await go(db, 'Sam', id, 0, 1, at(1));
		await setPreflight(db, 'Sam', DATE, 'Traditional', 'ready', at(1));
		await endRun(db, 'Sam', id, at(2));
		expect(await before()).toEqual(was);
	});
});

describe('the strip of stations', () => {
	it('lists every job on the service for the caller, following once a screen has asked', async () => {
		const rota = memoryD1();
		await upsertSnapshot(rota, structuredClone(fixture) as unknown as Snapshot);
		const started = await startRun(rota, 'Sam', plan, at(0));
		if (!started.ok) throw new Error(started.message);
		const caller = { rota: 'Sam', roles: ['coordinator'] as ('coordinator' | 'volunteer')[] };
		const first = await liveState(rota, caller, at(1));
		// Nobody has a screen open yet; the open job shows as needed, with no name.
		expect(first.stations.map((s) => [s.role, s.first, s.following])).toEqual([
			['Stream', 'Lee', false],
			['Sound', 'Jordan', false],
			['ProPresenter', 'Alex', false],
			['Camera', '', false]
		]);
		// Jordan's screen asks for the state: Sound is following. A volunteer never gets the strip.
		const jordan = await liveState(rota, { rota: 'Jordan', roles: ['volunteer'] }, at(2, 40));
		expect(jordan.stations).toEqual([]);
		const next = await liveState(rota, caller, at(3));
		expect(next.stations.find((s) => s.role === 'Sound')?.following).toBe(true);
		// Half a minute of silence and the lamp goes out again.
		const later = await liveState(rota, caller, at(4));
		expect(later.stations.find((s) => s.role === 'Sound')?.following).toBe(false);
	});
});
