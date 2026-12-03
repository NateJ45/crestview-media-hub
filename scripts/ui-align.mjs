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

// PW_TRACE_DIR=<folder>: keep a Playwright trace per browser context there (CI uploads it on failure).
const traceDir = process.env.PW_TRACE_DIR;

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
		'/my/learn/desk',
		'/my/learn/desk?mode=try',
		'/my/learn/desk?mode=check',
		'/my/learn/slides',
		'/my/learn/slides?mode=try',
		'/my/learn/slides?mode=check',
		'/my/learn/stream',
		'/my/learn/stream?mode=try',
		'/my/learn/stream?mode=check',
		'/my/learn/practice/screens-on-cue',
		'/my/learn/practice/stream-check',
		'/my/recap/2026-11-22',
		'/my/swap',
		'/my/availability',
		'/search?q=microphone'
	],
	coord: [
		'/my/for-you',
		'/my/this-sunday',
		'/my/this-sunday/order',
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
	// 3. A strip fixed or sticky to the bottom (data-strip) never covers a tile's label bar
	// (data-bar), at the top, the middle and the end of the page.
	const strips = [...document.querySelectorAll('[data-strip]')].filter(seen);
	if (strips.length) {
		const start = window.scrollY;
		const max = document.documentElement.scrollHeight - window.innerHeight;
		for (const at of [0, max / 2, max]) {
			window.scrollTo(0, at);
			for (const strip of strips) {
				const s = strip.getBoundingClientRect();
				for (const bar of document.querySelectorAll('[data-bar]')) {
					const b = bar.getBoundingClientRect();
					const x = b.left + b.width / 2;
					const y = b.top + b.height / 2;
					if (y < s.top || y > s.bottom || x < s.left || x > s.right) continue;
					// A bar scrolled out of a scroller above the strip is clipped, not covered.
					let clipped = false;
					for (let el = bar.parentElement; el && el !== document.body; el = el.parentElement) {
						if (getComputedStyle(el).overflowY === 'visible') continue;
						const c = el.getBoundingClientRect();
						if (!c.width && !c.height) continue; // display: contents
						if (y < c.top || y > c.bottom || x < c.left || x > c.right) clipped = true;
					}
					if (clipped) continue;
					const top = document.elementFromPoint(x, y);
					if (top && strip.contains(top)) {
						out.push(`control strip covers the label bar "${bar.textContent.trim().slice(0, 24)}"`);
						break;
					}
				}
			}
		}
		window.scrollTo(0, start);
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
		if (traceDir) await ctx.tracing.start({ screenshots: true, snapshots: true });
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
		if (traceDir) await ctx.tracing.stop({ path: join(traceDir, `ui-align-${width}-${role}.zip`) });
		await ctx.close();
	}
}
await browser.close();
console.log(`ui:align: ${checked} pages checked, ${failed} problems`);
process.exit(failed ? 1 : 0);
