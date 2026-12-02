import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import ListPane from './ListPane.svelte';

// Server-rendered markup of the list pane (DESIGN.md "List pane"): a list of records with the
// one on screen marked, never a menu of pages, and the record itself always rendered.
const detail = createRawSnippet(() => ({ render: () => '<p>The record</p>' }));
const items = (n: number) =>
	Array.from({ length: n }, (_, i) => ({
		key: `k${i}`,
		href: `/admin/x/k${i}`,
		title: `Item ${i}`
	}));

describe('ListPane', () => {
	it('marks only the record on screen and renders the record beside the list', () => {
		const { body } = render(ListPane, {
			props: { label: 'Jobs', items: items(3), current: 'k1', children: detail }
		});
		expect(body.match(/aria-current="page"/g)).toHaveLength(1);
		expect(body).toMatch(/href="\/admin\/x\/k1"[^>]*aria-current="page"/);
		expect(body).toContain('<p>The record</p>');
		expect(body).toMatch(/<section[^>]*aria-labelledby=/);
		expect(body).not.toContain('<nav');
	});

	it('offers a search only for a long list, and keeps a worded label on it', () => {
		const short = render(ListPane, {
			props: { label: 'Jobs', items: items(6), children: detail }
		}).body;
		expect(short).not.toContain('type="search"');
		const long = render(ListPane, {
			props: { label: 'People on the rota', items: items(20), children: detail }
		}).body;
		expect(long).toContain('type="search"');
		expect(long).toContain('Find in people on the rota');
	});

	it('draws a picture as decoration and the chip in words', () => {
		const { body } = render(ListPane, {
			props: {
				label: 'The library',
				items: [
					{
						key: 'a',
						href: '/admin/media/a',
						title: 'A panel',
						thumb: '/media/a/640.jpg',
						badge: { label: 'Needs details', tone: 'warn' as const }
					}
				],
				children: detail
			}
		});
		expect(body).toMatch(/<img[^>]*class="thumb[^"]*"[^>]*alt=""|<img[^>]*alt=""[^>]*class="thumb/);
		expect(body).toContain('Needs details');
	});
});
