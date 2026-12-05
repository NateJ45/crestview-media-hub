import { beforeEach, describe, expect, it } from 'vitest';
import { GIPHY_RATING, allowSearch, giphyHits, resetGiphyMemory } from './giphy.js';

const ok = (id = 'AbC123xyz') =>
	new Response(
		JSON.stringify({
			data: [
				{
					id,
					title: 'T',
					images: {
						fixed_width_small: {
							url: 'https://media1.giphy.com/media/p/100w.gif',
							width: '100',
							height: '75'
						},
						fixed_width: {
							url: 'https://media1.giphy.com/media/p/200w.gif',
							width: '200',
							height: '150'
						}
					}
				}
			]
		}),
		{ status: 200 }
	);

beforeEach(resetGiphyMemory);

describe('giphyHits', () => {
	it('searches with the rating locked to g and the words only in the request', async () => {
		const urls: string[] = [];
		const hits = await giphyHits('KEY', 'happy dance', 24, async (u) => {
			urls.push(u);
			return ok();
		});
		const u = new URL(urls[0]);
		expect(u.origin + u.pathname).toBe('https://api.giphy.com/v1/gifs/search');
		expect(u.searchParams.get('rating')).toBe(GIPHY_RATING);
		expect(GIPHY_RATING).toBe('g');
		expect(u.searchParams.get('q')).toBe('happy dance');
		expect(u.searchParams.get('offset')).toBe('24');
		expect(hits).toHaveLength(1);
	});
	it('uses trending with no words, and keeps it a few minutes', async () => {
		let calls = 0;
		const f = async () => {
			calls++;
			return ok();
		};
		await giphyHits('KEY', '', 0, f, 1000);
		await giphyHits('KEY', '', 0, f, 1000 + 60_000);
		expect(calls).toBe(1);
		await giphyHits('KEY', '', 0, f, 1000 + 6 * 60_000);
		expect(calls).toBe(2);
	});
	it('returns null when Giphy fails or throws', async () => {
		expect(
			await giphyHits('K', 'x', 0, async () => new Response('no', { status: 500 }))
		).toBeNull();
		expect(
			await giphyHits('K', 'x', 0, async () => {
				throw new Error('down');
			})
		).toBeNull();
	});
});

describe('allowSearch', () => {
	it('caps one person per minute, not another', () => {
		for (let i = 0; i < 20; i++) expect(allowSearch('p1', 1000 + i)).toBe(true);
		expect(allowSearch('p1', 2000)).toBe(false);
		expect(allowSearch('p2', 2000)).toBe(true);
		expect(allowSearch('p1', 1000 + 61_000)).toBe(true);
	});
});
