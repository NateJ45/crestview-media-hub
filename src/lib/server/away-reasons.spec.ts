// Who may read the reason beside somebody's days away (docs/REFERENCE.md "Away dates on My Schedule"):
// told-first, leaders only, never anyone under 18, and never one from before leaders could read them.
import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The desk reads which emails are on; none are here.
vi.hoisted(() => {
	(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
		env: {}
	};
});
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { AwayPicks } from '#lib/home/away-picks.svelte.js';
import type { Snapshot } from '#lib/rota-types.js';
import { saveAwayDays, loadAwayMonth, type AwayDaysInput } from './away-month';
import { awayWhy, readsBandReasons, readsRotaReasons } from './away-reasons';
import { memoryD1 } from './d1-sqlite.testutil';
import { markMinor } from './minors';
import { seedRota } from './rota-seed.testutil';
import { scheduleDesk } from './schedule-desk';

const TODAY = '2026-11-23';
const NOW = new Date('2026-11-23T15:00:00.000Z');
const DAY = '2026-12-13';
const WHY = 'Placeholder reason';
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
const ask = (person = 'Pat', may = true) =>
	awayWhy(db, may, [{ id: 'row', date: DAY, away: [person] }], TODAY);
const month = (person: string) =>
	loadAwayMonth(db, {
		person,
		onRota: true,
		band: false,
		today: TODAY,
		action: '/my?/away',
		now: NOW
	});

describe('what is shared', () => {
	it('is read by a leader when the page said so', async () => {
		await save('Pat', { add: [DAY], reason: WHY, leadersSee: true });
		expect(await ask()).toEqual({ row: { Pat: WHY } });
		expect((await month('Pat')).items[0]).toMatchObject({ reason: WHY, leadersSee: true });
	});

	it('is nothing from a page still open from before, or a row already stored', async () => {
		await save('Pat', { add: [DAY], reason: WHY });
		expect(await ask()).toEqual({});
		expect((await month('Pat')).items[0]).toMatchObject({ reason: WHY, leadersSee: false });
	});

	it('is nothing for someone who may not ask, or on a day nobody showed as away', async () => {
		await save('Pat', { add: [DAY], reason: WHY, leadersSee: true });
		expect(await ask('Pat', false)).toEqual({});
		expect(await ask('Sam')).toEqual({});
		expect(
			await awayWhy(db, true, [{ id: 'x', date: '2026-12-20', away: ['Pat'] }], TODAY)
		).toEqual({});
	});

	it('keeps a private reason private when a day beside it is shared, and through a cut', async () => {
		await save('Pat', { add: ['2026-12-13', '2026-12-14', '2026-12-15'], reason: WHY });
		await save('Pat', { add: ['2026-12-16'], reason: WHY, leadersSee: true });
		await save('Pat', { back: ['2026-12-14'] });
		const items = (await month('Pat')).items;
		expect(items.map((i) => [i.days, i.leadersSee])).toEqual([
			[['2026-12-13'], false],
			[['2026-12-15'], false],
			[['2026-12-16'], true]
		]);
		expect(await ask()).toEqual({});
	});

	it('stays shared through a cut, and goes when the day is taken back', async () => {
		await save('Pat', { add: ['2026-12-12', DAY, '2026-12-14'], reason: WHY, leadersSee: true });
		await save('Pat', { back: ['2026-12-14'] });
		expect(await ask()).toEqual({ row: { Pat: WHY } });
		await save('Pat', { back: [DAY] });
		expect(await ask()).toEqual({});
	});

	it('gives two services on one date each their own answer', async () => {
		await save('Pat', { add: [DAY], reason: WHY, leadersSee: true });
		const r = await awayWhy(
			db,
			true,
			[
				{ id: 'one', date: DAY, away: ['Pat'] },
				{ id: 'two', date: DAY, away: ['Sam'] }
			],
			TODAY
		);
		expect(r).toEqual({ one: { Pat: WHY } });
	});
});

describe('under 18', () => {
	it('is never shared, whatever the page sent, and the page never says it is', async () => {
		await markMinor(db, 'Jordan', '2028-05', 'Pat', NOW);
		expect((await month('Jordan')).leadersSee).toBe(false);
		await save('Jordan', { add: [DAY], reason: WHY, leadersSee: true });
		expect(
			db.raw
				.prepare(
					`SELECT reason_seen FROM away_dates WHERE person = 'Jordan' AND reason IS NOT NULL`
				)
				.all()
		).toEqual([{ reason_seen: null }]);
		expect(await ask('Jordan')).toEqual({});
	});

	it('is hidden as soon as someone is marked', async () => {
		await save('Jordan', { add: [DAY], reason: WHY, leadersSee: true });
		expect(await ask('Jordan')).toEqual({ row: { Jordan: WHY } });
		await markMinor(db, 'Jordan', '2028-05', 'Pat', NOW);
		expect(await ask('Jordan')).toEqual({});
	});

	it('counts a child linked to a guardian with no record', async () => {
		await save('Jordan', { add: [DAY], reason: WHY, leadersSee: true });
		db.raw.exec(
			`INSERT INTO guardian_links (guardian_rota, guardian_email, state, asked_name, jobs, asked_by, asked_at, child)
			 VALUES ('Pat', 'pat@example.invalid', 'linked', 'Jordan', '', 'Pat', '2026-11-01', 'Jordan')`
		);
		expect(await ask('Jordan')).toEqual({});
		expect((await month('Jordan')).leadersSee).toBe(false);
	});
});

describe('who may ask', () => {
	const may = (r: string[]) => [readsRotaReasons(r as AnyRole[]), readsBandReasons(r as AnyRole[])];
	it('leaders of those teams, never a volunteer or a pastor', () => {
		expect(may(['volunteer', 'coordinator'])).toEqual([true, false]);
		expect(may(['admin'])).toEqual([true, true]);
		expect(may(['volunteer'])).toEqual([false, false]);
		expect(may(['pastor'])).toEqual([false, false]);
	});
	it('the Schedule desk carries it for its leader and not for someone who only reads', async () => {
		await save('Pat', { add: [DAY], reason: WHY, leadersSee: true });
		const leader = await scheduleDesk(db, ['volunteer', 'coordinator'], TODAY, 'av');
		expect(JSON.stringify(leader.awayWhy)).toContain(WHY);
		const pastor = await scheduleDesk(db, ['pastor'], TODAY, 'av');
		expect(JSON.stringify(pastor)).not.toContain(WHY);
	});
});

describe('the page', () => {
	it('settles who sees it when the box opens, and Undo gives each reason back as it was', () => {
		const item = (d: string, leadersSee?: boolean) => ({
			key: d,
			what: d,
			days: [d],
			reason: WHY,
			waiting: false,
			leadersSee
		});
		let seen: boolean | undefined;
		const picks = new AwayPicks(
			() => ({
				items: [item('2026-12-13'), item('2026-12-14', true)],
				busy: [],
				last: '2027-11-01',
				action: '/my?/away',
				leadersSee: seen
			}),
			() => new Map()
		);
		picks.openReason();
		seen = true;
		expect(picks.save.leadersSee).toBe(false);
		picks.clear();
		picks.openReason();
		expect(picks.save.leadersSee).toBe(true);
		const undo = picks.undoOf({
			add: [],
			back: ['2026-12-13', '2026-12-14'],
			reason: '',
			leadersSee: false
		});
		expect(undo.map((u) => [u.add, u.leadersSee])).toEqual([
			[['2026-12-13'], false],
			[['2026-12-14'], true]
		]);
	});
	it('only away-reasons.ts and the store touch other people’s reasons', () => {
		const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
			.map((f) => f.replaceAll('\\', '/'))
			.filter((f) => /\.(ts|svelte)$/.test(f) && !f.endsWith('.spec.ts'))
			.filter((f) => /sharedReasons|reason_seen/.test(readFileSync(`src/${f}`, 'utf8')));
		expect(files.sort()).toEqual(['lib/server/away-reasons.ts', 'lib/server/away-store.ts']);
	});
});
