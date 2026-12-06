// Gear upkeep and the wishlist over the real migrations (node:sqlite). Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import {
	cleanUpkeepInput,
	cleanWishInput,
	dueNow,
	rollDate,
	upkeepState,
	upkeepWords
} from '#lib/gear-upkeep.js';
import { CAPABILITIES } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createGear } from './gear';
import {
	addWish,
	archiveUpkeep,
	archiveWish,
	createUpkeep,
	dueUpkeep,
	listUpkeep,
	listWishes,
	markUpkeepDone,
	setWishStatus,
	setWishVote,
	updateUpkeep,
	upkeepForQueue,
	upkeepLog,
	upkeepLogs
} from './gear-upkeep';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const at = (iso: string) => new Date(`${iso}T15:00:00Z`);
const job = (o: Record<string, unknown> = {}) => ({
	what: 'Replace mic batteries',
	gearId: '',
	room: 'Main Sanctuary',
	everyN: 4,
	everyUnit: 'weeks',
	role: 'Sound',
	howto: 'Swap all packs.',
	guide: '',
	firstDue: '2027-01-10',
	...o
});

describe('dates and words', () => {
	it('rolls weeks and months, clamping month ends', () => {
		expect(rollDate('2027-01-01', 2, 'weeks')).toBe('2027-01-15');
		expect(rollDate('2027-01-31', 1, 'months')).toBe('2027-02-28');
		expect(rollDate('2027-11-15', 3, 'months')).toBe('2028-02-15');
	});
	it('states are neutral until overdue, never red words', () => {
		expect(upkeepState('2027-03-01', '2027-01-01')).toBe('later');
		expect(upkeepState('2027-01-05', '2027-01-01')).toBe('soon');
		expect(upkeepState('2027-01-01', '2027-01-01')).toBe('due');
		expect(upkeepState('2026-12-25', '2027-01-01')).toBe('due');
		expect(upkeepState('2026-11-01', '2027-01-01')).toBe('overdue');
		expect(upkeepWords('2027-01-01', '2027-01-01')).toBe('Due today');
		expect(upkeepWords('2027-01-06', '2027-01-01')).toBe('Due in 5 days');
		expect(upkeepWords('2026-11-01', '2027-01-01')).toMatch(/^Overdue by \d+ weeks$/);
	});
	it('checks input', () => {
		const bad = cleanUpkeepInput(
			job({ what: '', room: '', everyN: 0, guide: 'Bad Slug' }),
			'2027-01-01'
		);
		expect(bad.ok).toBe(false);
		if (!bad.ok)
			expect(Object.keys(bad.problems).sort()).toEqual(['every', 'guide', 'what', 'where']);
		expect(cleanUpkeepInput(job({ everyN: 100 }), '2027-01-01').ok).toBe(false);
		expect(
			cleanWishInput({ name: 'Spare mic', why: '', priority: 'someday', link: 'javascript:1' }).ok
		).toBe(false);
		expect(
			cleanWishInput({
				name: 'Spare mic',
				why: '',
				priority: 'someday',
				link: 'https://example.org/x'
			}).ok
		).toBe(true);
	});
	it('dueNow keeps due and overdue, soonest first', () => {
		const out = dueNow(
			[{ nextDue: '2027-02-01' }, { nextDue: '2026-12-01' }, { nextDue: '2027-01-01' }],
			'2027-01-01'
		);
		expect(out.map((j) => j.nextDue)).toEqual(['2026-12-01', '2027-01-01']);
	});
});

describe('upkeep jobs', () => {
	it('creates on a room or an item, lists soonest first, joins the item name', async () => {
		const g = await createGear(db, 'Pat Example', {
			name: 'Desk A',
			kind: 'desk',
			job: 'sound',
			room: 'Main Sanctuary',
			purpose: '',
			guides: [],
			state: 'working',
			notes: ''
		});
		if (!g.ok || !('id' in g)) throw new Error('gear');
		await createUpkeep(db, 'Pat Example', job({ firstDue: '2027-02-01' }), at('2027-01-01'));
		await createUpkeep(
			db,
			'Pat Example',
			job({ what: 'Firmware check', gearId: g.id, room: '', firstDue: '2027-01-05' }),
			at('2027-01-01')
		);
		const l = await listUpkeep(db);
		expect(l.map((j) => j.what)).toEqual(['Firmware check', 'Replace mic batteries']);
		expect(l[0].gearName).toBe('Desk A');
		expect(l[0].room).toBe('Main Sanctuary');
		expect(
			await createUpkeep(db, 'Pat Example', job({ gearId: 'zzzzzz' }), at('2027-01-01'))
		).toMatchObject({ ok: false });
	});

	it('done rolls the next date once, logs first names, and a stale tap changes nothing', async () => {
		const c = await createUpkeep(db, 'Pat Example', job(), at('2027-01-01'));
		if (!c.ok || !('id' in c)) throw new Error('create');
		const r = await markUpkeepDone(
			db,
			'Sam Sample',
			c.id,
			'2027-01-10',
			'All swapped',
			at('2027-01-12')
		);
		expect(r).toEqual({ ok: true, nextDue: '2027-02-09' });
		// A second person tapping the same card, still showing the old date.
		expect(await markUpkeepDone(db, 'Jo Other', c.id, '2027-01-10', '', at('2027-01-12'))).toEqual({
			ok: false,
			reason: 'already'
		});
		const [j] = await listUpkeep(db);
		expect(j.lastDone).toBe('2027-01-12');
		expect(j.lastDoneBy).toBe('Sam');
		expect(j.nextDue).toBe('2027-02-09');
		expect(await upkeepLog(db, c.id)).toEqual([
			{ doneOn: '2027-01-12', by: 'Sam', note: 'All swapped' }
		]);
		expect(await markUpkeepDone(db, 'Sam Sample', 'nope', 'x', '', at('2027-01-12'))).toEqual({
			ok: false,
			reason: 'missing'
		});
	});

	it('reads every job’s log in one query, the same rows as one job at a time', async () => {
		const made = [];
		for (const what of ['Replace mic batteries', 'Clean the lenses', 'Test the radios']) {
			const r = await createUpkeep(db, 'Pat Example', job({ what }), at('2027-01-01'));
			if (!r.ok || !('id' in r)) throw new Error('create');
			made.push(r);
		}
		const [a, b, c] = made;
		// Job a is done three times (each tap names the date it saw), job b once, job c never.
		let seen = (await listUpkeep(db)).find((j) => j.id === a.id)!.nextDue;
		for (const [day, note] of [
			['2027-01-12', 'one'],
			['2027-02-12', 'two'],
			['2027-03-12', 'three']
		]) {
			const r = await markUpkeepDone(db, 'Sam Sample', a.id, seen, note, at(day));
			if (!r.ok) throw new Error('x');
			seen = r.nextDue;
		}
		const bDue = (await listUpkeep(db)).find((j) => j.id === b.id)!.nextDue;
		await markUpkeepDone(db, 'Jo Other', b.id, bDue, '', at('2027-01-20'));
		const many = await upkeepLogs(db, [a.id, b.id, c.id, a.id], 2);
		expect(many.get(a.id)).toEqual(await upkeepLog(db, a.id, 2));
		expect(many.get(a.id)?.map((l) => l.note)).toEqual(['three', 'two']);
		expect(many.get(b.id)).toEqual(await upkeepLog(db, b.id, 2));
		expect(many.has(c.id)).toBe(false);
		expect((await upkeepLogs(db, [])).size).toBe(0);
	});

	it('due list, edit re-rolls from last done, archive hides but keeps rows', async () => {
		const c = await createUpkeep(
			db,
			'Pat Example',
			job({ firstDue: '2027-01-02' }),
			at('2027-01-01')
		);
		if (!c.ok || !('id' in c)) throw new Error('create');
		expect((await dueUpkeep(db, '2027-01-03')).length).toBe(1);
		await markUpkeepDone(db, 'Sam Sample', c.id, '2027-01-02', '', at('2027-01-03'));
		expect((await dueUpkeep(db, '2027-01-04')).length).toBe(0);
		await updateUpkeep(
			db,
			'Pat Example',
			c.id,
			job({ everyN: 2, everyUnit: 'months' }),
			at('2027-01-04')
		);
		expect((await listUpkeep(db))[0].nextDue).toBe('2027-03-03');
		expect(await archiveUpkeep(db, 'Pat Example', c.id, at('2027-01-05'))).toBe(true);
		expect(await listUpkeep(db)).toEqual([]);
		const kept = await db.prepare('SELECT COUNT(*) AS n FROM gear_upkeep').first<{ n: number }>();
		expect(kept?.n).toBe(1);
		const audits = await db
			.prepare(`SELECT detail FROM audit WHERE action LIKE 'gear.upkeep.%'`)
			.all<{ detail: string }>();
		for (const a of audits.results) expect(a.detail).not.toMatch(/battery|Sam|Pat/i);
	});
});

describe('wishlist', () => {
	const wish = { name: 'Spare lapel mic', why: 'Ours crackles', priority: 'soon', link: '' };

	it('one vote each, counts only, own vote shown as mine', async () => {
		const w = await addWish(db, 'Pat Example', wish, at('2027-01-01'));
		if (!w.ok || !('id' in w)) throw new Error('add');
		await setWishVote(db, 'Sam Sample', w.id, true);
		await setWishVote(db, 'Sam Sample', w.id, true);
		await setWishVote(db, 'Jo Other', w.id, true);
		const [mine] = await listWishes(db, 'Sam Sample');
		expect(mine).toMatchObject({ votes: 2, mine: true, from: 'Pat' });
		expect(Object.keys(mine)).not.toContain('voters');
		const [other] = await listWishes(db, 'Nobody Yet');
		expect(other).toMatchObject({ votes: 2, mine: false });
		await setWishVote(db, 'Sam Sample', w.id, false);
		expect((await listWishes(db, 'Sam Sample'))[0]).toMatchObject({ votes: 1, mine: false });
		await setWishVote(db, 'Sam Sample', w.id, true);
		expect((await listWishes(db, 'Sam Sample'))[0]).toMatchObject({ votes: 2, mine: true });
		expect(await setWishVote(db, 'Sam Sample', 'nope', true)).toBe(false);
	});

	it('status is a fixed list, archive keeps the row, a day has a limit, no price field exists', async () => {
		const w = await addWish(db, 'Pat Example', wish, at('2027-01-01'));
		if (!w.ok || !('id' in w)) throw new Error('add');
		expect(await setWishStatus(db, 'Lee Leader', w.id, 'asked')).toBe(true);
		expect(await setWishStatus(db, 'Lee Leader', w.id, 'bought')).toBe(false);
		expect((await listWishes(db, 'x'))[0].status).toBe('asked');
		expect(await archiveWish(db, 'Lee Leader', w.id)).toBe(true);
		expect(await listWishes(db, 'x')).toEqual([]);
		for (let i = 0; i < 4; i++)
			await addWish(db, 'Pat Example', { ...wish, name: `Thing ${i}` }, at('2027-01-01'));
		expect(await addWish(db, 'Pat Example', wish, at('2027-01-01'))).toEqual({
			ok: false,
			limited: true
		});
		const cols = await db.prepare(`PRAGMA table_info(gear_wishes)`).all<{ name: string }>();
		expect(cols.results.map((c) => c.name).join()).not.toMatch(/price|cost|serial/);
	});
});

describe('Needs you', () => {
	it('one quiet row for leaders only, linking to the schedule', async () => {
		await createUpkeep(db, 'Pat Example', job({ firstDue: '2026-12-01' }), at('2026-12-01'));
		const leader = await upkeepForQueue(db, ['coordinator'], '2027-01-20');
		expect(leader).toEqual([
			{ what: 'Replace mic batteries', where: 'Main Sanctuary', overdue: true }
		]);
		expect(await upkeepForQueue(db, ['av:member'], '2027-01-20')).toEqual([]);
	});
});

describe('who may', () => {
	it('everyone on the team marks and votes; leaders change the schedule and status', () => {
		expect(CAPABILITIES['gear.read']).toContain('av:member');
		expect(CAPABILITIES['gear.manage']).not.toContain('av:member');
		for (const cap of ['gear.read', 'gear.manage'] as const)
			for (const r of CAPABILITIES[cap]) expect(String(r)).not.toMatch(/^worship/);
	});
});
