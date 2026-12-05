// SvelteKit refuses every POST on a page whose `actions` hold `default` beside named ones
// ("action_default_with_named"): the page loads, and each save answers 500. Nothing else
// catches it, since the server specs call the functions behind the actions, so this reads the
// route files. Found on /my/availability, 2026-12-05.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function pages(dir: string, out: string[] = []): string[] {
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) pages(path, out);
		else if (name === '+page.server.ts') out.push(path);
	}
	return out;
}

/** The top-level keys of a file's `actions` object (one tab deep, as prettier leaves them). */
function actionNames(source: string): string[] {
	const text = source.replace(/\r\n/g, '\n');
	const start = text.indexOf('export const actions');
	if (start < 0) return [];
	const end = text.indexOf('\n};', start);
	const body = text.slice(start, end < 0 ? undefined : end);
	return [...new Set([...body.matchAll(/\n\t(\w+)(?::| =>|,\n|\()/g)].map((m) => m[1]))];
}

describe('form actions', () => {
	it('reads the names out of an actions object', () => {
		const names = actionNames(
			'export const actions: Actions = {\n\tdays: async () => {},\n\tend: async () => {}\n};\n'
		);
		expect(names).toEqual(['days', 'end']);
	});

	it('no page mixes a default action with named ones', () => {
		const mixed = pages('src/routes').filter((path) => {
			const names = actionNames(readFileSync(path, 'utf8'));
			return names.includes('default') && names.length > 1;
		});
		expect(mixed).toEqual([]);
	});
});
