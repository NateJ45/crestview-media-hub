// Away dates, hub first: saving, a refusal by the rota, repeat patterns and the difference
// check. Over the fixture rota (placeholder names) seeded into the hub:
// the hub answers every write, so nobody is emailed.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { covers, differences, hubAwayByRow, sundayOfMonth } from '#lib/away-dates.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { addDays, listPeople, servicesInRange, sundaysFor } from './db';
import { refreshMirror } from './sync';
import { seedRota } from './rota-seed.testutil';
import { addAway, endAway, liveAway, markSheet } from './away-store';
import {
	adoptAllFromSheet,
	adoptSheetDay,
	awayDifferences,
	awayForQueue,
	endHubDay,
	lastAwayCheck,
	maybeCheckAway,
	sendHubDay,
	hubSetWishes,
	withHubWishes
} from './away-dates';
import { saveAwayDays } from './away-month';
import { saveWishes, setAway, wishesOf } from './team-actions';
import { runEdit } from './admin-actions';

const TODAY = '2026-11-23';
const NOW = new Date('2026-11-23T15:00:00.000Z');
let db: ReturnType<typeof memoryD1>;

const snapshot = () => structuredClone(fixture) as Snapshot;

beforeEach(async () => {
	db = memoryD1();
	await seedRota(db, snapshot());
});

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

describe('readers', () => {
	it("see the hub's rows joined to the rota's own", async () => {
		await addAway(db, {
			person: 'Pat',
			kind: 'date',
			from: '2026-11-29',
			to: '2026-11-29',
			by: 'Pat',
			source: 'self'
		});
		const [joined] = await servicesInRange(db, '2026-11-29', '2026-11-29');
		expect(joined.away).toContain('Pat');
		expect((await sundaysFor(db, 'Pat', TODAY)).find((s) => s.away)?.service.date).toBe(
			'2026-11-29'
		);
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
		const r = await setAway(s.team, 'Pat', '2026-11-29', true, TODAY);
		expect(r.ok).toBe(true);
		expect(awayIn('2026-11-29')).toContain('Pat');
		const [row] = await liveAway(db, { person: 'Pat' });
		expect(row).toMatchObject({ kind: 'date', from: '2026-11-29', sheet: 'sent', source: 'self' });
	});

	it('a refusal by the rota keeps the away-dates row, marked refused, and says so calmly', async () => {
		const s = hub();
		// The rota row is gone from the hub's Schedule but the mirror still shows it.
		db.raw.exec("UPDATE av_sundays SET archived_at = 'x' WHERE service_id = '2026-11-29'");
		const r = await setAway(s.team, 'Pat', '2026-11-29', true, TODAY);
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
		const r = await runEdit('away', f, 'Sam', { env: s.deps.sheet, db });
		expect(r.ok).toBe(true);
		const [row] = await liveAway(db, { person: 'Pat' });
		expect(row).toMatchObject({ setBy: 'Sam', source: 'coordinator', sheet: 'sent' });
	});

	it('marks and takes back a free day, and leaves a day with a job alone', async () => {
		const s = hub();
		const save = (add: string[], back: string[] = []) =>
			saveAwayDays(s.deps, 'Pat', { add, back, reason: '' }, { today: TODAY, now: NOW });
		const bad = await save(['2026-12-24']);
		expect(bad.ok).toBe(false);
		expect(bad.message).toMatch(/I can't make it/);
		expect((await save(['2026-12-06'])).ok).toBe(true);
		expect((await liveAway(db, { person: 'Pat' })).map((r) => r.from)).toEqual(['2026-12-06']);
		expect(awayIn('2026-12-06')).toContain('Pat');
		// The next pull brings the hub's rota back into the mirror.
		await refreshMirror({ DB: db }, { force: true });
		expect((await save([], ['2026-12-06'])).ok).toBe(true);
		expect(await liveAway(db, { person: 'Pat' })).toEqual([]);
		expect(awayIn('2026-12-06')).not.toContain('Pat');
		// Nothing was written for the day with a job.
		expect(awayIn('2026-12-24')).not.toContain('Pat');
	});

	it('"never" weeks are kept in the hub and written to the Roster', async () => {
		const s = hub();
		// What My details does: the Roster first, then the hub's own rows follow it.
		const me = (await listPeople(db)).find((p) => p.rota === 'Pat')!;
		const save = async (never: string[]) => {
			const r = await saveWishes(s.team, 'Pat', { ...wishesOf(me), never });
			await markSheet(db, await hubSetWishes(db, 'Pat', never, 'Pat', 'self', NOW), 'sent');
			return r;
		};
		expect((await save(['1st', '3rd'])).ok).toBe(true);
		const hubRow = db.raw.prepare(`SELECT pref_never FROM av_people WHERE rota = 'Pat'`).get() as {
			pref_never: string;
		};
		expect(hubRow.pref_never).toBe('1st, 3rd');
		const people = await withHubWishes(db, await listPeople(db));
		expect(people.find((p) => p.rota === 'Pat')?.prefs.never).toBe('1st, 3rd');
		// A week taken off comes off in both, so the joined view lets it go.
		await save(['3rd']);
		const later = await withHubWishes(db, await listPeople(db));
		expect(later.find((p) => p.rota === 'Pat')?.prefs.never).toBe('3rd');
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
		// Readers see the joined view; the comparison above read the rota's own copy.
		expect((await servicesInRange(db, '2026-11-29', '2026-11-29'))[0].away).toContain('Pat');
	});

	it('runs once a day on the pull, counts only', async () => {
		await addAway(db, {
			person: 'Pat',
			kind: 'date',
			from: '2026-11-29',
			to: '2026-11-29',
			by: 'Pat',
			source: 'self'
		});
		await maybeCheckAway(db, NOW);
		await maybeCheckAway(db, NOW);
		const c = await lastAwayCheck(db);
		expect(c).toMatchObject({ day: TODAY, hubOnly: 1 });
		expect(c!.sheetOnly).toBeGreaterThan(0);
		const { results } = await db
			.prepare(`SELECT COUNT(*) AS n FROM away_checks`)
			.all<{ n: number }>();
		expect(results[0].n).toBe(1);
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
