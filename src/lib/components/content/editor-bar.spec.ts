import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import EditorBar from './EditorBar.svelte';
import { barActions, docState } from '#lib/editor/doc-state.js';

vi.mock('$app/state', () => ({
	page: { url: new URL('https://hub.example/admin'), data: {} }
}));

const bar = (key: Parameters<typeof barActions>[0], dirty = false, extra = {}) => {
	const state = docState({
		doc:
			key === 'builtin'
				? null
				: { status: key === 'draft' ? 'draft' : 'published', hasChanges: key === 'live-changes' },
		dirty
	});
	return render(EditorBar, { props: { state, actions: barActions(state.key), ...extra } }).body;
};

describe('the editor bar', () => {
	it('always shows Preview, Save draft and Publish, plus the state word', () => {
		const body = bar('live');
		for (const w of ['Preview', 'Save draft', 'Publish', 'Live']) expect(body).toContain(w);
	});

	it('dims what cannot act with aria-disabled and says why in one visible line', () => {
		const body = bar('live');
		expect(body).toContain('aria-disabled="true"');
		expect(body).toContain('Already live. Change something first.');
		expect(body).toMatch(/aria-describedby="[^"]*-why"/);
		expect(body).not.toMatch(/<button[^>]* disabled[ >]/);
	});

	it('turns the Publish slot into the way back when archived', () => {
		const state = docState({ doc: { status: 'archived', hasChanges: false }, dirty: false });
		const { body } = render(EditorBar, {
			props: {
				state,
				actions: barActions(state.key),
				archived: { label: 'Bring my words back', onclick: () => {} }
			}
		});
		expect(body).toContain('Bring my words back');
		expect(body).not.toMatch(/>\s*Publish\s*</);
	});

	it('shows the saved words and a labelled More menu', () => {
		const body = bar('draft', false, {
			saved: 'Saved 5 minutes ago by Sam',
			menu: [{ label: 'History', href: '/h' }]
		});
		expect(body).toContain('Saved 5 minutes ago by Sam');
		expect(body).toContain('More');
	});

	describe('publishMenu (public page editor only)', () => {
		const menu = { onSchedule: () => {} };

		it('draws no chevron menu unless the screen passes publishMenu', () => {
			expect(bar('draft')).not.toContain('More ways to publish');
		});

		it('splits Publish: the main part keeps its word, a labelled chevron menu sits beside it', () => {
			const body = bar('draft', false, { publishMenu: menu });
			expect(body).toMatch(/>s*Publishs*</);
			expect(body).toContain('More ways to publish');
			expect(body).toContain('On a day...');
		});

		it('with a plan the main part names the day and the state chip says Scheduled', () => {
			const body = bar('live-changes', false, {
				publishMenu: { ...menu, planned: 'Fri, 8 Dec' }
			});
			expect(body).toContain('Publish now instead of Fri, 8 Dec');
			expect(body).toContain('Scheduled');
			expect(body).not.toContain('Live, with unpublished changes');
		});

		it('unsaved words and the archive keep their own state word despite a plan', () => {
			const unsaved = bar('draft', true, { publishMenu: { ...menu, planned: 'Fri, 8 Dec' } });
			expect(unsaved).toContain('Unsaved changes');
			expect(unsaved).not.toContain('Publish now instead of');
		});
	});
});
