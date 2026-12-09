// The team area's loads and actions over the real migrations (node:sqlite) and the fixture
// rota (placeholder names). Sheet calls go to a fake Apps Script that records what it got.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getService, stepKey, ticksFor, upsertSnapshot } from './db';
import { seedChecklists } from './checklists.testutil';
import { byStart, loadMySundays, loadThisSunday } from './team-sundays';
import { applyTicks, cleanOp, loadChecklist } from './team-ticks';
import {
	cantMakeIt,
	parseNever,
	refusalWords,
	saveWishes,
	setAway,
	wishesPayload,
	type Deps,
	type WishesForm
} from './team-actions';

const TODAY = '2026-11-21';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	await seedChecklists(db);
});

/** A fake Apps Script: answers `reply` and keeps the actions it was sent. */
function fakeSheet(reply: unknown = { ok: true, version: 'v2' }) {
	const sent: Action[] = [];
	let refreshed = 0;
	const fetcher = (async (_url: string, init: RequestInit) => {
		const body = JSON.parse(String(init.body)) as { payload: string };
		sent.push(JSON.parse(body.payload) as Action);
		return new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } });
	}) as unknown as typeof fetch;
	const deps: Deps = {
		db,
		sheet: { SHEET_SECRET: 'test-secret', SHEET_URL: 'https://sheet.example/exec' },
		fetcher,
		refresh: async () => void refreshed++
	};
	return { deps, sent, refreshes: () => refreshed };
}

describe('loadMySundays', () => {
	it("finds the next row with a job, skipping a row they're away for", async () => {
		const d = await loadMySundays(db, 'Sam', TODAY);
		// Sam is away on Dec 6 and on Camera for Traditional on Dec 20.
		expect(d.next?.id).toBe('2026-12-20');
		expect(d.next?.jobs).toEqual([
			{
				slot: 'tradCamera',
				role: 'Camera',
				service: 'Traditional',
				tone: 'cam',
				time: '11:00', // after the Nov 29 swap
				arrive: '10:40', // Camera checklist: 20 minutes
				room: 'Main Sanctuary'
			}
		]);
		expect(d.upcoming.map((c) => c.id)).toEqual([
			'2026-12-06',
			'2027-01-03',
			'2027-01-10',
			'2027-01-17'
		]);
		expect(d.upcoming[0]).toMatchObject({ away: true, jobs: [] });
		expect(d.ready).toEqual({ checklistSteps: 2, checklistDone: 0 });
		expect(d.coordinators).toBe('Nathan, Josh and Leslie');
		expect(d.version).toBe(fixture.version);
	});

	it('uses the time before the swap date, and counts ticks toward getting ready', async () => {
		await applyTicks(db, 'Pat', [
			{
				serviceId: '2026-11-22',
				step: stepKey('Traditional', 'Sound', 0),
				ticked: true,
				at: '2026-11-21T10:00:00Z'
			}
		]);
		const d = await loadMySundays(db, 'Pat', TODAY);
		expect(d.next?.id).toBe('2026-11-22');
		expect(d.next?.jobs[0]).toMatchObject({ time: '9:30', arrive: '8:45' });
		expect(d.next?.when).toBe('Tomorrow');
		expect(d.ready).toEqual({ checklistSteps: 4, checklistDone: 1 });
	});

	it('has no next Sunday for someone not on a job', async () => {
		const d = await loadMySundays(db, 'Drew', TODAY);
		expect(d.next).toBeNull();
		expect(d.ready).toBeNull();
		expect(d.upcoming).toEqual([]);
	});
});

describe('loadThisSunday', () => {
	it('shows both services for the next service day, earliest first, you marked, not-needed jobs left out', async () => {
		const t = await loadThisSunday(db, 'Pat', TODAY);
		expect(t.date).toBe('2026-11-22');
		expect(t.rows).toHaveLength(1);
		// Before the swap date Traditional (9:30) comes before Contemporary (11:00).
		const [trad, cont] = t.rows[0].groups;
		expect(cont).toMatchObject({ title: 'Contemporary', kind: 'svcC', time: '11:00' });
		expect(cont.members.map((m) => `${m.role}:${m.name}`)).toEqual([
			'Sound:Jordan',
			'ProPresenter:Lee'
		]);
		expect(trad).toMatchObject({
			title: 'Traditional',
			kind: 'svcT',
			time: '9:30',
			room: 'Main Sanctuary'
		});
		// Camera is "—" (not needed) that day.
		expect(trad.members.map((m) => m.role)).toEqual(['Stream', 'Sound', 'ProPresenter']);
		expect(trad.members.find((m) => m.you)?.role).toBe('Sound');
		// A volunteer's load carries how many are away, never who.
		expect(t.rows[0].away).toEqual([]);
		expect(t.rows[0].awayCount).toBe(1);
		expect(JSON.stringify(t)).not.toContain('Riley');
		expect(t.people.map((p) => p.name)).toEqual(['Morgan', 'Pat', 'Robin', 'Jordan', 'Lee']);
	});
	it('names who is away only when the page says its reader has rota.read', async () => {
		const t = await loadThisSunday(db, 'Pat', TODAY, { awayNames: true });
		expect(t.rows[0].away).toEqual(['Riley']);
		expect(t.rows[0].awayCount).toBe(1);
	});
	it('orders groups by start time, untimed ones last', () => {
		const g = (title: string, time: string | null) =>
			({ title, kind: 'svcC', time, room: '', members: [] }) as Parameters<typeof byStart>[0];
		const sorted = [g('C', '11:00'), g('Special', null), g('T', '9:30')].sort(byStart);
		expect(sorted.map((x) => x.title)).toEqual(['T', 'C', 'Special']);
		// After the swap: Contemporary at 9:00 leads.
		expect([g('T', '11:00'), g('C', '9:00')].sort(byStart).map((x) => x.title)).toEqual(['C', 'T']);
	});

	it('marks a needed job and lists standby', async () => {
		const t = await loadThisSunday(db, 'Sam', '2026-11-23');
		expect(t.date).toBe('2026-11-29');
		const trad = t.rows[0].groups.find((g) => g.kind === 'svcT')!;
		expect(trad.members.find((m) => m.role === 'Camera')).toMatchObject({ needed: true, name: '' });
		expect(t.rows[0].standby).toBe('Riley');
		expect(t.people.at(-1)).toEqual({ name: 'Riley', tone: 'none', you: false });
	});

	it('shows every row of a day with two special services', async () => {
		const t = await loadThisSunday(db, 'Pat', '2026-12-21');
		expect(t.date).toBe('2026-12-24');
		expect(t.rows.map((r) => r.id)).toEqual(['2026-12-24', '2026-12-24#2']);
		expect(t.rows[0].groups).toHaveLength(1); // the Contemporary jobs are all "—"
		expect(t.rows[0].groups[0]).toMatchObject({
			title: 'Christmas Eve, one service at 5:00 pm',
			time: null
		});
	});

	it('is empty when nothing is coming up', async () => {
		const t = await loadThisSunday(db, 'Pat', '2030-01-01');
		expect(t).toMatchObject({ date: null, rows: [], people: [] });
	});
});

describe('checklist ticks', () => {
	const step = stepKey('Traditional', 'Sound', 1);

	it('cleans ops from the browser and refuses junk', () => {
		const now = Date.parse('2026-11-21T12:00:00Z');
		expect(
			cleanOp({ serviceId: '2026-11-22', step, ticked: true, at: '2026-11-21T11:00:00Z' }, now)
		).toEqual({
			serviceId: '2026-11-22',
			step,
			ticked: true,
			at: '2026-11-21T11:00:00.000Z'
		});
		// A phone clock far ahead is clamped to now plus five minutes.
		expect(
			cleanOp({ serviceId: '2026-11-22', step, ticked: true, at: '2027-01-01T00:00:00Z' }, now)?.at
		).toBe('2026-11-21T12:05:00.000Z');
		expect(
			cleanOp({ serviceId: "x'; drop", step, ticked: true, at: '2026-11-21T11:00:00Z' })
		).toBeNull();
		expect(
			cleanOp({ serviceId: '2026-11-22', step: 'Traditional|Coffee|0', ticked: true, at: 'now' })
		).toBeNull();
		expect(
			cleanOp({ serviceId: '2026-11-22', step, ticked: 'yes', at: '2026-11-21T11:00:00Z' })
		).toBeNull();
		expect(cleanOp(null)).toBeNull();
	});

	it('saves only ticks for your own jobs, and the newest change wins', async () => {
		const r = await applyTicks(db, 'Pat', [
			{ serviceId: '2026-11-22', step, ticked: true, at: '2026-11-21T10:00:00Z' },
			// Not Pat's job that day:
			{
				serviceId: '2026-11-22',
				step: stepKey('Contemporary', 'Sound', 0),
				ticked: true,
				at: '2026-11-21T10:00:00Z'
			},
			// Past the end of the Sound checklist (4 steps):
			{
				serviceId: '2026-11-22',
				step: stepKey('Traditional', 'Sound', 9),
				ticked: true,
				at: '2026-11-21T10:00:00Z'
			},
			{ serviceId: '2099-01-01', step, ticked: true, at: '2026-11-21T10:00:00Z' }
		]);
		expect(r).toEqual({ applied: 1, rejected: 3 });
		expect(await ticksFor(db, 'Pat', '2026-11-22')).toEqual([step]);

		// An untick queued offline earlier than the tick loses; a later one wins.
		await applyTicks(db, 'Pat', [
			{ serviceId: '2026-11-22', step, ticked: false, at: '2026-11-21T09:00:00Z' }
		]);
		expect(await ticksFor(db, 'Pat', '2026-11-22')).toEqual([step]);
		await applyTicks(db, 'Pat', [
			{ serviceId: '2026-11-22', step, ticked: false, at: '2026-11-21T11:00:00Z' }
		]);
		expect(await ticksFor(db, 'Pat', '2026-11-22')).toEqual([]);
		await applyTicks(db, 'Pat', [
			{ serviceId: '2026-11-22', step, ticked: true, at: '2026-11-21T12:00:00Z' }
		]);
		expect(await ticksFor(db, 'Pat', '2026-11-22')).toEqual([step]);
	});

	it('keeps ticks through a sync (app-owned)', async () => {
		await applyTicks(db, 'Pat', [
			{ serviceId: '2026-11-22', step, ticked: true, at: '2026-11-21T10:00:00Z' }
		]);
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		expect(await ticksFor(db, 'Pat', '2026-11-22')).toEqual([step]);
	});

	it("loads the next Sunday's checklists with ticks, or the one asked for", async () => {
		await applyTicks(db, 'Sam', [
			{
				serviceId: '2027-01-03',
				step: stepKey('Contemporary', 'ProPresenter', 1),
				ticked: true,
				at: '2026-11-21T10:00:00Z'
			}
		]);
		const next = await loadChecklist(db, 'Sam', TODAY, null);
		expect(next.card?.id).toBe('2026-12-20');
		expect(next.lists.map((l) => `${l.service}/${l.role}`)).toEqual(['Traditional/Camera']);
		expect(next.others.map((o) => o.id)).toEqual(['2027-01-03', '2027-01-10', '2027-01-17']);

		const jan = await loadChecklist(db, 'Sam', TODAY, '2027-01-03');
		expect(jan.lists[0]).toMatchObject({ role: 'ProPresenter', tone: 'pp', minutes: 30 });
		expect(jan.lists[0].steps.map((s) => s.done)).toEqual([false, true]);

		// A row they are only away for is not a checklist.
		expect((await loadChecklist(db, 'Sam', TODAY, '2026-12-06')).card?.id).toBe('2026-12-20');
		expect(await loadChecklist(db, 'Drew', TODAY, null)).toEqual({
			card: null,
			lists: [],
			others: []
		});
	});
});

describe('the checklist after your services are over', () => {
	it("starts from the next Sunday once today's packed down, and says so", async () => {
		const day = '2026-11-22';
		// 9:00 am church time: the day is still on, so the checklist is today's.
		const morning = await loadChecklist(db, 'Pat', day, null, new Date('2026-11-22T14:00:00Z'));
		expect(morning.card?.id).toBe(day);
		expect(morning.servedToday).toBeUndefined();
		// 6:00 pm: both services are over, so it moves on, and asking for today's by id still works.
		const evening = new Date('2026-11-22T23:00:00Z');
		const after = await loadChecklist(db, 'Pat', day, null, evening);
		expect(after.card?.id).not.toBe(day);
		expect(after.servedToday).toBe(true);
		expect((await loadChecklist(db, 'Pat', day, day, evening)).card?.id).toBe(day);
	});
});

describe('cantMakeIt', () => {
	it('sends the action as the signed-in person, then refreshes', async () => {
		const f = fakeSheet();
		const r = await cantMakeIt(f.deps, 'Pat', '2026-11-22', '  Away visiting family  ', TODAY);
		expect(r).toEqual({ ok: true, message: 'Thanks for telling us.' });
		expect(f.sent).toEqual([
			{
				action: 'cantMakeIt',
				by: 'Pat',
				id: '2026-11-22',
				expected: 'tradSound',
				note: 'Away visiting family'
			}
		]);
		expect(f.refreshes()).toBe(1);
		const audit = db.raw.prepare(`SELECT who, action FROM audit WHERE action = 'cantMakeIt'`).all();
		expect(audit).toEqual([{ who: 'Pat', action: 'cantMakeIt' }]);
	});

	it("shows what the rota says now when you're no longer on that row", async () => {
		const f = fakeSheet();
		const r = await cantMakeIt(f.deps, 'Sam', '2026-11-22', '', TODAY);
		expect(r).toEqual({
			ok: false,
			message: 'Someone changed this, here is what it says now.',
			current: 'Sunday, November 22: you are not on a job.'
		});
		expect(f.sent).toEqual([]);
	});

	it('shows a refusal from the Sheet with the current value, and does not refresh', async () => {
		const f = fakeSheet({ ok: false, reason: 'stale', current: '' });
		const r = await cantMakeIt(f.deps, 'Pat', '2026-11-22', '', TODAY);
		expect(r).toEqual({
			ok: false,
			message: 'Someone changed this, here is what it says now.',
			current: 'Sunday, November 22: you are on Sound, Traditional.'
		});
		expect(f.refreshes()).toBe(0);
	});

	it('refuses past and unknown rows without calling the Sheet', async () => {
		const f = fakeSheet();
		expect(await cantMakeIt(f.deps, 'Pat', '2026-11-22', '', '2026-11-23')).toMatchObject({
			ok: false,
			message: 'That Sunday has already happened.'
		});
		expect(await cantMakeIt(f.deps, 'Pat', 'nope', '', TODAY)).toMatchObject({ ok: false });
		expect(f.sent).toEqual([]);
	});

	it('says plainly when no Sheet is connected (fixture mode)', async () => {
		const r = await cantMakeIt({ db, sheet: { SHEET_SECRET: '' } }, 'Pat', '2026-11-22', '', TODAY);
		expect(r).toMatchObject({
			ok: false,
			message: 'The rota is not connected here, so nothing was changed.'
		});
	});
});

describe('setAway', () => {
	it('marks and unmarks away on a free day', async () => {
		const f = fakeSheet();
		expect(await setAway(f.deps, 'Sam', '2026-11-29', true, TODAY)).toEqual({
			ok: true,
			message: 'Saved: away on Sunday, November 29.'
		});
		expect(f.sent).toEqual([
			{ action: 'setAway', by: 'Sam', id: '2026-11-29', person: 'Sam', away: true }
		]);
		expect(await setAway(f.deps, 'Sam', '2026-12-06', false, TODAY)).toMatchObject({ ok: true });
		expect(f.sent[1]).toMatchObject({ away: false, id: '2026-12-06' });
	});

	it("sends nothing when it's already so, and points a day with a job to can't make it", async () => {
		const f = fakeSheet();
		expect(await setAway(f.deps, 'Sam', '2026-12-06', true, TODAY)).toEqual({
			ok: true,
			message: 'Already saved.'
		});
		const busy = await setAway(f.deps, 'Sam', '2026-12-20', true, TODAY);
		expect(busy.ok).toBe(false);
		expect(busy.message).toContain("I can't make it");
		expect(f.sent).toEqual([]);
	});

	it('shows the current state when the Sheet refuses', async () => {
		const f = fakeSheet({ ok: false, reason: 'locked' });
		expect(await setAway(f.deps, 'Sam', '2026-11-29', true, TODAY)).toEqual({
			ok: false,
			message: 'The rota is busy for a moment. Please try again.',
			current: 'Sunday, November 29: you are not on a job.'
		});
	});
});

describe('wishes', () => {
	const form = (o: Partial<WishesForm> = {}): WishesForm => ({
		services: 'Both',
		maxPerMonth: '2',
		best: 'Email',
		never: ['3rd', '1st'],
		notRunning: true,
		with: 'Pat and Jordan',
		notWith: '',
		fav: 'Sound',
		...o
	});

	it('builds the Sheet payload in its own formats', () => {
		const choices = structuredClone(fixture.choices);
		expect(wishesPayload(form(), choices, ['Pat', 'Jordan'])).toEqual({
			ok: true,
			fields: {
				services: 'Both',
				maxPerMonth: '2',
				best: 'Email',
				prefs: {
					never: '1st, 3rd',
					notRunning: 'Yes',
					with: 'Pat, Jordan',
					notWith: '',
					fav: 'Sound'
				}
			}
		});
		expect(wishesPayload(form({ maxPerMonth: '9' }), choices, [])).toMatchObject({ ok: false });
		expect(wishesPayload(form({ fav: 'Coffee' }), choices, ['Pat', 'Jordan'])).toMatchObject({
			ok: false
		});
		expect(wishesPayload(form({ notWith: 'Zed' }), choices, ['Pat', 'Jordan'])).toEqual({
			ok: false,
			message: 'Not with: Zed is not a rota name.'
		});
		expect(parseNever('1st, 3rd Sundays')).toEqual(['1st', '3rd']);
	});

	it('saves through setMyWishes as yourself', async () => {
		const f = fakeSheet();
		const r = await saveWishes(f.deps, 'Sam', form());
		expect(r.ok).toBe(true);
		expect(f.sent[0]).toMatchObject({ action: 'setMyWishes', by: 'Sam', services: 'Both' });
		expect(f.sent[0]).not.toHaveProperty('person');
		expect(f.refreshes()).toBe(1);
	});

	it('shows what the Roster says now on a refusal', async () => {
		const f = fakeSheet({
			ok: false,
			reason: 'invalid',
			message: 'never must look like "1st, 3rd"'
		});
		const r = await saveWishes(f.deps, 'Sam', form());
		expect(r.ok).toBe(false);
		expect(r.message).toBe('The rota did not accept that: never must look like "1st, 3rd"');
		expect(!r.ok && r.current).toMatch(/^Services: /);
	});
});

describe('refusalWords', () => {
	it('has plain words for every reason', () => {
		for (const reason of [
			'stale',
			'not_found',
			'locked',
			'unreachable',
			'invalid',
			'forbidden',
			'expired'
		] as const) {
			expect(refusalWords({ ok: false, reason }).length).toBeGreaterThan(10);
		}
	});
});

it('getService still reads the row the actions check', async () => {
	expect((await getService(db, '2026-11-22'))?.slots.tradSound).toBe('Pat');
});
