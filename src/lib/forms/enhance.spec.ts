import { describe, expect, it, vi } from 'vitest';

// The enhance mock keeps the submit function, so a test can play a post through busyEnhance.
const seen = vi.hoisted(() => ({ submit: null as null | ((input: unknown) => unknown) }));
vi.mock('$app/forms', () => ({
	enhance: (_node: unknown, fn: (input: unknown) => unknown) => {
		seen.submit = fn;
		return { destroy() {} };
	},
	deserialize: JSON.parse
}));
vi.mock('$app/navigation', () => ({ invalidateAll: async () => {} }));
const {
	NETWORK_WORDS,
	ROLLBACK_WORDS,
	busyEnhance,
	lostWords,
	postAction,
	rollbackWords,
	toastFor
} = await import('./enhance.js');
const { SLOW_WORDS, SlowError, WRITE_LIMIT_MS } = await import('#lib/time-limit.js');
const { toast } = await import('#lib/toast.svelte.js');

describe('rollbackWords', () => {
	it('keeps a success or redirect, and gives words for anything else', () => {
		const at = { location: '/' } as const;
		expect(rollbackWords({ ...at, type: 'success', status: 200 })).toBeNull();
		expect(rollbackWords({ ...at, type: 'redirect', status: 303 })).toBeNull();
		expect(
			rollbackWords({ ...at, type: 'failure', status: 409, data: { message: 'Changed.' } })
		).toBe('Changed.');
		expect(rollbackWords({ ...at, type: 'failure', status: 400 })).toBe(ROLLBACK_WORDS);
		expect(rollbackWords({ type: 'error', error: { message: '', status: 0 } })).toBe(NETWORK_WORDS);
		expect(
			rollbackWords({
				type: 'error',
				status: 500,
				error: { message: 'Internal Error', status: 500 }
			})
		).toBe(ROLLBACK_WORDS);
	});
});

describe('busyEnhance optimistic', () => {
	async function play(result: unknown) {
		toast.clear();
		const putBack = vi.fn();
		const optimistic = vi.fn(() => putBack);
		const update = vi.fn(async () => {});
		busyEnhance({} as HTMLFormElement, { optimistic });
		const done = seen.submit!({ cancel() {} }) as (r: unknown) => Promise<void>;
		expect(optimistic).toHaveBeenCalledOnce();
		await done({ result, update });
		return { putBack, update };
	}

	it('puts the change back with an error toast when the action refuses', async () => {
		const { putBack, update } = await play({
			type: 'failure',
			status: 409,
			data: { message: 'Your row changed.' }
		});
		expect(putBack).toHaveBeenCalledOnce();
		expect(update).not.toHaveBeenCalled();
		expect(toast.items.map((t) => [t.message, t.tone])).toEqual([['Your row changed.', 'error']]);
	});

	it('keeps the change and applies the result on success', async () => {
		const { putBack, update } = await play({ type: 'success', status: 200 });
		expect(putBack).not.toHaveBeenCalled();
		expect(update).toHaveBeenCalledOnce();
		expect(toast.items).toEqual([]);
	});
});

describe('toastFor', () => {
	it('uses the action words on success, or the fallback, or nothing', () => {
		const ok = { type: 'success', status: 200, location: '/' } as const;
		expect(toastFor({ ...ok, data: { message: 'Saved.' } })).toEqual({
			message: 'Saved.',
			tone: 'ok'
		});
		expect(toastFor(ok, 'Done.')).toEqual({ message: 'Done.', tone: 'ok' });
		expect(toastFor(ok)).toBeNull();
	});

	it('turns a refusal message or problem into an error, and ignores non-words', () => {
		const no = { type: 'failure', status: 400, location: '/' } as const;
		expect(toastFor({ ...no, data: { message: 'Too long.' } })?.tone).toBe('error');
		expect(toastFor({ ...no, data: { problem: 'Not allowed.' } })?.message).toBe('Not allowed.');
		expect(toastFor({ ...no, data: { problem: { field: 'x' } } })).toBeNull();
	});

	it('says redirects only when given words, and network errors in plain words', () => {
		expect(toastFor({ type: 'redirect', status: 303, location: '/x' })).toBeNull();
		expect(toastFor({ type: 'redirect', status: 303, location: '/x' }, 'Sent.')?.message).toBe(
			'Sent.'
		);
		expect(toastFor({ type: 'error', error: { message: '', status: 500 } })?.message).toBe(
			NETWORK_WORDS
		);
	});
});

describe('postAction', () => {
	const answer = (body: unknown) =>
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(JSON.stringify(body)))
		);

	it('posts the fields and resolves on success', async () => {
		answer({ type: 'success', status: 200 });
		await expect(postAction('/my?/confirm', { id: 'a' })).resolves.toBeUndefined();
		const [url, init] = vi.mocked(fetch).mock.calls[0];
		expect(url).toBe('/my?/confirm');
		expect((init?.body as FormData).get('id')).toBe('a');
	});

	it('throws the refusal words, or the network words', async () => {
		answer({ type: 'failure', status: 409, data: { message: 'The rota changed.' } });
		await expect(postAction('/my?/confirm', {})).rejects.toThrow('The rota changed.');
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Promise.reject(new Error('down')))
		);
		await expect(postAction('/my?/confirm', {})).rejects.toThrow(NETWORK_WORDS);
	});
});

describe('busyEnhance and a post with no answer', () => {
	it('puts the change back, says it may have saved, and frees the button', async () => {
		vi.useFakeTimers();
		toast.clear();
		const putBack = vi.fn();
		const busy = vi.fn();
		busyEnhance({} as HTMLFormElement, { optimistic: () => putBack, busy });
		const done = seen.submit!({ cancel() {}, formData: new FormData() }) as (
			r: unknown
		) => Promise<void>;
		vi.setSystemTime(Date.now() + WRITE_LIMIT_MS);
		await done({ result: { type: 'error', error: { message: '' } }, update: vi.fn() });
		vi.useRealTimers();
		expect(putBack).toHaveBeenCalledOnce();
		expect(toast.items.map((t) => t.message)).toEqual([SLOW_WORDS]);
		expect(busy.mock.calls).toEqual([[true], [false]]);
	});
	it('tells a wait that ran out from a lost connection', () => {
		expect(lostWords(new SlowError())).toBe(SLOW_WORDS);
		expect(lostWords(new TypeError('Failed to fetch'))).toBe(NETWORK_WORDS);
	});
});
