// Renders the share image and the home-screen icons from the Crestview logo.
//   node scripts/render-brand-assets.mjs
// Needs Playwright with Chromium installed (not a dependency of this repo). If it does
// not resolve from here, set PLAYWRIGHT_FROM to a package.json in a project that has it.
// Writes static/og-image.png, static/apple-touch-icon.png and static/icons/*.png.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const NAVY = '#032868'; // --chrome in src/app.css
const SKY = '#1A95D3'; // the logo's blue

let chromium;
try {
	// PLAYWRIGHT_FROM: path to any package.json beside a node_modules that has playwright.
	const require = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url);
	({ chromium } = require('playwright'));
} catch {
	console.error('Playwright is not installed here; see the note at the top of this file.');
	process.exit(1);
}

const logo = await readFile(join(root, 'src/lib/assets/crestview-logo-ondark.svg'), 'utf8');
// The round mark is the last five paths (Vector_28 to Vector_32), 54 x 52 in the logo's space.
const mark = [...logo.matchAll(/<path id="Vector_(?:28|29|30|31|32)"[^>]*\/>/g)]
	.map((m) => m[0])
	.join('');
if (!mark) throw new Error('Could not find the logo mark paths.');

/** A square icon: navy, the mark centred and `fill` of the width wide. */
const iconHtml = (size, fill) => {
	const w = size * fill;
	return `<body style="margin:0;background:${NAVY}"><svg width="${size}" height="${size}" viewBox="-0 -0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg"><svg x="${(size - w) / 2}" y="${(size - w * (52 / 54)) / 2}" width="${w}" height="${w * (52 / 54)}" viewBox="0 0 54 52" fill="none">${mark}</svg></svg></body>`;
};

const ogHtml = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500&family=Newsreader:opsz,wght@6..72,600&display=swap" rel="stylesheet">
<style>
html,body{margin:0}
body{width:1200px;height:630px;background:${NAVY};position:relative;overflow:hidden;font-family:Figtree,sans-serif;color:#fff}
.logo{position:absolute;left:80px;top:72px;width:420px}
.logo svg{width:420px;height:auto;display:block}
.rule{position:absolute;left:80px;top:372px;width:96px;height:6px;background:${SKY}}
h1{position:absolute;left:80px;top:400px;margin:0;font:600 90px/1.05 Newsreader,Georgia,serif;letter-spacing:-0.5px}
p{position:absolute;left:84px;top:528px;margin:0;font:400 38px/1.3 Figtree,sans-serif;color:#cfe0f5}
</style></head><body>
<div class="logo">${logo.replace(/ width="220" height="53"/, '')}</div>
<div class="rule"></div>
<h1>Crestview Media Team</h1>
<p>The sound, the screens and the live stream</p>
</body></html>`;

const browser = await chromium.launch({ args: ['--disable-gpu'] });
const shot = async (html, w, h, out) => {
	const page = await browser.newPage({ viewport: { width: w, height: h } });
	await page.setContent(html, { waitUntil: 'networkidle' });
	await page.evaluate(() => document.fonts.ready);
	const buf = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: w, height: h } });
	await page.close();
	await mkdir(dirname(out), { recursive: true });
	await writeFile(out, buf);
	console.log(`${out.replace(root, '.')}  ${Math.round(buf.length / 1024)} KB`);
};

await shot(ogHtml, 1200, 630, join(root, 'static/og-image.png'));
await shot(iconHtml(192, 0.66), 192, 192, join(root, 'static/icons/icon-192.png'));
await shot(iconHtml(512, 0.66), 512, 512, join(root, 'static/icons/icon-512.png'));
// Maskable: keep the mark inside the central 80% safe circle, so a circular mask never clips it.
await shot(iconHtml(512, 0.5), 512, 512, join(root, 'static/icons/icon-maskable-512.png'));
await shot(iconHtml(180, 0.66), 180, 180, join(root, 'static/apple-touch-icon.png'));
await browser.close();
