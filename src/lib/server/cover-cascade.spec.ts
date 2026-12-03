// "Ask in turn" over the real migrations (node:sqlite) and the fixture rota (placeholder names).
// The Sheet is a fake that records what it was sent; nobody is emailed or pushed by anything here.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import {
	askExpiry,
	askedBefore,
	currentStep,
	daysUntil,
	leftWords,
	waitHours
} from '#lib/cover-cascade.js';
import { isQuiet } from '#lib/push-rules.js';
import { adminQueue, queueInputFrom } from '#lib/admin-queue.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { askableFor, overviewData } from './admin-data';
import { upsertSnapshot } from './db';
import { saveHubSettings } from './hub-settings';
import { answerRequest, askToCover, myRequests, withdrawRequest } from './requests';
import { advanceAfterAnswer, runCascades, startCascade, stopCascade } from './cover-cascade';
import { cascadesFor, withSupervision } from './cover-cascade-view';
import type { Deps } from './team-actions';

// Saturday 10am church time: not quiet. The open job is eight days away.
const T0 = new Date('2026-11-21T15:00:00.000Z');
const TODAY = '2026-11-21';
const at = (h: number) => new Date(T0.getTime() + h * 3_600_000);
const OPEN = { serviceId: '2026-11-29', slot: 'tradCamera' } as const;
let db: ReturnType<typeof memoryD1>;

async function switchOn(on = true, hours = 24) {
	const r = await saveHubSettings(
		db,
		{ ...HUB_SETTINGS_DEFAULTS, coverCascade: on, coverCascadeHours: hours },
		'Ask in turn',
		'Pat'
	);
	expect(r.ok).toBe(true);
}

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

function fakeSheet() {
	const sent: Action[] = [];
	const fetcher = (async (_url: string, init: RequestInit) => {
		const body = JSON.parse(String(init.body)) as { payload: string };
		sent.push(JSON.parse(body.payload) as Action);
		return new Response(JSON.stringify({ ok: true, version: 'v2' }), {
			headers: { 'content-type': 'application/json' }
		});
	}) as unknown as typeof fetch;
	const deps: Deps = {
		db,
		sheet: { SHEET_SECRET: 'test-secret', SHEET_URL: 'https://sheet.example/exec' },
		fetcher,
		refresh: async () => {}
	};
	return { deps, sent };
}

type AskRow = { id: string; asked: string; status: string; cascade_step: number; asked_by: string };
const asks = () =>
	db.raw
		.prepare(
			`SELECT id, asked, status, cascade_step, asked_by FROM slot_requests
			 WHERE service_id = ? AND slot = ? ORDER BY asked_at, cascade_step`
		)
		.all(OPEN.serviceId, OPEN.slot) as AskRow[];
const openAsks = () => asks().filter((a) => a.status === 'open' || a.status === 'answering');
const cascade = () =>
	db.raw.prepare(`SELECT * FROM cover_cascades ORDER BY started_at DESC`).get() as {
		id: string;
		status: string;
		step: number;
		current: string;
		outcome: string;
		started_by: string;
	};
const list = () => askableFor(db, TODAY, OPEN.serviceId, OPEN.slot);

const start = (by = 'Pat', now = T0) => startCascade(db, by, OPEN, now);
const no = async (who: string, now: Date) => {
	const id = openAsks().find((a) => a.asked === who)!.id;
	const r = await answerRequest(fakeSheet().deps, who, id, 'no', TODAY, now.toISOString());
	expect(r.ok).toBe(true);
	return advanceAfterAnswer(db, id, now);
};

describe('the pure rules', () => {
	it('shortens the wait when the Sunday is close, and keeps the setting otherwise', () => {
		expect(waitHours(24, 8)).toBe(24);
		expect(waitHours(24, 3)).toBe(6);
		expect(waitHours(4, 3)).toBe(4);
		expect(waitHours(24, 1)).toBe(2);
		expect(waitHours(99, 10)).toBe(24);
	});
	it('counts days on the church clock', () => {
		expect(daysUntil(T0, '2026-11-29')).toBe(8);
		expect(daysUntil(new Date('2026-11-29T03:00:00Z'), '2026-11-29')).toBe(1);
	});
	it('never ends a turn in quiet hours', () => {
		// Saturday 6pm church time plus 6 hours lands at midnight: moved to the morning.
		const evening = new Date('2026-11-21T23:00:00.000Z');
		const end = askExpiry(evening, 6);
		expect(isQuiet(end)).toBe(false);
		expect(end.getTime()).toBeGreaterThan(evening.getTime() + 6 * 3_600_000);
		// A daytime end stays as it is.
		expect(askExpiry(T0, 2).toISOString()).toBe(at(2).toISOString());
	});
	it('words the time left and who came before', () => {
		expect(leftWords(at(5).toISOString(), T0.getTime())).toBe('5 hours left');
		expect(leftWords(at(0.2).toISOString(), T0.getTime())).toBe('under an hour left');
		const c = {
			status: 'running' as const,
			steps: [
				{ name: 'Sam', status: 'no', askedAt: '', expiresAt: '' },
				{ name: 'Jordan', status: 'expired', askedAt: '', expiresAt: '' },
				{ name: 'Pat', status: 'open', askedAt: '', expiresAt: '' }
			]
		};
		expect(currentStep(c)?.name).toBe('Pat');
		expect(askedBefore(c)).toBe('Sam (said no), Jordan (no answer)');
	});
});

describe('off by default', () => {
	it('refuses to start while the setting is off, and the overview says so', async () => {
		const r = await start();
		expect(r.ok).toBe(false);
		expect(asks()).toEqual([]);
		expect((await overviewData(db, TODAY, T0.toISOString())).inTurn).toBe(false);
	});
	it('ends a running cascade if the setting is turned off; its ask stays an ordinary ask', async () => {
		await switchOn();
		await start();
		await switchOn(false);
		expect(await runCascades(db, at(1))).toEqual([]);
		expect(cascade().status).toBe('stopped');
		expect(openAsks()).toHaveLength(1);
	});
});

describe('asking in turn', () => {
	beforeEach(() => switchOn());

	it('asks the best person first, as the leader who started it, with the setting wait', async () => {
		const names = await list();
		expect(names.length).toBeGreaterThan(1);
		const r = await start();
		expect(r).toMatchObject({ ok: true, asked: names[0] });
		const [a] = asks();
		expect(a).toMatchObject({ asked: names[0], asked_by: 'Pat', cascade_step: 1, status: 'open' });
		const exp = db.raw.prepare(`SELECT expires_at FROM slot_requests`).get() as {
			expires_at: string;
		};
		expect(exp.expires_at).toBe(at(24).toISOString());
		// A second start for the same job is refused (one running cascade, one open ask).
		expect((await start('Jordan')).ok).toBe(false);
		// And a hand ask while it runs is refused by the existing one-open-ask rule.
		const hand = await askToCover(
			db,
			'Jordan',
			{ ...OPEN, asked: names[1], candidates: names },
			TODAY,
			at(1).toISOString()
		);
		expect(hand.ok).toBe(false);
	});

	it('a no asks the next person at once; nobody is ever asked twice or two at a time', async () => {
		const names = await list();
		await start();
		expect(await no(names[0], at(1))).toEqual([names[1]]);
		expect(openAsks().map((a) => a.asked)).toEqual([names[1]]);
		expect(cascade()).toMatchObject({ status: 'running', step: 2, current: names[1] });
		// The pull right after changes nothing (the open ask is still waiting).
		expect(await runCascades(db, at(1))).toEqual([]);
		expect(openAsks()).toHaveLength(1);
	});

	it('a turn that runs out moves on from the pull', async () => {
		const names = await list();
		await start();
		expect(await runCascades(db, at(23))).toEqual([]);
		expect(await runCascades(db, at(25))).toEqual([names[1]]);
		expect(asks().map((a) => [a.asked, a.status])).toEqual([
			[names[0], 'expired'],
			[names[1], 'open']
		]);
	});

	it('two pulls at once ask one person, once', async () => {
		const names = await list();
		await start();
		await runCascades(db, at(25));
		await no(names[1], at(26)).catch(() => []);
		// Force a fresh turn to be due, then race two passes.
		db.raw
			.prepare(`UPDATE slot_requests SET expires_at = ? WHERE status = 'open'`)
			.run(at(26).toISOString());
		const both = await Promise.all([runCascades(db, at(27)), runCascades(db, at(27))]);
		expect(both.flat().length).toBeLessThanOrEqual(1);
		expect(openAsks().length).toBeLessThanOrEqual(1);
		const steps = asks().map((a) => a.cascade_step);
		expect(new Set(steps).size).toBe(steps.length);
	});

	it('a step claimed but never written (the Worker died) asks that same person, not the next', async () => {
		const names = await list();
		await start();
		await no(names[0], at(1));
		// Pretend the Worker died between the claim and the ask for step 3.
		db.raw.prepare(`UPDATE slot_requests SET status = 'no' WHERE status = 'open'`).run();
		db.raw.prepare(`UPDATE cover_cascades SET step = 3, current = ?`).run(names[2] ?? names[1]);
		const who = names[2] ?? null;
		const r = await runCascades(db, at(2));
		if (who) {
			expect(r).toEqual([who]);
			expect(openAsks()).toMatchObject([{ asked: who, cascade_step: 3 }]);
		}
	});

	it('a yes fills the slot only through setSlot, as the starter, and ends the cascade', async () => {
		const names = await list();
		await start('Pat');
		const { deps, sent } = fakeSheet();
		const id = openAsks()[0].id;
		const r = await answerRequest(deps, names[0], id, 'yes', TODAY, at(1).toISOString());
		expect(r).toMatchObject({ ok: true, filled: true });
		expect(sent).toEqual([
			expect.objectContaining({
				action: 'setSlot',
				by: 'Pat',
				id: OPEN.serviceId,
				slot: OPEN.slot,
				value: names[0],
				expected: ''
			})
		]);
		expect(await advanceAfterAnswer(db, id, at(1))).toEqual([]);
		expect(cascade()).toMatchObject({ status: 'filled' });
	});

	it('ends when the list runs out, and Needs you says nobody said yes', async () => {
		const names = await list();
		await start();
		for (let i = 0; i < names.length; i++) await no(names[i], at(1 + i));
		expect(cascade()).toMatchObject({ status: 'exhausted' });
		expect(openAsks()).toEqual([]);
		const o = await overviewData(db, TODAY, at(10).toISOString());
		const q = adminQueue(
			queueInputFrom(
				{ ...o, offers: [], signOffs: [] },
				{ enquiries: 0, day: (d) => d, sync: 'ok' }
			)
		);
		expect(q.find((i) => i.key === 'inturn-out')).toMatchObject({
			date: OPEN.serviceId,
			// Decided in place: its cover list opens from the row.
			decide: 'gap'
		});
	});

	it('ends when the job is filled another way, and closes its ask', async () => {
		await start();
		const snap = structuredClone(fixture) as Snapshot;
		const row = snap.services.find((s) => s.id === OPEN.serviceId)!;
		row.slots[OPEN.slot] = 'Somebody';
		await upsertSnapshot(db, snap);
		await runCascades(db, at(1));
		expect(cascade()).toMatchObject({ status: 'taken' });
		expect(openAsks()).toEqual([]);
	});

	it('Stop ends it and takes the open ask back; so does taking the ask back by hand', async () => {
		await start();
		const r = await stopCascade(db, 'Jordan', cascade().id, at(1));
		expect(r.ok).toBe(true);
		expect(cascade()).toMatchObject({ status: 'stopped', outcome: 'Stopped by Jordan' });
		expect(asks()[0].status).toBe('withdrawn');
		expect((await stopCascade(db, 'Jordan', cascade().id, at(1))).ok).toBe(false);

		await start('Pat', at(2));
		await withdrawRequest(db, 'Pat', openAsks()[0].id, at(3).toISOString());
		await runCascades(db, at(3));
		expect(cascade()).toMatchObject({ status: 'stopped' });
	});

	it('ends once the service is over (service-day.ts decides)', async () => {
		await start();
		await runCascades(db, new Date('2026-11-30T15:00:00.000Z'));
		expect(cascade()).toMatchObject({ status: 'over' });
		expect(openAsks()).toEqual([]);
	});

	it('asks nobody in quiet hours: the first ask waits for the morning pull', async () => {
		const names = await list();
		const night = new Date('2026-11-22T04:00:00.000Z'); // 11pm church time
		const r = await start('Pat', night);
		expect(r.ok).toBe(true);
		expect(r.asked).toBeUndefined();
		expect(asks()).toEqual([]);
		expect(await runCascades(db, new Date('2026-11-22T06:00:00.000Z'))).toEqual([]);
		expect(await runCascades(db, new Date('2026-11-22T14:00:00.000Z'))).toEqual([names[0]]);
	});

	it('a volunteer sees only their own ask, exactly as a plain ask', async () => {
		const names = await list();
		await start();
		await no(names[0], at(1));
		const mine = await myRequests(db, names[1], TODAY, at(1).toISOString());
		expect(mine).toHaveLength(1);
		expect(Object.keys(mine[0]).sort()).toEqual(
			[
				// What someone needs to decide (wave 2.1): the times, the room, who is already on
				// that service by first name, and the day the ask runs until. Nothing about the turn.
				'answerBy',
				'arrive',
				'askedBy',
				'date',
				'expiresAt',
				'id',
				'job',
				'note',
				'room',
				'service',
				'serviceId',
				'slot',
				'special',
				'time',
				'tone',
				'with'
			].sort()
		);
		expect(JSON.stringify(mine)).not.toContain(names[0]);
		expect(await myRequests(db, names[0], TODAY, at(1).toISOString())).toEqual([]);
	});

	it('shows the leader who has been asked, and prompts about supervision without skipping', async () => {
		const names = await list();
		await start();
		db.raw
			.prepare(
				`INSERT INTO minors (id, person, turns18, created_at, created_by, updated_at, updated_by)
				 VALUES (?, ?, ?, ?, ?, ?, ?)`
			)
			.run('m1', names[0], '2030-01', T0.toISOString(), 'Pat', T0.toISOString(), 'Pat');
		const views = await cascadesFor(db, [OPEN.serviceId]);
		const view = views.get(`${OPEN.serviceId}:${OPEN.slot}`)!;
		expect(currentStep(view)?.name).toBe(names[0]);
		const [marked] = await withSupervision(db, [{ date: OPEN.serviceId, cascade: view }], TODAY);
		expect(marked.cascade?.supervise).toBe(true);
		// Nobody was skipped for it.
		expect(openAsks()[0].asked).toBe(names[0]);
	});

	it('never throws out of the pull', async () => {
		const broken = {
			prepare: () => {
				throw new Error('down');
			}
		} as unknown as D1Database;
		expect(await runCascades(broken, T0)).toEqual([]);
		expect(await advanceAfterAnswer(broken, 'x', T0)).toEqual([]);
	});
});
