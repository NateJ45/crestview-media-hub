import { describe, expect, it } from 'vitest';
import { applyThemeToHtml, parseTheme, safeNext, themeFromCookieHeader } from './theme';
import { expandThemeCss } from './theme-css';

describe('parseTheme', () => {
	it('accepts only light and dark', () => {
		expect(parseTheme('light')).toBe('light');
		expect(parseTheme('dark')).toBe('dark');
		for (const bad of ['system', 'Dark', ' dark', 'dark;x', '"><script>', '', null, undefined]) {
			expect(parseTheme(bad)).toBeNull();
		}
	});
});

describe('themeFromCookieHeader', () => {
	it('finds the theme among other cookies', () => {
		expect(themeFromCookieHeader('a=1; theme=dark; cv_team=1')).toBe('dark');
		expect(themeFromCookieHeader('theme=light')).toBe('light');
	});
	it('ignores look-alike names and bad values', () => {
		expect(themeFromCookieHeader('mytheme=dark')).toBeNull();
		expect(themeFromCookieHeader('theme=blue')).toBeNull();
		expect(themeFromCookieHeader('')).toBeNull();
		expect(themeFromCookieHeader(null)).toBeNull();
	});
});

describe('safeNext', () => {
	it('keeps same-origin paths and refuses anything else', () => {
		expect(safeNext('/watch?x=1')).toBe('/watch?x=1');
		for (const bad of ['//evil.example', 'https://evil.example', '/\\evil', '', null, 'x']) {
			expect(safeNext(bad)).toBe('/');
		}
	});
});

const PAGE = `<html lang="en"%theme.attr%><head>
		<meta name="theme-color" content="#032868" media="(prefers-color-scheme: light)" />
		<meta name="theme-color" content="#000816" media="(prefers-color-scheme: dark)" />
		<link rel="manifest" href="/m" /></head></html>`;

describe('applyThemeToHtml', () => {
	it('leaves the page following the device when nothing is chosen', () => {
		const out = applyThemeToHtml(PAGE, null);
		expect(out).toContain('<html lang="en">');
		expect(out).not.toContain('data-theme');
		expect(out).toContain('prefers-color-scheme: dark');
	});
	it('writes the attribute and one matching theme-color when chosen', () => {
		const dark = applyThemeToHtml(PAGE, 'dark');
		expect(dark).toContain('<html lang="en" data-theme="dark">');
		expect(dark).not.toContain('prefers-color-scheme');
		expect(dark.match(/theme-color/g)).toHaveLength(1);
		expect(dark).toContain('content="#000816"');
		expect(applyThemeToHtml(PAGE, 'light')).toContain('content="#032868"');
	});
});

describe('expandThemeCss', () => {
	const css = `a{}\n/* theme:dark-source\n   note */\n:root[data-theme='dark'] {\n\t--bg: #000;\n}\nb{}\n`;
	it('copies the dark rule under the device setting, excluding an explicit light choice', () => {
		const out = expandThemeCss(css);
		expect(out).toContain(
			`@media (prefers-color-scheme: dark) {\n\t:root:not([data-theme='light']) {`
		);
		expect(out.match(/--bg: #000;/g)).toHaveLength(2);
		expect(out.endsWith('b{}\n')).toBe(true);
	});
	it('does nothing without the source marker', () => {
		expect(expandThemeCss('a{}')).toBe('a{}');
	});
});
