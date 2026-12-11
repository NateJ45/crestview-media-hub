import { describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { adminIndex, pageTeam } from '#lib/admin-nav.js';
import { workspaceTeams } from '#lib/team-focus.js';
import { railTeam } from '#lib/shown-workspace.js';

const admin = ['admin'] as AnyRole[];
const avOnly = ['volunteer', 'av:member'] as AnyRole[];

describe('pageTeam (the header chip)', () => {
	it('names the team of a page that has one copy per team', () => {
		expect(pageTeam('/admin')).toBe('av');
		expect(pageTeam('/admin/creative')).toBe('creative');
		expect(pageTeam('/admin/schedule')).toBe('av');
		expect(pageTeam('/admin/creative/schedule')).toBe('creative');
		expect(pageTeam('/admin/worship/band')).toBe('worship');
		expect(pageTeam('/admin/worship/band/people')).toBe('worship');
	});

	it('gives a hub-wide page, and an address it does not know, no team', () => {
		expect(pageTeam('/admin/content')).toBeNull();
		expect(pageTeam('/admin/people/roles')).toBeNull();
		expect(pageTeam('/admin/no-such-page')).toBeNull();
		expect(pageTeam('/admin/all')).toBeNull();
	});
});

describe('railTeam (the phone top rail)', () => {
	it('names the workspace for someone in two or more', () => {
		expect(workspaceTeams(admin).length).toBeGreaterThan(1);
		expect(railTeam(admin, '/admin/creative', 'team', 'av')).toBe('creative');
		expect(railTeam(admin, '/admin/schedule', 'team', 'creative')).toBe('av');
		expect(railTeam(admin, '/my', 'team', 'creative')).toBe('creative');
	});

	it('shows nothing for someone with one workspace', () => {
		expect(railTeam(avOnly, '/my', 'team', null)).toBeNull();
	});
});

describe('the leaders index', () => {
	it('lists All content once, not each editor beside it', () => {
		const hrefs = adminIndex(admin).flatMap((g) => g.rows.map((r) => r.href));
		expect(hrefs).toContain('/admin/content');
		expect(hrefs.filter((h) => h.startsWith('/admin/content/'))).toEqual([]);
	});
});
