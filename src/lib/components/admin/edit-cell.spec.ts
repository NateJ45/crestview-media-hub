// A cell's look lives in the leaders' stylesheet, which loads by itself only under /admin. When "Edit
// the schedule" moved to the team's pages (/my/schedule) its boxes came out as the browser's own.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, it } from 'vitest';

it('an editable cell brings its stylesheet with it, wherever it is drawn', () => {
	const file = 'src/lib/components/admin/EditCell.svelte';
	const text = readFileSync(file, 'utf8');
	const sheet = /import '([^']+admin\.css)'/.exec(text)?.[1] ?? '';
	const path = resolve(dirname(file), sheet);
	expect(existsSync(path)).toBe(true);
	const css = readFileSync(path, 'utf8');
	for (const name of new Set(text.match(/\badm-[a-z]+/g))) expect(css).toContain(`.${name}`);
});
