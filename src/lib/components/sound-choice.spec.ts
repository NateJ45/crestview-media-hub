import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import SoundChoice from './SoundChoice.svelte';

describe('SoundChoice', () => {
	it('never uses one fixed radio name: the menu holding it is in the page twice', () => {
		const { body } = render(SoundChoice, { props: {} });
		const names = [...body.matchAll(/name="([^"]+)"/g)].map((m) => m[1]);
		expect(new Set(names).size).toBe(1);
		expect(names[0]).toMatch(/^sound-.+/);
	});
});
