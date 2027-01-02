// Which install and notification path a device gets, and the manifest and offline page
// against the colour tokens.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { installBy, installState, platformOf, pushSupport } from './install';
import { BAR } from './look';

const IPHONE =
	'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
const ANDROID =
	'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36';
const MAC =
	'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

describe('install paths', () => {
	it('knows an iPad that says it is a Mac', () => {
		expect(platformOf(IPHONE, 5)).toBe('ios');
		expect(platformOf(IPAD, 5)).toBe('ios');
		expect(platformOf(IPAD, 0)).toBe('other');
		expect(platformOf(ANDROID, 5)).toBe('android');
	});

	it('picks the right instructions', () => {
		const s = (standalone: boolean, hasPrompt: boolean, platform: 'ios' | 'android' | 'other') =>
			installState({ standalone, hasPrompt, platform });
		expect(s(true, false, 'ios')).toBe('installed');
		expect(s(false, true, 'android')).toBe('prompt');
		expect(s(false, false, 'ios')).toBe('ios');
		expect(s(false, false, 'android')).toBe('manual');
		expect(s(false, false, 'other')).toBe('manual');
	});

	it('uses the words for the device in the hand', () => {
		expect(installBy(ANDROID)).toBe('phone');
		// A phone that hides its name is still a phone: only a finger, and nothing to hover with.
		expect(installBy('Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0', true)).toBe('phone');
		expect(installBy('Mozilla/5.0 (Android 15; Tablet; rv:140.0) Firefox/140.0')).toBe('phone');
		expect(installBy(`${MAC} Version/18.0 Safari/605.1.15`)).toBe('mac-safari');
		expect(installBy(`${MAC} Chrome/140.0.0.0 Safari/537.36`)).toBe('computer');
		expect(installBy(`${WINDOWS} AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36`)).toBe(
			'computer'
		);
	});

	it('only offers notifications where they can work', () => {
		const base = { apis: true, permission: 'default' as const, standalone: false };
		expect(pushSupport({ ...base, platform: 'ios' })).toBe('needs-install');
		expect(pushSupport({ ...base, platform: 'ios', standalone: true })).toBe('ok');
		expect(pushSupport({ ...base, platform: 'android' })).toBe('ok');
		expect(pushSupport({ ...base, platform: 'other', apis: false })).toBe('unsupported');
		expect(pushSupport({ ...base, platform: 'android', permission: 'denied' })).toBe('blocked');
	});
});

describe('the manifest and the offline page', () => {
	const read = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
	const css = read('src/app.css');
	/** The first (light) and the dark value of a token. */
	const token = (name: string, dark = false) => {
		const all = [...css.matchAll(new RegExp(`\\n\\s*--${name}:\\s*(#[0-9a-f]{6})`, 'g'))];
		return (dark ? all[1] : all[0])[1];
	};
	const manifest = JSON.parse(read('static/manifest.webmanifest'));
	const html = read('src/app.html');

	it('installs full screen to the signed-in home, with three shortcuts', () => {
		expect(manifest.display).toBe('standalone');
		expect(manifest.start_url).toBe('/my');
		expect(manifest.name).toBeTruthy();
		expect(manifest.short_name.length).toBeLessThanOrEqual(12);
		expect(manifest.shortcuts.map((s: { url: string }) => s.url)).toEqual([
			'/my',
			'/my/schedule/next',
			'/my/schedule/next?tab=order'
		]);
		const sizes = manifest.icons.map(
			(i: { sizes: string; purpose: string }) => `${i.sizes} ${i.purpose}`
		);
		expect(sizes).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
		for (const icon of manifest.icons) {
			const png = readFileSync(`static${icon.src}`);
			expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
		}
	});

	it('uses the hub look chrome (the installed app opens on /my), in the manifest and the page head', () => {
		expect(manifest.theme_color).toBe(BAR.app.light);
		// The splash stays the dark launch screen (app.html).
		expect(manifest.background_color).toBe('#111318');
		expect(html).toContain(`content="${BAR.app.light}" media="(prefers-color-scheme: light)"`);
		expect(html).toContain(`content="${BAR.app.dark}" media="(prefers-color-scheme: dark)"`);
		expect(css).toContain(`--page: ${BAR.app.light};`);
		expect(css).toContain(`--page: ${BAR.app.dark};`);
	});

	it('draws the offline page from the same tokens in both themes, with no outside files', () => {
		const page = read('static/offline.html');
		for (const name of ['bg', 'sf', 'ink', 'ink2', 'acc', 'ln'])
			for (const dark of [false, true]) expect(page).toContain(`--${name}: ${token(name, dark)}`);
		expect(page).not.toMatch(/https?:\/\//);
		expect(page).toContain(":root[data-theme='dark']");
	});
});
