// The document library seam, over a placeholder table of the shape migration 0041 makes.
import { describe, expect, it } from 'vitest';
import { memoryD1 } from '../d1-sqlite.testutil';
import { library, LIBRARY_MANAGE, LIBRARY_READ } from './library';
import { searchUnits } from './query';
import { refreshIndex } from './refresh';
import { AS } from './seed.testutil';
import { indexUnit, removeUnit } from './units';
import { scopeFor } from './viewer';

const TABLE = `CREATE TABLE IF NOT EXISTS library_items (
	id TEXT PRIMARY KEY, title TEXT, kind TEXT, room TEXT DEFAULT '', jobs TEXT DEFAULT '[]',
	dated TEXT DEFAULT '', summary TEXT DEFAULT '', body TEXT DEFAULT '', model TEXT DEFAULT '',
	status TEXT DEFAULT 'current', visibility TEXT DEFAULT 'team', file_key TEXT DEFAULT '',
	file_name TEXT DEFAULT '', file_type TEXT DEFAULT '', updated_at TEXT, archived_at TEXT)`;

const only = [library];
const rows = (db: ReturnType<typeof memoryD1>) =>
	db.raw.prepare(`SELECT uid, cap, page, href FROM search_units ORDER BY uid`).all();

describe('the library adapter', () => {
	it('indexes nothing, without failing, while there is no library', async () => {
		const db = memoryD1();
		db.raw.exec('DROP TABLE IF EXISTS library_items');
		const r = await refreshIndex(db, { today: AS.volunteer.today, indexers: only });
		expect(r.failed).toEqual([]);
		expect(rows(db)).toEqual([]);
	});

	it('gives each page its own unit, keeps coordinator documents apart, and follows changes', async () => {
		const db = memoryD1();
		db.raw.exec('DROP TABLE IF EXISTS library_items');
		db.raw.exec(TABLE);
		db.raw.exec(`INSERT INTO library_items (id, title, kind, body, updated_at, visibility) VALUES
			('doc1', 'Desk manual', 'manual', 'Intro words.' || char(12) || 'Phantom power button.', '1', 'team'),
			('doc2', 'Install quote notes', 'paperwork', 'Cabinet wiring.', '1', 'coordinators')`);
		const run = () => refreshIndex(db, { today: AS.volunteer.today, indexers: only });
		await run();
		expect(rows(db)).toEqual([
			{ uid: 'document:doc1', cap: LIBRARY_READ, page: null, href: '/wiki/library/doc1' },
			{ uid: 'document:doc1:p1', cap: LIBRARY_READ, page: 1, href: '/wiki/library/doc1?page=1' },
			{ uid: 'document:doc1:p2', cap: LIBRARY_READ, page: 2, href: '/wiki/library/doc1?page=2' },
			{ uid: 'document:doc2', cap: LIBRARY_MANAGE, page: null, href: '/wiki/library/doc2' }
		]);
		expect((await run()).rebuilt).toEqual([]);

		// A volunteer once the capability exists: the team document at its page, never the other.
		const scope = await scopeFor(db, AS.volunteer);
		const caps = JSON.stringify([...JSON.parse(scope.caps), LIBRARY_READ]);
		const found = await searchUnits(db, { ...scope, caps }, 'phantom power');
		expect(found.ranked.map((h) => h.page)).toEqual([2]);
		expect((await searchUnits(db, { ...scope, caps }, 'cabinet wiring')).ranked).toEqual([]);

		db.raw.exec(`UPDATE library_items SET archived_at = '2', updated_at = '2' WHERE id = 'doc1'`);
		await run();
		expect(rows(db).map((r) => (r as { uid: string }).uid)).toEqual(['document:doc2']);
	});

	it('lets another feature add and take away one row of its own', async () => {
		const db = memoryD1();
		await indexUnit(db, 'mine', {
			uid: 'mine:1',
			kind: 'document',
			ref: 'mine:1',
			title: 'Zebra stand',
			body: 'Call 555-0100 or a@example.org about the zebra.',
			href: '/wiki',
			cap: 'guides.read'
		});
		const scope = await scopeFor(db, AS.volunteer);
		const [hit] = (await searchUnits(db, scope, 'zebra')).ranked;
		expect(hit.snippet.text).toBe('Call or about the zebra.');
		await removeUnit(db, 'mine:1');
		expect((await searchUnits(db, scope, 'zebra')).ranked).toEqual([]);
	});
});
