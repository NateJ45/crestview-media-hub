// Shared types for the team wiki: pages and search. The Markdown AST types live in
// #lib/editor/types.js. No server imports here, so the browser can use all of it.
import { jobName } from '#lib/catalog.js';

/** Which part of the Sunday setup a page is about. `tone` is the job colour token, if any. */
export const AREAS = [
	{ id: 'start', label: 'Start here', tone: null },
	{
		id: 'sound',
		get label() {
			return jobName('sound');
		},
		tone: 'sound'
	},
	{ id: 'slides', label: 'Slides', tone: 'pp' },
	{
		id: 'stream',
		get label() {
			return jobName('stream');
		},
		tone: 'stream'
	},
	{ id: 'cameras', label: 'Cameras', tone: 'cam' },
	{ id: 'rooms', label: 'Rooms', tone: null },
	{ id: 'troubleshooting', label: 'Troubleshooting', tone: null },
	{ id: 'equipment', label: 'Equipment', tone: null },
	{ id: 'history', label: 'History', tone: null },
	// The worship team's shared guides: the worship leader may edit this area and no other.
	{ id: 'worship', label: 'Band and booth', tone: null },
	// Lesson text for the courses on Learn (src/lib/courses.ts); left off the Guides home.
	{ id: 'course', label: 'Course lesson', tone: null }
] as const;
export type AreaId = (typeof AREAS)[number]['id'];

/** Job keys match the colour tokens in app.css and the sign-up form. */
export const JOBS = [
	{ id: 'sound', label: 'Sound', tone: 'sound' },
	{
		id: 'pp',
		get label() {
			return jobName('pp');
		},
		tone: 'pp'
	},
	{ id: 'stream', label: 'Stream', tone: 'stream' },
	{
		id: 'cam',
		get label() {
			return jobName('cam');
		},
		tone: 'cam'
	}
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
	/** Saved changes waiting to be published (guides editor and tree only; readers never see them). */
	hasDraft?: boolean;
	/** Never published: hidden from every reader until the first Publish. */
	neverPublished?: boolean;
}

export interface WikiPage extends WikiPageSummary {
	body: string;
	/** When the live copy was last published (the editor's `updatedAt` is its draft's stamp). */
	liveUpdatedAt?: string;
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
