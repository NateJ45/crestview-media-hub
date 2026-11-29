// Alignment check (docs/DESIGN.md "Alignment and rhythm"). Against a running LOCAL server:
//
//   npm run ui:align -- --url http://127.0.0.1:4391 --coord <cookie> --volunteer <cookie> [--only /admin/report]
//
// (the cookies are what `npm run dev:session` prints). On the main signed-in pages at 1280 and
// 375 it asserts that
//   1. in every list, each repeated trailing element (job cell, chevron, level chip, anything
//      marked data-align) starts on one vertical line, within 1px, and
//   2. cards that sit side by side in a dashboard grid share their top, height and header height.
// A list laid out in several columns is compared column by column. Playwright is not a
// dependency of the app: it is taken from the project if installed, else the global install.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

function playwright() {
	try {
		return createRequire(import.meta.url)('playwright');
	} catch {
		const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
		return createRequire(join(root, 'x.js'))('playwright');
	}
}

const arg = (name) => {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 ? process.argv[i + 1] : undefined;
};
const base = (arg('url') ?? '').replace(/\/$/, '');
const cookies = { volunteer: arg('volunteer'), coord: arg('coord') };
// --only /admin/report,/my: just the routes that start with one of these (a quick re-check).
const only = (arg('only') ?? '').split(',').filter(Boolean);
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base) || !cookies.coord) {
	console.error('usage: npm run ui:align -- --url http://127.0.0.1:PORT --coord C [--volunteer C]');
	process.exit(64);
}

const ROUTES = {
	volunteer: [
		'/my',
		'/my/for-you',
		'/my/news',
		'/my/shoots',
		'/my/details',
		'/my/settings',
		'/my/team',
		'/my/gear',
		'/my/this-sunday',
		'/my/this-sunday/order',
		'/my/learn',
		'/my/learn/progress',
		'/wiki/library',
		'/wiki/library/record',
		'/my/learn/practice',
		'/my/learn/practice/signal-path',
		'/my/learn/practice/on-cue',
		'/my/learn/practice/frame-it',
		'/my/learn/practice/find-the-fault',
		'/my/learn/practice/which-first',
		'/my/recap/2026-11-22',
		'/my/swap',
		'/my/availability',
		'/search?q=microphone'
	],
	coord: [
		'/my/for-you',
		'/worship',
		'/admin',
		'/admin/schedule',
		'/admin/people',
		'/admin/people/Pat',
		'/admin/roster',
		'/admin/enquiries',
		'/admin/training',
		'/admin/news',
		'/admin/setup',
		'/admin/logs',
		'/admin/report',
		'/admin/health',
		'/admin/faults',
		'/admin/gear',
		'/admin/meetings',
		'/admin/feedback',
		'/admin/wiki/library',
		'/admin/wiki/library/add',
		'/admin/live',
		'/admin/recap',
		'/admin/draft',
		'/admin/staff',
		'/admin/search',
		'/admin/people/under-18',
		'/admin/emails'
	]
};
const TRAILING = ['.jc', '.chev', '.go', '.lv', '.jobs', '[data-align]'];

function measure(selectors) {
	const out = [];
	const seen = (el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
	// 1. Trailing columns inside lists.
	for (const list of document.querySelectorAll('main ul, main ol')) {
		const items = [...list.children].filter((li) => li.tagName === 'LI' && seen(li));
		if (items.length < 2) continue;
		for (const sel of selectors) {
			const columns = new Map();
			for (const li of items) {
				const el = [...li.querySelectorAll(sel)].find(
					(e) => seen(e) && e.closest('ul, ol') === list && !e.closest('thead')
				);
				if (!el) continue;
				const box = li.getBoundingClientRect();
				const key = `${Math.round(box.left)}:${Math.round(box.width)}`;
				if (!columns.has(key)) columns.set(key, []);
				columns.get(key).push(el.getBoundingClientRect().left);
			}
			for (const xs of columns.values()) {
				const spread = Math.max(...xs) - Math.min(...xs);
				if (xs.length > 1 && spread > 1) {
					const where = list.closest('[aria-labelledby], section, article')?.textContent;
					out.push(
						`${sel} in "${(where ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}": ` +
							`left edges differ by ${Math.round(spread)}px (${xs.length} rows)`
					);
				}
			}
		}
	}
	// 2. Cards side by side in a grid.
	for (const grid of document.querySelectorAll('.dash, .board')) {
		const cards = [...grid.children].filter((c) => c.matches('.card, .kpis') && seen(c));
		const boxes = cards.map((c) => ({
			r: c.getBoundingClientRect(),
			head: c.querySelector(':scope > .ch')?.getBoundingClientRect().height,
			name: (c.querySelector('h2, h3')?.textContent ?? c.className).trim().slice(0, 30)
		}));
		for (let i = 0; i < boxes.length; i++) {
			for (let j = i + 1; j < boxes.length; j++) {
				const [a, b] = [boxes[i], boxes[j]];
				const beside = Math.abs(a.r.left - b.r.left) > 8 && Math.abs(a.r.top - b.r.top) < 24;
				if (!beside) continue;
				const pair = `"${a.name}" and "${b.name}"`;
				if (Math.abs(a.r.top - b.r.top) > 1) out.push(`${pair}: tops differ`);
				if (Math.abs(a.r.height - b.r.height) > 1)
					out.push(`${pair}: heights ${Math.round(a.r.height)} and ${Math.round(b.r.height)}`);
				if (a.head && b.head && Math.abs(a.head - b.head) > 1)
					out.push(`${pair}: header heights ${Math.round(a.head)} and ${Math.round(b.head)}`);
			}
		}
	}
	return [...new Set(out)];
}

const { chromium } = playwright();
const browser = await chromium.launch();
let checked = 0;
let failed = 0;
for (const width of [1280, 375]) {
	for (const [role, routes] of Object.entries(ROUTES)) {
		if (!cookies[role]) continue;
		const ctx = await browser.newContext({
			viewport: { width, height: 900 },
			reducedMotion: 'reduce'
		});
		await ctx.addCookies([{ name: 'better-auth.session_token', value: cookies[role], url: base }]);
		const page = await ctx.newPage();
		for (const route of routes) {
			if (only.length && !only.some((o) => route.startsWith(o))) continue;
			const res = await page.goto(base + route, { waitUntil: 'networkidle' });
			if (!res || res.status() >= 400) {
				console.log(`${width} ${role} ${route}: status ${res?.status()}, skipped`);
				continue;
			}
			await page.evaluate(() => document.fonts.ready);
			checked++;
			for (const problem of await page.evaluate(measure, TRAILING)) {
				failed++;
				console.log(`${width} ${role} ${route}: ${problem}`);
			}
		}
		await ctx.close();
	}
}
await browser.close();
console.log(`ui:align: ${checked} pages checked, ${failed} problems`);
process.exit(failed ? 1 : 0);
