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
		const paths = /\/\^\\\/\(([a-z|]+)\)\(\\\/\|\$\)\/\.test\(location\.pathname\)/.exec(html)?.[1];
		expect(paths?.split('|')).toEqual(['my', 'admin', 'worship', 'wiki', 'search']);
	});

	it('always lets go: a timer for a stuck load, a timer behind the animation, a catch', () => {
		expect(html).toContain('setTimeout(done, 8000)');
		expect(html).toContain('setTimeout(end, 900)');
		expect(html).toMatch(/catch \(e\) \{\s*var stuck = document\.getElementById\('launch'\)/);
	});

	it('is the same field as the phone splash, so nothing flashes', () => {
		expect(manifest.background_color).toBe('#111318');
		expect(html).toMatch(/html\.launch #launch \{[^}]*background: #111318;/);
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
		expect(files.length).toBe(12);
		for (const f of files) {
			expect(existsSync('static' + f), f).toBe(true);
			expect(statSync('static' + f).size).toBeLessThan(60_000);
		}
	});
});
