import { describe, expect, it } from 'vitest';
import { coordinators } from '#lib/content/involved.js';
import { getCoordinatorNames } from './coordinator-names';
import { memoryD1 } from './d1-sqlite.testutil';

function withSetup(setup: unknown) {
	const db = memoryD1();
	db.raw.exec(`DELETE FROM meta`);
	const ins = db.raw.prepare(`INSERT INTO meta (key, value) VALUES (?, ?)`);
	ins.run('contract', '1');
	if (setup !== undefined) ins.run('setup', JSON.stringify(setup));
	return db;
}

describe('getCoordinatorNames', () => {
	it('reads Setup C10 and keeps the names as written', async () => {
		const db = withSetup({ coordinators: 'Sam, Pat and Jordan' });
		expect(await getCoordinatorNames(db)).toEqual(['Sam', 'Pat', 'Jordan']);
	});

	it('falls back to the fixture names before a sync or with an empty cell', async () => {
		expect(await getCoordinatorNames(memoryD1())).toEqual(coordinators);
		expect(await getCoordinatorNames(withSetup({ coordinators: ' ' }))).toEqual(coordinators);
	});

	it('never throws', async () => {
		const broken = { prepare: () => ({ all: () => Promise.reject(new Error('down')) }) };
		expect(await getCoordinatorNames(broken as unknown as D1Database)).toEqual(coordinators);
	});
});
