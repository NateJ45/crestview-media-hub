// The unseen level or badge, asked for only where a moment may show (the Academy).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { xpRailStore } from './xp-rail.svelte.js';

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
	});

	it('keeps what it had when the answer is not JSON (signed out, a redirect)', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }))
		);
		const before = xpRailStore.rail;
		await xpRailStore.refresh();
		expect(xpRailStore.rail).toBe(before);
	});
});
