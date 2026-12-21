import { describe, expect, it } from 'vitest';
import { adminPages } from './admin-nav.js';

// Every leaders' page folder is a page the frame knows (a tab, a view or a sub-page), so the
// frame never lights Today for a page that is not Today.
const files = import.meta.glob('../routes/\\(admin\\)/admin/**/+page.svelte');
const servers = import.meta.glob('../routes/\\(admin\\)/admin/**/+page.server.ts', {
	query: '?raw',
	import: 'default',
	eager: true
}) as Record<string, string>;

describe('leaders pages are all known to the frame', () => {
	it('finds each page route in adminPages', () => {
		expect(Object.keys(files).length).toBeGreaterThan(50);
		const known = adminPages.map((p) => p.href);
		const missing: string[] = [];
		for (const f of Object.keys(files)) {
			const path = f.replace('../routes/(admin)', '').replace('/+page.svelte', '') || '/admin';
			if (path === '/admin') continue;
			const srv = servers[f.replace('+page.svelte', '+page.server.ts')];
			// A pure forward (a 30x redirect and nothing else) draws no page.
			if (srv && /redirect\(30[78]/.test(srv) && !/actions/.test(srv) && srv.length < 900) continue;
			const covered = known.some((h) => path === h || path.startsWith(`${h}/`));
			if (!covered) missing.push(path);
		}
		expect(missing).toEqual([]);
	});
});
