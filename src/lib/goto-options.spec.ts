// SvelteKit 3 removed goto's `noScroll` and `keepFocus` options (they now throw
// `goto_options_removed` at the click, which once made every directory card do nothing).
// A source check, because the throw only happens in the browser.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
	return readdirSync(dir).flatMap((n) => {
		const p = join(dir, n);
		if (statSync(p).isDirectory()) return files(p);
		return /\.(svelte|ts)$/.test(n) && !n.endsWith('.spec.ts') ? [p] : [];
	});
}

describe('goto options', () => {
	it('no file passes the removed noScroll or keepFocus options', () => {
		const bad = files('src').filter((f) =>
			/\b(noScroll|keepFocus)\s*:/.test(readFileSync(f, 'utf8'))
		);
		expect(bad).toEqual([]);
	}, 20_000); // walks every source file: slow on a busy machine
});
