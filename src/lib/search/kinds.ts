// The kinds of thing the hub search finds, and the shapes the query endpoint sends back.
// docs/SEARCH.md has how to add one. Pure, shared by the server and the browser.
import type { Marked } from './text.js';

export const UNIT_KINDS = [
	'help',
	'fix',
	'sunday',
	'action',
	'guide',
	'lesson',
	'checklist',
	'document',
	'gear',
	'gear-map',
	'fault',
	'news',
	'meeting',
	'shoot',
	'event',
	'course',
	'path',
	'person',
	'video',
	'term',
	'page',
	'screen',
	'chat'
] as const;
export type UnitKind = (typeof UNIT_KINDS)[number];

export const isUnitKind = (v: unknown): v is UnitKind => UNIT_KINDS.includes(v as UnitKind);

export type UnitStatus = '' | 'current' | 'superseded' | 'historical';

export interface Hit {
	uid: string;
	ref: string;
	kind: UnitKind;
	title: string;
	heading: string;
	href: string;
	/** The matching sentence or step, with the hit words' offsets. */
	snippet: Marked;
	titleMarks: [number, number][];
	room: string;
	jobs: string[];
	status: UnitStatus;
	date: string;
	page: number | null;
	/** A caveat shown with the row ("Read automatically, may contain mistakes"). */
	note: string;
	score: number;
	/** Dev only, with ?explain=1: why it ranked here. */
	why?: { reason: string; points: number }[];
}

export interface HitGroup {
	/** A kind, or 'wrong' for the "Something's wrong?" group. */
	kind: UnitKind | 'wrong';
	hits: Hit[];
	/** How many things of this kind matched in all. */
	count: number;
}

export interface AnswerCard {
	hit: Hit;
	/** The matched step or section in full. */
	text: string;
	/** The next steps after it, in order. */
	next: { heading: string; text: string; href: string }[];
	open: { label: string; href: string };
}

export interface StructuredAnswer {
	intent: 'next-sunday' | 'who-on' | 'next-meeting' | 'my-training' | 'open-faults';
	title: string;
	lines: { label: string; value: string }[];
	/** Said instead of lines when there is nothing to show. */
	empty?: string;
	link: { label: string; href: string };
}

export interface QueryResponse {
	q: string;
	groups: HitGroup[];
	total: number;
	answer: AnswerCard | null;
	structured: StructuredAnswer | null;
	/** The words searched instead, when a typo was corrected. */
	corrected: string | null;
	/** No row had every word: these have some of them. */
	partial: boolean;
	symptom: boolean;
	/** "Ask the hub" is on for this person (set by the routes, not the engine). */
	ask?: boolean;
	/** Server time in milliseconds. */
	ms: number;
}

export interface Filters {
	kind?: string;
	room?: string;
	job?: string;
	status?: string;
}
