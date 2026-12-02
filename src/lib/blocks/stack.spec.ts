import { describe, expect, it } from 'vitest';
import { enterProgress, panelPose, retireProgress } from './stack';

describe('stacked panels', () => {
	it('retires a panel as the next one comes up to where panels stick', () => {
		expect(retireProgress(900, 100, 900)).toBe(0);
		expect(retireProgress(500, 100, 900)).toBe(0.5);
		expect(retireProgress(100, 100, 900)).toBe(1);
		expect(retireProgress(-40, 100, 900)).toBe(1);
		expect(retireProgress(400, 900, 900)).toBe(0);
	});
	it('grows a panel in over the lower 60% of the screen', () => {
		expect(enterProgress(1000, 1000)).toBe(0);
		expect(enterProgress(400, 1000)).toBe(1);
		expect(enterProgress(700, 1000)).toBe(0.5);
		expect(enterProgress(10, 0)).toBe(1);
	});
	it('poses: full size at rest, tipped, smaller and gone once retired', () => {
		expect(panelPose(1, 0)).toEqual({ scale: 1, y: -0, tilt: 0, opacity: 1, veil: 0 });
		expect(panelPose(0, 0, true).scale).toBe(0.86);
		expect(panelPose(0, 0).scale).toBe(0.92);
		const gone = panelPose(1, 1);
		expect(gone.opacity).toBe(0);
		expect(gone.tilt).toBe(16);
		expect(gone.scale).toBe(0.92);
		expect(gone.veil).toBe(0.55);
		expect(panelPose(1, 0.5).opacity).toBe(1);
	});
});
