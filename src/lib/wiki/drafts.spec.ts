import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { editorKey, pageIdsWithDrafts } from './drafts.js';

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

describe('pageIdsWithDrafts', () => {
	const mem = (entries: Record<string, string>) => {
		const m = new Map(Object.entries(entries));
		return {
			getItem: (k: string) => m.get(k) ?? null,
			setItem: (k: string, v: string) => void m.set(k, v),
			removeItem: (k: string) => void m.delete(k),
			get length() {
				return m.size;
			},
			key: (i: number) => [...m.keys()][i] ?? null
		};
	};
	const d = JSON.stringify({ title: 'T', savedAt: 1 });

	it('lists guides with a stored draft, not a new one, not other keys, not junk', () => {
		const store = mem({
			'wiki-draft:abc:2026-11-21T10:00:00.000Z': d,
			'wiki-draft:abc:2026-11-22T10:00:00.000Z': d,
			'wiki-draft:new:': d,
			'wiki-draft:bad:2026-11-21T10:00:00.000Z': 'not json',
			'other:abc': d
		});
		expect([...pageIdsWithDrafts(store)]).toEqual(['abc']);
	});
});
