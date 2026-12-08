// Screenshots of every hub email (docs/REFERENCE.md "Hub mail"): light and dark,
// at desktop (600px email in a 680px window) and phone (375px) width, from the dev-only gallery.
//   npm run dev   (then, in another terminal)
//   node scripts/email-shots.mjs --url http://localhost:5173 --out <folder>
// The folder must be outside the repo (screenshots are review material, not source).
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const arg = (name, fallback) => {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 ? process.argv[i + 1] : fallback;
};
function playwright() {
	try {
		return createRequire(import.meta.url)('playwright');
	} catch {
		const g = execSync('npm root -g', { encoding: 'utf8' }).trim();
		return createRequire(path.join(g, 'x.js'))('playwright');
	}
}
const { chromium } = playwright();
const base = arg('url', 'http://localhost:5173').replace(/\/$/, '');
const out = arg('out');
if (!out) throw new Error('--out <folder> is needed');
mkdirSync(out, { recursive: true });
const kinds = arg(
	'kinds',
	'sign-in,sign-in-child,enquiry,friday,wednesday,monthly,shoot-week,creative-alert'
).split(',');

const browser = await chromium.launch({ channel: 'chrome' });
for (const scheme of ['light', 'dark'])
	for (const [label, width] of [
		['desktop', 680],
		['phone', 375]
	]) {
		const page = await browser.newPage({
			viewport: { width, height: 900 },
			deviceScaleFactor: label === 'phone' ? 2 : 1,
			colorScheme: scheme
		});
		for (const kind of kinds) {
			await page.goto(`${base}/dev/emails/${kind}`, { waitUntil: 'networkidle' });
			const wide = await page.evaluate(
				() => document.documentElement.scrollWidth > window.innerWidth
			);
			if (wide) console.warn(`${kind} ${label}: scrolls sideways`);
			await page.screenshot({
				path: path.join(out, `${kind}-${label}-${scheme}.png`),
				fullPage: true
			});
		}
		await page.close();
	}
await browser.close();
console.log(`wrote ${kinds.length * 4} screenshots to ${out}`);
