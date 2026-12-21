// Shared shot ticks over the real migrations (node:sqlite). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { allShots, parseShotList } from '#lib/shot-list.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { claimShoot, createShoot, unclaimShoot } from './shoots';
import { setShotTick, tickView, ticksForShoots } from './shot-ticks';

const TODAY = '2026-12-01';
let db: ReturnType<typeof memoryD1>;
let shootId: string;
const BRIEF = 'Fellowship 4:00:\n! Photo: Welcome table\nVideo: The carol\nBoth: The kids';
const keys = () => allShots(parseShotList(BRIEF)).map((s) => s.key);

beforeEach(async () => {
	db = memoryD1();
	const made = await createShoot(
		db,
		{
			title: 'Christmas Eve',
			date: '2026-12-24',
			start: '16:00',
			kind: 'both',
			needs: 3,
			brief: BRIEF
		},
		'Nathan'
	);
	if (!made.ok) throw new Error('setup');
	shootId = made.shoot.id;
	await claimShoot(db, shootId, 'Sam Example', 'photo', TODAY);
	await claimShoot(db, shootId, 'Pat Example', 'video', TODAY);
});

describe('ticking a shot', () => {
	it('frees the shots someone had ticked when they give their spot back, so the crew can take them', async () => {
		await setShotTick(db, shootId, keys()[0], true, 'Sam Example');
		await unclaimShoot(db, shootId, 'Sam Example');
		expect((await ticksForShoots(db, [shootId])).get(shootId) ?? []).toEqual([]);
		expect(await setShotTick(db, shootId, keys()[0], true, 'Pat Example')).toEqual({
			ok: true,
			on: true
		});
	});

	it('needs a live claim on the shoot', async () => {
		const r = await setShotTick(db, shootId, keys()[0], true, 'Jordan Example');
		expect(r).toEqual({ ok: false, reason: 'no-claim' });
		expect((await ticksForShoots(db, [shootId])).size).toBe(0);
	});

	it('shows who got it, by first name only', async () => {
		expect(await setShotTick(db, shootId, keys()[0], true, 'Sam Example')).toEqual({
			ok: true,
			on: true
		});
		const t = (await ticksForShoots(db, [shootId])).get(shootId);
		expect(t).toHaveLength(1);
		expect(tickView(t, 'Pat Example')).toEqual({ [keys()[0]]: { who: 'Sam', mine: false } });
		expect(tickView(t, 'Sam Example')[keys()[0]].mine).toBe(true);
	});

	it('refuses a second tick of the same shot and says who has it (a race loses cleanly)', async () => {
		const [a, b] = await Promise.all([
			setShotTick(db, shootId, keys()[1], true, 'Sam Example'),
			setShotTick(db, shootId, keys()[1], true, 'Pat Example')
		]);
		const wins = [a, b].filter((r) => r.ok);
		expect(wins).toHaveLength(1);
		const lost = [a, b].find((r) => !r.ok)!;
		expect(lost).toMatchObject({ ok: false, reason: 'taken' });
		const rows = (await ticksForShoots(db, [shootId])).get(shootId)!;
		expect(rows).toHaveLength(1);
	});

	it('refuses a key the brief does not have, and a shoot that is not there', async () => {
		expect(await setShotTick(db, shootId, 'zzzzzz', true, 'Sam Example')).toEqual({
			ok: false,
			reason: 'unknown'
		});
		expect(await setShotTick(db, 'nope', keys()[0], true, 'Sam Example')).toEqual({
			ok: false,
			reason: 'missing'
		});
	});

	it('lets anyone with a spot untick, archives the row (never deletes) and allows a re-tick', async () => {
		await setShotTick(db, shootId, keys()[2], true, 'Sam Example');
		expect(await setShotTick(db, shootId, keys()[2], false, 'Pat Example')).toEqual({
			ok: true,
			on: false
		});
		expect((await ticksForShoots(db, [shootId])).size).toBe(0);
		const all = await db.prepare(`SELECT archived_at FROM shoot_shot_ticks`).all<{
			archived_at: string | null;
		}>();
		expect(all.results).toHaveLength(1);
		expect(all.results[0].archived_at).not.toBeNull();
		expect(await setShotTick(db, shootId, keys()[2], true, 'Pat Example')).toEqual({
			ok: true,
			on: true
		});
		const rows = await db
			.prepare(`SELECT COUNT(*) AS n FROM shoot_shot_ticks`)
			.first<{ n: number }>();
		expect(rows!.n).toBe(2);
	});

	it('an untick by someone with no spot is refused, and a double untick is harmless', async () => {
		await setShotTick(db, shootId, keys()[0], true, 'Sam Example');
		expect(await setShotTick(db, shootId, keys()[0], false, 'Jordan Example')).toEqual({
			ok: false,
			reason: 'no-claim'
		});
		expect((await ticksForShoots(db, [shootId])).get(shootId)).toHaveLength(1);
		expect(await setShotTick(db, shootId, keys()[1], false, 'Sam Example')).toEqual({
			ok: true,
			on: false
		});
	});

	it('writes audit rows with ids only', async () => {
		await setShotTick(db, shootId, keys()[0], true, 'Sam Example');
		const rows = await db
			.prepare(`SELECT detail FROM audit WHERE action = 'shoot.tick'`)
			.all<{ detail: string }>();
		expect(rows.results).toHaveLength(1);
		expect(rows.results[0].detail).not.toContain(keys()[0]);
		expect(rows.results[0].detail).toContain(shootId);
	});

	it('reads the ticks of several shoots in one call', async () => {
		await setShotTick(db, shootId, keys()[0], true, 'Sam Example');
		const m = await ticksForShoots(db, [shootId, shootId, 'other']);
		expect([...m.keys()]).toEqual([shootId]);
		expect((await ticksForShoots(db, [])).size).toBe(0);
	});
});
