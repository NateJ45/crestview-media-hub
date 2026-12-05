// The document library: the words, shapes and checks shared by the server, the pages and the
// import script. Pure: only type imports, so scripts/library-import.mjs can load it in Node.
// docs/REFERENCE.md "Document library".
import type { GearJob } from './gear.js';

export const LIBRARY_KINDS = [
	'manual',
	'wiring',
	'procedure',
	'checklist',
	'meeting',
	'photo',
	'paperwork',
	'other'
] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

export const LIBRARY_KIND_WORDS: Record<LibraryKind, string> = {
	manual: 'Manual',
	wiring: 'Wiring and diagrams',
	procedure: 'Procedure',
	checklist: 'Checklist original',
	meeting: 'Meeting notes and decisions',
	photo: 'Photo of equipment',
	paperwork: 'Vendor or install paperwork',
	other: 'Other'
};

export const LIBRARY_STATUSES = ['current', 'superseded', 'historical'] as const;
export type LibraryStatus = (typeof LIBRARY_STATUSES)[number];
export const LIBRARY_STATUS_WORDS: Record<LibraryStatus, string> = {
	current: 'Current',
	superseded: 'Superseded',
	historical: 'Historical'
};

export const LIBRARY_VISIBILITIES = ['team', 'coordinators'] as const;
export type LibraryVisibility = (typeof LIBRARY_VISIBILITIES)[number];
export const LIBRARY_VISIBILITY_WORDS: Record<LibraryVisibility, string> = {
	team: 'Whole team',
	coordinators: 'Leaders only'
};

export const LIBRARY_ROOMS = ['Main Sanctuary', 'Middle Sanctuary'] as const;
export const LIBRARY_JOBS = ['sound', 'pp', 'cam', 'stream', 'photo', 'video'] as const;

export const LIBRARY_LIMITS = {
	title: 120,
	room: 40,
	source: 60,
	summary: 600,
	body: 200_000,
	link: 500,
	model: 80,
	gear: 12,
	guides: 6,
	/** The largest file the hub takes. */
	fileBytes: 25_000_000
};

export interface LibraryFile {
	key: string;
	name: string;
	type: string;
	size: number;
	pages: number;
}

/** One document as lists show it: never the body. */
export interface LibraryCard {
	id: string;
	title: string;
	kind: LibraryKind;
	room: string;
	jobs: GearJob[];
	dated: string;
	source: string;
	summary: string;
	link: string;
	model: string;
	status: LibraryStatus;
	supersededBy: string | null;
	visibility: LibraryVisibility;
	gear: string[];
	guides: string[];
	file: LibraryFile | null;
	/** Whether a search can look inside it. */
	hasText: boolean;
	createdAt: string;
	updatedAt: string;
	updatedBy: string;
	archivedAt: string | null;
}

export interface LibraryItem extends LibraryCard {
	body: string;
	bodyFrom: '' | 'file' | 'typed';
}

export interface LibraryHit {
	item: LibraryCard;
	/** Marked words in context; the summary's start when only the title matched. */
	snippet: Piece[];
	/** The PDF page the words are on, when known. */
	page: number | null;
}

export interface LibraryInput {
	title: string;
	kind: string;
	room: string;
	jobs: string[];
	dated: string;
	source: string;
	summary: string;
	link: string;
	model: string;
	status: string;
	supersededBy: string;
	visibility: string;
	gear: string[];
	guides: string[];
}

export interface LibraryClean {
	title: string;
	kind: LibraryKind;
	room: string;
	jobs: GearJob[];
	dated: string;
	source: string;
	summary: string;
	link: string;
	model: string;
	status: LibraryStatus;
	supersededBy: string | null;
	visibility: LibraryVisibility;
	gear: string[];
	guides: string[];
}

export type LibraryProblems = Partial<Record<keyof LibraryInput | 'file' | 'body', string>>;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;
export const LIBRARY_ID_RE = /^[a-z0-9]{12}$/;

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** yyyy, yyyy-mm or yyyy-mm-dd, and a real month and day. */
export function isDated(s: string): boolean {
	const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(s);
	if (!m) return false;
	const [, y, mo, d] = m;
	if (mo && (+mo < 1 || +mo > 12)) return false;
	if (d && (+d < 1 || +d > new Date(Date.UTC(+y, +mo, 0)).getUTCDate())) return false;
	return true;
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/** "Sep 30, 2026", "Oct 2026", "2023", or "No date". */
export function datedWords(dated: string): string {
	if (!isDated(dated)) return 'No date';
	const [y, m, d] = dated.split('-');
	if (!m) return y;
	return d ? `${MONTHS[+m - 1]} ${+d}, ${y}` : `${MONTHS[+m - 1]} ${y}`;
}

export function sizeWords(bytes: number): string {
	if (bytes < 1000) return `${bytes} bytes`;
	if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
	return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export function cleanLibraryInput(
	input: LibraryInput
): { ok: true; value: LibraryClean } | { ok: false; problems: LibraryProblems } {
	const problems: LibraryProblems = {};
	const title = oneLine(input.title);
	const room = oneLine(input.room);
	const source = oneLine(input.source);
	const dated = input.dated.trim();
	const summary = input.summary.replace(/\r\n?/g, '\n').trim();
	const link = input.link.trim();
	const model = oneLine(input.model);
	const jobs = LIBRARY_JOBS.filter((j) => input.jobs.includes(j));
	const gear = [...new Set(input.gear.filter(Boolean))];
	const guides = [...new Set(input.guides.filter(Boolean))];
	const supersededBy = input.supersededBy.trim() || null;

	if (!title) problems.title = 'Give it a title.';
	else if (title.length > LIBRARY_LIMITS.title) problems.title = 'Use a shorter title.';
	if (!LIBRARY_KINDS.includes(input.kind as LibraryKind)) problems.kind = 'Pick what it is.';
	if (room.length > LIBRARY_LIMITS.room) problems.room = 'Use a shorter room name.';
	if (dated && !isDated(dated)) problems.dated = 'Write the date as 2026-09-30, 2026-09 or 2026.';
	if (source.length > LIBRARY_LIMITS.source) problems.source = 'A role or a first name is enough.';
	else if (/@|\d{3}[\s.-]?\d{4}/.test(source))
		problems.source = 'A role or a first name only: no email or phone.';
	if (summary.length > LIBRARY_LIMITS.summary) problems.summary = 'Keep it to a few sentences.';
	if (link && (link.length > LIBRARY_LIMITS.link || !/^https?:\/\/[^\s]+$/i.test(link)))
		problems.link = 'Paste a web address that starts with https://';
	if (model.length > LIBRARY_LIMITS.model) problems.model = 'Use a shorter model name.';
	if (!LIBRARY_STATUSES.includes(input.status as LibraryStatus)) problems.status = 'Pick a status.';
	if (supersededBy && !LIBRARY_ID_RE.test(supersededBy))
		problems.supersededBy = 'Pick a document from the list.';
	if (!LIBRARY_VISIBILITIES.includes(input.visibility as LibraryVisibility))
		problems.visibility = 'Pick who may see it.';
	if (gear.length > LIBRARY_LIMITS.gear) problems.gear = `Pick up to ${LIBRARY_LIMITS.gear} items.`;
	if (guides.length > LIBRARY_LIMITS.guides || guides.some((g) => !SLUG_RE.test(g)))
		problems.guides = `Pick up to ${LIBRARY_LIMITS.guides} guides.`;

	if (Object.keys(problems).length) return { ok: false, problems };
	return {
		ok: true,
		value: {
			title,
			kind: input.kind as LibraryKind,
			room,
			jobs,
			dated,
			source,
			summary,
			link,
			model,
			status: input.status as LibraryStatus,
			// A pointer only means something on a superseded document.
			supersededBy: input.status === 'superseded' ? supersededBy : null,
			visibility: input.visibility as LibraryVisibility,
			gear,
			guides
		}
	};
}

/** The stored text: tidy line ends, pages kept apart by a form feed, capped. */
export function cleanBody(text: string): string {
	return text
		.replace(/\r\n?/g, '\n')
		.replace(/[^\S\n\f]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.replace(/[\u0000-\u0008\u000B\u000E-\u001F]/g, '')
		.trim()
		.slice(0, LIBRARY_LIMITS.body);
}

/**
 * A file name that is safe to show and to put in a header or a storage key. It is never used
 * as a path: no slashes, no dots at the start, plain characters only.
 */
export function sanitiseFileName(name: string): string {
	const base = (name.split(/[/\\]/).pop() ?? '')
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^A-Za-z0-9._ -]+/g, '-')
		.replace(/\s+/g, ' ')
		.replace(/\.{2,}/g, '.')
		.replace(/^[. -]+|[. -]+$/g, '');
	if (!base) return 'document';
	const dot = base.lastIndexOf('.');
	if (base.length <= 80) return base;
	const ext = dot > 0 && base.length - dot <= 8 ? base.slice(dot) : '';
	return base.slice(0, 80 - ext.length).trimEnd() + ext;
}

// ---- Search words ----------------------------------------------------------------------

/** The words of a search, lower case, no repeats, at most eight. */
export function searchTerms(query: string): string[] {
	const words =
		query
			.toLowerCase()
			.normalize('NFKD')
			.replace(/[̀-ͯ]/g, '')
			.match(/[\p{L}\p{N}]+/gu) ?? [];
	return [...new Set(words)].slice(0, 8);
}

/** An FTS5 query: every word, each matched from its start. Null when there is nothing to ask. */
export function ftsQuery(terms: string[]): string | null {
	return terms.length ? terms.map((t) => `"${t}"*`).join(' ') : null;
}

export interface Piece {
	text: string;
	hit: boolean;
}

/** Same length as the input (accents folded one for one), so positions carry over. */
const fold = (s: string) =>
	s.replace(/[\s\S]/g, (c) => (c.normalize('NFD')[0] ?? c).toLowerCase()[0] ?? c);

/** Every place a term starts a word, as [start, end). */
function hits(text: string, terms: string[]): [number, number][] {
	const low = fold(text);
	const out: [number, number][] = [];
	for (const t of terms) {
		let at = low.indexOf(t);
		while (at >= 0) {
			if (at === 0 || !/[\p{L}\p{N}]/u.test(low[at - 1])) out.push([at, at + t.length]);
			at = low.indexOf(t, at + 1);
		}
	}
	return out.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
}

/**
 * A short piece of the text around the first match, split so the page can mark the words
 * without ever injecting markup. Null when no term is in the text.
 */
export function snippetOf(text: string, terms: string[], width = 180): Piece[] | null {
	const flat = text.replace(/\s+/g, ' ').trim();
	const found = hits(flat, terms);
	if (!found.length) return null;
	// The window that covers the most different words, starting a little before a match.
	let best = { start: 0, score: -1 };
	for (const [at] of found.slice(0, 60)) {
		const start = Math.max(0, at - 40);
		const words = new Set(
			found
				.filter(([a, b]) => a >= start && b <= start + width)
				.map(([a, b]) => fold(flat.slice(a, b)))
		);
		if (words.size > best.score) best = { start, score: words.size };
	}
	let start = best.start;
	if (start > 0) {
		const space = flat.indexOf(' ', start);
		if (space >= 0 && space < start + 30) start = space + 1;
	}
	let end = Math.min(flat.length, start + width);
	if (end < flat.length) {
		const space = flat.lastIndexOf(' ', end);
		if (space > start + width / 2) end = space;
	}
	const out: Piece[] = [];
	if (start > 0) out.push({ text: '... ', hit: false });
	let pos = start;
	for (const [a, b] of found) {
		if (a < pos || b > end) continue;
		if (a > pos) out.push({ text: flat.slice(pos, a), hit: false });
		out.push({ text: flat.slice(a, b), hit: true });
		pos = b;
	}
	if (pos < end) out.push({ text: flat.slice(pos, end), hit: false });
	if (end < flat.length) out.push({ text: ' ...', hit: false });
	return out;
}

/** The page (from 1) with the most of the words, or null when the text is not split by page. */
export function pageOf(body: string, terms: string[]): number | null {
	const pages = body.split('\f');
	if (pages.length < 2 || !terms.length) return null;
	let best = { page: 0, score: 0 };
	pages.forEach((p, i) => {
		const score = new Set(hits(p, terms).map(([a, b]) => fold(p.slice(a, b)))).size;
		if (score > best.score) best = { page: i + 1, score };
	});
	return best.page || null;
}

// ---- Order -------------------------------------------------------------------------------

/** Current first; then the newest by the date it is from; then the title. */
export function sortLibrary<T extends { status: LibraryStatus; dated: string; title: string }>(
	items: readonly T[]
): T[] {
	const rank = (s: LibraryStatus) => (s === 'current' ? 0 : s === 'superseded' ? 1 : 2);
	return [...items].sort(
		(a, b) =>
			rank(a.status) - rank(b.status) ||
			b.dated.localeCompare(a.dated) ||
			a.title.localeCompare(b.title)
	);
}

export interface LibraryFilters {
	kind: string;
	room: string;
	job: string;
	status: string;
}

export function matchesFilters(
	item: Pick<LibraryCard, 'kind' | 'room' | 'jobs' | 'status'>,
	f: Partial<LibraryFilters>
): boolean {
	return (
		(!f.kind || item.kind === f.kind) &&
		(!f.room || item.room === f.room) &&
		(!f.job || (item.jobs as string[]).includes(f.job)) &&
		(!f.status || item.status === f.status)
	);
}

export const libraryHref = (id: string, page?: number | null) =>
	`/wiki/library/${id}${page ? `?page=${page}` : ''}`;
export const libraryFileHref = (id: string, page?: number | null) =>
	`/library-file/${id}${page ? `#page=${page}` : ''}`;

export const isPdf = (type: string) => type === 'application/pdf';
export const isImage = (type: string) => type.startsWith('image/');
