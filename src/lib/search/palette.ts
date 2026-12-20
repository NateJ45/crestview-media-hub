// The palette's choices, as pure functions (tested in palette.spec.ts): what shows with
// nothing typed, what a date query finds, the recent pages list.
import { jobName } from '#lib/catalog.js';
import { addDays, dateInQuery } from './dates.js';
import { groupResults, searchItems } from './rank.js';
import {
	SEARCH_KINDS,
	type PaletteRun,
	type SearchItem,
	type SearchKind,
	type SearchNow,
	type SearchResult
} from './types.js';

/** The look the page has now, for hiding the palette action that would change nothing. */
export interface LookNow {
	dark: boolean;
	large: boolean;
	compact: boolean;
}

/** Leave out "Switch to dark" while dark, "Large text" while large, and so on. */
export function withoutCurrentLook(items: SearchItem[], now: LookNow): SearchItem[] {
	const same: Record<PaletteRun, boolean> = {
		'theme-dark': now.dark,
		'theme-light': !now.dark,
		'text-large': now.large,
		'text-standard': !now.large && !now.compact,
		'text-compact': now.compact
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
	path === '/worship-team' ||
	path === '/worship-team/news' ||
	path === '/admin' ||
	path.startsWith('/admin/');

/** The page goes to the front; the same address is never listed twice. */
export function pushRecent(list: Recent[], page: Recent, max = RECENT_MAX): Recent[] {
	if (!page.title || !isRecentPath(page.href.split(/[?#]/)[0])) return list;
	return [page, ...list.filter((r) => r.href !== page.href)].slice(0, max);
}

/** "(5) Fix it - My Sundays | Crestview Media Team" becomes "Fix it - My Sundays": no unread count. */
export function pageTitle(documentTitle: string): string {
	return documentTitle
		.replace(/^\(\d+\+?\)\s*/, '')
		.replace(/\s*[|·]\s*Crestview.*$/i, '')
		.trim();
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

// ---- Suggestions before typing (docs/SEARCH.md "Suggestions before typing") ----

/** What the empty palette offers now: a few rows, and questions that fill the box. */
export interface Suggestions {
	/** The heading over the rows: "For today" on a serving day, else "Suggested". */
	label: string;
	hits: SearchResult[];
	/** "Try asking" chips: real questions, generic words, never a name. */
	asks: string[];
}

/** Help cards for the person's own job shown on a serving day, at most. */
export const SUGGEST_CARDS = 3;
export const ASKS_MAX = 4;

/** A question about each job's usual trouble, for the serving day's first chip. */
const JOB_ASK: Record<string, string> = {
	sound: 'What do I do if there is no sound?',
	stream: 'What if the stream stops?',
	pp: 'What if the slides freeze?',
	cam: 'What if the camera picture goes black?',
	photo: 'Where do my photos go after Sunday?',
	video: 'Where do my clips go after Sunday?'
};
/** A job as it reads mid-sentence: the built-in words lower-case, a renamed job as written. */
const askWords = (j: string): string | undefined => {
	if (!['sound', 'stream', 'pp', 'cam', 'photo', 'video'].includes(j)) return undefined;
	const name = jobName(j);
	return ['Sound', 'Stream', 'Camera', 'Photo', 'Video'].includes(name) ? name.toLowerCase() : name;
};

/**
 * The rows and questions for an empty palette. Rows are only ever taken from `items` (the
 * list the server built for this person's roles), so nothing is suggested that they may not
 * open. `today` is the church's date now; serving today means `now.next` is today.
 * Pure: palette.spec.ts.
 */
export function suggestionsFor(
	items: SearchItem[],
	now: SearchNow | undefined,
	today: string
): Suggestions {
	if (!now) return { label: '', hits: [], asks: [] };
	const byKey = new Map(items.map((i) => [i.key, i]));
	const pick = (key: string, title?: string): SearchResult | null => {
		const i = byKey.get(key);
		return i ? { ...asResult(i), ...(title ? { title } : {}) } : null;
	};
	const rows = (list: (SearchResult | null)[]) => list.filter((r): r is SearchResult => !!r);
	const serving = now.audience === 'team' && !!now.next && now.next.date === today;
	const jobs = serving ? now.next!.jobs : [];

	if (serving) {
		const cards = items
			.filter(
				(i) => i.kind === 'fix' && i.key.startsWith('panic:') && i.job && jobs.includes(i.job)
			)
			.slice(0, SUGGEST_CARDS)
			.map(asResult);
		const asks = [
			...jobs.map((j) => JOB_ASK[j]).filter(Boolean),
			...jobs.flatMap((j) => (askWords(j) ? [`Who is on ${askWords(j)} this Sunday?`] : [])),
			'Where is the checklist for my job?'
		];
		return {
			label: 'For today',
			hits: rows([
				pick('action:my-checklist'),
				...cards,
				pick('action:this-sunday', "Who's on with me?"),
				pick('action:confirm-next')
			]),
			asks: [...new Set(asks)].slice(0, ASKS_MAX)
		};
	}

	if (now.audience === 'team') {
		return {
			label: 'Suggested',
			hits: rows([
				// The confirm row opens the same Sunday, so it stands in for "My next Sunday".
				pick('action:confirm-next') ?? pick('action:my-next'),
				pick('action:swap'),
				...(now.coordinator ? [pick('action:gaps'), pick('action:schedule')] : [])
			]),
			asks: [
				'When am I on next?',
				...(now.coordinator ? ['Who is on sound this Sunday?'] : []),
				'How do I swap a Sunday?',
				'What do I do if there is no sound?',
				'When is the next team meeting?'
			].slice(0, ASKS_MAX)
		};
	}

	if (now.audience === 'worship') {
		return {
			label: 'Suggested',
			hits: rows([
				pick('screen:/my/schedule/next'),
				pick('screen:/worship-team/news'),
				pick('screen:/worship-team')
			]),
			asks: ["What is in this Sunday's order?", 'When is the next rehearsal?']
		};
	}

	// Church staff off the rota: their overview and the guides.
	return {
		label: 'Suggested',
		hits: rows([pick('screen:/admin/staff'), pick('screen:/wiki')]),
		asks: ['How does the livestream work?', 'When is the next team meeting?']
	};
}
