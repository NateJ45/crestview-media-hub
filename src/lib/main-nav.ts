// The one menu (docs/DESIGN.md "Main places"; Nathan, 2026-12-18, step 1 of the familiar layout).
// Five places for everyone: My Schedule, Services, Academy, People and Chat. From 1024px the top bar
// draws the first four as words (`barPlaces`) and Chat is a tool on the right rail; on a phone the
// bottom bar draws all five. Both read THIS list, so they can never disagree. A place is in the list
// only when its page opens for the person (never a link that bounces). Everything that is not a date,
// learning, people or talk is one page, "Tools and settings" (`/my/tools`), in the person menu
// (`TOOLS`). A leader's queue is a list on My Schedule, with the full queue at `needsHref`. Which
// tools the rail holds is `railTools`. Pure: no D1, no clock.
import { can, LEADER_TEAMS, type AnyRole } from '#lib/capabilities.js';
import {
	adminGroupsFor,
	adminPagesFor,
	leadDeskLanding,
	settingsPages,
	type AdminFlags
} from '#lib/admin-nav.js';
import { hubHome } from '#lib/hub-home.js';
import {
	guestWorkspace,
	hasAcademy,
	notShelvedGuest,
	teamWorkspace,
	type NavItem
} from '#lib/team.js';

export type PlaceId = 'schedule' | 'services' | 'academy' | 'people' | 'chat';

export interface Place {
	id: PlaceId;
	label: string;
	/** The word under the icon on a phone, where five share the width. */
	short: string;
	/** Where it opens. */
	href: string;
	icon: 'home' | 'clock' | 'calendar' | 'book' | 'team' | 'chat' | 'mail';
	/** The tour target ("nav-my"...), written out so the every-target spec can find it. */
	tour: string;
}

type Roles = readonly AnyRole[] | null | undefined;

/** The words, once. */
export const PLACE_LABELS: Record<PlaceId, string> = {
	schedule: 'My Schedule',
	services: 'Services',
	academy: 'Academy',
	people: 'People',
	chat: 'Chat'
};

/** The page for everything that is not one of the places. */
export const TOOLS = { href: '/my/tools', label: 'Tools and settings' } as const;

/** Where the Services place opens: the list of dates. */
export const SERVICES_HREF = '/my/schedule';
export const PEOPLE_HREF = '/my/team/people';

/** The full queue behind My Schedule's "Needs you", or null when the person has no queue to read. */
export function needsHref(roles: Roles, flags?: AdminFlags): string | null {
	if (!can(roles ?? [], 'admin.enter')) return null;
	const today = adminGroupsFor(roles ?? [], flags).find((g) => g.key === 'today');
	const first = today?.tabs[0]?.href;
	// Only the queue itself: someone who may open none of it (church staff, an editor off the rota)
	// has Today for something else, which is no "Needs you".
	return first && LEADER_TEAMS.some((t) => leadDeskLanding(t) === first) ? first : null;
}

/** The words for the leaders' own settings: "Settings" alone is each person's own (/my/settings). */
export const HUB_SETTINGS = { href: '/admin/all', label: 'Hub settings' } as const;

/** Where this person's sign-ups open: the AV Team's board, Creative's, or the band's and choir's part. */
export function signUpsHref(roles: Roles): string | null {
	const r = roles ?? [];
	if (can(r, 'enquiries.read', 'av')) return '/admin/enquiries';
	if (can(r, 'enquiries.read', 'creative')) return '/admin/enquiries?team=creative';
	return can(r, 'band.enquiries') ? '/admin/enquiries?view=band' : null;
}

export interface LeaderLine {
	id: 'needs' | 'overview' | 'signups' | 'reports' | 'settings';
	label: string;
	href: string;
}

/**
 * The leaders' menu (Nathan, 2026-12-19): four lines, Needs you, Sign-ups, Reports and Hub settings, each
 * only when its page opens for the person. Church staff, who have no queue, get Church overview first.
 * The person menu and Tools and settings both draw this list, so they can never disagree.
 */
export function leaderMenu(roles: Roles, flags?: AdminFlags): LeaderLine[] {
	const r = roles ?? [];
	if (!can(r, 'admin.enter')) return [];
	const line = (id: LeaderLine['id'], label: string, href: string | null): LeaderLine[] =>
		href ? [{ id, label, href }] : [];
	const overview = can(r, 'staff.overview') && !can(r, 'rota.read') ? '/admin/staff' : null;
	const reports = adminPagesFor(r).some((p) => p.href === '/admin/report') ? '/admin/report' : null;
	return [
		...line('needs', 'Needs you', needsHref(r, flags)),
		...line('overview', 'Church overview', overview),
		...line('signups', 'Sign-ups', signUpsHref(r)),
		...line('reports', 'Reports', reports),
		...line(
			'settings',
			HUB_SETTINGS.label,
			settingsPages(r, flags).length ? HUB_SETTINGS.href : null
		)
	];
}

/** The news page this person reads (the band's own for someone only on the worship team), or null. */
export function newsHref(roles: Roles): string | null {
	const r = roles ?? [];
	if (!can(r, 'news.read')) return null;
	return can(r, 'worship.enter') && !can(r, 'team.enter') ? '/worship-team/news' : '/my/news';
}

/** Is this first page a person's schedule (not the guides, say)? */
export const isSchedule = (home: string): boolean => home === '/my' || home === '/worship-team';

/** The word for a person's first page, for a back link or a button. */
export const homeWord = (home: string): string =>
	isSchedule(home) ? PLACE_LABELS.schedule : 'Home';

/**
 * The places this person has, in order: My Schedule, Services, Academy, People, Chat. `chatOn` is the
 * frame's own answer to "is chat open to them": while it is not, the last place is the news alone,
 * under its own name. Someone whose first page is not a schedule (church staff land on the guides)
 * reads "Home" there.
 */
export function mainPlaces(roles: Roles, chatOn = true): Place[] {
	const r = roles ?? [];
	const home = hubHome(r, '/');
	const mine = isSchedule(home);
	const out: Place[] = [
		{
			id: 'schedule',
			label: homeWord(home),
			short: mine ? 'Schedule' : 'Home',
			href: home,
			icon: mine ? 'clock' : 'home',
			tour: 'nav-my'
		}
	];
	const add = (
		id: PlaceId,
		rest: Pick<Place, 'href' | 'icon' | 'tour'>,
		label = PLACE_LABELS[id]
	) => out.push({ id, label, short: label, ...rest });
	if (can(r, 'service.read'))
		add('services', { href: SERVICES_HREF, icon: 'calendar', tour: 'nav-services' });
	if (hasAcademy(r) || can(r, 'guides.read'))
		add('academy', {
			href: hasAcademy(r) ? '/my/learn' : '/wiki',
			icon: 'book',
			tour: 'nav-learn'
		});
	if (can(r, 'team.directory'))
		add('people', { href: PEOPLE_HREF, icon: 'team', tour: 'nav-people' });
	const news = newsHref(r);
	if (chatOn && can(r, 'chat.read'))
		add('chat', { href: '/my/chat', icon: 'chat', tour: 'nav-chat' });
	else if (news) add('chat', { href: news, icon: 'mail', tour: 'nav-chat' }, 'News');
	return out;
}

/** The places the top bar draws as words from 1024px: all but the last, which is on the rail. */
export const barPlaces = (roles: Roles): Place[] =>
	mainPlaces(roles).filter((p) => p.id !== 'chat');

export type RailTool = 'help' | 'alerts' | 'todos' | 'chat' | 'news';

/**
 * The tools of the right rail, top to bottom, each only for someone who may use it. `helpOn`: the
 * tours and help sheet is there for this person (the layout's `tours`). News stands in for chat
 * while chat is closed to them, as it does among the places.
 */
export function railTools(roles: Roles, o: { helpOn: boolean; chatOn: boolean }): RailTool[] {
	const r = roles ?? [];
	const last = mainPlaces(r, o.chatOn).find((p) => p.id === 'chat');
	return [
		...(o.helpOn ? (['help'] as const) : []),
		...(can(r, 'notices.read') ? (['alerts'] as const) : []),
		...(can(r, 'todos.read') ? (['todos'] as const) : []),
		...(last ? [last.href === '/my/chat' ? ('chat' as const) : ('news' as const)] : [])
	];
}

/** Does Tools and settings open for this person (the team layout's own door)? */
export function hasTools(roles: Roles): boolean {
	const r = roles ?? [];
	return can(r, 'team.enter') || can(r, 'guides.read') || can(r, 'academy.guest');
}

const trim = (p: string) => p.replace(/\/+$/, '') || '/';
const under = (p: string, base: string) => p === base || p.startsWith(`${base}/`);
const among = (path: string, list: readonly string[]) => list.some((p) => under(path, p));

/** Pages of Services (dates and what runs on them). */
const SERVICE_PAGES = [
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

/** Pages of the Academy. */
const ACADEMY_PAGES = ['/my/learn', '/wiki', '/my/training'];

/** Talk and updates. */
const CHAT_PAGES = ['/my/chat', '/my/news', '/worship-team/news'];

/** Your own Sundays, beside My Schedule's own address. */
const MINE_PAGES = ['/my/swap', '/my/open-jobs', '/my/first-sunday', '/my/cant-make-it'];

/** Reached from the corner icons, so neither a place nor Tools is lit. */
const CORNER_PAGES = ['/my/for-you', '/search', '/welcome'];

/**
 * What is lit on a page: a place, Tools and settings (`tools`), or nothing. My Schedule is its own
 * address, the pages about your own Sundays and a leader's full queue (its list opens it); Services,
 * the Academy, People and Chat own their families; everything else in the hub is reached from Tools.
 * Never two at once.
 */
export function placeOf(roles: Roles, pathname: string): PlaceId | 'tools' | null {
	const path = trim(pathname);
	if (path === needsHref(roles)) return 'schedule';
	if (among(path, ACADEMY_PAGES)) return 'academy';
	if (among(path, CORNER_PAGES)) return null;
	if (under(path, PEOPLE_HREF)) return 'people';
	if (among(path, SERVICE_PAGES)) return 'services';
	if (among(path, CHAT_PAGES)) return 'chat';
	if (path === trim(hubHome(roles ?? [], '/')) || path === '/my' || path === '/worship-team')
		return 'schedule';
	if (among(path, MINE_PAGES)) return 'schedule';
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
