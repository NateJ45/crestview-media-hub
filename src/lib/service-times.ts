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

export interface TimesPart {
	services: TimeService[];
	/** Only for `band.read`; empty otherwise. */
	rehearsals: TimeRehearsal[];
	callTimes: CallTimeRow[];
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
