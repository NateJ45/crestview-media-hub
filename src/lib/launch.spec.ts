// The launch screen in src/app.html (DESIGN.md "Launch screen"): it only shows on a cold start
// of the installed app, always lets go, matches the phone's own splash, and names nobody.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync('src/app.html', 'utf8');
const manifest = JSON.parse(readFileSync('static/manifest.webmanifest', 'utf8'));

describe('launch screen', () => {
	it('is hidden unless the head script asks for it', () => {
		expect(html).toMatch(/#launch\s*\{\s*display:\s*none;/);
		expect(html).toContain('html.launch #launch');
		expect(html).toContain("sessionStorage.getItem('hub-launched')");
		expect(html).toContain('(display-mode: standalone)');
	});

	it('only on signed-in pages, never the public ones', () => {
		const paths = /\/\^\\\/\(([a-z|-]+)\)\(\\\/\|\$\)\/\.test\(location\.pathname\)/.exec(
			html
		)?.[1];
		expect(paths?.split('|')).toEqual(['my', 'admin', 'worship-team', 'wiki', 'search']);
	});

	it('always lets go: a timer for a stuck load, a timer behind the animation, a catch', () => {
		expect(html).toContain('setTimeout(done, 8000)');
		expect(html).toContain('setTimeout(end, 900)');
		expect(html).toMatch(/catch \(e\) \{\s*var stuck = document\.getElementById\('launch'\)/);
	});

	it("follows the theme: the app look's own page colour, light and dark", () => {
		const css = readFileSync('src/app.css', 'utf8');
		const light = /:root\[data-look='app'\] \{[^}]*?--bg: (#[0-9a-f]{6});/.exec(css)?.[1];
		const dark = /:root\[data-look='app'\]\[data-theme='dark'\] \{[^}]*?--bg: (#[0-9a-f]{6});/.exec(
			css
		)?.[1];
		expect(light).toBeTruthy();
		expect(dark).toBeTruthy();
		expect(html).toMatch(new RegExp(`html\\.launch #launch \\{[^}]*--ln-field: ${light};`));
		expect(html).toMatch(
			new RegExp(`html\\.launch\\[data-theme='dark'\\] #launch \\{\\s*--ln-field: ${dark};`)
		);
		// the device's own dark setting, unless the person chose light
		expect(html).toMatch(
			new RegExp(
				`prefers-color-scheme: dark\\) \\{\\s*html\\.launch:not\\(\\[data-theme='light'\\]\\) #launch \\{\\s*--ln-field: ${dark};`
			)
		);
		const script = readFileSync('scripts/render-startup-images.mjs', 'utf8');
		expect(script).toContain(`light: '${light}'`);
		expect(script).toContain(`dark: '${dark}'`);
	});

	it('comes up from the one colour Android draws its splash in', () => {
		expect(html).toMatch(
			new RegExp(
				`@keyframes ln-rise \\{\\s*from \\{\\s*background-color: ${manifest.background_color};`
			)
		);
		expect(html).toContain("if (navigator.standalone === undefined) c.add('launch-rise')");
	});

	it('stands still for reduced motion', () => {
		expect(html).toMatch(/html\.calm \.ln-echo,\s*html\.calm \.ln-arc \{\s*animation: none;/);
		expect(html).toContain("root.classList.contains('calm')");
	});

	it('is decoration: hidden from assistive tech, the clock line its only words', () => {
		expect(html).toContain('<div id="launch" aria-hidden="true">');
		expect(html).toContain('<p class="ln-day"></p>');
	});

	it('has a hand-off target in both frames', () => {
		for (const f of ['src/lib/components/TopRail.svelte', 'src/lib/components/Sidebar.svelte'])
			expect(readFileSync(f, 'utf8')).toContain('data-launch-target');
	});

	it('every iPhone startup picture exists and stays small', () => {
		const files = [...html.matchAll(/rel="apple-touch-startup-image"\s+href="([^"]+)"/g)].map(
			(m) => m[1]
		);
		expect(files.length).toBe(24);
		expect(files.filter((f) => f.endsWith('-dark.png')).length).toBe(12);
		// the asset server answers an "@" in a path with a redirect
		expect(files.some((f) => f.includes('@'))).toBe(false);
		for (const f of files) {
			expect(existsSync('static' + f), f).toBe(true);
			expect(statSync('static' + f).size).toBeLessThan(60_000);
		}
	});
});
