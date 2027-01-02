import { describe, expect, it } from 'vitest';
import {
	jobs,
	jobsByTeam,
	teamNames,
	liveEmbedUrl,
	livestreamUrl,
	dockFor,
	dockItems,
	homePage,
	pageDocks,
	morePages,
	streamedService,
	sundayCalendar,
	thisSunday,
	verse
} from './hub';
import { PAGE_INFO, defaultPage } from './pages';

describe('hub content', () => {
	it('lists the six jobs once each, in two teams', () => {
		expect(jobs.map((j) => j.key)).toEqual(['sound', 'pp', 'stream', 'cam', 'photo', 'video']);
		expect(jobsByTeam('av').map((j) => j.key)).toEqual(['sound', 'pp', 'stream', 'cam']);
		expect(jobsByTeam('creative').map((j) => j.key)).toEqual(['photo', 'video']);
		expect(teamNames.creative).toBe('Creative team');
	});

	it('puts the earlier service first', () => {
		const minutes = thisSunday.services.map((s) => {
			const [h, m] = s.time.split(':').map(Number);
			return h * 60 + m;
		});
		expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
	});

	it('streams exactly one service, the Traditional one', () => {
		expect(thisSunday.services.filter((s) => s.streamed)).toHaveLength(1);
		expect(streamedService(thisSunday.services)?.name).toBe('Traditional');
	});

	it('makes a calendar with one local-time event per service', () => {
		const ics = sundayCalendar(thisSunday);
		expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
		expect(ics).toContain('DTSTART;TZID=America/New_York:20261129T090000');
		expect(ics).toContain('DTEND;TZID=America/New_York:20261129T120000');
		expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
	});

	it('quotes the verse with its translation and copyright notice', () => {
		expect(verse.reference).toMatch(/NRSV|NIV/);
		expect(verse.notice).toMatch(/Used by permission/);
	});

	it('sends the Watch button to the watch page, with a Subsplash player only from a real embed', () => {
		expect(livestreamUrl).toBe('/watch');
		expect(liveEmbedUrl === null || liveEmbedUrl.startsWith('https://subsplash.com/')).toBe(true);
	});

	it('keeps Dock labels short enough for five across a 320px phone', () => {
		for (const item of dockItems) expect(item.label.length).toBeLessThanOrEqual(8);
	});

	it('gives the Dock home sections and the Menu the other pages, with no repeats', () => {
		expect(dockItems.map((d) => d.href)).toEqual(['/#teams', '/#first', '/#join']);
		expect(morePages.map((p) => p.href)).toEqual([
			'/av',
			'/creative',
			'/worship',
			'/watch',
			'/learn'
		]);
		const dock = new Set<string>(dockItems.map((d) => d.href));
		expect(morePages.some((p) => dock.has(p.href))).toBe(false);
		for (const p of morePages) expect(p.blurb.length).toBeGreaterThan(0);
	});

	it('gives each page a Dock of its own sections, ending in its own Join', () => {
		expect(Object.keys(pageDocks)).toEqual([
			'/',
			'/av',
			'/creative',
			'/learn',
			'/worship',
			'/watch'
		]);
		for (const [path, dock] of Object.entries(pageDocks)) {
			const info = PAGE_INFO.find((p) => p.path === path);
			expect(info, path).toBeDefined();
			const ids = defaultPage(info!.slug).blocks.map((b) => b.id);
			// Watched sections and item anchors are real block ids on that page, in page order.
			for (const id of dock.sections) expect(ids, `${path} ${id}`).toContain(id);
			const order = dock.sections.map((id) => ids.indexOf(id));
			expect(order).toEqual([...order].sort((a, b) => a - b));
			for (const item of dock.items) {
				expect(item.label.length).toBeLessThanOrEqual(8);
				expect(dock.sections).toContain(item.section);
				const hash = item.href.slice(item.href.indexOf('#') + 1);
				expect(hash).toBe(item.section);
				expect(item.href.startsWith(path === '/' ? '/#' : '#')).toBe(true);
			}
			expect(dock.items.at(-1)?.section).toBe('join');
			// Every section without an item hands its mark to an item (or to none).
			const marked = new Set(dock.items.map((i) => i.section));
			for (const id of dock.sections)
				if (!marked.has(id)) expect(['', ...marked]).toContain(dock.owner[id]);
		}
	});

	it('is the Menu alone on pages without sections of their own', () => {
		for (const path of ['/sign-in', '/sign-in/code', '/try', '/try/thanks', '/privacy', '/nope'])
			expect(dockFor(path)).toEqual({ items: [], sections: [], owner: {} });
		// A shared gallery link, for people outside the team: the Menu only.
		expect(dockFor('/gs/abc').items).toEqual([]);
		expect(dockFor('/creative').items[0].href).toBe('#gallery');
		expect(homePage.href).toBe('/');
	});
});
