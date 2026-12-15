import { describe, expect, it } from 'vitest';
import {
	frameSpace,
	hubGroups,
	hubSettingsHref,
	inLead,
	isHubPage,
	LEAD_LABELS,
	PLAN_SUNDAYS,
	leadGroups,
	pageSpace,
	preferredSpace,
	teamOnlyPage,
	worshipLeadGroups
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
		expect(av.map((g) => g.key)).toEqual([
			'today',
			'schedule',
			'people',
			'academy',
			'booth',
			'insights'
		]);
		expect(av[0].label).toBe(LEAD_LABELS.today);
		// One rota page: Plan Sundays opens the full rota in edit mode; its tabs stay in /admin.
		expect(av.find((g) => g.key === 'schedule')?.href).toBe(PLAN_SUNDAYS);
		expect(av.find((g) => g.key === 'schedule')?.tabs[0]?.href).toBe('/admin/draft');
		// Lead's Training opens the Academy's Team training (DESIGN.md "Team training").
		expect(av.find((g) => g.key === 'academy')?.href).toBe('/my/learn/team');
	});

	it('gives a Creative lead their own desk and nothing of AV', () => {
		const g = leadGroups(creativeLead, 'creative');
		expect(g[0].href).toBe('/admin/creative');
		expect(g.find((x) => x.key === 'schedule')?.href).toBe(PLAN_SUNDAYS);
		expect(g.find((x) => x.key === 'schedule')?.tabs[0]?.href).toBe('/admin/events');
		expect(g.every((x) => !x.href.startsWith('/admin/schedule'))).toBe(true);
	});

	it('puts Content and Setup in Hub settings', () => {
		expect(hubGroups(coordinator).map((g) => g.key)).toEqual(['content', 'setup']);
		expect(hubSettingsHref(coordinator)).toBe('/admin/content');
		expect(leadGroups(['volunteer'] as AnyRole[], 'av')).toEqual([]);
		expect(hubSettingsHref(['volunteer'] as AnyRole[])).toBeNull();
	});

	it('leads the band from the Worship workspace, never from AV Plan Sundays (2026-12-10)', () => {
		const admin = ['admin'] as AnyRole[];
		// The band desk draws in the Worship frame for anyone who stands in Worship.
		expect(frameSpace(admin, '/admin/worship/band')).toBe('worship');
		expect(frameSpace(admin, '/admin/worship/band/choir')).toBe('worship');
		expect(frameSpace(coordinator, '/admin/worship/band')).toBe('worship');
		expect(frameSpace(worshipLead, '/admin/worship/band/people')).toBe('worship');
		// Worship documents and the way to the usual order are led from Worship too (2026-12-12).
		expect(frameSpace(admin, '/admin/worship')).toBe('worship');
		expect(leadGroups(admin, 'av').some((g) => g.key === 'order')).toBe(false);
		expect(worshipLeadGroups(worshipLead).some((g) => g.key === 'order')).toBe(true);
		expect(inLead('/admin/worship/band')).toBe(true);
		// AV's Lead group has no band; Worship's leads with it, every view as a tab.
		expect(leadGroups(admin, 'av').some((g) => g.key === 'band')).toBe(false);
		const w = worshipLeadGroups(admin);
		expect(w.map((g) => g.label)).toEqual(['Band rota', 'Order of worship']);
		// Two places, each with its views (docs/LEADER-PAGES-PLAN.md step 4).
		expect(w[0].tabs.map((t) => t.label)).toEqual(['Band rota', 'Band people']);
		expect(w[0].tabs[1].children?.map((c) => c.label)).toEqual(['People', 'Choir', 'Sign-ups']);
		// A worship leader with no Sundays also leads their other pages from here, in worship words.
		const off = worshipLeadGroups(['guest', 'worshipLead', 'worship:lead'] as AnyRole[]);
		expect(off.map((g) => g.label)).toEqual([
			'Band rota',
			'Order of worship',
			// Today holds only the news for them, so it wears that name, never "Needs you".
			'Team news',
			'Events',
			'Guides',
			'Team health',
			'Your team'
		]);
		// Nothing for a band member or someone outside Worship.
		expect(worshipLeadGroups(['guest', 'worship', 'worship:member'] as AnyRole[])).toEqual([]);
		expect(worshipLeadGroups(staff)).toEqual([]);
	});

	describe('a shared page keeps the workspace the person is in (2026-12-10)', () => {
		const both = ['volunteer', 'av:member', 'worship:member', 'worship'] as AnyRole[];
		const admin = ['admin'] as AnyRole[];
		const shared = [
			'/my/chat',
			'/my/chat/team:av',
			'/my/learn',
			'/wiki/some-guide',
			'/my/team',
			'/my/for-you',
			'/my/settings',
			'/my/details',
			'/my/help',
			'/my/schedule',
			'/my/schedule/next',
			'/my/schedule/2026-12-20'
		];

		it('names the pages that belong to one workspace and the ones both reach', () => {
			for (const p of shared) expect(pageSpace(both, p), p).toBeNull();
			for (const p of ['/my', '/my/gear']) {
				expect(teamOnlyPage(p), p).toBe(true);
				expect(pageSpace(both, p), p).toBe('team');
			}
			expect(pageSpace(both, '/worship-team/band')).toBe('worship');
			// Leader pages: the band desk is Worship's, All leader pages is both, the rest the team's.
			expect(pageSpace(admin, '/admin/worship/band/choir')).toBe('worship');
			expect(pageSpace(admin, '/admin/all')).toBeNull();
			expect(pageSpace(admin, '/admin/schedule')).toBe('team');
			expect(pageSpace(admin, '/admin/content')).toBe('hub');
		});

		it('draws a shared page in Worship when the person is in Worship, and in the team when not', () => {
			for (const p of shared) {
				expect(frameSpace(both, p, 'worship'), p).toBe('worship');
				expect(frameSpace(both, p, 'team'), p).toBe('team');
				expect(frameSpace(both, p), p).toBe('team');
			}
			expect(frameSpace(admin, '/admin/all', 'worship')).toBe('worship');
			// A page of one workspace never follows the other.
			expect(frameSpace(both, '/my/gear', 'worship')).toBe('team');
			// The service page and Many weeks are shared: the frame stays the one the person is in.
			expect(frameSpace(both, '/my/schedule/next', 'worship')).toBe('worship');
			expect(frameSpace(both, '/my/schedule', 'team')).toBe('team');
			expect(frameSpace(both, '/worship-team', 'team')).toBe('worship');
		});

		it('leaves people with one workspace exactly as they were', () => {
			const worshipOnly = ['guest', 'worship', 'worship:member'] as AnyRole[];
			const avOnly = ['volunteer', 'av:member'] as AnyRole[];
			for (const p of shared) {
				expect(frameSpace(worshipOnly, p, 'team'), p).toBe('worship');
				expect(frameSpace(avOnly, p, 'worship'), p).toBe('team');
			}
			expect(frameSpace(worshipLead, '/admin/events', 'team')).toBe('worship');
		});

		it('prefers the page last shown in this tab, then the stored choice, then the team', () => {
			expect(preferredSpace('worship', 'av')).toBe('worship');
			expect(preferredSpace(null, 'worship')).toBe('worship');
			expect(preferredSpace(null, 'creative')).toBe('team');
			expect(preferredSpace(undefined, null)).toBe('team');
		});
	});
});
