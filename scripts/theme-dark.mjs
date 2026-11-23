// Keeps the two dark token blocks in src/app.css identical. The dark values are checked in
// twice, because plain CSS cannot share one declaration list between a media query and an
// attribute selector without a build step (the old Vite plugin broke on CRLF checkouts):
//   :root[data-theme='dark'] { ... }                                  <- the one you edit
//   @media (prefers-color-scheme: dark) { :root:not([data-theme='light']) { ... } }  <- generated
// Edit the first, then run `npm run theme:sync`. `npm run theme:check` (and a unit test)
// fails when they differ. Both blocks sit between the markers below.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const START = '/* theme:dark-start */';
export const MID = '/* theme:dark-system */';
export const END = '/* theme:dark-end */';

/** @param {string} s */
const lines = (s) =>
	s
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);

/**
 * @param {string} css
 * @returns {{ attr: string[], system: string[] }}
 * The declaration lines of the attribute rule and of the media rule, indentation ignored. */
export function darkBlocks(css) {
	const a = css.indexOf(START);
	const m = css.indexOf(MID);
	const e = css.indexOf(END);
	if (a < 0 || m < a || e < m) throw new Error('theme:dark markers missing or out of order');
	const attr = css.slice(a + START.length, m);
	const sys = css.slice(m + MID.length, e);
	/** @param {string} s @param {string} open */
	const body = (s, open) => {
		const i = s.indexOf(open);
		if (i < 0) throw new Error(`missing ${open}`);
		const from = s.indexOf('{', i) + 1;
		const to = s.lastIndexOf('}', s.length);
		return s.slice(from, to);
	};
	const attrBody = body(attr, `:root[data-theme='dark']`);
	// the media rule: @media {  :root:not(...) { decls } }
	if (!sys.includes('@media')) return { attr: lines(attrBody), system: [] };
	const sysInner = body(sys, '@media (prefers-color-scheme: dark)');
	const sysBody = body(sysInner, `:root:not([data-theme='light'])`);
	return { attr: lines(attrBody), system: lines(sysBody) };
}

/**
 * Rewrites the system block from the attribute block.
 * @param {string} css
 * @returns {string}
 */
export function syncDark(css) {
	const nl = css.includes('\r\n') ? '\r\n' : '\n';
	const { attr } = darkBlocks(css);
	const m = css.indexOf(MID);
	const e = css.indexOf(END);
	const block =
		`${MID}${nl}@media (prefers-color-scheme: dark) {${nl}\t:root:not([data-theme='light']) {${nl}` +
		attr.map((l) => `\t\t${l}`).join(nl) +
		`${nl}\t}${nl}}${nl}`;
	return css.slice(0, m) + block + css.slice(e);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const file = fileURLToPath(new URL('../src/app.css', import.meta.url));
	const css = readFileSync(file, 'utf8');
	if (process.argv.includes('--write')) {
		writeFileSync(file, syncDark(css));
		console.log('theme-dark: system block rewritten from the attribute block');
	} else {
		const { attr, system } = darkBlocks(css);
		if (JSON.stringify(attr) !== JSON.stringify(system)) {
			console.error('theme-dark: the two dark blocks differ; run `npm run theme:sync`');
			process.exit(1);
		}
		console.log(`theme-dark: both blocks match (${attr.length} lines)`);
	}
}
