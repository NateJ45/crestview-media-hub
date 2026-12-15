import { describe, expect, it } from 'vitest';
import { can, type AnyRole } from './capabilities';
import {
	adminGroupOf,
	adminGroupsAll,
	adminGroupsFor,
	adminIndex,
	adminViews,
	adminPages,
	adminPagesFor,
	inAdmin
} from './admin-nav';
import { SHELVED_ADMIN } from './sunday-shelf';

// Pages that light a destination without being a tab (First Sunday, Hub settings).
const alsoHrefs = adminGroupsAll.flatMap((g) => g.also);
const notTabs = (hrefs: string[]) => hrefs.filter((h) => !alsoHrefs.includes(h));
// Every page a tab strip reaches: tabs, their views, and the ones behind "More".
const reach = (g: { tabs: Tab[]; overflow: Tab[] }) =>
	[...g.tabs, ...g.overflow].flatMap((t) => [t.href, ...(t.children ?? []).map((c) => c.href)]);
type Tab = { href: string; children?: { href: string }[] };
const tabHrefs = (roles: AnyRole[]) => [...new Set(adminGroupsFor(roles).flatMap((g) => reach(g)))];

describe('leader destinations and view tabs', () => {
	it('puts every old admin page in exactly one destination, with the same capability', () => {
		const all = adminGroupsAll.flatMap((g) => [...g.tabs, ...g.overflow]);
		const also = adminGroupsAll.flatMap((g) => g.also);
		const hrefs = [...adminGroupsAll.flatMap((g) => reach(g)), ...also];
		// A tab with views lists its own page twice (the tab and its first view).
		const once = [...new Set(hrefs)];
		expect(once.sort()).toEqual(adminPages.map((p) => p.href).sort());
		// Your team is also under People's More, for a Creative lead who has People tabs (step 2).
		expect(hrefs.length - once.length).toBe(all.filter((t) => t.children).length + 1);
		for (const t of all) {
			expect(t.cap).toBe(adminPages.find((p) => p.href === t.href)?.cap);
			for (const c of t.children ?? [])
				expect(c.cap).toBe(adminPages.find((p) => p.href === c.href)?.cap);
		}
	});

	// The capability each page had before the regrouping (2026-11-28). Moving a page between
	// destinations must never change who may open it, so this list is written out by hand.
	it('keeps every page on its original capability', () => {
		const caps = Object.fromEntries(adminPages.map((p) => [p.href, p.cap]));
		expect(caps).toEqual({
			'/admin': 'rota.read',
			// The Creative desk's Today (step 1 of docs/CREATIVE-SPLIT-PLAN.md): rota.read for Creative.
			'/admin/creative': 'rota.read',
			// The rest of the Creative desk (step 2).
			'/admin/creative/schedule': 'rota.read',
			'/admin/creative/people': 'rota.read',
			'/admin/creative/health': 'health.read',
			'/admin/creative/emails': 'shoots.manage',
			'/admin/all': 'admin.enter',
			'/admin/staff': 'staff.overview',
			'/admin/stream': 'stream.read',
			'/admin/schedule': 'rota.read',
			'/admin/draft': 'rota.read',
			'/admin/worship': 'worship.desk',
			'/admin/worship/band': 'band.read',
			'/admin/worship/band/people': 'band.people',
			'/admin/worship/band/choir': 'choir.manage',
			'/admin/worship/band/enquiries': 'band.enquiries',
			'/admin/events': 'events.manage',
			'/admin/shoots': 'shoots.manage',
			'/admin/songs': 'songs.manage',
			'/admin/licences': 'licences.manage',
			'/admin/meetings': 'meetings.edit',
			'/admin/people': 'rota.read',
			'/admin/enquiries': 'enquiries.read',
			'/admin/people/roles': 'roles.manage',
			'/admin/people/team': 'teams.lead',
			'/admin/people/safeguarding': 'safeguarding.manage',
			'/admin/people/under-18': 'minors.read',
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
			'/admin/setup': 'services.read',
			'/admin/setup/jobs': 'services.read',
			'/admin/setup/places': 'rota.edit',
			'/admin/switches': 'search.manage',
			'/admin/setup/integrations': 'integrations.manage',
			'/admin/logs': 'rota.read',
			'/admin/new-people': 'newcomers.manage',
			'/admin/first-sunday': 'firstSunday.edit',
			'/admin/people/children': 'guardians.manage',
			'/admin/requests': 'staff.overview',
			'/admin/feedback': 'feedback.triage',
			'/admin/speed': 'feedback.triage',
			'/admin/gear': 'gear.manage',
			'/admin/faults': 'faults.manage',
			'/admin/panic': 'panic.edit',
			'/admin/content': 'content.list',
			'/admin/content/settings': 'settings.edit',
			'/admin/content/teams': 'teams.manage',
			'/admin/content/order': 'order.edit',
			'/admin/content/links': 'training.edit',
			'/admin/content/terms': 'glossary.edit',
			'/admin/content/verses': 'verses.edit',
			'/admin/content/field-cards': 'fieldcards.edit',
			'/admin/content/staff': 'staff.edit',
			'/admin/content/shoot-templates': 'shoots.manage',
			'/admin/content/shoot-reminders': 'shoots.manage',
			'/admin/content/social': 'social.manage',
			'/admin/clips': 'clips.approve',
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

	it('has ten destinations, none holding more than five tabs', () => {
		expect(adminGroupsAll.map((g) => g.label)).toEqual([
			'Today',
			'Schedule',
			'People',
			'Academy',
			'Booth',
			'Band',
			'Order of worship',
			'Content',
			'Insights',
			'Setup'
		]);
		const tabs = (key: string) =>
			adminGroupsAll.find((g) => g.key === key)?.tabs.map((t) => t.label);
		expect(tabs('today')).toEqual([
			'Overview',
			'Overview',
			'Church overview',
			'Recap',
			'Requests',
			'Prep',
			'Team news',
			'Emails'
		]);
		// The Sundays are the full rota's Edit switch (docs/LEADER-PAGES-PLAN.md step 2).
		expect(tabs('schedule')).toEqual(['Draft rota', 'Events']);
		// New people is a view of People; one Enquiries board for both desks (step 3).
		expect(tabs('people')).toEqual(['People', 'Creative rota', 'Enquiries', 'Roles and teams']);
		// The band desk is its own destination, led from the Worship workspace (2026-12-10).
		expect(tabs('band')).toEqual(['Band rota', 'Band people']);
		expect(adminGroupsAll.find((g) => g.key === 'band')?.space).toBe('worship');
		expect(tabs('academy')).toEqual(['Training', 'Courses', 'Guides']);
		expect(tabs('content')).toEqual(['All content', 'Public pages', 'Pictures', 'Email words']);
		expect(tabs('insights')).toEqual(['Rota health', 'Rota health', 'Report', 'Hub use', 'Logs']);
		expect(tabs('booth')).toEqual(['Gear']);
		expect(tabs('setup')).toEqual(['Rota setup', 'Switches', 'Licensing']);
		const more = (key: string) =>
			adminGroupsAll.find((g) => g.key === key)?.overflow.map((t) => t.label);
		expect(more('schedule')).toEqual([]);
		expect(more('people')).toEqual(['Safeguarding', 'Your team']);
		expect(more('insights')).toEqual([]);
		expect(more('setup')).toEqual([]);
		// Church overview is hidden from anyone who can read the rota, and a desk shows only its own
		// tabs (the AV and Creative Todays never show together), so five show at most on any desk.
		for (const g of adminGroupsAll)
			for (const desk of ['av', 'creative'] as const)
				expect(
					g.tabs.filter((t) => !t.hideFrom && (!t.teams || t.teams.includes(desk))).length,
					`${g.key} on ${desk}`
				).toBeLessThanOrEqual(5);
	});

	it('shows a leader every page and opens each destination on its first tab', () => {
		const roles: AnyRole[] = ['volunteer', 'coordinator'];
		// Every page but the church overview (a coordinator reaches that by link or search) and
		// the shelved ones (Live runs, Recap: sunday-shelf.ts), which open by address.
		expect(tabHrefs(roles).sort()).toEqual(
			adminPagesFor(roles)
				.map((p) => p.href)
				.filter((h) => h !== '/admin/staff' && !alsoHrefs.includes(h) && !SHELVED_ADMIN.includes(h))
				.sort()
		);
		expect(adminPagesFor(roles).map((p) => p.href)).toContain('/admin/staff');
		const opens = Object.fromEntries(adminGroupsFor(roles).map((g) => [g.key, g.href]));
		expect(opens.today).toBe('/admin');
		expect(opens.schedule).toBe('/admin/draft');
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
			'Order of worship': ['/admin/worship'],
			Insights: ['/admin/report']
		});
		expect(shape(['volunteer', 'editor'])).toEqual({
			// Team news is weekly work, so it sits in Today (docs/LEADER-PAGES-PLAN.md).
			Today: ['/admin/news'],
			Academy: ['/admin/courses', '/admin/wiki'],
			Content: ['/admin/content', '/admin/pages', '/admin/media']
		});
		// A worship leader also leads a team: People opens on Your team (the destination's door),
		// Schedule on Events (the worship team's events) and
		// Band holds the band desk.
		expect(shape(['guest', 'worshipLead'])).toEqual({
			Today: ['/admin/news'],
			Schedule: ['/admin/events'],
			People: [],
			Academy: ['/admin/wiki'],
			Band: ['/admin/worship/band', '/admin/worship/band/people'],
			'Order of worship': ['/admin/worship'],
			Content: ['/admin/content'],
			// Chat oversight: a Worship leader is a chat leader (2026-12-05).
			Insights: ['/admin/chat'],
			// Rota setup: the services and places every team's leaders keep.
			Setup: ['/admin/setup']
		});
		expect(shape(['volunteer'])).toEqual({});
		const roles: AnyRole[] = ['volunteer', 'editor'];
		expect(tabHrefs(roles).sort()).toEqual(notTabs(adminPagesFor(roles).map((p) => p.href)).sort());
	});

	// A team lead has no People tab but Your team is the destination's door (docs/TEAMS-PLAN.md,
	// answer 2): People is drawn and opens on it. Nobody else gets a People destination from it.
	it('opens People on Your team for a team lead, and for nobody else', () => {
		// A Creative lead has the Creative desk's People tabs (step 2), with Your team under More.
		const creative = adminGroupsFor(['guest', 'creativeLead', 'creative:lead']).find(
			(g) => g.key === 'people'
		);
		expect(creative?.href).toBe('/admin/creative/people');
		expect(creative?.tabs.map((t) => t.href)).toEqual([
			'/admin/creative/people',
			'/admin/enquiries'
		]);
		expect(creative?.overflow.map((t) => t.href)).toEqual(['/admin/people/team']);
		for (const roles of [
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
		expect(adminGroupOf('/admin/first-sunday')).toBe('content');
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

describe('what a leader page shows over its content (audit H6)', () => {
	const coord: AnyRole[] = ['volunteer', 'coordinator'];
	const admin: AnyRole[] = ['volunteer', 'admin'];

	it('never shows a tab strip with nothing lit: every page is a tab, a view or a sub-page', () => {
		for (const roles of [coord, admin]) {
			for (const p of adminPagesFor(roles)) {
				const v = adminViews(roles, p.href);
				if (v.current) {
					expect(
						[...v.tabs, ...v.overflow].map((t) => t.href),
						p.href
					).toContain(v.current);
				} else {
					// No strip: a sub-page, which names where it came from.
					// Church overview: a coordinator's link, back to Overview. A shelved page: the same.
					expect([...alsoHrefs, ...SHELVED_ADMIN, '/admin/staff'], p.href).toContain(p.href);
					expect(v.back, p.href).not.toBeNull();
				}
			}
		}
	});

	it('lights Prep for Needed, Series and Loop and shows their views', () => {
		for (const p of ['/admin/prep', '/admin/prep/series', '/admin/prep/loop']) {
			const v = adminViews(coord, p);
			expect(v.current).toBe('/admin/prep');
			expect(v.children.map((c) => c.label)).toEqual(['Needed', 'Series', 'Loop']);
			expect(v.childCurrent).toBe(p);
		}
	});

	it('merges Licensing and Safeguarding and puts the rarely used views behind More', () => {
		expect(adminViews(coord, '/admin/licences').current).toBe('/admin/songs');
		expect(adminViews(coord, '/admin/licences').children.map((c) => c.label)).toEqual([
			'Song log',
			'Licences'
		]);
		expect(adminViews(coord, '/admin/people/under-18').current).toBe('/admin/people/safeguarding');
		// Hub use holds them as views since step 5 (docs/LEADER-PAGES-PLAN.md): no More menu.
		const use = adminViews(coord, '/admin/search');
		expect(use.overflow).toEqual([]);
		expect(use.current).toBe('/admin/feedback');
		expect(use.children.map((c) => c.label)).toEqual(['Feedback', 'Search', 'Speed', 'Chat']);
	});

	it('gives a sub-page a way back instead of a strip', () => {
		const v = adminViews(coord, '/admin/content/links');
		expect(v.current).toBe('');
		expect(v.back).toEqual({ href: '/admin/content', label: 'All content' });
		// The clip OK sits under Today: it needs only clips.approve, never Content.
		expect(adminViews(coord, '/admin/clips').back?.href).toBe('/admin');
		expect(adminViews(coord, '/admin/first-sunday').back?.href).toBe('/admin/content');
		expect(adminViews(coord, '/admin/courses/review').back?.href).toBe('/admin/courses');
	});

	it('hides a tab while its hub switch is off, and not for tests that pass no flags', () => {
		const labels = (flags?: { chat?: boolean }) =>
			adminViews(coord, '/admin/feedback', flags).children.map((t) => t.label);
		expect(labels()).toContain('Chat');
		expect(labels({ chat: false })).not.toContain('Chat');
	});
});

// docs/LEADER-PAGES-PLAN.md step 1 and the flow audit's index fixes (2026-12-11).
describe('All leader pages', () => {
	const admin = ['volunteer', 'admin'] as AnyRole[];
	const rows = (roles: AnyRole[], team?: 'av' | 'creative') =>
		adminIndex(roles, team ? { team } : undefined).flatMap((g) => g.rows);

	it('lists one row per place, its views named under it', () => {
		const prep = rows(admin, 'av').filter((r) => r.href.startsWith('/admin/prep'));
		expect(prep).toHaveLength(1);
		expect(prep[0].views).toEqual(['Series', 'Loop']);
		expect(prep[0].team).toBeNull();
	});

	it('follows the workspace, so an admin never sees two Overviews', () => {
		const av = rows(admin, 'av');
		expect(av.filter((r) => r.label === 'Overview').map((r) => r.href)).toEqual(['/admin']);
		const creative = rows(admin, 'creative');
		expect(creative.filter((r) => r.label === 'Overview').map((r) => r.href)).toEqual([
			'/admin/creative'
		]);
	});

	it('names the team on per-team rows when it shows more than one team', () => {
		const both = rows(admin).filter((r) => r.label === 'Overview');
		expect(both.map((r) => r.team)).toEqual(['av', 'creative']);
	});

	it('keeps Band in the index but out of a Creative-only leader’s destinations', () => {
		const lead = ['guest', 'creativeLead', 'creative:lead'] as AnyRole[];
		expect(adminGroupsFor(lead).some((g) => g.key === 'band')).toBe(false);
		expect(rows(lead).some((r) => r.href === '/admin/worship/band')).toBe(true);
		// The band page itself still draws its tabs for them, so it is never a page with no way back.
		expect(adminViews(lead, '/admin/worship/band').tabs.length).toBeGreaterThan(0);
	});
});

describe('Team health', () => {
	it('opens each desk’s own rota health (Creative’s on Creative, flow audit 2026-12-11)', () => {
		const admin = ['volunteer', 'admin'] as AnyRole[];
		const insights = (team: 'av' | 'creative') =>
			adminGroupsFor(admin, { team }).find((g) => g.key === 'insights')?.href;
		expect(insights('av')).toBe('/admin/health');
		expect(insights('creative')).toBe('/admin/creative/health');
	});
});

describe('Schedule after step 2 (docs/LEADER-PAGES-PLAN.md)', () => {
	it('holds Events, Shoots and Meetings as one place, and no Away check', () => {
		const events = adminGroupsAll
			.find((g) => g.key === 'schedule')!
			.tabs.find((t) => t.href === '/admin/events')!;
		expect(events.children?.map((c) => c.href)).toEqual([
			'/admin/events',
			'/admin/shoots',
			'/admin/meetings'
		]);
		expect(adminPages.some((p) => p.href === '/admin/away')).toBe(false);
	});

	it('leaves the moved Schedule pages off All leader pages for anyone with the team area', () => {
		const hrefs = (roles: AnyRole[]) =>
			adminIndex(roles, { team: 'av' }).flatMap((g) => g.rows.map((r) => r.href));
		expect(hrefs(['volunteer', 'coordinator'] as AnyRole[])).not.toContain('/admin/schedule');
	});
});

describe('Hub use opens on the first view a person may open (docs/LEADER-PAGES-PLAN.md step 5)', () => {
	it('gives a worship leader Hub use on Chat oversight, and keeps the name', () => {
		const lead = ['guest', 'worshipLead', 'worship:lead'] as AnyRole[];
		const use = adminGroupsFor(lead)
			.find((g) => g.key === 'insights')
			?.tabs.find((t) => t.label === 'Hub use');
		expect(use?.href).toBe('/admin/chat');
		// Off with team chat off: nothing left to open, so no tab.
		const off = adminGroupsFor(lead, { chat: false }).find((g) => g.key === 'insights');
		expect(off?.tabs.some((t) => t.label === 'Hub use') ?? false).toBe(false);
	});
});
