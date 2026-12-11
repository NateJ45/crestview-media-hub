// The frame's streamed values (frame-stream.svelte.ts): a plain value as it is, a streamed one once
// it arrives, the last one meanwhile (per person), and the rail's chip from the awaited part.
import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ browser: true }));
const { frameValue, framePending, railNow } = await import('./frame-stream.svelte.js');

const later = <T>() => {
	let resolve!: (v: T) => void;
	const p = new Promise<T>((r) => (resolve = r));
	return { p, resolve };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('frameValue', () => {
	it('gives a plain value as it is', () => {
		expect(frameValue({ forYou: 3 }, 'forYou')).toBe(3);
		expect(framePending({ forYou: 3 }, 'forYou')).toBe(false);
	});

	it('is undefined until a streamed value arrives, then the value', async () => {
		const { p, resolve } = later<number>();
		const data = { rota: 'Sam', forYou: p };
		expect(frameValue(data, 'forYou')).toBeUndefined();
		expect(framePending(data, 'forYou')).toBe(true);
		resolve(4);
		await tick();
		expect(frameValue(data, 'forYou')).toBe(4);
	});

	it('keeps the last value while a refresh is on its way, and only for the same person', async () => {
		const first = later<number>();
		frameValue({ rota: 'Pat', chatUnread: first.p }, 'chatUnread');
		first.resolve(2);
		await tick();
		const again = later<number>();
		expect(frameValue({ rota: 'Pat', chatUnread: again.p }, 'chatUnread')).toBe(2);
		// A guardian looking at a child's hub is another frame: no count carried over.
		expect(frameValue({ rota: 'Jordan', chatUnread: again.p }, 'chatUnread')).toBeUndefined();
	});
});

describe('railNow', () => {
	it('draws the chip from the awaited part while the rest is pending', () => {
		const sunday = {
			id: 's1',
			date: '2026-12-13',
			role: 'Sound',
			more: 0,
			time: '9:30',
			confirmed: false
		};
		const now = railNow({ rota: 'Lee', railSunday: sunday, rail: new Promise(() => {}) });
		expect(now).toMatchObject({ sunday, pending: true, forYou: 0, needs: null });
	});

	it('is undefined on a page without the rail', () => {
		expect(railNow({ rota: 'Lee' })).toBeUndefined();
	});
});
