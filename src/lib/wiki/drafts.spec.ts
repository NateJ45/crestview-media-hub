import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { editorKey } from './drafts.js';

describe('editorKey', () => {
	it('is "new" with no page and the id with one', () => {
		expect(editorKey(null)).toBe('new');
		expect(editorKey(undefined)).toBe('new');
		expect(editorKey({ id: 'abc123' })).toBe('abc123');
	});

	it('differs between creating a guide and the guide just created', () => {
		expect(editorKey(null)).not.toBe(editorKey({ id: 'abc123' }));
	});

	it('is what the editor route is keyed on, so it restarts after "Create the guide"', () => {
		const route = readFileSync('src/routes/(admin)/admin/wiki/[id]/+page.svelte', 'utf8');
		expect(route).toMatch(/\{#key editorKey\(data\.page\)\}/);
		expect(route).toContain('<GuideEditor');
	});
});
