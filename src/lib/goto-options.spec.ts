// SvelteKit 3 removed goto's `noScroll` and `keepFocus` options (they now throw
// `goto_options_removed` at the click, which once made every directory card do nothing).
// Its `replaceState`, `pushState` and `goto(..., { shallow: true })` move the address bar only:
// page.url keeps the old address and page.state becomes a new object. An effect that calls one and
// watches `page` runs itself without end, which freezes the tab (Team news, 2027-01-01).
// Source checks, because both only happen in the browser.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Every source file, read once for both checks: slow on a busy machine, hence the 20 seconds.
let read: [string, string][] | undefined;
const sources = () =>
	(read ??= readdirSync('src', { recursive: true, encoding: 'utf8' })
		.filter((n) => /\.(svelte|ts)$/.test(n) && !n.endsWith('.spec.ts'))
		.map((n) => [n, readFileSync(join('src', n), 'utf8')]));

/** The text from the bracket at `open` to the one that closes it. */
function inside(src: string, open: number): string {
	let depth = 0;
	for (let i = open; i < src.length; i++) {
		if (src[i] === '(') depth++;
		else if (src[i] === ')' && --depth === 0) return src.slice(open, i + 1);
	}
	return src.slice(open);
}
const blocks = (src: string, call: RegExp) =>
	[...src.matchAll(call)].map((m) => inside(src, m.index + m[0].length - 1));

/** Effects that move the address outside `untrack(...)`. */
export function selfFeeding(src: string): string[] {
	return blocks(src, /\$effect(?:\.pre)?\(/g).filter((body) => {
		const watched = blocks(body, /\buntrack\(/g).reduce((t, b) => t.replace(b, '()'), body);
		return /(?<!history\.)\b(?:replaceState|pushState)\(|\bshallow:\s*true/.test(watched);
	});
}

describe('goto options', () => {
	it('no file passes the removed noScroll or keepFocus options', () => {
		const bad = sources().filter(([, src]) => /\b(noScroll|keepFocus)\s*:/.test(src));
		expect(bad.map(([f]) => f)).toEqual([]);
	}, 20_000);

	it('no effect moves the address while it watches it', () => {
		const bad = sources().filter(([, src]) => selfFeeding(src).length);
		expect(bad.map(([f]) => f)).toEqual([]);
	}, 20_000);

	it('knows the loop from the safe form', () => {
		const loop = '$effect(() => { if (to !== page.url.search) replaceState(to, page.state); });';
		const safe =
			'$effect(() => { const t = to(); untrack(() => { replaceState(t, page.state); }); });';
		expect(selfFeeding(loop)).toHaveLength(1);
		expect(selfFeeding(safe)).toEqual([]);
		expect(selfFeeding('$effect(() => { history.replaceState(null, "", to); });')).toEqual([]);
	});
});
