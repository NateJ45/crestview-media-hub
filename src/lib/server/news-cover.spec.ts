// A Team news post's cover (docs/REFERENCE.md "Team news and email words"): the meta, the Sunday
// prep picture rule on save and on draw, and who the media route may serve it to. Placeholder
// pictures and names only, over the real migrations (node:sqlite).
import { beforeEach, describe, expect, it } from 'vitest';
import { coverId, readAnnouncementMeta, type Reader } from '#lib/announcements.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { announcementMeta, createAnnouncement, newsFor } from './announcements';
import { archive, publish, saveDraft } from './documents';
import { getMedia } from './media';
import { checkCover, coverViews, isNewsCover } from './news-cover';
import { mediaRowUsable } from './prep';

const TODAY = '2026-12-08';
const NOW = new Date('2026-12-08T12:00:00Z');
const everyone: Reader = { seesAll: false, jobs: new Set(), services: new Set(), worship: false };
const worshipper: Reader = { ...everyone, worship: true };

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

function picture(id: string, o: { release?: boolean; alt?: string } = {}) {
	db.raw
		.prepare(
			`INSERT INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, ?, 'image/jpeg', 1920, 1080, '[640,1920]', 1000, ?, ?, ?, '2026-12-01', 'x', '2026-12-01', 'x')`
		)
		.run(
			id,
			id,
			o.alt ?? 'A plain graphic',
			o.release ? 1 : 0,
			o.release ? 'Jess' : '',
			o.release ? '2026-12-01' : null
		);
}

async function post(
	cover: string,
	opts: { audience?: string; noPeople?: boolean; live?: boolean } = {}
) {
	const made = await createAnnouncement(db, 'Placeholder news', 'Sam', NOW);
	if (!made.ok) throw new Error(made.problem);
	const meta = announcementMeta({
		title: 'Placeholder news',
		body: 'Words.',
		audience: opts.audience ?? 'all',
		pinUntil: '',
		cover,
		coverNoPeople: opts.noPeople
	});
	const saved = await saveDraft(
		db,
		made.doc.id,
		{ title: 'Placeholder news', body: 'Words.', meta, note: 'new' },
		'Sam',
		NOW
	);
	if (!saved.ok) throw new Error(saved.problem);
	if (opts.live !== false) await publish(db, made.doc.id, 'Sam', 'new', NOW);
	return made.doc;
}

describe('the cover in the meta', () => {
	it('keeps only a valid library reference, and the tick only with a cover', () => {
		expect(readAnnouncementMeta({})).toEqual({ audience: 'all', pinUntil: null });
		expect(readAnnouncementMeta({ cover: 'media:art-1', coverNoPeople: true })).toMatchObject({
			cover: 'media:art-1',
			coverNoPeople: true
		});
		for (const bad of ['art-1', 'media:', 'media:../x', 'https://example.org/a.jpg', 7, null]) {
			const m = readAnnouncementMeta({ cover: bad, coverNoPeople: true });
			expect(m.cover).toBeUndefined();
			expect(m.coverNoPeople).toBeUndefined();
		}
		expect(coverId('media:art-1')).toBe('art-1');
		expect(coverId('media:Art 1')).toBeNull();
	});

	it('is saved with the working copy and carried by Publish', async () => {
		picture('art-1', { release: true });
		await post('media:art-1');
		const [item] = await newsFor(db, everyone, null, TODAY);
		expect(item.cover).toBe('media:art-1');
		expect(announcementMeta({ title: 't', body: '', audience: 'all', pinUntil: '' })).toEqual({
			audience: 'all',
			pinUntil: null
		});
	});
});

describe('the picture rule on save', () => {
	it('allows no cover, a released picture, and an unreleased one a leader ticked', async () => {
		picture('released', { release: true });
		picture('plain');
		expect(await checkCover(db, '', false)).toBeNull();
		expect(await checkCover(db, 'media:released', false)).toBeNull();
		expect(await checkCover(db, 'media:plain', true)).toBeNull();
	});

	it('refuses an unreleased picture with no tick, and shows the problem beside the field', async () => {
		picture('plain');
		const bad = await checkCover(db, 'media:plain', false);
		expect(bad).toMatchObject({ field: 'cover' });
		expect(bad?.message).toContain('release');
	});

	it('refuses a missing or archived picture and a bad reference', async () => {
		picture('gone', { release: true });
		db.raw.prepare(`UPDATE media SET status = 'archived' WHERE id = 'gone'`).run();
		expect(await checkCover(db, 'media:gone', false)).toMatchObject({ field: 'cover' });
		expect(await checkCover(db, 'media:nothing-here', false)).toMatchObject({ field: 'cover' });
		expect(await checkCover(db, 'https://example.org/a.jpg', true)).toMatchObject({
			field: 'cover'
		});
	});

	it('is the Sunday prep rule: a held picture and a clip are never usable', async () => {
		picture('released', { release: true });
		const m = (await getMedia(db, 'released'))!;
		expect(mediaRowUsable(m, false, { imageOnly: true })).toBe(true);
		expect(mediaRowUsable({ ...m, held: true }, true, { imageOnly: true })).toBe(false);
		expect(mediaRowUsable({ ...m, kind: 'video' }, true, { imageOnly: true })).toBe(false);
		// The tick needs the picture's own words.
		picture('mute', { alt: ' ' });
		expect(mediaRowUsable((await getMedia(db, 'mute'))!, true)).toBe(false);
	});
});

describe('drawing a cover', () => {
	it('draws a usable cover, and a picture that loses its release just stops showing', async () => {
		picture('art-1', { release: true, alt: 'A plain graphic' });
		await post('media:art-1');
		const items = await newsFor(db, everyone, null, TODAY);
		const views = await coverViews(db, items);
		expect(views.get(items[0].slug)).toMatchObject({
			src: '/media/art-1/640.jpg',
			alt: 'A plain graphic'
		});
		db.raw.prepare(`UPDATE media SET release_on_file = 0 WHERE id = 'art-1'`).run();
		expect((await coverViews(db, items)).size).toBe(0);
		// A leader's tick keeps it.
		const ticked = items.map((n) => ({ ...n, coverNoPeople: true }));
		expect((await coverViews(db, ticked)).size).toBe(1);
		db.raw.prepare(`UPDATE media SET status = 'archived' WHERE id = 'art-1'`).run();
		expect((await coverViews(db, ticked)).size).toBe(0);
	});
});

describe('who the media route serves a cover to', () => {
	it('serves a live post’s cover to a reader the post is for', async () => {
		picture('art-1', { release: true });
		await post('media:art-1');
		expect(await isNewsCover(db, 'art-1', everyone)).toBe(true);
		expect(await isNewsCover(db, 'other', everyone)).toBe(false);
	});

	it('refuses a reader outside the post’s audience, and lets the audience in', async () => {
		picture('art-1', { release: true });
		await post('media:art-1', { audience: 'worship' });
		expect(await isNewsCover(db, 'art-1', everyone)).toBe(false);
		expect(await isNewsCover(db, 'art-1', worshipper)).toBe(true);
		expect(await isNewsCover(db, 'art-1', { ...everyone, seesAll: true })).toBe(true);
	});

	it('refuses an unpublished or archived post', async () => {
		picture('art-1', { release: true });
		picture('art-2', { release: true });
		await post('media:art-1', { live: false });
		const live = await post('media:art-2');
		expect(await isNewsCover(db, 'art-1', everyone)).toBe(false);
		expect(await isNewsCover(db, 'art-2', everyone)).toBe(true);
		await archive(db, live.id, 'Sam');
		expect(await isNewsCover(db, 'art-2', everyone)).toBe(false);
	});

	it('refuses a cover that lost its release, unless a leader ticked it', async () => {
		picture('art-1', { release: true });
		picture('art-2', { release: true });
		await post('media:art-1');
		await post('media:art-2', { noPeople: true });
		db.raw.prepare(`UPDATE media SET release_on_file = 0`).run();
		expect(await isNewsCover(db, 'art-1', everyone)).toBe(false);
		expect(await isNewsCover(db, 'art-2', everyone)).toBe(true);
	});

	it('looks the reader up only when a live post uses the picture', async () => {
		picture('art-1', { release: true });
		let looked = 0;
		const lazy = async () => {
			looked++;
			return everyone;
		};
		expect(await isNewsCover(db, 'art-1', lazy)).toBe(false);
		expect(looked).toBe(0);
		await post('media:art-1');
		expect(await isNewsCover(db, 'art-1', lazy)).toBe(true);
		expect(looked).toBe(1);
	});
});
