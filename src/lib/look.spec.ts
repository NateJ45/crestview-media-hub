import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BAR, applyLookToHtml, lookFor } from './look';
import { applyThemeToHtml } from './theme';

const PAGE = readFileSync('src/app.html', 'utf8');

describe('lookFor', () => {
	it('gives the signed-in areas the hub look', () => {
		for (const id of [
			'/(team)/my',
			'/(team)/my/schedule/next',
			'/(team)/wiki/[...slug]',
			'/(admin)/admin',
			'/worship-team',
			'/worship-team/order',
			'/live/call',
			'/booth'
		])
			expect(lookFor(id), id).toBe('app');
	});
	it('keeps the public pages, sign in, previews and unknown routes on the public look', () => {
		for (const id of [
			'/(public)',
			'/(public)/creative',
			'/(public)/sign-in',
			'/(public)/preview/[slug]',
			null
		])
			expect(lookFor(id), String(id)).toBe('public');
		expect(lookFor('/(teamwork)')).toBe('public');
	});
});

describe('errors', () => {
	it('an error outside (team) is the public error page, so the public look', () => {
		expect(lookFor('/(admin)/admin', true)).toBe('public');
		expect(lookFor('/worship-team', true)).toBe('public');
		expect(lookFor('/(team)/my', true)).toBe('app');
	});
	it('a page drawn in the public frame wins over the route on the server', () => {
		const html = applyLookToHtml(
			PAGE.replace('%sveltekit.body%', '<div class="shell" data-frame="public"></div>'),
			'app'
		);
		expect(html).not.toContain('data-look');
		expect(html).not.toContain('geist-variable');
	});
});

describe('applyLookToHtml', () => {
	it('marks the app and preloads its face', () => {
		const out = applyLookToHtml(PAGE, 'app');
		expect(out).toMatch(/<html lang="en"\s+data-look="app"/);
		expect(out).toContain('/fonts/geist-variable.woff2');
		expect(out).toContain(`content="${BAR.app.light}" media="(prefers-color-scheme: light)"`);
		expect(out).toContain(`content="${BAR.app.dark}" media="(prefers-color-scheme: dark)"`);
	});
	it('leaves public pages unmarked, navy in the browser bar, with no preload', () => {
		const out = applyLookToHtml(PAGE, 'public');
		expect(out).not.toContain('data-look');
		expect(out).not.toContain('geist-variable');
		expect(out).toContain(`content="${BAR.public.light}"`);
		expect(out).toContain(`content="${BAR.public.dark}"`);
	});
	it('a forced theme keeps the look colour', () => {
		const out = applyThemeToHtml(applyLookToHtml(PAGE, 'app'), 'dark', 'app');
		expect(out).toContain(`<meta name="theme-color" content="${BAR.app.dark}" />`);
		// (the iPhone startup pictures keep their own light and dark media: they follow the phone)
		expect(out).not.toMatch(/name="theme-color"[^>]*prefers-color-scheme/);
	});
});
