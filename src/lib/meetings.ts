// Team meetings and rehearsals: `documents` rows of kind `meeting` (title, a short note in the
// shared editor, and date, times, place and audience in meta). Pure parts shared by the
// server and the pages. docs/REFERENCE.md "Notifications".
import { isAudience, type Audience } from '#lib/announcements.js';
import type { Meta } from '#lib/server/documents.js';

export const MEETING_KIND = 'meeting';
export const PLACE_MAX = 80;

/** The editor's toolbar for the short note. */
export const MEETING_BLOCKS = ['bold', 'italic', 'link', 'bullets', 'undo', 'redo'] as const;

export interface MeetingMeta {
	/** yyyy-MM-dd */
	date: string;
	/** HH:MM, 24 hour (what <input type="time"> gives). */
	start: string;
	end: string;
	place: string;
	audience: Audience;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function readMeetingMeta(meta: Meta | null | undefined): MeetingMeta {
	const m = (meta ?? {}) as Record<string, unknown>;
	const s = (k: string) => (typeof m[k] === 'string' ? (m[k] as string) : '');
	return {
		date: DAY.test(s('date')) ? s('date') : '',
		start: TIME.test(s('start')) ? s('start') : '',
		end: TIME.test(s('end')) ? s('end') : '',
		place: s('place').slice(0, PLACE_MAX),
		audience: isAudience(m.audience) ? m.audience : 'all'
	};
}

export type MeetingField = 'title' | 'date' | 'start' | 'end' | 'place' | 'audience';

export interface MeetingInput {
	title: string;
	body: string;
	date: string;
	start: string;
	end: string;
	place: string;
	audience: string;
}

/** Words for the editor when the input cannot be saved, or null when it is fine. */
export function checkMeeting(v: MeetingInput): { field: MeetingField; message: string } | null {
	if (!v.title.trim()) return { field: 'title', message: 'Give it a short title.' };
	if (v.title.trim().length > 120)
		return { field: 'title', message: 'Keep the title under 120 letters.' };
	if (!DAY.test(v.date) || Number.isNaN(Date.parse(`${v.date}T12:00:00Z`)))
		return { field: 'date', message: 'Pick the day.' };
	if (!TIME.test(v.start)) return { field: 'start', message: 'Pick a start time.' };
	if (!TIME.test(v.end)) return { field: 'end', message: 'Pick an end time.' };
	if (v.end <= v.start) return { field: 'end', message: 'The end has to be after the start.' };
	if (v.place.length > PLACE_MAX)
		return { field: 'place', message: `Keep the place under ${PLACE_MAX} letters.` };
	if (!isAudience(v.audience)) return { field: 'audience', message: 'Choose who it is for.' };
	return null;
}

export const meetingMeta = (v: MeetingInput) => ({
	date: v.date,
	start: v.start,
	end: v.end,
	place: v.place.trim(),
	audience: v.audience
});

/** "18:30" to "6:30 pm" (the 24-hour value <input type="time"> gives). */
export function clockWords(t: string): string {
	const [h, m] = t.split(':').map(Number);
	if (Number.isNaN(h)) return t;
	return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export const timeRange = (m: Pick<MeetingMeta, 'start' | 'end'>) =>
	`${clockWords(m.start)} to ${clockWords(m.end)}`;

/** The note without its Markdown marks, for one-line places and calendar files. */
export const plainNote = (md: string) =>
	md
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^[\s>*+-]+/gm, '')
		.replace(/[*_`#]/g, '')
		.replace(/\s*\n\s*/g, ' ')
		.trim();

export type RsvpAnswer = 'yes' | 'no';
export const isAnswer = (v: unknown): v is RsvpAnswer => v === 'yes' || v === 'no';
/** What an answer reads as. No answer is "Not yet": calm, never red. */
export const answerWords = (a: RsvpAnswer | null) =>
	a === 'yes' ? "You'll be there" : a === 'no' ? "You can't make it" : 'Not answered yet';
