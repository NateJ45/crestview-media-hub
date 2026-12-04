// Keeps each pair of dark token blocks in src/app.css identical. The dark values are checked in
// twice, because plain CSS cannot share one declaration list between a media query and an
// attribute selector without a build step (the old Vite plugin broke on CRLF checkouts):
//   :root[data-theme='dark'] { ... }                                  <- the one you edit
//   @media (prefers-color-scheme: dark) { :root:not([data-theme='light']) { ... } }  <- generated
// There are two pairs: the base tokens (public pages) and the hub look (html[data-look='app'],
// the signed-in app). Edit the attribute rules, then run `npm run theme:sync`.
// `npm run theme:check` (and a unit test) fails when a pair differs. Each pair sits between its
// markers below.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** @typedef {{ start: string, mid: string, end: string, attr: string, system: string }} Pair */

/** @type {Pair} */
export const BASE = {
	start: '/* theme:dark-start */',
	mid: '/* theme:dark-system */',
	end: '/* theme:dark-end */',
	attr: `:root[data-theme='dark']`,
	system: `:root:not([data-theme='light'])`
};
/** @type {Pair} */
export const APP = {
	start: '/* theme:app-dark-start */',
	mid: '/* theme:app-dark-system */',
	end: '/* theme:app-dark-end */',
	attr: `:root[data-look='app'][data-theme='dark']`,
	system: `:root[data-look='app']:not([data-theme='light'])`
};
export const PAIRS = [BASE, APP];

/** @param {string} s */
const lines = (s) =>
	s
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);

/**
 * @param {string} css
 * @param {Pair} [pair]
 * @returns {{ attr: string[], system: string[] }}
 * The declaration lines of the attribute rule and of the media rule, indentation ignored. */
export function darkBlocks(css, pair = BASE) {
	const a = css.indexOf(pair.start);
	const m = css.indexOf(pair.mid);
	const e = css.indexOf(pair.end);
	if (a < 0 || m < a || e < m) throw new Error(`${pair.start} markers missing or out of order`);
	const attr = css.slice(a + pair.start.length, m);
	const sys = css.slice(m + pair.mid.length, e);
	/** @param {string} s @param {string} open */
	const body = (s, open) => {
		const i = s.indexOf(open);
		if (i < 0) throw new Error(`missing ${open}`);
		const from = s.indexOf('{', i) + 1;
		const to = s.lastIndexOf('}', s.length);
		return s.slice(from, to);
	};
	const attrBody = body(attr, `${pair.attr} {`);
	// the media rule: @media {  :root:not(...) { decls } }
	if (!sys.includes('@media')) return { attr: lines(attrBody), system: [] };
	const sysInner = body(sys, '@media (prefers-color-scheme: dark)');
	const sysBody = body(sysInner, `${pair.system} {`);
	return { attr: lines(attrBody), system: lines(sysBody) };
}

/**
 * Rewrites every pair's system block from its attribute block.
 * @param {string} css
 * @returns {string}
 */
export function syncDark(css) {
	const nl = css.includes('\r\n') ? '\r\n' : '\n';
	for (const pair of PAIRS) {
		const { attr } = darkBlocks(css, pair);
		const m = css.indexOf(pair.mid);
		const e = css.indexOf(pair.end);
		const block =
			`${pair.mid}${nl}@media (prefers-color-scheme: dark) {${nl}\t${pair.system} {${nl}` +
			attr.map((l) => `\t\t${l}`).join(nl) +
			`${nl}\t}${nl}}${nl}`;
		css = css.slice(0, m) + block + css.slice(e);
	}
	return css;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const file = fileURLToPath(new URL('../src/app.css', import.meta.url));
	const css = readFileSync(file, 'utf8');
	if (process.argv.includes('--write')) {
		writeFileSync(file, syncDark(css));
		console.log('theme-dark: system blocks rewritten from the attribute blocks');
	} else {
		let bad = false;
		for (const pair of PAIRS) {
			const { attr, system } = darkBlocks(css, pair);
			if (JSON.stringify(attr) !== JSON.stringify(system)) {
				console.error(`theme-dark: the ${pair.attr} blocks differ; run \`npm run theme:sync\``);
				bad = true;
			} else console.log(`theme-dark: ${pair.attr} blocks match (${attr.length} lines)`);
		}
		if (bad) process.exit(1);
	}
}
