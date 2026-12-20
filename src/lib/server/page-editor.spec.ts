// The public page editor routes over the real migrations: who may open, save, publish and
// plan (an editor never publishes home), validation problems placed next to their field,
// the conflict check, restore, the preview's guard, and the list. Placeholder content only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import type { AnyRole } from '#lib/capabilities.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { defaultPage } from '#lib/content/pages/index.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { getBySlug, listRevisions } from './documents';
import { pendingSchedule } from './page-schedule';
import { PAGE_KIND, seedPages } from './public-pages';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const editor = await import('../../routes/(admin)/admin/pages/[slug]/+page.server.js');
const list = await import('../../routes/(admin)/admin/content/+page.server.js');
const preview = await import('../../routes/(public)/preview/[slug]/+page.server.js');

const who = (roles: AnyRole[], name = 'Pat'): App.Locals => ({
	user: { id: 'u1', email: `${name.toLowerCase()}@example.com`, name },
	rota: name,
	role: roles.includes('admin')
		? 'admin'
		: roles.includes('coordinator')
			? 'coordinator'
			: 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const volunteer = who(['volunteer']);
const editorPat = who(['volunteer', 'editor']);
const admin = who(['admin'], 'Sam');
const url = new URL('https://hub.example/admin/pages/home');
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) =>
	fn({ url, depends: () => {}, setHeaders: () => {}, ...ev });
const status = async (p: Promise<unknown>) => {
	try {
		await p;
		return 'ok';
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return e.status;
		throw e;
	}
};

beforeEach(async () => {
	env.DB = memoryD1();
	await upsertSnapshot(env.DB, structuredClone(fixture) as Snapshot);
	await seedPages(env.DB, () => true);
	// The home default names the two hero videos; the live library holds them.
	const now = new Date().toISOString();
	for (const id of ['hub-hero-16x9-v2', 'hub-hero-9x16-v2'])
		await env.DB.prepare(
			`INSERT INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, 'A clip', 'video/mp4', 1920, 1080, '[]', 1000, 1, 'Jess', ?, ?, 'Import', ?, 'Import')`
		)
			.bind(id, `${id}.mp4`, now, now, now)
			.run();
	// The home and jobs defaults also show Creative team pictures from the library.
	for (const id of ['creative-action-kickball-run', 'creative-worship-from-back'])
		await env.DB.prepare(
			`INSERT INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, 'A picture', 'image/jpeg', 2400, 1600, '[1200,2400]', 1000, 1, 'Jess', ?, ?, 'Import', ?, 'Import')`
		)
			.bind(id, `${id}.jpg`, now, now, now)
			.run();
	// And the moments showcase names 20 photos and 10 clips.
	const moments = [
		...Array.from({ length: 24 }, (_, i) => [
			`moment-${String(i + 1).padStart(2, '0')}`,
			'image/jpeg'
		]),
		...Array.from({ length: 10 }, (_, i) => [
			`moment-clip-${String(i + 1).padStart(2, '0')}`,
			'video/mp4'
		])
	];
	for (const [id, mime] of moments)
		await env.DB.prepare(
			`INSERT INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, 'A moment', ?, 1920, 1080, '[]', 1000, 1, 'Jess', ?, ?, 'Import', ?, 'Import')`
		)
			.bind(id, id, mime, now, now, now)
			.run();
	// The home default also names the `life-*` library set (photos and clips, 2026-12-03), and since
	// 2026-12-09 the three teams' `creative-*` and `hub-*` pictures and clips.
	const life = new Set(
		JSON.stringify(defaultPage('home')).match(/(?:life|creative|hub)-[a-z0-9-]+/g) ?? []
	);
	for (const id of life)
		await env.DB.prepare(
			`INSERT OR IGNORE INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, 'A moment', ?, 1920, 1080, '[]', 1000, 1, 'Sam', ?, ?, 'Import', ?, 'Import')`
		)
			.bind(
				id,
				id,
				id.includes('-clip-') || /-(16x9|9x16)-/.test(id) ? 'video/mp4' : 'image/jpeg',
				now,
				now,
				now
			)
			.run();
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

const changed = (slug: 'home' | 'learn', title: string): PageMeta => {
	const m = defaultPage(slug);
	m.seo.title = title;
	return m;
};
async function save(slug: 'home' | 'learn', locals: App.Locals, meta: unknown, extra = {}) {
	const doc = await getBySlug(env.DB, PAGE_KIND, slug);
	return call(editor.actions.save, {
		params: { slug },
		locals,
		request: form({
			meta: JSON.stringify(meta),
			note: 'Changed the title',
			baseUpdatedAt: doc!.updatedAt,
			...extra
		})
	});
}
const live = async (slug: string) =>
	((await getBySlug(env.DB, PAGE_KIND, slug))!.published!.meta.seo as { title: string }).title;
const working = async (slug: string) =>
	((await getBySlug(env.DB, PAGE_KIND, slug))!.meta.seo as { title: string }).title;

describe('/admin/pages/[slug]', () => {
	it('is closed to a volunteer: load and every action', async () => {
		const ev = { params: { slug: 'learn' }, locals: volunteer, request: form({}) };
		expect(await status(call(editor.load, ev))).toBe(403);
		for (const a of Object.values(editor.actions)) expect(await status(call(a, ev))).toBe(403);
	});

	it('404s for a page that is not one of the nine', async () => {
		expect(await status(call(editor.load, { params: { slug: 'nope' }, locals: editorPat }))).toBe(
			404
		);
	});

	it('loads the working copy, history and pictures for an editor', async () => {
		const d = await call(editor.load, { params: { slug: 'learn' }, locals: editorPat });
		expect(d.meta.blocks.length).toBeGreaterThan(0);
		expect(d.doc).toMatchObject({ status: 'published', hasChanges: false, updatedBy: 'Import' });
		expect(d.revisions.map((r: { action: string }) => r.action)).toEqual(['publish', 'create']);
		expect(d.canPublish).toBe(true);
		expect(d.photos.every((p: { ref: string }) => p.ref.startsWith('media:'))).toBe(true);
		const home = await call(editor.load, { params: { slug: 'home' }, locals: editorPat });
		expect(home.canPublish).toBe(false);
	});

	it('saves the working copy only: visitors keep the live copy', async () => {
		const r = await save('learn', editorPat, changed('learn', 'New jobs title'));
		expect(r.message).toMatch(/Saved/);
		expect(await working('learn')).toBe('New jobs title');
		expect(await live('learn')).not.toBe('New jobs title');
		const d = await call(editor.load, { params: { slug: 'learn' }, locals: editorPat });
		expect(d.doc.hasChanges).toBe(true);
		expect(d.revisions[0]).toMatchObject({
			action: 'save',
			note: 'Changed the title',
			editedBy: 'Pat'
		});
	});

	it('needs a note to publish, never to save a draft (flow audit 8)', async () => {
		const r = await save('learn', editorPat, changed('learn', 'x'), { note: '', then: 'publish' });
		expect(r.status).toBe(400);
		expect(r.data.field).toBe('note');
		const draft = await save('learn', editorPat, changed('learn', 'Draft title'), { note: '' });
		expect(draft.message).toMatch(/Saved/);
		expect(await working('learn')).toBe('Draft title');
	});

	it('refuses an unsafe link and says where, in plain words', async () => {
		const m = changed('learn', 'Jobs');
		const i = m.blocks.findIndex((b) => b.type === 'cta');
		(m.blocks[i] as { button: { href: string } }).button.href = 'javascript:alert(1)';
		const r = await save('learn', editorPat, m);
		expect(r.status).toBe(400);
		expect(r.data.problems[0]).toMatchObject({ block: i, field: 'button' });
		expect(r.data.problems[0].message).toMatch(/will not work/);
		expect(await working('learn')).not.toBe('Jobs');
	});

	it('refuses a picture that is not ready for public pages', async () => {
		const m = changed('learn', 'Jobs');
		m.seo.image = 'media:not-released';
		const r = await save('learn', editorPat, m);
		expect(r.status).toBe(400);
		expect(r.data.problems[0]).toMatchObject({ block: null, field: 'seo.image' });
	});

	it('says so when someone else saved first, and writes nothing', async () => {
		const doc = await getBySlug(env.DB, PAGE_KIND, 'learn');
		await save('learn', admin, changed('learn', 'Sam was first'));
		const r = await call(editor.actions.save, {
			params: { slug: 'learn' },
			locals: editorPat,
			request: form({
				meta: JSON.stringify(changed('learn', 'Pat was second')),
				note: 'x',
				baseUpdatedAt: doc!.updatedAt
			})
		});
		expect(r.status).toBe(409);
		expect(r.data.message).toMatch(/Sam saved this page while you were working/);
		expect(await working('learn')).toBe('Sam was first');
	});

	it('lets an editor publish jobs but never home', async () => {
		await save('learn', editorPat, changed('learn', 'Jobs live'));
		const p = await call(editor.actions.publish, { params: { slug: 'learn' }, locals: editorPat });
		expect(p.message).toMatch(/Published/);
		expect(await live('learn')).toBe('Jobs live');

		await save('home', editorPat, changed('home', 'Home draft'));
		expect(await working('home')).toBe('Home draft');
		const ev = { params: { slug: 'home' }, locals: editorPat, request: form({}) };
		expect(await status(call(editor.actions.publish, ev))).toBe(403);
		expect(await status(save('home', editorPat, changed('home', 'x'), { then: 'publish' }))).toBe(
			403
		);
		expect(
			await status(
				call(editor.actions.schedule, {
					...ev,
					request: form({ date: '2099-01-01', time: '08:00' })
				})
			)
		).toBe(403);
		expect(await live('home')).not.toBe('Home draft');
	});

	it('lets an admin save and publish home in one go', async () => {
		const r = await save('home', admin, changed('home', 'Home by Sam'), { then: 'publish' });
		expect(r.message).toMatch(/Published/);
		expect(await live('home')).toBe('Home by Sam');
	});

	it('restores an old version to the working copy only', async () => {
		const before = await live('learn');
		await save('learn', editorPat, changed('learn', 'Jobs v2'));
		await call(editor.actions.publish, { params: { slug: 'learn' }, locals: editorPat });
		const doc = await getBySlug(env.DB, PAGE_KIND, 'learn');
		const first = (await listRevisions(env.DB, doc!.id)).find((r) => r.action === 'create')!;
		const r = await call(editor.actions.restore, {
			params: { slug: 'learn' },
			locals: editorPat,
			request: form({ revision: String(first.id) })
		});
		expect(r.restored).toBe(true);
		expect(await working('learn')).toBe(before);
		expect(await live('learn')).toBe('Jobs v2');
		await call(editor.actions.publish, { params: { slug: 'learn' }, locals: editorPat });
		expect(await live('learn')).toBe(before);
	});

	it('plans a publish on the church clock, replaces it and cancels it', async () => {
		await save('learn', editorPat, changed('learn', 'Planned'));
		const ev = (o: Record<string, string>) => ({
			params: { slug: 'learn' },
			locals: editorPat,
			request: form(o)
		});
		const past = await call(editor.actions.schedule, ev({ date: '2020-01-05', time: '08:00' }));
		expect(past.status).toBe(400);
		expect(past.data.message).toMatch(/already gone/);
		const bad = await call(editor.actions.schedule, ev({ date: '', time: '' }));
		expect(bad.status).toBe(400);
		const ok = await call(editor.actions.schedule, ev({ date: '2099-11-29', time: '08:30' }));
		expect(ok.message).toMatch(/Sunday, November 29 at 8:30 AM/);
		const doc = (await getBySlug(env.DB, PAGE_KIND, 'learn'))!;
		expect((await pendingSchedule(env.DB, doc.id))!.publishAt).toBe('2099-11-29T13:30:00.000Z');
		await call(editor.actions.schedule, ev({ date: '2099-12-06', time: '09:00' }));
		expect((await pendingSchedule(env.DB, doc.id))!.publishAt).toBe('2099-12-06T14:00:00.000Z');
		const d = await call(editor.load, { params: { slug: 'learn' }, locals: editorPat });
		expect(d.schedule.when).toMatch(/December 6/);
		const rows = await call(list.load, { locals: editorPat });
		expect(rows.wordRows.find((p: { id: string }) => p.id === 'page-learn').planned).toMatch(
			/December 6/
		);
		const c = await call(editor.actions.cancelSchedule, ev({}));
		expect(c.message).toMatch(/Cancelled/);
		expect(await pendingSchedule(env.DB, doc.id)).toBeNull();
		expect((await call(editor.actions.cancelSchedule, ev({}))).status).toBe(400);
	});
});

describe('/preview/[slug]', () => {
	it('is for page editors only', async () => {
		expect(await status(call(preview.load, { params: { slug: 'learn' }, locals: volunteer }))).toBe(
			403
		);
		expect(
			await status(
				call(preview.load, {
					params: { slug: 'learn' },
					locals: { ...volunteer, user: null, rota: null, role: null, roles: [] }
				})
			)
		).toBe(303);
	});

	it('shows the saved working copy, never cached', async () => {
		await save('learn', editorPat, changed('learn', 'Preview me'));
		const headers: Record<string, string> = {};
		const d = await call(preview.load, {
			params: { slug: 'learn' },
			locals: editorPat,
			setHeaders: (h: Record<string, string>) => Object.assign(headers, h)
		});
		expect(d.meta.seo.title).toBe('Preview me');
		expect(d.saved).toBe(true);
		expect(headers['cache-control']).toBe('private, no-store');
		expect(headers['x-robots-tag']).toBe('noindex');
		expect(await live('learn')).not.toBe('Preview me');
	});
});

describe('Website and words, public pages', () => {
	it('shows draft changes as a row, and the editor offers no copy once all pages are in', async () => {
		await save('learn', editorPat, changed('learn', 'Draft'));
		const d = await call(list.load, { locals: editorPat });
		expect(d.wordRows.find((p: { id: string }) => p.id === 'page-learn')).toMatchObject({
			chip: { label: 'Changes not live' },
			rowState: 'changes',
			planned: null
		});
		const e = await call(editor.load, { params: { slug: 'learn' }, locals: editorPat });
		expect(e.seed).toBeNull();
	});
});

describe('the editor on an untouched Import copy', () => {
	/** Make the seeded learn page hold older words, still all by Import. */
	async function olderWords() {
		const meta = JSON.stringify(changed('learn', 'Old words'));
		await env.DB.prepare(
			"UPDATE documents SET meta = ?, published_meta = ? WHERE kind = 'page' AND slug = 'learn'"
		)
			.bind(meta, meta)
			.run();
	}
	const today = defaultPage('learn').seo.title;

	it('opens as today, which is what visitors see', async () => {
		await olderWords();
		const d = await call(editor.load, { params: { slug: 'learn' }, locals: editorPat });
		expect(d.meta.seo.title).toBe(today);
		expect(d.brokenCopy).toBe(false);
	});

	it('never publishes the older words', async () => {
		await olderWords();
		await call(editor.actions.publish, { params: { slug: 'learn' }, locals: editorPat });
		expect(await live('learn')).toBe(today);
	});
});
