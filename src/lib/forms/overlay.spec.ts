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
const { NETWORK_WORDS, busyEnhance } = await import('./enhance.js');
const { Overlay } = await import('./overlay.svelte.js');
const { toast } = await import('#lib/toast.svelte.js');
const { shownTicks } = await import('#lib/components/shoots/shot-marks.js');
const { roomMarks, withMarks } = await import('#lib/chat-marks.svelte.js');

/** Post one form through busyEnhance: returns what the page showed while it was out. */
async function post<T>(
	o: InstanceType<typeof Overlay<T>>,
	key: string,
	value: T | ((f: FormData) => T),
	result: unknown,
	stored: T,
	fields = new FormData()
) {
	toast.clear();
	const after = vi.fn();
	busyEnhance({} as HTMLFormElement, o.enhance(key, value, { after }));
	const done = seen.submit!({ cancel() {}, formData: fields }) as (r: unknown) => Promise<void>;
	const during = o.shown(key, stored);
	const update = vi.fn(async () => {});
	await done({ result, update });
	return { during, afterwards: o.shown(key, stored), after, update };
}

describe('Overlay with busyEnhance', () => {
	it('shows the tap before the post answers and drops it once the data has reloaded', async () => {
		const o = new Overlay<boolean>();
		const r = await post(o, 'step-1', true, { type: 'success', status: 200 }, false);
		expect(r.during).toBe(true);
		expect(r.update).toHaveBeenCalledOnce();
		expect(r.after).toHaveBeenCalledOnce();
		// Nothing pending: the page draws what the reloaded data holds.
		expect(o.has('step-1')).toBe(false);
		expect(r.afterwards).toBe(false);
		expect(toast.items).toEqual([]);
	});

	it('puts the stored value back and says why when the hub refuses', async () => {
		const o = new Overlay<boolean>();
		const r = await post(
			o,
			'step-1',
			true,
			{ type: 'failure', status: 409, data: { message: 'That seat is not yours any more.' } },
			false
		);
		expect(r.during).toBe(true);
		expect(r.afterwards).toBe(false);
		expect(r.update).not.toHaveBeenCalled();
		expect(toast.items.map((t) => [t.message, t.tone])).toEqual([
			['That seat is not yours any more.', 'error']
		]);
	});

	it('puts it back with the connection words when the post never arrives', async () => {
		const o = new Overlay<boolean>();
		const r = await post(o, 'k', true, { type: 'error', error: { message: '', status: 0 } }, false);
		expect(r.afterwards).toBe(false);
		expect(toast.items.map((t) => t.message)).toEqual([NETWORK_WORDS]);
	});

	it('reads the value from the posted fields (a form with several answers)', async () => {
		const o = new Overlay<string | null>();
		const fields = new FormData();
		fields.set('answer', 'no');
		const r = await post(
			o,
			'2026-12-13',
			(f) => (f.get('answer') === 'clear' ? null : String(f.get('answer'))),
			{ type: 'success', status: 200 },
			'yes',
			fields
		);
		expect(r.during).toBe('no');
		expect(r.afterwards).toBe('yes');
	});

	it('runs the caller’s own optimistic step and its put back too', async () => {
		const o = new Overlay<boolean>();
		const mine = vi.fn();
		const back = vi.fn();
		busyEnhance(
			{} as HTMLFormElement,
			o.enhance('k', true, {
				optimistic: () => {
					mine();
					return back;
				}
			})
		);
		const done = seen.submit!({ cancel() {}, formData: new FormData() }) as (
			r: unknown
		) => Promise<void>;
		expect(mine).toHaveBeenCalledOnce();
		await done({ result: { type: 'failure', status: 400 }, update: async () => {} });
		expect(back).toHaveBeenCalledOnce();
	});
});

describe('Overlay.run (posts made with fetch)', () => {
	it('shows the value while the send runs and clears it after', async () => {
		const o = new Overlay<boolean>();
		let during: boolean | undefined;
		const ok = await o.run('a', true, async () => {
			during = o.shown('a', false);
		});
		expect(ok).toBe(true);
		expect(during).toBe(true);
		expect(o.has('a')).toBe(false);
	});

	it('puts it back with the refusal words, or the connection words for a lost fetch', async () => {
		toast.clear();
		const o = new Overlay<boolean>();
		expect(
			await o.run('a', true, async () => {
				throw new Error('That swap has changed.');
			})
		).toBe(false);
		expect(o.shown('a', false)).toBe(false);
		await o.run('b', true, async () => {
			throw new TypeError('Failed to fetch');
		});
		expect(toast.items.map((t) => [t.message, t.tone])).toEqual([
			['That swap has changed.', 'error'],
			[NETWORK_WORDS, 'error']
		]);
	});
});

describe('shownTicks', () => {
	it('lays pending ticks over the stored ones, for one shoot only', () => {
		const o = new Overlay<boolean>();
		o.pending['s1|wide'] = true;
		o.pending['s1|close'] = false;
		o.pending['s2|wide'] = false;
		const stored = { close: { who: 'Sam', mine: false }, hands: { who: 'Pat', mine: false } };
		expect(shownTicks(stored, o, 's1|')).toEqual({
			wide: { who: 'You', mine: true },
			hands: { who: 'Pat', mine: false }
		});
		// The stored object is never changed.
		expect(stored.close).toEqual({ who: 'Sam', mine: false });
	});
});

describe('withMarks', () => {
	it('draws a room being marked with its new count and leaves the rest', () => {
		roomMarks.pending['crew'] = 0;
		const rows = [
			{ id: 'crew', unread: 4 },
			{ id: 'all', unread: 2 }
		];
		expect(withMarks(rows)).toEqual([
			{ id: 'crew', unread: 0 },
			{ id: 'all', unread: 2 }
		]);
		delete roomMarks.pending['crew'];
		expect(withMarks(rows)).toEqual(rows);
	});
});
