// Days away pressed on the month, over the fixture rota (placeholder names), answered by the hub's own
// tables: nobody is emailed, taken off a job or declined.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { plusDays } from '#lib/away-days.js';
import { awayDaysInput, loadAwayMonth, saveAwayDays, type AwayDaysInput } from './away-month';
import { addAway, liveAway, ownReasons } from './away-store';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { SELF_LIMITS } from './self-limits';

const TODAY = '2026-11-23';
const NOW = new Date('2026-11-23T15:00:00.000Z');
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
});

const save = (person: string, i: Partial<AwayDaysInput>) =>
	saveAwayDays(
		{ db, sheet: { DB: db } },
		person,
		{ add: [], back: [], reason: '', ...i },
		{ today: TODAY, now: NOW }
	);
const month = (person: string, onRota = true) =>
	loadAwayMonth(db, { person, onRota, band: false, today: TODAY, action: '/my?/away', now: NOW });
const awayIn = (id: string) =>
	(
		(db.raw.prepare(`SELECT away FROM av_sundays WHERE service_id = ?`).get(id) as { away: string })
			.away || ''
	)
		.split(', ')
		.filter(Boolean);
const spans = async (person: string) =>
	(await liveAway(db, { person })).map((r) => [r.kind, r.from, r.to]);
/** `n` days from `from`. */
const run = (from: string, n: number) => Array.from({ length: n }, (_, i) => plusDays(from, i));

describe('what the month shows', () => {
	it('their own jobs with the row behind each, and their own days away only', async () => {
		const m = await month('Sam');
		expect(m.busy.find((b) => b.date === '2026-12-20')).toEqual({
			date: '2026-12-20',
			words: 'Camera, Traditional',
			rowId: '2026-12-20'
		});
		expect(m.items.flatMap((i) => i.days)).toEqual(['2026-12-06']);
		await save('Pat', { add: ['2026-12-08'] });
		expect((await month('Sam')).items.flatMap((i) => i.days)).toEqual(['2026-12-06']);
	});

	it('drops a job whose services are over today', async () => {
		const evening = new Date('2026-12-21T00:30:00.000Z'); // that Sunday evening at church
		const m = await loadAwayMonth(db, {
			person: 'Sam',
			onRota: true,
			band: false,
			today: '2026-12-20',
			action: '',
			now: evening
		});
		expect(m.busy.map((b) => b.date)).not.toContain('2026-12-20');
	});
});

describe('saving', () => {
	it('keeps days side by side as one stretch and the rest as single days', async () => {
		const r = await save('Pat', { add: ['2026-12-12', '2026-12-13', '2026-12-29'] });
		expect(r).toEqual({ ok: true, message: '3 days marked away.' });
		expect(await spans('Pat')).toEqual([
			['range', '2026-12-12', '2026-12-13'],
			['date', '2026-12-29', '2026-12-29']
		]);
		expect(awayIn('2026-12-13')).toContain('Pat');
	});

	it('never marks a day with a job by itself, and in a stretch the job stays', async () => {
		const no = await save('Sam', { add: ['2026-12-20'] });
		expect(no.ok).toBe(false);
		expect(no.message).toMatch(/You still have a job on Sunday, December 20/);
		expect(awayIn('2026-12-20')).not.toContain('Sam');

		const yes = await save('Sam', { add: run('2026-12-18', 4) });
		expect(yes.ok).toBe(true);
		expect(yes.message).toMatch(/You still have a job on Sunday, December 20/);
		expect(awayIn('2026-12-20')).not.toContain('Sam');
		const slots = db.raw
			.prepare(`SELECT COUNT(*) AS n FROM audit WHERE action IN ('cantMakeIt', 'setSlot')`)
			.get() as { n: number };
		expect(slots.n).toBe(0);
	});

	it('takes a day out of the middle of a stretch and leaves the rest, reason and all', async () => {
		await save('Pat', { add: run('2026-12-10', 7), reason: 'Visiting family' });
		expect((await save('Pat', { back: ['2026-12-13'] })).ok).toBe(true);
		expect(await spans('Pat')).toEqual([
			['range', '2026-12-10', '2026-12-12'],
			['range', '2026-12-14', '2026-12-16']
		]);
		expect(awayIn('2026-12-13')).not.toContain('Pat');
		expect([...(await ownReasons(db, 'Pat')).values()].map((r) => r.words)).toEqual([
			'Visiting family',
			'Visiting family'
		]);
	});

	it('takes a day back whatever marked it: a stretch and a single day on it both let go', async () => {
		await save('Pat', { add: run('2026-12-05', 3) });
		await addAway(db, {
			person: 'Pat',
			kind: 'date',
			from: '2026-12-06',
			to: '2026-12-06',
			by: 'Pat',
			source: 'self'
		});
		await save('Pat', { back: run('2026-12-05', 3) });
		expect(await liveAway(db, { person: 'Pat' })).toEqual([]);
		expect(awayIn('2026-12-06')).not.toContain('Pat');
	});

	it("never ends someone else's day", async () => {
		await save('Pat', { add: ['2026-12-13'] });
		await save('Sam', { back: ['2026-12-13'] });
		expect(await spans('Pat')).toHaveLength(1);
		expect(awayIn('2026-12-13')).toContain('Pat');
	});

	it('refuses days that are past, not real, too far or in both lists', async () => {
		for (const i of [
			{ add: ['2026-11-01'] },
			{ add: ['2027-02-30'] },
			{ add: ['2028-06-01'] },
			{ add: ['2026-12-13'], back: ['2026-12-13'] },
			{ add: run('2026-12-01', 121).filter((d) => d !== 'x') },
			{}
		])
			expect((await save('Alex', i)).ok).toBe(false);
		expect(await liveAway(db, { person: 'Alex' })).toEqual([]);
	});

	it('stops saving stretches after the daily cap', async () => {
		for (let i = 0; i < SELF_LIMITS.away; i++)
			expect((await save('Pat', { add: run(plusDays('2027-01-04', i * 3), 2) })).ok).toBe(true);
		expect((await save('Pat', { add: run('2027-06-01', 2) })).ok).toBe(false);
	});

	it('someone only on the band list keeps days in the hub, never on the AV rota', async () => {
		const r = await saveAwayDays(
			{ db, sheet: null },
			'guest:7',
			{ add: ['2026-12-13'], back: [], reason: '' },
			{ today: TODAY, now: NOW }
		);
		expect(r.ok).toBe(true);
		expect((await liveAway(db, { person: 'guest:7' }))[0].sheet).toBe('none');
		expect(awayIn('2026-12-13')).not.toContain('guest:7');
		expect((await month('guest:7', false)).items[0]).toMatchObject({ waiting: false });
	});
});

describe("a reason sent without the new page's mark is theirs alone", () => {
	const WHY = 'Placeholder reason';
	it('is on their own list, and in nothing that reads away dates for others', async () => {
		await save('Pat', { add: ['2026-12-13'], reason: WHY });
		expect((await month('Pat')).items[0].reason).toBe(WHY);
		expect(JSON.stringify(await liveAway(db))).not.toContain(WHY);
		expect(JSON.stringify(await month('Sam'))).not.toContain(WHY);
		const audit = db.raw.prepare(`SELECT * FROM audit`).all();
		expect(JSON.stringify(audit)).not.toContain(WHY);
		expect(JSON.stringify(audit)).not.toContain('"2026-12-13"');
	});

	it('goes when the day is taken back', async () => {
		await save('Pat', { add: ['2026-12-13'], reason: WHY });
		await save('Pat', { back: ['2026-12-13'] });
		const left = db.raw.prepare(`SELECT COUNT(*) AS n FROM away_dates WHERE reason IS NOT NULL`);
		expect((left.get() as { n: number }).n).toBe(0);
	});

	it('is one short line whatever is posted', () => {
		const f = new FormData();
		f.set('add', '2026-12-13, 2026-12-13,');
		f.set('reason', `  a\n b ${'x'.repeat(200)}`);
		const i = awayDaysInput(f);
		expect(i.add).toEqual(['2026-12-13']);
		expect(i.reason).toHaveLength(80);
		expect(i.reason.startsWith('a b x')).toBe(true);
		expect(i.leadersSee).toBe(false);
		f.set('seen', 'leaders');
		expect(awayDaysInput(f).leadersSee).toBe(true);
	});
});
