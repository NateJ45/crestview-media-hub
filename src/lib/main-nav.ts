// The one menu (docs/DESIGN.md "Main places"; Nathan, 2026-12-18, replacing calmer hub step 6).
// Four places for everyone: Home, Services, Academy and Chat. The sidebar and the phone bar both
// draw THIS list and nothing else in their main group, so they can never disagree. A place is in the
// list only when its page opens for the person (never a link that bounces). Everything that is not a
// service, learning or talk is one page, "Tools and settings" (`/my/tools`): the sidebar's foot and
// the phone's header hold its link (`TOOLS`). A leader's queue is a list on Home, with the full
// queue at `needsHref`. Pure: no D1, no clock.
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

export type PlaceId = 'home' | 'services' | 'academy' | 'chat';

export interface Place {
	id: PlaceId;
	label: string;
	/** Where it opens. */
	href: string;
	icon: 'home' | 'calendar' | 'book' | 'chat' | 'mail';
	/** The tour target ("nav-my"...), written out so the every-target spec can find it. */
	tour: string;
}

type Roles = readonly AnyRole[] | null | undefined;

/** The words, once. */
export const PLACE_LABELS: Record<PlaceId, string> = {
	home: 'Home',
	services: 'Services',
	academy: 'Academy',
	chat: 'Chat'
};

/** The page for everything that is not a service, learning or talk. */
export const TOOLS = { href: '/my/tools', label: 'Tools and settings' } as const;

/** Where the Services place opens: the list of dates. */
export const SERVICES_HREF = '/my/schedule';
export const PEOPLE_HREF = '/my/team/people';

/** The full queue behind Home's "Needs you", or null when the person has no queue to read. */
export function needsHref(roles: Roles, flags?: AdminFlags): string | null {
	if (!can(roles ?? [], 'admin.enter')) return null;
	const today = adminGroupsFor(roles ?? [], flags).find((g) => g.key === 'today');
	const first = today?.tabs[0]?.href;
	// Only the queue itself: someone who may open none of it (church staff, an editor off the rota)
	// has Today for something else, which is no "Needs you".
	return first && LEADER_TEAMS.some((t) => leadDeskLanding(t) === first) ? first : null;
}

/** The news page this person reads (the band's own for someone only on the worship team), or null. */
export function newsHref(roles: Roles): string | null {
	const r = roles ?? [];
	if (!can(r, 'news.read')) return null;
	return can(r, 'worship.enter') && !can(r, 'team.enter') ? '/worship-team/news' : '/my/news';
}

/** The tabs of Services: the dates, and the people on them (each filters by team itself). */
export function servicesTabs(roles: Roles): { href: string; label: string }[] {
	const r = roles ?? [];
	return [
		...(can(r, 'service.read') ? [{ href: SERVICES_HREF, label: 'Dates' }] : []),
		...(can(r, 'team.directory') ? [{ href: PEOPLE_HREF, label: 'People' }] : [])
	];
}

/**
 * The places this person has, in order: Home, Services, Academy, Chat. `chatOn` is the frame's own
 * answer to "is chat open to them": while it is not, the place is the news alone, under its own name.
 */
export function mainPlaces(roles: Roles, chatOn = true): Place[] {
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
	const services = servicesTabs(r)[0];
	if (services)
		out.push({
			id: 'services',
			label: PLACE_LABELS.services,
			href: services.href,
			icon: 'calendar',
			tour: 'nav-services'
		});
	if (hasAcademy(r) || can(r, 'guides.read'))
		out.push({
			id: 'academy',
			label: PLACE_LABELS.academy,
			href: hasAcademy(r) ? '/my/learn' : '/wiki',
			icon: 'book',
			tour: 'nav-learn'
		});
	const news = newsHref(r);
	if (chatOn && can(r, 'chat.read'))
		out.push({
			id: 'chat',
			label: PLACE_LABELS.chat,
			href: '/my/chat',
			icon: 'chat',
			tour: 'nav-chat'
		});
	else if (news)
		out.push({ id: 'chat', label: 'News', href: news, icon: 'mail', tour: 'nav-chat' });
	return out;
}

/** Does Tools and settings open for this person (the team layout's own door)? */
export function hasTools(roles: Roles): boolean {
	const r = roles ?? [];
	return can(r, 'team.enter') || can(r, 'guides.read') || can(r, 'academy.guest');
}

const trim = (p: string) => p.replace(/\/+$/, '') || '/';
const under = (p: string, base: string) => p === base || p.startsWith(`${base}/`);
const among = (path: string, list: readonly string[]) => list.some((p) => under(path, p));

/** Pages of Services (dates, what runs on them and who is on them). */
const SERVICE_PAGES = [
	'/my/schedule',
	PEOPLE_HREF,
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

/** Pages of the Academy. */
const ACADEMY_PAGES = ['/my/learn', '/wiki', '/my/training'];

/** Talk and updates. */
const CHAT_PAGES = ['/my/chat', '/my/news', '/worship-team/news'];

/** Your own Sundays, beside Home's own address. */
const HOME_PAGES = [
	'/my/swap',
	'/my/availability',
	'/my/open-jobs',
	'/my/first-sunday',
	'/my/cant-make-it'
];

/** Reached from the corner icons, so neither a place nor Tools is lit. */
const CORNER_PAGES = ['/my/for-you', '/search', '/welcome'];

/**
 * What is lit on a page: a place, Tools and settings (`tools`), or nothing. Home is its own address,
 * the pages about your own Sundays and a leader's full queue (Home's list opens it); Services, the
 * Academy and Chat own their families; everything else in the hub is reached from Tools. Never two
 * at once.
 */
export function placeOf(roles: Roles, pathname: string): PlaceId | 'tools' | null {
	const path = trim(pathname);
	if (path === needsHref(roles)) return 'home';
	if (among(path, ACADEMY_PAGES)) return 'academy';
	if (among(path, CORNER_PAGES)) return null;
	if (among(path, SERVICE_PAGES)) return 'services';
	if (among(path, CHAT_PAGES)) return 'chat';
	if (path === trim(hubHome(roles ?? [], '/')) || path === '/my' || path === '/worship-team')
		return 'home';
	if (among(path, HOME_PAGES)) return 'home';
	if (among(path, ['/my', '/worship-team', '/admin'])) return 'tools';
	return null;
}

/** Is this place the lit one for the page? */
export function placeOn(roles: Roles, place: Place, pathname: string): boolean {
	return placeOf(roles, pathname) === place.id;
}

/**
 * The person's own utilities (help, my details, settings): the items the old menus marked `foot`,
 * each kept only when the person may open it. They are in the person menu (AccountMenu) and on
 * Tools and settings.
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
