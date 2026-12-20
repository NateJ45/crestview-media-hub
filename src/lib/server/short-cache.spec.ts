import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	afterResponse,
	clearShortCache,
	deferAfter,
	setBackground,
	shortCached
} from './short-cache.js';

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

	describe('stale answers with a background runner', () => {
		const ran: Promise<unknown>[] = [];
		beforeEach(() => {
			ran.length = 0;
			setBackground((p) => ran.push(p));
		});
		afterEach(() => setBackground(null));

		it('answers a just-expired entry at once and rebuilds it once in the background', async () => {
			const db = {};
			let loads = 0;
			const load = async () => ++loads;
			expect(await shortCached(db, 'k', load, { now: 0 })).toBe(1);
			// Past the window: the old value, no waiting, one rebuild started.
			const a = shortCached(db, 'k', load, { now: 25_000 });
			const b = shortCached(db, 'k', load, { now: 26_000 });
			expect([await a, await b]).toEqual([1, 1]);
			expect(ran).toHaveLength(1);
			await Promise.all(ran);
			expect(loads).toBe(2);
			// The rebuilt value is now the one in memory.
			expect(await shortCached(db, 'k', load, { now: 27_000 })).toBe(2);
		});

		it('after a write it waits for a fresh load, never answering stale', async () => {
			const db = {};
			let loads = 0;
			const load = async () => ++loads;
			await shortCached(db, 'k', load, { now: 0 });
			clearShortCache();
			expect(await shortCached(db, 'k', load, { now: 25_000 })).toBe(2);
			expect(ran).toHaveLength(0);
		});

		it('a write during the rebuild keeps its result out', async () => {
			const db = {};
			let loads = 0;
			const load = async () => ++loads;
			await shortCached(db, 'k', load, { now: 0 });
			await shortCached(db, 'k', load, { now: 25_000 });
			clearShortCache();
			await Promise.all(ran);
			// New generation: a fresh load, not the background result.
			expect(await shortCached(db, 'k', load, { now: 26_000 })).toBe(3);
		});

		it('too old to show: waits for a fresh load', async () => {
			const db = {};
			let loads = 0;
			const load = async () => ++loads;
			await shortCached(db, 'k', load, { now: 0 });
			expect(await shortCached(db, 'k', load, { now: 6 * 60_000 })).toBe(2);
			expect(ran).toHaveLength(0);
		});

		it('a failed rebuild keeps the old value and tries again next time', async () => {
			const db = {};
			let fail = true;
			const load = async () => {
				if (fail) throw new Error('boom');
				return 9;
			};
			await shortCached(db, 'k', async () => 1, { now: 0 });
			expect(await shortCached(db, 'k', load, { now: 25_000 })).toBe(1);
			await Promise.allSettled(ran);
			fail = false;
			expect(await shortCached(db, 'k', load, { now: 26_000 })).toBe(1);
			await Promise.all(ran.slice(1));
			expect(await shortCached(db, 'k', load, { now: 27_000 })).toBe(9);
		});
	});

	it('inside a request, the rebuild waits until the request is done', async () => {
		const ran: Promise<unknown>[] = [];
		setBackground((p) => ran.push(p));
		try {
			const db = {};
			let loads = 0;
			const load = async () => ++loads;
			await shortCached(db, 'k', load, { now: 0 });
			const { value, jobs } = await deferAfter(async () => {
				const v = await shortCached(db, 'k', load, { now: 25_000 });
				// Nothing has started yet: the page's own reads are not held up.
				expect(loads).toBe(1);
				return v;
			});
			expect(value).toBe(1);
			expect(jobs).toHaveLength(1);
			expect(ran).toHaveLength(0);
			await Promise.all(jobs.map((j) => j()));
			expect(await shortCached(db, 'k', load, { now: 26_000 })).toBe(2);
		} finally {
			setBackground(null);
		}
	});

	it('never keeps a failure', async () => {
		const db = {};
		await expect(
			shortCached(db, 'k', async () => Promise.reject(new Error('boom')), { now: 1 })
		).rejects.toThrow('boom');
		expect(await shortCached(db, 'k', async () => 7, { now: 2 })).toBe(7);
	});
});

describe('afterResponse', () => {
	it('starts at once outside a request', async () => {
		let ran = false;
		await afterResponse(async () => {
			ran = true;
		});
		expect(ran).toBe(true);
	});

	it('inside a request, starts only when the jobs run (once the response is built)', async () => {
		let ran = false;
		// Returned inside an object, as a load returns it (a bare promise would be awaited).
		const { value, jobs } = await deferAfter(async () => ({
			p: afterResponse(async () => {
				ran = true;
				return 7;
			})
		}));
		expect(ran).toBe(false);
		expect(jobs).toHaveLength(1);
		await Promise.all(jobs.map((j) => j()));
		expect(ran).toBe(true);
		expect(await value.p).toBe(7);
	});

	it('a card of the page itself goes ahead of the frame parts already waiting', async () => {
		const order: string[] = [];
		const { jobs } = await deferAfter(async () => ({
			bell: afterResponse(async () => order.push('bell')),
			card: afterResponse(async () => order.push('card'), { first: true })
		}));
		await Promise.all(jobs.map((j) => j()));
		expect(order).toEqual(['card', 'bell']);
	});

	it('starts by itself if nothing runs the jobs, so a streamed value never hangs', async () => {
		vi.useFakeTimers();
		try {
			const { value } = await deferAfter(async () => ({
				p: afterResponse(async () => 'late')
			}));
			await vi.advanceTimersByTimeAsync(3_000);
			expect(await value.p).toBe('late');
		} finally {
			vi.useRealTimers();
		}
	});
});
