// Shoot reminders (docs/SHOOT-DAY-PLAN.md part 7, docs/REFERENCE.md "Shoot board"): a short run of
// notes for each person holding a live claim, from "a few days out" to "back up your cards" and
// "bring the kit back". Pure: the steps, when each is due on the church clock, the window in which
// it may still be sent (a claim made late skips the steps already past), the words and their
// tokens. The server side (D1, the pull, For you) is src/lib/server/shoot-reminders.ts.
//
// Words are a `documents` list (kind `shoot-reminder`, one item per step, edited under Content
// with `shoots.manage`) over the code defaults below. Only the shoot's title, time and place and
// the person's own times go into them: never anyone else's name. A passed date is never "late".
import {
	assignIds,
	validateItems,
	type ListField,
	type ListItem,
	type ListProblems
} from '#lib/components/content/list-editor.js';
import { churchTimeToUtc } from './service-status.js';
import { shortDay } from './search/dates.js';
import { addDays, clockWords, timeWords, type Shoot, type ShootClaim } from './shoots.js';

export const SHOOT_REMINDER_KIND = 'shoot-reminder';
export const SHOOT_REMINDER_SLUG = 'shoot-reminders';
export const SHOOT_REMINDER_TITLE = 'Shoot reminders';
export const REMINDER_LIMITS = { title: 100, body: 400 };

export const REMINDER_STEPS = ['soon', 'prep', 'go', 'backup', 'upload', 'kit'] as const;
export type ReminderStep = (typeof REMINDER_STEPS)[number];
export const isReminderStep = (v: unknown): v is ReminderStep =>
	(REMINDER_STEPS as readonly unknown[]).includes(v);

export const STEP_LABELS: Record<ReminderStep, string> = {
	soon: 'A few days out (3 days before, 6pm)',
	prep: 'How to prepare (the day before, 5pm)',
	go: 'Time to go (90 minutes before the start)',
	backup: 'Back up your cards (an hour after the end)',
	upload: 'Pictures due tomorrow (6pm the day before the upload date)',
	kit: 'Bring the kit back (the day after, 10am)'
};

const HOUR = 3_600_000;
const MIN = 60_000;

/** How long after its moment a step may still be sent, so a late claim skips steps already past. */
const WINDOW_MS: Record<ReminderStep, number> = {
	soon: 12 * HOUR,
	prep: 12 * HOUR,
	go: 90 * MIN,
	backup: 12 * HOUR,
	upload: 12 * HOUR,
	kit: 12 * HOUR
};

export interface StepTiming {
	step: ReminderStep;
	at: Date;
	until: Date;
}

type Times = Pick<Shoot, 'date' | 'start' | 'endTime' | 'uploadBy'>;

const minutes = (t: string) => {
	const [h, m] = t.split(':').map(Number);
	return h * 60 + m;
};
const clock = (mins: number) =>
	`${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/**
 * Each step's moment and window, on the church clock (daylight saving comes from the time zone
 * database, never from a date in code). `upload` exists only when the shoot has an upload date.
 * `kit` is always listed: whether the person still holds kit is for the server to say.
 */
export function stepTimings(s: Times): StepTiming[] {
	const out: StepTiming[] = [];
	const add = (step: ReminderStep, at: Date | null) => {
		if (at) out.push({ step, at, until: new Date(at.getTime() + WINDOW_MS[step]) });
	};
	add('soon', churchTimeToUtc(addDays(s.date, -3), '18:00'));
	add('prep', churchTimeToUtc(addDays(s.date, -1), '17:00'));
	const start = churchTimeToUtc(s.date, s.start);
	add('go', start && new Date(start.getTime() - 90 * MIN));
	// No end time: three hours after the start stands in for it.
	const endAt = s.endTime ? churchTimeToUtc(s.date, s.endTime) : null;
	const end = endAt ?? (start ? new Date(start.getTime() + 3 * HOUR) : null);
	add('backup', end && new Date(end.getTime() + HOUR));
	if (s.uploadBy) add('upload', churchTimeToUtc(addDays(s.uploadBy, -1), '18:00'));
	add('kit', churchTimeToUtc(addDays(s.date, 1), '10:00'));
	return out;
}

/** Whether this step is inside its window at `now` (its moment has come and its window has not closed). */
export const stepDue = (t: StepTiming, now: Date) =>
	now.getTime() >= t.at.getTime() && now.getTime() <= t.until.getTime();

/**
 * The steps a person's claim is owed right now. `holdsKit`: they hold an open Kit bag loan for
 * the shoot. `upload` goes only while their claim is not marked uploaded.
 */
export function dueSteps(
	s: Times,
	claim: Pick<ShootClaim, 'uploadedAt'>,
	holdsKit: boolean,
	now: Date
): ReminderStep[] {
	return stepTimings(s)
		.filter((t) => stepDue(t, now))
		.map((t) => t.step)
		.filter((step) => (step === 'upload' ? !claim.uploadedAt : step === 'kit' ? holdsKit : true));
}

// ---------- words ----------

export interface ReminderWords {
	title: string;
	body: string;
}
export type ReminderWordSet = Record<ReminderStep, ReminderWords>;

export function defaultReminderWords(): ReminderWordSet {
	return {
		soon: {
			title: '{title} is coming up',
			body: '{time}, at {place}. Book the church camera on Kit bag if you need it, and read the tricky bits on your field card.'
		},
		prep: {
			title: 'Getting ready for {title}',
			body: 'Charge your batteries, empty or format your cards, pack a spare battery, read the shot list and check where you will stand and shoot. Tick Before you go on your field card.'
		},
		go: {
			title: '{title} starts soon',
			body: 'Arrive by {arriveBy}, at {place}. Your shot list is on your home screen.'
		},
		backup: {
			title: 'Back up your cards tonight',
			body: 'Copy {title} to a second place before you clear your cards.'
		},
		upload: {
			title: 'Pictures from {title} are due tomorrow',
			body: '{uploadBy}. Add yours to the album, then mark them uploaded.'
		},
		kit: {
			title: 'Bring the kit back when you can',
			body: 'You still have kit out for {title}.'
		}
	};
}

export interface ReminderFacts {
	title: string;
	/** A date in words with the time: "Sat, Dec 20, 9:30 AM to 11:00 AM". */
	time: string;
	place: string;
	/** The start minus 15 minutes: "9:15 AM". */
	arriveBy: string;
	/** "Sat, Dec 27" or '' (no upload date). */
	uploadBy: string;
}

/** The shoot's own facts and nothing else: the one place a token's value is decided. */
export function reminderFacts(
	s: Pick<Shoot, 'title' | 'place' | 'date' | 'start' | 'endTime' | 'uploadBy'>
): ReminderFacts {
	return {
		title: s.title,
		time: `${shortDay(s.date)}, ${timeWords(s)}`,
		place: s.place || 'the church',
		arriveBy: clockWords(clock(Math.max(0, minutes(s.start) - 15))),
		uploadBy: s.uploadBy ? `Due ${shortDay(s.uploadBy)}` : 'Due soon'
	};
}

/** Fills the {tokens}; an unknown token is left as written. */
export function fillWords(text: string, facts: ReminderFacts): string {
	return text.replace(
		/\{(title|time|place|arriveBy|uploadBy)\}/g,
		(_, k: keyof ReminderFacts) => facts[k]
	);
}

/** Where a step's note opens. The prep note goes to the person's field card for this shoot. */
export function reminderHref(step: ReminderStep, shootId: string, job: string): string {
	switch (step) {
		case 'prep':
			return `/my/shoots/card/${encodeURIComponent(job)}?shoot=${encodeURIComponent(shootId)}`;
		case 'go':
			return '/my';
		case 'kit':
			return '/my/kit';
		default:
			return '/my/shoots';
	}
}

// ---------- the editable list ----------

export type ReminderItem = ListItem & { title?: string; body?: string };

export const SHOOT_REMINDER_FIELDS: ListField[] = [
	{
		key: 'title',
		label: 'Heading',
		hint: 'Short. Tokens: {title} {time} {place} {arriveBy} {uploadBy}.',
		type: 'text',
		required: true,
		max: REMINDER_LIMITS.title
	},
	{
		key: 'body',
		label: 'Words',
		hint: "What to do. Practical tips can change with the season. Never put a person's name in.",
		type: 'textarea',
		required: true,
		max: REMINDER_LIMITS.body
	}
];

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** The built-in list as the editor takes it: one item per step, its id the step's key. */
export function defaultReminderItems(): ReminderItem[] {
	const d = defaultReminderWords();
	return REMINDER_STEPS.map((step) => ({ id: step, title: d[step].title, body: d[step].body }));
}

/** Keeps the known fields, trims, and only one item per step: the editor cannot invent a step. */
export function cleanReminderItems(raw: unknown): ReminderItem[] {
	if (!Array.isArray(raw)) return [];
	const seen = new Set<string>();
	const cleaned = raw
		.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
		.slice(0, 40)
		.map((r) => {
			const it: ReminderItem = { id: str(r.id), title: str(r.title), body: str(r.body) };
			if (r.archived === true) it.archived = true;
			return it;
		});
	return assignIds(cleaned).map((it) => {
		if (!seen.has(it.id)) return (seen.add(it.id), it);
		const id = `extra-${seen.size + 1}-${Math.random().toString(36).slice(2, 8)}`;
		seen.add(id);
		return { ...it, id };
	});
}

export type ReminderCheck =
	{ ok: true; items: ReminderItem[] } | { ok: false; problems: ListProblems; message: string };

export function validateReminderItems(raw: unknown): ReminderCheck {
	if (!Array.isArray(raw))
		return { ok: false, problems: {}, message: 'The list did not arrive. Try again.' };
	const items = cleanReminderItems(raw);
	const problems = validateItems(items, SHOOT_REMINDER_FIELDS);
	return Object.keys(problems).length
		? {
				ok: false,
				problems,
				message: 'Some of these need another look. The problems are beside the fields.'
			}
		: { ok: true, items };
}

/** A stored list, or null when it is missing or not valid. */
export function readReminderItems(meta: unknown): ReminderItem[] | null {
	const raw = (meta as { items?: unknown } | null)?.items;
	if (!Array.isArray(raw)) return null;
	const checked = validateReminderItems(raw);
	return checked.ok ? checked.items : null;
}

/**
 * The words readers get: a step's live item over the built-in words. A step with no item, an
 * archived item or empty words falls back, and an item that is not a step is ignored.
 */
export function resolveReminderWords(meta: unknown): ReminderWordSet {
	const words = defaultReminderWords();
	const items = meta === undefined ? null : readReminderItems(meta);
	for (const it of items ?? []) {
		if (it.archived || !isReminderStep(it.id)) continue;
		const title = str(it.title);
		const body = str(it.body);
		if (title && body) words[it.id] = { title, body };
	}
	return words;
}

/** The note for one step, tokens filled, clipped for a phone. */
export function reminderText(
	step: ReminderStep,
	words: ReminderWordSet,
	facts: ReminderFacts
): ReminderWords {
	const w = words[step];
	return {
		title: fillWords(w.title, facts).slice(0, 120),
		body: fillWords(w.body, facts).slice(0, 400)
	};
}

// ---------- leaders: a shoot short of people ----------

/** How far ahead "still needs" looks. */
export const SHORT_DAYS = 3;

/** "Christmas Eve still needs 1 person" and its detail. */
export function shortHandedWords(title: string, open: number): { title: string; detail: string } {
	return {
		title: `${title} still needs ${open} ${open === 1 ? 'person' : 'people'}`,
		detail: 'It is within three days and has open spots. See who has a spot on the shoot board.'
	};
}
