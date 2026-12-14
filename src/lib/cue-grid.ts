// The cue grid (docs/DESIGN.md "Console feel", "Cue grid and station tiles"): the pure parts of
// the order page and This Sunday's boards. Which tile is selected and where the arrow keys
// go, which tile carries its section's name, which section colour a section gets, which job
// comes first in the inspector, and the icon each kind, section and job carries beside its
// word. No bindings; tested in cue-grid.spec.ts.
import { liveJobNames } from '#lib/job-names.js';
import type { ComponentProps } from 'svelte';
import type Icon from './components/Icon.svelte';
import type { ItemKind } from './content/order.js';
import type { JobTone } from './team.js';

export type IconName = ComponentProps<typeof Icon>['name'];

export const JOB_NAMES: Record<JobTone, string> = liveJobNames({
	sound: 'Sound',
	pp: 'ProPresenter',
	cam: 'Camera',
	stream: 'Stream',
	photo: 'Photo',
	video: 'Video'
});

/** The icon each job carries beside its name (and colour). */
export const JOB_ICON: Record<JobTone, IconName> = {
	sound: 'mic',
	pp: 'slides',
	cam: 'camera',
	stream: 'live',
	photo: 'image',
	video: 'video'
};

/** The icon each item kind carries beside its word (Music, Reading, Sermon, Spoken). */
export const KIND_ICON: Record<ItemKind, IconName> = {
	song: 'music',
	read: 'doc',
	word: 'cross',
	talk: 'chat'
};

/**
 * The picture for one item (the faded icon on its tile), so a glance says what it is: a song is
 * notes, a reading a book, the sermon a lectern; a spoken item goes by the words in its title
 * (a video, communion, a prayer, the offering, a blessing...), else the kind's own icon. First
 * match wins. Decoration only: the kind word and the title always say it too.
 */
const ITEM_RULES: [RegExp, IconName][] = [
	[/\bvideo|\bfilm|\bclip\b/, 'screen'],
	[/countdown/, 'clock'],
	[/communion|lord'?s supper|eucharist/, 'cup'],
	[/baptis/, 'drop'],
	[/offering|tithe|collection|gifts?\b/, 'gift'],
	[/bless|benediction|sending|dismissal/, 'hand'],
	[/pray|confession|intercession/, 'pray'],
	[/scripture|reading|psalm|gospel|bible|lesson/, 'book'],
	[/welcome|announce|notices/, 'megaphone'],
	[/call to worship/, 'sun'],
	[/peace|assurance/, 'heart'],
	[/child|kids|youth/, 'team'],
	[/sermon|message|homily/, 'lectern']
];

const KIND_PICTURE: Record<ItemKind, IconName> = {
	song: 'music',
	read: 'book',
	word: 'lectern',
	talk: 'chat'
};

export function itemIcon(title: string, kind: ItemKind): IconName {
	// Only spoken items go by their title: music stays music (a "Sermon meditation" song is still
	// a song) and a reading with a prayer in its title is still a reading.
	if (kind !== 'talk') return KIND_PICTURE[kind];
	const t = title.toLowerCase();
	return ITEM_RULES.find(([re]) => re.test(t))?.[1] ?? KIND_PICTURE[kind];
}

const SECTION_ICONS: Record<string, IconName> = {
	gathering: 'team',
	'the word': 'book',
	response: 'heart',
	sending: 'arrow-right'
};

/** A section's icon: by its usual name, else the list icon. */
export function sectionIcon(title: string): IconName {
	return SECTION_ICONS[title.trim().toLowerCase()] ?? 'list';
}

/** There are six section colours (`--sec-1` to `--sec-6`); a section takes the next one in order. */
export const SECTION_TONES = 6;
export const sectionTone = (index: number) => (index % SECTION_TONES) + 1;

export interface SectionChip {
	title: string;
	/** 0-based place in the order, which is also its colour. */
	index: number;
	/** The 0-based index of its first item. */
	first: number;
	count: number;
	tone: number;
}

/** One chip per section, in order, from items that already know their section. */
export function sectionChips(items: readonly { section: string }[]): SectionChip[] {
	const chips: SectionChip[] = [];
	items.forEach((it, i) => {
		const last = chips[chips.length - 1];
		if (last && last.title === it.section) last.count++;
		else
			chips.push({
				title: it.section,
				index: chips.length,
				first: i,
				count: 1,
				tone: sectionTone(chips.length)
			});
	});
	return chips;
}

/** Only the first tile of a section carries the section's name on its label bar. */
export function isSectionStart(items: readonly { section: string }[], i: number): boolean {
	return i >= 0 && i < items.length && (i === 0 || items[i - 1].section !== items[i].section);
}

/** The section a 0-based item belongs to, as an index into `sectionChips`. */
export function sectionOf(chips: readonly SectionChip[], i: number): number {
	let at = 0;
	for (const c of chips) if (c.first <= i) at = c.index;
	return at;
}

export type StepKey = 'prev' | 'next' | 'first' | 'last' | 'up' | 'down';

/** Where a selection moves: one step, or a row up or down, never wrapping round. */
export function stepIndex(i: number, count: number, key: StepKey, cols = 1): number {
	if (count <= 0) return 0;
	const at = Math.min(Math.max(i, 0), count - 1);
	switch (key) {
		case 'prev':
			return Math.max(0, at - 1);
		case 'next':
			return Math.min(count - 1, at + 1);
		case 'first':
			return 0;
		case 'last':
			return count - 1;
		case 'up':
			return at - cols >= 0 ? at - cols : at;
		case 'down':
			return at + cols <= count - 1 ? at + cols : at;
	}
}

/** The key a keyboard press means in the grid, or null. */
export function keyToStep(key: string): StepKey | null {
	switch (key) {
		case 'ArrowLeft':
			return 'prev';
		case 'ArrowRight':
			return 'next';
		case 'ArrowUp':
			return 'up';
		case 'ArrowDown':
			return 'down';
		case 'Home':
			return 'first';
		case 'End':
			return 'last';
		default:
			return null;
	}
}

/** `#item-6` as a 0-based index when that item exists, else null. */
export function indexFromHash(hash: string, count: number): number | null {
	const m = /^#item-(\d+)$/.exec(hash);
	if (!m) return null;
	const n = Number(m[1]);
	return n >= 1 && n <= count ? n - 1 : null;
}

/** The jobs in the inspector's order: yours first (never on the worship page), the rest as given. */
export function inspectorJobs(
	jobs: readonly JobTone[],
	mine: readonly JobTone[],
	worship = false
): { job: JobTone; yours: boolean }[] {
	const yours = (j: JobTone) => !worship && mine.includes(j);
	return [...jobs.filter(yours), ...jobs.filter((j) => !yours(j))].map((job) => ({
		job,
		yours: yours(job)
	}));
}

/** How many tiles sit in the first row of a grid, from their top offsets (for Up and Down). */
export function columnsFromTops(tops: readonly number[]): number {
	if (!tops.length) return 1;
	const n = tops.findIndex((t) => Math.abs(t - tops[0]) > 2);
	return n === -1 ? tops.length : n;
}

/**
 * The last station of a board, when the row would leave a gap: how many columns it should
 * span so the board is full. `cols` is the columns the board has now.
 */
export function lastSpan(count: number, cols: number): number {
	if (cols <= 1 || count <= 0) return 1;
	const rem = count % cols;
	return rem === 0 ? 1 : cols - rem + 1;
}

/** A service board has one column per two stations, rounded up (2 stations: 1, 4: 2, 5: 3). */
export function boardColumns(stations: number): number {
	return Math.max(1, Math.ceil(stations / 2));
}

/**
 * How many columns the cue grid uses: the most that keep a tile at least `minTile` wide, then
 * the count that leaves the fewest empty cells while the rows still fit the height (so the
 * last row is not a lone orphan and nothing scrolls), preferring tiles at least `niceTile`
 * wide. Falls back to the widest count (the grid then scrolls inside itself).
 */
export function pickColumns(
	n: number,
	width: number,
	height: number,
	o: { minTile?: number; niceTile?: number; minRow?: number; gap?: number } = {}
): number {
	const { minTile = 120, gap = 8 } = o;
	const maxCols = Math.max(1, Math.floor((width + gap) / (minTile + gap)));
	if (n <= 0) return maxCols;
	const best = fitting(n, width, height, o);
	return best === -1 ? maxCols : best;
}

/** The best column count whose rows fit the height at `minRow`, or -1 when none does. */
function fitting(
	n: number,
	width: number,
	height: number,
	o: { minTile?: number; niceTile?: number; minRow?: number; gap?: number }
): number {
	const { minTile = 120, niceTile = 128, minRow = 120, gap = 8 } = o;
	const maxCols = Math.max(1, Math.floor((width + gap) / (minTile + gap)));
	let best = -1;
	let bestScore = Infinity;
	// Never fewer than 60% of the most that fit: narrow tiles are fine, a lone wide column is not.
	for (let cols = maxCols; cols >= Math.max(1, Math.ceil(maxCols * 0.6)); cols--) {
		const rows = Math.ceil(n / cols);
		if (rows * minRow + (rows - 1) * gap > height) continue;
		const tile = (width - (cols - 1) * gap) / cols;
		const score = (rows * cols - n) * 10 + (tile < niceTile ? 5 : 0);
		if (score < bestScore) {
			best = cols;
			bestScore = score;
		}
	}
	return best;
}

/** A compact tile row: the label bar and two lines of title, nothing smaller than 16px. */
export const COMPACT_ROW = 88;
/** The narrowest a compact tile goes. */
export const COMPACT_TILE = 120;

/**
 * The cue grid for a console that must not scroll: the usual columns when the rows fit the
 * height, else the same choice with compact rows (`COMPACT_ROW`), so a short window shows every
 * item at once instead of scrolling inside the grid. Only when even compact rows do not fit does
 * the grid scroll, still compact so it scrolls the least.
 */
export function fitGrid(
	n: number,
	width: number,
	height: number,
	o: { minTile?: number; niceTile?: number; minRow?: number; gap?: number } = {}
): { cols: number; compact: boolean } {
	if (n <= 0) return { cols: pickColumns(n, width, height, o), compact: false };
	const usual = fitting(n, width, height, o);
	if (usual !== -1) return { cols: usual, compact: false };
	// Tiles may go narrower (never under COMPACT_TILE) so more fit across. The rows stretch to
	// fill the height, so the fewest rows that fit gives the tallest tiles; ties go to the count
	// with the fewest empty cells. Tiles are only drawn compact when the rows end up short.
	const { minRow = 120, gap = 8 } = o;
	const minTile = Math.min(o.minTile ?? 120, COMPACT_TILE);
	const maxCols = Math.max(1, Math.floor((width + gap) / (minTile + gap)));
	let best = -1;
	let bestRows = Infinity;
	for (let cols = maxCols; cols >= 1; cols--) {
		const rows = Math.ceil(n / cols);
		if (rows > bestRows) break;
		if (rows * COMPACT_ROW + (rows - 1) * gap > height) continue;
		// Same rows with fewer columns: fewer empty cells and wider tiles.
		best = cols;
		bestRows = rows;
	}
	if (best === -1) return { cols: maxCols, compact: true };
	const rowHeight = (height - (bestRows - 1) * gap) / bestRows;
	return { cols: best, compact: rowHeight < minRow };
}
