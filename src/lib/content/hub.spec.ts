import { describe, expect, it } from 'vitest';
import {
	jobs,
	jobsByTeam,
	teamNames,
	liveEmbedUrl,
	livestreamUrl,
	navItems,
	news,
	streamedService,
	sundayCalendar,
	tabItems,
	thisSunday,
	verse
} from './hub';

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

	it('only links news to pages in the hub nav', () => {
		const routes = new Set<string>(navItems.map((n) => n.href));
		for (const item of news) {
			if (item.link) expect(routes.has(item.link.href)).toBe(true);
		}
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

	it('keeps nav labels short enough for a four-column phone bar', () => {
		for (const item of navItems) expect(item.label.length).toBeLessThanOrEqual(12);
	});

	it('gives the phone bar four tabs and keeps Learn in the sidebar', () => {
		expect(tabItems).toHaveLength(4);
		expect(navItems.some((n) => n.href === '/learn' && !n.tab)).toBe(true);
	});
});
