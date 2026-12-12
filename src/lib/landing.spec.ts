import { describe, expect, it } from 'vitest';
import { guestLanding } from './landing.js';

describe('guestLanding', () => {
	it('lands an editor off the rota on All content (flow audit 8)', () => {
		expect(guestLanding(['guest', 'editor'])).toBe('/admin/content');
	});
	it('keeps church staff on the Church overview and the worship team on Worship', () => {
		expect(guestLanding(['guest', 'viewer'])).toBe('/admin/staff');
		expect(guestLanding(['guest', 'worship:lead'])).toBe('/worship-team');
	});
});
