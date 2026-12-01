import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ListEditor from './ListEditor.svelte';
import type { ListItem } from './list-editor.js';

// Server-rendered markup: what a screen reader and a no-script browser get.
describe('ListEditor markup', () => {
	const props = {
		items: [
			{ id: 'a', title: 'First' },
			{ id: 'b', title: 'Second' },
			{ id: 'c', title: 'Old', archived: true }
		],
		fields: [{ key: 'title', label: 'Title', type: 'text' as const }],
		itemLabel: (i: ListItem) => String(i.title ?? ''),
		newItem: () => ({ id: '', title: '' }),
		name: 'list'
	};
	it('worded move and archive buttons, JSON input, archived list with Restore', () => {
		const { body } = render(ListEditor, { props });
		expect(body).toContain('aria-label="Move First up"');
		expect(body).toContain('aria-label="Archive Second"');
		expect(body).toMatch(/name="list"/);
		expect(body).toContain('Archived (1)');
		expect(body).toContain('Restore');
		expect(body).toMatch(/role="status"[^>]*aria-live="polite"/);
	});
	it('disables the move that goes nowhere', () => {
		const { body } = render(ListEditor, { props });
		const first = body.match(/<button[^>]*aria-label="Move First up"[^>]*>/)?.[0] ?? '';
		expect(first).toContain('disabled');
	});
});
