import { describe, expect, it } from 'vitest';
import {
	frameSpace,
	hubGroups,
	hubSettingsHref,
	inLead,
	isHubPage,
	LEAD_LABELS,
	PLAN_SUNDAYS,
	leadGroups
} from './lead-nav';
import type { AnyRole } from './capabilities';

const coordinator = ['coordinator'] as AnyRole[];
const creativeLead = ['volunteer', 'creative:member', 'creative:lead'] as AnyRole[];
const staff = ['guest', 'viewer'] as AnyRole[];
const worshipLead = ['guest', 'worshipLead'] as AnyRole[];

describe('leaders lead from their own workspace', () => {
	it('draws a leader page that runs a team in the team frame', () => {
		expect(frameSpace(coordinator, '/admin')).toBe('team');
		expect(frameSpace(coordinator, '/admin/schedule')).toBe('team');
		expect(frameSpace(creativeLead, '/admin/creative')).toBe('team');
		expect(frameSpace(worshipLead, '/admin/wiki')).toBe('worship');
	});

	it('keeps Hub settings, and everything for someone with no workspace, in the hub frame', () => {
		expect(frameSpace(coordinator, '/admin/content')).toBe('hub');
		expect(frameSpace(coordinator, '/admin/setup')).toBe('hub');
		expect(frameSpace(coordinator, '/admin/report')).toBe('team');
		expect(inLead('/admin/health')).toBe(true);
		expect(frameSpace(staff, '/admin/staff')).toBe('hub');
		expect(isHubPage('/admin/switches')).toBe(true);
		expect(inLead('/admin/switches')).toBe(false);
		expect(inLead('/admin/roster')).toBe(true);
	});

	it('leaves the team pages as they were', () => {
		expect(frameSpace(coordinator, '/my')).toBe('team');
		expect(frameSpace(worshipLead, '/wiki')).toBe('worship');
	});

	it('gives the Lead group only the destinations that run a team, in their own words', () => {
		const av = leadGroups(coordinator, 'av');
		expect(av.map((g) => g.key)).toEqual(['today', 'schedule', 'people', 'academy', 'insights']);
		expect(av[0].label).toBe(LEAD_LABELS.today);
		// One rota page: Plan Sundays opens the full rota in edit mode; its tabs stay in /admin.
		expect(av.find((g) => g.key === 'schedule')?.href).toBe(PLAN_SUNDAYS);
		expect(av.find((g) => g.key === 'schedule')?.tabs[0]?.href).toBe('/admin/schedule');
		// Lead's Training opens the Academy's Team training (DESIGN.md "Team training").
		expect(av.find((g) => g.key === 'academy')?.href).toBe('/my/learn/team');
	});

	it('gives a Creative lead their own desk and nothing of AV', () => {
		const g = leadGroups(creativeLead, 'creative');
		expect(g[0].href).toBe('/admin/creative');
		expect(g.find((x) => x.key === 'schedule')?.href).toBe(PLAN_SUNDAYS);
		expect(g.find((x) => x.key === 'schedule')?.tabs[0]?.href).toBe('/admin/creative/schedule');
		expect(g.every((x) => !x.href.startsWith('/admin/schedule'))).toBe(true);
	});

	it('puts Content and Setup in Hub settings', () => {
		expect(hubGroups(coordinator).map((g) => g.key)).toEqual(['content', 'setup']);
		expect(hubSettingsHref(coordinator)).toBe('/admin/content');
		expect(leadGroups(['volunteer'] as AnyRole[], 'av')).toEqual([]);
		expect(hubSettingsHref(['volunteer'] as AnyRole[])).toBeNull();
	});
});
