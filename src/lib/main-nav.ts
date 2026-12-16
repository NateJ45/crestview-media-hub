// The one menu (calmer hub step 6, docs/CALMER-HUB-TAKE.md decision 1; docs/DESIGN.md "Main places").
// Four places for everyone, a fifth for leaders: Home, Schedule, Team, Learn, and "Needs you". The
// sidebar and the phone bar both draw THIS list and nothing else in their main group, so they can
// never disagree. A place is in the list only when its page opens for the person (never a link that
// bounces). There is no workspace switcher and no folded groups: which team a page is about is the
// Team page's tab (nav_team), and every other destination is a row on Team, a link on Schedule or
// Learn, a find in search or a line of /admin/all. Pure: no D1, no clock.
import { can, LEADER_TEAMS, type AnyRole } from '#lib/capabilities.js';
import { adminGroupsFor, leadDeskLanding, type AdminFlags } from '#lib/admin-nav.js';
import { hubHome } from '#lib/hub-home.js';
import {
	guestWorkspace,
	hasAcademy,
	notShelvedGuest,
	teamWorkspace,
	type NavItem
} from '#lib/team.js';

export type PlaceId = 'home' | 'schedule' | 'team' | 'learn' | 'needs';

export interface Place {
	id: PlaceId;
	label: string;
	/** Where it opens. */
	href: string;
	icon: 'home' | 'calendar' | 'team' | 'book' | 'check';
	/** The tour target ("nav-my"...), written out so the every-target spec can find it. */
	tour: string;
}

type Roles = readonly AnyRole[] | null | undefined;

/** The words, once. */
export const PLACE_LABELS: Record<PlaceId, string> = {
	home: 'Home',
	schedule: 'Schedule',
	team: 'Team',
	learn: 'Learn',
	needs: 'Needs you'
};

/** The destination a leader's "Needs you" opens, or null when the person has no queue to read. */
export function needsHref(roles: Roles, flags?: AdminFlags): string | null {
	if (!can(roles ?? [], 'admin.enter')) return null;
	const today = adminGroupsFor(roles ?? [], flags).find((g) => g.key === 'today');
	const first = today?.tabs[0]?.href;
	// Only the queue itself: someone who may open none of it (church staff, an editor off the rota)
	// has Today for something else, which is no "Needs you".
	return first && LEADER_TEAMS.some((t) => leadDeskLanding(t) === first) ? first : null;
}

/** Does the Team page open for this person (the team layout's own allowance for people off the rota)? */
function mayTeam(roles: Roles): boolean {
	const r = roles ?? [];
	return (
		can(r, 'team.enter') ||
		can(r, 'team.directory') ||
		can(r, 'news.read') ||
		can(r, 'chat.read') ||
		can(r, 'worship.enter')
	);
}

/** The places this person has, in order: Home, Schedule, Team, Learn, then Needs you for a leader. */
export function mainPlaces(roles: Roles, flags?: AdminFlags): Place[] {
	const r = roles ?? [];
	const out: Place[] = [
		{
			id: 'home',
			label: PLACE_LABELS.home,
			href: hubHome(r, '/'),
			icon: 'home',
			tour: 'nav-my'
		}
	];
	if (can(r, 'service.read'))
		out.push({
			id: 'schedule',
			label: PLACE_LABELS.schedule,
			href: '/my/schedule/next',
			icon: 'calendar',
			tour: 'nav-this-sunday'
		});
	if (mayTeam(r))
		out.push({
			id: 'team',
			label: PLACE_LABELS.team,
			href: '/my/team',
			icon: 'team',
			tour: 'nav-team'
		});
	if (hasAcademy(r) || can(r, 'guides.read'))
		out.push({
			id: 'learn',
			label: PLACE_LABELS.learn,
			href: hasAcademy(r) ? '/my/learn' : '/wiki',
			icon: 'book',
			tour: 'nav-learn'
		});
	const needs = needsHref(r, flags);
	if (needs)
		out.push({
			id: 'needs',
			label: PLACE_LABELS.needs,
			href: needs,
			icon: 'check',
			tour: 'nav-admin-today'
		});
	return out;
}

const trim = (p: string) => p.replace(/\/+$/, '') || '/';
const under = (p: string, base: string) => p === base || p.startsWith(`${base}/`);

/** Pages of the Schedule place (dates and what runs on them), besides `/my/schedule`. */
const SCHEDULE_PAGES = [
	'/my/schedule',
	'/my/checklist',
	'/my/captions',
	'/my/next-sunday',
	'/my/this-sunday',
	'/my/rota',
	'/my/events',
	'/worship-team/band',
	'/worship-team/order',
	'/worship-team/setlists'
];

/** Pages of Learn. */
const LEARN_PAGES = ['/my/learn', '/wiki', '/my/training'];

/** The person's own utilities and the hub-wide pages: no main place is lit on them. */
const NO_PLACE = ['/my/details', '/my/settings', '/my/for-you', '/search', '/welcome'];

/** A Hub settings page (Content, Setup): reached from the person menu, so no place is lit. */
const HUB = [
	'/admin/content',
	'/admin/setup',
	'/admin/switches',
	'/admin/roles',
	'/admin/logs',
	'/admin/media',
	'/admin/pages'
];

/**
 * The place a page belongs to, or null. Home is its own address (and the few pages that are about
 * your own Sundays); Needs you is the queue's own address; Schedule and Learn own their families;
 * everything else a person reaches from Team (its rows, "Leading this team", the leader pages) is
 * Team. Never two places at once.
 */
export function placeOf(roles: Roles, pathname: string): PlaceId | null {
	const path = trim(pathname);
	const home = hubHome(roles ?? [], '/');
	const needs = needsHref(roles);
	// The index of every leader page is reached from Needs you and its back link says so (2026-12-15).
	if (needs && (path === needs || path === '/admin/all')) return 'needs';
	if (LEARN_PAGES.some((p) => under(path, p))) return 'learn';
	if (NO_PLACE.some((p) => under(path, p))) return null;
	if (HUB.some((p) => under(path, p))) return null;
	if (SCHEDULE_PAGES.some((p) => under(path, p))) return 'schedule';
	if (path === trim(home) || path === '/my' || path === '/worship-team') return 'home';
	if (
		['/my/swap', '/my/availability', '/my/open-jobs', '/my/first-sunday', '/my/cant-make-it'].some(
			(p) => under(path, p)
		)
	)
		return 'home';
	if (under(path, '/my') || under(path, '/worship-team') || under(path, '/admin')) return 'team';
	return null;
}

/** Is this place the lit one for the page? */
export function placeOn(roles: Roles, place: Place, pathname: string): boolean {
	return placeOf(roles, pathname) === place.id;
}

/**
 * The person's own utilities, pinned to the sidebar's foot (help, my details, settings): the items
 * the old menus marked `foot`, each kept only when the person may open it. The phone reaches the
 * same links in the person menu (AccountMenu).
 */
export function footLinks(roles: Roles): NavItem[] {
	const r = roles ?? [];
	const items = can(r, 'team.enter') ? teamWorkspace : guestWorkspace.filter(notShelvedGuest);
	return items.filter(
		(i) =>
			i.foot &&
			(!i.cap || can(r, i.cap)) &&
			(!i.anyCap || i.anyCap.some((c) => can(r, c))) &&
			!i.focusOnly
	);
}
