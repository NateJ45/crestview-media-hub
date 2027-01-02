// The width walk (docs/REFERENCE.md "Browser checks", docs/HUB-AUDIT-2026-12-05.md). Against a running
// LOCAL fixture server:
//
//   npm run ui:walk -- --url http://127.0.0.1:4391 --coord <cookie> --volunteer <cookie>
//                      [--only /my/chat,/admin/gear] [--widths 320,768] [--out <dir>] [--shots]
//                      [--crawl]
//
// (the cookies are what `npm run dev:session` prints). It opens the public pages signed out and
// every page in scripts/ui-routes.mjs as Sam and as Pat, and measures each at seven widths from
// 320 to 1920. The run fails (exit 1) on any of:
//   1. horizontal scroll at any width,
//   2. a 0px gutter on a `page-wrap` page (words or a control inside the wrap touching the edge
//      of `main`; pictures may bleed, and what a scroller has clipped does not count), or a
//      signed-in page whose title touches that edge,
//   3. a console error or an uncaught page error,
//   4. a listed page that does not open (status 400 or more, or a redirect somewhere else),
//   5. a page that stops answering after two letters in its own search box. The walk ends there: a
//      frozen page eats the machine's memory,
//   6. two drawn parts with one `view-transition-name`: the browser then drops the whole slide to
//      the next page, and only says so in the log of the page being left,
//   7. a press made while one page turns into the next that does nothing, with a mouse or with a
//      finger (`--only press` runs just this).
// A finding that is written up and waiting for a fix goes in scripts/ui-walk-allow.json with a
// dated reason: it is still printed, as "known", and no longer fails the run.
// --out keeps every measurement as <dir>/walk.json (read it with ui-walk-report.mjs) and, with
// --shots, a picture at 375, 768, 1280 and 1920 in <dir>/shots. --crawl is the audit's mode: it
// starts from every static +page.svelte, follows in-app links to reach record pages (two per
// dynamic route) and treats a page that does not open as "not reached", never as a failure.
// The page is loaded once at 1280 and resized, so a layout a script picks at load is judged as
// the desktop one. Playwright is not a dependency of the app: the project's copy, else the
// global install.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIGNED_IN_ROUTES } from './ui-routes.mjs';

const here = dirname(fileURLToPath(import.meta.url));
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
const flag = (name) => process.argv.includes(`--${name}`);
const base = (arg('url') ?? '').replace(/\/$/, '');
const cookies = { out: null, volunteer: arg('volunteer'), coord: arg('coord') };
const only = (arg('only') ?? '').split(',').filter(Boolean);
const out = arg('out');
const crawl = flag('crawl');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) {
	console.error(
		'usage: npm run ui:walk -- --url http://127.0.0.1:PORT [--coord C] [--volunteer C] [--only /a,/b] [--out DIR] [--shots] [--crawl]'
	);
	process.exit(64);
}

const WIDTHS = [320, 375, 768, 1024, 1280, 1440, 1920];
const widths = arg('widths') ? arg('widths').split(',').map(Number) : WIDTHS;
for (const w of widths) if (!WIDTHS.includes(w)) throw new Error(`unknown width ${w}`);
const SHOT_WIDTHS = new Set([375, 768, 1280, 1920]);
const heightFor = (w) => (w < 500 ? 740 : w < 1100 ? 1024 : w < 1500 ? 800 : 1080);
// Not /privacy: the practice data has no published one, so it answers 404 here.
const PUBLIC = ['/', '/av', '/creative', '/worship', '/watch', '/learn', '/try', '/sign-in'];

// Console noise that only a local fixture server makes; each line says why. Anything else fails.
const QUIET = [
	// No realtime sidecar runs beside `wrangler dev`, so the live and chat sockets cannot open.
	/WebSocket connection to 'wss?:\/\/[^']*' failed/
];

// Route patterns from the filesystem (only --crawl needs them).
const patterns = [];
if (crawl)
	(function scan(dir, url) {
		for (const name of readdirSync(dir)) {
			const p = join(dir, name);
			if (statSync(p).isDirectory()) scan(p, /^\(.*\)$/.test(name) ? url : `${url}/${name}`);
			else if (name === '+page.svelte') patterns.push(url || '/');
		}
	})(join(here, '../src/routes'), '');
const toRe = (p) =>
	new RegExp(
		'^' +
			p
				.split('/')
				.map((s) =>
					/^\[\.\.\./.test(s)
						? '.+'
						: /^\[\[/.test(s)
							? '[^/]*'
							: /\[/.test(s)
								? '[^/]+'
								: s.replace(/[.*+?^${}()|\\]/g, '\\$&')
				)
				.join('/') +
			'/?$'
	);
const pats = patterns
	.map((p) => ({ p, re: toRe(p), dyn: p.includes('[') }))
	.sort((a, b) => Number(a.dyn) - Number(b.dyn));
const patternOf = (path) => pats.find((x) => x.re.test(path))?.p;

function measure() {
	const vw = window.innerWidth;
	const vh = window.innerHeight;
	const doc = document.documentElement;
	const seen = (el) => {
		const r = el.getBoundingClientRect();
		if (!r.width || !r.height) return false;
		const s = getComputedStyle(el);
		return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05;
	};
	const main = document.querySelector('main') || document.body;
	const mr = main.getBoundingClientRect();
	const ms = getComputedStyle(main);
	const els = [...main.querySelectorAll('*')].filter(seen);
	// content extent inside main, and inside the page-wrap content boxes on their own
	let left = Infinity;
	let right = -Infinity;
	let offRight = 0;
	// The gutter of a page-wrap page: where its words and controls start, not where a box does
	// (a full-width band with centred words is not at the edge). Pictures may bleed.
	const edges = [];
	const textLeft = (el) => {
		let x = Infinity;
		const range = document.createRange();
		for (const n of el.childNodes) {
			if (n.nodeType !== 3 || !n.textContent.trim()) continue;
			range.selectNodeContents(n);
			for (const r of range.getClientRects()) if (r.width > 1) x = Math.min(x, r.left);
		}
		return x;
	};
	// Scrolled out of a strip, or cut by its own frame (an svg clips): nobody sees it at the edge.
	const clipped = (el, x) => {
		for (let p = el.parentElement; p && p !== main; p = p.parentElement) {
			const s = getComputedStyle(p);
			if (s.overflowX === 'visible' && !(p instanceof SVGElement)) continue;
			const c = p.getBoundingClientRect();
			if ((c.width || c.height) && x < c.left - 0.5) return true;
		}
		return false;
	};
	for (const el of els) {
		if (el.children.length && !['BUTTON', 'A', 'INPUT', 'IMG'].includes(el.tagName)) continue;
		const r = el.getBoundingClientRect();
		if (r.top > doc.scrollHeight) continue;
		left = Math.min(left, r.left);
		right = Math.max(right, r.right);
		if (r.right > vw + 1 && r.left < vw) offRight++;
		// A 1px box is a screen-reader-only label, not content anyone sees at the edge.
		if (r.width <= 2 || r.height <= 2 || el instanceof SVGElement) continue;
		if (['IMG', 'VIDEO', 'CANVAS', 'PICTURE'].includes(el.tagName)) continue;
		if (!el.closest('.page-wrap')) continue;
		const control = ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName);
		const x = control ? r.left : textLeft(el);
		if (Number.isFinite(x)) edges.push({ x, el });
	}
	edges.sort((a, b) => a.x - b.x);
	const edge = edges.find((e) => !clipped(e.el, e.x));
	const wrapLeft = edge ? edge.x : Infinity;
	const wrapEl = edge
		? `${edge.el.tagName.toLowerCase()}.${(edge.el.getAttribute('class') ?? '').split(' ')[0]} "${(edge.el.textContent ?? '').trim().slice(0, 24)}"`
		: '';
	const h1s = [...document.querySelectorAll('h1')].filter(seen);
	const h1 = h1s[0];
	const interactive = [
		...document.querySelectorAll(
			'a[href], button, input, select, textarea, [role=button], [role=tab]'
		)
	].filter(seen);
	const min = vw < 1024 ? 44 : 40;
	const small = [];
	for (const el of interactive) {
		const r = el.getBoundingClientRect();
		if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') continue;
		if (el.type === 'hidden' || el.type === 'checkbox' || el.type === 'radio') continue;
		if (r.height < min - 0.5 && r.width < 200)
			small.push(
				`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}:${Math.round(r.width)}x${Math.round(r.height)}`
			);
	}
	let tiny = 0;
	const fonts = new Set();
	const sizes = {};
	const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
	while (walker.nextNode()) {
		const t = walker.currentNode;
		if (!t.textContent.trim()) continue;
		const el = t.parentElement;
		if (!el || !seen(el)) continue;
		const s = getComputedStyle(el);
		const px = parseFloat(s.fontSize);
		if (px < 12.9) tiny++;
		sizes[Math.round(px)] = (sizes[Math.round(px)] || 0) + 1;
		fonts.add(s.fontFamily.split(',')[0].replace(/["']/g, '').trim());
	}
	const cards = [...main.querySelectorAll('.card')].filter(seen);
	const cardPad = new Set(cards.map((c) => getComputedStyle(c).paddingLeft));
	const radii = new Set();
	for (const el of els) {
		const s = getComputedStyle(el);
		if (
			s.borderTopLeftRadius !== '0px' &&
			(s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.borderTopWidth !== '0px')
		) {
			const r = el.getBoundingClientRect();
			if (r.width > 120 && r.height > 60) radii.add(s.borderTopLeftRadius);
		}
	}
	const truncated = els.filter((el) => {
		const s = getComputedStyle(el);
		return s.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1;
	}).length;
	const tablists = [...document.querySelectorAll('[role=tablist], nav.tabs, .tabs')].filter(seen);
	const tabMax = Math.max(
		0,
		...tablists.map((t) => t.querySelectorAll('[role=tab], a, button').length)
	);
	const fixedBottom = [...document.querySelectorAll('body *')].filter((el) => {
		const s = getComputedStyle(el);
		if (s.position !== 'fixed' || !seen(el)) return false;
		const r = el.getBoundingClientRect();
		return r.bottom >= vh - 2 && r.height < 200 && r.width > vw * 0.5;
	}).length;
	// A name counts from any part with a box, hidden or not: the browser pictures those too.
	const vtNames = new Map();
	for (const el of document.querySelectorAll('*')) {
		const name = getComputedStyle(el).viewTransitionName;
		if (!name || name === 'none' || name === 'auto' || !el.getClientRects().length) continue;
		vtNames.set(name, (vtNames.get(name) ?? 0) + 1);
	}
	return {
		vtTwice: [...vtNames].filter(([, n]) => n > 1).map(([name]) => name),
		hscroll: doc.scrollWidth > vw + 1 ? doc.scrollWidth - vw : 0,
		offRight,
		pages: +(doc.scrollHeight / vh).toFixed(2),
		mainW: Math.round(mr.width),
		mainPadL: ms.paddingLeft,
		gutL: Number.isFinite(left) ? Math.round(left - mr.left) : null,
		gutR: Number.isFinite(right) ? Math.round(mr.right - right) : null,
		wrapGutL: Number.isFinite(wrapLeft) ? Math.round(wrapLeft - mr.left) : null,
		wrapEl,
		used: Number.isFinite(left) && mr.width ? +((right - left) / mr.width).toFixed(2) : null,
		h1n: h1s.length,
		h1size: h1 ? getComputedStyle(h1).fontSize : null,
		h1left: h1 ? Math.round(h1.getBoundingClientRect().left - mr.left) : null,
		h1top: h1 ? Math.round(h1.getBoundingClientRect().top + window.scrollY) : null,
		ph: !!document.querySelector('.ph'),
		cards: cards.length,
		cardPad: [...cardPad],
		radii: [...radii],
		small: small.length,
		smallEx: [...new Set(small)].slice(0, 4),
		tiny,
		fonts: [...fonts],
		sizes,
		truncated,
		tablists: tablists.length,
		tabMax,
		fixedBottom,
		empty: document.querySelectorAll('.empty, .plain').length,
		words: (main.innerText || '').trim().split(/\s+/).length
	};
}

const slug = (s) =>
	s
		.replace(/[^a-z0-9]+/gi, '_')
		.replace(/^_|_$/g, '')
		.slice(0, 90) || 'home';
if (out) mkdirSync(join(out, 'shots'), { recursive: true });
const save = (rows) => out && writeFileSync(join(out, 'walk.json'), JSON.stringify(rows));

const { chromium } = playwright();
const browser = await chromium.launch();
const prevFile = out ? join(out, 'walk.json') : '';
// RESUME=1 with --out carries on from a saved walk.json (a long --crawl that was stopped).
const rows =
	process.env.RESUME && prevFile && existsSync(prevFile)
		? JSON.parse(readFileSync(prevFile, 'utf8')).filter((r) => r.w || r.status)
		: [];
const prevDone = new Set(rows.map((r) => r.role + ' ' + r.path));
const routesSeen = {};
// Known findings (scripts/ui-walk-allow.json): [{ route, who?, finding, reason }]. `route` is
// exact, `finding` a substring of the problem's words, `reason` required and dated. A match is
// still printed, as "known", and does not fail the run; an entry that matched nothing is printed
// too, so it gets removed once the page is fixed. Never list a finding to hide it: the reason
// says where it is written up.
const allow = crawl ? [] : JSON.parse(readFileSync(join(here, 'ui-walk-allow.json'), 'utf8'));
for (const a of allow)
	if (!a.route || !a.finding || !a.reason)
		throw new Error('every ui-walk-allow entry needs route, finding and reason');
const PUBLIC_FIRST = new Set(['/watch', '/learn', '/creative']);
const problems = [];
const known = [];
const fail = (w, role, path, what) => {
	const line = `${w} ${role} ${path}: ${what}`;
	const hit = allow.find(
		(a) => a.route === path && (!a.who || a.who === role) && what.includes(a.finding)
	);
	if (hit) {
		hit.used = true;
		known.push(line);
		console.log(`known: ${line}`);
		return;
	}
	problems.push(line);
	console.log(line);
};
let checked = 0;

/** Types two letters in the page's own search box: false when the page no longer answers. */
async function survivesTyping(page) {
	const box = page.locator('main input[type="search"]:visible').first();
	if (!(await box.count())) return true;
	if (
		!(await box.focus({ timeout: 2000 }).then(
			() => true,
			() => false
		))
	)
		return true;
	const answers = page.keyboard
		.type('gu')
		.then(() => page.waitForTimeout(300))
		.then(() => page.evaluate(() => true))
		.catch(() => false);
	return Promise.race([answers, new Promise((r) => setTimeout(r, 6000, false))]);
}

const people = [['out', PUBLIC], ...Object.entries(SIGNED_IN_ROUTES).filter(([r]) => cookies[r])];
for (const [role, listed] of people) {
	const ctx = await browser.newContext({
		viewport: { width: 1280, height: 800 },
		reducedMotion: 'reduce'
	});
	if (cookies[role])
		await ctx.addCookies([{ name: 'better-auth.session_token', value: cookies[role], url: base }]);
	if (traceDir) await ctx.tracing.start({ screenshots: true, snapshots: true });
	const page = await ctx.newPage();
	let errors = [];
	const note = (text) =>
		QUIET.some((re) => re.test(text)) || errors.push(text.split(/\r?\n/)[0].slice(0, 200));
	page.on('console', (m) => m.type() === 'error' && note(m.text()));
	page.on('pageerror', (e) => note('PAGEERROR ' + String(e)));
	const queue = crawl ? pats.filter((x) => !x.dyn).map((x) => x.p) : [...listed];
	const done = new Set();
	const patDone = {};
	while (queue.length) {
		const path = queue.shift();
		if (done.has(path)) continue;
		done.add(path);
		if (only.length && !only.some((o) => path.startsWith(o))) continue;
		const pat = crawl ? patternOf(path.split('?')[0]) : path;
		if (crawl) {
			if (!pat) continue;
			if (prevDone.has(role + ' ' + path)) {
				patDone[pat] = (patDone[pat] || 0) + 1;
				(routesSeen[pat] = routesSeen[pat] || []).push(role);
				continue;
			}
			// at most two URLs per dynamic pattern, one per static
			if ((patDone[pat] || 0) >= (pat.includes('[') ? 2 : 1)) continue;
			if (/^\/(api|go|cal|g|gs|tours|sign-out)\b/.test(path) || /sign-out|delete|\.ics/.test(path))
				continue;
		}
		errors = [];
		let res;
		try {
			await page.setViewportSize({ width: 1280, height: 800 });
			res = await page.goto(base + path, { waitUntil: 'load', timeout: 40000 });
		} catch (e) {
			rows.push({ role, path, pat, fail: String(e).slice(0, 80) });
			if (!crawl) fail('-', role, path, `did not load (${String(e).slice(0, 80)})`);
			continue;
		}
		const status = res?.status() ?? 0;
		const final = new URL(page.url()).pathname;
		const moved = crawl ? patternOf(final) !== pat : final !== path.split('?')[0];
		if (status >= 400 || moved) {
			rows.push({ role, path, pat, status, redirected: moved ? final : undefined });
			if (!crawl) fail('-', role, path, moved ? `redirected to ${final}` : `status ${status}`);
			continue;
		}
		patDone[pat] = (patDone[pat] || 0) + 1;
		(routesSeen[pat] = routesSeen[pat] || []).push(role);
		await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
		await page.evaluate(() => document.fonts.ready);
		// Entrances may only add to what is readable (PUBLIC-LIFT-PLAN step 8, motion-safety.ts): a few
		// seconds after load nothing on a public page's first screen may still be held back. Seen
		// 2026-12-11: the h1 line at translateY(140px) and the stage at opacity 0 on /watch and /learn.
		if (!crawl && PUBLIC_FIRST.has(path)) {
			await page.waitForTimeout(3300);
			const held = await page.evaluate(() => {
				const vh = window.innerHeight;
				const bad = [];
				const h1 = document.querySelector('h1');
				if (h1) {
					for (const n of [h1, ...h1.querySelectorAll('*')]) {
						const s = getComputedStyle(n);
						if (Number(s.opacity) < 0.95) bad.push('the h1 is at opacity ' + s.opacity);
						if (s.transform !== 'none' && !/^matrix\(1, 0, 0, 1, 0, 0\)$/.test(s.transform))
							bad.push('the h1 is moved (' + s.transform + ')');
					}
				}
				for (const sec of document.querySelectorAll('.page-wrap section')) {
					const r = sec.getBoundingClientRect();
					if (r.top > vh * 0.9 || r.bottom < 0 || r.height < 40) continue;
					if (Number(getComputedStyle(sec).opacity) < 0.95)
						bad.push('a first-screen section is at opacity ' + getComputedStyle(sec).opacity);
				}
				return [...new Set(bad)].slice(0, 3);
			});
			for (const w of held) fail(1280, role, path, `held back after 3s: ${w}`);
		}
		if (crawl) {
			const links = await page.evaluate(() =>
				[...document.querySelectorAll('a[href]')]
					.map((a) => a.getAttribute('href'))
					.filter((h) => h && h.startsWith('/') && !h.startsWith('//'))
			);
			for (const l of links) {
				const clean = l.split('#')[0];
				if (clean && !done.has(clean)) queue.push(clean);
			}
		}
		checked++;
		for (const w of widths) {
			await page.setViewportSize({ width: w, height: heightFor(w) });
			await page.waitForTimeout(220);
			let m;
			try {
				m = await page.evaluate(measure);
			} catch (e) {
				m = { evalFail: String(e).slice(0, 80) };
			}
			rows.push({ role, path, pat, w, status, ...m });
			if (m.hscroll) fail(w, role, path, `horizontal scroll, ${m.hscroll}px`);
			for (const name of m.vtTwice ?? [])
				fail(w, role, path, `two parts named "${name}", so the slide to the next page is dropped`);
			if (m.wrapGutL != null && m.wrapGutL <= 0)
				fail(w, role, path, `no gutter: ${m.wrapEl} in page-wrap sits at ${m.wrapGutL}px`);
			if (role !== 'out' && m.h1left != null && m.h1left <= 0)
				fail(w, role, path, `no gutter: the page title sits at ${m.h1left}px`);
			if (out && flag('shots') && SHOT_WIDTHS.has(w)) {
				await page
					.screenshot({
						path: join(out, 'shots', `${role}__${slug(path)}__${w}.jpg`),
						type: 'jpeg',
						quality: 45,
						fullPage: false
					})
					.catch(() => {});
			}
		}
		// Team news once fed its own effect and froze on the first letter (2027-01-01).
		if (!crawl && !(await survivesTyping(page))) {
			fail('-', role, path, 'froze after two letters in its search box; the walk stops here');
			save(rows);
			await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
			process.exit(1);
		}
		// Errors from the load, from every resize and from typing belong to the page, not to one width.
		const row = rows.findLast((r) => r.role === role && r.path === path && r.w === widths[0]);
		if (row) row.errors = errors.slice(0, 3);
		for (const e of new Set(errors.slice(0, 3))) fail('-', role, path, `console error: ${e}`);
		if (checked % 10 === 0) save(rows);
	}
	if (traceDir) await ctx.tracing.stop({ path: join(traceDir, `ui-walk-${role}.zip`) });
	await ctx.close();
}

// Every change is made slow and the next place is pressed half way through it, there and back: the
// person must end up where they pressed last (DESIGN.md "A press is never lost"). What counts and what
// does not is in press-through.spec.ts.
async function pressHalfWay(phone) {
	const ctx = await browser.newContext({
		viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 },
		hasTouch: phone,
		isMobile: phone,
		reducedMotion: 'no-preference'
	});
	await ctx.addCookies([
		{ name: 'better-auth.session_token', value: cookies.volunteer, url: base }
	]);
	const page = await ctx.newPage();
	const press = async (path) => {
		const box = await page.locator(`a[href="${path}"]:not(main a):visible`).first().boundingBox();
		const at = [box.x + box.width / 2, box.y + box.height / 2];
		await (phone ? page.touchscreen.tap(...at) : page.mouse.click(...at));
	};
	try {
		await page.goto(base + '/my', { waitUntil: 'load', timeout: 40000 });
		await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
		await page.evaluate(() => {
			for (const t of ['--dur-2', '--dur-3', '--dur-page', '--dur-page-in', '--dur-swap'])
				document.documentElement.style.setProperty(t, '6000ms');
		});
		for (const path of ['/my/schedule', '/my/learn', '/my/schedule']) {
			await press(path);
			// The page is there and its change still runs, so the next press is half way.
			await page.waitForFunction(
				(path) =>
					location.pathname === path &&
					document
						.getAnimations()
						.some((a) => a.effect?.pseudoElement?.startsWith('::view-transition')),
				path,
				{ timeout: 15000 }
			);
			await page.waitForTimeout(300);
		}
	} catch (e) {
		const at = new URL(page.url()).pathname;
		fail(
			phone ? 390 : 1280,
			'volunteer',
			'/my',
			`pressed Schedule, Learn and Schedule, each half way through a change (${phone ? 'a finger' : 'a mouse'}), and stopped at ${at}: ${String(e).split('\n')[0].slice(0, 90)}`
		);
	}
	await ctx.close();
}
if (!crawl && cookies.volunteer && (!only.length || only.includes('press')))
	for (const phone of [false, true]) await pressHalfWay(phone);
await browser.close();
save(rows);
if (crawl) {
	const never = patterns.filter((p) => !routesSeen[p]);
	if (out) writeFileSync(join(out, 'never.json'), JSON.stringify(never, null, 1));
	console.log(`routes ${patterns.length}, never reached ${never.length}`);
}
if (!only.length && widths.length === WIDTHS.length)
	for (const a of allow)
		if (!a.used) console.log(`allow entry matched nothing, remove it: ${a.route}: ${a.finding}`);
console.log(
	`ui:walk: ${checked} pages at ${widths.length} widths (${widths.join(', ')}), ${problems.length} problems` +
		(known.length ? `, ${known.length} known (scripts/ui-walk-allow.json)` : '')
);
process.exit(problems.length ? 1 : 0);
