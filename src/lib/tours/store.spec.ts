import { describe, expect, it } from 'vitest';
import { autoWelcome } from './rules.js';
import { tourStore } from './store.svelte.js';

describe('the screen copy of the tour state', () => {
	it('keeps "brand new", so the welcome tour can still start', () => {
		const state = tourStore.view({ off: false, seen: {}, live: false, fresh: true });
		expect(state.fresh).toBe(true);
		expect(autoWelcome('/my', 'team', ['volunteer'], state)).not.toBeNull();
	});
});
