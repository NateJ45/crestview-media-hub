// "Publish later" over the real migrations: publishContent, plans made, replaced and
// cancelled, and the runner (due, not due, bad content, a planner who lost the right to
// publish). Plus the church-clock conversion it relies on. Placeholder content only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { defaultPage } from '#lib/content/pages/index.js';
import { churchTimeToUtc } from '#lib/service-status.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import {
	createDocument,
	getDocument,
	listRevisions,
	publish,
	publishContent,
	saveDraft
} from './documents';
import {
	cancelSchedule,
	lastScheduleProblem,
	pendingSchedule,
	pendingSchedules,
	runDuePageSchedules,
	schedulePublish
} from './page-schedule';
import { PAGE_KIND } from './public-pages';
import { grantRole, revokeGrant } from './role-grants';

let db: ReturnType<typeof memoryD1>;
const T0 = new Date('2026-11-22T15:00:00Z');
const later = (min: number) => new Date(T0.getTime() + min * 60_000);
const ADMINS = 'sam@example.com';
const sam = { rota: 'Sam', email: 'sam@example.com' };

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

async function page(slug: 'home' | 'learn', title = 'Live words') {
	const meta = defaultPage(slug);
	meta.seo.title = title;
	const r = await createDocument(db, { kind: PAGE_KIND, slug, title: slug, meta }, 'Import', T0);
	if (!r.ok) throw new Error(r.problem);
	await publish(db, r.doc.id, 'Import', '', T0);
	return (await getDocument(db, r.doc.id))!;
}

async function edit(id: string, title: string, at = later(1)) {
	const d = (await getDocument(db, id))!;
	const meta = { ...d.meta, seo: { ...(d.meta.seo as object), title } };
	const r = await saveDraft(db, id, { title: d.title, meta, note: 'x' }, 'Pat', at);
	if (!r.ok) throw new Error(r.problem);
	return r.doc;
}

const liveTitle = async (id: string) =>
	((await getDocument(db, id))!.published!.meta.seo as { title: string }).title;

describe('the page_schedule migration', () => {
	it('allows one pending plan per page only', async () => {
		const d = await page('learn');
		const ins = () =>
			db.raw
				.prepare(
					`INSERT INTO page_schedule (document_id, title, meta, publish_at, created_by, created_email, created_at)
					 VALUES (?, 't', '{}', ?, 'Sam', 'sam@example.com', ?)`
				)
				.run(d.id, later(60).toISOString(), T0.toISOString());
		ins();
		expect(ins).toThrow(/UNIQUE/);
		db.raw.prepare(`UPDATE page_schedule SET cancelled_at = ?`).run(T0.toISOString());
		expect(ins).not.toThrow();
	});
});

describe('publishContent', () => {
	it('sets the live copy from the given content and leaves the working copy alone', async () => {
		const d = await page('learn');
		await edit(d.id, 'Working words');
		const meta = { ...d.meta, seo: { ...(d.meta.seo as object), title: 'Planned words' } };
		const r = await publishContent(db, d.id, { title: 'learn', meta }, 'Sam', 'planned', later(2));
		expect(r.ok).toBe(true);
		const after = (await getDocument(db, d.id))!;
		expect((after.meta.seo as { title: string }).title).toBe('Working words');
		expect(await liveTitle(d.id)).toBe('Planned words');
		expect(after.published!.by).toBe('Sam');
		expect(after.hasChanges).toBe(true);
		const rev = (await listRevisions(db, d.id))[0];
		expect(rev).toMatchObject({ action: 'publish', note: 'planned', editedBy: 'Sam' });
		expect((rev.meta.seo as { title: string }).title).toBe('Planned words');
	});
	it('refuses an empty title and a missing document', async () => {
		const d = await page('learn');
		expect(await publishContent(db, d.id, { title: ' ' }, 'Sam')).toEqual({
			ok: false,
			problem: 'no-title'
		});
		expect(await publishContent(db, 'nope', { title: 'x' }, 'Sam')).toEqual({
			ok: false,
			problem: 'not-found'
		});
	});
});

describe('plans', () => {
	it('stores the saved copy as it was, replaces an old plan, and cancels', async () => {
		const d = await page('learn');
		const doc = await edit(d.id, 'First plan');
		const a = await schedulePublish(db, doc, later(60), sam, later(2));
		expect(a.ok).toBe(true);
		const b = await schedulePublish(
			db,
			await edit(d.id, 'Second plan', later(3)),
			later(90),
			sam,
			later(4)
		);
		expect(b.ok).toBe(true);
		const pending = (await pendingSchedule(db, d.id))!;
		expect(pending.publishAt).toBe(later(90).toISOString());
		expect((pending.meta.seo as { title: string }).title).toBe('Second plan');
		expect((await pendingSchedules(db)).size).toBe(1);
		const all = db.raw.prepare(`SELECT cancelled_at FROM page_schedule ORDER BY id`).all() as {
			cancelled_at: string | null;
		}[];
		expect(all.map((r) => !!r.cancelled_at)).toEqual([true, false]);
		expect(await cancelSchedule(db, d.id, later(5))).toBe(true);
		expect(await pendingSchedule(db, d.id)).toBeNull();
		expect(await cancelSchedule(db, d.id, later(6))).toBe(false);
	});
	it('refuses a time that has gone and a copy that fails the checks', async () => {
		const d = await page('learn');
		expect(await schedulePublish(db, d, later(-1), sam, T0)).toEqual({
			ok: false,
			problem: 'past'
		});
		await saveDraft(db, d.id, { title: 'learn', meta: { seo: {}, blocks: 'no' } }, 'Pat', later(1));
		const bad = (await getDocument(db, d.id))!;
		expect(await schedulePublish(db, bad, later(60), sam, later(2))).toEqual({
			ok: false,
			problem: 'invalid'
		});
	});
});

describe('runDuePageSchedules', () => {
	it('publishes a due plan and leaves one that is not due', async () => {
		const jobs = await page('learn');
		const home = await page('home');
		await schedulePublish(db, await edit(jobs.id, 'Jobs planned'), later(10), sam, later(2));
		await schedulePublish(db, await edit(home.id, 'Home planned'), later(120), sam, later(2));
		await edit(jobs.id, 'Edited after planning', later(5));

		expect(await runDuePageSchedules(db, later(9), ADMINS)).toEqual({
			published: 0,
			problems: 0,
			failed: false
		});
		expect(await liveTitle(jobs.id)).toBe('Live words');

		expect(await runDuePageSchedules(db, later(11), ADMINS)).toMatchObject({ published: 1 });
		expect(await liveTitle(jobs.id)).toBe('Jobs planned');
		expect((await getDocument(db, jobs.id))!.published!.by).toBe('Sam');
		expect(await pendingSchedule(db, jobs.id)).toBeNull();
		expect(await liveTitle(home.id)).toBe('Live words');
		expect(await pendingSchedule(db, home.id)).not.toBeNull();
		// Running again does nothing more.
		expect(await runDuePageSchedules(db, later(12), ADMINS)).toMatchObject({ published: 0 });
	});

	it('records a problem for content that no longer passes the checks', async () => {
		const d = await page('learn');
		await schedulePublish(db, await edit(d.id, 'Planned'), later(10), sam, later(2));
		db.raw.prepare(`UPDATE page_schedule SET meta = '{"seo":{},"blocks":[]}'`).run();
		expect(await runDuePageSchedules(db, later(11), ADMINS)).toMatchObject({ problems: 1 });
		expect(await liveTitle(d.id)).toBe('Live words');
		expect((await lastScheduleProblem(db, d.id))!.problem).toMatch(/did not pass the page checks/);
	});

	it('does not publish for someone who lost the right to', async () => {
		const home = await page('home');
		const jobs = await page('learn');
		// Pat is an editor by grant: may publish jobs, never home.
		const g = await grantRole(db, { subject: 'Pat', kind: 'rota', role: 'editor' }, 'Sam');
		if (!g.ok) throw new Error(g.reason);
		const pat = { rota: 'Pat', email: 'pat@example.com' };
		await schedulePublish(db, await edit(home.id, 'Home by Pat'), later(10), pat, later(2));
		await schedulePublish(db, await edit(jobs.id, 'Jobs by Pat'), later(10), pat, later(2));
		await revokeGrant(db, g.grant.id, 'Sam');
		// Sam (an admin) planned nothing; Pat's grant is gone, so neither goes live.
		expect(await runDuePageSchedules(db, later(11), ADMINS)).toMatchObject({
			published: 0,
			problems: 2
		});
		expect(await liveTitle(home.id)).toBe('Live words');
		expect((await lastScheduleProblem(db, jobs.id))!.problem).toMatch(/Pat can no longer publish/);
	});

	it('keeps home for admins even while the editor still has the grant', async () => {
		const home = await page('home');
		await grantRole(db, { subject: 'Pat', kind: 'rota', role: 'editor' }, 'Sam');
		const pat = { rota: 'Pat', email: 'pat@example.com' };
		await schedulePublish(db, await edit(home.id, 'Home by Pat'), later(10), pat, later(2));
		expect(await runDuePageSchedules(db, later(11), ADMINS)).toMatchObject({ problems: 1 });
		expect(await liveTitle(home.id)).toBe('Live words');
	});

	it('never throws, even when the database fails', async () => {
		const broken = {
			prepare: () => ({ bind: () => ({ all: () => Promise.reject(new Error('down')) }) })
		};
		expect(await runDuePageSchedules(broken as never, T0)).toEqual({
			published: 0,
			problems: 0,
			failed: true
		});
	});
});

describe('churchTimeToUtc', () => {
	it('turns the church clock into UTC, winter and summer', () => {
		expect(churchTimeToUtc('2026-11-29', '08:30')!.toISOString()).toBe('2026-11-29T13:30:00.000Z');
		expect(churchTimeToUtc('2026-07-05', '08:30')!.toISOString()).toBe('2026-07-05T12:30:00.000Z');
	});
	it('says null for something that is not a date and time', () => {
		expect(churchTimeToUtc('2026-02-30', '08:00')).toBeNull();
		expect(churchTimeToUtc('2026-11-29', '25:00')).toBeNull();
		expect(churchTimeToUtc('', '')).toBeNull();
	});
});
