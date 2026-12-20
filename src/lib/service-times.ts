// The Times tab, pure side (docs/SERVICE-PAGE-PLAN.md section 2 "Times"): the part's types and the
// checking of a "be there by" time. Nothing here reads a table; the reads are
// src/lib/server/service-page/times.ts and the one writer is src/lib/server/service-notes.ts.
import type { PageTeam } from './service-page.js';

/** A service on the date with its start and room. */
export interface TimeService {
	id: string;
	title: string;
	/** "9:00 am"; null for a special service. */
	time: string | null;
	room: string;
}

/** A band rehearsal (read with `band.read`): when, where, and the run order's titles. */
export interface TimeRehearsal {
	/** The service it belongs to ("Contemporary"). */
	service: string;
	/** "Sat, Dec 12". */
	day: string;
	/** "7:00 pm", '' when none was set. */
	time: string;
	place: string;
	note: string;
	run: string[];
}

/** Where a call time is written, for a leader of that team. */
export type CallTimeTarget =
	| { kind: 'notes'; team: 'av' | 'creative'; serviceId: string }
	| { kind: 'band'; serviceKey: string };

/** One "Be there by" row. */
export interface CallTimeRow {
	/** Unique in the part. */
	key: string;
	team: PageTeam;
	/** "AV Team", "Band, Contemporary". */
	label: string;
	/** "8:15 am", or the leader's own words for an older free-text band entry; '' when not set. */
	words: string;
	/** HH:MM for the time field; '' when not set or not a clock time. */
	value: string;
	/** The version the viewer saw (0: no row yet). Present only for a leader of the team. */
	edit: (CallTimeTarget & { version: number }) | null;
}

/** One band service of the date, as the band section of Times draws it (server/service-page/band-times.ts). */
export interface BandDetail {
	/** The band service key (`parseServiceKey`). */
	key: string;
	/** "Contemporary", "Traditional", or a special service's own name. */
	title: string;
	needed: boolean;
	/** The version the viewer saw: a write is refused if the service moved on. */
	version: number;
	/** The rehearsal in the leader's own words, for everyone who reads the band; '' when a rehearsal row says it. */
	words: string;
	/** The rehearsal words as stored, for the form (band.manage only). */
	rehearsalAt: string;
	/** Band notes: the people who plan the band, and whoever holds a seat in that service. */
	notes: string;
	/** What the service is still short of ("leader", "voice", "rhythm"), as the desk's "Short:" chip said. */
	short: string[];
	/** Who is away that day, with the reasons a worship leader may read (band.manage only). */
	away: string;
}

/** The band section of Times: its services and, for a worship leader, the rest of what the old desk did. */
export interface BandPart {
	services: BandDetail[];
	/** band.manage: change the words and notes, and turn the band on or off for a service. */
	edit: boolean;
	/** Worship team people not on the band yet, to put on a seat by picking (band.manage, coming dates). */
	addable: { key: string; label: string }[];
	/** The open seats of the needed services, for that pick. */
	open: { value: string; label: string }[];
}

export interface TimesPart {
	services: TimeService[];
	/** Only for `band.read`; empty otherwise. */
	rehearsals: TimeRehearsal[];
	callTimes: CallTimeRow[];
	/** The band's words, notes and switch (band.read; the form for band.manage). Absent when it has nothing to show. */
	band?: BandPart;
}

const CLOCK = /^(\d{1,2}):(\d{2})\s*([ap]m?)?$/i;

/**
 * A call time as typed or picked: "" clears it; "8:15", "8:15 am" or "8:15 pm" is stored as
 * "HH:MM" (24 hour). Anything else is refused (null), never guessed at.
 */
export function cleanCallTime(raw: string): string | null {
	const t = raw.trim();
	if (!t) return '';
	const m = CLOCK.exec(t);
	if (!m) return null;
	let h = Number(m[1]);
	const min = Number(m[2]);
	if (min > 59) return null;
	const ap = m[3]?.toLowerCase();
	if (ap) {
		if (h < 1 || h > 12) return null;
		h = (h % 12) + (ap.startsWith('p') ? 12 : 0);
	} else if (h > 23) return null;
	return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** "08:15" -> "8:15 am"; '' for nothing; anything that is not a clock time comes back as typed. */
export function callTimeWords(stored: string): string {
	const t = stored.trim();
	const c = t && /^\d{1,2}:\d{2}$/.test(t) ? cleanCallTime(t) : null;
	if (!c) return t;
	const h = Number(c.slice(0, 2));
	return `${h % 12 === 0 ? 12 : h % 12}:${c.slice(3)} ${h < 12 ? 'am' : 'pm'}`;
}

/** The value for a time field: only a clock time fits one. */
export const callTimeValue = (stored: string): string => {
	const t = stored.trim();
	return /^\d{1,2}:\d{2}$/.test(t) ? (cleanCallTime(t) ?? '') : '';
};
