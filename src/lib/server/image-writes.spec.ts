// Every place a picture is stored drops its location first (strip-location.ts) or refuses a
// picture that carries camera details (avatars and staff photos, checkAvatarFile). A new R2
// write fails this spec until it does one or the other, or is listed as never a picture.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { gpsJpeg } from './gps-jpeg.testutil';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { accessForRoom, openAskRoom, postMessage, type ChatViewer } from './chat';
import { saveHubSettings } from './hub-settings';
import { storeLibraryFile } from './library-files';
import { hasLocation } from './strip-location';
import { getAsset, putAsset } from './wiki';

/** R2 writes that never hold a picture: backups (JSON) and worship files (Word, PDF). */
const NEVER_PICTURES = new Set(['backup.ts', 'worship-docs.ts']);

function sources(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const p = join(dir, e.name);
		if (e.isDirectory()) return sources(p);
		return /\.ts$/.test(e.name) && !/\.(spec|testutil)\.ts$/.test(e.name) ? [p] : [];
	});
}

describe('every stored picture loses its location', () => {
	it('each R2 or wiki_assets write strips location or refuses camera details', () => {
		const root = join(process.cwd(), 'src', 'lib', 'server');
		const writers = sources(root).filter((f) => {
			const s = readFileSync(f, 'utf8');
			return /bucket\.put\(|INTO wiki_assets/.test(s);
		});
		expect(writers.length).toBeGreaterThan(3);
		const unsafe = writers.filter((f) => {
			const name = f.slice(root.length + 1).replaceAll('\\', '/');
			if (NEVER_PICTURES.has(name)) return false;
			const s = readFileSync(f, 'utf8');
			return !/stripLocation\(/.test(s) && !/checkAvatarFile\(/.test(s);
		});
		expect(unsafe.map((f) => f.slice(root.length + 1))).toEqual([]);
	});

	it('a guide picture', async () => {
		const db = memoryD1();
		const bytes = gpsJpeg();
		expect(hasLocation('image/jpeg', bytes)).toBe(true);
		const r = await putAsset(db, { name: 'desk.jpg', mime: 'image/jpeg', bytes }, 'Sam');
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		const got = await getAsset(db, r.id);
		expect(got && hasLocation('image/jpeg', got.bytes)).toBe(false);
		expect(r.size).toBe(got?.bytes.length);
	});

	it('a library picture', async () => {
		const store = new Map<string, Uint8Array>();
		const bucket = {
			async put(key: string, bytes: Uint8Array) {
				store.set(key, bytes);
				return {};
			}
		} as unknown as R2Bucket;
		const f = await storeLibraryFile(bucket, 'd1', {
			bytes: gpsJpeg(),
			name: 'rack.jpg',
			type: 'image/jpeg',
			pages: 0
		});
		const stored = store.get(f.key)!;
		expect(hasLocation('image/jpeg', stored)).toBe(false);
		expect(f.size).toBe(stored.length);
	});

	it('a chat picture (team chat step 5)', async () => {
		const db = memoryD1();
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, teamChat: true }, 'test', 'Pat');
		const sam: ChatViewer = { key: 'Sam', rota: 'Sam', roles: ['volunteer', 'av:member'] };
		const store = new Map<string, Uint8Array>();
		const bucket = {
			async put(key: string, bytes: Uint8Array) {
				store.set(key, bytes);
				return {};
			}
		} as unknown as R2Bucket;
		const room = await openAskRoom(db, sam);
		const a = await accessForRoom(db, sam, room!);
		if (!a.ok) throw new Error('refused');
		const r = await postMessage(db, sam, a, '', new Date(), {
			picture: { bytes: gpsJpeg(), bucket }
		});
		expect(r.ok).toBe(true);
		const [stored] = [...store.values()];
		expect(stored && hasLocation('image/jpeg', stored)).toBe(false);
	});
});
