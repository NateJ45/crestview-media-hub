// Hub places: the screens content talks about ("the sound desk trainer", "Something's wrong"),
// so a guide, lesson, news item, checklist or help card can link the first mention straight to
// the screen (DESIGN.md "Links to hub places"). The words in the content never change: links
// are drawn at render time only, like glossary terms, and a place link wins over a glossary
// term on the same words.
//
// Never cross:
//  - a place is offered only to a reader whose roles open it (`caps`, any one of them, checked
//    with `can`). No roles (signed out) means no places at all: every place needs a capability.
//  - no place behind a switch (arrivals, forms in the app, team focus, the youth account): a
//    link must never lead to a 404.
//  - only `/...` paths, never an outside address; never a record (a person, a Sunday, a fault).
import { can, type AnyRole, type Capability } from '#lib/capabilities.js';
import { splitTerms, type GlossaryTerm, type TermMatcher } from '#lib/glossary-match.js';
import type { Block, Inline, ParsedDoc } from '#lib/editor/types.js';

export interface HubPlace {
	id: string;
	/** The words people write for it. The first is the place's name. */
	words: readonly string[];
	path: `/${string}`;
	/** Any one of these opens the page (the same check its load makes). */
	caps: readonly Capability[];
	/**
	 * Teams whose own leaders open the page too, as its load asks it per team (a Creative leader's
	 * Sign-ups). Left out, a leaders' capability means a lead of AV.
	 */
	teams?: readonly string[];
	/** Match the words only with this exact capitalisation ("For you", not "for you"). */
	exact?: boolean;
}

// The Academy pages open to anyone `requireAcademy` lets in.
const ACADEMY: readonly Capability[] = ['guides.read', 'academy.guest', 'social.youth.make'];

/**
 * Every place, by what each page's own load requires. Words are specific on purpose: a common
 * word ("checklist", "library", "practice") would link sentences that mean something else.
 * Keep `hub-places.spec.ts` green when adding one: it checks the route exists and the cap.
 */
export const HUB_PLACES: readonly HubPlace[] = [
	// The Academy
	{ id: 'academy', words: ['Academy'], path: '/my/learn', caps: ACADEMY, exact: true },
	{
		id: 'desk',
		words: ['sound desk trainer', 'desk trainer', 'sound desk practice'],
		path: '/my/learn/desk',
		caps: ['practice.play']
	},
	{
		id: 'slides',
		words: ['slides trainer', 'practice slides screen', 'slide trainer'],
		path: '/my/learn/slides',
		caps: ['practice.play']
	},
	{
		id: 'stream',
		words: ['stream trainer', 'streaming trainer'],
		path: '/my/learn/stream',
		caps: ['practice.play']
	},
	{
		id: 'practice',
		words: ['practice drills', 'Practice tab', 'Practice page'],
		path: '/my/learn/practice',
		caps: ['practice.play']
	},
	{
		id: 'terms',
		words: ['glossary', 'Words we use page'],
		path: '/my/learn/terms',
		caps: ACADEMY
	},
	{
		id: 'paths',
		words: ['learning path', 'learning paths', 'job path', 'job paths'],
		path: '/my/learn/paths',
		caps: ['guides.read']
	},
	{
		id: 'learn-library',
		words: ['Academy library', 'course list'],
		path: '/my/learn/library',
		caps: ACADEMY
	},
	{
		id: 'guides',
		words: ['the wiki', 'team wiki', 'the guides', 'Guides home'],
		path: '/wiki',
		caps: ['guides.read']
	},
	{
		id: 'library',
		words: ['document library', 'manuals library'],
		path: '/wiki/library',
		caps: ['library.read']
	},
	// Sundays
	{
		id: 'my',
		words: ['My Schedule', 'Home', 'My Sundays', "I'll be there"],
		path: '/my',
		caps: ['team.enter'],
		exact: true
	},
	{
		id: 'cant',
		words: ["I can't make it", 'I can’t make it'],
		path: '/my/cant-make-it',
		caps: ['team.enter'],
		exact: true
	},
	{
		id: 'this-sunday',
		words: [
			'Live Sunday mode',
			'Live Sunday',
			'This Sunday page',
			'This Sunday screen',
			'the service page'
		],
		path: '/my/schedule/next',
		caps: ['live.follow'],
		exact: true
	},
	{
		id: 'checklist',
		words: ['the hub checklist', 'hub checklist', 'checklist on your phone'],
		path: '/my/checklist',
		caps: ['checklists.use']
	},
	{
		id: 'help',
		words: [
			"Something's wrong",
			'Something’s wrong',
			'help cards',
			'Help cards',
			'panic cards',
			'Panic cards',
			'Report it'
		],
		path: '/my/help',
		caps: ['gear.read'],
		// Capital S only: "I think something's wrong" is not the page.
		exact: true
	},
	{ id: 'gear', words: ['gear list', 'Gear page'], path: '/my/gear', caps: ['gear.read'] },
	{
		id: 'booth-map',
		words: ['booth map', 'Booth map', 'signal map'],
		path: '/my/gear/map',
		caps: ['gear.read']
	},
	{ id: 'rota', words: ['full rota', 'Many weeks'], path: '/my/schedule', caps: ['team.enter'] },
	{
		id: 'away',
		words: ['Mark away', 'your away dates', 'Availability page'],
		path: '/my#away',
		caps: ['team.enter']
	},
	{ id: 'swap', words: ['ask for a swap', 'swap request'], path: '/my/swap', caps: ['swaps.use'] },
	{ id: 'calendar', words: ['calendar feed'], path: '/my/calendar', caps: ['team.enter'] },
	{
		id: 'for-you',
		words: ['For you page', 'For you list'],
		path: '/my/for-you',
		caps: ['notices.read'],
		exact: true
	},
	{ id: 'news', words: ['team news'], path: '/my/news', caps: ['team.enter'] },
	{ id: 'team', words: ['team directory'], path: '/my/team/people', caps: ['team.directory'] },
	{
		id: 'details',
		words: ['My details'],
		path: '/my/details',
		caps: ['team.directory'],
		exact: true
	},
	{
		id: 'first-sunday',
		words: ['First Sunday pack'],
		path: '/my/first-sunday',
		caps: ['team.enter']
	},
	{ id: 'events', words: ['events rota'], path: '/my/events', caps: ['events.read'] },
	// The Creative team
	{ id: 'shoots', words: ['shoot board'], path: '/my/shoots', caps: ['shoots.read'] },
	{
		id: 'social',
		words: ['social desk', 'week planner', 'sermon clip picker', 'clip picker'],
		path: '/my/social',
		caps: ['social.read']
	},
	{
		id: 'formats',
		words: ['format library'],
		path: '/my/social/formats',
		caps: ['social.read']
	},
	{
		id: 'look-back',
		words: ['month look-back', 'look-back page'],
		path: '/my/social/look-back',
		caps: ['social.manage']
	},
	{
		id: 'media',
		words: ['media library', 'Add many at once', 'Pictures page'],
		path: '/admin/media',
		caps: ['media.upload']
	},
	// Leaders
	{ id: 'needs-you', words: ['Needs you'], path: '/admin', caps: ['rota.read'], exact: true },
	{
		id: 'roster',
		words: ['Roster page'],
		path: '/my/team/people?team=av&view=roster',
		caps: ['rota.read']
	},
	{
		id: 'training',
		words: ['Training board'],
		path: '/my/learn/team?view=board',
		caps: ['rota.read']
	},
	{
		id: 'enquiries',
		words: ['enquiries board'],
		path: '/admin/enquiries',
		caps: ['enquiries.read'],
		teams: ['av', 'creative']
	},
	{
		id: 'health',
		words: ['Rota health'],
		path: '/admin/report?show=health',
		caps: ['health.read'],
		exact: true
	}
];

/** The places this reader can open, minus the page they are on (a link to here goes nowhere). */
export function placesFor(
	roles: readonly AnyRole[] | null | undefined,
	here = '',
	places: readonly HubPlace[] = HUB_PLACES
): HubPlace[] {
	if (!roles?.length) return [];
	return places.filter(
		(p) =>
			p.path !== here && p.caps.some((c) => (p.teams ?? [undefined]).some((t) => can(roles, c, t)))
	);
}

// ---------- finding places in text ----------

export interface PlaceMatcher {
	re: RegExp | null;
	byWord: Map<string, HubPlace>;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s: string) => s.replace(/\s+/g, ' ').replace(/’/g, "'").toLowerCase();

/** One expression for every word, longest first, whole words only (as the glossary's). */
export function placeMatcher(places: readonly HubPlace[]): PlaceMatcher {
	const byWord = new Map<string, HubPlace>();
	for (const p of places)
		for (const w of p.words) {
			const k = norm(w);
			if (k.length >= 2 && !byWord.has(k)) byWord.set(k, p);
		}
	const words = [...byWord.keys()].sort((a, b) => b.length - a.length);
	if (!words.length) return { re: null, byWord };
	// A straight apostrophe in a word also matches a curly one, and a space any white space.
	const alts = words.map((w) => escape(w).replace(/'/g, "['’]").replace(/ /g, '\\s+'));
	const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
	return { re, byWord };
}

/** A run of text: plain, a glossary term, or a link to a hub place. Never both. */
export type LinkPiece = { text: string; term?: GlossaryTerm; place?: HubPlace };

function exactOk(place: HubPlace, hit: string) {
	if (!place.exact) return true;
	const h = hit.replace(/\s+/g, ' ').replace(/’/g, "'");
	return place.words.some((w) => w.replace(/’/g, "'") === h);
}

/**
 * Splits one run of text: places first (first mention of each, by place id or path, in
 * `seenPlaces`), then glossary terms in what is left (first use, in `seenTerms`). A term on the
 * same words as a place link stays plain there, so a place link wins.
 */
export function splitLinks(
	text: string,
	pm: PlaceMatcher | null,
	tm: TermMatcher | null,
	seenPlaces: Set<string>,
	seenTerms: Set<string>
): LinkPiece[] {
	const terms = (t: string): LinkPiece[] =>
		tm?.re ? splitTerms(t, tm, seenTerms).filter((p) => p.text) : [{ text: t }];
	if (!pm?.re || !text) return terms(text);
	const out: LinkPiece[] = [];
	let at = 0;
	pm.re.lastIndex = 0;
	for (const hit of text.matchAll(pm.re)) {
		const place = pm.byWord.get(norm(hit[0]));
		if (!place || seenPlaces.has(place.path) || !exactOk(place, hit[0])) continue;
		seenPlaces.add(place.path);
		if (hit.index > at) out.push(...terms(text.slice(at, hit.index)));
		out.push({ text: hit[0], place });
		at = hit.index + hit[0].length;
	}
	if (at < text.length) out.push(...terms(text.slice(at)));
	return out.length ? out : [{ text }];
}

/** The path part of a link written in the content (`/my/help?x#y` is `/my/help`). */
const pathOf = (href: string) => (href.startsWith('/') ? href.replace(/[?#].*$/, '') : '');

/**
 * Walks a parsed body in reading order and returns the text nodes that hold a place link or a
 * term, each with its pieces. Headings, links, code, expander titles and tickable steps are
 * left alone, as for the glossary. A place the body already links to by hand is not linked
 * again, wherever that hand-made link sits.
 */
export function markLinks(
	doc: ParsedDoc,
	pm: PlaceMatcher | null,
	tm: TermMatcher | null,
	seenPlaces = new Set<string>(),
	seenTerms = new Set<string>()
) {
	const marks = new Map<Inline, LinkPiece[]>();
	if (!pm?.re && !tm?.re) return marks;
	// Hand-made links first, so "the [slides trainer](/my/learn/slides)" further down still
	// counts as the place's mention.
	const linked = (list: Inline[]) => {
		for (const n of list) {
			if (n.t === 'link') {
				const p = pathOf(n.href);
				if (p) seenPlaces.add(p);
			} else if (n.t === 'strong' || n.t === 'em') linked(n.children);
		}
	};
	const blocks = (list: Block[], visit: (l: Inline[]) => void) => {
		for (const b of list) {
			if (b.t === 'p') visit(b.children);
			else if (b.t === 'list') b.items.forEach((i) => blocks(i, visit));
			else if (b.t === 'callout' || b.t === 'quote' || b.t === 'details') blocks(b.blocks, visit);
			else if (b.t === 'table') {
				b.header.forEach((c) => visit(c));
				b.rows.forEach((r) => r.forEach((c) => visit(c)));
			} else if (visit === linked) {
				// Headings and tickable steps are never linked, but a hand-made link there counts.
				if (b.t === 'heading') linked(b.children);
				else if (b.t === 'steps') b.items.forEach((i) => blocks(i, linked));
			}
		}
	};
	blocks(doc.blocks, linked);
	const mark = (list: Inline[]) => {
		for (const n of list) {
			if (n.t === 'text') {
				const pieces = splitLinks(n.text, pm, tm, seenPlaces, seenTerms);
				if (pieces.some((p) => p.term || p.place)) marks.set(n, pieces);
			} else if (n.t === 'strong' || n.t === 'em') mark(n.children);
		}
	};
	blocks(doc.blocks, mark);
	return marks;
}

/** Several strings read in order (help card lines): each one's pieces, first mentions only. */
export function markLinkTexts(
	texts: readonly string[],
	pm: PlaceMatcher | null,
	tm: TermMatcher | null
): LinkPiece[][] {
	const seenPlaces = new Set<string>();
	const seenTerms = new Set<string>();
	return texts.map((t) => splitLinks(t, pm, tm, seenPlaces, seenTerms));
}
