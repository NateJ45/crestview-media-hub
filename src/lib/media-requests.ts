// Media requests, the pure parts shared by the server module, the pages and the tests: kinds,
// stages, words, form checking and the calm "due" wording. No bindings. Server side (D1, R2):
// src/lib/server/media-requests.ts. docs/REFERENCE.md "Media requests".

export type RequestKind = 'graphic' | 'slide' | 'video' | 'photos' | 'av';
export type RequestStage = 'new' | 'accepted' | 'doing' | 'delivered' | 'declined';

export const REQUEST_KINDS: readonly RequestKind[] = ['graphic', 'slide', 'video', 'photos', 'av'];
export const REQUEST_STAGES: readonly RequestStage[] = [
	'new',
	'accepted',
	'doing',
	'delivered',
	'declined'
];

export const KIND_WORDS: Record<RequestKind, string> = {
	graphic: 'Graphic',
	slide: 'Announcement slide',
	video: 'Video',
	photos: 'Photos of an event',
	av: 'AV for an event'
};

/** What to say under each kind in the form, so people know what to write. */
/** One word for a board card's chip, where the full words would not fit a narrow column. */
export const KIND_SHORT: Record<RequestKind, string> = {
	graphic: 'Graphic',
	slide: 'Slide',
	video: 'Video',
	photos: 'Photos',
	av: 'AV'
};

export const KIND_HINTS: Record<RequestKind, string> = {
	graphic: 'A poster, a flyer, a social picture.',
	slide: 'A slide for the Sunday announcements.',
	video: 'A recording, a short film or an edit.',
	photos: 'Someone with a camera at your event.',
	av: 'Sound, screens or a stream: a wedding, a funeral, a youth night.'
};

export const STAGE_WORDS: Record<RequestStage, string> = {
	new: 'New',
	accepted: 'Accepted',
	doing: 'In progress',
	delivered: 'Delivered',
	declined: 'Not this time'
};

/** What the person who asked is told about each stage. */
export const STAGE_REQUESTER_WORDS: Record<RequestStage, string> = {
	new: 'Sent. A leader will look at it.',
	accepted: 'A leader has said yes. Work starts soon.',
	doing: 'Someone is working on it now.',
	delivered: 'Done. See the note for where to find it.',
	declined: 'A leader could not take this one on.'
};

/** The same stages, said to the person a leader gave the request to ("Given to me"). */
export const STAGE_GIVEN_WORDS: Record<RequestStage, string> = {
	new: 'A leader gave you this. Tell them if you cannot do it.',
	accepted: 'Yours to do. A leader moves it along as you go.',
	doing: 'You are working on it.',
	delivered: 'Done and handed over. Thank you.',
	declined: 'A leader stopped this one. Nothing more to do.'
};

export const MAX_FILES = 3;
export const FILE_BYTES = 3_000_000;
export const LIMITS = { title: 120, details: 2000, room: 80, answer: 600 } as const;

export interface RequestFile {
	id: string;
	name: string;
	mime: string;
	bytes: number;
}

export interface MediaRequest {
	id: string;
	kind: RequestKind;
	title: string;
	details: string;
	due: string | null;
	eventDate: string | null;
	eventTime: string | null;
	room: string;
	requesterKey: string;
	requesterName: string;
	stage: RequestStage;
	assignee: string | null;
	answer: string;
	eventId: string | null;
	shootId: string | null;
	stageChangedBy: string | null;
	stageChangedAt: string | null;
	createdAt: string;
	updatedAt: string;
	archivedAt: string | null;
	files: RequestFile[];
}

export type RequestProblem =
	| 'kind'
	| 'title'
	| 'title-long'
	| 'details-long'
	| 'due'
	| 'event-date'
	| 'event-needed'
	| 'event-time'
	| 'room-long';

export const REQUEST_PROBLEM_WORDS: Record<RequestProblem, string> = {
	kind: 'Pick what kind of help you need.',
	title: 'Give the request a short title.',
	'title-long': `Keep the title under ${LIMITS.title} characters.`,
	'details-long': `Keep the details under ${LIMITS.details} characters.`,
	due: 'Pick a day it is needed by, or leave it empty.',
	'event-date': 'Pick the day of the event, or leave it empty.',
	'event-needed': 'Photos and AV are for an event: add its day.',
	'event-time': 'Write the time like 18:30, or leave it empty.',
	'room-long': `Keep the room under ${LIMITS.room} characters.`
};

export interface RequestInput {
	kind: RequestKind;
	title: string;
	details: string;
	due: string | null;
	eventDate: string | null;
	eventTime: string | null;
	room: string;
}

const flat = (v: unknown) =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.trim();
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
function validDate(s: string): boolean {
	if (!DATE.test(s)) return false;
	const d = new Date(`${s}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function cleanRequestInput(
	raw: Record<string, unknown>
): { ok: true; input: RequestInput } | { ok: false; problem: RequestProblem } {
	const kind = String(raw.kind ?? '');
	if (!REQUEST_KINDS.includes(kind as RequestKind)) return { ok: false, problem: 'kind' };
	const title = flat(raw.title);
	if (!title) return { ok: false, problem: 'title' };
	if (title.length > LIMITS.title) return { ok: false, problem: 'title-long' };
	const details = String(raw.details ?? '')
		.replace(/\r\n/g, '\n')
		.trim();
	if (details.length > LIMITS.details) return { ok: false, problem: 'details-long' };
	const due = String(raw.due ?? '').trim();
	if (due && !validDate(due)) return { ok: false, problem: 'due' };
	const eventDate = String(raw.eventDate ?? '').trim();
	if (eventDate && !validDate(eventDate)) return { ok: false, problem: 'event-date' };
	if ((kind === 'photos' || kind === 'av') && !eventDate)
		return { ok: false, problem: 'event-needed' };
	const eventTime = String(raw.eventTime ?? '').trim();
	if (eventTime && !TIME.test(eventTime)) return { ok: false, problem: 'event-time' };
	const room = flat(raw.room);
	if (room.length > LIMITS.room) return { ok: false, problem: 'room-long' };
	return {
		ok: true,
		input: {
			kind: kind as RequestKind,
			title,
			details,
			due: due || null,
			eventDate: eventDate || null,
			eventTime: eventTime || null,
			room
		}
	};
}

/** Whole days from `today` to `date` (negative once it has passed). */
export function daysUntil(date: string, today: string): number {
	return Math.round(
		(Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000
	);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayWords = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;

export type DueState = 'none' | 'later' | 'soon' | 'today' | 'passed';

/** Calm due wording, never a countdown line. Delivered and declined show none. */
export function dueWords(
	r: Pick<MediaRequest, 'due' | 'stage'>,
	today: string
): { state: DueState; words: string } {
	if (!r.due || r.stage === 'delivered' || r.stage === 'declined')
		return { state: 'none', words: '' };
	const n = daysUntil(r.due, today);
	if (n < 0) return { state: 'passed', words: `Was wanted by ${dayWords(r.due)}` };
	if (n === 0) return { state: 'today', words: 'Wanted today' };
	if (n === 1) return { state: 'soon', words: 'Wanted tomorrow' };
	if (n <= 3) return { state: 'soon', words: `Wanted in ${n} days` };
	return { state: 'later', words: `Wanted by ${dayWords(r.due)}` };
}

/** The event line: "12 Dec, 18:30, Fellowship hall". */
export function eventWords(r: Pick<MediaRequest, 'eventDate' | 'eventTime' | 'room'>): string {
	return [r.eventDate ? dayWords(r.eventDate) : '', r.eventTime ?? '', r.room]
		.filter(Boolean)
		.join(', ');
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/** Only an AV-for-an-event request makes a draft event; only photos make a shoot. */
export const canMakeEvent = (r: Pick<MediaRequest, 'kind' | 'eventId' | 'eventDate' | 'stage'>) =>
	r.kind === 'av' && !r.eventId && !!r.eventDate && r.stage !== 'declined';
export const canMakeShoot = (r: Pick<MediaRequest, 'kind' | 'shootId' | 'eventDate' | 'stage'>) =>
	r.kind === 'photos' && !r.shootId && !!r.eventDate && r.stage !== 'declined';

/**
 * The sheet's one-step button ("Accept it", "Start work", "Mark delivered"). When the person or
 * the note in the same sheet was changed, the step saves them too (the sheet's own Save action),
 * so nothing typed is dropped; otherwise it is a plain move. Pure, so the choice is tested.
 */
export function stepFields(
	card: { id: string; answer: string; assigneeKey: string },
	picked: { assignee: string; answer: string },
	to: RequestStage
): { action: '?/move' | '?/update'; fields: Record<string, string> } {
	const changed =
		picked.assignee !== card.assigneeKey || picked.answer.trim() !== card.answer.trim();
	return changed
		? {
				action: '?/update',
				fields: { id: card.id, stage: to, assignee: picked.assignee, answer: picked.answer }
			}
		: { action: '?/move', fields: { id: card.id, stage: to } };
}
