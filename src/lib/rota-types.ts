// Types for the rota snapshot the Apps Script serves (docs/sheet-contract.md, contract v1).
// Shared by the server sync and, later, the team and admin screens.
import type { Block } from '#lib/editor/types.js';

export const CONTRACT = 1;

/** The six job cells of a Schedule row (B..G), in Sheet order. */
export const SLOT_KEYS = [
	'tradStream',
	'tradSound',
	'tradPro',
	'tradCamera',
	'contSound',
	'contPro'
] as const;
export type SlotKey = (typeof SLOT_KEYS)[number];

/** D1 column for each slot key. */
export const SLOT_COLUMNS: Record<SlotKey, string> = {
	tradStream: 'trad_stream',
	tradSound: 'trad_sound',
	tradPro: 'trad_pro',
	tradCamera: 'trad_camera',
	contSound: 'cont_sound',
	contPro: 'cont_pro'
};

/** A slot holding this is not needed that day; '' means someone is needed. */
export const NOT_NEEDED = '—';

export type Slots = Record<SlotKey, string>;

export interface SetupService {
	name: string;
	short: string;
	before: string;
	after: string;
}

export interface Setup {
	services: SetupService[];
	swapDate: string | null;
	coordinators: string;
	specials: { service: string; when: string; times: string }[];
}

export interface Prefs {
	never: string;
	notRunning: string;
	with: string;
	notWith: string;
	fav: string;
}

export interface Person {
	rota: string;
	full: string;
	status: string;
	email: string;
	services: string;
	maxPerMonth: string;
	best: string;
	prefs: Prefs;
	until: string | null;
	colour: string;
}

export interface Service {
	id: string;
	date: string;
	special: boolean;
	note: string;
	slots: Slots;
	away: string[];
	standby: string;
	learning: string;
}

export interface Training {
	name: string;
	camera: string;
	sound: string;
	pro: string;
	stream: string;
	/** Creative team jobs: hub-only for now (the Sheet's Training tab has no column), so absent on synced rows. */
	photo?: string;
	video?: string;
	note: string;
}

export interface Checklist {
	service: string;
	role: string;
	minutes: number | null;
	steps: string[];
	link: string;
	// Set only when the checklist comes from a published checklist document in the hub
	// (src/lib/checklists.ts), never by the Sheet snapshot.
	/** Step ids, one per step (ticks are saved against these). Absent = the position. */
	ids?: string[];
	/** Under each step: why, a picture, an "If this goes wrong" box. */
	more?: Block[][];
	intro?: Block[];
	after?: Block[];
	/** The guide it belongs to (wiki slug), '' for none. */
	guide?: string;
	/** Where it is edited (slug) and who published it last, when. */
	doc?: { slug: string; by: string; at: string };
}

export type LogKind = 'problems' | 'joins' | 'swaps' | 'changes';
export const LOG_KINDS: LogKind[] = ['problems', 'joins', 'swaps', 'changes'];

export interface Choices {
	services: string[];
	maxPerMonth: string[];
	contact: string[];
	training: string[];
	slots: Partial<Record<SlotKey, string[]>>;
}

export interface Snapshot {
	contract: number;
	version: string;
	pulledAt: string;
	setup: Setup;
	people: Person[];
	services: Service[];
	training: Training[];
	checklists: Checklist[];
	draft: Service[];
	logs: Record<LogKind, Record<string, string>[]>;
	choices: Choices;
}

/** Actions the app may send to the Sheet (POST payloads). */
export type Action =
	| { action: 'setSlot'; by: string; id: string; slot: SlotKey; value: string; expected?: string }
	| { action: 'setNote'; by: string; id: string; value: string; expected?: string }
	| { action: 'setStandby'; by: string; id: string; value: string; expected?: string }
	| { action: 'setLearning'; by: string; id: string; value: string; expected?: string }
	| { action: 'setAway'; by: string; id: string; person: string; away: boolean }
	| { action: 'cantMakeIt'; by: string; id: string; note?: string; expected?: string }
	| {
			action: 'setMyWishes';
			by: string;
			person?: string;
			services?: string;
			maxPerMonth?: string;
			best?: string;
			prefs?: Partial<Prefs>;
	  }
	| {
			action: 'setTraining';
			by: string;
			name: string;
			job: 'camera' | 'sound' | 'pro' | 'stream';
			value: string;
			expected?: string;
	  }
	| { action: 'sendSignIn'; by: 'app'; email: string; url: string; code?: string }
	| {
			/** In-app check-in form (dormant until the Sheet's SITE_FORMS is on). */
			action: 'checkIn';
			by: string;
			services: string;
			/** A number: the Sheet compares it strictly (1, 2, 3 or 5). */
			often: number;
			contact: string;
			away?: string[];
			later?: string;
			phone?: string;
			note?: string;
	  }
	| {
			action: 'trainingUpdate';
			by: string;
			jobs: Record<'camera' | 'sound' | 'pro' | 'stream', string>;
			note?: string;
	  }
	| {
			action: 'reportProblem';
			by: string;
			service: string;
			what: string;
			stream: string;
			/** A service row id from the last 5 weeks up to 6 days ahead, or other: true. */
			id?: string;
			other?: true;
			anonymous?: true;
	  }
	| {
			/** A "Try a Sunday" enquiry: the script emails the coordinators. Writes no cell. */
			action: 'notifyEnquiry';
			by: 'app';
			name: string;
			contact: string;
			/** The form's words: Not sure yet, Sound, ProPresenter, Stream, Camera. */
			job: string;
			when?: string;
			note?: string;
	  };

export type ActionReason =
	| 'bad_signature'
	| 'expired'
	| 'unknown_action'
	| 'invalid'
	| 'stale'
	| 'not_found'
	| 'locked'
	| 'forbidden'
	| 'limited'
	| 'error'
	| 'unreachable';

export type ActionResult =
	| { ok: true; version: string }
	| { ok: false; reason: ActionReason; message?: string; current?: unknown };

/** What the realtime room sends to every open screen. */
export interface ChangedMessage {
	type: 'changed';
	version: string;
}
