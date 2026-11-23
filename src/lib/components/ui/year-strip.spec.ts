// YearStrip markup: one list item per day with its words, a key naming only the states shown.
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import YearStrip from './YearStrip.svelte';

describe('YearStrip', () => {
	it('names every day and marks the next one', () => {
		const { body } = render(YearStrip, {
			props: {
				label: 'Your service days in 2026',
				today: '2026-03-10',
				days: [
					{ date: '2026-03-01', state: 'served' },
					{ date: '2026-03-08', state: 'off' },
					{ date: '2026-03-15', state: 'ahead' },
					{ date: '2026-03-22', state: 'ahead' }
				]
			}
		});
		expect(body).toMatch(/<ol[^>]*aria-label="Your service days in 2026"/);
		expect(body.match(/<li class="b /g)).toHaveLength(4);
		expect(body).toContain('Mar 1: Served');
		expect(body).toContain('Mar 15: On the rota, the next one');
		// The key lists only the states that appear, in words.
		expect(body).toMatch(/aria-label="Key"/);
		expect(body).toContain('Not on');
		expect(body).not.toContain('Away');
	});
});
