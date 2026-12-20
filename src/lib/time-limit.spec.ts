import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	SLOW_WORDS,
	SlowError,
	UPLOAD_LIMIT_MS,
	WRITE_LIMIT_MS,
	carriesFile,
	limitWrites,
	readPart,
	within
} from './time-limit.js';

const never = () => new Promise<never>(() => {});
const origin = 'https://hub.test';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('within', () => {
	it('hands back the answer, or the reason it failed', async () => {
		await expect(within(Promise.resolve(3), 100)).resolves.toBe(3);
		await expect(within(Promise.reject(new Error('no')), 100)).rejects.toThrow('no');
	});
	it('stops waiting once the time is up, in words a person can read', async () => {
		const got = within(never(), 100).catch((e: unknown) => e);
		await vi.advanceTimersByTimeAsync(100);
		const e = await got;
		expect(e).toBeInstanceOf(SlowError);
		expect((e as Error).message).toBe(SLOW_WORDS);
	});
});

describe('limitWrites', () => {
	/** When the wait ends, in ms; null when it is still waiting after ten minutes. */
	async function gaveUp(url: string, init?: RequestInit) {
		const inner = vi.fn(never);
		let at: number | null = null;
		const from = Date.now();
		limitWrites(inner as unknown as typeof fetch, origin)(url, init).catch(() => {
			at = Date.now() - from;
		});
		await vi.advanceTimersByTimeAsync(10 * 60_000);
		return { at, inner };
	}
	it('gives up on one of the hub’s own writes, and never cancels the request', async () => {
		const { at, inner } = await gaveUp('/my?/confirm', { method: 'POST', body: 'x' });
		expect(at).toBe(WRITE_LIMIT_MS);
		const [, init] = inner.mock.calls[0] as unknown as [string, RequestInit];
		expect(init.signal).toBeUndefined();
	});
	it('gives a post with a file longer', async () => {
		const body = new FormData();
		body.set('file', new Blob(['abc']), 'a.mp4');
		expect((await gaveUp('/admin/media', { method: 'POST', body })).at).toBe(UPLOAD_LIMIT_MS);
	});
	it('leaves reads and other sites alone', async () => {
		expect((await gaveUp('/my')).at).toBeNull();
		expect((await gaveUp('https://elsewhere.test/x', { method: 'POST' })).at).toBeNull();
	});
});

describe('carriesFile', () => {
	it('is for real files, not an empty file box', () => {
		const empty = new FormData();
		empty.set('name', 'Sam');
		empty.set('file', new Blob([]), '');
		expect(carriesFile(empty)).toBe(false);
		expect(carriesFile(JSON.stringify({}))).toBe(false);
		expect(carriesFile(new Uint8Array([1]))).toBe(true);
	});
});

describe('readPart', () => {
	it('reads JSON, and throws on a refusal or a wait that ran out', async () => {
		vi.stubGlobal('fetch', async () => Response.json({ rooms: [] }));
		await expect(readPart('/x')).resolves.toEqual({ rooms: [] });
		vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
		await expect(readPart('/x')).rejects.toThrow('500');
		vi.stubGlobal('fetch', never);
		const got = readPart('/x', 50).catch((e: unknown) => e);
		await vi.advanceTimersByTimeAsync(50);
		expect(await got).toBeInstanceOf(SlowError);
	});
});
