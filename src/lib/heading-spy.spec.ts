import { describe, expect, it } from 'vitest';
import { currentHeading } from './heading-spy.js';

const at = (...tops: number[]) => tops.map((top, i) => ({ id: `h${i + 1}`, top }));

describe('currentHeading', () => {
	it('is empty with no headings', () => {
		expect(currentHeading([], 120)).toBe('');
	});
	it('marks the first heading before any has reached the line', () => {
		expect(currentHeading(at(300, 900, 1500), 120)).toBe('h1');
	});
	it('marks the last heading that has passed the line', () => {
		expect(currentHeading(at(-800, -200, 400), 120)).toBe('h2');
		expect(currentHeading(at(-800, 120, 400), 120)).toBe('h2');
	});
	it('marks the last heading at the end of the page', () => {
		expect(currentHeading(at(-800, 200, 500), 120, true)).toBe('h3');
	});
});
