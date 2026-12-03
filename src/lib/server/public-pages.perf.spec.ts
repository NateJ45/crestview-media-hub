// The public pages read the library in a fixed number of D1 calls, however many pictures and
// clips their blocks name (docs/PERFORMANCE.md). A getMedia per ref made home take seconds.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultPage, PAGE_SLUGS } from '#lib/content/pages/index.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getMediaMany } from './media';
import { loadPage, pageMedia } from './public-pages';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

async function addPicture(id: string) {
	const now = new Date().toISOString();
	await db
		.prepare(
			`INSERT INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, 'A sanctuary', 'image/jpeg', 1200, 800, '[1200,2400]', 1000, 1, 'Jess', ?, ?, 'Import', ?, 'Import')`
		)
		.bind(id, `${id}.jpg`, now, now, now)
		.run();
}

async function callsFor(run: () => Promise<unknown>): Promise<number> {
	const before = db.statementsRun;
	await run();
	return db.statementsRun - before;
}

describe('library reads', () => {
	it('getMediaMany costs the same for 3 ids as for 150', async () => {
		const ids = Array.from({ length: 150 }, (_, i) => `pic-${i}`);
		for (const id of ids) await addPicture(id);
		const few = await callsFor(() => getMediaMany(db, ids.slice(0, 3)));
		const many = await callsFor(async () => {
			const got = await getMediaMany(db, ids);
			expect(got.size).toBe(150);
		});
		// Two 90-id chunks plus the holds check: never one call per id.
		expect(many).toBeLessThanOrEqual(few + 1);
	});

	it('reads every page in a handful of calls', async () => {
		for (const slug of PAGE_SLUGS) {
			const calls = await callsFor(() => pageMedia(db, defaultPage(slug)));
			expect(calls, slug).toBeLessThanOrEqual(3);
		}
	});

	it('loads home without a call per picture', async () => {
		const calls = await callsFor(() => loadPage(db, 'home'));
		expect(calls).toBeLessThanOrEqual(12);
	});
});
