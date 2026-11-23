// The palette's choices, as pure functions (tested in palette.spec.ts): what shows with
// nothing typed, what a date query finds, the recent pages list.
import { addDays, dateInQuery } from './dates.js';
import { groupResults, searchItems } from './rank.js';
import {
	SEARCH_KINDS,
	type PaletteRun,
	type SearchItem,
	type SearchKind,
	type SearchResult
} from './types.js';

/** The look the page has now, for hiding the palette action that would change nothing. */
export interface LookNow {
	dark: boolean;
	large: boolean;
}

/** Leave out "Switch to dark" while dark, "Large text" while large, and so on. */
export function withoutCurrentLook(items: SearchItem[], now: LookNow): SearchItem[] {
	const same: Record<PaletteRun, boolean> = {
		'theme-dark': now.dark,
		'theme-light': !now.dark,
		'text-large': now.large,
		'text-standard': !now.large
	};
	return items.filter((i) => !i.run || !same[i.run]);
}

export interface Recent {
	href: string;
	title: string;
}

export const RECENT_MAX = 5;

/** Paths worth coming back to: the team area, the guides and the coordinator area. */
export const isRecentPath = (path: string) =>
	path === '/my' ||
	path.startsWith('/my/') ||
	path === '/wiki' ||
	path.startsWith('/wiki/') ||
	path === '/worship' ||
	path === '/worship/order' ||
	path === '/worship/news' ||
	path === '/admin' ||
	path.startsWith('/admin/');

/** The page goes to the front; the same address is never listed twice. */
export function pushRecent(list: Recent[], page: Recent, max = RECENT_MAX): Recent[] {
	if (!page.title || !isRecentPath(page.href.split(/[?#]/)[0])) return list;
	return [page, ...list.filter((r) => r.href !== page.href)].slice(0, max);
}

/** "Fix it - My Sundays | Crestview Media Team" becomes "Fix it - My Sundays". */
export function pageTitle(documentTitle: string): string {
	return documentTitle.replace(/\s*[|·]\s*Crestview.*$/i, '').trim();
}

const asResult = (i: SearchItem): SearchResult => ({
	...i,
	snippet: '',
	marks: [],
	score: 0
});

/**
 * Rows on the rota for the day a query names ("Dec 24", "next Sunday"). A weekday with no
 * row of its own finds the Sunday after it, within the week.
 */
export function dateMatches(items: SearchItem[], query: string, today: string): SearchResult[] {
	const hit = dateInQuery(query, today);
	if (!hit) return [];
	const days = items.filter((i) => i.kind === 'sunday' && i.date);
	let found = days.filter((i) => i.date === hit.date);
	if (!found.length) {
		const until = addDays(hit.date, 6);
		const next = days
			.filter((i) => i.date! > hit.date && i.date! <= until)
			.sort((a, b) => a.date!.localeCompare(b.date!))[0];
		if (next) found = days.filter((i) => i.date === next.date);
	}
	return found.map((i) => ({ ...asResult(i), score: 99 }));
}

export interface Group {
	kind: SearchKind;
	hits: SearchResult[];
}

/** Everything the palette lists for a query, in groups; date rows lead. */
export function resultsFor(items: SearchItem[], query: string, today: string): Group[] {
	const dated = dateMatches(items, query, today);
	const keys = new Set(dated.map((d) => d.key));
	const hits = searchItems(items, query, 30).filter((h) => !keys.has(h.key));
	const groups = groupResults(hits, SEARCH_KINDS) as Group[];
	if (!dated.length) return groups;
	const rest = groups.filter((g) => g.kind !== 'sunday');
	const sundays = groups.find((g) => g.kind === 'sunday')?.hits ?? [];
	return [{ kind: 'sunday', hits: [...dated, ...sundays] }, ...rest];
}

/** With nothing typed: things to do, then the troubleshooting pages (front pages only). */
export function startGroups(items: SearchItem[]): Group[] {
	const actions = items.filter((i) => i.kind === 'action').map(asResult);
	const fixes = items
		.filter((i) => i.kind === 'fix' && !i.heading)
		// A section's own front page (troubleshooting) is not a fix.
		.filter((i) => !items.some((o) => o.kind === 'fix' && o.key.startsWith(i.key + '/')))
		.slice(0, 8)
		.map((i) => ({ ...asResult(i), snippet: i.text.slice(0, 140) }));
	const out: Group[] = [];
	if (fixes.length) out.push({ kind: 'fix', hits: fixes });
	if (actions.length) out.push({ kind: 'action', hits: actions });
	return out;
}

export const countResults = (groups: Group[]) => groups.reduce((n, g) => n + g.hits.length, 0);
