// The frame's server loads must not re-run on a click (docs/PERFORMANCE.md "Moving between
// pages", "The frame answers the press"). SvelteKit re-runs a load on every navigation once it
// reads `url.pathname`, `url.search`, `params` or `route.id`, and the team frame alone costs 300
// to 900 ms on the server. A guard may still take `url` to build its refusal (`requireCan(locals,
// cap, url)` reads it only when it refuses), so every page is still protected.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(file, 'utf8');
const TRACKED = /\burl\.(pathname|search|searchParams|href|hash)\b|\bparams\b|\broute\.id\b/g;

describe('frame loads stay off the click', () => {
	it('the root and leaders layouts read nothing that changes with the page', () => {
		for (const file of ['src/routes/+layout.server.ts', 'src/routes/(admin)/+layout.server.ts']) {
			expect(read(file).match(TRACKED) ?? [], file).toEqual([]);
		}
	});

	it('the team layout reads the path only inside the gate for people off the rota', () => {
		const src = read('src/routes/(team)/+layout.server.ts');
		const gate = src.indexOf("if (locals.role === 'guest') {");
		expect(gate).toBeGreaterThan(0);
		const hits = [...src.matchAll(TRACKED)];
		expect(hits.map((h) => h[0])).toEqual(['url.pathname', 'url.pathname', 'url.pathname']);
		// All sit in a branch only a guest reaches: the gate (and its "/my carries no reason" check),
		// and the choice of guard under it.
		for (const h of hits) expect(h.index).toBeGreaterThan(gate);
	});

	it('the guards still run in each frame', () => {
		expect(read('src/routes/(admin)/+layout.server.ts')).toContain(
			"requireCan(locals, 'admin.enter', url)"
		);
		expect(read('src/routes/(team)/+layout.server.ts')).toContain(
			"requireRole(locals, 'volunteer', url)"
		);
	});
});
