import { describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { pageTeam, settingsFinds, settingsPages } from '#lib/admin-nav.js';
import { workspaceTeams } from '#lib/team-focus.js';
import { railTeam } from '#lib/shown-workspace.js';

const admin = ['admin'] as AnyRole[];
const avOnly = ['volunteer', 'av:member'] as AnyRole[];

describe('pageTeam (the header chip)', () => {
	it('names the team of a page that has one copy per team', () => {
		expect(pageTeam('/admin/people')).toBe('av');
		expect(pageTeam('/admin/gear')).toBe('av');
		// Reports and Sign-ups hold both teams' parts.
		expect(pageTeam('/admin/report')).toBeNull();
	});

	it('gives a hub-wide page, and an address it does not know, no team', () => {
		// Needs you is every team's list, so it names none.
		expect(pageTeam('/admin')).toBeNull();
		expect(pageTeam('/admin/content')).toBeNull();
		expect(pageTeam('/admin/people/roles')).toBeNull();
		expect(pageTeam('/admin/no-such-page')).toBeNull();
		expect(pageTeam('/admin/all')).toBeNull();
	});
});

describe('railTeam (the phone top rail)', () => {
	it('names the workspace for someone in two or more', () => {
		expect(workspaceTeams(admin).length).toBeGreaterThan(1);
		expect(railTeam(admin, '/admin/people', 'team', 'creative')).toBe('av');
		expect(railTeam(admin, '/my', 'team', 'creative')).toBe('creative');
	});

	it('shows nothing for someone with one workspace', () => {
		expect(railTeam(avOnly, '/my', 'team', null)).toBeNull();
	});
});

describe('the leaders index', () => {
	it('lists Website and words once, not each editor beside it', () => {
		const hrefs = settingsPages(admin).map((r) => r.href);
		expect(hrefs).toContain('/admin/content');
		expect(hrefs.filter((h) => h.startsWith('/admin/content/'))).toEqual([]);
		// The search on the page still finds each editor.
		expect(settingsFinds(admin).map((r) => r.href)).toContain('/admin/content/terms');
	});
});
