// The shoot board over the real migrations (node:sqlite). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, shootViews, spotsWords, uploadByWords } from '#lib/shoots.js';
import { shotListWords } from '#lib/shot-list.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	claimShoot,
	createShoot,
	getShoot,
	listShoots,
	markUploaded,
	myUpcomingShoots,
	setShootStatus,
	unclaimShoot,
	updateShoot
} from './shoots';

const TODAY = '2026-11-23';
let db: ReturnType<typeof memoryD1>;

const form = (over: Record<string, unknown> = {}) => ({
	title: 'Advent concert',
	date: '2026-12-06',
	start: '16:30',
	endTime: '18:00',
	place: 'Sanctuary',
	kind: 'both',
	needs: 2,
	brief: '- Wide of the room\n- Choir close-ups\n\n2. Welcome table',
	albumUrl: '',
	...over
});

async function post(over: Record<string, unknown> = {}) {
	const r = await createShoot(db, form(over), 'Jordan');
	if (!r.ok) throw new Error(r.problem);
	return r.shoot;
}

beforeEach(() => {
	db = memoryD1();
});

describe('posting and editing', () => {
	it('stores a clean shoot and reads it back', async () => {
		const s = await post({ title: '  Advent   concert ' });
		expect(s).toMatchObject({
			title: 'Advent concert',
			status: 'open',
			needs: 2,
			createdBy: 'Jordan'
		});
		expect(s.endTime).toBe('18:00');
		expect((await listShoots(db)).map((x) => x.id)).toEqual([s.id]);
	});

	it('refuses bad forms with a named problem and writes nothing', async () => {
		for (const [over, problem] of [
			[{ title: ' ' }, 'title'],
			[{ date: '2026-02-31' }, 'date'],
			[{ start: '25:00' }, 'start'],
			[{ endTime: '16:00' }, 'end'],
			[{ kind: 'drone' }, 'kind'],
			[{ needs: 0 }, 'needs'],
			[{ needs: 13 }, 'needs'],
			[{ albumUrl: 'javascript:alert(1)' }, 'album']
		] as const) {
			const r = await createShoot(db, form(over), 'Jordan');
			expect(r).toEqual({ ok: false, problem });
		}
		expect(await listShoots(db)).toEqual([]);
	});

	it('edits a shoot and keeps its claims', async () => {
		const s = await post();
		await claimShoot(db, s.id, 'Sam', 'photo', TODAY);
		const r = await updateShoot(
			db,
			s.id,
			form({ title: 'Advent concert, second half', needs: 3 }),
			'Jordan'
		);
		expect(r.ok && r.shoot.title).toBe('Advent concert, second half');
		expect(r.ok && r.shoot.claims.map((c) => c.person)).toEqual(['Sam']);
		expect(await updateShoot(db, 'nope', form(), 'Jordan')).toEqual({
			ok: false,
			problem: 'missing'
		});
	});

	it('archives and never deletes', async () => {
		const s = await post();
		expect(await setShootStatus(db, s.id, 'archived', 'Jordan')).toBe(true);
		expect(await listShoots(db)).toEqual([]);
		expect((await listShoots(db, { includeArchived: true }))[0].status).toBe('archived');
		expect(await setShootStatus(db, 'nope', 'done', 'Jordan')).toBe(false);
	});
});

describe('claiming', () => {
	it('takes a spot and counts spots left', async () => {
		const s = await post();
		expect(spotsWords(s)).toBe('2 spots left');
		const r = await claimShoot(db, s.id, 'Sam', 'photo', TODAY);
		expect(r.ok && spotsWords(r.shoot)).toBe('1 spot left');
		expect(r.ok && r.shoot.claims[0]).toMatchObject({ person: 'Sam', job: 'photo' });
	});

	it('uses the shoot kind when it is photo-only, and needs a choice when it is both', async () => {
		const p = await post({ kind: 'photo' });
		const r = await claimShoot(db, p.id, 'Sam', 'video', TODAY);
		expect(r.ok && r.shoot.claims[0].job).toBe('photo');
		const b = await post();
		expect(await claimShoot(db, b.id, 'Pat', null, TODAY)).toEqual({ ok: false, reason: 'job' });
		expect(await claimShoot(db, b.id, 'Pat', 'drone', TODAY)).toEqual({ ok: false, reason: 'job' });
	});

	it('refuses a second claim by the same person', async () => {
		const s = await post();
		await claimShoot(db, s.id, 'Sam', 'photo', TODAY);
		expect(await claimShoot(db, s.id, 'Sam', 'video', TODAY)).toEqual({
			ok: false,
			reason: 'already'
		});
	});

	it('refuses when full, even for the last two racing at once', async () => {
		const s = await post({ needs: 1 });
		const [a, b] = await Promise.all([
			claimShoot(db, s.id, 'Sam', 'photo', TODAY),
			claimShoot(db, s.id, 'Pat', 'video', TODAY)
		]);
		expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
		expect((await getShoot(db, s.id))!.claims).toHaveLength(1);
		const late = await claimShoot(db, s.id, 'Alex', 'photo', TODAY);
		expect(late).toEqual({ ok: false, reason: 'full' });
	});

	it('refuses a past, done or archived shoot, but allows today', async () => {
		const past = await post({ date: '2026-11-22' });
		expect(await claimShoot(db, past.id, 'Sam', 'photo', TODAY)).toEqual({
			ok: false,
			reason: 'past'
		});
		const today = await post({ date: TODAY });
		expect((await claimShoot(db, today.id, 'Sam', 'photo', TODAY)).ok).toBe(true);
		const done = await post();
		await setShootStatus(db, done.id, 'done', 'Jordan');
		expect(await claimShoot(db, done.id, 'Sam', 'photo', TODAY)).toEqual({
			ok: false,
			reason: 'closed'
		});
		expect(await claimShoot(db, 'nope', 'Sam', 'photo', TODAY)).toEqual({
			ok: false,
			reason: 'missing'
		});
	});

	it('gives a spot back by archiving the claim, so the person can claim again', async () => {
		const s = await post({ needs: 1 });
		await claimShoot(db, s.id, 'Sam', 'photo', TODAY);
		expect(await unclaimShoot(db, s.id, 'Sam')).toBe(true);
		expect((await getShoot(db, s.id))!.claims).toEqual([]);
		const rows = await db
			.prepare(`SELECT archived_at FROM shoot_claims`)
			.all<{ archived_at: string }>();
		expect(rows.results).toHaveLength(1);
		expect(rows.results[0].archived_at).toBeTruthy();
		expect((await claimShoot(db, s.id, 'Sam', 'photo', TODAY)).ok).toBe(true);
		expect(await unclaimShoot(db, s.id, 'Pat')).toBe(false);
	});
});

describe('uploading', () => {
	it('stamps only the claimant, with a note, and keeps a leader link', async () => {
		const s = await post();
		await claimShoot(db, s.id, 'Sam', 'photo', TODAY);
		expect(await markUploaded(db, s.id, 'Pat', '', '')).toEqual({ ok: false, reason: 'no-claim' });
		const r = await markUploaded(
			db,
			s.id,
			'Sam',
			' 40 frames,  edited ',
			'https://example.com/album',
			new Date('2026-12-07T10:00:00Z')
		);
		expect(r.ok && r.shoot.claims[0]).toMatchObject({
			uploadedAt: '2026-12-07T10:00:00.000Z',
			uploadNote: '40 frames, edited'
		});
		expect(r.ok && r.shoot.albumUrl).toBe('https://example.com/album');
		await claimShoot(db, s.id, 'Pat', 'video', TODAY);
		const again = await markUploaded(db, s.id, 'Pat', '', 'https://example.com/other');
		expect(again.ok && again.shoot.albumUrl).toBe('https://example.com/album');
	});

	it('refuses a bad link or a long note, and gives no unclaim after uploading', async () => {
		const s = await post();
		await claimShoot(db, s.id, 'Sam', 'photo', TODAY);
		expect(await markUploaded(db, s.id, 'Sam', '', 'ftp://x')).toEqual({
			ok: false,
			reason: 'album'
		});
		expect(await markUploaded(db, s.id, 'Sam', 'x'.repeat(301), '')).toEqual({
			ok: false,
			reason: 'note-long'
		});
		await markUploaded(db, s.id, 'Sam', '', '');
		expect(await unclaimShoot(db, s.id, 'Sam')).toBe(false);
	});
});

describe('the three views', () => {
	it('splits Upcoming, Mine and Past, and leaves archived shoots out', async () => {
		const soon = await post({ title: 'Soon', date: '2026-11-30' });
		const later = await post({ title: 'Later', date: '2026-12-20' });
		const gone = await post({ title: 'Past, not uploaded', date: '2026-11-10' });
		const arch = await post({ title: 'Archived' });
		await setShootStatus(db, arch.id, 'archived', 'Jordan');
		// A claim made while the shoot was still ahead, then the day passed.
		await claimShoot(db, gone.id, 'Sam', 'photo', '2026-11-01');
		await claimShoot(db, later.id, 'Sam', 'video', TODAY);
		const v = shootViews(await listShoots(db), 'Sam', TODAY);
		expect(v.upcoming.map((s) => s.title)).toEqual(['Soon', 'Later']);
		expect(v.mine.map((s) => s.title)).toEqual(['Past, not uploaded', 'Later']);
		expect(v.past.map((s) => s.title)).toEqual(['Past, not uploaded']);
		await markUploaded(db, gone.id, 'Sam', '', '');
		const after = shootViews(await listShoots(db), 'Sam', TODAY);
		expect(after.mine.map((s) => s.title)).toEqual(['Later']);
		expect(soon.id).toBeTruthy();
	});
});

describe('the calendar and brief helpers', () => {
	it('lists only the person own upcoming claims', async () => {
		const a = await post({ title: 'A', date: '2026-12-01' });
		const b = await post({ title: 'B', date: '2026-12-02' });
		await claimShoot(db, a.id, 'Sam', 'photo', TODAY);
		await claimShoot(db, b.id, 'Pat', 'photo', TODAY);
		expect((await myUpcomingShoots(db, 'Sam', TODAY)).map((s) => s.title)).toEqual(['A']);
	});

	it('turns the brief into plain shot-list words (old lists too)', () => {
		expect(shotListWords('- Wide of the room\n\n2. Welcome table\n* Choir')).toEqual([
			'Wide of the room',
			'Welcome table',
			'Choir'
		]);
	});

	it('stores the upload date and the tricky bits, and reads them back', async () => {
		const made = await createShoot(
			db,
			form({ uploadBy: '2026-12-09', situations: 'food,low-light,nope' }),
			'Nathan'
		);
		if (!made.ok) throw new Error('expected ok');
		expect(made.shoot.uploadBy).toBe('2026-12-09');
		expect(made.shoot.situations).toEqual(['low-light', 'food']);
		const edited = await updateShoot(
			db,
			made.shoot.id,
			form({ uploadBy: '', situations: '' }),
			'Nathan'
		);
		if (!edited.ok) throw new Error('expected ok');
		expect(edited.shoot.uploadBy).toBeNull();
		expect(edited.shoot.situations).toEqual([]);
	});

	it('refuses an upload date before the shoot or not a date', async () => {
		for (const uploadBy of ['2026-12-01', 'soon', '2026-02-31']) {
			const r = await createShoot(db, form({ uploadBy }), 'Nathan');
			expect(r).toEqual({ ok: false, problem: 'upload' });
		}
	});

	it('says Upload by, then Was due once it has passed, never anything red', () => {
		const day = (d: string) => d;
		expect(uploadByWords({ uploadBy: '2026-12-09' }, '2026-12-08', day)).toBe(
			'Upload by 2026-12-09'
		);
		expect(uploadByWords({ uploadBy: '2026-12-09' }, '2026-12-09', day)).toBe(
			'Upload by 2026-12-09'
		);
		expect(uploadByWords({ uploadBy: '2026-12-09' }, '2026-12-10', day)).toBe('Was due 2026-12-09');
		expect(uploadByWords({ uploadBy: null }, '2026-12-10', day)).toBe('');
		expect(addDays('2026-12-24', 3)).toBe('2026-12-27');
	});
});
