// The sign-ups page's writes over the real migrations (node:sqlite). Placeholder people only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	ENQUIRY_STAGES,
	STAGE_STATUS,
	addEnquiry,
	countNewEnquiries,
	listEnquiries,
	moveEnquiry,
	setEnquiryStage,
	setEnquiryStatus
} from './enquiries';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const NOW = new Date('2026-11-21T15:00:00Z');
const sam = { name: 'Sam', contact: 'sam@example.com', job: 'sound' as const };

async function one() {
	await addEnquiry(db, sam, 'h1', NOW);
	return (await listEnquiries(db))[0];
}

describe('stage', () => {
	it('starts as new, and the older status says the same', async () => {
		const e = await one();
		expect(e).toMatchObject({ stage: 'new', status: 'new', stageChangedBy: null });
	});

	it('moves to any stage and back, recording who and when', async () => {
		const e = await one();
		for (const stage of ['joined', 'new', 'tried', 'closed', 'contacted'] as const) {
			expect(await setEnquiryStage(db, e.id, stage, 'Alex', NOW)).toBe(true);
			expect((await listEnquiries(db))[0]).toMatchObject({
				stage,
				status: STAGE_STATUS[stage],
				stageChangedBy: 'Alex',
				stageChangedAt: NOW.toISOString()
			});
		}
	});

	it('keeps the old status, handled_by and the new count in step', async () => {
		const e = await one();
		await setEnquiryStage(db, e.id, 'tried', 'Alex', NOW);
		expect((await listEnquiries(db))[0]).toMatchObject({
			status: 'contacted',
			handledBy: 'Alex'
		});
		expect(await countNewEnquiries(db)).toBe(0);
		await setEnquiryStage(db, e.id, 'new', 'Alex', NOW);
		expect((await listEnquiries(db))[0]).toMatchObject({ status: 'new', handledBy: null });
		expect(await countNewEnquiries(db)).toBe(1);
	});

	it('an answer given on the Lead page says who and when, and never takes somebody back', async () => {
		const e = await one();
		const moved = { stageChangedBy: 'Alex', stageChangedAt: NOW.toISOString() };
		await setEnquiryStatus(db, e.id, 'contacted', 'Alex', NOW);
		expect((await listEnquiries(db))[0]).toMatchObject({ stage: 'contacted', ...moved });
		await setEnquiryStage(db, e.id, 'joined', 'Alex', NOW);
		await setEnquiryStatus(db, e.id, 'contacted', 'Pat', new Date(NOW.getTime() + 60_000));
		expect((await listEnquiries(db))[0]).toMatchObject({ stage: 'joined', ...moved });
	});

	it('never deletes: closed keeps the row and its contact', async () => {
		const e = await one();
		await setEnquiryStage(db, e.id, 'closed', 'Alex', NOW);
		const all = await listEnquiries(db);
		expect(all).toHaveLength(1);
		expect(all[0]).toMatchObject({ stage: 'closed', contact: 'sam@example.com' });
	});
});

describe('moveEnquiry', () => {
	it('checks the stage strictly and the id', async () => {
		const e = await one();
		const bad = [
			{ id: e.id, stage: 'archived' },
			{ id: e.id, stage: '' },
			{ id: e.id, stage: null },
			{ id: e.id, stage: 'NEW' },
			{ id: 'x', stage: 'joined' },
			{ id: 0, stage: 'joined' },
			{ id: -3, stage: 'joined' },
			{ id: 1.5, stage: 'joined' }
		];
		for (const input of bad)
			expect(await moveEnquiry(db, input, 'Alex')).toMatchObject({ ok: false, status: 400 });
		expect((await listEnquiries(db))[0].stage).toBe('new');
	});

	it('says plainly when the sign-up is gone', async () => {
		expect(await moveEnquiry(db, { id: 999, stage: 'joined' }, 'Alex')).toEqual({
			ok: false,
			status: 404,
			message: 'That sign-up is not there any more.'
		});
	});

	it('writes the audit log with the id and stage only, never contact details', async () => {
		const e = await one();
		expect(await moveEnquiry(db, { id: String(e.id), stage: 'contacted' }, 'Alex', NOW)).toEqual({
			ok: true
		});
		const rows = db.raw.prepare(`SELECT who, action, detail FROM audit`).all() as {
			who: string;
			action: string;
			detail: string;
		}[];
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ who: 'Alex', action: 'enquiryStage' });
		expect(JSON.parse(rows[0].detail)).toEqual({ id: e.id, stage: 'contacted' });
		expect(rows[0].detail).not.toContain('example.com');
	});

	it('knows exactly five stages', () => {
		expect([...ENQUIRY_STAGES]).toEqual(['new', 'contacted', 'tried', 'joined', 'closed']);
	});
});
