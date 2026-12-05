import { describe, expect, it } from 'vitest';
import { tokensOf } from './chat.js';
import {
	cleanQuery,
	giphyPicture,
	giphyRefOf,
	giphyToken,
	isGiphyMediaUrl,
	sanitiseHits
} from './giphy.js';

const rend = (host: string, path: string, w = '200', h = '150') => ({
	url: `https://${host}/media/${path}.gif?cid=abc&ep=v1`,
	webp: `https://${host}/media/${path}.webp?cid=abc`,
	width: w,
	height: h
});

const reply = (extra: object[] = []) => ({
	data: [
		{
			id: 'AbC123xyz',
			title: 'Happy Dancing GIF',
			alt_text: 'A person dancing',
			rating: 'g',
			images: {
				fixed_width_small: rend('media1.giphy.com', 'v1.Y2lk/AbC123xyz/100w', '100', '75'),
				fixed_width: rend('media1.giphy.com', 'v1.Y2lk/AbC123xyz/200w')
			}
		},
		...extra
	],
	pagination: { total_count: 1 },
	meta: { status: 200 }
});

describe('isGiphyMediaUrl', () => {
	it('accepts only https Giphy media hosts', () => {
		expect(isGiphyMediaUrl('https://media1.giphy.com/media/a/b.gif')).toBe(true);
		expect(isGiphyMediaUrl('https://media.giphy.com/media/a/b.webp')).toBe(true);
		expect(isGiphyMediaUrl('http://media1.giphy.com/media/a/b.gif')).toBe(false);
		expect(isGiphyMediaUrl('https://evil.example/media/a/b.gif')).toBe(false);
		expect(isGiphyMediaUrl('https://media1.giphy.com.evil.example/a.gif')).toBe(false);
		expect(isGiphyMediaUrl('https://x@media1.giphy.com/a.gif')).toBe(false);
		expect(isGiphyMediaUrl('https://giphy.com/gifs/x')).toBe(false);
		expect(isGiphyMediaUrl(42)).toBe(false);
	});
});

describe('refs and tokens', () => {
	it('round-trips a media url through a ref and back', () => {
		const ref = giphyRefOf('https://media2.giphy.com/media/v1.Y2lk/AbC123xyz/200w.webp', 200, 150);
		expect(ref).toBe('2/v1.Y2lk/AbC123xyz/200w.webp@200x150');
		expect(giphyPicture(ref!)).toEqual({
			url: 'https://media2.giphy.com/media/v1.Y2lk/AbC123xyz/200w.webp',
			width: 200,
			height: 150
		});
	});
	it('refuses a bad host, path or size', () => {
		expect(giphyRefOf('https://evil.example/media/a/b.gif', 1, 1)).toBeNull();
		expect(giphyRefOf('https://media1.giphy.com/other/a.gif', 1, 1)).toBeNull();
		expect(giphyRefOf('https://media1.giphy.com/media/a/b.exe', 1, 1)).toBeNull();
		expect(giphyPicture('9/a/b.gif@10x10')).toBeNull();
		expect(giphyPicture('1/../../etc/x.gif@10x10')).toBeNull();
		expect(giphyPicture('1/a/b.gif@0x10')).toBeNull();
	});
	it('reads a token out of a message and leaves a forged one as words', () => {
		const t = tokensOf(`hi ${giphyToken('1/a1B2c3/200w.webp@200x150')} there`);
		expect(t.some((x) => x.t === 'giphy' && x.ref === '1/a1B2c3/200w.webp@200x150')).toBe(true);
		const bad = tokensOf('[giphy:https://evil.example/x.gif]');
		expect(bad.some((x) => x.t === 'giphy')).toBe(false);
	});
});

describe('cleanQuery', () => {
	it('trims, collapses and cuts', () => {
		expect(cleanQuery('  happy \n\t dance  ')).toBe('happy dance');
		expect(cleanQuery('x'.repeat(200))).toHaveLength(50);
		expect(cleanQuery(null)).toBe('');
	});
});

describe('sanitiseHits', () => {
	it('keeps only the fields the picker needs', () => {
		const [h] = sanitiseHits(reply());
		expect(Object.keys(h).sort()).toEqual(['height', 'id', 'preview', 'ref', 'title', 'width']);
		expect(h.preview).toBe('https://media1.giphy.com/media/v1.Y2lk/AbC123xyz/100w.webp');
		expect(h.ref).toBe('1/v1.Y2lk/AbC123xyz/200w.webp@200x150');
		expect(h.title).toBe('A person dancing');
	});
	it('drops items with a bad id, host or size', () => {
		const bad = [
			{ id: 'no way!', images: {} },
			{
				id: 'Good12345',
				images: {
					fixed_width_small: rend('evil.example', 'a/b'),
					fixed_width: rend('media1.giphy.com', 'a/b')
				}
			},
			{
				id: 'Good67890',
				images: {
					fixed_width_small: rend('media1.giphy.com', 'a/b'),
					fixed_width: rend('media1.giphy.com', 'a/b', '0', '0')
				}
			}
		];
		expect(sanitiseHits(reply(bad))).toHaveLength(1);
		expect(sanitiseHits(null)).toEqual([]);
		expect(sanitiseHits({ data: 'x' })).toEqual([]);
	});
});

describe('real Giphy media paths', () => {
	// Giphy's live URLs carry a long `v1.<base64>` segment (103 characters seen on 2026-12-05).
	const longSeg = `v1.${'Y2lkPTYwYjE'.repeat(9)}x`;
	it('keeps a hit whose media path has a long v1 segment', () => {
		const hits = sanitiseHits({
			data: [
				{
					id: 'cCLWHH3fOA7Sw1HSFR',
					title: 'Thank You GIF',
					images: {
						fixed_width_small: rend(
							'media4.giphy.com',
							`${longSeg}/cCLWHH3fOA7Sw1HSFR/100w`,
							'100',
							'75'
						),
						fixed_width: rend('media4.giphy.com', `${longSeg}/cCLWHH3fOA7Sw1HSFR/200w`)
					}
				}
			]
		});
		expect(longSeg.length).toBeGreaterThan(100);
		expect(hits).toHaveLength(1);
		const tokens = tokensOf(giphyToken(hits[0].ref));
		expect(JSON.stringify(tokens)).toContain('giphy');
		expect(giphyPicture(hits[0].ref)?.url).toBe(
			`https://media4.giphy.com/media/${longSeg}/cCLWHH3fOA7Sw1HSFR/200w.webp`
		);
	});
});
