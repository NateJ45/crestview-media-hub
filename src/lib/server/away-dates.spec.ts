// Away dates, hub first (AWAY_HUB): saving, a Sheet refusal, repeat patterns, the difference
// check and the switch being off. Over the fixture rota (placeholder names) with a fake Sheet:
// nothing here can reach a real one, so nobody is emailed.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { awayHubOn, covers, differences, hubAwayByRow, sundayOfMonth } from '#lib/away-dates.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { addDays, listPeople, servicesInRange, sundaysFor, upsertSnapshot } from './db';
import { addAway, endAway, hubAway, liveAway } from './away-store';
import {
	adoptAllFromSheet,
	adoptSheetDay,
	awayDifferences,
	awayForQueue,
	endHubDay,
	lastAwayCheck,
	maybeCheckAway,
	sendHubDay,
	withHubWishes
} from './away-dates';
import { endMine, saveDaysHub, saveStretch, saveWeeksHub, availabilityTiles } from './availability';
import { setAway } from './team-actions';
import { SELF_LIMITS } from './self-limits';
import { runEdit } from './admin-actions';

const TODAY = '2026-11-23';
const NOW = new Date('2026-11-23T15:00:00.000Z');
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	hubAway.set(false);
});
afterEach(() => hubAway.set(false));

/** A fake Sheet: records every action, says yes (or no, with `refuse`). */
function fakeSheet(refuse = false) {
	const sent: Action[] = [];
	const fetcher = (async (_url: string, init: RequestInit) => {
		sent.push(JSON.parse((JSON.parse(String(init.body)) as { payload: string }).payload));
		const body = refuse ? { ok: false, reason: 'locked' } : { ok: true, version: 'v2' };
		return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
	}) as unknown as typeof fetch;
	const sheet = { SHEET_SECRET: 'test-secret', SHEET_URL: 'https://sheet.example/exec' };
	return { sent, deps: { db, sheet, fetcher }, team: { db, sheet, fetcher } };
}

const rowsAhead = () => servicesInRange(db, TODAY, addDays(TODAY, 400));

describe('the switch', () => {
	it('is on only for exactly "on"', () => {
		expect(awayHubOn({})).toBe(false);
		expect(awayHubOn({ AWAY_HUB: 'yes' })).toBe(false);
		expect(awayHubOn({ AWAY_HUB: 'ON' })).toBe(false);
		expect(awayHubOn({ AWAY_HUB: 'on' })).toBe(true);
	});

	it('off: readers see the Sheet only, even with hub rows stored', async () => {
		await addAway(db, {
			person: 'Pat',
			kind: 'date',
			from: '2026-11-29',
			to: '2026-11-29',
			by: 'Pat',
			source: 'self'
		});
		const [row] = await servicesInRange(db, '2026-11-29', '2026-11-29');
		expect(row.away).not.toContain('Pat');
		expect((await sundaysFor(db, 'Pat', TODAY)).some((s) => s.away)).toBe(false);
		hubAway.set(true);
		const [joined] = await servicesInRange(db, '2026-11-29', '2026-11-29');
		expect(joined.away).toContain('Pat');
		expect((await sundaysFor(db, 'Pat', TODAY)).find((s) => s.away)?.service.date).toBe(
			'2026-11-29'
		);
	});

	it('off: "Mark away" stores nothing in the hub', async () => {
		const s = fakeSheet();
		const r = await setAway({ ...s.team, hubAway: false }, 'Pat', '2026-11-29', true, TODAY);
		expect(r.ok).toBe(true);
		expect(s.sent).toHaveLength(1);
		expect(await liveAway(db)).toEqual([]);
	});

	it('off: the nightly check does nothing and Needs you counts nothing', async () => {
		await maybeCheckAway(db, false, NOW);
		expect(await lastAwayCheck(db)).toBeNull();
		expect(await awayForQueue(db)).toBe(0);
	});
});

describe('patterns', () => {
	it('knows which Sunday of the month a date is', () => {
		expect(sundayOfMonth('2026-12-06')).toBe(1);
		expect(sundayOfMonth('2026-12-27')).toBe(4);
		expect(sundayOfMonth('2026-12-24')).toBe(0);
	});

	it('a stretch covers every day in it; a dated Nth only its Sundays; a wish no day', () => {
		const july = { kind: 'range', from: '2027-07-01', to: '2027-07-31', week: null } as const;
		expect(covers(july, '2027-07-18')).toBe(true);
		expect(covers(july, '2027-08-01')).toBe(false);
		const first = { kind: 'nth', from: '2026-12-01', to: '2027-02-28', week: 1 } as const;
		expect(covers(first, '2026-12-06')).toBe(true);
		expect(covers(first, '2026-12-13')).toBe(false);
		expect(covers({ kind: 'nth', from: null, to: null, week: 1 }, '2026-12-06')).toBe(false);
	});

	it('a stretch gives way to a job the person holds; a single day does not', () => {
		const rows = [{ id: 'a', date: '2026-12-24', on: ['Pat'], away: [] }];
		const base = {
			id: 1,
			person: 'Pat',
			setBy: 'Pat',
			setAt: '',
			source: 'self',
			sheet: 'sent',
			sheetReason: null
		} as const;
		expect(
			hubAwayByRow(rows, [
				{ ...base, kind: 'range', from: '2026-12-20', to: '2026-12-31', week: null }
			]).size
		).toBe(0);
		expect(
			hubAwayByRow(rows, [
				{ ...base, kind: 'date', from: '2026-12-24', to: '2026-12-24', week: null }
			]).get('a')
		).toEqual(['Pat']);
	});
});

describe('saving, hub first', () => {
	it('"Mark away" keeps the day in the hub, then the Sheet, and records the yes', async () => {
		const s = fakeSheet();
		const r = await setAway({ ...s.team, hubAway: true }, 'Pat', '2026-11-29', true, TODAY);
		expect(r.ok).toBe(true);
		expect(s.sent).toEqual([
			expect.objectContaining({ action: 'setAway', person: 'Pat', id: '2026-11-29', away: true })
		]);
		const [row] = await liveAway(db, { person: 'Pat' });
		expect(row).toMatchObject({ kind: 'date', from: '2026-11-29', sheet: 'sent', source: 'self' });
	});

	it('a Sheet refusal keeps the hub row, marked refused, and says so calmly', async () => {
		const s = fakeSheet(true);
		const r = await setAway({ ...s.team, hubAway: true }, 'Pat', '2026-11-29', true, TODAY);
		expect(r).toMatchObject({ ok: true });
		expect(r.message).toMatch(/Saved in the hub/);
		const [row] = await liveAway(db, { person: 'Pat' });
		expect(row).toMatchObject({ sheet: 'refused', sheetReason: 'locked' });
	});

	it('a leader\'s "Mark away" is hub first too, with who set it', async () => {
		const s = fakeSheet();
		const f = new FormData();
		f.set('id', '2026-12-13');
		f.set('person', 'Pat');
		f.set('away', 'true');
		const r = await runEdit('away', f, 'Sam', {
			env: s.deps.sheet,
			db,
			fetcher: s.deps.fetcher,
			hubAway: true
		});
		expect(r.ok).toBe(true);
		const [row] = await liveAway(db, { person: 'Pat' });
		expect(row).toMatchObject({ setBy: 'Sam', source: 'coordinator', sheet: 'sent' });
	});

	it('days from the picker: marked and taken back, never a day with a job', async () => {
		hubAway.set(true);
		const s = fakeSheet();
		const rows = await rowsAhead();
		const tiles = availabilityTiles(rows, 'Pat', null, TODAY, NOW);
		const bad = await saveDaysHub(
			s.deps,
			'Pat',
			{ away: ['2026-12-24'], back: [] },
			{ tiles, rows },
			NOW
		);
		expect(bad.ok).toBe(false);
		const ok = await saveDaysHub(
			s.deps,
			'Pat',
			{ away: ['2026-12-06'], back: [] },
			{ tiles, rows },
			NOW
		);
		expect(ok.ok).toBe(true);
		expect((await liveAway(db, { person: 'Pat' })).map((r) => r.from)).toEqual(['2026-12-06']);
		// The next pull brings the Sheet's yes back into the mirror.
		await db.prepare(`INSERT INTO away (service_id, person) VALUES ('2026-12-06', 'Pat')`).run();
		const after = await rowsAhead();
		const back = await saveDaysHub(
			s.deps,
			'Pat',
			{ away: [], back: ['2026-12-06'] },
			{ tiles: availabilityTiles(after, 'Pat', null, TODAY, NOW), rows: after },
			NOW
		);
		expect(back.ok).toBe(true);
		expect(await liveAway(db, { person: 'Pat' })).toEqual([]);
		expect(s.sent.map((a) => a.action === 'setAway' && a.away)).toEqual([true, false]);
	});

	it('"only the 1st Sunday" for a stretch sends just those Sundays, skipping jobs', async () => {
		hubAway.set(true);
		const s = fakeSheet();
		const rows = await rowsAhead();
		const r = await saveStretch(
			s.deps,
			'Pat',
			{ from: '2026-12-01', to: '2027-01-31', week: 1 },
			{ rows, today: TODAY },
			NOW
		);
		expect(r.ok).toBe(true);
		// 6 Dec is free; 3 Jan Pat holds a job, so it stays theirs and is not sent.
		expect(s.sent.map((a) => a.action === 'setAway' && a.id)).toEqual(['2026-12-06']);
		expect(r.ok && r.message).toMatch(/I can't make it/);
		const [row] = await liveAway(db, { person: 'Pat' });
		expect(row).toMatchObject({ kind: 'nth', week: 1, sheet: 'sent' });
	});

	it('a stretch is checked: order, past, length', async () => {
		hubAway.set(true);
		const s = fakeSheet();
		const ctx = { rows: [], today: TODAY };
		expect(
			(await saveStretch(s.deps, 'Pat', { from: '2027-07-31', to: '2027-07-01', week: 0 }, ctx)).ok
		).toBe(false);
		expect(
			(await saveStretch(s.deps, 'Pat', { from: '2026-11-01', to: '2026-11-30', week: 0 }, ctx)).ok
		).toBe(false);
		expect(
			(await saveStretch(s.deps, 'Pat', { from: '2027-01-01', to: '2027-12-31', week: 0 }, ctx)).ok
		).toBe(false);
		expect(s.sent).toEqual([]);
	});

	it('stops saving stretches after the daily cap', async () => {
		const s = fakeSheet();
		const ctx = { rows: [], today: TODAY };
		const stretch = (i: number) => ({
			from: addDays('2027-01-01', i),
			to: addDays('2027-01-01', i + 1),
			week: 0
		});
		for (let i = 0; i < SELF_LIMITS.away; i++)
			expect((await saveStretch(s.deps, 'Pat', stretch(i), ctx, NOW)).ok).toBe(true);
		const r = await saveStretch(s.deps, 'Pat', stretch(99), ctx, NOW);
		expect(r).toMatchObject({ ok: false });
		expect(await liveAway(db, { person: 'Pat' })).toHaveLength(SELF_LIMITS.away);
	});

	it('taking back a stretch ends it and un-marks only what nothing else covers', async () => {
		hubAway.set(true);
		const s = fakeSheet();
		const { id } = await addAway(db, {
			person: 'Pat',
			kind: 'range',
			from: '2026-11-29',
			to: '2026-12-13',
			by: 'Pat',
			source: 'self',
			sheet: 'sent'
		});
		// The Sheet already has Pat away on 29 Nov and 6 Dec (as if synced); 13 Dec only in the hub.
		for (const id of ['2026-11-29', '2026-12-06'])
			await db.prepare(`INSERT INTO away (service_id, person) VALUES (?, 'Pat')`).bind(id).run();
		const rows = await rowsAhead();
		await addAway(db, {
			person: 'Pat',
			kind: 'date',
			from: '2026-12-06',
			to: '2026-12-06',
			by: 'Pat',
			source: 'self'
		});
		const r = await endMine(s.deps, 'Pat', id, { rows }, NOW);
		expect(r.ok).toBe(true);
		expect(s.sent.map((a) => a.action === 'setAway' && [a.id, a.away])).toEqual([
			['2026-11-29', false]
		]);
		expect((await liveAway(db, { person: 'Pat' })).map((x) => x.kind)).toEqual(['date']);
		// Someone else's row is never theirs to end.
		expect((await endMine(s.deps, 'Sam', id, { rows }, NOW)).ok).toBe(false);
	});

	it('"never" weeks are kept in the hub and sent to the Roster', async () => {
		hubAway.set(true);
		const s = fakeSheet();
		const me = (await listPeople(db)).find((p) => p.rota === 'Pat');
		const r = await saveWeeksHub({ ...s.deps, team: s.team }, 'Pat', ['1st', '3rd'], me, NOW);
		expect(r.ok).toBe(true);
		expect(s.sent.at(-1)).toMatchObject({ action: 'setMyWishes' });
		const people = await withHubWishes(db, await listPeople(db));
		expect(people.find((p) => p.rota === 'Pat')?.prefs.never).toBe('1st, 3rd');
		hubAway.set(false);
		const off = await withHubWishes(db, await listPeople(db));
		expect(off.find((p) => p.rota === 'Pat')?.prefs.never).toBe('');
	});
});

describe('the difference check', () => {
	it('lists hub-only, Sheet-only and "never" differences, and changes nothing', async () => {
		await addAway(db, {
			person: 'Pat',
			kind: 'date',
			from: '2026-11-29',
			to: '2026-11-29',
			by: 'Pat',
			source: 'self',
			sheet: 'refused'
		});
		await addAway(db, {
			person: 'Pat',
			kind: 'nth',
			from: null,
			to: null,
			week: 2,
			by: 'Pat',
			source: 'self'
		});
		const d = await awayDifferences(db, TODAY, NOW);
		expect(d.filter((x) => x.kind === 'hub-only')).toEqual([
			expect.objectContaining({ person: 'Pat', date: '2026-11-29', sheet: 'refused' })
		]);
		// Sam (6 Dec), Jordan (20 Dec), Lee (27 Dec), Alex (10 Jan) are away in the Sheet only.
		expect(d.filter((x) => x.kind === 'sheet-only').map((x) => x.person)).toEqual(
			expect.arrayContaining(['Sam', 'Jordan', 'Lee', 'Alex'])
		);
		expect(d.find((x) => x.kind === 'wishes')).toMatchObject({
			person: 'Pat',
			hub: ['2nd'],
			sheet: []
		});
		expect((await servicesInRange(db, '2026-11-29', '2026-11-29'))[0].away).not.toContain('Pat');
	});

	it('runs once a day on the pull, counts only, when on', async () => {
		await addAway(db, {
			person: 'Pat',
			kind: 'date',
			from: '2026-11-29',
			to: '2026-11-29',
			by: 'Pat',
			source: 'self'
		});
		await maybeCheckAway(db, true, NOW);
		await maybeCheckAway(db, true, NOW);
		const c = await lastAwayCheck(db);
		expect(c).toMatchObject({ day: TODAY, hubOnly: 1 });
		expect(c!.sheetOnly).toBeGreaterThan(0);
		const { results } = await db
			.prepare(`SELECT COUNT(*) AS n FROM away_checks`)
			.all<{ n: number }>();
		expect(results[0].n).toBe(1);
		hubAway.set(true);
		expect(await awayForQueue(db)).toBe(c!.hubOnly + c!.sheetOnly + c!.wishes);
	});

	it('settles one at a time: copy in, send again, end', async () => {
		const s = fakeSheet();
		expect((await adoptSheetDay(db, 'Sam', { rowId: '2026-12-06', person: 'Sam' }, TODAY)).ok).toBe(
			true
		);
		expect((await adoptSheetDay(db, 'Sam', { rowId: '2026-12-06', person: 'Sam' }, TODAY)).ok).toBe(
			false
		);
		await addAway(db, {
			person: 'Pat',
			kind: 'date',
			from: '2026-11-29',
			to: '2026-11-29',
			by: 'Pat',
			source: 'self',
			sheet: 'refused'
		});
		const sent = await sendHubDay(s.deps, 'Sam', { rowId: '2026-11-29', person: 'Pat' }, TODAY);
		expect(sent.ok).toBe(true);
		expect(s.sent).toEqual([
			expect.objectContaining({ action: 'setAway', person: 'Pat', away: true })
		]);
		expect((await liveAway(db, { person: 'Pat' }))[0].sheet).toBe('sent');
		expect((await endHubDay(db, 'Sam', { rowId: '2026-11-29', person: 'Pat' }, TODAY)).ok).toBe(
			true
		);
		expect(await liveAway(db, { person: 'Pat' })).toEqual([]);
		// Ended rows are kept, never deleted.
		const { results } = await db
			.prepare(`SELECT COUNT(*) AS n FROM away_dates`)
			.all<{ n: number }>();
		expect(results[0].n).toBe(2);
	});

	it('copy all takes every Sheet-only day in once, then nothing is left', async () => {
		await adoptAllFromSheet(db, 'Sam', TODAY);
		expect((await awayDifferences(db, TODAY, NOW)).length).toBe(0);
		expect((await adoptAllFromSheet(db, 'Sam', TODAY)).message).toBe('Nothing to copy.');
	});

	it('a Sheet-only day taken back in the hub says so', () => {
		const d = differences(
			[{ id: 'x', date: '2026-12-06', on: [], away: ['Sam'] }],
			[],
			[{ person: 'Sam', kind: 'date', from: '2026-12-06', to: '2026-12-06', week: null }],
			[]
		);
		expect(d).toEqual([expect.objectContaining({ kind: 'sheet-only', endedInHub: true })]);
	});

	it('endAway is limited to the person when one is given', async () => {
		const { id } = await addAway(db, {
			person: 'Pat',
			kind: 'date',
			from: '2026-11-29',
			to: '2026-11-29',
			by: 'Pat',
			source: 'self'
		});
		expect(await endAway(db, [id], 'Sam', 'Sam')).toBe(0);
		expect(await endAway(db, [id], 'Pat', 'Pat')).toBe(1);
	});
});
