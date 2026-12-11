import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { marksPending, OWN_BUSY } from './pending.svelte.js';

/** Just enough of an element for marksPending. */
const el = (attrs: Record<string, string>) =>
	({
		getAttribute: (k: string) => attrs[k] ?? null,
		hasAttribute: (k: string) => k in attrs
	}) as unknown as HTMLFormElement;

describe('marksPending: which submits show a pending button', () => {
	it('marks a plain POST form', () => {
		expect(marksPending(el({ method: 'POST' }), el({}))).toBe(true);
		expect(marksPending(el({ method: 'post' }), el({}))).toBe(true);
	});

	it('leaves GET forms (a search box: the visit shows itself) and forms with no submitter', () => {
		expect(marksPending(el({}), el({}))).toBe(false);
		expect(marksPending(el({ method: 'get' }), el({}))).toBe(false);
		expect(marksPending(el({ method: 'post' }), null)).toBe(false);
	});

	it('leaves forms that draw their own busy state', () => {
		expect(marksPending(el({ method: 'post', [OWN_BUSY]: '' }), el({}))).toBe(false);
		expect(marksPending(el({ method: 'post' }), el({ 'aria-busy': 'true' }))).toBe(false);
	});
});

describe('the frame wires it once', () => {
	it('AppShell watches submits and settles them when the page answers', () => {
		const shell = readFileSync('src/lib/components/AppShell.svelte', 'utf8');
		expect(shell).toContain('watchSubmits(document)');
		// untrack: settling reads the pending set; tracked, it would clear each mark at once.
		expect(shell).toContain('untrack(settlePending)');
	});

	it('busyEnhance marks its forms so they keep their own Button busy', () => {
		expect(readFileSync('src/lib/forms/enhance.ts', 'utf8')).toContain(
			'node.setAttribute?.(OWN_BUSY'
		);
	});
});
