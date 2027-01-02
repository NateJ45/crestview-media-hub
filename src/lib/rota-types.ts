// Types for the rota snapshot the Apps Script serves (docs/sheet-contract.md, contract v1).
// Shared by the server sync and, later, the team and admin screens.
import type { Block } from '#lib/editor/types.js';

export const CONTRACT = 1;

/** The six service job cells of a Schedule row (B..G), in Sheet order. Empty means someone is needed. */
export const SERVICE_SLOT_KEYS = [
	'tradStream',
	'tradSound',
	'tradPro',
	'tradCamera',
	'contSound',
	'contPro'
] as const;
export type ServiceSlotKey = (typeof SERVICE_SLOT_KEYS)[number];

/**
 * The Creative team's two whole-Sunday jobs (contract 1.7): one person covers both services.
 * Optional columns in the Sheet, so a snapshot may not carry them, and an empty one means nobody
 * is doing it, never "needed": they are not gaps and are never counted as open.
 */
export const CREATIVE_SLOT_KEYS = ['photo', 'video'] as const;
export type CreativeSlotKey = (typeof CREATIVE_SLOT_KEYS)[number];

/** Every slot key: the six service jobs, then Photo and Video. */
export const SLOT_KEYS = [...SERVICE_SLOT_KEYS, ...CREATIVE_SLOT_KEYS] as const;
/** The eight keys that have been here all along. */
export type FixedSlotKey = ServiceSlotKey | CreativeSlotKey;
/** Any other seat (src/lib/slots.ts): a second camera, a new job, a job added to one date. */
export type SeatKey = `${string}:${string}:${number}`;
export type SlotKey = FixedSlotKey | SeatKey;

export function isCreativeSlot(k: string): k is CreativeSlotKey {
	return (CREATIVE_SLOT_KEYS as readonly string[]).includes(k);
}

/** D1 column for each slot key. */
export const SLOT_COLUMNS: Record<FixedSlotKey, string> = {
	tradStream: 'trad_stream',
	tradSound: 'trad_sound',
	tradPro: 'trad_pro',
	tradCamera: 'trad_camera',
	contSound: 'cont_sound',
	contPro: 'cont_pro',
	photo: 'photo',
	video: 'video'
};

/** A slot holding this is not needed that day; '' means someone is needed. */
export const NOT_NEEDED = '—';

/** The six service jobs always; Photo, Video and any other seat only when the date has them. */
export type Slots = Record<ServiceSlotKey, string> &
	Partial<Record<CreativeSlotKey, string>> &
	Partial<Record<SeatKey, string>>;

export interface SetupService {
	/** Which service this is, whatever it is called; absent on a copy never renamed. */
	key?: string;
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
	/** Roster S "Creative rota" (contract 1.10). Older scripts omit it: read missing as false. */
	creativeRota?: boolean;
	/** On the worship band rota (hub only: band_members, overlaid by the pull; never in the Sheet). Missing = false. */
	bandRota?: boolean;
	/** Roster T "Guardian" (contract 1.12): a rota name, or an email for a guardian off the team. Leaders only; missing = none. */
	guardian?: string;
	/** Roster D "Gets rota" (contract 1.17): who gets the Wednesday email. Older scripts omit it. */
	getsRota?: boolean;
}

export interface Service {
	id: string;
	date: string;
	special: boolean;
	/** A special service's own place (saved id, or typed words); absent on a regular row. */
	placeId?: string;
	placeOther?: string;
	note: string;
	slots: Slots;
	/**
	 * The places of a team added in the hub, never in `slots`: everything that reads `slots` is
	 * about AV and Creative. An ordinary read of the rota leaves it out, so it cannot reach a page
	 * by accident: `withTeamSeats` (db.ts) adds it, and `teamSeats` and `everySeat` (slots.ts)
	 * read it. Absent when the row has none.
	 */
	teamSlots?: Partial<Record<SlotKey, string>>;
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
	/** Creative team jobs: present only when the Sheet's Training tab has the column (snapshot `trainingJobs`). */
	photo?: string;
	video?: string;
	note: string;
	/** Marks for jobs added in the hub, by job key (`job_marks`). */
	[job: string]: string | undefined;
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

/** The Sheet's log tabs in the snapshot. checkins, trainings and availability are contract 1.9
 *  (an older Sheet sends none); the Check-in Log's phone is never sent. */
export type LogKind =
	'problems' | 'joins' | 'swaps' | 'changes' | 'checkins' | 'trainings' | 'availability';
export const LOG_KINDS: LogKind[] = [
	'problems',
	'joins',
	'swaps',
	'changes',
	'checkins',
	'trainings',
	'availability'
];

/** Contract 1.9: the Draft Rota tab's side facts (when it was made, "Apply until", "Still open"). */
export interface DraftMeta {
	/** ISO time of the last fillDraftRota, or null. */
	filledAt: string | null;
	/** Draft N36 "Apply until" as yyyy-MM-dd, or null (= copy the whole draft). */
	until: string | null;
	/** The "Still open after this draft" list, as the Sheet words it. */
	open: { day: string; service: string; job: string; why: string }[];
}

/** The cells of a Draft Rota row the app may change (contract 1.9 setDraftCell). */
export const DRAFT_CELLS = [...SERVICE_SLOT_KEYS, 'standby', 'learning'] as const;
export type DraftCell = (typeof DRAFT_CELLS)[number];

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
	logs: Partial<Record<LogKind, Record<string, string>[]>>;
	choices: Choices;
	/** Contract 1.9, optional: the Draft Rota's side facts. */
	draftMeta?: DraftMeta;
	/** Contract 1.7, optional: the whole-Sunday slots the Sheet has columns for. Absent = none. */
	creativeSlots?: CreativeSlotKey[];
	/** Contract 1.7, optional: the Training jobs the Training tab has columns for. Absent = the four. */
	trainingJobs?: SheetTrainingJobKey[];
}

/** The Training tab's job columns the app may write: the four, plus Photo and Video when present (contract 1.7). */
export type SheetTrainingJobKey = 'camera' | 'sound' | 'pro' | 'stream' | 'photo' | 'video';

/** Actions the app may send to the Sheet (POST payloads). */
/** What "Change this service" asks for: an ordinary Sunday's service type, or one special's row. */
export interface ServiceChangeAsk {
	date: string;
	/** A service type's key; '' for a special service. */
	type: string;
	/** The special service's row; '' for an ordinary service. */
	id: string;
	scope: 'date' | 'later';
	/** `HH:MM`, 24 hour. Each is left out when it stays as it is. */
	time?: string;
	place?: string;
	placeOther?: string;
	counts?: Record<string, number>;
	/** With "later": dates with a time, place or number of their own take the new one too. */
	includeChanged?: boolean;
}

export type Action =
	| { action: 'setSlot'; by: string; id: string; slot: SlotKey; value: string; expected?: string }
	/** One more seat of a job on one date (`day` = one person for the whole date). */
	/** `part`: a service type's key, or 'day' for the whole date. */
	| { action: 'addSeat'; by: string; id: string; part: string; job: string }
	| { action: 'setNote'; by: string; id: string; value: string; expected?: string }
	| { action: 'setStandby'; by: string; id: string; value: string; expected?: string }
	| { action: 'setLearning'; by: string; id: string; value: string; expected?: string }
	| { action: 'setAway'; by: string; id: string; person: string; away: boolean }
	| {
			action: 'cantMakeIt';
			by: string;
			id: string;
			note?: string;
			expected?: string;
	  }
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
			job: SheetTrainingJobKey;
			value: string;
			expected?: string;
	  }
	| {
			/** Contract 1.8: one Roster field of one person (name = rota name). Coordinators only. */
			action: 'setRosterField';
			by: string;
			name: string;
			field:
				| 'status'
				| 'until'
				| 'email'
				| 'services'
				| 'maxPerMonth'
				| 'getsRota'
				| 'creativeRota'
				| 'guardian';
			value: string;
			expected?: string;
	  }
	| {
			/** Contract 1.8: one new Roster row (Not on rota unless status says On rota). */
			action: 'addRosterPerson';
			by: string;
			name: string;
			/** Optional since 1.12 when `guardian` is given (a child with no email of their own). */
			email?: string;
			/** 1.12: Roster T. */
			guardian?: string;
			services?: string;
			status?: 'On rota' | 'Not on rota';
			rota?: string;
	  }
	| {
			/** Contract 1.8: a service name or time, or the swap date. Never coordinators. */
			action: 'setSetupValue';
			by: string;
			key: SetupKey;
			value: string;
			expected?: string;
	  }
	| {
			/** Contract 1.8: an extra Schedule row for a special service. */
			action: 'addSpecialService';
			by: string;
			date: string;
			name: string;
			times?: string;
			/** The service type whose jobs are open; absent: every type's. */
			type?: 'trad' | 'cont';
			/** Its own numbers over that type's, job key to people (0 takes a job off). */
			counts?: Record<string, number>;
			/** Its own place: a saved place's id, or words typed once. Neither: the service's. */
			place?: string;
			placeOther?: string;
	  }
	| {
			/** A special service on several dates at once, its jobs open. Nobody is asked or told. */
			action: 'addServiceDates';
			by: string;
			name: string;
			type: 'trad' | 'cont';
			times?: string;
			counts: Record<string, number>;
			place?: string;
			placeOther?: string;
			dates: string[];
	  }
	| {
			/** Keep a service to start others from. `items` is an order's items, without names. */
			action: 'saveServiceTemplate';
			by: string;
			name: string;
			type: 'trad' | 'cont';
			times?: string;
			counts: Record<string, number>;
			place?: string;
			placeOther?: string;
			items?: unknown;
	  }
	| { action: 'retireServiceTemplate'; by: string; id: string; retired: boolean }
	| ({
			/** A service's time, place or numbers on one date, or from it on; `stamp` is the preview's. */
			action: 'changeService';
			by: string;
			stamp: string;
	  } & ServiceChangeAsk)
	| { action: 'undoServiceChange'; by: string; id: number }
	/** A service's title on its date, '' for none; `was` is the one the form showed. */
	| { action: 'setServiceTitle'; by: string; key: string; title: string; was: string }
	| {
			/** `teams` (whose people and times) and `order` come from the leader's roles, never a form. */
			action: 'clearService';
			by: string;
			key: string;
			parts: string[];
			teams: string[];
			order: boolean;
			stamp: string;
	  }
	| { action: 'deleteService'; by: string; key: string; stamp: string }
	| { action: 'undoServiceAct'; by: string; id: number }
	| { action: 'addPlace'; by: string; name: string }
	| { action: 'renamePlace'; by: string; id: string; name: string; expected?: string }
	| { action: 'movePlace'; by: string; id: string; dir: -1 | 1 }
	| { action: 'retirePlace'; by: string; id: string; retired: boolean }
	| {
			/** A service's name, usual place and livestream; `version` is what the form showed. */
			action: 'setServiceType';
			by: string;
			key: string;
			version: number;
			name: string;
			/** Left out when the place or time is changed for some dates only (`setServiceWhen`). */
			placeId?: string;
			streamed: boolean;
			/** An added service's start time (`HH:MM`, 24 hour); ignored for the first two. */
			time?: string;
	  }
	| {
			/** A service's time or place for one date, or from a date on. */
			action: 'setServiceWhen';
			by: string;
			key: string;
			version: number;
			scope: 'date' | 'later';
			date: string;
			time?: string;
			placeId?: string;
			/** With "later": dates given their own time or place take the new one too. */
			includeChanged?: boolean;
	  }
	| {
			/** One date goes back to what its service usually has, for the teams named. */
			action: 'putBack';
			by: string;
			type: string;
			date: string;
			teams: string[];
	  }
	| {
			/** A new weekly service: its jobs open on every ordinary Sunday from `from`. */
			action: 'addService';
			by: string;
			name: string;
			time: string;
			placeId: string;
			streamed: boolean;
			from: string;
			counts: Record<string, number>;
			/** Which Sundays (`repeat-rule.ts`); absent: every one. */
			repeat?: string;
	  }
	| {
			/** Which Sundays an added service is on, from a date on. Earlier ones stay. */
			action: 'setServiceRepeat';
			by: string;
			key: string;
			version: number;
			rule: string;
			from: string;
	  }
	| {
			/** A special service that comes round: its dates go on the Schedule by themselves. */
			action: 'addRepeat';
			by: string;
			name: string;
			type: 'trad' | 'cont';
			times?: string;
			counts: Record<string, number>;
			place?: string;
			placeOther?: string;
			rule: string;
			/** The first date; the weekday and alternate weeks are read from it. */
			from: string;
			/** The last day it may fall on; absent: no end. */
			until?: string;
	  }
	| {
			/** No more dates. Later ones with nobody on them come off; the rest stay. */
			action: 'stopRepeat';
			by: string;
			id: string;
			version: number;
	  }
	| {
			/** Take one special date off the Schedule (nobody on it), or bring it back. */
			action: 'setSpecialOff';
			by: string;
			id: string;
			off: boolean;
	  }
	| {
			/** Stop an added service (refused while anyone is on it later), or bring it back. */
			action: 'retireService';
			by: string;
			key: string;
			retired: boolean;
	  }
	| {
			/** How many of each of one team's jobs a service type needs; `expected` is what the form showed. */
			action: 'setTypeJobs';
			by: string;
			type: string;
			team: string;
			counts: Record<string, number>;
			expected: Record<string, number>;
			/** The band only: whether each seat is nice to have. */
			optional?: Record<string, boolean>;
			/** Also change dates on the rota: this one, or this and every later one. */
			scope?: 'date' | 'later';
			date?: string;
			includeChanged?: boolean;
	  }
	| {
			/** A new job for a team (the job catalogue). It is not on the Sunday rota yet. */
			action: 'addJob';
			by: string;
			team: string;
			name: string;
			/** A band job only: `lead`, `voice` or `instrument`. */
			part?: string;
			hue?: string;
			icon?: string;
			arriveMinutes?: number;
			dayWide?: boolean;
	  }
	| {
			/** A job's words; `version` is what the form showed. `team` must be the job's own. */
			action: 'setJob';
			by: string;
			team: string;
			key: string;
			version: number;
			name: string;
			part?: string;
			hue?: string;
			icon?: string;
			arriveMinutes?: number;
			dayWide?: boolean;
	  }
	| { action: 'moveJob'; by: string; team: string; key: string; dir: -1 | 1 }
	| { action: 'retireJob'; by: string; team: string; key: string; retired: boolean }
	| {
			/** Contract 1.9: one Draft Rota cell (a service job, standby or learning). */
			action: 'setDraftCell';
			by: string;
			id: string;
			slot: DraftCell;
			value: string;
			expected?: string;
	  }
	| {
			/** Contract 1.9: the Sheet's fillDraftRota (weeks 1 to 80, absent = to the end of next year). */
			action: 'fillDraft';
			by: string;
			weeks?: number;
	  }
	| {
			/** Contract 1.9: the Sheet's applyDraftRota into blank Schedule cells, up to until (or N36). */
			action: 'applyDraft';
			by: string;
			until?: string;
	  }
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
	  };

export type ActionReason =
	| 'bad_signature'
	| 'expired'
	| 'unknown_action'
	| 'invalid'
	| 'stale'
	| 'not_found'
	| 'locked'
	| 'full'
	/** The hub keeps this Creative cell (creative-rota.ts), not the AV rota. */
	| 'moved'
	| 'forbidden'
	| 'limited'
	| 'error'
	| 'unreachable';

/** The Setup values setSetupValue may change (contract 1.8). */
export type SetupKey =
	'service1Before' | 'service1After' | 'service2Before' | 'service2After' | 'swapDate';

export type ActionResult =
	/** `rota`: addRosterPerson's answer, the rota name the Sheet settled on. */
	/** `ids`: the rows `addServiceDates` made. `undo`, `message`: `changeService` and its undo. */
	| { ok: true; version: string; rota?: string; ids?: string[]; undo?: number; message?: string }
	/** `field`: which box of the form an `invalid` answer is about, where it is not the one sent. */
	| { ok: false; reason: ActionReason; message?: string; current?: unknown; field?: string };

/** What the realtime room sends to every open screen. */
export interface ChangedMessage {
	type: 'changed';
	version: string;
}
