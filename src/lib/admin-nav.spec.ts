import { describe, expect, it } from 'vitest';
import type { AnyRole } from './capabilities';
import {
	adminGroupOf,
	adminGroupsAll,
	adminGroupsFor,
	adminPages,
	adminPagesFor,
	inAdmin
} from './admin-nav';

const tabHrefs = (roles: AnyRole[]) =>
	adminGroupsFor(roles).flatMap((g) => g.tabs.map((t) => t.href));

describe('coordinator destinations and view tabs', () => {
	it('puts every old admin page in exactly one destination, with the same capability', () => {
		const all = adminGroupsAll.flatMap((g) => g.tabs);
		expect(all.map((t) => t.href).sort()).toEqual(adminPages.map((p) => p.href).sort());
		for (const t of all) {
			expect(t.cap).toBe(adminPages.find((p) => p.href === t.href)?.cap);
		}
	});

	it('has about seven destinations and keeps the grouped tab order', () => {
		expect(adminGroupsAll.map((g) => g.key)).toEqual([
			'overview',
			'sundays',
			'people',
			'creative',
			'staff',
			'content',
			'report',
			'setup'
		]);
		const tabs = (key: string) =>
			adminGroupsAll.find((g) => g.key === key)?.tabs.map((t) => t.label);
		expect(tabs('sundays')).toEqual(['Schedule', 'Draft rota', 'Worship documents']);
		expect(tabs('people')).toEqual([
			'Everyone',
			'Enquiries',
			'Training',
			'Learning paths',
			'Courses',
			'Roles',
			'Roster'
		]);
		expect(tabs('content')).toEqual([
			'Guides',
			'Checklists',
			'Team news',
			'Public pages',
			'Pictures',
			'Emails'
		]);
		expect(tabs('setup')).toEqual(['Setup', 'Logs']);
	});

	it('shows a coordinator every page and opens each destination on its first tab', () => {
		const roles: AnyRole[] = ['volunteer', 'coordinator'];
		expect(tabHrefs(roles).sort()).toEqual(
			adminPagesFor(roles)
				.map((p) => p.href)
				.sort()
		);
		const opens = Object.fromEntries(adminGroupsFor(roles).map((g) => [g.key, g.href]));
		expect(opens.sundays).toBe('/admin/schedule');
		expect(opens.content).toBe('/admin/wiki');
		expect(opens.overview).toBe('/admin');
	});

	it('hides what an editor may not open, and whole destinations with nothing left', () => {
		const roles: AnyRole[] = ['volunteer', 'editor'];
		expect(tabHrefs(roles).sort()).toEqual(
			adminPagesFor(roles)
				.map((p) => p.href)
				.sort()
		);
		const keys = adminGroupsFor(roles).map((g) => g.key);
		expect(keys).toEqual(['people', 'content']);
		// Learning paths only: the People destination opens there and shows one tab.
		const people = adminGroupsFor(roles).find((g) => g.key === 'people');
		expect(people?.tabs.map((t) => t.href)).toEqual(['/admin/paths', '/admin/courses']);
		expect(people?.href).toBe('/admin/paths');
	});

	it('finds the destination of any admin path, including sub-pages', () => {
		expect(adminGroupOf('/admin')).toBe('overview');
		expect(adminGroupOf('/admin/draft')).toBe('sundays');
		expect(adminGroupOf('/admin/people')).toBe('people');
		expect(adminGroupOf('/admin/people/Sam')).toBe('people');
		expect(adminGroupOf('/admin/people/roles')).toBe('people');
		expect(adminGroupOf('/admin/emails/history')).toBe('content');
		expect(adminGroupOf('/admin/logs/')).toBe('setup');
		expect(adminGroupOf('/admin/staff')).toBe('staff');
	});

	it('knows what is inside the coordinator area', () => {
		expect(inAdmin('/admin')).toBe(true);
		expect(inAdmin('/admin/setup')).toBe(true);
		expect(inAdmin('/administrators')).toBe(false);
		expect(inAdmin('/my')).toBe(false);
	});
});
