// The Academy's and the guides' server loads must not make a tap slower by how they are
// written (docs/PERFORMANCE.md "Academy and guides, 2026-12-05"):
// - reading `url.pathname`, `url.search` or `url.href` makes SvelteKit run the load again on
//   every change of address, so a chip or view switch that only re-slices held data goes to
//   the server (`url.searchParams.get('x')` is fine: it depends on that one parameter);
// - `await parent()` makes the server run every layout load above the page again on each click.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOTS = ['src/routes/(team)/my/learn', 'src/routes/(team)/wiki'];

function loads(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const p = join(dir, e.name);
		if (e.isDirectory()) return loads(p);
		return /^\+(page|layout)\.server\.ts$/.test(e.name) ? [p] : [];
	});
}

/** The code without its comments, so a comment may name what is forbidden. */
const code = (file: string) =>
	readFileSync(file, 'utf8')
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/^\s*\/\/.*$/gm, '')
		.replace(/\s\/\/ .*$/gm, '');

describe('Academy and guide loads', () => {
	const files = ROOTS.flatMap(loads);

	it('finds the loads', () => {
		expect(files.length).toBeGreaterThan(10);
	});

	it('never read the whole address', () => {
		const bad = files.filter((f) => /\burl\.(pathname|search|href)\b/.test(code(f)));
		expect(bad).toEqual([]);
	});

	it('never ask for the layouts again with parent()', () => {
		const bad = files.filter((f) => /\bparent\s*\(/.test(code(f)));
		expect(bad).toEqual([]);
	});
});
