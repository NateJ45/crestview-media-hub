// The drawn picture of each block type: every type has one, in a known group, and every
// shape stays inside the 48 by 32 drawing.
import { describe, expect, it } from 'vitest';
import { BLOCK_PICTURES, PICTURE_GROUPS } from './picture';
import { BLOCK_TYPES } from './registry';

describe('block pictures', () => {
	it('draws every block type, and nothing else', () => {
		expect(Object.keys(BLOCK_PICTURES).sort()).toEqual([...BLOCK_TYPES].sort());
	});

	it('puts every type in a group the picker lists', () => {
		const groups = new Set(PICTURE_GROUPS.map((g) => g.id));
		for (const type of BLOCK_TYPES) expect(groups.has(BLOCK_PICTURES[type].group)).toBe(true);
	});

	it('keeps every shape inside the drawing', () => {
		for (const type of BLOCK_TYPES) {
			const { shapes } = BLOCK_PICTURES[type];
			expect(shapes.length, type).toBeGreaterThan(0);
			for (const [, x, y, w, h] of shapes) {
				expect(x, type).toBeGreaterThanOrEqual(0);
				expect(y, type).toBeGreaterThanOrEqual(0);
				expect(w, type).toBeGreaterThan(0);
				expect(h, type).toBeGreaterThan(0);
				expect(x + w, type).toBeLessThanOrEqual(48);
				expect(y + h, type).toBeLessThanOrEqual(32);
			}
		}
	});
});
