import { describe, expect, it } from 'vitest';
import { rolesOf } from '#lib/capabilities.js';
import { leaderLandingFor, startFor } from './access';

// Flow audit package 5: a leader lands on their team's Needs you after signing in; everyone else
// keeps their home. /my stays a page anyone on the rota may open.
describe('startFor', () => {
	it('sends an AV leader and an admin to the Leaders overview', () => {
		expect(startFor({ role: 'coordinator', roles: rolesOf('coordinator') })).toBe('/admin');
		expect(startFor({ role: 'admin', roles: rolesOf('admin') })).toBe('/admin');
	});

	it('sends a Creative-only leader to the Creative desk and a worship-only leader home', () => {
		expect(
			startFor({ role: 'volunteer', roles: rolesOf('volunteer', [], ['creative:lead']) })
		).toBe('/admin/creative');
		expect(startFor({ role: 'volunteer', roles: rolesOf('volunteer', [], ['worship:lead']) })).toBe(
			'/worship-team'
		);
	});

	it('keeps a volunteer on /my and a band-only volunteer on the Worship home', () => {
		expect(startFor({ role: 'volunteer', roles: rolesOf('volunteer', [], ['av:member']) })).toBe(
			'/my'
		);
		expect(leaderLandingFor({ role: 'volunteer', roles: rolesOf('volunteer') })).toBeNull();
		expect(
			startFor({ role: 'volunteer', roles: rolesOf('volunteer', [], ['worship:member']) })
		).toBe('/worship-team');
	});
});
