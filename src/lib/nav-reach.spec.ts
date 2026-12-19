// Nobody loses reach (calmer hub step 6, docs/CALMER-HUB-TAKE.md decision 1). The old menus held
// a list of destinations per person (sidebar areas, the Lead group, Hub settings, the Academy's
// tabs, All leader pages); `nav-reach.old.json` is that list, written from the code of origin/main
// 4960f311, before the menu step, for six people. This spec proves every one of them is still at
// most TWO steps away from the new places for the same person:
//   step 0  the places (My Schedule, Services, Academy, People, Chat) and the tools (alerts, to-dos,
//           search): one click from anywhere;
//   step 1  a link on one of those pages (an Academy tab, Chat's Team news, My Schedule's full
//           queue) or in the person menu (Tools and settings, All leader pages, Hub settings);
//   step 2  one more: a Tools row (the team's, "Leading this team", for leaders, you), a page of All
//           leader pages, a tab of Hub settings.
// A sub-page (an `also` page: no tab, a way back to its parent) was never a menu destination, so
// it is reported but not required. Placeholder people only.
import { describe, expect, it } from 'vitest';
import old from './nav-reach.old.json';
import { can, type AnyRole } from './capabilities';
import { adminGroupsFor, adminIndex, tabHrefs, type AdminGroup } from './admin-nav';
import { hubGroups, hubSettingsHref } from './lead-nav';
import { hasTools, mainPlaces, needsHref, newsHref, TOOLS } from './main-nav';
import { academyTabs } from './team';
import { buildToolsPage, NO_COUNTS } from './tools-page';

const flags = { chatOn: true, youthOn: false, bandOn: true };
const adminFlags = { chat: true };

const tabsOf = (g: AdminGroup) => [...g.tabs, ...g.overflow].flatMap((t) => tabHrefs(t));
// Where the new menu says the same thing at another address (a worship person's News is the
// band's own news page, or the other way round; the Team page is now Tools and settings, and its
// people are a place): the old address counts as reached through its new one.
const SAME_PLACE: Record<string, string[]> = {
	'/my/news': ['/worship-team/news'],
	'/worship-team/news': ['/my/news'],
	'/my/team': ['/my/tools'],
	// Leader pages that moved onto the page they are about (2026-12-19; each old address forwards
	// there, leader-forwards.ts).
	'/admin/creative': ['/admin'],
	'/admin/schedule': ['/my/schedule'],
	// The Edit button on that page.
	'/my/schedule?edit=1': ['/my/schedule'],
	'/admin/creative/schedule': ['/my/schedule'],
	'/admin/draft': ['/my/schedule'],
	'/admin/worship/band': ['/my/schedule'],
	'/admin/worship': ['/my/schedule/next', '/admin/staff'],
	'/admin/prep': ['/my/schedule/next'],
	'/admin/prep/series': ['/my/series'],
	'/admin/requests': ['/my/requests'],
	'/admin/events': ['/my/events'],
	'/admin/meetings': ['/my/events'],
	'/admin/shoots': ['/my/shoots'],
	'/admin/news': ['/my/news', '/worship-team/news'],
	'/admin/people': ['/my/team/people'],
	'/admin/creative/people': ['/my/team/people'],
	'/admin/worship/band/people': ['/my/team/people'],
	'/admin/worship/band/choir': ['/my/team/people'],
	'/admin/worship/band/enquiries': ['/admin/enquiries'],
	'/admin/new-people': ['/admin/enquiries'],
	'/admin/people/team': ['/admin/people/roles'],
	'/admin/content/teams': ['/admin/people/roles'],
	'/admin/people/under-18': ['/admin/people/safeguarding'],
	'/admin/people/children': ['/admin/people/safeguarding'],
	'/admin/training': ['/my/learn/team'],
	'/admin/training/assigned': ['/my/learn/team'],
	'/admin/courses': ['/admin/wiki'],
	'/admin/courses/review': ['/admin/wiki'],
	'/admin/paths': ['/admin/wiki'],
	'/admin/checklists': ['/admin/wiki'],
	'/admin/content/links': ['/admin/wiki'],
	'/admin/gear': ['/my/gear'],
	'/admin/faults': ['/my/gear/faults'],
	'/admin/panic': ['/my/help'],
	'/admin/pages': ['/admin/content'],
	'/admin/content/jobs': ['/admin/content'],
	'/admin/content/social': ['/admin/content'],
	'/admin/creative/emails': ['/admin/emails'],
	// Words no page shows: the editors went, the address forwards to the list.
	'/admin/content/verses': ['/admin/content'],
	'/admin/content/note': ['/admin/content'],
	'/admin/content/invites': ['/admin/content']
};

/** href to the fewest steps it can be reached in, for these roles. */
export function reach(roles: AnyRole[]): Map<string, number> {
	const at = new Map<string, number>();
	const put = (to: string, step: number) => {
		// A view of a page is that page: `?manage=1` is the same place with the leaders' list open.
		const href = to.split(/[?#]/)[0];
		if (!at.has(href) || at.get(href)! > step) at.set(href, step);
	};
	// Step 0: the places and the tools.
	for (const p of mainPlaces(roles)) put(p.href, 0);
	if (can(roles, 'notices.read')) put('/my/for-you', 0);
	if (can(roles, 'todos.read')) put('/my/todos', 0);
	// Step 1: the tabs of the Academy; Team news in Chat; the full queue; the person menu.
	if (hasTools(roles)) put(TOOLS.href, 1);
	// The next service is the first date on the Services list.
	if (can(roles, 'service.read')) put('/my/schedule/next', 1);
	for (const t of academyTabs(roles)) put(t.href, 1);
	const news = newsHref(roles);
	if (news) put(news, 1);
	const queue = needsHref(roles, adminFlags);
	if (queue) put(queue, 1);
	if (can(roles, 'team.directory')) put('/my/details', 1);
	const hub = hubSettingsHref(roles, adminFlags);
	if (hub) {
		put(hub, 1);
		for (const g of hubGroups(roles, adminFlags)) for (const h of tabsOf(g)) put(h, 2);
	}
	// Step 2: the Tools page, every row of every tab.
	const page = buildToolsPage({ roles, flags, counts: NO_COUNTS });
	const groups = adminGroupsFor(roles, adminFlags);
	if (hasTools(roles))
		for (const r of [
			...page.views.flatMap((v) => [...v.rows, ...(v.lead ?? [])]),
			...page.hub,
			...page.you
		])
			put(r.href, 2);
	// A page's own strip (its tabs and their views) is one click on that page, so it counts as the
	// page's own step: every group's strip is two steps away for anyone who can open All leader pages.
	if (can(roles, 'admin.enter')) for (const g of groups) tabsOf(g).forEach((h) => put(h, 2));
	// Step 2: every leader page, through All leader pages (a person menu link).
	if (can(roles, 'admin.enter'))
		for (const g of adminIndex(roles, adminFlags)) for (const r of g.rows) put(r.href, 2);
	return at;
}

const fixture = old.personas as Record<
	string,
	{ roles: string[]; dest: { href: string; label: string; src: string }[] }
>;

describe('nobody loses reach', () => {
	for (const [name, who] of Object.entries(fixture)) {
		it(`${name}: every destination of the old menus is at most two steps away`, () => {
			const roles = who.roles as AnyRole[];
			const at = reach(roles);
			const required = who.dest.filter((d) => !d.src.endsWith(':also'));
			const reached = (h: string) =>
				[h, ...(SAME_PLACE[h] ?? [])].some((x) => (at.get(x) ?? 9) <= 2);
			const lost = required.filter((d) => !reached(d.href));
			expect(
				lost.map((d) => `${d.label} (${d.href}) from ${d.src}`),
				`${name} lost these`
			).toEqual([]);
		});
	}

	for (const [name, who] of Object.entries(fixture)) {
		it(`${name}: the menu is their first page first and never more than the five places`, () => {
			const ids = mainPlaces(who.roles as AnyRole[]).map((p) => p.id);
			expect(ids[0]).toBe('schedule');
			expect(
				['schedule', 'services', 'academy', 'people', 'chat'].filter((i) =>
					ids.includes(i as never)
				)
			).toEqual(ids);
		});
	}

	it('church staff still reach what their leader tabs held', () => {
		const at = reach(['guest', 'viewer']);
		for (const h of ['/admin/staff', '/my/requests', '/admin/report'])
			expect(at.get(h) ?? 9, h).toBeLessThanOrEqual(2);
	});

	it('the old list is not empty (the fixture was read)', () => {
		for (const who of Object.values(fixture)) expect(who.dest.length).toBeGreaterThan(10);
	});
});
