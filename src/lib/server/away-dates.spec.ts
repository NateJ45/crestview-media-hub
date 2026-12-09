// Away dates, hub first (AWAY_HUB): saving, a refusal by the rota, repeat patterns, the difference
// check and the switch being off. Over the fixture rota (placeholder names) seeded into the hub:
// the hub answers every write, so nobody is emailed.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { awayHubOn, covers, differences, hubAwayByRow, sundayOfMonth } from '#lib/away-dates.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { addDays, listPeople, servicesInRange, sundaysFor } from './db';
import { refreshMirror } from './sync';
import { seedRota } from './rota-seed.testutil';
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

const snapshot = () => structuredClone(fixture) as Snapshot;

beforeEach(async () => {
	db = memoryD1();
	await seedRota(db, snapshot());
	hubAway.set(false);
});
afterEach(() => hubAway.set(false));

/** The hub answers: `DB` is the whole rota environment. */
function hub() {
	const sheet = { DB: db };
	return { deps: { db, sheet }, team: { db, sheet } };
}
/** Who the hub's Schedule row says is away. */
const awayIn = (id: string) =>
	(
		(db.raw.prepare(`SELECT away FROM av_sundays WHERE service_id = ?`).get(id) as { away: string })
			.away || ''
	)
		.split(', ')
		.filter(Boolean);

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

	it('off: "Mark away" is saved on the rota row only, with no away-dates row', async () => {
		const s = hub();
		const r = await setAway({ ...s.team, hubAway: false }, 'Pat', '2026-11-29', true, TODAY);
		expect(r.ok).toBe(true);
		expect(awayIn('2026-11-29')).toContain('Pat');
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
	it('"Mark away" keeps the day in the hub, then on the rota row, and records the yes', async () => {
		const s = hub();
		const r = await setAway({ ...s.team, hubAway: true }, 'Pat', '2026-11-29', true, TODAY);
		expect(r.ok).toBe(true);
		expect(awayIn('2026-11-29')).toContain('Pat');
		const [row] = await liveAway(db, { person: 'Pat' });
		expect(row).toMatchObject({ kind: 'date', from: '2026-11-29', sheet: 'sent', source: 'self' });
	});

	it('a refusal by the rota keeps the away-dates row, marked refused, and says so calmly', async () => {
		const s = hub();
		// The rota row is gone from the hub's Schedule but the mirror still shows it.
		db.raw.exec("UPDATE av_sundays SET archived_at = 'x' WHERE service_id = '2026-11-29'");
		const r = await setAway({ ...s.team, hubAway: true }, 'Pat', '2026-11-29', true, TODAY);
		expect(r).toMatchObject({ ok: true });
		expect(r.message).toMatch(/Saved in the hub/);
		const [row] = await liveAway(db, { person: 'Pat' });
		expect(row).toMatchObject({ sheet: 'refused', sheetReason: 'not_found' });
	});

	it('a leader\'s "Mark away" is hub first too, with who set it', async () => {
		const s = hub();
		const f = new FormData();
		f.set('id', '2026-12-13');
		f.set('person', 'Pat');
		f.set('away', 'true');
		const r = await runEdit('away', f, 'Sam', {
			env: s.deps.sheet,
			db,
			hubAway: true
		});
		expect(r.ok).toBe(true);
		const [row] = await liveAway(db, { person: 'Pat' });
		expect(row).toMatchObject({ setBy: 'Sam', source: 'coordinator', sheet: 'sent' });
	});

	it('days from the picker: marked and taken back, never a day with a job', async () => {
		hubAway.set(true);
		const s = hub();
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
		expect(awayIn('2026-12-06')).toContain('Pat');
		// The next pull brings the hub's rota back into the mirror.
		await refreshMirror({ DB: db }, { force: true });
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
		expect(awayIn('2026-12-06')).not.toContain('Pat');
		// Nothing was written for the day with a job.
		expect(awayIn('2026-12-24')).not.toContain('Pat');
	});

	it('"only the 1st Sunday" for a stretch marks just those Sundays, skipping jobs', async () => {
		hubAway.set(true);
		const s = hub();
		const rows = await rowsAhead();
		const r = await saveStretch(
			s.deps,
			'Pat',
			{ from: '2026-12-01', to: '2027-01-31', week: 1 },
			{ rows, today: TODAY },
			NOW
		);
		expect(r.ok).toBe(true);
		// 6 Dec is free; 3 Jan Pat holds a job, so it stays theirs and is not marked.
		expect(awayIn('2026-12-06')).toContain('Pat');
		expect(awayIn('2027-01-03')).not.toContain('Pat');
		expect(awayIn('2026-12-13')).not.toContain('Pat');
		expect(r.ok && r.message).toMatch(/I can't make it/);
		const [row] = await liveAway(db, { person: 'Pat' });
		expect(row).toMatchObject({ kind: 'nth', week: 1, sheet: 'sent' });
	});

	it('a stretch is checked: order, past, length', async () => {
		hubAway.set(true);
		const s = hub();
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
		expect(await liveAway(db, { person: 'Pat' })).toEqual([]);
	});

	it('stops saving stretches after the daily cap', async () => {
		const s = hub();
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
		const s = hub();
		// The rota already has Pat away on 29 Nov and 6 Dec; 13 Dec only in the hub's away dates.
		const snap = snapshot();
		for (const sid of ['2026-11-29', '2026-12-06'])
			snap.services.find((x) => x.id === sid)!.away.push('Pat');
		await seedRota(db, snap);
		const { id } = await addAway(db, {
			person: 'Pat',
			kind: 'range',
			from: '2026-11-29',
			to: '2026-12-13',
			by: 'Pat',
			source: 'self',
			sheet: 'sent'
		});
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
		// 29 Nov is un-marked; 6 Dec stays away because a single day still covers it.
		expect(awayIn('2026-11-29')).not.toContain('Pat');
		expect(awayIn('2026-12-06')).toContain('Pat');
		expect((await liveAway(db, { person: 'Pat' })).map((x) => x.kind)).toEqual(['date']);
		// Someone else's row is never theirs to end.
		expect((await endMine(s.deps, 'Sam', id, { rows }, NOW)).ok).toBe(false);
	});

	it('"never" weeks are kept in the hub and written to the Roster', async () => {
		hubAway.set(true);
		const s = hub();
		const me = (await listPeople(db)).find((p) => p.rota === 'Pat');
		const r = await saveWeeksHub({ ...s.deps, team: s.team }, 'Pat', ['1st', '3rd'], me, NOW);
		expect(r.ok).toBe(true);
		const hubRow = db.raw.prepare(`SELECT pref_never FROM av_people WHERE rota = 'Pat'`).get() as {
			pref_never: string;
		};
		expect(hubRow.pref_never).toBe('1st, 3rd');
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
		const s = hub();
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
		expect(awayIn('2026-11-29')).toContain('Pat');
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
