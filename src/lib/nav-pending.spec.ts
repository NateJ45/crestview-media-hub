import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { preloadData, RECORDS_ON_OPEN, shownPath, shownTab } from './nav-pending.js';

describe('shownPath: the item the frame lights while a page is on its way', () => {
	it('is the page on screen when nothing is on its way', () => {
		expect(shownPath('/my/schedule', null)).toBe('/my/schedule');
		expect(shownPath('/my/schedule', undefined)).toBe('/my/schedule');
		expect(shownPath('/my/schedule', '/my/schedule')).toBe('/my/schedule');
	});

	it('is the pressed page inside the same workspace', () => {
		expect(shownPath('/my', '/my/schedule/next')).toBe('/my/schedule/next');
		expect(shownPath('/my/gear', '/wiki')).toBe('/wiki');
		expect(shownPath('/admin', '/admin/people')).toBe('/admin/people');
		expect(shownPath('/worship-team', '/worship-team/news')).toBe('/worship-team/news');
	});

	it('waits for the data on a change of workspace: that frame is drawn from the other layout', () => {
		expect(shownPath('/my', '/admin')).toBe('/my');
		expect(shownPath('/admin/people', '/my')).toBe('/admin/people');
		expect(shownPath('/my', '/worship-team')).toBe('/my');
	});
});

describe('shownTab: the tab a strip lights while its view is on its way', () => {
	const here = new URL('https://hub.test/admin/training?view=list');
	const tabs = ['/admin/training', '/admin/training?view=board', '/admin/paths', '?mode=check'];

	it('keeps the page own tab when nothing is on its way, or the visit goes elsewhere', () => {
		expect(shownTab(tabs, '/admin/training', here, null)).toBe('/admin/training');
		expect(shownTab(tabs, '/admin/training', here, new URL('https://hub.test/admin/people'))).toBe(
			'/admin/training'
		);
		expect(shownTab(tabs, '/admin/training', here, new URL('https://other.test/admin/paths'))).toBe(
			'/admin/training'
		);
	});

	it('lights the pressed tab: a path, a path with a query, a query alone', () => {
		expect(shownTab(tabs, '/admin/training', here, new URL('https://hub.test/admin/paths'))).toBe(
			'/admin/paths'
		);
		expect(
			shownTab(tabs, '/admin/training', here, new URL('https://hub.test/admin/training?view=board'))
		).toBe('/admin/training?view=board');
		expect(
			shownTab(tabs, '/admin/training', here, new URL('https://hub.test/admin/training?mode=check'))
		).toBe('?mode=check');
	});

	it('never guesses between two tabs with the same address', () => {
		const same = ['/admin/paths', '/admin/paths'];
		expect(shownTab(same, 'x', here, new URL('https://hub.test/admin/paths'))).toBe('x');
	});
});

describe('preloadData: pages that record a visit are fetched on the click only', () => {
	it('is off for them and unset for the rest', () => {
		for (const href of RECORDS_ON_OPEN) expect(preloadData(href)).toBe('off');
		expect(preloadData('/my/news?x=1')).toBe('off');
		expect(preloadData('/my/schedule')).toBeUndefined();
		// A post page marks news seen too, so it waits for the click as well.
		expect(preloadData('/my/news/abc')).toBe('off');
	});

	it('names every page whose load marks news seen', () => {
		const loads: Record<string, string> = {
			'/my/news': 'src/routes/(team)/my/news/+page.server.ts',
			'/worship-team/news': 'src/routes/worship-team/news/+page.server.ts'
		};
		for (const [href, file] of Object.entries(loads)) {
			expect(readFileSync(file, 'utf8')).toContain('markSeen(');
			expect(RECORDS_ON_OPEN).toContain(href);
		}
	});
});
