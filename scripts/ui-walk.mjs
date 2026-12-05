// The whole-app walk (docs/HUB-AUDIT-2026-12-05.md). Against a running LOCAL fixture server only:
//
//   node scripts/ui-walk.mjs <repo dir> <out dir> http://127.0.0.1:PORT [out|volunteer|coord] [-tag]
//
// <out dir> holds sess-sam.log and sess-pat.log (what `npm run dev:session` printed for Sam and
// Pat; Pat needs ADMIN_EMAILS=pat@example.com in .dev.vars to reach the leaders' pages). It finds
// every +page.svelte, follows in-app links to reach record pages, and measures each page at seven
// widths (gutters, title, cards, radii, fonts, clipping, scroll length), keeping pictures at four.
// RESUME=1 carries on from a saved walk<tag>.json. Read the result with ui-walk-report.mjs.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [repo, out, base, only, tag] = process.argv.slice(2);
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw new Error('local base only');
const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
const { chromium } = createRequire(join(root, 'x.js'))('playwright');
mkdirSync(join(out, 'shots'), { recursive: true });

const cookieOf = (f) =>
	readFileSync(join(out, f), 'utf8').match(/Cookie: better-auth\.session_token=(\S+)/)[1];
const ROLES = { out: null, volunteer: cookieOf('sess-sam.log'), coord: cookieOf('sess-pat.log') };

// Route patterns from the filesystem.
const patterns = [];
(function scan(dir, url) {
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) {
			scan(p, /^\(.*\)$/.test(name) ? url : `${url}/${name}`);
		} else if (name === '+page.svelte') patterns.push(url || '/');
	}
})(join(repo, 'src/routes'), '');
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

const WIDTHS = [320, 375, 768, 1024, 1280, 1440, 1920];
const SHOT_WIDTHS = new Set([375, 768, 1280, 1920]);
const heightFor = (w) => (w < 500 ? 740 : w < 1100 ? 1024 : w < 1500 ? 800 : 1080);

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
	// content extent inside main
	let left = Infinity;
	let right = -Infinity;
	let offRight = 0;
	for (const el of els) {
		if (el.children.length && !['BUTTON', 'A', 'INPUT', 'IMG'].includes(el.tagName)) continue;
		const r = el.getBoundingClientRect();
		if (r.top > doc.scrollHeight) continue;
		left = Math.min(left, r.left);
		right = Math.max(right, r.right);
		if (r.right > vw + 1 && r.left < vw) offRight++;
	}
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
	return {
		hscroll: doc.scrollWidth > vw + 1 ? doc.scrollWidth - vw : 0,
		offRight,
		pages: +(doc.scrollHeight / vh).toFixed(2),
		mainW: Math.round(mr.width),
		mainPadL: ms.paddingLeft,
		gutL: Number.isFinite(left) ? Math.round(left - mr.left) : null,
		gutR: Number.isFinite(right) ? Math.round(mr.right - right) : null,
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
const browser = await chromium.launch();
const prevFile = join(out, 'walk' + (tag || '') + '.json');
const rows =
	process.env.RESUME && existsSync(prevFile)
		? JSON.parse(readFileSync(prevFile, 'utf8')).filter((r) => r.w || r.status)
		: [];
const prevDone = new Set(rows.map((r) => r.role + ' ' + r.path));
const routesSeen = {};
for (const [role, cookie] of Object.entries(ROLES).filter(([r]) => !only || only === r)) {
	const ctx = await browser.newContext({
		viewport: { width: 1280, height: 800 },
		reducedMotion: 'reduce'
	});
	if (cookie)
		await ctx.addCookies([{ name: 'better-auth.session_token', value: cookie, url: base }]);
	const page = await ctx.newPage();
	let errors = [];
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
	page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 160)));
	const queue = pats.filter((x) => !x.dyn).map((x) => x.p);
	const done = new Set();
	const patDone = {};
	while (queue.length) {
		const path = queue.shift();
		const pat = patternOf(path.split('?')[0]);
		if (!pat || done.has(path)) continue;
		if (prevDone.has(role + ' ' + path)) {
			done.add(path);
			patDone[pat] = (patDone[pat] || 0) + 1;
			(routesSeen[pat] = routesSeen[pat] || []).push(role);
			continue;
		}
		done.add(path);
		// at most two URLs per dynamic pattern, one per static
		patDone[pat] = patDone[pat] || 0;
		if (patDone[pat] >= (pat.includes('[') ? 2 : 1)) continue;
		if (/^\/(api|go|cal|g|gs|tours|sign-out)\b/.test(path) || /sign-out|delete|\.ics/.test(path))
			continue;
		errors = [];
		let res;
		try {
			await page.setViewportSize({ width: 1280, height: 800 });
			res = await page.goto(base + path, { waitUntil: 'load', timeout: 40000 });
		} catch (e) {
			rows.push({ role, path, pat, fail: String(e).slice(0, 80) });
			continue;
		}
		const status = res?.status() ?? 0;
		const final = new URL(page.url()).pathname;
		if (status >= 400 || patternOf(final) !== pat) {
			rows.push({ role, path, pat, status, redirected: final !== path ? final : undefined });
			continue;
		}
		patDone[pat]++;
		(routesSeen[pat] = routesSeen[pat] || []).push(role);
		await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
		await page.evaluate(() => document.fonts.ready);
		// discover links
		const links = await page.evaluate(() =>
			[...document.querySelectorAll('a[href]')]
				.map((a) => a.getAttribute('href'))
				.filter((h) => h && h.startsWith('/') && !h.startsWith('//'))
		);
		for (const l of links) {
			const clean = l.split('#')[0];
			if (clean && !done.has(clean)) queue.push(clean);
		}
		for (const w of WIDTHS) {
			await page.setViewportSize({ width: w, height: heightFor(w) });
			await page.waitForTimeout(220);
			let m;
			try {
				m = await page.evaluate(measure);
			} catch (e) {
				m = { evalFail: String(e).slice(0, 80) };
			}
			rows.push({
				role,
				path,
				pat,
				w,
				status,
				errors: w === WIDTHS[0] ? errors.slice(0, 3) : undefined,
				...m
			});
			if (SHOT_WIDTHS.has(w)) {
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
		// dark theme measure at 375 and 1280 is left to the existing a11y scan.
		if (rows.length % 7 === 0)
			writeFileSync(join(out, 'walk' + (tag || '') + '.json'), JSON.stringify(rows));
	}
	await ctx.close();
	console.log(role, 'done', Object.keys(patDone).filter((k) => patDone[k]).length, 'routes');
}
await browser.close();
writeFileSync(join(out, 'walk' + (tag || '') + '.json'), JSON.stringify(rows));
const never = patterns.filter((p) => !routesSeen[p]);
writeFileSync(join(out, 'never' + (tag || '') + '.json'), JSON.stringify(never, null, 1));
console.log('rows', rows.length, 'routes total', patterns.length, 'never reached', never.length);
