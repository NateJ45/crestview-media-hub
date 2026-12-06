import { describe, expect, it } from 'vitest';
import { DRILLS, DRILL_IDS } from './drills.js';
import { SHELVES, drillShelves } from './shelves.js';

describe('practice shelves', () => {
	it('puts every drill on exactly one shelf', () => {
		const ids = SHELVES.flatMap((s) => s.ids);
		expect(new Set(ids).size).toBe(ids.length);
		expect([...ids].sort()).toEqual([...DRILL_IDS].sort());
	});

	it('loses no drill the shelves do not name', () => {
		const extra = { ...DRILLS[0], id: 'on-cue' as const };
		const shelves = drillShelves([...DRILLS.filter((d) => d.id !== 'on-cue'), extra]);
		expect(shelves.flatMap((s) => s.drills).length).toBe(DRILLS.length);
	});

	it('leaves out a shelf with nothing on it', () => {
		const only = drillShelves(DRILLS.filter((d) => d.id === 'on-cue'));
		expect(only.map((s) => s.id)).toEqual(['slides']);
	});
});
