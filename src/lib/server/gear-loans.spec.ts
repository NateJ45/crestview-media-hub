// The kit bag over the real migrations (node:sqlite). Placeholder kit and names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { loanWords } from '#lib/kit.js';
import { KIND_META } from '#lib/notices.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { FOR_YOU_SOURCES, forYou, type ForYouViewer } from './for-you';
import {
	allKitOut,
	kitShelf,
	myKit,
	openLoanFor,
	openLoans,
	returnItem,
	takeItem,
	takeKit
} from './gear-loans';
import { PUSH_SOURCES } from './push';
import { addGear } from './search/seed.testutil';
import { claimShoot, createShoot } from './shoots';

const TODAY = '2026-12-02';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await addGear(db, 'body01', 'Camera body A', 'Church camera', { job: 'photo' });
	await addGear(db, 'lens01', 'Wide lens', 'Wide', { job: 'photo' });
	await addGear(db, 'gimb01', 'Gimbal', 'Smooth video', { job: 'video' });
	await addGear(db, 'desk01', 'Sound desk', 'Booth desk', { job: 'sound' });
});

describe('taking and returning', () => {
	it('takes Creative kit and shows a first name', async () => {
		const r = await takeItem(db, 'body01', 'Sam Placeholder', {
			today: TODAY,
			dueOn: '2026-12-09'
		});
		expect(r.ok).toBe(true);
		const open = await openLoans(db, 'Pat Other');
		expect(open.body01).toMatchObject({ who: 'Sam', mine: false, dueOn: '2026-12-09' });
		expect(JSON.stringify(open)).not.toContain('Placeholder');
		expect((await openLoans(db, 'Sam Placeholder')).body01.mine).toBe(true);
		expect(loanWords(open.body01, TODAY)).toBe('With Sam, back by Wed, Dec 9');
		expect(loanWords(null, TODAY)).toBe('In the cupboard');
	});

	it('never loans AV gear or an unknown item', async () => {
		expect(await takeItem(db, 'desk01', 'Sam Placeholder', { today: TODAY })).toEqual({
			ok: false,
			reason: 'not_kit'
		});
		expect(await takeItem(db, 'nope00', 'Sam Placeholder', { today: TODAY })).toEqual({
			ok: false,
			reason: 'missing'
		});
	});

	it('has one winner when two people take the same item at once', async () => {
		const both = await Promise.all([
			takeItem(db, 'body01', 'Sam Placeholder', { today: TODAY }),
			takeItem(db, 'body01', 'Pat Other', { today: TODAY })
		]);
		expect(both.filter((r) => r.ok)).toHaveLength(1);
		expect(both.find((r) => !r.ok)).toEqual({ ok: false, reason: 'taken' });
		const rows = await db
			.prepare(
				`SELECT COUNT(*) AS n FROM gear_loans WHERE gear_id = 'body01' AND returned_at IS NULL`
			)
			.first<{ n: number }>();
		expect(rows?.n).toBe(1);
	});

	it('lets the holder or a leader bring it back, nobody else, and then it can go out again', async () => {
		await takeItem(db, 'body01', 'Sam Placeholder', { today: TODAY });
		expect(await returnItem(db, 'body01', 'Pat Other')).toEqual({ ok: false, reason: 'not_yours' });
		expect(await openLoanFor(db, 'body01', 'Sam Placeholder')).not.toBeNull();
		expect(await returnItem(db, 'body01', 'Sam Placeholder')).toEqual({ ok: true });
		expect(await returnItem(db, 'body01', 'Sam Placeholder')).toEqual({
			ok: false,
			reason: 'none'
		});
		expect((await takeItem(db, 'body01', 'Pat Other', { today: TODAY })).ok).toBe(true);
		expect(await returnItem(db, 'body01', 'Jordan Leader', { leader: true })).toEqual({ ok: true });
		// Closed, never deleted.
		const n = await db.prepare(`SELECT COUNT(*) AS n FROM gear_loans`).first<{ n: number }>();
		expect(n?.n).toBe(2);
	});

	it("lists my kit, a leader's everything, and the shelf without what is out", async () => {
		await takeItem(db, 'body01', 'Sam Placeholder', { today: TODAY, dueOn: '2026-12-05' });
		await takeItem(db, 'gimb01', 'Pat Other', { today: TODAY, dueOn: '2026-12-04' });
		expect((await myKit(db, 'Sam Placeholder')).map((k) => k.name)).toEqual(['Camera body A']);
		expect(await myKit(db, '')).toEqual([]);
		expect((await allKitOut(db, 'Jordan Leader')).map((k) => k.gearId)).toEqual([
			'gimb01',
			'body01'
		]);
		expect((await kitShelf(db)).map((g) => g.id)).toEqual(['lens01']);
	});
});

describe('kit for a shoot', () => {
	it('takes several items due the day after the shoot, only for someone holding a spot', async () => {
		const s = await createShoot(
			db,
			{
				title: 'Advent concert',
				date: '2026-12-06',
				start: '16:30',
				kind: 'both',
				needs: 2,
				brief: ''
			},
			'Jordan'
		);
		if (!s.ok) throw new Error('shoot');
		const none = await takeKit(db, ['body01', 'lens01'], 'Sam Placeholder', {
			today: TODAY,
			shootId: s.shoot.id
		});
		expect(none.taken).toEqual([]);
		expect(none.refused.every((r) => r.reason === 'shoot')).toBe(true);

		await claimShoot(db, s.shoot.id, 'Sam Placeholder', 'photo', TODAY);
		const r = await takeKit(db, ['body01', 'lens01', 'desk01', 'body01'], 'Sam Placeholder', {
			today: TODAY,
			shootId: s.shoot.id
		});
		expect(r.taken).toEqual(['body01', 'lens01']);
		expect(r.refused).toEqual([{ gearId: 'desk01', reason: 'not_kit' }]);
		expect((await openLoans(db, 'x')).body01).toMatchObject({
			dueOn: '2026-12-07',
			shootId: s.shoot.id
		});
	});
});

describe('due back in For you', () => {
	const viewer = (rota: string, today: string): ForYouViewer => ({
		rota,
		roles: ['volunteer', 'creative:member'] as AnyRole[],
		today,
		now: `${today}T15:00:00.000Z`
	});
	const keys = async (v: ForYouViewer) =>
		(await forYou(db, v)).items.filter((i) => i.kind === 'kit-due');

	it('speaks to the borrower only, from the day after, in plain words', async () => {
		await takeItem(db, 'body01', 'Sam Placeholder', { today: TODAY, dueOn: '2026-12-03' });
		expect(await keys(viewer('Sam Placeholder', '2026-12-03'))).toHaveLength(0);
		const late = await keys(viewer('Sam Placeholder', '2026-12-04'));
		expect(late).toHaveLength(1);
		expect(late[0].title).toContain('Camera body A was due back');
		expect(late[0].title).not.toMatch(/overdue|late/i);
		expect(await keys(viewer('Pat Other', '2026-12-04'))).toHaveLength(0);
		await returnItem(db, 'body01', 'Sam Placeholder');
		expect(await keys(viewer('Sam Placeholder', '2026-12-04'))).toHaveLength(0);
	});

	it('is hub only and never pushed', () => {
		expect(KIND_META['kit-due'].push).toBeFalsy();
		expect(PUSH_SOURCES.map((s) => s.kind)).not.toContain('kit-due');
		expect(FOR_YOU_SOURCES.find((s) => s.kind === 'kit-due')?.cap).toBe('shoots.read');
	});
});
