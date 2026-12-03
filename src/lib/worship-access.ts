// What the worship roles may write, as pure functions shared by the routes and the tests.
// worshipLead (and anyone else holding only `worship.news` / `worship.guides`) may post news
// for the worship audience and edit guides in the `worship` area ("Band and booth"), nothing
// else. Holders of the wider `news.edit` / `guides.edit` (coordinators, admins, editors) are
// unlimited. Every load and action of the news and guide editors asks these again, on the item
// itself, because a layout guard does not cover form actions.
import { can, type AnyRole, type Capability } from './capabilities.js';

type Roles = readonly AnyRole[] | AnyRole | null | undefined;

/** The guides area the worship team shares ("Band and booth"). */
export const WORSHIP_AREA = 'worship';
/** The news audience for the worship team. */
export const WORSHIP_AUDIENCE = 'worship';

export const inWorshipArea = (area: string | null | undefined): boolean => area === WORSHIP_AREA;

/** Has `worship.guides` but not the wider `guides.edit`: limited to the worship area. */
export function guidesLimitedToWorship(roles: Roles): boolean {
	return can(roles, 'worship.guides') && !can(roles, 'guides.edit');
}

/** May this person change a guide in this area? (The route check, `worship.guides`, comes first.) */
export function canEditGuideIn(roles: Roles, area: string | null | undefined): boolean {
	if (can(roles, 'guides.edit')) return true;
	return can(roles, 'worship.guides') && inWorshipArea(area);
}

/** Has `worship.news` but not the wider `news.edit`: limited to the worship audience. */
export function newsLimitedToWorship(roles: Roles): boolean {
	return can(roles, 'worship.news') && !can(roles, 'news.edit');
}

/** May this person write news for this audience? */
export function canEditNewsFor(roles: Roles, audience: string | null | undefined): boolean {
	if (can(roles, 'news.edit')) return true;
	return can(roles, 'worship.news') && audience === WORSHIP_AUDIENCE;
}

/** A page and everything under it, from a flat list with parent ids. */
export function subtreeOf<T extends { id: string; parentId: string | null }>(
	pages: readonly T[],
	id: string
): T[] {
	const out: T[] = [];
	const walk = (pid: string) => {
		const page = pages.find((p) => p.id === pid);
		if (!page || out.includes(page)) return;
		out.push(page);
		for (const c of pages) if (c.parentId === pid) walk(c.id);
	};
	walk(id);
	return out;
}

/**
 * May this person move or archive a guide? Everything that goes with it (the pages under it)
 * must be in an area they may edit, so a worship leader never touches another team's guides
 * by way of a parent page.
 */
export function canTouchSubtree<T extends { id: string; parentId: string | null; area: string }>(
	roles: Roles,
	pages: readonly T[],
	id: string
): boolean {
	const tree = subtreeOf(pages, id);
	return tree.length > 0 && tree.every((p) => canEditGuideIn(roles, p.area));
}

/** The capability a layout or route needs to open the news and guide editors at all. */
export const NEWS_ENTRY: Capability = 'worship.news';
export const GUIDES_ENTRY: Capability = 'worship.guides';

// ---------- worship band members on events (README "Events rota") ----------

/**
 * Someone off the Roster is keyed `guest:<sign-in id>` (personKey), never by a typed name, so
 * they can never share a Roster person's place.
 */
export const isGuestKey = (person: string): boolean => person.startsWith('guest:');

/**
 * A worship band member off the Roster may be put on a Worship event only: never another
 * team's, never a role tied to a Training tab job (they have no Training row), and only by a
 * manager (they cannot take a place themselves). The server checks this in `assignPlace`.
 */
export const guestMayJoin = (team: string, jobKey: string | null): boolean =>
	team === 'worship' && !jobKey;
