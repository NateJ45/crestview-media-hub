import { describe, expect, it } from 'vitest';
import { can, type AnyRole } from './capabilities';
import {
	adminGroupOf,
	adminGroupsAll,
	adminGroupsFor,
	adminPages,
	adminPagesFor,
	inAdmin
} from './admin-nav';

// Pages that light a destination without being a tab (First Sunday, Hub settings).
const alsoHrefs = adminGroupsAll.flatMap((g) => g.also);
const notTabs = (hrefs: string[]) => hrefs.filter((h) => !alsoHrefs.includes(h));
const tabHrefs = (roles: AnyRole[]) =>
	adminGroupsFor(roles).flatMap((g) => g.tabs.map((t) => t.href));

describe('leader destinations and view tabs', () => {
	it('puts every old admin page in exactly one destination, with the same capability', () => {
		const all = adminGroupsAll.flatMap((g) => g.tabs);
		const also = adminGroupsAll.flatMap((g) => g.also);
		expect([...all.map((t) => t.href), ...also].sort()).toEqual(
			adminPages.map((p) => p.href).sort()
		);
		for (const t of all) {
			expect(t.cap).toBe(adminPages.find((p) => p.href === t.href)?.cap);
		}
	});

	// The capability each page had before the regrouping (2026-11-28). Moving a page between
	// destinations must never change who may open it, so this list is written out by hand.
	it('keeps every page on its original capability', () => {
		const caps = Object.fromEntries(adminPages.map((p) => [p.href, p.cap]));
		expect(caps).toEqual({
			'/admin': 'rota.read',
			'/admin/staff': 'staff.overview',
			'/admin/stream': 'stream.read',
			'/admin/schedule': 'rota.read',
			'/admin/draft': 'rota.read',
			'/admin/worship': 'staff.overview',
			'/admin/events': 'events.manage',
			'/admin/shoots': 'shoots.manage',
			'/admin/songs': 'songs.manage',
			'/admin/licences': 'licences.manage',
			'/admin/meetings': 'meetings.edit',
			'/admin/people': 'rota.read',
			'/admin/away': 'rota.read',
			'/admin/roster': 'rota.read',
			'/admin/enquiries': 'enquiries.read',
			'/admin/people/roles': 'roles.manage',
			'/admin/people/team': 'teams.lead',
			'/admin/people/safeguarding': 'safeguarding.manage',
			'/admin/training': 'rota.read',
			'/admin/training/assigned': 'learning.assign',
			'/admin/paths': 'training.edit',
			'/admin/courses': 'training.edit',
			'/admin/courses/review': 'courses.review',
			'/admin/wiki': 'worship.guides',
			'/admin/checklists': 'checklists.edit',
			'/admin/pages': 'pages.edit',
			'/admin/media': 'media.upload',
			'/admin/news': 'news.write',
			'/admin/emails': 'emails.edit',
			'/admin/report': 'report.read',
			'/admin/search': 'search.manage',
			'/admin/health': 'health.read',
			'/admin/live': 'live.call',
			'/admin/recap': 'recap.manage',
			'/admin/setup': 'rota.read',
			'/admin/switches': 'search.manage',
			'/admin/setup/integrations': 'integrations.manage',
			'/admin/logs': 'rota.read',
			'/admin/new-people': 'newcomers.manage',
			'/admin/first-sunday': 'firstSunday.edit',
			'/admin/requests': 'staff.overview',
			'/admin/feedback': 'feedback.triage',
			'/admin/gear': 'gear.manage',
			'/admin/faults': 'faults.manage',
			'/admin/panic': 'panic.edit',
			'/admin/content': 'content.list',
			'/admin/content/settings': 'settings.edit',
			'/admin/content/order': 'order.edit',
			'/admin/content/links': 'training.edit',
			'/admin/content/terms': 'glossary.edit',
			'/admin/content/verses': 'verses.edit',
			'/admin/content/field-cards': 'fieldcards.edit',
			'/admin/content/staff': 'staff.edit',
			'/admin/content/social': 'social.manage',
			'/admin/content/social/clips': 'clips.approve',
			'/admin/content/brand': 'brand.edit',
			'/admin/content/jobs': 'pages.edit',
			'/admin/content/note': 'news.edit',
			'/admin/content/minor-words': 'minors.manage',
			'/admin/content/invites': 'pages.edit',
			'/admin/prep': 'prep.manage',
			'/admin/prep/series': 'prep.manage',
			'/admin/prep/loop': 'loop.manage',
			'/admin/chat': 'chat.oversee'
		});
		expect(adminPages).toHaveLength(Object.keys(caps).length);
	});

	it('has seven destinations, none holding more than five tabs', () => {
		expect(adminGroupsAll.map((g) => g.label)).toEqual([
			'Today',
			'Schedule',
			'People',
			'Academy',
			'Content',
			'Insights',
			'Setup'
		]);
		const tabs = (key: string) =>
			adminGroupsAll.find((g) => g.key === key)?.tabs.map((t) => t.label);
		expect(tabs('today')).toEqual([
			'Overview',
			'Church overview',
			'Live runs',
			'Recap',
			'Requests'
		]);
		expect(tabs('schedule')).toEqual([
			'Sundays',
			'Draft rota',
			'Worship documents',
			'Events',
			'Meetings'
		]);
		expect(tabs('people')).toEqual(['Everyone', 'New people', 'Roster', 'Enquiries', 'Roles']);
		expect(tabs('academy')).toEqual(['Training', 'Job paths', 'Courses', 'Guides', 'Checklists']);
		expect(tabs('content')).toEqual([
			'All content',
			'Public pages',
			'Pictures',
			'Team news',
			'Email words'
		]);
		expect(tabs('insights')).toEqual(['Report', 'Rota health', 'Feedback', 'Search', 'Logs']);
		expect(tabs('setup')).toEqual(['Rota setup', 'Switches', 'Gear', 'Faults', 'Help cards']);
		for (const g of adminGroupsAll) expect(g.tabs.length).toBeLessThanOrEqual(5);
	});

	it('shows a leader every page and opens each destination on its first tab', () => {
		const roles: AnyRole[] = ['volunteer', 'coordinator'];
		// Every page but the church overview: a coordinator reaches that by link or search.
		expect(tabHrefs(roles).sort()).toEqual(
			adminPagesFor(roles)
				.map((p) => p.href)
				.filter((h) => h !== '/admin/staff' && !alsoHrefs.includes(h))
				.sort()
		);
		expect(adminPagesFor(roles).map((p) => p.href)).toContain('/admin/staff');
		const opens = Object.fromEntries(adminGroupsFor(roles).map((g) => [g.key, g.href]));
		expect(opens.today).toBe('/admin');
		expect(opens.schedule).toBe('/admin/schedule');
		expect(opens.academy).toBe('/admin/training');
		// The phone bar is the first three: what a coordinator reaches for on a Sunday.
		const bar = adminGroupsFor(roles).slice(0, 3);
		expect(bar.map((g) => g.label)).toEqual(['Today', 'Schedule', 'People']);
	});

	const shape = (roles: AnyRole[]) =>
		Object.fromEntries(adminGroupsFor(roles).map((g) => [g.label, g.tabs.map((t) => t.href)]));

	it('gives each narrow grant only its pages, with no empty destination', () => {
		expect(shape(['guest', 'viewer'])).toEqual({
			Today: ['/admin/staff', '/admin/requests'],
			Schedule: ['/admin/worship'],
			Insights: ['/admin/report']
		});
		expect(shape(['volunteer', 'editor'])).toEqual({
			Academy: ['/admin/paths', '/admin/courses', '/admin/wiki', '/admin/checklists'],
			Content: ['/admin/content', '/admin/pages', '/admin/media', '/admin/news']
		});
		// A worship leader also leads a team: People opens on Your team (the destination's door),
		// and Schedule on Events (the worship team's events).
		expect(shape(['guest', 'worshipLead'])).toEqual({
			Schedule: ['/admin/events'],
			People: [],
			Academy: ['/admin/wiki'],
			Content: ['/admin/content', '/admin/news']
		});
		expect(shape(['volunteer'])).toEqual({});
		const roles: AnyRole[] = ['volunteer', 'editor'];
		expect(tabHrefs(roles).sort()).toEqual(notTabs(adminPagesFor(roles).map((p) => p.href)).sort());
	});

	// A team lead has no People tab but Your team is the destination's door (docs/TEAMS-PLAN.md,
	// answer 2): People is drawn and opens on it. Nobody else gets a People destination from it.
	it('opens People on Your team for a team lead, and for nobody else', () => {
		for (const roles of [
			['guest', 'creativeLead', 'creative:lead'],
			['guest', 'worshipLead', 'worship:lead'],
			['guest', 'youthApprover', 'youth:lead']
		] as AnyRole[][]) {
			const people = adminGroupsFor(roles).find((g) => g.key === 'people');
			expect(people?.href, roles.join()).toBe('/admin/people/team');
			expect(people?.tabs).toEqual([]);
		}
		// An admin has the real tabs and opens on Everyone, as before.
		expect(adminGroupsFor(['admin']).find((g) => g.key === 'people')?.href).toBe('/admin/people');
		// An editor can open First Sunday (an `also` page) but that is not a door.
		expect(adminGroupsFor(['volunteer', 'editor']).find((g) => g.key === 'people')).toBeUndefined();
		for (const g of adminGroupsAll) expect(g.tabs.length).toBeLessThanOrEqual(5);
	});

	it('shows Church overview as a tab only to people who cannot read the rota', () => {
		const staff: AnyRole[] = ['guest', 'viewer'];
		const coord: AnyRole[] = ['volunteer', 'coordinator'];
		expect(tabHrefs(staff)).toContain('/admin/staff');
		expect(tabHrefs(coord)).not.toContain('/admin/staff');
		// The page itself and its capability are unchanged: still openable and still searchable.
		expect(can(coord, 'staff.overview')).toBe(true);
	});

	it('finds the destination of any admin path, including sub-pages', () => {
		expect(adminGroupOf('/admin')).toBe('today');
		expect(adminGroupOf('/admin/staff')).toBe('today');
		expect(adminGroupOf('/admin/recap')).toBe('today');
		expect(adminGroupOf('/admin/live')).toBe('today');
		expect(adminGroupOf('/admin/draft')).toBe('schedule');
		expect(adminGroupOf('/admin/shoots')).toBe('schedule');
		expect(adminGroupOf('/admin/people/Sam')).toBe('people');
		expect(adminGroupOf('/admin/people/roles')).toBe('people');
		expect(adminGroupOf('/admin/people/team')).toBe('people');
		expect(adminGroupOf('/admin/wiki/12')).toBe('academy');
		expect(adminGroupOf('/admin/emails/history')).toBe('content');
		// Pages that are not tabs still light their destination.
		expect(adminGroupOf('/admin/first-sunday')).toBe('people');
		expect(adminGroupOf('/admin/content/settings')).toBe('content');
		expect(adminGroupOf('/admin/content/jobs/sound')).toBe('content');
		expect(adminGroupOf('/admin/content')).toBe('content');
		expect(adminGroupOf('/admin/logs/')).toBe('insights');
		expect(adminGroupOf('/admin/switches')).toBe('setup');
		expect(adminGroupOf('/admin/setup/booth-code')).toBe('setup');
	});

	it('keeps non-tab pages out of the tab rows', () => {
		const tabHrefsAll = adminGroupsAll.flatMap((g) => g.tabs.map((t) => t.href));
		for (const g of adminGroupsAll) for (const h of g.also) expect(tabHrefsAll).not.toContain(h);
	});

	it('knows what is inside the leaders area', () => {
		expect(inAdmin('/admin')).toBe(true);
		expect(inAdmin('/admin/setup')).toBe(true);
		expect(inAdmin('/administrators')).toBe(false);
		expect(inAdmin('/my')).toBe(false);
	});
});
