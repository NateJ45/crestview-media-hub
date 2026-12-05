// Spelling help has a fixed amount of work per search: a few words at most, never a very long
// one, and a bounded list of candidates per word. Placeholder content only.
import { beforeAll, describe, expect, it } from 'vitest';
import { refreshIndex } from './refresh';
import { runSearch } from './run';
import { TYPO_LIMITS } from './query';
import { AS, seedSearch, TODAY } from './seed.testutil';

let db: Awaited<ReturnType<typeof seedSearch>>;
beforeAll(async () => {
	db = await seedSearch();
	await refreshIndex(db, { today: TODAY });
});

/** The same database, counting the statements that read the spelling list. */
function counting(inner: D1Database) {
	const seen = { vocab: 0 };
	const wrapped = new Proxy(inner, {
		get(t, k) {
			if (k === 'prepare')
				return (sql: string) => {
					if (/FROM search_vocab/.test(sql)) seen.vocab++;
					return t.prepare(sql);
				};
			const v = Reflect.get(t, k);
			return typeof v === 'function' ? v.bind(t) : v;
		}
	});
	return { db: wrapped, seen };
}

describe('spelling help is capped', () => {
	it('looks at no more than a few unknown words', async () => {
		const c = counting(db);
		const q = 'qzvb wxpl kfrm jhtq zzkp vvqm xqrw plmq bbzq trqx';
		await runSearch(c.db, AS.volunteer, q, { perGroup: 3 });
		expect(c.seen.vocab).toBeLessThanOrEqual(2 * TYPO_LIMITS.words);
		expect(TYPO_LIMITS.words).toBeLessThan(10);
	});

	it('skips a word too long to be a slip', async () => {
		const c = counting(db);
		await runSearch(c.db, AS.volunteer, 'q'.repeat(TYPO_LIMITS.longest + 1), { perGroup: 3 });
		expect(c.seen.vocab).toBe(0);
	});

	it('still mends an ordinary slip', async () => {
		const r = await runSearch(db, AS.volunteer, 'batterys', { perGroup: 3 });
		expect(r.groups.flatMap((g) => g.hits.map((h) => h.ref))).toContain(
			'guide:sound/wireless-mics'
		);
	});
});
