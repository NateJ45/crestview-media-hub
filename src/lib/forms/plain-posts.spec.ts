import { describe, expect, it, vi } from 'vitest';
import { NETWORK_WORDS } from './enhance.js';
import { plainPost, plainPosts } from './plain-posts.js';
import { SLOW_WORDS, SlowError } from '#lib/time-limit.js';

const URL_ = 'https://hub.test/my/todos?/add';
const post = { method: 'POST', headers: { 'x-sveltekit-action': 'true' } };
const lost = (e: unknown) => vi.fn(() => Promise.reject(e)) as unknown as typeof fetch;

describe('a plain form whose post got no answer', () => {
	it('is refused with the words for a wait that ran out, which SvelteKit can read', async () => {
		const say = vi.fn();
		const p = plainPosts(lost(new SlowError()), say);
		p.expect(URL_);
		const res = await p.fetch(URL_, post);
		expect(res.status).toBe(503);
		// The shape a hub action answers in: `data` is packed the way SvelteKit packs it.
		const said = JSON.parse(await res.text());
		expect(said.type).toBe('failure');
		expect(JSON.parse(said.data)).toEqual([{ message: 1 }, SLOW_WORDS]);
		expect(say).toHaveBeenCalledExactlyOnceWith(SLOW_WORDS);
	});

	it('says nothing was saved when the signal went', async () => {
		const say = vi.fn();
		const p = plainPosts(lost(new TypeError('Failed to fetch')), say);
		p.expect(URL_);
		await p.fetch(new URL(URL_), post);
		expect(say).toHaveBeenCalledWith(NETWORK_WORDS);
	});

	it('leaves every other post to say it itself', async () => {
		const say = vi.fn();
		const p = plainPosts(lost(new SlowError()), say);
		await expect(p.fetch(URL_, post)).rejects.toThrow(SlowError);
		p.expect(URL_);
		await expect(p.fetch(URL_, { method: 'POST' })).rejects.toThrow(SlowError);
		await expect(p.fetch('https://hub.test/other?/x', post)).rejects.toThrow(SlowError);
		expect(say).not.toHaveBeenCalled();
	});

	it('lets a cancelled post be cancelled, and an answer through untouched', async () => {
		const p = plainPosts(lost(new DOMException('stop', 'AbortError')), vi.fn());
		p.expect(URL_);
		await expect(p.fetch(URL_, post)).rejects.toThrow('stop');
		const answer = new Response('{}');
		const q = plainPosts((() => Promise.resolve(answer)) as typeof fetch, vi.fn());
		q.expect(URL_);
		expect(await q.fetch(URL_, post)).toBe(answer);
	});
});

describe('plainPost', () => {
	const el = (attrs: Record<string, string>) =>
		({
			getAttribute: (k: string) => attrs[k] ?? null,
			hasAttribute: (k: string) => k in attrs,
			ownerDocument: { baseURI: 'https://hub.test/my/todos' }
		}) as unknown as HTMLFormElement;

	it('reads the address the way the browser does, the pressed button first', () => {
		const form = el({ method: 'POST', action: '?/add' });
		expect(plainPost(form, null)).toBe(URL_);
		expect(plainPost(form, el({ formaction: '?/drop' }))).toBe('https://hub.test/my/todos?/drop');
	});

	it('passes over a search form and a form with its own busy state', () => {
		expect(plainPost(el({ action: '/search' }), null)).toBeNull();
		expect(plainPost(el({ method: 'POST', 'data-own-busy': '' }), null)).toBeNull();
	});
});
