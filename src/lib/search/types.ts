// One search across the hub (Ctrl+K). The server builds a list of items for the person
// asking (src/lib/server/search-sources.ts, role filtered); the browser ranks them
// (./rank.ts), so typing is instant and the list keeps working with no signal.

/** What a result is. The palette groups results by kind; this is the order on a tie. */
export const SEARCH_KINDS = [
	'fix',
	'sunday',
	'action',
	'guide',
	'checklist',
	'document',
	'news',
	'shoot',
	'person',
	'video',
	'page',
	'screen'
] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

/** The heading over each group in the palette, in plain words. */
export const KIND_LABEL: Record<SearchKind, string> = {
	fix: 'Fix it now',
	sunday: 'Sundays',
	action: 'Do something',
	guide: 'Guides',
	checklist: 'Checklists',
	document: 'Documents and manuals',
	news: 'News',
	shoot: 'Shoots',
	person: 'People',
	video: 'Videos to learn from',
	page: 'Public pages',
	screen: 'Screens'
};

export interface SearchItem {
	kind: SearchKind;
	/** Results with the same key are one thing (a guide and its sections): at most two show. */
	key: string;
	/** Where the result goes: an app path, or https:// for a video elsewhere. */
	href: string;
	title: string;
	/** A section inside the thing (a guide heading). */
	heading?: string;
	/** The small line under the title: "Sound", "Sun, Dec 24", "Churchfront, 12 min". */
	where?: string;
	/** Searched, and the snippet comes from it. */
	text: string;
	/** Searched hardest (a guide's symptoms, a person's jobs): never shown. */
	keywords?: string[];
	/** Sundays only: yyyy-MM-dd, so "Dec 24" and "next Sunday" find the row. */
	date?: string;
	/** Actions done in the browser instead of following `href` (appearance, text size). */
	run?: PaletteRun;
}

/** What a `run` action does: set the look or the text size at once, no reload. */
export const PALETTE_RUNS = ['theme-dark', 'theme-light', 'text-large', 'text-standard'] as const;
export type PaletteRun = (typeof PALETTE_RUNS)[number];

export interface SearchResult extends SearchItem {
	snippet: string;
	/** [start, end) offsets into `snippet` to highlight. */
	marks: [number, number][];
	score: number;
}

/** What /search.json sends: the items, plus the day the server thinks it is. */
export interface SearchIndex {
	today: string;
	items: SearchItem[];
}
