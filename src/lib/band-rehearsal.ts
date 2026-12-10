// Band rehearsals, pure part (no D1, no clock): checking a rehearsal's words and saying it in one
// line. The tables and every write are src/lib/server/band-rehearsal.ts. Neutral words: an unanswered
// rehearsal is "Not yet", never red.

export interface Rehearsal {
	/** yyyy-MM-dd. */
	date: string;
	/** HH:MM, 24 hour, or '' when no time is set. */
	time: string;
	place: string;
	note: string;
}

export interface RehearsalInput {
	date: string;
	time: string;
	place: string;
	note: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** The checked rehearsal, or the field that is wrong. A blank date means "no rehearsal". */
export function cleanRehearsal(
	i: RehearsalInput
):
	{ ok: true; value: Rehearsal | null } | { ok: false; field: 'date' | 'time' | 'place' | 'note' } {
	const date = i.date.trim();
	if (!date) return { ok: true, value: null };
	if (!ISO.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)))
		return { ok: false, field: 'date' };
	const t = i.time.trim();
	const m = t ? TIME.exec(t) : null;
	if (t && !m) return { ok: false, field: 'time' };
	const place = i.place.trim();
	if (place.length > 120) return { ok: false, field: 'place' };
	const note = i.note.trim();
	if (note.length > 300) return { ok: false, field: 'note' };
	return {
		ok: true,
		value: { date, time: m ? `${m[1].padStart(2, '0')}:${m[2]}` : '', place, note }
	};
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Sat, Dec 12" for a yyyy-MM-dd date. */
export function dayWords(iso: string): string {
	const d = new Date(`${iso}T00:00:00Z`);
	return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "7:00 pm" for "19:00"; '' for no time. */
export function timeWords(hhmm: string): string {
	const m = TIME.exec(hhmm);
	if (!m) return '';
	const h = Number(m[1]);
	return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? 'am' : 'pm'}`;
}

/** One line: "Sat, Dec 12, 7:00 pm, the sanctuary". Never includes the note. */
export function rehearsalWords(r: Rehearsal): string {
	return [dayWords(r.date), timeWords(r.time), r.place].filter(Boolean).join(', ');
}

export interface RunItem {
	id: number;
	kind: 'song' | 'free';
	/** The setlist row a song item points at. */
	setlistId?: number;
	/** The song's title (read live from the setlist) or the free words. */
	title: string;
}

export const MAX_FREE_ITEM = 80;
export const cleanFreeItem = (v: string): string | null => {
	const t = v.trim().replace(/\s+/g, ' ');
	return t && t.length <= MAX_FREE_ITEM ? t : null;
};

export const REHEARSAL_ANSWERS = ['yes', 'no'] as const;
export type RehearsalAnswer = (typeof REHEARSAL_ANSWERS)[number];
