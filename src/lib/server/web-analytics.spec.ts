import { describe, expect, it } from 'vitest';
import {
	ANALYTICS_MARK,
	ANALYTICS_SITES,
	analyticsOn,
	analyticsTag,
	BEACON_STARTER,
	applyAnalyticsToHtml
} from './web-analytics.js';

const host = Object.keys(ANALYTICS_SITES)[0];
const at = (path: string, h = host, on = true) => analyticsTag(new URL(`https://${h}${path}`), on);

describe('web analytics beacon', () => {
	it('loads on the public pages, deferred, with in-app moves not counted', () => {
		for (const p of ['/', '/creative', '/watch/', '/learn', '/try', '/privacy']) {
			const tag = at(p);
			// Through the starter, which waits for a prerendered page to be shown (static/cf-beacon.js).
			expect(tag).toContain(`src="${BEACON_STARTER}"`);
			expect(tag).not.toContain('beacon.min.js');
			expect(tag).toContain(' defer ');
			expect(tag).toContain('"spa":false');
		}
	});

	it('never loads on signed-in, link, preview or sign-in pages', () => {
		for (const p of [
			'/my',
			'/my/learn',
			'/admin',
			'/admin/content/privacy',
			'/go/confirm/x',
			'/preview/home',
			'/sign-in',
			'/worship-team',
			'/wiki/x',
			'/search'
		])
			expect(at(p)).toBe('');
	});

	it('never loads on an unlisted host (local dev, previews)', () => {
		expect(at('/', 'localhost')).toBe('');
		expect(at('/', '127.0.0.1')).toBe('');
	});

	it('is off unless the switch is exactly on', () => {
		expect(at('/', host, false)).toBe('');
		expect(analyticsOn({})).toBe(false);
		expect(analyticsOn({ WEB_ANALYTICS: 'yes' })).toBe(false);
		expect(analyticsOn({ WEB_ANALYTICS: 'on' })).toBe(true);
	});

	it('fills or clears the placeholder', () => {
		expect(applyAnalyticsToHtml(`<head>${ANALYTICS_MARK}</head>`, '<x>')).toBe('<head><x></head>');
		expect(applyAnalyticsToHtml(`<head>${ANALYTICS_MARK}</head>`, '')).toBe('<head></head>');
		expect(applyAnalyticsToHtml('<body>', '<x>')).toBe('<body>');
	});
});
