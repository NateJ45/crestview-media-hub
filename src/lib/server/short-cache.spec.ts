import { describe, expect, it } from 'vitest';
import { clearShortCache, shortCached } from './short-cache.js';

describe('shortCached', () => {
	it('answers from memory inside the window and reloads after it', async () => {
		const db = {};
		let loads = 0;
		const load = async () => ++loads;
		expect(await shortCached(db, 'k', load, { now: 1000 })).toBe(1);
		expect(await shortCached(db, 'k', load, { now: 1000 + 5_000 })).toBe(1);
		expect(await shortCached(db, 'k', load, { now: 1000 + 25_000 })).toBe(2);
	});

	it('is separate per database object and per key', async () => {
		let loads = 0;
		const load = async () => ++loads;
		await shortCached({}, 'k', load, { now: 1 });
		await shortCached({}, 'k', load, { now: 1 });
		const db = {};
		await shortCached(db, 'a', load, { now: 1 });
		await shortCached(db, 'b', load, { now: 1 });
		expect(loads).toBe(4);
	});

	it('a write clears it, and fresh skips it', async () => {
		const db = {};
		let loads = 0;
		const load = async () => ++loads;
		await shortCached(db, 'k', load, { now: 1 });
		clearShortCache();
		await shortCached(db, 'k', load, { now: 2 });
		await shortCached(db, 'k', load, { now: 3, fresh: true });
		expect(loads).toBe(3);
		expect(await shortCached(db, 'k', load, { now: 4 })).toBe(3);
	});

	it('never keeps a failure', async () => {
		const db = {};
		await expect(
			shortCached(db, 'k', async () => Promise.reject(new Error('boom')), { now: 1 })
		).rejects.toThrow('boom');
		expect(await shortCached(db, 'k', async () => 7, { now: 2 })).toBe(7);
	});
});
