import { describe, expect, it } from 'vitest';
import { hubHome } from '#lib/hub-home.js';
import { backHref, isHubPath, rememberHub } from './hub-return.js';

describe('back to the hub', () => {
	it('knows a hub page from a public one or an outside address', () => {
		for (const p of ['/my', '/my/learn', '/admin/schedule?view=board', '/worship-team', '/wiki/a'])
			expect(isHubPath(p)).toBe(true);
		for (const p of ['/', '/mystery', '/learn', '//evil.example/my', 'https://evil.example/my'])
			expect(isHubPath(p)).toBe(false);
	});

	it('returns to the page left, else the workspace home, and shows nothing without one', () => {
		expect(backHref('/admin/people', '/my')).toBe('/admin/people');
		expect(backHref(null, '/worship-team')).toBe('/worship-team');
		expect(backHref('https://evil.example/', '/my')).toBe('/my');
		expect(backHref('/admin', null)).toBeNull();
		expect(backHref(null, '/')).toBeNull();
	});

	it('still works where storage is not there', () => {
		expect(rememberHub('/my/news')).toBe('/my/news');
		expect(rememberHub('/learn')).toBeNull();
	});

	it('never sends church staff or a worship-only person to My Sundays', () => {
		expect(hubHome(['volunteer'], '/')).toBe('/my');
		expect(hubHome(['guest', 'viewer'], '/')).not.toBe('/my');
		expect(hubHome(['guest', 'worship'], '/')).toBe('/worship-team');
	});
});
