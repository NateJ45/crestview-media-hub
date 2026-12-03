// Public pages and the root layout import ui components one file at a time, never through the
// barrel: a Svelte component with styles counts as a side effect, so the barrel pulled the
// whole signed-in kit (PageHeader, Field, ListPane...) onto every page (docs/PERFORMANCE.md).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const here = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const DIRS = ['blocks', 'site', 'public', 'pwa'].map((d) => join(here, d));
const FILES = [
	join(here, '..', '..', 'routes', '+layout.svelte'),
	join(here, 'NavProgress.svelte')
];

function walk(dir: string): string[] {
	return readdirSync(dir).flatMap((e) => {
		const p = join(dir, e);
		return statSync(p).isDirectory() ? walk(p) : /\.(svelte|ts)$/.test(e) ? [p] : [];
	});
}

describe('public code skips the ui barrel', () => {
	it('imports each ui component from its own file', () => {
		const offenders = [...DIRS.flatMap(walk), ...FILES].filter((f) =>
			/from '(#lib\/components\/ui|\.\.?\/(\.\.\/)*ui)(\/index(\.js)?)?'/.test(
				readFileSync(f, 'utf8')
			)
		);
		expect(offenders).toEqual([]);
	});
});
