// Public pages from documents, over the real migrations: the published copy when it is
// valid, the code default for every other case, and the one-time "Copy today's words in".
// Placeholder content only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { defaultPage, PAGE_SLUGS } from '#lib/content/pages/index.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, getBySlug, publish, saveDraft } from './documents';
import {
	IMPORT_BY,
	PAGE_KIND,
	listPages,
	loadPage,
	loadWorkingPage,
	refreshSeed,
	seedPages
} from './public-pages';
import { resolvePhoto } from '#lib/blocks/photos.js';
import { photos, photoSrc, photoSrcset } from '#lib/content/photos.js';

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

describe('library pictures on a page', () => {
	const withPhoto = (ref: string) => {
		const meta = defaultPage('home');
		const hero = meta.blocks.find((b) => b.type === 'hero')!;
		(hero as { photo: string | null }).photo = ref;
		return meta;
	};

	it('falls back to the static copy of a built-in photo the library does not have', async () => {
		await store('home', defaultPage('home'));
		const p = await loadPage(db, 'home');
		expect(p.libraryPhotos).toEqual({});
		const hero = p.meta.blocks.find((b) => b.type === 'hero') as { photo: string };
		const photo = resolvePhoto(hero.photo, p.libraryPhotos)!;
		expect(photoSrc(photo)).toMatch(/^\/photos\/.+-1200\.jpg$/);
		expect(photoSrcset(photo)).toMatch(/1200w, \/photos\/.+-2400\.jpg 2400w$/);
	});

	it('serves a built-in photo from the library, drawn exactly as the static copy was', async () => {
		const id = photos.hero.stem;
		await addPicture(id, true);
		// The import stores the full size (2400 wide); the page keeps the static display size.
		await db.prepare(`UPDATE media SET width = 2400, height = 1600 WHERE id = ?`).bind(id).run();
		await store('home', defaultPage('home'));
		const p = await loadPage(db, 'home');
		const photo = resolvePhoto(`media:${id}`, p.libraryPhotos)!;
		expect(photo).toEqual({
			stem: id,
			alt: 'A sanctuary',
			width: photos.hero.width,
			height: photos.hero.height,
			src: `/media/${id}/1200.jpg`,
			srcset: `/media/${id}/1200.jpg 1200w, /media/${id}/2400.jpg 2400w`
		});
		// No inline focal point while it is the centre: the hero's own 50% 30% crop stays.
		expect(photo.position).toBeUndefined();
	});

	it('takes a moved focal point from the library for a built-in photo', async () => {
		const id = photos.hero.stem;
		await addPicture(id, true);
		await db.prepare(`UPDATE media SET focal_x = 0.25, focal_y = 0.7 WHERE id = ?`).bind(id).run();
		await store('home', defaultPage('home'));
		const p = await loadPage(db, 'home');
		expect(resolvePhoto(`media:${id}`, p.libraryPhotos)?.position).toBe('25% 70%');
	});

	it('draws the panel for a built-in photo the library holds back, not the static copy', async () => {
		const id = photos.hero.stem;
		await addPicture(id, false);
		await store('home', defaultPage('home'));
		const p = await loadPage(db, 'home');
		expect(p.libraryPhotos[id]).toBeNull();
		expect(resolvePhoto(`media:${id}`, p.libraryPhotos)).toBeUndefined();
		// The code default page (no library at all) still shows the static copy.
		expect(resolvePhoto(`media:${id}`, {})).toBe(photos.hero);
	});

	it('shows the library pictures a code default names before the page is copied in', async () => {
		await addPicture('creative-hero-kickball', true);
		await addPicture('creative-detail-candle-hand', false);
		const p = await loadPage(db, 'creative');
		expect(p.source).toBe('code');
		// No share picture by default: the page's designed share card leads (share-cards.ts).
		expect(p.shareImage).toBeNull();
		expect(resolvePhoto('media:creative-hero-kickball', p.libraryPhotos)?.src).toBe(
			'/media/creative-hero-kickball/1200.jpg'
		);
		// Held back, or not in the library at all: a panel, never a broken image.
		expect(resolvePhoto('media:creative-detail-candle-hand', p.libraryPhotos)).toBeUndefined();
		expect(resolvePhoto('media:creative-lowlight-band', p.libraryPhotos)).toBeUndefined();
	});

	it('resolves a ready library picture to its /media files', async () => {
		await addPicture('choir-wide', true);
		await store('home', withPhoto('media:choir-wide'));
		const p = await loadPage(db, 'home');
		const photo = resolvePhoto('media:choir-wide', p.libraryPhotos)!;
		expect(photo).toMatchObject({ alt: 'A sanctuary', width: 1200, height: 800 });
		expect(photoSrc(photo)).toBe('/media/choir-wide/1200.jpg');
		expect(photoSrcset(photo)).toBe(
			'/media/choir-wide/1200.jpg 1200w, /media/choir-wide/2400.jpg 2400w'
		);
		expect(photo.position).toBe('50% 50%');
	});

	it('draws the panel for an unreleased or missing picture', async () => {
		await addPicture('not-yet', false);
		// The AV Team page (the old home story) has the job cards.
		const meta = defaultPage('av');
		(meta.blocks.find((b) => b.type === 'hero') as { photo: string | null }).photo =
			'media:not-yet';
		const steps = meta.blocks.find((b) => b.type === 'controlRoom') as {
			jobs: { photo: string | null }[];
		};
		steps.jobs[0].photo = 'media:gone-away';
		await store('av', meta);
		const p = await loadPage(db, 'av');
		expect(p.libraryPhotos['not-yet']).toBeUndefined();
		expect(resolvePhoto('media:not-yet', p.libraryPhotos)).toBeUndefined();
		expect(resolvePhoto('media:gone-away', p.libraryPhotos)).toBeUndefined();
	});

	it('does the same for the preview of the working copy', async () => {
		await addPicture('choir-wide', true);
		const doc = await store('home', defaultPage('home'));
		await saveDraft(db, doc.id, { title: 'home', meta: withPhoto('media:choir-wide') }, 'Pat');
		const p = await loadWorkingPage(db, 'home');
		expect(Object.keys(p.libraryPhotos)).toEqual(['choir-wide']);
		expect((await loadPage(db, 'home')).libraryPhotos).toEqual({});
	});
});

describe('loadPage', () => {
	it('uses the code default when there is no page document', async () => {
		const p = await loadPage(db, 'learn');
		expect(p.source).toBe('code');
		expect(p.meta).toEqual(defaultPage('learn'));
		expect(p.shareImage).toBeNull();
	});

	it('uses the code default without a database', async () => {
		expect((await loadPage(undefined, 'home')).source).toBe('code');
	});

	it('shows the published copy when it is valid', async () => {
		const meta = defaultPage('watch');
		meta.seo.title = 'For the team (stored)';
		await store('watch', meta);
		const p = await loadPage(db, 'watch');
		expect(p.source).toBe('document');
		expect(p.meta.seo.title).toBe('For the team (stored)');
	});

	it('never shows a draft: readers get the code default', async () => {
		await store('watch', defaultPage('watch'), false);
		expect((await loadPage(db, 'watch')).source).toBe('code');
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
		const meta = defaultPage('watch');
		const cta = meta.blocks.find((b) => b.type === 'cta');
		if (cta?.type === 'cta') cta.button.href = 'javascript:alert(1)';
		await store('watch', meta);
		expect((await loadPage(db, 'watch')).source).toBe('code');
	});

	it('falls back when the database cannot be read', async () => {
		const down = {
			prepare() {
				throw new Error('D1 is down');
			}
		} as unknown as D1Database;
		const p = await loadPage(down, 'creative');
		expect(p.source).toBe('code');
		expect(p.meta.blocks.length).toBeGreaterThan(0);
	});

	it('gives a share picture only when the library says it is ready', async () => {
		await addPicture('ready-one', true);
		await addPicture('no-release', false);
		const withImage = (ref: string) => {
			const m = defaultPage('watch');
			m.seo.image = ref;
			return m;
		};
		await store('creative', withImage('media:ready-one'));
		await store('try', withImage('media:no-release'));
		await store('watch', withImage('media:missing'));
		expect((await loadPage(db, 'creative')).shareImage).toEqual({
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
			// An Import copy nobody has touched counts as absent.
			expect(p.source).toBe('code');
			expect(p.meta).toEqual(defaultPage(slug));
		}
	});

	it('never overwrites a page a person made, and skips what is not allowed', async () => {
		const meta = defaultPage('learn');
		meta.seo.title = 'Mine';
		await store('learn', meta, false);
		const r = await seedPages(db, (slug) => slug !== 'home');
		expect(r.made).not.toContain('learn');
		expect(r.skipped).toEqual(['home']);
		expect((await getBySlug(db, PAGE_KIND, 'learn'))?.meta).toMatchObject({
			seo: { title: 'Mine' }
		});
		expect((await listPages(db)).find((p) => p.slug === 'home')?.status).toBe('missing');
		expect((await seedPages(db, () => true)).made).toEqual(['home']);
	});
});

describe('untouched Import copies', () => {
	/** A row as the old seed left it: yesterday's words, published, all by Import. */
	async function oldSeed(slug: 'home' | 'learn') {
		const meta = defaultPage(slug);
		meta.seo.title = 'Old words';
		const r = await createDocument(
			db,
			{ kind: PAGE_KIND, slug, title: slug, body: '', meta },
			IMPORT_BY
		);
		if (!r.ok) throw new Error(r.problem);
		await publish(db, r.doc.id, IMPORT_BY);
		return r.doc;
	}
	const titleOf = async (slug: 'home' | 'learn') => (await loadPage(db, slug)).meta.seo.title;
	const today = defaultPage('home').seo.title;

	it('are shown as the code default, in the preview too', async () => {
		await oldSeed('home');
		expect(await loadPage(db, 'home')).toMatchObject({ source: 'code' });
		expect(await titleOf('home')).toBe(today);
		const preview = await loadWorkingPage(db, 'home');
		expect([preview.saved, preview.meta.seo.title]).toEqual([false, today]);
	});

	it('stay absent when only the database says a person published them', async () => {
		const doc = await oldSeed('home');
		await db.prepare("UPDATE documents SET published_by = 'Pat' WHERE id = ?").bind(doc.id).run();
		expect(await titleOf('home')).toBe(today);
	});

	it('a person publishing wins, exactly as before', async () => {
		const doc = await oldSeed('home');
		await publish(db, doc.id, 'Pat');
		expect(await loadPage(db, 'home')).toMatchObject({ source: 'document' });
		expect(await titleOf('home')).toBe('Old words');
	});

	it('a person saving without publishing changes nothing for visitors', async () => {
		const doc = await oldSeed('home');
		const meta = defaultPage('home');
		meta.seo.title = 'Draft by Pat';
		await saveDraft(db, doc.id, { title: 'Home', body: '', meta }, 'Pat');
		expect(await titleOf('home')).toBe(today);
		expect((await loadWorkingPage(db, 'home')).meta.seo.title).toBe('Draft by Pat');
		expect(await refreshSeed(db, 'home')).toBe(false);
		expect((await getBySlug(db, PAGE_KIND, 'home'))?.meta).toMatchObject({
			seo: { title: 'Draft by Pat' }
		});
	});

	it('are brought up to date by the seed action, once, still as Import', async () => {
		await oldSeed('home');
		await oldSeed('learn');
		expect((await listPages(db)).find((p) => p.slug === 'home')?.stale).toBe(true);
		const first = await seedPages(db, (slug) => slug !== 'home');
		expect(first.refreshed).toEqual(['learn']);
		expect(first.skipped).toEqual(['home']);
		expect((await seedPages(db, () => true)).refreshed).toEqual(['home']);
		const d = await getBySlug(db, PAGE_KIND, 'home');
		expect(d).toMatchObject({ status: 'published', updatedBy: IMPORT_BY, hasChanges: false });
		expect(d?.meta).toEqual(defaultPage('home'));
		expect(d?.published?.meta).toEqual(defaultPage('home'));
		expect((await seedPages(db, () => true)).refreshed).toEqual([]);
		expect((await listPages(db)).some((p) => p.stale)).toBe(false);
	});
});

describe('/admin/pages (moved onto Website and words)', () => {
	const locals = (roles: AnyRole[]): App.Locals => ({
		user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
		rota: 'Pat',
		role: roles.includes('admin') ? 'admin' : 'volunteer',
		roles,
		shared: false,
		onRota: true
	});
	const url = new URL('https://hub.example/admin/pages?x=1');
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const call = (fn: any, l: App.Locals) => fn({ url, locals: l, depends: () => {} });
	const forward = async (l: App.Locals) => {
		try {
			await call(route.load, l);
			return null;
		} catch (e) {
			return isRedirect(e)
				? { status: e.status, to: e.location }
				: isHttpError(e)
					? e.status
					: null;
		}
	};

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

	it('forwards an editor with the query kept, as a 308', async () => {
		expect(await forward(locals(['volunteer', 'editor']))).toEqual({
			status: 308,
			to: '/admin/content?show=pages&x=1'
		});
	});

	it('still lets an editor copy in every page but home, which needs an admin (the old action)', async () => {
		const ed = locals(['volunteer', 'editor']);
		const r = await call(route.actions.seed, ed);
		expect(r.message).toMatch(/Copied in 6 pages/);
		const again = await call(route.actions.seed, ed);
		expect(again.status).toBe(400);

		const admin = locals(['admin']);
		expect((await call(route.actions.seed, admin)).message).toMatch(/Copied in 1 page,/);
		expect((await listPages(db)).every((p) => p.status === 'published')).toBe(true);
	});
});

describe('library videos on a page', () => {
	const withVideo = (ref: string) => {
		const meta = defaultPage('home');
		const hero = meta.blocks.find((b) => b.type === 'hero')!;
		(hero as { video: string | null }).video = ref;
		return meta;
	};

	it('leaves out an unknown id and a picture that is not a video, never a broken player', async () => {
		await addPicture('some-photo', true);
		await store('home', withVideo('media:missing'));
		expect((await loadPage(db, 'home')).libraryVideos).toEqual({});
		await db.prepare('DELETE FROM documents').run();
		await store('home', withVideo('media:some-photo'));
		expect((await loadPage(db, 'home')).libraryVideos).toEqual({});
	});

	const addVideo = async (id: string, ready: boolean) => {
		await addPicture(id, ready);
		await db.prepare('UPDATE media SET mime = ? WHERE id = ?').bind('video/mp4', id).run();
	};

	it('leaves out a video that is not public ready', async () => {
		await addVideo('held-clip', false);
		await store('home', withVideo('media:held-clip'));
		expect((await loadPage(db, 'home')).libraryVideos).toEqual({});
	});

	it('resolves a ready video with the library resolver', async () => {
		await addVideo('open-clip', true);
		await store('home', withVideo('media:open-clip'));
		const v = (await loadPage(db, 'home')).libraryVideos['open-clip'];
		expect(v?.id).toBe('open-clip');
		expect(v?.src).toContain('open-clip');
	});

	it('the code default has no videos', async () => {
		expect((await loadPage(undefined, 'home')).libraryVideos).toEqual({});
	});
});
