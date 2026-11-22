// Shared types for the team wiki: pages, the Markdown AST the reader renders, and search.
// No server imports here, so the browser can use all of it.

/** Which part of the Sunday setup a page is about. `tone` is the job colour token, if any. */
export const AREAS = [
	{ id: 'start', label: 'Start here', tone: null },
	{ id: 'sound', label: 'Sound', tone: 'sound' },
	{ id: 'slides', label: 'Slides', tone: 'pp' },
	{ id: 'stream', label: 'Stream', tone: 'stream' },
	{ id: 'cameras', label: 'Cameras', tone: 'cam' },
	{ id: 'rooms', label: 'Rooms', tone: null },
	{ id: 'troubleshooting', label: 'Troubleshooting', tone: null },
	{ id: 'equipment', label: 'Equipment', tone: null },
	{ id: 'history', label: 'History', tone: null }
] as const;
export type AreaId = (typeof AREAS)[number]['id'];

/** Job keys match the colour tokens in app.css and the sign-up form. */
export const JOBS = [
	{ id: 'sound', label: 'Sound', tone: 'sound' },
	{ id: 'pp', label: 'ProPresenter', tone: 'pp' },
	{ id: 'stream', label: 'Stream', tone: 'stream' },
	{ id: 'cam', label: 'Camera', tone: 'cam' }
] as const;
export type JobId = (typeof JOBS)[number]['id'];

export const areaLabel = (id: string): string => AREAS.find((a) => a.id === id)?.label ?? '';

/** Limits shared by the server, the editor and the seed script. */
export const WIKI_LIMITS = {
	title: 120,
	summary: 300,
	ask: 300,
	body: 200_000,
	symptoms: 20,
	symptom: 120,
	slug: 200,
	assetBytes: 700 * 1024
} as const;

export const ASSET_MIMES = [
	'image/png',
	'image/jpeg',
	'image/webp',
	'image/gif',
	'image/svg+xml'
] as const;
export type AssetMime = (typeof ASSET_MIMES)[number];

// ---- Pages ----

export interface WikiPageSummary {
	id: string;
	slug: string;
	parentId: string | null;
	position: number;
	title: string;
	summary: string;
	area: string;
	jobs: string[];
	symptoms: string[];
	ask: string;
	archivedAt: string | null;
	createdAt: string;
	updatedAt: string;
	updatedBy: string;
}

export interface WikiPage extends WikiPageSummary {
	body: string;
}

export interface WikiTreeNode extends WikiPageSummary {
	children: WikiTreeNode[];
}

export interface WikiRevisionMeta {
	area: string;
	jobs: string[];
	symptoms: string[];
	ask: string;
	parentId: string | null;
	position: number;
}

export interface WikiRevisionSummary {
	id: number;
	pageId: string;
	title: string;
	note: string;
	editedBy: string;
	editedAt: string;
}

export interface WikiRevision extends WikiRevisionSummary {
	summary: string;
	body: string;
	meta: WikiRevisionMeta;
}

// ---- Markdown AST (rendered by WikiBody.svelte, never as raw HTML) ----

export type Inline =
	| { t: 'text'; text: string }
	| { t: 'strong'; children: Inline[] }
	| { t: 'em'; children: Inline[] }
	| { t: 'code'; text: string }
	| { t: 'link'; href: string; children: Inline[] }
	| { t: 'br' };

export type CalloutVariant = 'tip' | 'warning' | 'fix' | 'note';

export type Block =
	| { t: 'heading'; level: 2 | 3 | 4; id: string; children: Inline[] }
	| { t: 'p'; children: Inline[] }
	| { t: 'list'; ordered: boolean; start: number; items: Block[][] }
	/** A top-level numbered list: the reader can tick each step off. */
	| { t: 'steps'; items: Block[][] }
	| { t: 'callout'; variant: CalloutVariant; title: string | null; blocks: Block[] }
	| { t: 'details'; summary: string; blocks: Block[] }
	| { t: 'image'; src: string; alt: string }
	| { t: 'video'; id: string }
	| {
			t: 'table';
			header: Inline[][];
			rows: Inline[][][];
			align: ('left' | 'center' | 'right' | null)[];
	  }
	| { t: 'code'; lang: string; text: string }
	| { t: 'quote'; blocks: Block[] }
	| { t: 'hr' };

export interface WikiHeading {
	id: string;
	text: string;
	level: 2 | 3 | 4;
}

export interface WikiDoc {
	blocks: Block[];
	headings: WikiHeading[];
}

/** A heading-sized chunk of text for search. `heading` is absent for the intro. */
export interface WikiSection {
	heading?: string;
	anchor?: string;
	text: string;
}

// ---- Search ----

export interface SearchEntry {
	slug: string;
	title: string;
	heading?: string;
	anchor?: string;
	area: string;
	text: string;
	symptoms: string[];
}

export interface SearchHit {
	slug: string;
	anchor: string | null;
	title: string;
	heading: string | null;
	area: string;
	snippet: string;
	/** [start, end) offsets into `snippet` to highlight. */
	marks: [number, number][];
	score: number;
}
