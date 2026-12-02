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

describe('ListPane at a glance', () => {
	const people = [
		{
			key: 'Pat',
			href: '/admin/people/Pat',
			title: 'Pat',
			face: 'Pat',
			meta: 'Trained on 1, learning 1',
			strip: [
				{ tone: 'sound', label: 'Sound', level: 'trained' as const },
				{ tone: 'cam', label: 'Camera', level: 'learning' as const },
				{ tone: 'pp', label: 'ProPresenter', level: 'none' as const }
			],
			badge: { label: 'Sign off Camera', tone: 'warn' as const },
			tags: ['needs']
		},
		{ key: 'Sam', href: '/admin/people/Sam', title: 'Sam', tags: ['sunday'] },
		{ key: 'Jordan', href: '/admin/people/Jordan', title: 'Jordan' }
	];

	it('puts the job strip in words for screen readers', () => {
		const { body } = render(ListPane, {
			props: { label: 'People', items: people, current: 'Sam', children: detail }
		});
		expect(body).toContain('Sound trained, Camera learning, ProPresenter not yet.');
		expect(body).toMatch(/class="strip[^"]*"[^>]*aria-hidden="true"/);
		expect(body).toContain('Sign off Camera');
	});

	it('draws filter chips with Everyone first', () => {
		const { body } = render(ListPane, {
			props: {
				label: 'People',
				items: people,
				filters: [
					{ key: 'needs', label: 'Needs you' },
					{ key: 'sunday', label: 'On Sunday' }
				],
				children: detail
			}
		});
		expect(body.indexOf('Everyone')).toBeGreaterThan(-1);
		expect(body.indexOf('Everyone')).toBeLessThan(body.indexOf('Needs you'));
		expect(body).toContain('On Sunday');
	});

	it('offers worded Previous and Next around the record on screen, with its place', () => {
		const { body } = render(ListPane, {
			props: { label: 'People', noun: 'person', items: people, current: 'Sam', children: detail }
		});
		expect(body).toMatch(/href="\/admin\/people\/Pat"[^>]*rel="prev"/);
		expect(body).toMatch(/href="\/admin\/people\/Jordan"[^>]*rel="next"/);
		expect(body).toContain('Previous person: ');
		expect(body).toContain('Next person: ');
		expect(body).toContain('2 of 3');
	});

	it('draws pictures as tiles in grid layout', () => {
		const { body } = render(ListPane, {
			props: {
				label: 'The library',
				layout: 'grid',
				items: [
					{ key: 'a', href: '/admin/media/a', title: 'A panel', thumb: '/media/a/640.jpg' },
					{ key: 'b', href: '/admin/media/b', title: 'A clip', meta: 'Video' }
				],
				current: 'a',
				children: detail
			}
		});
		expect(body.match(/class="tile/g)).toHaveLength(2);
		expect(body).toMatch(
			/href="\/admin\/media\/a"[^>]*class="tile[^"]*"[^>]*aria-current="page"|href="\/admin\/media\/a"[^>]*aria-current="page"/
		);
	});
});
