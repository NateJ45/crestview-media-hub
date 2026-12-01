import { describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import EditorFrame from './EditorFrame.svelte';
import SharePanel from '../SharePanel.svelte';
import { lastSaved } from '../../../routes/(admin)/admin/format.js';

vi.mock('$app/state', () => ({
	page: { url: new URL('https://hub.example/admin'), data: {} }
}));

const text = (t: string) => createRawSnippet(() => ({ render: () => `<p>${t}</p>` }));

describe('the editor frame', () => {
	it('renders the main column and a labelled side column with words for the state', () => {
		const { body } = render(EditorFrame, {
			props: {
				state: { label: 'Live', tone: 'ok' as const },
				saved: 'Last saved 5 minutes ago',
				by: 'Sam',
				published: { by: 'Pat', when: 'Yesterday' },
				visibility: 'Everyone who visits the site sees it.',
				sharing: text('share here'),
				label: 'About this page',
				children: text('main words')
			}
		});
		expect(body).toContain('main words');
		expect(body).toMatch(/<aside[^>]*aria-label="About this page"/);
		expect(body).toContain('Live');
		expect(body).toContain('Details');
		expect(body).toContain('Last saved');
		expect(body).toContain('5 minutes ago');
		expect(body).toContain('Edited by');
		expect(body).toContain('Published</dt>');
		expect(body).toContain('Published by');
		expect(body).toContain('Who sees it');
		expect(body).toContain('Everyone who visits the site sees it.');
		expect(body).toContain('share here');
	});

	it('leaves out the sharing card and the published row when there is nothing to say', () => {
		const { body } = render(EditorFrame, {
			props: {
				state: { label: 'Not published', tone: 'neutral' as const },
				visibility: 'Only here.',
				children: text('x')
			}
		});
		expect(body).not.toContain('Sharing');
		expect(body).not.toContain('Published</dt>');
		expect(body).not.toContain('Published by');
		expect(body).not.toContain('Preview');
	});

	it('keeps short values on one line with the full words in the title, and folds on phones', () => {
		const { body } = render(EditorFrame, {
			props: {
				state: { label: 'Draft', tone: 'info' as const },
				by: 'Sam',
				visibility: 'Only coordinators.',
				children: text('x')
			}
		});
		expect(body).toMatch(/class="short[^"]*"[^>]*title="Sam"/);
		expect(body).toContain('<details');
		expect(body).not.toMatch(/<details[^>]* open/);
	});

	it('draws a preview card only when the screen has a preview', () => {
		const { body } = render(EditorFrame, {
			props: {
				state: { label: 'Live', tone: 'ok' as const },
				visibility: 'Everyone.',
				preview: text('what readers see'),
				previewWide: true,
				children: text('x')
			}
		});
		expect(body).toContain('Preview');
		expect(body).toContain('what readers see');
	});
});

describe('the share panel', () => {
	it('shows the address and no code until asked', () => {
		const { body } = render(SharePanel, {
			props: { url: 'https://hub.example/wiki/booth', name: 'Booth guide' }
		});
		expect(body).toContain('https://hub.example/wiki/booth');
		expect(body).toContain('Copy link');
		expect(body).toContain('Show a QR code');
		expect(body).not.toContain('QR code for');
	});

	it('hides a private address until the person shows it, and says it is theirs alone', () => {
		const { body } = render(SharePanel, {
			props: {
				url: 'https://hub.example/cal/secret-token.ics',
				name: 'your calendar',
				secret: true
			}
		});
		expect(body).not.toContain('secret-token');
		expect(body).toContain('yours alone');
		expect(body).toContain('Show the address');
	});
});

describe('last saved words', () => {
	const now = Date.parse('2026-11-30T15:00:00.000Z');
	it('reads as a sentence at each distance', () => {
		expect(lastSaved('2026-11-30T14:59:30.000Z', now)).toBe('Last saved just now');
		expect(lastSaved('2026-11-30T14:55:00.000Z', now)).toBe('Last saved 5 minutes ago');
		expect(lastSaved('2026-11-30T12:00:00.000Z', now)).toBe('Last saved 3 hours ago');
		expect(lastSaved('2026-11-29T12:00:00.000Z', now)).toBe('Last saved yesterday');
		expect(lastSaved('2026-11-20T15:00:00.000Z', now)).toMatch(/^Last saved on Nov 20, /);
		expect(lastSaved('', now)).toBe('');
	});
});
