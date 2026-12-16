import { describe, expect, it } from 'vitest';
import type { AnyRole } from './capabilities';
import { placeOf } from './main-nav';

// The index of every leader page has a back link that says "Needs you", so the bar lights it
// (it lit Team before, 2026-12-15).
describe('placeOf for the all-leader-pages index', () => {
	it('lights Needs you for a leader', () => {
		const lead = ['volunteer', 'av:member', 'av:lead', 'coordinator'] as AnyRole[];
		expect(placeOf(lead, '/admin/all')).toBe('needs');
	});
	it('keeps another leader page under Team', () => {
		const lead = ['volunteer', 'av:member', 'av:lead', 'coordinator'] as AnyRole[];
		expect(placeOf(lead, '/admin/roles')).not.toBe('needs');
	});
});
