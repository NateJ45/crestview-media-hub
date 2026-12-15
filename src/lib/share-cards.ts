// Share cards: the picture a link shows when it is pasted into a chat, an email or a post.
// One designed 1200 x 630 card per place in the hub, drawn ahead of time by
// `node scripts/render-share-cards.mjs` into static/share/<key>.png (DESIGN.md "Share cards").
//
// A crawler that fetches a signed-in page is sent to /sign-in?next=..., so the sign-in page
// picks the card for `next`: a link to the Academy unfurls as "Academy", never as a sign-in
// form, and never with anything from inside the page (titles of guides, names, dates). The
// cards only name the place. Nothing here holds the hub's address: Seo.svelte joins the path
// to PUBLIC_ORIGIN, so a move to a new domain needs no new pictures.
import { adminGroupOf, inAdmin, type AdminGroupKey } from './admin-nav.js';

export type ShareIcon =
	| 'home'
	| 'live'
	| 'book'
	| 'team'
	| 'camera'
	| 'lock'
	| 'calendar'
	| 'list'
	| 'user'
	| 'layers'
	| 'mic'
	| 'chart'
	| 'wrench'
	| 'edit'
	| 'heart';

export interface ShareCard {
	key: string;
	/** Small label above the title: who it is for. */
	eyebrow: string;
	title: string;
	/** One short line under the title. */
	line: string;
	icon: ShareIcon;
	/** Public cards lead with an approved photo from static/photos (file stem). */
	photo?: string;
	/**
	 * Or a media library picture (id), fetched by the renderer from the live hub. The library
	 * can withdraw a picture, so the card is used only while the page's `libraryPhotos` still
	 * holds it as public-ready; otherwise `fallback` is shown (shareCardForPage).
	 */
	media?: string;
	fallback?: string;
	/** Signed-in places: the card says so in its foot. */
	signIn?: boolean;
	/** Alt text for og:image:alt. */
	alt: string;
}

const card = (c: Omit<ShareCard, 'alt'> & { alt?: string }): ShareCard => ({
	...c,
	alt: c.alt ?? `${c.title}: ${c.line}`
});

const TEAM = 'Team hub';
const COORD = 'Coordinators';

/** Every card, by key. The renderer draws exactly these; the spec checks each file exists. */
export const SHARE_CARDS = {
	home: card({
		key: 'home',
		eyebrow: 'Crestview · volunteers welcome',
		title: 'Media & Worship',
		line: 'Sound and screens, photos and video, the band and the choir',
		icon: 'home',
		photo: '1-home-hero-sanctuary'
	}),
	av: card({
		key: 'av',
		eyebrow: 'Crestview Media & Worship',
		title: 'AV Team',
		line: 'The sound, the screens, the live stream and the cameras',
		icon: 'layers',
		photo: '2-sound-desk-worship-leader'
	}),
	watch: card({
		key: 'watch',
		eyebrow: 'Every Sunday',
		title: 'Watch live',
		line: 'The Crestview service, streamed from the sanctuary',
		icon: 'live',
		photo: '4-livestream-communion'
	}),
	learn: card({
		key: 'learn',
		eyebrow: 'Crestview Media & Worship',
		title: 'Learn the jobs',
		line: 'Sound, slides, cameras and the stream, step by step',
		icon: 'book',
		photo: '2-sound-desk-worship-leader'
	}),
	try: card({
		key: 'try',
		eyebrow: 'Crestview Media & Worship',
		title: 'Try a Sunday',
		line: 'Come along beside someone on the team. No experience needed.',
		icon: 'heart',
		photo: '6-visitor-welcome'
	}),
	creative: card({
		key: 'creative',
		eyebrow: 'Crestview Media & Worship',
		title: 'Creative team',
		line: 'Photos and video of church life',
		icon: 'camera',
		media: 'creative-hero-kickball',
		fallback: 'creative-plain'
	}),
	'creative-plain': card({
		key: 'creative-plain',
		eyebrow: 'Crestview Media & Worship',
		title: 'Creative team',
		line: 'Photos and video of church life',
		icon: 'camera',
		photo: '8-christmas-eve-balcony'
	}),
	'sing-play': card({
		key: 'sing-play',
		eyebrow: 'Crestview worship',
		title: 'Sing or play with us',
		line: 'The worship band and the choir',
		icon: 'mic',
		photo: '2-sound-desk-worship-leader'
	}),
	'sign-in': card({
		key: 'sign-in',
		eyebrow: TEAM,
		title: 'Team sign in',
		line: 'Your Sundays, guides and the booth, in one place',
		icon: 'lock'
	}),
	sundays: card({
		key: 'sundays',
		eyebrow: TEAM,
		title: 'My Sundays',
		line: 'When you are on, and what you are doing',
		icon: 'calendar',
		signIn: true
	}),
	'this-sunday': card({
		key: 'this-sunday',
		eyebrow: TEAM,
		title: 'This Sunday',
		line: 'The team, the order of service and the checklist',
		icon: 'team',
		signIn: true
	}),
	rota: card({
		key: 'rota',
		eyebrow: TEAM,
		title: 'The rota',
		line: 'Who is on, Sunday by Sunday',
		icon: 'list',
		signIn: true
	}),
	academy: card({
		key: 'academy',
		eyebrow: TEAM,
		title: 'Academy',
		line: 'Courses, job paths and practice',
		icon: 'book',
		signIn: true
	}),
	guides: card({
		key: 'guides',
		eyebrow: TEAM,
		title: 'Guides',
		line: 'How the booth works, written by the team',
		icon: 'book',
		signIn: true
	}),
	team: card({
		key: 'team',
		eyebrow: TEAM,
		title: 'The team',
		line: 'News, faces and what is for you',
		icon: 'user',
		signIn: true
	}),
	shoots: card({
		key: 'shoots',
		eyebrow: TEAM,
		title: 'Shoots and social',
		line: 'Photo and video jobs for the creative team',
		icon: 'camera',
		signIn: true
	}),
	gear: card({
		key: 'gear',
		eyebrow: TEAM,
		title: 'Gear and help',
		line: 'What is in the booth, and what to do when it breaks',
		icon: 'layers',
		signIn: true
	}),
	live: card({
		key: 'live',
		eyebrow: TEAM,
		title: 'Live Sunday',
		line: 'Follow the service, cue by cue',
		icon: 'live',
		signIn: true
	}),
	worship: card({
		key: 'worship',
		eyebrow: 'Worship team',
		title: 'Band and booth',
		line: 'The order of service and who is on the desk',
		icon: 'mic',
		signIn: true
	}),
	'admin-today': card({
		key: 'admin-today',
		eyebrow: COORD,
		title: 'Today',
		line: 'What needs a coordinator now',
		icon: 'home',
		signIn: true
	}),
	'admin-schedule': card({
		key: 'admin-schedule',
		eyebrow: COORD,
		title: 'Schedule',
		line: 'Building the rota, Sunday by Sunday',
		icon: 'calendar',
		signIn: true
	}),
	'admin-people': card({
		key: 'admin-people',
		eyebrow: COORD,
		title: 'People',
		line: 'Volunteers, training and new faces',
		icon: 'team',
		signIn: true
	}),
	'admin-academy': card({
		key: 'admin-academy',
		eyebrow: COORD,
		title: 'Academy',
		line: 'Paths, courses and checklists',
		icon: 'book',
		signIn: true
	}),
	'admin-content': card({
		key: 'admin-content',
		eyebrow: COORD,
		title: 'Content',
		line: 'Pages, pictures, guides and news',
		icon: 'edit',
		signIn: true
	}),
	'admin-insights': card({
		key: 'admin-insights',
		eyebrow: COORD,
		title: 'Insights',
		line: 'How the rota and the team are doing',
		icon: 'chart',
		signIn: true
	}),
	'admin-setup': card({
		key: 'admin-setup',
		eyebrow: COORD,
		title: 'Setup',
		line: 'Rota setup, switches and hub settings',
		icon: 'wrench',
		signIn: true
	})
} as const satisfies Record<string, ShareCard>;

export type ShareCardKey = keyof typeof SHARE_CARDS;

/** Path prefixes to card, longest first wins. Admin paths go by their nav group instead. */
const PREFIXES: ReadonlyArray<readonly [string, ShareCardKey]> = [
	['/watch', 'watch'],
	['/learn', 'learn'],
	['/try', 'try'],
	['/av', 'av'],
	['/creative', 'creative'],
	['/worship', 'sing-play'],
	['/sign-in', 'sign-in'],
	['/sign-out', 'sign-in'],
	['/welcome', 'sundays'],
	['/my/this-sunday', 'this-sunday'],
	['/my/checklist', 'this-sunday'],
	['/my/here', 'this-sunday'],
	['/my/rota', 'rota'],
	['/my/events', 'rota'],
	['/my/learn', 'academy'],
	['/my/training', 'academy'],
	['/wiki', 'guides'],
	['/my/team', 'team'],
	['/my/team/people', 'team'],
	['/my/news', 'team'],
	['/my/for-you', 'team'],
	['/my/details', 'team'],
	['/my/settings', 'team'],
	['/my/shoots', 'shoots'],
	['/my/social', 'shoots'],
	['/my/gear', 'gear'],
	['/my/help', 'gear'],
	['/my/problem', 'gear'],
	['/g', 'gear'],
	['/live', 'live'],
	['/worship-team', 'worship'],
	['/search', 'team'],
	['/my', 'sundays']
];

const ADMIN: Record<AdminGroupKey, ShareCardKey> = {
	today: 'admin-today',
	schedule: 'admin-schedule',
	// The band desk shares the Worship card (it is led from the Worship workspace).
	band: 'worship',
	order: 'worship',
	people: 'admin-people',
	academy: 'admin-academy',
	// The booth shares the gear card (its pages are the AV team's kit).
	booth: 'gear',
	content: 'admin-content',
	insights: 'admin-insights',
	setup: 'admin-setup'
};

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** The card for a hub path (no query). Anything unknown gets the home card. */
export function shareCardFor(pathname: string): ShareCard {
	const path = pathname.replace(/\/+$/, '') || '/';
	if (inAdmin(path)) return SHARE_CARDS[ADMIN[adminGroupOf(path)]];
	const hit = PREFIXES.find(([p]) => under(path, p));
	return SHARE_CARDS[hit ? hit[1] : 'home'];
}

/**
 * The card for the page being shown. On the sign-in page a same-site `next` picks the card of
 * the place the link was really for (the crawler was redirected here); anything else is ignored.
 */
export function shareCardForUrl(url: {
	pathname: string;
	searchParams: { get(name: string): string | null };
}): ShareCard {
	const path = url.pathname.replace(/\/+$/, '') || '/';
	if (under(path, '/sign-in')) {
		const next = url.searchParams.get('next');
		if (next && next.startsWith('/') && !next.startsWith('//')) {
			const target = new URL(next, 'http://x').pathname;
			if (!under(target, '/sign-in')) return shareCardFor(target);
		}
	}
	return shareCardFor(path);
}

/**
 * The card to show, given the page's library pictures (`page.data.libraryPhotos` on public
 * pages): a card drawn from a library picture is used only while that picture is public-ready.
 */
export function shareCardForPage(
	c: ShareCard,
	libraryPhotos: Record<string, unknown> | undefined
): ShareCard {
	if (!c.media || libraryPhotos?.[c.media]) return c;
	return (SHARE_CARDS as Record<string, ShareCard>)[c.fallback ?? 'home'] ?? SHARE_CARDS.home;
}
