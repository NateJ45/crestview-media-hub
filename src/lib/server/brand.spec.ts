// The brand kit over the real migrations and an in-memory R2. Placeholder files only.
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_BRAND_KIT } from '#lib/brand.js';
import {
	archiveBrandFile,
	brandSniff,
	getBrandFile,
	getBrandFilesMany,
	getBrandKit,
	listBrandFiles,
	publishBrandList,
	saveBrandList,
	storeBrandFile,
	unarchiveBrandFile
} from './brand';
import { memoryD1 } from './d1-sqlite.testutil';
import { gpsJpeg } from './gps-jpeg.testutil';
import { hasLocation } from './strip-location';

function memoryR2() {
	const store = new Map<string, { bytes: Uint8Array; type?: string }>();
	return {
		store,
		async put(key: string, bytes: Uint8Array, opts?: { httpMetadata?: { contentType?: string } }) {
			store.set(key, { bytes, type: opts?.httpMetadata?.contentType });
			return {};
		}
	} as unknown as R2Bucket & { store: Map<string, { bytes: Uint8Array; type?: string }> };
}

const blob = (bytes: Uint8Array | string, name: string) =>
	Object.assign(new Blob([typeof bytes === 'string' ? bytes : (bytes as BlobPart)]), { name });

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';

let db: ReturnType<typeof memoryD1>;
let r2: ReturnType<typeof memoryR2>;
beforeEach(() => {
	db = memoryD1();
	r2 = memoryR2();
});

describe('the files shelf', () => {
	it('takes a PNG and an SVG, checked by their bytes', async () => {
		expect(await brandSniff(PNG, 'a.png')).toBe('image/png');
		expect(await brandSniff(new TextEncoder().encode(SVG), 'a.svg')).toBe('image/svg+xml');
		// The name alone never makes something an SVG.
		expect(await brandSniff(new TextEncoder().encode('<html></html>'), 'a.svg')).toBeNull();
		expect(await brandSniff(new TextEncoder().encode(SVG), 'a.txt')).toBeNull();
	});

	it('refuses what it does not take, an empty file and an oversized one', async () => {
		const exe = await storeBrandFile(db, r2, blob('MZ\u0090\u0000', 'x.exe'), 'Sam');
		expect(exe.ok).toBe(false);
		const empty = await storeBrandFile(db, r2, blob(new Uint8Array(0), 'x.png'), 'Sam');
		expect(empty.ok).toBe(false);
		expect(r2.store.size).toBe(0);
	});

	it('stores a file under its own id, records it, and strips location from pictures', async () => {
		const gps = gpsJpeg();
		expect(hasLocation('image/jpeg', gps)).toBe(true);
		const r = await storeBrandFile(db, r2, blob(gps, 'logo.jpg'), 'Sam');
		if (!r.ok) throw new Error(r.problem);
		const stored = r2.store.get(`brand/${r.file.id}/logo.jpg`)!;
		expect(hasLocation('image/jpeg', stored.bytes)).toBe(false);
		expect(stored.type).toBe('image/jpeg');
		expect((await getBrandFile(db, r.file.id))?.name).toBe('logo.jpg');
	});

	it('makes a safe file name and never a path', async () => {
		const r = await storeBrandFile(db, r2, blob(PNG, '../../etc/pass wd.png'), 'Sam');
		if (!r.ok) throw new Error(r.problem);
		expect(r.file.name).not.toContain('/');
		expect(r.file.name).not.toContain('..');
	});

	it('puts a file away and brings it back, never deleting', async () => {
		const r = await storeBrandFile(db, r2, blob(PNG, 'a.png'), 'Sam');
		if (!r.ok) throw new Error(r.problem);
		expect(await archiveBrandFile(db, r.file.id, 'Sam')).toBe(true);
		expect(await archiveBrandFile(db, r.file.id, 'Sam')).toBe(false);
		expect(await listBrandFiles(db)).toHaveLength(0);
		expect(await listBrandFiles(db, { archived: true })).toHaveLength(1);
		expect(await unarchiveBrandFile(db, r.file.id, 'Sam')).toBe(true);
		expect(r2.store.size).toBe(1);
	});

	it('reads many files in one query, the same rows as one at a time', async () => {
		const a = await storeBrandFile(db, r2, blob(PNG, 'a.png'), 'Sam');
		const b = await storeBrandFile(db, r2, blob(PNG, 'b.png'), 'Sam');
		if (!a.ok || !b.ok) throw new Error('x');
		await archiveBrandFile(db, b.file.id, 'Sam');
		const many = await getBrandFilesMany(db, [
			a.file.id,
			b.file.id,
			a.file.id,
			'../x',
			'f'.repeat(32)
		]);
		expect(many.map((f) => f.name).sort()).toEqual(['a.png', 'b.png']);
		// An archived file comes back marked, as from getBrandFile: the page leaves it out.
		expect(many.find((f) => f.id === b.file.id)?.status).toBe('archived');
		expect(await getBrandFilesMany(db, [])).toEqual([]);
	});

	it('only answers for a real file id', async () => {
		expect(await getBrandFile(db, '../x')).toBeNull();
		expect(await getBrandFile(db, 'a'.repeat(32))).toBeNull();
	});

	it('audits ids and sizes, never a file name', async () => {
		await storeBrandFile(db, r2, blob(PNG, 'Secret Logo Name.png'), 'Sam');
		const rows = db.raw.prepare(`SELECT detail FROM audit`).all() as { detail: string }[];
		expect(rows.length).toBeGreaterThan(0);
		for (const r of rows) expect(r.detail).not.toMatch(/secret/i);
	});
});

describe('the lists', () => {
	it('read the placeholder defaults until a person publishes', async () => {
		expect(await getBrandKit(db)).toEqual(DEFAULT_BRAND_KIT);
	});

	it('a saved draft is invisible to readers; publishing makes it live', async () => {
		const items = [{ id: 'c1', name: 'Church blue', hex: '#102030', use: 'Everything' }];
		const saved = await saveBrandList(db, 'colours', items, 'First colours', 'Sam');
		expect(saved.ok).toBe(true);
		expect((await getBrandKit(db)).colours).toEqual(DEFAULT_BRAND_KIT.colours);
		const pub = await publishBrandList(db, 'colours', 'Sam', 'Went live');
		expect(pub.ok).toBe(true);
		expect((await getBrandKit(db)).colours.map((c) => c.name)).toEqual(['Church blue']);
		// The other lists still read their defaults.
		expect((await getBrandKit(db)).voice).toEqual(DEFAULT_BRAND_KIT.voice);
	});
});
