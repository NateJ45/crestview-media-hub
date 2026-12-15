// The Team news page's pure parts (DESIGN.md "Team news page"): which team an audience reads as,
// the filter, search and sort, the date groups ("This week", "Earlier this month", then months)
// and a post's neighbours. The page reads ?view=, ?q= and ?sort= itself (viewParam), so none of
// this runs on the server. No bindings.
import { serviceName } from './catalog.js';
import { audienceTeam, hubTeamOf, type Audience } from '#lib/announcements.js';
import { TEAM_LABELS } from '#lib/teams.js';

export const NEWS_TZ = 'America/New_York';

export type NewsTeam = 'av' | 'creative' | 'worship';
export const NEWS_TEAMS: readonly NewsTeam[] = ['av', 'creative', 'worship'];
export const NEWS_TEAM_LABEL: Record<NewsTeam, string> = {
	av: 'AV',
	creative: 'Creative',
	worship: 'Worship'
};
/** A filter's team: one of the three, or the key of a team added in the hub. */
export type NewsTeamKey = NewsTeam | (string & {});
export const newsTeamLabel = (t: NewsTeamKey): string =>
	(NEWS_TEAMS as readonly string[]).includes(t)
		? NEWS_TEAM_LABEL[t as NewsTeam]
		: (TEAM_LABELS[t] ?? t);
export const NEWS_VIEWS = ['all', 'me', ...NEWS_TEAMS] as const;
export type NewsView = (typeof NEWS_VIEWS)[number] | (string & {});
export const NEWS_SORTS = ['new', 'old'] as const;
export type NewsSort = (typeof NEWS_SORTS)[number];

/** The team an audience belongs to, as a filter: none for "everyone". */
export function newsTeamOf(a: Audience): NewsTeamKey | null {
	if (a === 'worship') return 'worship';
	return hubTeamOf(a) ?? audienceTeam(a);
}

/** The short word on an audience chip ("Everyone", "Sound", "Traditional service"). */
export function audienceShort(a: Audience): string {
	if (a === 'all') return 'Everyone';
	if (a === 'worship') return 'Worship';
	if (a === 'creative') return 'Creative';
	const team = hubTeamOf(a);
	if (team) return newsTeamLabel(team);
	if (a === 'Traditional' || a === 'Contemporary') return `${serviceName(a)} service`;
	return a;
}

/** A `Badge` tone stem for an audience: a job keeps its job colour, a service its service colour. */
export function audienceTone(
	a: Audience
): 'neutral' | 'info' | 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video' | 'svcC' | 'svcT' {
	switch (a) {
		case 'Sound':
			return 'sound';
		case 'ProPresenter':
			return 'pp';
		case 'Stream':
			return 'stream';
		case 'Camera':
			return 'cam';
		case 'Photo':
		case 'creative':
			return 'photo';
		case 'Video':
			return 'video';
		case 'Traditional':
			return 'svcT';
		case 'Contemporary':
			return 'svcC';
		case 'worship':
			return 'info';
		default:
			return 'neutral';
	}
}

/** What the filter, search and groups need from one post. */
export interface NewsRowData {
	slug: string;
	title: string;
	audience: Audience;
	pinned: boolean;
	publishedAt: string;
	/** Plain words of the body, for search and the excerpt. */
	text: string;
	/** Names the reader's own job or service. */
	forMe: boolean;
}

/** The team pills worth showing: only teams with a post, the three in a fixed order, then added ones. */
export function teamsWithPosts(
	items: readonly Pick<NewsRowData, 'audience'>[],
	always: readonly NewsTeamKey[] = []
): NewsTeamKey[] {
	// `always`: the reader's own teams keep their chip with no posts yet (a Creative person sees
	// "Creative" even before the first Creative post: flow audit package 7).
	const have = new Set<NewsTeamKey | null>([
		...items.map((n) => newsTeamOf(n.audience)),
		...always
	]);
	const added = [...have].filter(
		(t): t is string => !!t && !(NEWS_TEAMS as readonly string[]).includes(t)
	);
	return [...NEWS_TEAMS.filter((t) => have.has(t)), ...added];
}

/** Lower-cased words of a search box, split on spaces. */
const terms = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);

/** Every word of the search must appear in the title or the body. */
export function matchesQuery(n: Pick<NewsRowData, 'title' | 'text'>, q: string): boolean {
	const t = terms(q);
	if (!t.length) return true;
	const hay = `${n.title} ${n.text}`.toLowerCase();
	return t.every((w) => hay.includes(w));
}

export function matchesView(n: NewsRowData, view: NewsView): boolean {
	if (view === 'all') return true;
	if (view === 'me') return n.forMe;
	return newsTeamOf(n.audience) === view;
}

export function filterNews<T extends NewsRowData>(items: readonly T[], view: NewsView, q: string) {
	return items.filter((n) => matchesView(n, view) && matchesQuery(n, q));
}

/** The church-time day (yyyy-MM-dd) of an ISO instant. */
export function dayOf(iso: string, tz = NEWS_TZ): string {
	return new Date(iso).toLocaleDateString('en-CA', { timeZone: tz });
}

/** Monday of the week that holds a yyyy-MM-dd day. */
export function weekStart(day: string): string {
	const d = new Date(`${day}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
	return d.toISOString().slice(0, 10);
}

const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];
export const monthName = (day: string) =>
	`${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;

export interface NewsGroup<T> {
	/** "This week", "Earlier this month", "November 2026". */
	label: string;
	items: T[];
}

/** Newest or oldest first, ties by slug so the order never wobbles. */
export function sortByDate<T extends Pick<NewsRowData, 'publishedAt' | 'slug'>>(
	items: readonly T[],
	sort: NewsSort
): T[] {
	const dir = sort === 'new' ? -1 : 1;
	return [...items].sort(
		(a, b) => dir * a.publishedAt.localeCompare(b.publishedAt) || a.slug.localeCompare(b.slug)
	);
}

/**
 * Posts under date headings: this week, earlier this month, then a heading per month. `today` is
 * the church's day (yyyy-MM-dd). The order is `sort`: newest first by default; oldest first
 * reverses the groups and the posts inside them.
 */
export function groupByDate<T extends Pick<NewsRowData, 'publishedAt' | 'slug'>>(
	items: readonly T[],
	today: string,
	sort: NewsSort = 'new'
): NewsGroup<T>[] {
	const week = weekStart(today);
	const month = today.slice(0, 7);
	const keyOf = (n: T) => {
		const day = dayOf(n.publishedAt);
		if (day >= week) return { k: '0-week', label: 'This week' };
		if (day.slice(0, 7) === month) return { k: '1-month', label: 'Earlier this month' };
		return { k: `2-${day.slice(0, 7)}`, label: monthName(day) };
	};
	const by = new Map<string, NewsGroup<T>>();
	for (const n of sortByDate(items, 'new')) {
		const { k, label } = keyOf(n);
		const g = by.get(k) ?? { label, items: [] };
		g.items.push(n);
		by.set(k, g);
	}
	// Newest first: this week, this month, then months from the latest back.
	const keys = [...by.keys()];
	const head = keys.filter((k) => k < '2').sort();
	const months = keys
		.filter((k) => k >= '2')
		.sort()
		.reverse();
	const groups = [...head, ...months].map((k) => by.get(k)!);
	if (sort === 'new') return groups;
	return groups.reverse().map((g) => ({ ...g, items: [...g.items].reverse() }));
}

/** The pinned posts, newest first: the featured cards. */
export function pinnedOf<T extends Pick<NewsRowData, 'pinned' | 'publishedAt' | 'slug'>>(
	items: readonly T[]
): T[] {
	return sortByDate(
		items.filter((n) => n.pinned),
		'new'
	);
}

/** A short excerpt cut at a word, with an ellipsis only when something was cut. */
export function excerptOf(text: string, max = 200): string {
	const t = text.replace(/\s+/g, ' ').trim();
	if (t.length <= max) return t;
	const cut = t.slice(0, max);
	return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max / 2)).trimEnd()}...`;
}

/** The post before and after this one by date (older and newer), or null at an end. */
export function neighbours<T extends Pick<NewsRowData, 'publishedAt' | 'slug'>>(
	items: readonly T[],
	slug: string
): { newer: T | null; older: T | null } {
	const list = sortByDate(items, 'new');
	const i = list.findIndex((n) => n.slug === slug);
	if (i < 0) return { newer: null, older: null };
	return { newer: list[i - 1] ?? null, older: list[i + 1] ?? null };
}

/**
 * The news editor's Publish button says what it will do (flow audit 2026-12-11): "Publish and
 * email 22" while the send box is ticked and the post has never gone out, "Publish, no email"
 * when it is unticked or nobody would get it, and plain "Publish" once it has been sent (later
 * edits never send again).
 */
export function newsPublishLabel(o: { send: boolean; sent: boolean; reach: number }): string {
	if (o.sent) return 'Publish';
	return o.send && o.reach > 0 ? `Publish and email ${o.reach}` : 'Publish, no email';
}
