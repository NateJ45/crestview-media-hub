// Galleries over the real migrations (node:sqlite) and an in-memory R2. Placeholder pictures only
// (tiny generated PNG headers); no real photos, names or links anywhere.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { unzipEntry } from './docx';
import {
	archiveGallery,
	countDownload,
	coverPics,
	createGallery,
	createLink,
	getGallery,
	listLinks,
	pictureResponse,
	revokeLink,
	saveGallery,
	setGalleryPictures,
	unarchiveGallery,
	verifyLink,
	visiblePictures,
	zipResponse
} from './galleries';
import { archiveMedia, createMedia, mediaKey, saveMedia } from './media';

function png(width: number, height: number): Uint8Array {
	const b = new Uint8Array(33);
	b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
	const v = new DataView(b.buffer);
	v.setUint32(16, width);
	v.setUint32(20, height);
	return b;
}

function memoryR2() {
	const store = new Map<string, Uint8Array>();
	return {
		store,
		async put(key: string, bytes: Uint8Array) {
			store.set(key, bytes);
			return {};
		},
		async get(key: string) {
			const b = store.get(key);
			return b
				? { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
				: null;
		}
	} as unknown as R2Bucket & { store: Map<string, Uint8Array> };
}

const SECRET = 'test-secret';
const t = (min: number) => new Date(Date.UTC(2026, 11, 4, 12, min));
let db: ReturnType<typeof memoryD1>;
let r2: ReturnType<typeof memoryR2>;
beforeEach(() => {
	db = memoryD1();
	r2 = memoryR2();
});

async function picture(name: string, fields: Record<string, unknown> = {}) {
	const r = await createMedia(
		db,
		r2,
		{
			name,
			files: [{ width: 1200, bytes: png(1200, 800), mime: 'image/png' }],
			fields: { alt: `A view of ${name}`, releaseOnFile: true, releaseBy: 'Sam', ...fields }
		},
		'Sam',
		t(0)
	);
	if (!r.ok) throw new Error(r.problem);
	return r.media;
}

async function gallery(title = 'Easter 2026') {
	const r = await createGallery(db, { title }, 'Sam', t(0));
	if (!r.ok) throw new Error(r.message);
	return r.gallery;
}

describe('a gallery', () => {
	it('is made, saved with its audience, put away and brought back', async () => {
		const g = await gallery();
		expect(g).toMatchObject({
			title: 'Easter 2026',
			shareStaff: false,
			teams: [],
			status: 'active'
		});
		const s = await saveGallery(
			db,
			g.id,
			{
				title: 'Easter 2027',
				note: 'For the bulletin',
				shareStaff: true,
				teams: ['creative', 'x']
			},
			'Sam',
			t(1)
		);
		expect(s.ok && s.gallery).toMatchObject({
			title: 'Easter 2027',
			shareStaff: true,
			teams: ['creative']
		});
		expect(await archiveGallery(db, g.id, 'Sam', t(2))).toBe(true);
		expect((await getGallery(db, g.id))?.status).toBe('archived');
		expect(await archiveGallery(db, g.id, 'Sam')).toBe(false);
		expect(await unarchiveGallery(db, g.id, 'Sam')).toBe(true);
	});

	it('needs a name', async () => {
		expect((await createGallery(db, { title: ' ' }, 'Sam')).ok).toBe(false);
	});

	it('never deletes: nothing in the code removes a gallery row', async () => {
		const g = await gallery();
		await archiveGallery(db, g.id, 'Sam');
		const row = db.raw.prepare(`SELECT COUNT(*) AS n FROM galleries`).get() as { n: number };
		expect(row.n).toBe(1);
	});

	it('audit rows hold ids and counts, never words', async () => {
		const g = await gallery('Secret Title Words');
		await saveGallery(
			db,
			g.id,
			{ title: 'Secret Title Words', note: 'secret note', shareStaff: true, teams: [] },
			'Sam'
		);
		const rows = db.raw.prepare(`SELECT action, detail FROM audit`).all() as {
			action: string;
			detail: string;
		}[];
		expect(rows.length).toBeGreaterThan(0);
		for (const r of rows) expect(r.detail).not.toMatch(/secret/i);
	});
});

describe('its pictures', () => {
	it('takes only pictures that are cleared for use, and says what it skipped', async () => {
		const ready = await picture('ready');
		const noRelease = await picture('norelease', { releaseOnFile: false, releaseBy: '' });
		const g = await gallery();
		const r = await setGalleryPictures(db, g.id, [ready.id, noRelease.id, 'not-a-picture'], 'Sam');
		expect(r).toEqual({ ok: true, added: 1, skipped: 2 });
		expect((await visiblePictures(db, g.id)).map((m) => m.id)).toEqual([ready.id]);
	});

	it('keeps the leader’s order and replaces the set on each save', async () => {
		const a = await picture('a');
		const b = await picture('b');
		const g = await gallery();
		await setGalleryPictures(db, g.id, [b.id, a.id], 'Sam');
		expect((await visiblePictures(db, g.id)).map((m) => m.id)).toEqual([b.id, a.id]);
		await setGalleryPictures(db, g.id, [a.id], 'Sam');
		expect((await visiblePictures(db, g.id)).map((m) => m.id)).toEqual([a.id]);
	});

	it('a picture withdrawn or archived later drops out by itself', async () => {
		const a = await picture('a');
		const b = await picture('b');
		const g = await gallery();
		await setGalleryPictures(db, g.id, [a.id, b.id], 'Sam');
		await saveMedia(db, a.id, { releaseOnFile: false }, 'Sam', { expectedUpdatedAt: a.updatedAt });
		expect((await visiblePictures(db, g.id)).map((m) => m.id)).toEqual([b.id]);
		await archiveMedia(db, b.id, 'Sam');
		expect(await visiblePictures(db, g.id)).toEqual([]);
	});

	it('gives a gallery a cover only from a ready picture', async () => {
		const a = await picture('a');
		const g = await gallery();
		await setGalleryPictures(db, g.id, [a.id], 'Sam');
		expect((await coverPics(db, [g.id])).get(g.id)?.alt).toContain('a');
		await archiveMedia(db, a.id, 'Sam');
		expect((await coverPics(db, [g.id])).has(g.id)).toBe(false);
	});

	it('refuses a gallery that is put away', async () => {
		const a = await picture('a');
		const g = await gallery();
		await archiveGallery(db, g.id, 'Sam');
		expect((await setGalleryPictures(db, g.id, [a.id], 'Sam')).ok).toBe(false);
	});
});

describe('downloads', () => {
	it('counts downloads as a number and nothing else', async () => {
		const g = await gallery();
		await countDownload(db, g.id);
		await countDownload(db, g.id);
		expect((await getGallery(db, g.id))?.downloads).toBe(2);
		const cols = (db.raw.prepare(`PRAGMA table_info(galleries)`).all() as { name: string }[]).map(
			(c) => c.name
		);
		expect(cols.filter((c) => /who|person|viewer|user/.test(c))).toEqual([]);
	});

	it('sends one picture with the gallery’s words in its name, and the whole set as a zip', async () => {
		const a = await picture('a');
		const b = await picture('b');
		const g = await gallery('Easter 2026');
		await setGalleryPictures(db, g.id, [a.id, b.id], 'Sam');
		const pics = await visiblePictures(db, g.id);
		r2.store.set(mediaKey(a.id, 1200), new TextEncoder().encode('picture a'));
		r2.store.set(mediaKey(b.id, 1200), new TextEncoder().encode('picture b'));
		const one = await pictureResponse(r2, g, pics[1], 2);
		expect(one?.headers.get('content-disposition')).toContain('easter-2026-02.png');
		expect(await one?.text()).toBe('picture b');
		const zip = new Uint8Array(await zipResponse(r2, g, pics).arrayBuffer());
		expect(new TextDecoder().decode((await unzipEntry(zip, 'easter-2026-01.png'))!)).toBe(
			'picture a'
		);
		expect(new TextDecoder().decode((await unzipEntry(zip, 'easter-2026-02.png'))!)).toBe(
			'picture b'
		);
	});
});

describe('links for someone outside the hub', () => {
	it('opens its gallery until it expires', async () => {
		const g = await gallery();
		const l = await createLink(db, SECRET, g.id, { days: 7, label: 'Printer' }, 'Sam', t(0));
		if (!l.ok) throw new Error(l.message);
		expect((await verifyLink(db, SECRET, l.token, t(5)))?.id).toBe(g.id);
		expect(
			await verifyLink(db, SECRET, l.token, new Date(t(0).getTime() + 8 * 86_400_000))
		).toBeNull();
	});

	it('is 404 without the secret, with the wrong secret, or tampered with', async () => {
		const g = await gallery();
		const l = await createLink(db, SECRET, g.id, {}, 'Sam', t(0));
		if (!l.ok) throw new Error(l.message);
		expect(await verifyLink(db, undefined, l.token, t(1))).toBeNull();
		expect(await verifyLink(db, 'other-secret', l.token, t(1))).toBeNull();
		const [body, sig] = l.token.split('.');
		expect(await verifyLink(db, SECRET, `${body}.${sig.slice(0, -2)}AA`, t(1))).toBeNull();
		expect(await verifyLink(db, SECRET, 'nonsense', t(1))).toBeNull();
		expect(await verifyLink(db, SECRET, `${body}.`, t(1))).toBeNull();
		expect(await verifyLink(db, SECRET, '', t(1))).toBeNull();
	});

	it('can be turned off, and turns off with its gallery', async () => {
		const g = await gallery();
		const a = await createLink(db, SECRET, g.id, {}, 'Sam', t(0));
		const b = await createLink(db, SECRET, g.id, {}, 'Sam', t(0));
		if (!a.ok || !b.ok) throw new Error('link');
		const links = await listLinks(db, g.id, t(1));
		expect(links).toHaveLength(2);
		expect(await revokeLink(db, g.id, links[0].id, 'Sam', t(2))).toBe(true);
		expect(await revokeLink(db, g.id, links[0].id, 'Sam', t(2))).toBe(false);
		const open = [a, b].filter(Boolean);
		const live = await Promise.all(
			open.map((l) => verifyLink(db, SECRET, (l as { token: string }).token, t(3)))
		);
		expect(live.filter(Boolean)).toHaveLength(1);
		await archiveGallery(db, g.id, 'Sam', t(4));
		const after = await Promise.all(
			open.map((l) => verifyLink(db, SECRET, (l as { token: string }).token, t(5)))
		);
		expect(after.filter(Boolean)).toHaveLength(0);
	});

	it('is its own kind of token: a calendar or /go style token never opens a gallery', async () => {
		const g = await gallery();
		const l = await createLink(db, SECRET, g.id, {}, 'Sam', t(0));
		if (!l.ok) throw new Error(l.message);
		// Same payload, signed under another domain, fails.
		const [body] = l.token.split('.');
		const key = await crypto.subtle.importKey(
			'raw',
			new TextEncoder().encode(SECRET),
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign']
		);
		const sig = new Uint8Array(
			await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`cal1.${body}.x`))
		);
		const b64 = btoa(String.fromCharCode(...sig))
			.replace(/\+/g, '-')
			.replace(/\//g, '_')
			.replace(/=+$/, '');
		expect(await verifyLink(db, SECRET, `${body}.${b64}`, t(1))).toBeNull();
	});

	it('writes nothing when verified (a read only route)', async () => {
		const g = await gallery();
		const l = await createLink(db, SECRET, g.id, {}, 'Sam', t(0));
		if (!l.ok) throw new Error(l.message);
		const before = db.statementsRun;
		const dump = () =>
			JSON.stringify(db.raw.prepare(`SELECT * FROM gallery_links`).all()) +
			JSON.stringify(db.raw.prepare(`SELECT * FROM galleries`).all());
		const snap = dump();
		await verifyLink(db, SECRET, l.token, t(1));
		await visiblePictures(db, g.id);
		expect(dump()).toBe(snap);
		expect(db.statementsRun).toBeGreaterThanOrEqual(before);
	});

	it('does not keep the address anywhere: only the salt that signs it', async () => {
		const g = await gallery();
		const l = await createLink(db, SECRET, g.id, {}, 'Sam', t(0));
		if (!l.ok) throw new Error(l.message);
		const rows = JSON.stringify(db.raw.prepare(`SELECT * FROM gallery_links`).all());
		expect(rows).not.toContain(l.token.split('.')[0]);
		expect(rows).not.toContain(l.token.split('.')[1]);
	});

	it('holds a link only to a gallery that is there', async () => {
		const r = await createLink(db, SECRET, 'ffffffffffffffff', {}, 'Sam');
		expect(r.ok).toBe(false);
	});
});
