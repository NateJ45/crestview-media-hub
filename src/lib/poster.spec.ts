// Picking a video poster's size in the browser (poster.ts, 2026-12-11).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickFromSrcset, posterFor, srcsetEntries } from './poster';

const set = '/media/v/800.webp 800w, /media/v/480.webp 480w, /media/v/poster.jpg 1920w';

describe('poster sizes', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('reads a srcset narrowest first and skips broken entries', () => {
		expect(srcsetEntries(set).map((e) => e.width)).toEqual([480, 800, 1920]);
		expect(srcsetEntries('/a.jpg, /b.jpg 2x, /c.jpg 640w')).toEqual([
			{ src: '/c.jpg', width: 640 }
		]);
		expect(srcsetEntries(null)).toEqual([]);
	});

	it('takes the narrowest copy wide enough, else the widest', () => {
		expect(pickFromSrcset(set, 300)).toBe('/media/v/480.webp');
		expect(pickFromSrcset(set, 480)).toBe('/media/v/480.webp');
		expect(pickFromSrcset(set, 700)).toBe('/media/v/800.webp');
		expect(pickFromSrcset(set, 3000)).toBe('/media/v/poster.jpg');
		expect(pickFromSrcset('', 300)).toBeUndefined();
	});

	it('counts device pixels up to 2 and falls back to the plain poster', () => {
		vi.stubGlobal('devicePixelRatio', 3);
		expect(posterFor(set, 375)).toBe('/media/v/800.webp');
		expect(posterFor(set, 500)).toBe('/media/v/poster.jpg');
		vi.stubGlobal('devicePixelRatio', 1);
		expect(posterFor(set, 375)).toBe('/media/v/480.webp');
		vi.stubGlobal('devicePixelRatio', 2);
		expect(posterFor(set, 375)).toBe('/media/v/800.webp');
		expect(posterFor(null, 375, '/media/v/poster.jpg')).toBe('/media/v/poster.jpg');
		expect(posterFor(null, 375)).toBeUndefined();
	});
});
