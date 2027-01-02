// WCAG 2.2 AA scan (axe-core) of the public pages and the main signed-in pages (docs/REFERENCE.md
// "Browser checks", DESIGN.md "Accessibility: WCAG 2.2 AA"). Against a running LOCAL server:
//
//   npm run ui:a11y -- --url http://127.0.0.1:4391 --coord <cookie> --volunteer <cookie>
//                      [--only /admin,/my] [--views phone-light,desk-dark,tablet-light] [--json]
//
// (the cookies are what `npm run dev:session` prints; without them only the public pages run).
// Every page is loaded in five views: 375 wide light Standard text, 1280 wide dark Standard,
// 375 wide light Large text and, since 2026-12-05, 768 wide light and 1440 wide dark, with
// reduced motion so nothing is caught half-way through a transition. axe runs the wcag2a, wcag2aa, wcag21a, wcag21aa and wcag22aa rules. A finding that
// is a known false alarm goes in scripts/ui-a11y-allow.json with a reason; everything else
// fails the run. CI runs this as its own e2e shard, NOT a required check (Nathan, 2026-12-04):
// a red run is a report to act on, never a merge block.
//
// Neither Playwright nor axe-core is a dependency of the app: each is taken from the project if
// installed (CI installs both with --no-save), else from the global install.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIGNED_IN_ROUTES } from './ui-routes.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const traceDir = process.env.PW_TRACE_DIR;

function resolve(name) {
	try {
		return createRequire(import.meta.url).resolve(name);
	} catch {
		const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
		return createRequire(join(root, 'x.js')).resolve(name);
	}
}

const arg = (name) => {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 ? process.argv[i + 1] : undefined;
};
const base = (arg('url') ?? '').replace(/\/$/, '');
const cookies = { volunteer: arg('volunteer'), coord: arg('coord') };
const only = (arg('only') ?? '').split(',').filter(Boolean);
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) {
	console.error(
		'usage: npm run ui:a11y -- --url http://127.0.0.1:PORT [--coord C] [--volunteer C] [--only /a,/b]'
	);
	process.exit(64);
}

const VIEWS = {
	'phone-light': { width: 375, theme: 'light', text: '' },
	'desk-dark': { width: 1280, theme: 'dark', text: '' },
	'phone-large': { width: 375, theme: 'light', text: 'large' },
	'tablet-light': { width: 768, theme: 'light', text: '' },
	'wide-dark': { width: 1440, theme: 'dark', text: '' }
};
const views = (arg('views') ?? Object.keys(VIEWS).join(',')).split(',');
for (const v of views) if (!VIEWS[v]) throw new Error(`unknown view ${v}`);

// A link that has run out is a page too: the print sheet was once dark ink on navy (2027-01-02).
const PUBLIC = [
	'/',
	'/creative',
	'/watch',
	'/learn',
	'/try',
	'/sign-in',
	'/go/order/run-out',
	'/go/confirm/run-out'
];
const people = [
	['public', PUBLIC],
	...Object.entries(SIGNED_IN_ROUTES).filter(([r]) => cookies[r])
];

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// [{ rule, route?, target?, reason }]: route and target are substrings; both optional.
const allow = JSON.parse(readFileSync(join(here, 'ui-a11y-allow.json'), 'utf8'));
for (const a of allow)
	if (!a.rule || !a.reason) throw new Error('every allow entry needs rule and reason');
const allowed = (rule, route, target) =>
	allow.some(
		(a) =>
			a.rule === rule && (!a.route || route === a.route) && (!a.target || target.includes(a.target))
	);

const { chromium } = createRequire(import.meta.url)(resolve('playwright'));
const axeSource = readFileSync(resolve('axe-core/axe.min.js'), 'utf8');

const browser = await chromium.launch();
// key rule|route|target -> { rule, impact, help, route, target, views:Set, summary }
const found = new Map();
let checked = 0;
let skipped = 0;
for (const view of views) {
	const { width, theme, text } = VIEWS[view];
	for (const [role, routes] of people) {
		const ctx = await browser.newContext({
			viewport: { width, height: 900 },
			reducedMotion: 'reduce',
			colorScheme: theme,
			// The page CSP is enforced; axe goes in as an inline script, so only this test browser skips it.
			bypassCSP: true
		});
		const jar = [{ name: 'theme', value: theme, url: base }];
		if (text) jar.push({ name: 'text', value: text, url: base });
		if (cookies[role])
			jar.push({ name: 'better-auth.session_token', value: cookies[role], url: base });
		await ctx.addCookies(jar);
		if (traceDir) await ctx.tracing.start({ screenshots: true, snapshots: true });
		const page = await ctx.newPage();
		for (const route of routes) {
			if (only.length && !only.some((o) => route.startsWith(o))) continue;
			const res = await page.goto(base + route, { waitUntil: 'load' });
			if (!res || res.status() >= 400) {
				console.log(`${view} ${role} ${route}: status ${res?.status()}, skipped`);
				skipped++;
				continue;
			}
			// A chat room keeps asking for news, so the network never goes quiet there.
			await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
			await page.evaluate(() => document.fonts.ready);
			await page.addScriptTag({ content: axeSource });
			const result = await page.evaluate(
				(tags) =>
					window.axe.run(document, {
						runOnly: { type: 'tag', values: tags },
						resultTypes: ['violations']
					}),
				TAGS
			);
			// axe sees the page at one scroll position, so a target that happens to sit under a
			// sticky bar (the phone tab bar, a docked action bar) reads as "partially obscured".
			// A person scrolls it clear, so each such target is scrolled to the middle of the
			// screen and checked again; it counts only if it still fails there.
			const size = result.violations.find((v) => v.id === 'target-size');
			if (size) {
				size.nodes = await page.evaluate(async (nodes) => {
					const still = [];
					for (const node of nodes) {
						let el = node.target.length === 1 ? document.querySelector(node.target[0]) : null;
						// axe can give ":root" for a target it could not name (seen for a leader's "Fill"
						// button at Large text): find the element by its own markup instead, so it is
						// still scrolled clear of the sticky bar and checked where a person would see it.
						if (el === document.documentElement && node.html) {
							const tag = /^<([a-z0-9-]+)/i.exec(node.html)?.[1];
							el =
								(tag &&
									[...document.querySelectorAll(tag)].find((e) => e.outerHTML === node.html)) ||
								null;
						}
						if (!el || !/obscured/.test(node.failureSummary ?? '')) {
							still.push(node);
							continue;
						}
						el.scrollIntoView({ block: 'center', behavior: 'instant' });
						const again = await window.axe.run(el, {
							runOnly: { type: 'rule', values: ['target-size'] },
							resultTypes: ['violations']
						});
						if (again.violations.length) still.push(node);
					}
					window.scrollTo({ top: 0, behavior: 'instant' });
					return still;
				}, size.nodes);
			}
			checked++;
			for (const v of result.violations) {
				for (const node of v.nodes) {
					const target = node.target.flat().join(' ');
					if (allowed(v.id, route, target)) continue;
					const key = `${v.id}|${route}|${target}`;
					const hit = found.get(key) ?? {
						rule: v.id,
						impact: v.impact,
						help: v.help,
						route,
						who: role,
						target,
						html: node.html.slice(0, 160),
						summary: (node.failureSummary ?? '').split('\n').slice(1, 3).join(' ').trim(),
						views: new Set()
					};
					hit.views.add(view);
					found.set(key, hit);
				}
			}
		}
		if (traceDir) await ctx.tracing.stop({ path: join(traceDir, `ui-a11y-${view}-${role}.zip`) });
		await ctx.close();
	}
}
await browser.close();

const hits = [...found.values()].sort(
	(a, b) => a.rule.localeCompare(b.rule) || a.route.localeCompare(b.route)
);
if (process.argv.includes('--json')) {
	console.log(
		JSON.stringify(
			hits.map((h) => ({ ...h, views: [...h.views] })),
			null,
			'\t'
		)
	);
} else {
	let rule = '';
	for (const h of hits) {
		if (h.rule !== rule) {
			rule = h.rule;
			console.log(`\n${h.rule} (${h.impact}): ${h.help}`);
		}
		console.log(
			`  ${h.who} ${h.route} [${[...h.views].join(', ')}]\n    ${h.target}\n    ${h.html}`
		);
		if (h.summary) console.log(`    ${h.summary}`);
	}
}
const out = process.env.A11Y_OUT;
if (out) {
	mkdirSync(dirname(out), { recursive: true });
	writeFileSync(
		out,
		JSON.stringify(
			hits.map((h) => ({ ...h, views: [...h.views] })),
			null,
			'\t'
		)
	);
}
const rules = new Set(hits.map((h) => h.rule));
console.log(
	`\nui:a11y: ${checked} page views checked (${skipped} skipped), ${hits.length} problems` +
		(hits.length ? ` across ${rules.size} rules: ${[...rules].join(', ')}` : '')
);
process.exit(hits.length ? 1 : 0);
