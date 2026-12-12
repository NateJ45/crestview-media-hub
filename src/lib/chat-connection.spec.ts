// What the connection bar says (src/lib/chat-connection.svelte.ts).
import { describe, expect, it } from 'vitest';
import { RECONNECT_AFTER_MS, barFor } from './chat-connection.svelte';

describe('barFor', () => {
	it('says nothing while all is well', () => {
		expect(barFor(true, false)).toBeNull();
	});
	it('says offline whenever the browser is offline, even if the socket is gone too', () => {
		expect(barFor(false, false)).toBe('offline');
		expect(barFor(false, true)).toBe('offline');
	});
	it('says reconnecting only for a dropped socket while the browser is online', () => {
		expect(barFor(true, true)).toBe('reconnecting');
		expect(RECONNECT_AFTER_MS).toBe(3_000);
	});
});
