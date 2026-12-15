// Shared by the team area's server loads and its pages: what each Schedule job cell means,
// service times, and date words. Pure, no bindings.
import {
	catalog,
	findService,
	jobName,
	jobRecord,
	serviceIdOf,
	serviceKeyOf,
	valueOn
} from '#lib/catalog.js';
import type { FixedSlotKey, Service, Setup, SlotKey } from '#lib/rota-types.js';
import { allSlots, parseSlot } from '#lib/slots.js';
import { serviceWords } from '#lib/admin-info.js';
import { can, type AnyRole, type Capability } from '#lib/capabilities.js';
import type { TeamId } from '#lib/teams.js';
import { icsText } from './ics.js';

/** A service's stored id: `Traditional`, `Contemporary`, or the key of a service added in the hub. */
export type ServiceName = string;
/** A job's service, or `Both services` for Photo and Video (one person, the whole Sunday). */
export type JobService = ServiceName;
/** The colour token stem in app.css for each job (--sound, --soundbg, --soundsolid ...). */
export type JobTone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

export interface JobInfo {
	slot: SlotKey;
	service: JobService;
	/** The job's stored word (as the Checklists tab writes it), or a new job's key. Show it with
	 *  `jobName`. */
	role: string;
	tone: JobTone;
}

const FIXED_JOBS: Record<FixedSlotKey, JobInfo> = {
	tradStream: { slot: 'tradStream', service: 'Traditional', role: 'Stream', tone: 'stream' },
	tradSound: { slot: 'tradSound', service: 'Traditional', role: 'Sound', tone: 'sound' },
	tradPro: { slot: 'tradPro', service: 'Traditional', role: 'ProPresenter', tone: 'pp' },
	tradCamera: { slot: 'tradCamera', service: 'Traditional', role: 'Camera', tone: 'cam' },
	contSound: { slot: 'contSound', service: 'Contemporary', role: 'Sound', tone: 'sound' },
	contPro: { slot: 'contPro', service: 'Contemporary', role: 'ProPresenter', tone: 'pp' },
	photo: { slot: 'photo', service: 'Both services', role: 'Photo', tone: 'photo' },
	video: { slot: 'video', service: 'Both services', role: 'Video', tone: 'video' }
};

const STORED_ROLE: Record<string, string> = {
	stream: 'Stream',
	sound: 'Sound',
	pro: 'ProPresenter',
	camera: 'Camera',
	photo: 'Photo',
	video: 'Video'
};

/** What any seat is: the old eight as written above, every other worked out from its key. */
export function jobInfo(slot: string): JobInfo | undefined {
	if (Object.hasOwn(FIXED_JOBS, slot)) return FIXED_JOBS[slot as FixedSlotKey];
	const s = parseSlot(slot);
	if (!s) return undefined;
	return {
		slot: s.slot,
		service: s.part === 'day' ? 'Both services' : serviceIdOf(s.part),
		role: STORED_ROLE[s.job] ?? s.job,
		tone: jobRecord(s.job)?.hue ?? 'cam'
	};
}

/**
 * `JOBS[slot]` for any seat key. Listing it (`Object.keys`) gives only the eight old keys: code
 * that means "every seat of a row" asks `allSlots(row.slots)` (src/lib/slots.ts).
 */
export const JOBS: Record<SlotKey, JobInfo> = new Proxy(FIXED_JOBS as Record<string, JobInfo>, {
	get: (fixed, key) => (typeof key === 'string' ? (fixed[key] ?? jobInfo(key)) : undefined),
	has: (fixed, key) => typeof key === 'string' && (key in fixed || !!parseSlot(key))
});

/** The three areas of the signed-in hub, in sidebar order. */
export const NAV_SECTIONS = [
	{ id: 'schedule', label: 'Schedule' },
	{ id: 'academy', label: 'Learn' },
	{ id: 'team', label: 'Team' }
] as const;

export type NavSection = (typeof NAV_SECTIONS)[number]['id'];

/**
 * The small headed groups inside the Team area (audit H5, docs/DESIGN.md "Frame"). Order here is
 * the order drawn. Only the signed-in team workspace uses them; the guest list ("Read") and the
 * Worship workspace stay flat. Source of truth for the sidebar and the phone More sheet.
 */
export const NAV_GROUPS = [
	{ id: 'talk', label: 'Talk' },
	{ id: 'work', label: 'Work' },
	{ id: 'kit', label: 'Kit' },
	{ id: 'people', label: 'People' }
] as const;
export type NavGroupId = (typeof NAV_GROUPS)[number]['id'];
export const NAV_GROUP_IDS: readonly NavGroupId[] = NAV_GROUPS.map((g) => g.id);

export interface NavItem {
	href: string;
	label: string;
	/** A shorter label for the phone tab bar. */
	short?: string;
	/**
	 * One line on what the place is for, under its name in the phone More sheet (the sidebar
	 * ignores it). Usually left out: `NAV_BLURBS` holds the words once per page.
	 */
	blurb?: string;
	icon:
		| 'home'
		| 'calendar'
		| 'team'
		| 'list'
		| 'book'
		| 'mail'
		| 'user'
		| 'inbox'
		| 'camera'
		| 'wrench'
		| 'layers'
		| 'megaphone'
		| 'chat'
		| 'chart';
	section: NavSection;
	/** The headed group inside the Team area (`NAV_GROUPS`); only Team items carry one. */
	group?: NavGroupId;
	/** One of the three places in the phone tab bar beside "More". */
	bar: boolean;
	/** Other pages this item stands for (they have no item of their own). */
	also?: readonly string[];
	/** Shown only to people who can this (the off-rota guest list). */
	cap?: Capability;
	/** Shown to people who can any of these (instead of `cap`; the guest Academy). */
	anyCap?: readonly Capability[];
	/** Exists only while the hub setting teamFocus is on (guest items step 5 made reachable). */
	focusOnly?: boolean;
	/**
	 * Pinned to the foot of the wide sidebar (Sidebar.svelte), apart from the three areas: the
	 * person's own utilities (help, details, settings), never a destination of an area. The phone
	 * More sheet lists them like any other item. DESIGN.md "Sidebar foot".
	 */
	foot?: boolean;
	/** Shown only while the youth account switch is on (layout data `youthOn`). */
	youth?: boolean;
	/** Shown only while the hub setting teamChat is on and chat is open to the person (layout data `chatOn`). */
	chat?: boolean;
	/** Shown only while the hub setting bandRota is on (layout data `bandOn`). */
	band?: boolean;
	/**
	 * The teams this page is for (docs/TEAMS-PLAN.md, src/lib/team-focus.ts). Focus, never a lock:
	 * `cap` decides if the item exists, `teams` only whether it sits in the sidebar and phone bar or
	 * under More, "Other teams", while the hub setting teamFocus is on. None means everyone.
	 */
	teams?: readonly TeamId[];
}

/**
 * Shelved 2026-12-06 (Nathan: fewer places, so the important ones stand out): these pages still
 * work and keep their data, but have no item in the sidebar or the phone More sheet. Search
 * still finds them. For you is the bell. Team news came back off the shelf 2026-12-08 (its own
 * page, in the Talk group of the AV Team and Creative workspaces). Taking an address out of this
 * list brings its item back.
 */
export const SHELVED_NAV: readonly string[] = [
	'/my/events',
	'/my/for-you',
	'/my/series',
	'/my/faith',
	'/my/galleries'
];
export const notShelved = (i: { href: string }) => !SHELVED_NAV.includes(i.href);
/** Off the rota the frame has no bell, so For you keeps its item there. */
export const notShelvedGuest = (i: { href: string }) => i.href === '/my/for-you' || notShelved(i);

/**
 * The team workspace in the sidebar and the phone bar, in three areas: Schedule, Academy,
 * Team. The checklist has no item: it is reached from This Sunday and from the Academy, and
 * `also` keeps This Sunday lit on it. The Academy's views (courses, job paths, guides,
 * Churchfront) are `academyTabs`: tabs inside its pages on phones, sub-rows under this one item in the
 * wide sidebar (Sidebar.svelte expands it), never more items here. The phone bar is
 * My Sundays, This Sunday and Academy: This Sunday is the page used in the booth on the
 * morning itself (team, order of service, checklist).
 */
export const teamWorkspace: readonly NavItem[] = [
	{
		href: '/my',
		label: 'My Sundays',
		icon: 'calendar',
		section: 'schedule',
		bar: true,
		also: ['/my/first-sunday', '/my/swap', '/my/availability', '/my/open-jobs'],
		teams: ['av', 'creative']
	},
	{
		href: '/my/this-sunday',
		label: 'This Sunday',
		icon: 'team',
		section: 'schedule',
		bar: true,
		also: ['/my/checklist', '/my/captions', '/my/next-sunday'],
		// The booth's boards (live.follow), or the Creative Sunday brief (shoots.read).
		anyCap: ['live.follow', 'shoots.read'],
		teams: ['av', 'creative']
	},
	// Everyone's Sundays, read only (the Sheet's Schedule, This Sunday and By Person tabs).
	{
		href: '/my/rota',
		label: 'Full rota',
		icon: 'list',
		section: 'schedule',
		bar: false,
		// Many weeks (slice 10 of the service page plan) is the same page at its new address.
		also: ['/my/schedule'],
		cap: 'team.enter',
		teams: ['av', 'creative']
	},
	// Your teams' events off the Sunday grid (docs/REFERENCE.md "Events rota"): any day, any crew shape.
	{
		href: '/my/events',
		label: 'Events',
		icon: 'calendar',
		section: 'schedule',
		bar: false,
		cap: 'events.read'
	},
	// Carries the unread count (layout data `forYou`); first in the phone "More" sheet.
	{ href: '/my/for-you', label: 'For you', icon: 'inbox', section: 'schedule', bar: false },
	{
		href: '/my/learn',
		label: 'Academy',
		short: 'Academy',
		icon: 'book',
		section: 'academy',
		bar: true,
		also: ['/wiki', '/my/training']
	},
	// Who everyone is (docs/REFERENCE.md "Profiles and team directory"), capability team.directory.
	{
		href: '/my/team',
		label: 'Team directory',
		icon: 'user',
		section: 'team',
		group: 'people',
		bar: false
	},
	// Your own numbers and the team's year as counts, no names (docs/REFERENCE.md "Insights").
	{
		href: '/my/insights',
		label: 'Insights',
		icon: 'chart',
		section: 'team',
		group: 'people',
		bar: false
	},
	{ href: '/my/news', label: 'News', icon: 'mail', section: 'team', group: 'talk', bar: false },
	// The sermon series calendar, read only (docs/REFERENCE.md "Sunday prep").
	{
		href: '/my/series',
		label: 'Series',
		icon: 'calendar',
		section: 'team',
		group: 'people',
		bar: false,
		cap: 'prep.read'
	},
	// Team chat (docs/REFERENCE.md "Team chat"): rooms made from Teams. Only while teamChat is on; carries the
	// neutral unread count (layout data `chatUnread`). Phones reach it from More.
	{
		href: '/my/chat',
		label: 'Chat',
		icon: 'chat',
		section: 'team',
		group: 'talk',
		bar: false,
		cap: 'chat.read',
		chat: true
	},
	// Prayer (docs/REFERENCE.md "Faith across the hub"): today's reading and the Daily Office. Not
	// learning (the Academy is job training), not a Sunday duty (Schedule): it sits in Talk beside
	// Chat, where #devotions lives. The office is a focused screen, so it lights this item.
	{
		href: '/my/faith',
		label: 'Prayer',
		icon: 'book',
		section: 'team',
		group: 'talk',
		bar: false,
		also: ['/my/office']
	},
	// Ask the Media Team for work and follow your requests (docs/REFERENCE.md "Media requests").
	{
		href: '/my/requests',
		label: 'Requests',
		icon: 'mail',
		section: 'team',
		group: 'work',
		bar: false,
		cap: 'requests.send'
	},
	{
		href: '/my/shoots',
		label: 'Shoots',
		icon: 'camera',
		section: 'team',
		group: 'work',
		bar: false,
		cap: 'shoots.read',
		teams: ['creative']
	},
	// The brand kit and shared galleries (docs/REFERENCE.md "Brand kit", "Galleries"), beside Shoots.
	{
		href: '/my/brand',
		label: 'Brand kit',
		icon: 'layers',
		section: 'team',
		group: 'kit',
		bar: false,
		cap: 'brand.read',
		teams: ['creative']
	},
	{
		href: '/my/galleries',
		label: 'Galleries',
		icon: 'camera',
		section: 'team',
		group: 'kit',
		bar: false,
		cap: 'galleries.read'
	},
	// The Creative team's social desk (docs/REFERENCE.md "Social desk"), beside Shoots. Its views (the format
	// library, the playbook and the look-back) are ui/Tabs on the board, never sidebar items.
	{
		href: '/my/social',
		label: 'Social',
		icon: 'megaphone',
		section: 'team',
		group: 'work',
		bar: false,
		cap: 'social.read',
		also: [
			'/my/social/formats',
			'/my/social/playbook',
			'/my/social/look-back',
			'/my/social/reviews'
		],
		teams: ['creative']
	},
	// The equipment list and the "Something's wrong" cards (docs/REFERENCE.md "Gear, faults and panic cards").
	{
		href: '/my/gear',
		label: 'Gear',
		icon: 'layers',
		section: 'team',
		group: 'kit',
		bar: false,
		cap: 'gear.read',
		teams: ['av']
	},
	// The team's to-do list (docs/REFERENCE.md "Team to-dos"): small jobs between Sundays.
	{
		href: '/my/todos',
		label: 'To-dos',
		icon: 'list',
		section: 'team',
		group: 'work',
		bar: false,
		cap: 'todos.read'
	},
	// The person's own utilities, pinned to the sidebar's foot (`foot`). "Something's wrong?" is
	// the one help door (/my/help: gear.read for the booth; shoots.read lands on Creative help), so it
	// carries no `teams`.
	{
		href: '/my/help',
		label: "Something's wrong?",
		short: 'Help',
		icon: 'wrench',
		section: 'team',
		bar: false,
		anyCap: ['gear.read', 'shoots.read'],
		foot: true,
		also: ['/my/problem']
	},
	{
		href: '/my/details',
		label: 'My details',
		icon: 'user',
		section: 'team',
		bar: false,
		foot: true
	},
	{
		href: '/my/settings',
		label: 'Settings',
		icon: 'wrench',
		section: 'team',
		bar: false,
		foot: true
	}
];

/** Church staff and editors off the rota have no Sundays and no Academy: only the guides. */
export const guestWorkspace: readonly NavItem[] = [
	{
		href: '/wiki',
		label: 'Guides',
		icon: 'book',
		section: 'academy',
		bar: true,
		cap: 'guides.read'
	},
	// A Creative leader off the rota (grant only) still gets the social desk.
	{
		href: '/my/social',
		label: 'Social',
		icon: 'megaphone',
		section: 'team',
		group: 'work',
		bar: true,
		cap: 'social.read',
		teams: ['creative']
	},
	// A youth creator or approver off the rota, only while the switch is on.
	{
		href: '/my/social?account=youth',
		label: 'Youth social',
		short: 'Youth',
		icon: 'megaphone',
		section: 'team',
		group: 'work',
		bar: true,
		cap: 'social.youth.make',
		youth: true,
		teams: ['youth']
	},
	// Off the rota, since step 5 (docs/TEAMS-PLAN.md): the Academy for the Creative team and for a
	// youth creator (only while the switch is on), the shoot board and the bell. The Academy and
	// Shoots are in the frame with focus off too since the flow audit (2026-12-11): a Creative
	// member lands on the Academy, so it must be in their menu; the bell stays focus only.
	{
		href: '/my/learn',
		label: 'Academy',
		short: 'Academy',
		icon: 'book',
		section: 'academy',
		// Not a bar place with focus off: Overview, Guides and the team's own place keep the three.
		bar: false,
		anyCap: ['academy.guest', 'social.youth.make']
	},
	{
		href: '/my/shoots',
		label: 'Shoots',
		icon: 'camera',
		section: 'team',
		group: 'work',
		bar: false,
		cap: 'shoots.read',
		teams: ['creative']
	},
	{
		href: '/my/brand',
		label: 'Brand kit',
		icon: 'layers',
		section: 'team',
		group: 'kit',
		bar: false,
		cap: 'brand.read'
	},
	{
		href: '/my/galleries',
		label: 'Galleries',
		icon: 'camera',
		section: 'team',
		group: 'kit',
		bar: false,
		cap: 'galleries.read'
	},
	{
		href: '/my/for-you',
		label: 'For you',
		icon: 'inbox',
		section: 'schedule',
		bar: false,
		cap: 'notices.read',
		focusOnly: true
	},
	// The shared team pages that are not AV kit, for the Creative team off the rota (flow audit
	// 2026-12-11, package 1). Each page checks its own capability again.
	{
		href: '/my/chat',
		label: 'Chat',
		icon: 'chat',
		section: 'team',
		group: 'talk',
		bar: false,
		cap: 'chat.read',
		chat: true
	},
	{
		href: '/my/news',
		label: 'News',
		icon: 'mail',
		section: 'team',
		group: 'talk',
		bar: false,
		cap: 'news.read'
	},
	{
		href: '/my/requests',
		label: 'Requests',
		icon: 'mail',
		section: 'team',
		group: 'work',
		bar: false,
		cap: 'requests.send'
	},
	{
		href: '/my/series',
		label: 'Series',
		icon: 'calendar',
		section: 'team',
		group: 'people',
		bar: false,
		cap: 'prep.read'
	},
	{
		href: '/my/team',
		label: 'Team directory',
		icon: 'user',
		section: 'team',
		group: 'people',
		bar: false,
		cap: 'team.directory'
	},
	{
		href: '/my/insights',
		label: 'Insights',
		icon: 'chart',
		section: 'team',
		group: 'people',
		bar: false,
		cap: 'insights.read'
	},
	// Your own profile and settings (flow audit 2026-12-11, package 1): everyone signed in has
	// Settings (text size and theme must always work); the profile is the directory's.
	{
		href: '/my/details',
		label: 'My details',
		icon: 'user',
		section: 'team',
		bar: false,
		foot: true,
		cap: 'team.directory'
	},
	{
		href: '/my/settings',
		label: 'Settings',
		icon: 'wrench',
		section: 'team',
		bar: false,
		foot: true,
		// Only beside another page here: a bare guest holds nothing and lands on /welcome.
		anyCap: [
			'notices.read',
			'academy.guest',
			'social.read',
			'social.youth.make',
			'shoots.read',
			'team.directory',
			'guides.read'
		]
	}
];

/**
 * The Worship workspace (docs/REFERENCE.md "Worship team"): the worship team's own sidebar and phone bar,
 * split the same way. The Academy is the shared one (/my/learn, with /wiki), which shows a
 * worship-only reader their courses, the guides and Churchfront, and nothing from the rota.
 */
export const worshipWorkspace: readonly NavItem[] = [
	{ href: '/worship-team', label: 'Overview', icon: 'home', section: 'schedule', bar: true },
	// The order sits under More (flow audit 2026-12-11): it is reached from Overview's header
	// button and from each band Sunday, and takes the bar slot back only for someone who has no
	// Band item (`worshipBar`).
	{
		href: '/worship-team/order',
		label: 'Order of service',
		short: 'Order',
		icon: 'list',
		section: 'schedule',
		bar: false
	},
	// The band's own pages (step 3 of the worship band rota): My Sundays, the band rota, the AV crew
	// and "Me". Drawn only while bandRota is on and the person may read the band (`worshipItemsFor`).
	// In the phone bar: a band member's own Sundays are one tap from anywhere.
	{
		href: '/worship-team/band',
		label: 'Band',
		icon: 'team',
		section: 'schedule',
		bar: true,
		cap: 'band.read',
		band: true
	},
	{
		href: '/my/learn',
		label: 'Academy',
		short: 'Academy',
		icon: 'book',
		section: 'academy',
		bar: true,
		also: ['/wiki']
	},
	{ href: '/worship-team/news', label: 'News', icon: 'mail', section: 'team', bar: false },
	// Team chat (the worship team has it since 2026-12-09, the leader as a chat leader): drawn only
	// while teamChat is on and chat is open to the person (`worshipItemsFor`).
	{
		href: '/my/chat',
		label: 'Chat',
		icon: 'chat',
		section: 'team',
		bar: false,
		cap: 'chat.read',
		chat: true
	},
	// Who is on the team (2026-12-09): the directory, first name and last initial for off-Roster people.
	{
		href: '/my/team',
		label: 'Team',
		icon: 'team',
		section: 'team',
		bar: false,
		cap: 'team.directory'
	},
	{
		href: '/worship-team/help',
		label: "Something's wrong?",
		short: 'Help',
		icon: 'wrench',
		section: 'team',
		bar: false
	},
	// Media requests (flow audit 2026-12-11): ask the Media Team for something, as the rota can.
	{
		href: '/my/requests',
		label: 'Requests',
		icon: 'mail',
		section: 'team',
		bar: false,
		cap: 'requests.send'
	},
	// Your own profile and settings (flow audit 2026-12-11, package 1): everyone signed in has
	// Settings (text size and theme must always work); the profile is the directory's.
	{
		href: '/my/details',
		label: 'My details',
		icon: 'user',
		section: 'team',
		bar: false,
		foot: true,
		cap: 'team.directory'
	},
	{
		href: '/my/settings',
		label: 'Settings',
		icon: 'wrench',
		section: 'team',
		bar: false,
		foot: true
	}
];

/** The Worship workspace's items for these roles: the Chat item only with chat.read and chat on. */
export function worshipItemsFor(
	roles: readonly AnyRole[] | undefined,
	chatOn: boolean | undefined,
	bandOn?: boolean
) {
	return worshipWorkspace.filter(
		(i) => (!i.cap || can(roles ?? [], i.cap)) && (!i.chat || !!chatOn) && (!i.band || !!bandOn)
	);
}

/**
 * The Worship phone bar: Overview, Band, Academy (flow audit 2026-12-11). Someone with no Band
 * item (the band rota off, or no band.read) gets the first other places in their menu order, so
 * the bar never shows fewer than three places when the menu has them (Order of service first).
 */
export function worshipBar<T extends { bar?: boolean; foot?: boolean }>(items: readonly T[]): T[] {
	const picked = items.filter((i) => i.bar);
	for (const i of items) {
		if (picked.length < 3 && !picked.includes(i) && !i.foot) picked.push(i);
	}
	return items.filter((i) => picked.includes(i));
}

/** The pathname is inside the Worship workspace's own pages. */
export function inWorship(pathname: string): boolean {
	return pathname === '/worship-team' || pathname.startsWith('/worship-team/');
}

const under = (path: string, href: string) => {
	const h = href.split('?')[0];
	return path === h || path.startsWith(`${h}/`);
};
const trimmed = (pathname: string) => pathname.replace(/\/$/, '') || '/';
const owns = (item: NavItem, path: string) =>
	under(path, item.href) || !!item.also?.some((a) => under(path, a));

/** Is `href` the current page of the Worship workspace? "/worship-team" is its Overview only. */
export function worshipCurrent(pathname: string, href: string): boolean {
	const path = trimmed(pathname);
	if (href === '/worship-team') return path === '/worship-team';
	const item = worshipWorkspace.find((i) => i.href === href);
	return item ? owns(item, path) : under(path, href);
}

/**
 * The views of the Academy (ui/Tabs), job-first (docs/ACADEMY-PLAN.md, 2026-11-30): Home, the
 * job paths (team only: a worship-only reader has none), the Library (courses, guides,
 * practice and Churchfront in one list; the guides keep their /wiki addresses) and Progress (the
 * one place the numbers live). Four tabs, and a fifth, Team training, for the leaders who sign
 * people off or give learning (`leadsTraining`); five is the most an Academy may have.
 */
export function academyTabs(roles: readonly AnyRole[] | undefined) {
	return [
		{ href: '/my/learn', label: 'Home' },
		...(can(roles ?? [], 'team.enter') ? [{ href: '/my/learn/paths', label: 'My jobs' }] : []),
		{ href: LIBRARY.href, label: 'Library' },
		{ href: '/my/learn/progress', label: 'Progress' },
		...(leadsTraining(roles) ? [{ href: TEAM_TRAINING, label: 'Team training' }] : [])
	];
}

/**
 * The leaders' place in the Academy (DESIGN.md "Team training"): the AV training board (a
 * Sunday sign-off, `rota.edit`) and assigned learning (`learning.assign`). Its moves and gifts
 * post to the leaders' own actions on /admin/training and /admin/training/assigned, never a
 * second write path.
 */
export const TEAM_TRAINING = '/my/learn/team';

/** May open Team training: signs people off on the AV board, or gives learning. */
export function leadsTraining(roles: readonly AnyRole[] | null | undefined): boolean {
	return can(roles ?? [], 'rota.edit') || can(roles ?? [], 'learning.assign');
}

const ACADEMY_HOME = { href: '/my/learn', label: 'Academy' };
const ACADEMY_PATHS = { href: '/my/learn/paths', label: 'My jobs' };
const PRACTICE = { href: '/my/learn/practice', label: 'Practice' };
const LIBRARY = { href: '/my/learn/library', label: 'Library' };
/** Pages that are views over the Library: courses and lessons, the guides, Churchfront. */
const LIBRARY_PAGES = [
	'/my/learn/library',
	'/my/learn/courses',
	'/my/learn/c',
	'/my/learn/churchfront',
	'/my/learn/panels',
	'/my/learn/terms',
	'/wiki'
];
/** The trainers (#lib/trainers.ts): Academy pages with no tab of their own, each under its own job. */
const TRAINER_JOBS: Record<string, { job: string; label: string }> = {
	'/my/learn/desk': {
		job: 'sound',
		get label() {
			return jobName('sound');
		}
	},
	'/my/learn/slides': {
		job: 'pro',
		get label() {
			return jobName('pro');
		}
	},
	'/my/learn/stream': {
		job: 'stream',
		get label() {
			return jobName('stream');
		}
	}
};

/**
 * Where an Academy page sits (DESIGN.md "Trainers", navigation state): which Academy tab is lit
 * and the breadcrumb above its h1. Practice and the three trainers are practice for a job, so
 * they light Paths and read "Academy > Job paths" (a trainer adds "> Practice"). The sidebar
 * and the phone bar light the one Academy item on every Academy page (`workspaceCurrent`); the
 * wide sidebar's Academy sub-rows light the row for `tab`.
 */
export function academyPlace(pathname: string): {
	tab: string;
	crumbs: { href: string; label: string }[];
	/**
	 * A deep page's one way back on a phone (wave 2.4): a trainer to its job, a drill to
	 * Practice, Practice and a course to the Library, a lesson or the exam to its course (the
	 * page passes the course's own title as the label). The four tab pages have none.
	 */
	back?: { href: string; label: string };
} {
	const path = trimmed(pathname);
	// A trainer is practice for a job: "Academy > My jobs > Sound" (ACADEMY-PLAN phase 4).
	const trainer = Object.keys(TRAINER_JOBS).find((t) => under(path, t));
	if (trainer) {
		const { job, label } = TRAINER_JOBS[trainer];
		const jobPage = { href: `/my/learn/paths?job=${job}`, label };
		return {
			tab: ACADEMY_PATHS.href,
			crumbs: [ACADEMY_HOME, ACADEMY_PATHS, jobPage],
			back: jobPage
		};
	}
	// Practice drills are a kind in the Library (ACADEMY-PLAN phase 3).
	if (under(path, PRACTICE.href))
		return {
			tab: LIBRARY.href,
			crumbs: [ACADEMY_HOME, LIBRARY],
			back: path === PRACTICE.href ? LIBRARY : PRACTICE
		};
	if (LIBRARY_PAGES.some((t) => under(path, t))) {
		// /my/learn/c/<course> goes back to the Library; anything under it to the course.
		const course = /^\/my\/learn\/c\/([^/]+)(\/.+)?$/.exec(path);
		return {
			tab: LIBRARY.href,
			crumbs: path === LIBRARY.href ? [ACADEMY_HOME] : [ACADEMY_HOME, LIBRARY],
			...(course
				? { back: course[2] ? { href: `/my/learn/c/${course[1]}`, label: 'Course' } : LIBRARY }
				: {})
		};
	}
	const tab =
		['/my/learn/paths', '/my/learn/progress', TEAM_TRAINING].find((t) => under(path, t)) ??
		'/my/learn';
	return { tab, crumbs: [ACADEMY_HOME] };
}

/** Who has an Academy: the team, the worship and Creative teams (church staff read the guides only). */
export function hasAcademy(roles: readonly AnyRole[] | undefined): boolean {
	return (
		can(roles ?? [], 'team.enter') ||
		can(roles ?? [], 'worship.enter') ||
		can(roles ?? [], 'academy.guest')
	);
}

/** Is `href` the current page of the team workspace? "/my" covers the pages no item owns. */
/**
 * The More sheet's one line per place, written once per page (the same page sits in several
 * nav lists). No entry, no second line. Plain words, what you find there.
 */
export const NAV_BLURBS: Readonly<Record<string, string>> = {
	'/my': 'When you are on, and your answer',
	'/my/this-sunday': 'Who is on, the order and the checklist',
	'/my/rota': "Everyone's Sundays, week by week",
	'/my/insights': "Your Sundays and the team's year in numbers",
	'/my/events': 'Services and events off the Sunday rota',
	'/my/for-you': 'Things waiting for you',
	'/my/learn': 'Courses, your jobs and practice',
	'/my/team': 'Who is on the team',
	'/my/news': 'What the team needs to know',
	'/my/chat': 'Rooms for your teams',
	'/my/faith': 'Today’s reading and the Daily Office',
	'/my/requests': 'Ask the Media Team for work',
	'/my/shoots': 'Photo and video jobs to pick up',
	'/my/series': 'What we are preaching and when',
	'/my/brand': 'Logos, colours, fonts and templates',
	'/my/galleries': 'Pictures shared with you',
	'/my/todos': 'Small jobs between Sundays',
	'/my/social': "This week's posts",
	'/my/social?account=youth': 'Posts for the youth account',
	'/my/gear': 'What is in the booth and what is broken',
	'/my/help': 'Something wrong? Start here',
	'/my/details': 'Your name, picture and contact choices',
	'/my/settings': 'Text size, alerts and this phone',
	'/wiki': 'How to do each job, step by step',
	'/worship-team': 'This Sunday for the band',
	'/worship-team/order': 'The run of the service',
	'/worship-team/news': 'What the band needs to know',
	'/worship-team/help': 'Something wrong? Start here',
	'/admin': 'What needs you as a leader today'
};

/** An item's More sheet line: its own `blurb`, else the page's entry in `NAV_BLURBS`. */
export function navBlurb(item: { href: string; blurb?: string }): string | undefined {
	return item.blurb ?? NAV_BLURBS[item.href];
}

export function workspaceCurrent(pathname: string, href: string): boolean {
	const path = trimmed(pathname);
	const item = teamWorkspace.find((i) => i.href === href);
	if (!item) return under(path, href);
	if (href !== '/my') return owns(item, path);
	return (
		path === '/my' ||
		(under(path, '/my') && !teamWorkspace.some((t) => t.href !== '/my' && owns(t, path)))
	);
}

/**
 * Start time ("9:00") of a service on a date. Setup holds the times before and after the
 * swap date (Setup C7); a special row has no regular time, so null.
 */
export function serviceTime(
	setup: Setup | null | undefined,
	name: ServiceName,
	date: string,
	special = false
): string | null {
	if (special) return null;
	// A date's own time, or one changed from a date on, comes before the usual.
	const changed = valueOn(catalog(), serviceKeyOf(name), 'time', date);
	if (changed) return changed;
	// By the permanent key, so a rename changes nothing; a copy without keys still has the old words.
	const s = setup?.services.find((x) => (x.key ?? x.name) === name);
	// An added service keeps its own time; the first two's are in Setup, around the swap date.
	if (!s) return findService(name)?.time || null;
	if (!setup) return null;
	return setup.swapDate && date >= setup.swapDate ? s.after : s.before;
}

/**
 * "11:00" minus 45 minutes -> "10:15". Times are the Sheet's 12-hour clock without am/pm; an
 * hour of 13 or more means the Sheet (or a copy of it) used a 24-hour clock, and the answer
 * stays on that clock ("19:30" minus 45 -> "18:45").
 */
export function minusMinutes(time: string, minutes: number): string {
	const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
	if (!m) return time;
	let total = Number(m[1]) * 60 + Number(m[2]) - minutes;
	if (Number(m[1]) >= 13) {
		total = ((total % 1440) + 1440) % 1440;
		return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
	}
	total = ((total % 720) + 720) % 720;
	const h = Math.floor(total / 60) || 12;
	return `${h}:${String(total % 60).padStart(2, '0')}`;
}

/** Minutes past midnight for a service time on either clock; null when it is not a time. */
export function timeMinutes(time: string): number | null {
	const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
	if (!m) return null;
	const h = Number(m[1]);
	const min = Number(m[2]);
	// The Sheet's rule: 7:00 to 11:59 is morning, 12:00 to 6:59 is afternoon. 13 and up is 24-hour.
	return (h >= 1 && h <= 6 ? h + 12 : h) * 60 + min;
}

/**
 * The ONE way a service or arrival time is written for people: "9:30 am", "7:40 pm", "12:15 pm".
 * Takes the Sheet's 12-hour clock without am/pm or a 24-hour time ("19:40"), so "19:40 pm" can
 * never appear. Anything that is not a time comes back as it was.
 */
export function timeWords(time: string): string {
	const total = timeMinutes(time);
	if (total === null) return time;
	const h24 = Math.floor(total / 60) % 24;
	const min = String(total % 60).padStart(2, '0');
	const h = h24 % 12 || 12;
	return `${h}:${min} ${h24 >= 12 ? 'pm' : 'am'}`;
}

/** "9:00" -> "9:00 am" (same as timeWords; kept for the many callers). */
/** True when a name list names more than one person ("Josh and Leslie", "Josh, Leslie, Pat"). */
export function namesAreMany(names: string): boolean {
	return /,| and | or /.test(names);
}

export function withAmPm(time: string): string {
	return timeWords(time);
}

const DATE_UTC = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);

/** "Sunday, November 29" */
export function longDate(iso: string): string {
	return DATE_UTC(iso).toLocaleDateString('en-US', {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/** "Sun, Nov 29": the one short day format, for rows, cards and the top rail's Sunday chip
 *  (`chipDay` in top-rail.ts). */
export function dayDate(iso: string): string {
	return DATE_UTC(iso).toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/** "Nov 29" */
export function shortDate(iso: string): string {
	return DATE_UTC(iso).toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/** { month: "DEC", day: "13", weekday: "Sunday" } for the date tiles. */
export function dateTile(iso: string) {
	const d = DATE_UTC(iso);
	const f = (o: Intl.DateTimeFormatOptions) =>
		d.toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
	return {
		month: f({ month: 'short' }).toUpperCase(),
		day: f({ day: 'numeric' }),
		weekday: f({ weekday: 'long' })
	};
}

/** Whole days from `from` to `to` (both yyyy-MM-dd). */
export function daysBetween(from: string, to: string): number {
	return Math.round((DATE_UTC(to).getTime() - DATE_UTC(from).getTime()) / 86_400_000);
}

/** "Today", "Tomorrow", "In 8 days". */
export function inDays(from: string, to: string): string {
	const n = daysBetween(from, to);
	if (n <= 0) return 'Today';
	if (n === 1) return 'Tomorrow';
	return `In ${n} days`;
}

/** A row's own label: the note for a special service, else the date's weekday name. */
export function rowLabel(s: Pick<Service, 'special' | 'note' | 'date'>): string {
	return s.special && s.note ? s.note : '';
}

/** The jobs `rota` holds on a row, in rota order. */
export function jobsOf(s: Pick<Service, 'slots'>, rota: string): JobInfo[] {
	return allSlots(s.slots)
		.filter((k) => s.slots[k] === rota)
		.map((k) => JOBS[k]);
}

/** "ProPresenter, Traditional" / "Sound, Contemporary and Camera, Traditional". */
export function jobWords(jobs: { role: string; service: string }[]): string {
	const parts = jobs.map((j) => `${jobName(j.role)}, ${serviceWords(j.service)}`);
	return parts.length > 1
		? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
		: (parts[0] ?? '');
}

/** A calendar file for one volunteer's row: one event per job, from arrival to 75 minutes after the start. */
export interface CalendarRow {
	id: string;
	date: string;
	note: string;
	special: boolean;
	jobs: {
		role: string;
		service: string;
		time: string | null;
		/** Photo and Video (both services): the later service's time; the event runs to 75 minutes after it. */
		also?: string | null;
		arrive: string | null;
		room: string;
	}[];
}

export function myCalendar(row: CalendarRow): string {
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Crestview Media Team//Hub//EN',
		...calendarEvents(row),
		'END:VCALENDAR',
		''
	].join('\r\n');
}

/**
 * The VEVENTs for one row, CRLF-joined each. `stamp` is the DTSTAMP (UTC, yyyyMMddTHHmmssZ);
 * the one-file download uses the row's date. The feed (calendar-feed.ts) passes its own.
 */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function calendarEvents(row: CalendarRow, stamp?: string): string[] {
	const ymd = row.date.replaceAll('-', '');
	const uidBase = row.id.replace('#', '-');
	// The Sheet's regular times are morning times on a 12-hour clock ("9:00", "11:00").
	const clock = (time: string, addMinutes = 0) => {
		const [h, m] = time.split(':').map(Number);
		const total = h * 60 + m + addMinutes;
		const hh = String(Math.floor(total / 60)).padStart(2, '0');
		return `${ymd}T${hh}${String(total % 60).padStart(2, '0')}00`;
	};
	return row.jobs.map((j) => {
		const lines = [
			'BEGIN:VEVENT',
			// The day, the job and its service: never its place in a list, so a later file for the
			// same job replaces the entry instead of adding one. A slot has one holder.
			`UID:${uidBase}-${slug(j.role)}-${slug(j.service)}@crestview-media-hub`,
			`DTSTAMP:${stamp ?? `${ymd}T000000Z`}`
		];
		if (j.time) {
			lines.push(
				`DTSTART;TZID=America/New_York:${clock(j.arrive ?? j.time)}`,
				`DTEND;TZID=America/New_York:${clock(j.also ?? j.time, 75)}`
			);
		} else {
			lines.push(`DTSTART;VALUE=DATE:${ymd}`);
		}
		const what = row.special && row.note ? row.note : serviceWords(j.service);
		lines.push(
			`SUMMARY:${icsText(`Crestview: ${jobName(j.role)}, ${what}`)}`,
			`LOCATION:${icsText(`${j.room}, Crestview Presbyterian Church`)}`,
			'END:VEVENT'
		);
		return lines.join('\r\n');
	});
}
