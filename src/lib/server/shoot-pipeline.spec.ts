// The shoot pipeline's reads over the real migrations (node:sqlite): the shoot link on library
// items, one query per table for every shoot, and the Needs you rows. Placeholder shoots,
// names and tiny generated PNG headers only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { createMedia, getMedia, saveMedia, setMediaShoot } from './media';
import { claimShoot, createShoot, markUploaded, setShootStatus } from './shoots';
import { loadPipelines, shootChoices, shootsForQueue } from './shoot-pipeline';

let db: ReturnType<typeof memoryD1>;
const bucket = {
	async put() {
		return {};
	}
} as unknown as R2Bucket;

function png(): Uint8Array {
	const b = new Uint8Array(33);
	b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
	const v = new DataView(b.buffer);
	v.setUint32(16, 1200);
	v.setUint32(20, 800);
	return b;
}

async function shoot(title: string, date: string) {
	const r = await createShoot(
		db,
		{
			title,
			date,
			start: '10:00',
			place: 'Hall',
			kind: 'photo',
			needs: 3,
			brief: '',
			albumUrl: ''
		},
		'Jordan',
		new Date('2026-10-01T10:00:00Z')
	);
	if (!r.ok) throw new Error(r.problem);
	return r.shoot;
}

async function picture(shootId: string | null, alt = '', at = new Date('2026-11-02T10:00:00Z')) {
	const r = await createMedia(
		db,
		bucket,
		{
			name: 'placeholder.png',
			files: [{ width: 1200, bytes: png(), mime: 'image/png' }],
			fields: { alt },
			draft: true,
			shootId
		},
		'Sam',
		at
	);
	if (!r.ok) throw new Error(r.problem);
	return r.media;
}

beforeEach(() => {
	db = memoryD1();
});

describe('media.shoot_id', () => {
	it('links on upload only to a shoot that exists and is not archived', async () => {
		const s = await shoot('Harvest supper', '2026-11-01');
		expect((await picture(s.id)).shootId).toBe(s.id);
		expect((await picture('no-such-shoot')).shootId).toBeNull();
		await setShootStatus(db, s.id, 'archived', 'Jordan');
		expect((await picture(s.id)).shootId).toBeNull();
	});

	it('the edit form sets and clears it, audited with ids only, not in the words history', async () => {
		const s = await shoot('Harvest supper', '2026-11-01');
		const m = await picture(null, 'A table laid for supper');
		expect(await setMediaShoot(db, m.id, s.id, 'Sam')).toBe(true);
		expect((await getMedia(db, m.id))!.shootId).toBe(s.id);
		expect(await setMediaShoot(db, m.id, 'no-such-shoot', 'Sam')).toBe(false);
		expect(await setMediaShoot(db, m.id, null, 'Sam')).toBe(true);
		expect((await getMedia(db, m.id))!.shootId).toBeNull();
		const audits = await db
			.prepare(`SELECT detail FROM audit WHERE action = 'media.shoot'`)
			.all<{ detail: string }>();
		expect(audits.results).toHaveLength(2);
		expect(audits.results.map((a) => a.detail).join(' ')).not.toContain('Sam');
		// A save of the words leaves the link alone.
		await setMediaShoot(db, m.id, s.id, 'Sam');
		await saveMedia(db, m.id, { caption: 'Placeholder' }, 'Sam');
		expect((await getMedia(db, m.id))!.shootId).toBe(s.id);
	});
});

describe('loadPipelines', () => {
	it('reads every shoot with one query per table, never one per shoot', async () => {
		const shoots = [];
		for (let i = 1; i <= 5; i++)
			shoots.push(await shoot(`Placeholder shoot ${i}`, `2026-11-0${i}`));
		for (const s of shoots) await picture(s.id);
		const spy = vi.spyOn(db, 'prepare');
		const rows = await loadPipelines(db, '2026-12-04');
		expect(rows).toHaveLength(5);
		// shoots, claims, media, posts, plus the holds check for the library items.
		expect(spy.mock.calls.length).toBeLessThanOrEqual(6);
		spy.mockRestore();
	});

	it('works out the steps from claims, linked items and posts', async () => {
		const s = await shoot('Harvest supper', '2026-11-01');
		expect((await claimShoot(db, s.id, 'Sam Carter', 'photo', '2026-10-20')).ok).toBe(true);
		await markUploaded(db, s.id, 'Sam Carter', '', '');
		const m = await picture(s.id, 'A table laid for supper');
		await picture(s.id);
		await saveMedia(db, m.id, { releaseOnFile: true, releaseBy: 'Pat' }, 'Sam');
		await db
			.prepare(
				`INSERT INTO social_posts (id, week, format, title, state, created_by, created_at, updated_by, updated_at, shoot_id)
				 VALUES ('p1', '2026-11-02', 'photo-dump', 'Supper pictures', 'making', 'Sam', '2026-11-03T10:00:00Z', 'Sam', '2026-11-03T10:00:00Z', ?)`
			)
			.bind(s.id)
			.run();
		const [row] = await loadPipelines(db, '2026-12-04');
		const words = Object.fromEntries(row.pipeline.steps.map((x) => [x.key, x.words]));
		expect(words).toMatchObject({
			uploaded: '2 uploaded',
			details: '1 with details',
			released: '1 released',
			desk: '1 being made'
		});
		expect(row.pipeline.waiting).toBe('details');
		expect(JSON.stringify(row)).not.toContain('Sam');
	});

	it('leaves out archived and older shoots', async () => {
		const old = await shoot('Long ago', '2026-08-01');
		const gone = await shoot('Archived one', '2026-11-20');
		await setShootStatus(db, gone.id, 'archived', 'Jordan');
		const ahead = await shoot('Next week', '2026-12-10');
		const rows = await loadPipelines(db, '2026-12-04');
		expect(rows.map((r) => r.id)).not.toContain(old.id);
		expect(rows.map((r) => r.id)).not.toContain(gone.id);
		expect(rows.map((r) => r.id)).not.toContain(ahead.id);
	});
});

describe('shootsForQueue', () => {
	it('shoots.manage only, one row per stuck shoot, counts only', async () => {
		const s = await shoot('Harvest supper', '2026-11-01');
		await picture(s.id, 'A table laid for supper');
		await picture(s.id, 'Candles on the table');
		const rows = await shootsForQueue(db, ['coordinator'], '2026-12-04');
		expect(rows).toEqual([
			{ id: s.id, title: 'Harvest supper', date: '2026-11-01', waiting: '2 waiting for a release' }
		]);
		expect(await shootsForQueue(db, ['volunteer'], '2026-12-04')).toEqual([]);
	});

	it('not while it is still moving', async () => {
		const s = await shoot('Harvest supper', '2026-11-01');
		await picture(s.id, 'A table', new Date('2026-12-01T10:00:00Z'));
		expect(await shootsForQueue(db, ['coordinator'], '2026-12-04')).toEqual([]);
	});
});

describe('shootChoices', () => {
	it('defaults to the shoot the person claimed most recently', async () => {
		const a = await shoot('First', '2026-11-28');
		const b = await shoot('Second', '2026-12-06');
		await claimShoot(
			db,
			a.id,
			'Sam Carter',
			'photo',
			'2026-11-20',
			new Date('2026-11-20T10:00:00Z')
		);
		await claimShoot(
			db,
			b.id,
			'Sam Carter',
			'photo',
			'2026-11-21',
			new Date('2026-11-21T10:00:00Z')
		);
		const c = await shootChoices(db, 'Sam Carter', '2026-12-04');
		expect(c.choices.map((x) => x.id)).toEqual([b.id, a.id]);
		expect(c.picked).toBe(b.id);
		expect((await shootChoices(db, null, '2026-12-04')).picked).toBe('');
	});
});
