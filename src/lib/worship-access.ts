// What the worship roles (and the Creative lead, for news) may write, as pure functions shared by
// the routes and the tests. worshipLead (and anyone else holding only `worship.news` /
// `worship.guides`) may post news for the worship audience (the Creative lead, through
// `creative.news`, for the Creative audience only; `news.write` opens the editor) and edit guides in the `worship` area ("Band and booth"), nothing
// else. Holders of the wider `news.edit` / `guides.edit` (coordinators, admins, editors) are
// unlimited. Every load and action of the news and guide editors asks these again, on the item
// itself, because a layout guard does not cover form actions.
import { can, type AnyRole, type Capability } from './capabilities.js';
import { teamAudience } from './announcements.js';
import { featureCapabilities } from './team-features.js';
import { dataTeamsOf } from './teams.js';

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

/** The news audience for the Creative team (Photo and Video, social, shoots). */
export const CREATIVE_AUDIENCE = 'creative';

/** The hub-added teams this person leads whose features let a leader write news. */
function hubNewsTeams(roles: Roles): string[] {
	const list: readonly AnyRole[] = !roles ? [] : typeof roles === 'string' ? [roles] : roles;
	if (!can(list, 'news.write')) return [];
	return dataTeamsOf(list).filter(
		(t) => list.includes(`${t}:lead` as AnyRole) && featureCapabilities(t, 'lead').has('news.write')
	);
}

/**
 * The audiences a team lead may write news for, or null when they are not limited (the wider
 * `news.edit`: coordinators, admins, editors). `team.news` for worship opens the Worship audience,
 * for creative the Creative one, and leading a team added in the hub opens that team's, while its
 * features carry news; a lead never writes for everyone, a job or a service.
 */
export function newsAudiencesFor(roles: Roles): string[] | null {
	if (can(roles, 'news.edit')) return null;
	return [
		...(can(roles, 'team.news', 'worship') ? [WORSHIP_AUDIENCE] : []),
		...(can(roles, 'team.news', 'creative') ? [CREATIVE_AUDIENCE] : []),
		...hubNewsTeams(roles).map(teamAudience)
	];
}

/** Without the wider `news.edit`: limited to their own team's audience. */
export function newsLimitedToTeams(roles: Roles): boolean {
	return newsAudiencesFor(roles) !== null;
}

/** May this person write news for this audience? */
export function canEditNewsFor(roles: Roles, audience: string | null | undefined): boolean {
	const limit = newsAudiencesFor(roles);
	return limit === null || (!!audience && limit.includes(audience));
}

/** The audience a new item starts with: everyone, or a limited writer's first own audience. */
export function startAudienceFor(roles: Roles): string {
	return newsAudiencesFor(roles)?.[0] ?? 'all';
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
export const NEWS_ENTRY: Capability = 'news.write';
export const GUIDES_ENTRY: Capability = 'worship.guides';

// ---------- worship band members on events (docs/REFERENCE.md "Events rota") ----------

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
