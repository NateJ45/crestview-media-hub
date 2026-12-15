// Draws the email icons: each hub icon (src/lib/components/Icon.svelte) on a rounded badge, saved
// as a PNG at twice its size in static/email/. Email clients (Gmail, Outlook) cannot show SVG, so
// emails use these instead. Job badges use the job colours from src/app.css (light theme); the
// link badges are navy on pale blue. Run again after changing an icon or a job colour:
//   node scripts/email-icons.mjs <path to a node_modules that has playwright>
// It uses the installed Chrome (channel "chrome"), so no browser download is needed. It also
// draws the email logo (media-team-logo.png) on a clear background: see the end of the file.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(
	path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')),
	'..'
);
const pwFrom = process.argv[2] || root;
const { chromium } = createRequire(path.join(pwFrom, 'node_modules', 'x.js'))('playwright');

const svelte = readFileSync(path.join(root, 'src/lib/components/Icon.svelte'), 'utf8');
const extra = readFileSync(path.join(root, 'src/lib/icon-paths.ts'), 'utf8');
const css = readFileSync(path.join(root, 'src/app.css'), 'utf8');

/** The SVG inner markup for an icon name. */
function inner(name) {
	const m = svelte.match(new RegExp(`\\{:else if name === '${name}'\\}([\\s\\S]*?)\\{:else`));
	if (m) return m[1].replace(/\s+/g, ' ').trim();
	const e = extra.match(new RegExp(`['"]?${name}['"]?:\\s*\\[([\\s\\S]*?)\\]`));
	if (e) return [...e[1].matchAll(/'([^']+)'/g)].map((x) => `<path d="${x[1]}"/>`).join('');
	throw new Error('no icon ' + name);
}
const colour = (v) => css.match(new RegExp(`--${v}:\\s*(#[0-9a-fA-F]{6})`))[1];

// [file name, icon, background, foreground]
const JOBS = [
	['job-sound', 'mic', colour('sound')],
	['job-pp', 'slides', colour('pp')],
	['job-stream', 'live', colour('stream')],
	['job-cam', 'video', colour('cam')],
	['job-photo', 'camera', colour('photo')],
	['job-video', 'video', colour('video')]
].map(([f, i, bg]) => [f, i, bg, '#FFFFFF']);
// Every palette colour with every job icon (job-<hue>-<icon>.png), for a first job a leader gave
// another colour or icon (email-kit.ts jobBadge). The six above stay: sent emails still point at them.
const HUES = ['sound', 'pp', 'stream', 'cam', 'photo', 'video'];
const ICONS = ['mic', 'slides', 'live', 'camera', 'image', 'video', 'sliders', 'music'];
const LOOKS = HUES.flatMap((h) => ICONS.map((i) => [`job-${h}-${i}`, i, colour(h), '#FFFFFF']));
const LINKS = [
	'calendar',
	'list',
	'book',
	'clock',
	'heart',
	'check',
	'user',
	'chart',
	'home',
	'mail',
	'team',
	'help'
].map((i) => [`link-${i}`, i, '#EBF8FE', '#274755']);

const badge = ([file, icon, bg, fg]) =>
	`<div id="${file}" style="width:40px;height:40px;border-radius:11px;background:${bg};display:flex;align-items:center;justify-content:center">` +
	`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner(icon)}</svg></div>`;

const all = [...JOBS, ...LOOKS, ...LINKS];
const html = `<body style="margin:0;background:transparent;display:flex;flex-wrap:wrap;gap:8px">${all.map(badge).join('')}</body>`;
const out = path.join(root, 'static', 'email');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ deviceScaleFactor: 2 });
await page.setContent(html);
for (const [file] of all) {
	writeFileSync(
		path.join(out, `${file}.png`),
		await page.locator(`#${file}`).screenshot({ omitBackground: true })
	);
}

// The Media Team logo for the email header, on a CLEAR background (2026-12-03): Gmail's dark mode
// darkens the email but never a picture, so a white-backed logo showed as a white box. The mark and
// "CRESTVIEW" keep the brand blue; "MEDIA TEAM" (currentColor in the SVG) gets one slate that reads
// on white (3.8:1) and on Gmail's dark greys (4.2:1 or more). 560px wide, shown at 180px.
const LOGO_WORDS = '#6B8794';
const logoSvg = readFileSync(path.join(root, 'src/lib/assets/media-team-logo-mark.svg'), 'utf8');
await page.setContent(
	`<body style="margin:0;background:transparent"><div id="logo" style="display:inline-block;width:280px;color:${LOGO_WORDS};line-height:0">${logoSvg.replace('<svg', '<svg style="width:280px;height:auto;display:block"')}</div></body>`
);
writeFileSync(
	path.join(out, 'media-team-logo.png'),
	await page.locator('#logo').screenshot({ omitBackground: true })
);
await browser.close();
console.log(`wrote ${all.length} icons and the logo to static/email/`);
