import { describe, expect, it } from 'vitest';
import { footPose } from './footer';

describe('footer pose', () => {
	it('leaves the page alone until the footer comes up', () => {
		const p = footPose(1000, 500, 900, 1200, 40);
		expect(p).toEqual({ p: 0, scale: 1, radius: 0, lift: -1 });
	});
	it('shrinks the page to the gutters and rounds it once the footer is in', () => {
		const p = footPose(400, 500, 900, 1000, 50);
		expect(p.p).toBe(1);
		expect(p.scale).toBe(0.9);
		expect(p.radius).toBe(32);
		expect(p.lift).toBe(0);
	});
	it('caps the run at 90% of the screen for a tall footer', () => {
		expect(footPose(900 - 405, 2000, 900, 1000, 50).p).toBe(0.5);
	});
	it('never grows a page narrower than its gutters', () => {
		expect(footPose(0, 100, 900, 20, 16).scale).toBe(1);
	});
});
