// The media library over the real migrations (node:sqlite) and an in-memory R2. Placeholder
// pictures only (tiny generated PNG headers).
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	archiveMedia,
	cleanFields,
	createMedia,
	getMedia,
	isPublicReady,
	listMedia,
	listMediaRevisions,
	mediaImage,
	mediaKey,
	mediaUsage,
	newMediaId,
	restoreMedia,
	saveMedia,
	unarchiveMedia
} from './media';

/** A PNG header with the given size (enough for imageSize and the type check). */
function png(width: number, height: number): Uint8Array {
	const b = new Uint8Array(33);
	b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
	const v = new DataView(b.buffer);
	v.setUint32(16, width);
	v.setUint32(20, height);
	return b;
}

function memoryR2() {
	const store = new Map<string, { bytes: Uint8Array; type?: string }>();
	return {
		store,
		async put(key: string, bytes: Uint8Array, opts?: { httpMetadata?: { contentType?: string } }) {
			store.set(key, { bytes, type: opts?.httpMetadata?.contentType });
			return {};
		},
		async get(key: string) {
			return store.get(key) ?? null;
		}
	} as unknown as R2Bucket & { store: typeof store };
}

let db: ReturnType<typeof memoryD1>;
let r2: ReturnType<typeof memoryR2>;
beforeEach(() => {
	db = memoryD1();
	r2 = memoryR2();
});
const t = (min: number) => new Date(Date.UTC(2026, 10, 22, 12, min));

const files = () => [
	{ width: 2400, bytes: png(2400, 1600), mime: 'image/png' },
	{ width: 1200, bytes: png(1200, 800), mime: 'image/png' }
];

async function make(fields: Record<string, unknown> = {}, id?: string) {
	const r = await createMedia(
		db,
		r2,
		{ name: 'Choir loft.png', files: files(), fields: { alt: 'The choir loft', ...fields }, id },
		'Sam',
		t(0)
	);
	if (!r.ok) throw new Error(r.problem);
	return r.media;
}

describe('createMedia', () => {
	it('stores every web size in R2 and the widest size on the row', async () => {
		const m = await make({}, 'choir-loft');
		expect(m.sizes).toEqual([1200, 2400]);
		expect([m.width, m.height]).toEqual([2400, 1600]);
		expect(r2.store.has(mediaKey('choir-loft', 1200))).toBe(true);
		expect(r2.store.has(mediaKey('choir-loft', 2400))).toBe(true);
		expect(m.createdBy).toBe('Sam');
		expect((await listMediaRevisions(db, m.id))[0].action).toBe('create');
	});

	it('refuses a picture with no description', async () => {
		const r = await createMedia(db, r2, { name: 'x.png', files: files(), fields: {} }, 'Sam');
		expect(r).toEqual({ ok: false, problem: 'no-alt' });
		expect(r2.store.size).toBe(0);
	});

	it('refuses files that are not the picture they say they are', async () => {
		const bad = [{ width: 1200, bytes: new Uint8Array([1, 2, 3, 4]), mime: 'image/png' }];
		const r = await createMedia(db, r2, { name: 'x', files: bad, fields: { alt: 'a' } }, 'Sam');
		expect(r).toEqual({ ok: false, problem: 'mismatch' });
		const gif = [{ width: 1200, bytes: png(10, 10), mime: 'image/gif' }];
		expect(
			await createMedia(db, r2, { name: 'x', files: gif, fields: { alt: 'a' } }, 'Sam')
		).toEqual({
			ok: false,
			problem: 'type'
		});
		expect(
			await createMedia(db, r2, { name: 'x', files: [], fields: { alt: 'a' } }, 'Sam')
		).toEqual({
			ok: false,
			problem: 'no-file'
		});
	});

	it('makes readable ids from the file name', () => {
		expect(newMediaId('Choir Loft (2).JPG', 'abcdef12-0000-0000-0000-000000000000')).toBe(
			'choir-loft-2-abcdef'
		);
		expect(newMediaId('***.png', '123456aa-0000-0000-0000-000000000000')).toBe('picture-123456');
	});
});

describe('photo release', () => {
	it('needs the tick and who approved it before a public page may use it', async () => {
		const m = await make();
		expect(isPublicReady(m)).toBe(false);
		expect(cleanFields({ alt: 'a', releaseOnFile: true })).toEqual({
			ok: false,
			problem: 'release-who'
		});
		const r = await saveMedia(db, m.id, { releaseOnFile: true, releaseBy: 'Jess' }, 'Pat', {
			now: t(5)
		});
		expect(r.ok && isPublicReady(r.media)).toBe(true);
		expect(r.ok && r.media.releaseAt).toBe(t(5).toISOString());
		expect(r.ok && r.media.updatedBy).toBe('Pat');
	});

	it('clears who approved it when the tick is taken off', async () => {
		const m = await make({ releaseOnFile: true, releaseBy: 'Jess' });
		const r = await saveMedia(db, m.id, { releaseOnFile: false }, 'Pat');
		expect(r.ok && [r.media.releaseOnFile, r.media.releaseBy, r.media.releaseAt]).toEqual([
			false,
			'',
			null
		]);
	});
});

describe('editing', () => {
	it('keeps the focal point inside the picture and drops a crop that trims nothing', async () => {
		const m = await make();
		const r = await saveMedia(
			db,
			m.id,
			{ focalX: 1.7, focalY: -2, crop: { x: 0, y: 0, w: 1, h: 1 } },
			'Sam'
		);
		expect(r.ok && [r.media.focalX, r.media.focalY, r.media.crop]).toEqual([1, 0, null]);
		const c = await saveMedia(db, m.id, { crop: { x: 0.1, y: 0.2, w: 0.95, h: 0.5 } }, 'Sam');
		expect(c.ok && c.media.crop).toEqual({ x: 0.1, y: 0.2, w: 0.9, h: 0.5 });
	});

	it('refuses a save over someone else’s newer change', async () => {
		const m = await make();
		await saveMedia(db, m.id, { caption: 'One' }, 'Pat', { now: t(1) });
		const r = await saveMedia(db, m.id, { caption: 'Two' }, 'Sam', {
			expectedUpdatedAt: m.updatedAt
		});
		expect(r).toEqual({ ok: false, problem: 'conflict' });
	});

	it('restores an earlier description as a new revision', async () => {
		const m = await make();
		await saveMedia(db, m.id, { alt: 'Changed words' }, 'Pat', { now: t(1) });
		const first = (await listMediaRevisions(db, m.id)).find((x) => x.action === 'create')!;
		const r = await restoreMedia(db, m.id, first.id, 'Sam', t(2));
		expect(r.ok && r.media.alt).toBe('The choir loft');
		expect((await listMediaRevisions(db, m.id)).map((x) => x.action)).toEqual([
			'restore',
			'save',
			'create'
		]);
	});

	it('archives and brings back, never deletes', async () => {
		const m = await make();
		await archiveMedia(db, m.id, 'Sam', t(1));
		expect((await listMedia(db)).length).toBe(0);
		expect((await listMedia(db, { filter: 'archived' })).map((x) => x.id)).toEqual([m.id]);
		expect(isPublicReady((await getMedia(db, m.id))!)).toBe(false);
		await unarchiveMedia(db, m.id, 'Sam', t(2));
		expect((await listMedia(db)).length).toBe(1);
		expect(r2.store.size).toBe(2);
	});
});

describe('listing', () => {
	it('searches the words and filters by release', async () => {
		await make({ caption: 'Easter morning' }, 'easter');
		await make({ alt: 'The sound desk', releaseOnFile: true, releaseBy: 'Jess' }, 'desk');
		expect((await listMedia(db, { q: 'easter' })).map((m) => m.id)).toEqual(['easter']);
		expect((await listMedia(db, { filter: 'ready' })).map((m) => m.id)).toEqual(['desk']);
		expect((await listMedia(db, { filter: 'needs-release' })).map((m) => m.id)).toEqual(['easter']);
		expect((await listMedia(db, { q: "100%_'" })).length).toBe(0);
	});

	it('builds src, srcset and the focal point for an img', async () => {
		const m = await make({ focalX: 0.25, focalY: 0.75 }, 'desk');
		expect(mediaImage(m)).toMatchObject({
			src: '/media/desk/1200.jpg',
			srcset: '/media/desk/1200.jpg 1200w, /media/desk/2400.jpg 2400w',
			objectPosition: '25% 75%'
		});
	});

	it('lists where a picture is used, from code and from documents', async () => {
		db.raw
			.exec(`INSERT INTO documents (id, kind, slug, title, meta, created_at, created_by, updated_at, updated_by)
			VALUES ('d1', 'page', 'home', 'Home', '{"hero":"media:desk"}', 'x', 'Sam', 'x', 'Sam')`);
		const u = await mediaUsage(db, { desk: ['The jobs'] });
		expect(u.desk).toEqual(['The jobs', 'Home']);
	});
});

describe('bulk upload drafts', () => {
	const draft = (id: string, fields: Record<string, unknown> = {}) =>
		createMedia(
			db,
			r2,
			{ name: 'IMG 1.png', files: files(), fields, id, draft: true },
			'Sam',
			t(0)
		);

	it('still refuses a blank description unless it is a draft', async () => {
		const r = await createMedia(db, r2, { name: 'x.png', files: files(), fields: {} }, 'Sam', t(0));
		expect(r).toEqual({ ok: false, problem: 'no-alt' });
		const d = await draft('bulk-one');
		expect(d.ok).toBe(true);
	});

	it('keeps a draft out of public pages and lists it under Needs details', async () => {
		await draft('bulk-two');
		await make({ releaseOnFile: true, releaseBy: 'Pat' }, 'whole-one');
		const m = (await getMedia(db, 'bulk-two'))!;
		expect(m.alt).toBe('');
		expect(isPublicReady(m)).toBe(false);
		const ids = (await listMedia(db, { filter: 'needs-details' })).map((x) => x.id);
		expect(ids).toEqual(['bulk-two']);
	});

	it('still checks type and bytes on a draft', async () => {
		const r = await createMedia(
			db,
			r2,
			{
				name: 'x.png',
				files: [{ width: 1200, bytes: new Uint8Array(40), mime: 'image/png' }],
				fields: {},
				draft: true
			},
			'Sam',
			t(0)
		);
		expect(r.ok).toBe(false);
	});

	it('saving a draft still needs the description', async () => {
		await draft('bulk-three');
		const r = await saveMedia(db, 'bulk-three', { alt: '' }, 'Sam');
		expect(r).toEqual({ ok: false, problem: 'no-alt' });
	});
});
