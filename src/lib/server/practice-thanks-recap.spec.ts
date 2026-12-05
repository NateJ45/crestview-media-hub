// Practice results and the XP caps, thanks limits and who sees what, and the Sunday recap with
// and without a live run. Over the real migrations and the fixture rota (placeholder names).
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { PRACTICE_XP, xpEvents, emptyFacts } from '#lib/xp.js';
import { THANKS_PER_DAY } from '#lib/thanks.js';
import { ownPart, recapWords, type LiveRun } from '#lib/recap.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot, listPeople } from './db';
import { forYou } from './for-you';
import { drillResults, practiceWeeks, recordRound, weekOf } from './practice';
import {
	generateRecap,
	getRecap,
	maybeGenerateRecap,
	myRecap,
	publishRecap,
	recapDays,
	recapDue,
	saveRecap
} from './recap';
import {
	archiveThanks,
	giveThanks,
	markThanksSeen,
	sundayTeam,
	thanksFor,
	thanksOn
} from './thanks';
import { loadXpFacts, buildProfile } from './xp';

let db: ReturnType<typeof memoryD1>;
const NOW = new Date('2027-03-01T15:00:00Z');
const later = (ms: number) => new Date(NOW.getTime() + ms);

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

const names = async () => (await listPeople(db)).map((p) => p.rota);
/** The latest fixture day with somebody on it. */
const servedDay = async () => (await recapDays(db, '2027-02-01', 40))[0];

describe('practice results', () => {
	it('only ever adds: best rises, last follows, first pass and clean are set once', async () => {
		await recordRound(db, 'Sam', 'on-cue', 100, NOW);
		await recordRound(db, 'Sam', 'on-cue', 20, later(10_000));
		const [r] = await drillResults(db, 'Sam');
		expect(r).toMatchObject({ best: 100, last: 20, plays: 2 });
		expect(r.cleanAt).toBe(NOW.toISOString());
		expect(r.firstPassAt).toBe(NOW.toISOString());
		expect(await drillResults(db, 'Jordan')).toEqual([]);
	});
	it('refuses what is not a drill or a score, and clamps', async () => {
		expect((await recordRound(db, 'Sam', 'chess', 50, NOW)).ok).toBe(false);
		expect((await recordRound(db, 'Sam', 'on-cue', 'lots', NOW)).ok).toBe(false);
		expect((await recordRound(db, '', 'on-cue', 50, NOW)).ok).toBe(false);
		await recordRound(db, 'Sam', 'on-cue', 5000, NOW);
		expect((await drillResults(db, 'Sam'))[0].best).toBe(100);
	});
	it('treats a double post as one round', async () => {
		await recordRound(db, 'Sam', 'on-cue', 80, NOW);
		await recordRound(db, 'Sam', 'on-cue', 80, later(500));
		expect((await drillResults(db, 'Sam'))[0].plays).toBe(1);
	});
	it('caps the weekly practice XP and pays the first pass once', async () => {
		let paid = 0;
		for (let i = 0; i < 8; i++) {
			const r = await recordRound(db, 'Sam', 'on-cue', 90, later(i * 10_000));
			if (r.ok) paid += r.xp;
		}
		const cap = PRACTICE_XP.firstPass + PRACTICE_XP.roundsPerWeek * PRACTICE_XP.perRound;
		expect(paid).toBe(cap);
		const facts = {
			...emptyFacts(),
			drills: (await drillResults(db, 'Sam')).map((d) => ({
				drill: d.drill,
				firstPassAt: d.firstPassAt,
				cleanAt: d.cleanAt
			})),
			practiceWeeks: await practiceWeeks(db, 'Sam')
		};
		expect(xpEvents(facts).reduce((n, e) => n + e.points, 0)).toBe(cap);
		// Find the control (the desk trainer's Check yourself) shares the same week: no more XP.
		const extra = await recordRound(db, 'Sam', 'find-the-control', 50, later(200_000));
		expect(extra.ok && extra.xp).toBe(0);
		// A new week pays the small round XP again, and a round under the pass mark earns no pass XP.
		const week2 = await recordRound(db, 'Sam', 'find-the-control', 50, later(8 * 86_400_000));
		expect(week2.ok && week2.xp).toBe(PRACTICE_XP.perRound);
		const pass = await recordRound(db, 'Sam', 'find-the-control', 83, later(8 * 86_400_000 + 9000));
		expect(pass.ok && pass.xp).toBe(PRACTICE_XP.perRound + PRACTICE_XP.firstPass);
		expect(weekOf('2027-03-07')).toBe('2027-03-01');
		expect(weekOf('2027-03-01')).toBe('2027-03-01');
	});
});

describe('thanks', () => {
	it('goes only to Roster people, never to yourself, with a known reason', async () => {
		const [a, b] = await names();
		expect((await giveThanks(db, { by: a, to: [a], reason: 'calm' }, NOW)).ok).toBe(false);
		expect((await giveThanks(db, { by: a, to: ['Nobody'], reason: 'calm' }, NOW)).ok).toBe(false);
		expect((await giveThanks(db, { by: a, to: [b], reason: 'best' }, NOW)).ok).toBe(false);
		expect(
			(await giveThanks(db, { by: a, to: [b], reason: 'calm', sunday: '2027-12-26' }, NOW)).ok
		).toBe(false);
		expect((await giveThanks(db, { by: a, to: [b], reason: 'calm' }, NOW)).ok).toBe(true);
		// The same thanks twice in a day is one.
		expect((await giveThanks(db, { by: a, to: [b], reason: 'calm' }, NOW)).ok).toBe(false);
		expect(await thanksFor(db, b)).toHaveLength(1);
		expect(await thanksFor(db, a)).toHaveLength(0);
	});
	it('limits a leader per day, and archiving does not free it', async () => {
		const all = await names();
		const [by, to] = all;
		for (let i = 0; i < THANKS_PER_DAY; i++)
			db.raw
				.prepare(
					`INSERT INTO thanks (id, to_person, from_person, reason, given_on, created_at, archived_at)
					 VALUES (?, ?, ?, 'great', '2027-03-01', ?, ?)`
				)
				.run(`t${i}`, to, by, NOW.toISOString(), NOW.toISOString());
		const r = await giveThanks(db, { by, to: [to], reason: 'calm' }, NOW);
		expect(r).toMatchObject({ ok: false, status: 429 });
		const next = await giveThanks(db, { by, to: [to], reason: 'calm' }, later(86_400_000));
		expect(next.ok).toBe(true);
	});
	it('keeps the daily limit when two sends arrive at once', async () => {
		const [by, to, other] = await names();
		for (let i = 0; i < THANKS_PER_DAY - 1; i++)
			db.raw
				.prepare(
					`INSERT INTO thanks (id, to_person, from_person, reason, given_on, created_at, archived_at)
					 VALUES (?, ?, ?, 'great', '2027-03-01', ?, ?)`
				)
				.run(`t${i}`, to, by, NOW.toISOString(), NOW.toISOString());
		const results = await Promise.all([
			giveThanks(db, { by, to: [to], reason: 'calm' }, NOW),
			giveThanks(db, { by, to: [other], reason: 'calm' }, NOW)
		]);
		expect(results.filter((r) => r.ok)).toHaveLength(1);
		const n = db.raw
			.prepare(`SELECT COUNT(*) AS n FROM thanks WHERE from_person = ? AND given_on = ?`)
			.get(by, '2027-03-01') as { n: number };
		expect(n.n).toBe(THANKS_PER_DAY);
	});
	it('is archived, never deleted, and audited', async () => {
		const [a, b] = await names();
		await giveThanks(db, { by: a, to: [b], reason: 'taught', note: '  Kind   work ' }, NOW);
		const [t] = await thanksFor(db, b);
		expect(t.note).toBe('Kind work');
		expect(await archiveThanks(db, t.id, a)).toBe(true);
		expect(await archiveThanks(db, t.id, a)).toBe(false);
		expect(await thanksFor(db, b)).toEqual([]);
		const rows = db.raw.prepare(`SELECT COUNT(*) AS n FROM thanks`).get() as { n: number };
		expect(rows.n).toBe(1);
		const log = db.raw.prepare(`SELECT action FROM audit WHERE action LIKE 'thanks.%'`).all() as {
			action: string;
		}[];
		expect(log.map((l) => l.action).sort()).toEqual(['thanks.archive', 'thanks.give']);
	});
	it('gives a small XP and a badge to the receiver only, and shows only to them', async () => {
		const [a, b, c] = await names();
		await giveThanks(db, { by: a, to: [b], reason: 'stepped-in' }, NOW);
		const who = (p: string) => ({
			person: p,
			rota: p,
			roles: ['volunteer'] as const,
			today: '2027-03-01'
		});
		const mine = buildProfile(await loadXpFacts(db, who(b)), null, '2027-03-01');
		expect(mine.totals.bySource.thanks).toEqual({ points: 20, count: 1 });
		expect(mine.earned).toContain('thanks-first');
		const other = buildProfile(await loadXpFacts(db, who(c)), null, '2027-03-01');
		expect(other.totals.bySource.thanks.count).toBe(0);

		const viewer = (rota: string) => ({
			rota,
			roles: ['volunteer'] as const,
			today: '2027-03-01',
			now: later(1000).toISOString()
		});
		const kinds = async (p: string) =>
			(await forYou(db, viewer(p))).items.filter((i) => i.kind === 'thanks');
		expect(await kinds(b)).toHaveLength(1);
		expect(await kinds(c)).toHaveLength(0);
		await markThanksSeen(db, b);
		expect((await thanksFor(db, b))[0].seenAt).toBeTruthy();
	});
	it('never tells anyone to practise', async () => {
		const [a] = await names();
		await recordRound(db, a, 'on-cue', 10, NOW);
		const list = await forYou(db, {
			rota: a,
			roles: ['volunteer'],
			today: '2027-03-01',
			now: NOW.toISOString()
		});
		// A badge already earned may be shown; nothing else mentions practice.
		const others = list.items.filter((i) => i.kind !== 'badge' && i.kind !== 'level');
		expect(JSON.stringify(others)).not.toMatch(/practice|drill|warm/i);
	});
});

describe('the Sunday recap', () => {
	const after = (date: string) => new Date(`${date}T20:00:00Z`);

	it('is assembled from the hub without a live run', async () => {
		const date = await servedDay();
		const team = await sundayTeam(db, date);
		const row = await generateRecap(db, date, 'Pat', after(date));
		expect(row!.data.served.map((p) => p.person)).toEqual(team);
		expect(row!.data.live).toBeNull();
		expect(row!.data.nextTime).toEqual([]);
		expect(recapWords(row!.data, 12)).toContain('about 12');
	});
	it("takes next-time points only from the show report's own words", async () => {
		const date = await servedDay();
		const live: LiveRun = {
			summary: 'It ran to time.',
			timeline: [{ at: '9:30', label: 'Welcome' }],
			report: ['Quiet morning.'],
			nextTime: ['Check the battery.', 'Open the doors early.', 'A third one.']
		};
		const row = await generateRecap(db, date, 'Pat', after(date), async () => live);
		expect(row!.data.nextTime).toEqual(['Check the battery.', 'Open the doors early.']);
		expect(row!.data.live!.summary).toBe('It ran to time.');
		const broken = await generateRecap(db, date, 'Pat', after(date), async () => {
			throw new Error('no table');
		});
		expect(broken!.data.live).toBeNull();
	});
	it('is never made for a day to come', async () => {
		const date = await servedDay();
		expect(await generateRecap(db, date, 'Pat', new Date('2000-01-01T12:00:00Z'))).toBeNull();
	});
	it("keeps the leader's words when the facts are gathered again", async () => {
		const date = await servedDay();
		await generateRecap(db, date, 'Pat', after(date));
		expect(await saveRecap(db, date, { words: 'Ours.', viewers: 'many' }, 'Pat')).toMatchObject({
			ok: false
		});
		await saveRecap(db, date, { words: 'Ours.', viewers: '34' }, 'Pat');
		await generateRecap(db, date, 'Pat', after(date));
		expect(await getRecap(db, date)).toMatchObject({ words: 'Ours.', viewers: 34 });
	});
	it('gives a volunteer their own part only, and keeps thanks out of the team words', async () => {
		const date = await servedDay();
		const team = await sundayTeam(db, date);
		const [me, other] = team;
		const coord = (await names()).find((n) => !team.includes(n))!;
		await giveThanks(
			db,
			{ by: coord, to: [me], reason: 'calm', sunday: date, note: 'Private words' },
			after(date)
		);
		await giveThanks(
			db,
			{ by: coord, to: [other], reason: 'great', sunday: date, note: 'Other words' },
			after(date)
		);
		const row = await generateRecap(db, date, coord, after(date));
		const mine = await myRecap(db, me, date);
		expect(mine!.thanks.map((t) => t.note)).toEqual(['Private words']);
		expect(JSON.stringify(mine)).not.toContain('Other words');
		expect(await myRecap(db, coord, date)).toBeNull();
		expect(recapWords(row!.data, null)).not.toMatch(/thanks|Private words|Calm/i);
		expect(ownPart(row!.data, 'Nobody', await thanksOn(db, date))).toBeNull();
	});
	it('is made once on Monday morning, and not at other times', async () => {
		const date = await servedDay();
		const monday = new Date(`${date}T14:00:00Z`);
		monday.setUTCDate(monday.getUTCDate() + 1);
		if (new Date(`${date}T12:00:00Z`).getUTCDay() !== 0) return;
		expect(recapDue(monday)).toBe(date);
		expect(recapDue(new Date(`${date}T14:00:00Z`))).toBeNull();
		expect(await maybeGenerateRecap(db, monday)).toBe(true);
		expect(await maybeGenerateRecap(db, monday)).toBe(false);
	});
	it('publishes to team news once', async () => {
		const date = await servedDay();
		await generateRecap(db, date, 'Pat', after(date));
		const first = await publishRecap(db, date, 'all', 'Sunday recap', 'Pat');
		expect(first.ok).toBe(true);
		expect((await publishRecap(db, date, 'all', 'Sunday recap', 'Pat')).ok).toBe(false);
		expect((await getRecap(db, date))!.newsSlug).toBeTruthy();
	});
});
