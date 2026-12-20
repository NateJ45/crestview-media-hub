// nav_groups over the real migrations (node:sqlite): which Team sidebar groups a person opened or
// folded by hand. No row = the default; one row per person per group; an unknown group is refused.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { getNavGroups, setNavGroup } from './nav-groups';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('nav_groups', () => {
	it('has nothing until the person chooses, and for nobody', async () => {
		expect(await getNavGroups(db, 'Sam')).toEqual({});
		expect(await getNavGroups(db, '')).toEqual({});
	});

	it('stores a choice per person and changes it on the same row', async () => {
		expect(await setNavGroup(db, 'Sam', 'kit', true)).toBe(true);
		await setNavGroup(db, 'Sam', 'talk', false);
		await setNavGroup(db, 'Pat', 'kit', false);
		expect(await getNavGroups(db, 'Sam')).toEqual({ kit: true, talk: false });
		expect(await getNavGroups(db, 'Pat')).toEqual({ kit: false });
		await setNavGroup(db, 'Sam', 'kit', false);
		expect((await getNavGroups(db, 'Sam')).kit).toBe(false);
		const n = db.raw.prepare(`SELECT COUNT(*) AS n FROM nav_groups`).get() as { n: number };
		expect(n.n).toBe(3);
	});

	it('refuses a group that does not exist and writes nothing', async () => {
		expect(await setNavGroup(db, 'Sam', 'nope', true)).toBe(false);
		expect(await setNavGroup(db, '', 'kit', true)).toBe(false);
		const n = db.raw.prepare(`SELECT COUNT(*) AS n FROM nav_groups`).get() as { n: number };
		expect(n.n).toBe(0);
	});

	it('keeps the sidebar tree arrows, and only real tree ids', async () => {
		expect(await setNavGroup(db, 'Sam', 'tree:learn', true)).toBe(true);
		expect(await setNavGroup(db, 'Sam', 'tree:people', true)).toBe(true);
		expect(await setNavGroup(db, 'Sam', 'tree:nope', true)).toBe(false);
		expect(await setNavGroup(db, 'Sam', 'tree:', true)).toBe(false);
		expect(await getNavGroups(db, 'Sam')).toEqual({ 'tree:learn': true, 'tree:people': true });
	});

	it('keeps a folded chat category per person, and only well-formed keys', async () => {
		expect(await setNavGroup(db, 'Sam', 'chat:other', true)).toBe(true);
		expect(await setNavGroup(db, 'Sam', 'chat:av', false)).toBe(true);
		expect(await setNavGroup(db, 'Pat', 'chat:av', true)).toBe(true);
		expect(await setNavGroup(db, 'Sam', 'chat:', true)).toBe(false);
		expect(await setNavGroup(db, 'Sam', 'chat:Has Space', true)).toBe(false);
		expect(await setNavGroup(db, 'Sam', 'chat:' + 'x'.repeat(40), true)).toBe(false);
		expect(await getNavGroups(db, 'Sam')).toEqual({ 'chat:other': true, 'chat:av': false });
		expect(await getNavGroups(db, 'Pat')).toEqual({ 'chat:av': true });
	});

	it('keeps a fold of the service page’s column, and only its own sections', async () => {
		expect(await setNavGroup(db, 'Sam', 'service:files', true)).toBe(true);
		expect(await setNavGroup(db, 'Sam', 'service:there', false)).toBe(true);
		expect(await setNavGroup(db, 'Sam', 'service:nope', true)).toBe(false);
		expect(await setNavGroup(db, 'Sam', 'service:', true)).toBe(false);
		expect(await getNavGroups(db, 'Sam')).toEqual({
			'service:files': true,
			'service:there': false
		});
	});

	it('keys guests by their own key', async () => {
		await setNavGroup(db, 'guest:abc', 'work', true);
		expect(await getNavGroups(db, 'guest:abc')).toEqual({ work: true });
	});
});
