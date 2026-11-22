// Public pages from documents, over the real migrations: the published copy when it is
// valid, the code default for every other case, and the one-time "Copy today's words in".
// Placeholder content only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { defaultPage, PAGE_SLUGS } from '#lib/content/pages/index.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, getBySlug, publish, saveDraft } from './documents';
import { IMPORT_BY, PAGE_KIND, listPages, loadPage, seedPages } from './public-pages';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/(admin)/admin/pages/+page.server.js');

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = env.DB = memoryD1();
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

async function store(slug: string, meta: unknown, published = true) {
	const r = await createDocument(
		db,
		{ kind: PAGE_KIND, slug, title: slug, body: '', meta: meta as Record<string, unknown> },
		'Pat'
	);
	if (!r.ok) throw new Error(r.problem);
	if (published) await publish(db, r.doc.id, 'Pat');
	return r.doc;
}

async function addPicture(id: string, ready: boolean) {
	const now = new Date().toISOString();
	await db
		.prepare(
			`INSERT INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, 'A sanctuary', 'image/jpeg', 1200, 800, '[1200,2400]', 1000, ?, ?, ?, ?, 'Import', ?, 'Import')`
		)
		.bind(id, `${id}.jpg`, ready ? 1 : 0, ready ? 'Jess' : '', ready ? now : null, now, now)
		.run();
}

describe('loadPage', () => {
	it('uses the code default when there is no page document', async () => {
		const p = await loadPage(db, 'jobs');
		expect(p.source).toBe('code');
		expect(p.meta).toEqual(defaultPage('jobs'));
		expect(p.shareImage).toBeNull();
	});

	it('uses the code default without a database', async () => {
		expect((await loadPage(undefined, 'home')).source).toBe('code');
	});

	it('shows the published copy when it is valid', async () => {
		const meta = defaultPage('team');
		meta.seo.title = 'For the team (stored)';
		await store('team', meta);
		const p = await loadPage(db, 'team');
		expect(p.source).toBe('document');
		expect(p.meta.seo.title).toBe('For the team (stored)');
	});

	it('never shows a draft: readers get the code default', async () => {
		await store('team', defaultPage('team'), false);
		expect((await loadPage(db, 'team')).source).toBe('code');
	});

	it('shows the published copy, not newer unpublished changes', async () => {
		const doc = await store('watch', defaultPage('watch'));
		const changed = defaultPage('watch');
		changed.seo.title = 'Not yet';
		await saveDraft(db, doc.id, { title: 'watch', body: '', meta: changed }, 'Pat');
		expect((await loadPage(db, 'watch')).meta.seo.title).toBe('Watch live');
	});

	it('falls back, and says why in the log, when the stored copy is invalid', async () => {
		const bad = defaultPage('learn') as unknown as { blocks: unknown[] };
		bad.blocks.push({ id: 'x', type: 'marquee' });
		await store('learn', bad);
		const p = await loadPage(db, 'learn');
		expect(p.source).toBe('code');
		expect(p.meta).toEqual(defaultPage('learn'));
		expect(console.error).toHaveBeenCalled();
	});

	it('falls back when a stored link is unsafe', async () => {
		const meta = defaultPage('team');
		const cta = meta.blocks.find((b) => b.type === 'cta');
		if (cta?.type === 'cta') cta.button.href = 'javascript:alert(1)';
		await store('team', meta);
		expect((await loadPage(db, 'team')).source).toBe('code');
	});

	it('falls back when the database cannot be read', async () => {
		const down = {
			prepare() {
				throw new Error('D1 is down');
			}
		} as unknown as D1Database;
		const p = await loadPage(down, 'sunday');
		expect(p.source).toBe('code');
		expect(p.meta.blocks.length).toBeGreaterThan(0);
	});

	it('gives a share picture only when the library says it is ready', async () => {
		await addPicture('ready-one', true);
		await addPicture('no-release', false);
		const withImage = (ref: string) => {
			const m = defaultPage('team');
			m.seo.image = ref;
			return m;
		};
		await store('team', withImage('media:ready-one'));
		await store('try', withImage('media:no-release'));
		await store('watch', withImage('media:missing'));
		expect((await loadPage(db, 'team')).shareImage).toEqual({
			src: '/media/ready-one/1200.jpg',
			width: 1200,
			height: 800,
			alt: 'A sanctuary'
		});
		expect((await loadPage(db, 'try')).shareImage).toBeNull();
		expect((await loadPage(db, 'watch')).shareImage).toBeNull();
	});
});

describe('seedPages', () => {
	it('copies in and publishes every page, word for word, credited to Import', async () => {
		const r = await seedPages(db, () => true);
		expect(r.made).toEqual([...PAGE_SLUGS]);
		for (const slug of PAGE_SLUGS) {
			const d = await getBySlug(db, PAGE_KIND, slug);
			expect(d).toMatchObject({ status: 'published', updatedBy: IMPORT_BY, body: '' });
			const p = await loadPage(db, slug);
			expect(p.source).toBe('document');
			expect(p.meta).toEqual(defaultPage(slug));
		}
	});

	it('never overwrites a page that is already there, and skips what is not allowed', async () => {
		const meta = defaultPage('jobs');
		meta.seo.title = 'Mine';
		await store('jobs', meta, false);
		const r = await seedPages(db, (slug) => slug !== 'home');
		expect(r.made).not.toContain('jobs');
		expect(r.skipped).toEqual(['home']);
		expect((await getBySlug(db, PAGE_KIND, 'jobs'))?.meta).toMatchObject({
			seo: { title: 'Mine' }
		});
		expect((await listPages(db)).find((p) => p.slug === 'home')?.status).toBe('missing');
		expect((await seedPages(db, () => true)).made).toEqual(['home']);
	});
});

describe('/admin/pages', () => {
	const locals = (roles: AnyRole[]): App.Locals => ({
		user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
		rota: 'Pat',
		role: roles.includes('admin') ? 'admin' : 'volunteer',
		roles,
		shared: false,
		onRota: true
	});
	const url = new URL('https://hub.example/admin/pages');
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const call = (fn: any, l: App.Locals) => fn({ url, locals: l, depends: () => {} });

	it('is closed to a volunteer, load and action alike', async () => {
		for (const fn of [route.load, route.actions.seed]) {
			try {
				await call(fn, locals(['volunteer']));
				expect.unreachable();
			} catch (e) {
				expect(isHttpError(e) && e.status).toBe(403);
			}
		}
	});

	it('lets an editor copy in every page but home, which needs an admin', async () => {
		const ed = locals(['volunteer', 'editor']);
		const before = await call(route.load, ed);
		expect(before.pages).toHaveLength(8);
		expect(before.canSeed).toBe(true);
		expect(before.homeNeedsAdmin).toBe(true);
		const r = await call(route.actions.seed, ed);
		expect(r.message).toMatch(/Copied in 7 pages/);
		const again = await call(route.actions.seed, ed);
		expect(again.status).toBe(400);

		const admin = locals(['admin']);
		expect((await call(route.actions.seed, admin)).message).toMatch(/Copied in 1 page,/);
		const after = await call(route.load, admin);
		expect(after.canSeed).toBe(false);
		expect(after.pages.every((p: { status: string }) => p.status === 'published')).toBe(true);
	});
});
