import { createRawSnippet, type Component } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ invalidateAll: async () => {} }));
const { default: Streamed } = await import('./Streamed.svelte');
const { default: Skeleton } = await import('./Skeleton.svelte');
const { default: Button } = await import('./Button.svelte');

const words = (t: string) => createRawSnippet(() => ({ render: () => `<b>${t}</b>` }));
const body = (c: unknown, props: Record<string, unknown>): string =>
	render(c as Component<Record<string, unknown>>, { props }).body;
const count = (html: string, bit: string) => html.split(bit).length - 1;

describe('Streamed, in the page the server sends', () => {
	const children = words('The list');
	it('draws its outline while the part is on its way, never an empty space', () => {
		const html = body(Streamed, { value: new Promise(() => {}), children, label: 'Loading it' });
		expect(html).toContain('Loading it');
		expect(html).toContain('class="sk ');
		expect(html).not.toContain('The list');
		const own = body(Streamed, {
			value: new Promise(() => {}),
			children,
			outline: words('Its own shape')
		});
		expect(own).toContain('Its own shape');
	});
	it('draws the part when it is there, and says so with a retry when it failed', () => {
		expect(body(Streamed, { value: ['a'], children })).toContain('The list');
		const bad = body(Streamed, { value: null, children, words: 'It did not load.' });
		expect(bad).toContain('It did not load.');
		expect(bad).toContain('Try again');
		expect(bad).not.toContain('The list');
	});
});

describe('Skeleton', () => {
	it('is in the server page with no delay, and waits with one', () => {
		expect(body(Skeleton, { delay: 0 })).toContain('class="sk ');
		expect(body(Skeleton, {})).not.toContain('class="sk ');
	});
	it('draws one row per line for a list of titles', () => {
		const rows = (n: number) =>
			count(body(Skeleton, { variant: 'words', lines: n, delay: 0 }), 'class="sk ');
		expect(rows(4)).toBe(4 * rows(1));
	});
});

describe('a busy Button', () => {
	const children = words('Reload');
	it('keeps its label for width and name, apart from the spinner', () => {
		const html = body(Button, { children, busy: true });
		expect(html).toContain('aria-busy="true"');
		expect(html).toContain('disabled');
		// Once unseen for the width, once to be read; the spinner is laid over, never beside the first.
		expect(count(html, 'Reload')).toBe(2);
		expect(html.indexOf('aria-hidden="true"><!--')).toBeLessThan(html.indexOf('class="over'));
		expect(count(body(Button, { children }), 'Reload')).toBe(1);
	});
	it('puts the spinner in the place of an icon when there is one', () => {
		const html = body(Button, { children, busy: true, icon: 'check' });
		expect(html).toContain('class="spin');
		expect(html).not.toContain('class="over');
		expect(html).not.toContain('<svg');
	});
});
