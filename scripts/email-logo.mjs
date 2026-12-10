// Draws the email header logo (2026-12-08, docs/DESIGN.md "Emails"): the Media Team logo for a dark
// band, saved as static/email/media-worship-logo-ondark.png at three times its 176px email width, on a
// clear background. The cross mark keeps the sky blue, "CRESTVIEW" is white and "MEDIA · WORSHIP" a pale
// blue, so it reads on the navy band in light mode, dark mode and Gmail's inverted view (Gmail never
// recolours a picture). Each new logo gets a new file name, since mail apps cache a picture by its
// address; the older files (media-team-logo.png, media-team-logo-ondark.png) stay for emails sent.
//   node scripts/email-logo.mjs
// It uses the installed Chrome (channel "chrome") and a global or local playwright.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function playwright() {
	try {
		return createRequire(import.meta.url)('playwright');
	} catch {
		const g = execSync('npm root -g', { encoding: 'utf8' }).trim();
		return createRequire(path.join(g, 'x.js'))('playwright');
	}
}
const { chromium } = playwright();

const MARK = '#2BA3D6';
const WORD = '#FFFFFF';
const TEAM = '#B9D7E6';
const WIDTH = 176;

const svg = readFileSync(path.join(root, 'src/lib/assets/media-team-logo-ondark.svg'), 'utf8')
	.replace(/\sclass="[^"]*"/, '')
	.replace('<svg', `<svg style="width:${WIDTH}px;height:auto;display:block"`);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ deviceScaleFactor: 3 });
await page.setContent(
	`<body style="margin:0;background:transparent"><div id="logo" style="display:inline-block;line-height:0">${svg}</div></body>`
);
// The blue paths right of the mark are the word CRESTVIEW; the white group is MEDIA · WORSHIP.
await page.evaluate(
	({ MARK, WORD, TEAM }) => {
		for (const p of document.querySelectorAll('[fill]')) {
			const f = p.getAttribute('fill')?.toUpperCase();
			if (f === '#1A95D3') p.setAttribute('fill', p.getBBox().x > 52 ? WORD : MARK);
			else if (f === 'WHITE' || f === '#FFFFFF') p.setAttribute('fill', TEAM);
		}
	},
	{ MARK, WORD, TEAM }
);
const out = path.join(root, 'static', 'email', 'media-worship-logo-ondark.png');
writeFileSync(out, await page.locator('#logo').screenshot({ omitBackground: true }));
await browser.close();
console.log(`wrote ${path.relative(root, out)}`);
