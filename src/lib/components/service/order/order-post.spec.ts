import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/forms', () => ({ deserialize: JSON.parse }));
vi.mock('$app/navigation', () => ({ invalidateAll: async () => {}, goto: async () => {} }));
const { postOrder, wasSlow, whyNot } = await import('./order-post.js');
const { SLOW_WORDS, SlowError } = await import('#lib/time-limit.js');
const at = { date: '2026-12-27', serviceId: 's1', service: 'Contemporary' };

describe('why a post of the order did not go through', () => {
	it('never says a send failed when the hub was only slow', async () => {
		vi.stubGlobal('fetch', () => Promise.reject(new SlowError()));
		const r = await postOrder('orderSend', at);
		expect(whyNot(r)).toBe(SLOW_WORDS);
		expect(wasSlow(r)).toBe(true);
	});
	it('says the connection was lost when it was', async () => {
		vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
		const r = await postOrder('orderSend', at);
		expect(whyNot(r)).toContain('Check your connection');
		expect(wasSlow(r)).toBe(false);
	});
	it("passes on the hub's own words, and has some when there are none", () => {
		expect(
			whyNot({ type: 'failure', status: 400, location: '', data: { message: 'Pick a song.' } })
		).toBe('Pick a song.');
		expect(whyNot({ type: 'failure', status: 400, location: '' })).toBe(
			'That did not work. Try again.'
		);
	});
});
