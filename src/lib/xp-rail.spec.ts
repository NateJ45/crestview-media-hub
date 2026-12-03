// The frame's game layer is fetched after the page, and again only when XP may have moved.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REFRESH_MS, wantsRefresh, xpRailStore } from './xp-rail.svelte.js';

const answer = {
	level: 3,
	title: 'Runner',
	xp: 240,
	hue: 'teal',
	accent: '',
	frame: 'segments',
	moment: { level: 3, badges: ['first-sunday'] }
};

afterEach(() => vi.unstubAllGlobals());

describe('wantsRefresh', () => {
	it('asks again on entering or leaving the Academy', () => {
		expect(wantsRefresh('/my', '/my/learn', 1000)).toBe(true);
		expect(wantsRefresh('/my/learn/c/x', '/my', 1000)).toBe(true);
	});
	it('otherwise waits REFRESH_MS between answers', () => {
		expect(wantsRefresh('/my', '/my/rota', 1000)).toBe(false);
		expect(wantsRefresh('/my', '/my/rota', REFRESH_MS)).toBe(true);
	});
});

describe('xpRailStore', () => {
	it('keeps the answer, shares one request, and clears a seen moment', async () => {
		const fetch = vi.fn(
			async () =>
				new Response(JSON.stringify(answer), { headers: { 'content-type': 'application/json' } })
		);
		vi.stubGlobal('fetch', fetch);
		await Promise.all([xpRailStore.refresh(), xpRailStore.refresh()]);
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(xpRailStore.rail?.level).toBe(3);
		xpRailStore.seen();
		expect(xpRailStore.rail?.moment).toEqual({ level: null, badges: [] });
		// A quiet navigation soon after does not ask again; the Academy does.
		xpRailStore.navigated('/my', '/my/rota');
		expect(fetch).toHaveBeenCalledTimes(1);
		xpRailStore.navigated('/my', '/my/learn');
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('leaves the plain avatar when the answer is not JSON (signed out, a redirect)', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }))
		);
		const before = xpRailStore.rail;
		await xpRailStore.refresh();
		expect(xpRailStore.rail).toBe(before);
	});
});
