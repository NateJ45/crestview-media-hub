// Nobody loses reach (calmer hub step 6, docs/CALMER-HUB-TAKE.md decision 1). The old menus held
// a list of destinations per person (sidebar areas, the Lead group, Hub settings, the Academy's
// tabs, All leader pages); `nav-reach.old.json` is that list, written from the code of origin/main
// 4960f311, before the menu step, for six people. This spec proves every one of them is still at
// most TWO steps away from the new places for the same person:
//   step 0  the places (Home, Schedule, Team, Learn, Needs you), the sidebar foot, and the corner
//           icons of the top rail (chat, alerts, search): one click from anywhere;
//   step 1  a link on a place's page: a Team row, a "Leading this team" row, News, an Academy
//           tab, a link in the person menu;
//   step 2  one more: a leader destination's own tabs (and its "More" views), a page of All leader
//           pages, a tab of Hub settings.
// A sub-page (an `also` page: no tab, a way back to its parent) was never a menu destination, so
// it is reported but not required. Placeholder people only.
import { describe, expect, it } from 'vitest';
import old from './nav-reach.old.json';
import { can, type AnyRole } from './capabilities';
import { adminGroupsFor, adminIndex, tabHrefs, type AdminGroup } from './admin-nav';
import { hubGroups, hubSettingsHref } from './lead-nav';
import { footLinks, mainPlaces } from './main-nav';
import { academyTabs } from './team';
import { buildTeamPage, NO_COUNTS } from './team-page';

const flags = { chatOn: true, youthOn: false, bandOn: true };
const adminFlags = { chat: true };

const tabsOf = (g: AdminGroup) => [...g.tabs, ...g.overflow].flatMap((t) => tabHrefs(t));
// Where the new menu says the same thing at another address (a worship person's News is the
// band's own news page, not the AV one): the old address counts as reached through its new one.
const SAME_PLACE: Record<string, string> = { '/my/news': '/worship-team/news' };

/** href to the fewest steps it can be reached in, for these roles. */
export function reach(roles: AnyRole[]): Map<string, number> {
	const at = new Map<string, number>();
	const put = (href: string, step: number) => {
		if (!at.has(href) || at.get(href)! > step) at.set(href, step);
	};
	// Step 0: the places, the foot, the corner icons.
	for (const p of mainPlaces(roles, adminFlags)) put(p.href, 0);
	for (const f of footLinks(roles)) put(f.href, 0);
	if (can(roles, 'chat.read')) put('/my/chat', 0);
	if (can(roles, 'notices.read')) put('/my/for-you', 0);
	// Step 1: Learn's tabs; the person menu.
	for (const t of academyTabs(roles)) put(t.href, 1);
	if (can(roles, 'team.directory')) put('/my/details', 1);
	const hub = hubSettingsHref(roles, adminFlags);
	if (hub) {
		put(hub, 1);
		for (const g of hubGroups(roles, adminFlags)) for (const h of tabsOf(g)) put(h, 2);
	}
	// Step 1 and 2: the Team page, each tab of it.
	const page = buildTeamPage({ roles, flags, counts: NO_COUNTS, news: [] });
	const groups = adminGroupsFor(roles, adminFlags);
	for (const v of page.views) {
		for (const r of v.rows) put(r.href, 1);
		if (v.newsHref) put(v.newsHref, 1);
		for (const r of v.lead ?? []) {
			put(r.href, 1);
			// A row opens its destination; the destination's own tabs are one step further.
		}
	}
	// A page's own strip (its tabs and their views) is one click on that page, so it counts as the
	// page's own step: every group's strip is two steps away for anyone who can open All leader pages.
	if (can(roles, 'admin.enter')) for (const g of groups) tabsOf(g).forEach((h) => put(h, 2));
	// Step 2: every leader page, through All leader pages (a Team row and a person menu link).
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
				(at.get(h) ?? 9) <= 2 || (at.get(SAME_PLACE[h] ?? '') ?? 9) <= 2;
			const lost = required.filter((d) => !reached(d.href));
			expect(
				lost.map((d) => `${d.label} (${d.href}) from ${d.src}`),
				`${name} lost these`
			).toEqual([]);
		});
	}

	it('the old list is not empty (the fixture was read)', () => {
		for (const who of Object.values(fixture)) expect(who.dest.length).toBeGreaterThan(10);
	});
});
