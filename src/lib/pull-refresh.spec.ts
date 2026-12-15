import { describe, expect, it } from 'vitest';
import { isPull, pullAllowed, pullDistance, PULL_MAX, PULL_THRESHOLD } from './pull-refresh';

const base = { standalone: true, coarse: true, path: '/my', live: false };

describe('pullAllowed', () => {
	it('is on in the installed app, by touch, in the signed-in areas', () => {
		for (const path of ['/my', '/my/schedule/next', '/admin', '/admin/roster', '/worship-team'])
			expect(pullAllowed({ ...base, path })).toBe(true);
	});
	it('is off on public pages and look-alike paths', () => {
		for (const path of ['/', '/creative', '/watch', '/try', '/sign-in', '/myself', '/administer'])
			expect(pullAllowed({ ...base, path })).toBe(false);
	});
	it('is off in a browser tab, with a mouse, or during a live run', () => {
		expect(pullAllowed({ ...base, standalone: false })).toBe(false);
		expect(pullAllowed({ ...base, coarse: false })).toBe(false);
		expect(pullAllowed({ ...base, live: true })).toBe(false);
	});
});

describe('the gesture', () => {
	it('damps the pull and stops at the maximum', () => {
		expect(pullDistance(-20)).toBe(0);
		expect(pullDistance(100)).toBe(50);
		expect(pullDistance(1000)).toBe(PULL_MAX);
		expect(pullDistance(PULL_THRESHOLD * 2)).toBeGreaterThanOrEqual(PULL_THRESHOLD);
	});
	it('ignores sideways swipes and upward moves', () => {
		expect(isPull(0, 40)).toBe(true);
		expect(isPull(40, 40)).toBe(false);
		expect(isPull(0, -40)).toBe(false);
	});
});
