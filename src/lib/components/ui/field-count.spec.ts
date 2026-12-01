import { describe, expect, it } from 'vitest';
import { counterFor } from './field-count';

describe('the field counter', () => {
	it('stays plain below 90%', () => {
		expect(counterFor(142, 400)).toEqual({ level: 'ok', text: '142 of 400' });
		expect(counterFor(359, 400).level).toBe('ok');
	});
	it('warns calmly from 90%', () => {
		expect(counterFor(360, 400)).toEqual({ level: 'near', text: '360 of 400, nearly full' });
		expect(counterFor(385, 400).text).toBe('385 of 400, nearly full');
	});
	it('says that is the most at the limit', () => {
		expect(counterFor(400, 400)).toEqual({ level: 'full', text: '400 of 400, that is the most' });
	});
	it('only goes over when the limit is not enforced', () => {
		expect(counterFor(420, 400)).toEqual({ level: 'over', text: '420 of 400, 20 too many' });
	});
	it('has no em-dashes', () => {
		for (const n of [0, 380, 400, 410]) expect(counterFor(n, 400).text).not.toContain('\u2014');
	});
});
