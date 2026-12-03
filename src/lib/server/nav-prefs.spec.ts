// nav_prefs over the real migrations (node:sqlite): "Show everything" per person, no row = no
// choice (the role's default applies), a change updates the one row.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { getShowEverything, setShowEverything } from './nav-prefs';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('nav_prefs', () => {
	it('has no answer until the person chooses', async () => {
		expect(await getShowEverything(db, 'Sam')).toBeNull();
		expect(await getShowEverything(db, '')).toBeNull();
	});

	it('stores the choice per person and changes it on the same row', async () => {
		await setShowEverything(db, 'Sam', true);
		await setShowEverything(db, 'Pat', false);
		expect(await getShowEverything(db, 'Sam')).toBe(true);
		expect(await getShowEverything(db, 'Pat')).toBe(false);
		await setShowEverything(db, 'Sam', false);
		expect(await getShowEverything(db, 'Sam')).toBe(false);
		const n = db.raw.prepare(`SELECT COUNT(*) AS n FROM nav_prefs`).get() as { n: number };
		expect(n.n).toBe(2);
	});

	it('keys guests by their own key, never a typed name', async () => {
		await setShowEverything(db, 'guest:abc', true);
		expect(await getShowEverything(db, 'guest:abc')).toBe(true);
		expect(await getShowEverything(db, 'Abc')).toBeNull();
	});
});
