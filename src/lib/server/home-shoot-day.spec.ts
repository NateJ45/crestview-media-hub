// The shoot-day card's read over the real migrations (node:sqlite): who gets it and when, the
// crew by first name, the shared ticks. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { allShots, parseShotList } from '#lib/shot-list.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { loadShootDay } from './home-shoot-day';
import { claimShoot, createShoot, unclaimShoot } from './shoots';
import { setShotTick } from './shot-ticks';

const BRIEF = 'Fellowship 4:00:\nPhoto: Welcome table\nVideo: The carol';
const keys = () => allShots(parseShotList(BRIEF)).map((s) => s.key);
// The church keeps America/New_York: 15:00Z on 24 December is 10:00 there.
const MORNING = new Date('2026-12-24T15:00:00Z');
const AFTERNOON = new Date('2026-12-24T22:30:00Z'); // 5:30pm
let db: ReturnType<typeof memoryD1>;

async function shoot(over: Record<string, unknown> = {}) {
	const made = await createShoot(
		db,
		{
			title: 'Candlelight service',
			date: '2026-12-24',
			start: '16:00',
			endTime: '18:00',
			place: 'Fellowship hall',
			kind: 'both',
			needs: 4,
			brief: BRIEF,
			situations: ['candlelight'],
			uploadBy: '2026-12-27',
			...over
		} as Parameters<typeof createShoot>[1],
		'Nathan'
	);
	if (!made.ok) throw new Error('setup');
	return made.shoot.id;
}

beforeEach(() => {
	db = memoryD1();
});

describe('who gets the card', () => {
	it('is nobody without a live claim', async () => {
		await shoot();
		expect(await loadShootDay(db, 'Sam Example', MORNING)).toBeNull();
	});

	it('is nobody off the Roster (an empty name never matches a claim)', async () => {
		const id = await shoot();
		await claimShoot(db, id, 'Sam Example', 'photo', '2026-12-20');
		expect(await loadShootDay(db, '', MORNING)).toBeNull();
	});

	it('is the claimant on the day, on any day of the week, with the arrive time and place', async () => {
		const id = await shoot();
		await claimShoot(db, id, 'Sam Example', 'photo', '2026-12-20');
		const d = await loadShootDay(db, 'Sam Example', MORNING);
		expect(d).toMatchObject({
			id,
			state: 'day',
			title: 'Candlelight service',
			place: 'Fellowship hall',
			job: 'photo',
			arriveBy: '15:45',
			situations: ['candlelight'],
			uploadBy: '2026-12-27',
			uploaded: false,
			today: '2026-12-24',
			at: '10:00'
		});
	});

	it('names the others on it by first name only, never the viewer', async () => {
		const id = await shoot();
		await claimShoot(db, id, 'Sam Example', 'photo', '2026-12-20');
		await claimShoot(db, id, 'Pat Example', 'video', '2026-12-20');
		const d = await loadShootDay(db, 'Sam Example', MORNING);
		expect(d?.crew).toEqual([{ name: 'Pat', job: 'video' }]);
		expect(JSON.stringify(d)).not.toContain('Example');
	});

	it('goes quiet when the person gives their spot back', async () => {
		const id = await shoot();
		await claimShoot(db, id, 'Sam Example', 'photo', '2026-12-20');
		await unclaimShoot(db, id, 'Sam Example');
		expect(await loadShootDay(db, 'Sam Example', MORNING)).toBeNull();
	});
});

describe('the part of the day', () => {
	it('is the eve tomorrow from 5pm, and coming up until then', async () => {
		const id = await shoot({ date: '2026-12-25' });
		await claimShoot(db, id, 'Sam Example', 'video', '2026-12-20');
		expect((await loadShootDay(db, 'Sam Example', MORNING))!.state).toBe('soon');
		expect(await loadShootDay(db, 'Sam Example', AFTERNOON)).toMatchObject({
			state: 'eve',
			job: 'video'
		});
	});

	it('is after once the end time has passed, with whether they said they uploaded', async () => {
		const id = await shoot();
		await claimShoot(db, id, 'Sam Example', 'photo', '2026-12-20');
		const late = new Date('2026-12-24T23:30:00Z'); // 6:30pm
		expect(await loadShootDay(db, 'Sam Example', late)).toMatchObject({
			state: 'after',
			uploaded: false
		});
	});
});

describe('the crew ticks', () => {
	it('come with the card, by first name, and mark the viewer own', async () => {
		const id = await shoot();
		await claimShoot(db, id, 'Sam Example', 'photo', '2026-12-20');
		await claimShoot(db, id, 'Pat Example', 'video', '2026-12-20');
		await setShotTick(db, id, keys()[0], true, 'Pat Example');
		await setShotTick(db, id, keys()[1], true, 'Sam Example');
		const d = await loadShootDay(db, 'Sam Example', MORNING);
		expect(d?.ticks).toEqual({
			[keys()[0]]: { who: 'Pat', mine: false },
			[keys()[1]]: { who: 'Sam', mine: true }
		});
	});
});

describe('the cost', () => {
	it('is one query for the shoot, then one each for the crew, the ticks, the guides and the courses, however long the list', async () => {
		const id = await shoot({
			brief: Array.from({ length: 40 }, (_, i) => `Photo: Shot ${i}`).join('\n')
		});
		await claimShoot(db, id, 'Sam Example', 'photo', '2026-12-20');
		const seen: string[] = [];
		const spy = {
			prepare: (sql: string) => {
				seen.push(sql.replace(/\s+/g, ' ').trim().slice(0, 40));
				return db.prepare(sql);
			}
		} as unknown as D1Database;
		await loadShootDay(spy, 'Sam Example', MORNING);
		expect(seen).toHaveLength(5);
	});
});
