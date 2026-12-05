// Bible cards against a fake API.Bible: no real request, no real key, placeholder words only.
import { beforeEach, describe, expect, it } from 'vitest';
import { bibleRefs } from '#lib/bible-refs.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { bibleCard, bibleCardsFor } from './bible-cards';

const KEY = 'test-key';
const ENV = { BIBLE_API_KEY: KEY };

function fakeApi(opts: { garbage?: boolean } = {}) {
	const calls: string[] = [];
	const fetchFn = (async (input: RequestInfo | URL) => {
		const url = String(input);
		calls.push(url);
		if (url.includes('/passages/')) {
			if (opts.garbage) return Response.json({ nonsense: true });
			return Response.json({
				data: { content: 'Placeholder fetched words.', copyright: 'Placeholder notice.' },
				meta: { fumsToken: 'tok-1' }
			});
		}
		return Response.json({ data: [{ id: 'niv-id', abbreviation: 'NIV', name: 'NIV' }] });
	}) as typeof fetch;
	return { calls, fetchFn };
}

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});
const ref = (t: string) => bibleRefs(t)[0];

describe('bibleCard', () => {
	it('makes no request without a key', async () => {
		const api = fakeApi();
		expect(await bibleCard(db, {}, ref('John 3:16'), { fetch: api.fetchFn })).toBeNull();
		expect(await bibleCardsFor(db, {}, 'John 3:16', { fetch: api.fetchFn })).toEqual([]);
		expect(api.calls).toEqual([]);
	});
	it('fetches once, stores in the cache and then answers from it', async () => {
		const api = fakeApi();
		const card = await bibleCard(db, ENV, ref('John 3:16'), { fetch: api.fetchFn });
		expect(card).toEqual({
			label: 'John 3:16',
			text: 'Placeholder fetched words.',
			copyright: 'Placeholder notice.',
			fumsToken: 'tok-1'
		});
		const n = api.calls.length;
		expect((await bibleCard(db, ENV, ref('John 3:16'), { fetch: api.fetchFn }))?.text).toBe(
			'Placeholder fetched words.'
		);
		expect(api.calls.length).toBe(n);
	});
	it('gives null for a whole chapter and for garbage replies', async () => {
		const api = fakeApi();
		expect(await bibleCard(db, ENV, ref('Psalm 23'), { fetch: api.fetchFn })).toBeNull();
		expect(api.calls).toEqual([]);
		const bad = fakeApi({ garbage: true });
		expect(await bibleCard(db, ENV, ref('John 1:1'), { fetch: bad.fetchFn })).toBeNull();
		const boom = (async () => {
			throw new Error('down');
		}) as typeof fetch;
		expect(await bibleCard(db, ENV, ref('John 1:2'), { fetch: boom })).toBeNull();
	});
	it('bibleCardsFor takes at most three, each once', async () => {
		const api = fakeApi();
		const cards = await bibleCardsFor(
			db,
			ENV,
			'John 1:1, John 1:1, John 1:2, John 1:3, John 1:4, John 1:5',
			{ fetch: api.fetchFn }
		);
		expect(cards.map((c) => c.label)).toEqual(['John 1:1', 'John 1:2', 'John 1:3']);
	});
});
