// "Who to look for" faces over the real migrations: only a public-ready library picture (release
// ticked and who approved it) reaches a public page; anything else draws the panel. Placeholder
// names and pictures only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { leaderFaces } from './leader-faces';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

async function addPicture(id: string, ready: boolean) {
	const now = new Date().toISOString();
	await db
		.prepare(
			`INSERT INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, 'A smiling person', 'image/jpeg', 800, 800, '[400,800]', 1000, ?, ?, ?, ?, 'Import', ?, 'Import')`
		)
		.bind(id, `${id}.jpg`, ready ? 1 : 0, ready ? 'Pat' : '', ready ? now : null, now, now)
		.run();
}

describe('leaderFaces', () => {
	it('is empty with no photos chosen, and reads nothing', async () => {
		expect(await leaderFaces(db, {})).toEqual({});
		expect(await leaderFaces(undefined, { Sam: 'media:sam-face' })).toEqual({});
	});
	it('gives only public-ready pictures, keyed by first name', async () => {
		await addPicture('sam-face', true);
		await addPicture('pat-face', false);
		const faces = await leaderFaces(db, {
			Sam: 'media:sam-face',
			Pat: 'media:pat-face',
			Jordan: 'media:not-there'
		});
		expect(Object.keys(faces)).toEqual(['Sam']);
		expect(faces.Sam).toMatchObject({
			stem: 'sam-face',
			alt: 'A smiling person',
			src: '/media/sam-face/400.jpg'
		});
	});
	it('never throws when the library cannot be read', async () => {
		const broken = {
			prepare: () => {
				throw new Error('down');
			}
		} as unknown as D1Database;
		expect(await leaderFaces(broken, { Sam: 'media:sam-face' })).toEqual({});
	});
});
