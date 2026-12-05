// Gear upkeep and the wishlist: words, shapes and checks shared by the server and the pages.
// Pure, no bindings. docs/REFERENCE.md "Gear, faults and panic cards". On purpose there is no price field
// and no serial number: a wish says what and why.

export const UPKEEP_UNITS = ['weeks', 'months'] as const;
export type UpkeepUnit = (typeof UPKEEP_UNITS)[number];

export const UPKEEP_LIMITS = {
	what: 80,
	room: 40,
	role: 40,
	howto: 400,
	everyWeeks: 52,
	everyMonths: 24,
	/** How soon counts as "Coming up". */
	soonDays: 14,
	/** Past this many days the word is "Overdue" (amber, never red); before it, "Due". */
	graceDays: 14,
	note: 200
};

export interface UpkeepJob {
	id: string;
	gearId: string;
	/** The item's name, or '' for a room-wide job (the server joins it). */
	gearName: string;
	room: string;
	what: string;
	everyN: number;
	everyUnit: UpkeepUnit;
	role: string;
	howto: string;
	/** A wiki slug, or ''. */
	guide: string;
	lastDone: string | null;
	lastDoneBy: string;
	nextDue: string;
}

export interface UpkeepInput {
	what: string;
	gearId: string;
	room: string;
	everyN: string | number;
	everyUnit: string;
	role: string;
	howto: string;
	guide: string;
	/** First due date for a job never done (yyyy-MM-dd); blank means today. */
	firstDue?: string;
}

export interface UpkeepClean {
	what: string;
	gearId: string;
	room: string;
	everyN: number;
	everyUnit: UpkeepUnit;
	role: string;
	howto: string;
	guide: string;
	firstDue: string;
}

export type UpkeepProblems = Partial<
	Record<'what' | 'where' | 'every' | 'role' | 'howto' | 'guide' | 'firstDue', string>
>;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const GEAR_ID = /^[23456789abcdefghjkmnpqrstuvwxyz]{6}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const tidy = (s: unknown, max: number) =>
	String(s ?? '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, max);

export function cleanUpkeepInput(
	i: UpkeepInput,
	today: string
): { ok: true; value: UpkeepClean } | { ok: false; problems: UpkeepProblems } {
	const problems: UpkeepProblems = {};
	const what = tidy(i.what, UPKEEP_LIMITS.what);
	if (!what) problems.what = 'Say what needs doing.';
	const gearId = String(i.gearId ?? '').trim();
	const room = tidy(i.room, UPKEEP_LIMITS.room);
	if (gearId && !GEAR_ID.test(gearId)) problems.where = 'Pick an item from the list.';
	else if (!gearId && !room) problems.where = 'Pick an item or a room.';
	const unit = UPKEEP_UNITS.find((u) => u === i.everyUnit);
	const n = Number(i.everyN);
	if (!unit || !Number.isInteger(n) || n < 1) problems.every = 'Say how often, in weeks or months.';
	else if (n > (unit === 'weeks' ? UPKEEP_LIMITS.everyWeeks : UPKEEP_LIMITS.everyMonths))
		problems.every = 'That is longer than a schedule can hold. Use a shorter gap.';
	const role = tidy(i.role, UPKEEP_LIMITS.role);
	const howto = String(i.howto ?? '')
		.replace(/\r\n?/g, '\n')
		.trim();
	if (howto.length > UPKEEP_LIMITS.howto || CONTROL.test(howto))
		problems.howto = `Keep the how-to under ${UPKEEP_LIMITS.howto} characters.`;
	const guide = String(i.guide ?? '').trim();
	if (guide && !SLUG_RE.test(guide)) problems.guide = 'Pick a guide from the list.';
	const firstDue = String(i.firstDue ?? '').trim() || today;
	if (!DATE_RE.test(firstDue) || Number.isNaN(Date.parse(`${firstDue}T00:00:00Z`)))
		problems.firstDue = 'Use a date like 2027-01-15.';
	if (Object.keys(problems).length) return { ok: false, problems };
	return {
		ok: true,
		value: {
			what,
			gearId,
			room: gearId ? '' : room,
			everyN: n,
			everyUnit: unit!,
			role,
			howto,
			guide,
			firstDue
		}
	};
}

/** `from` plus n weeks or months (month ends clamp: Jan 31 plus one month is Feb 28). */
export function rollDate(from: string, n: number, unit: UpkeepUnit): string {
	const d = new Date(`${from}T00:00:00Z`);
	if (unit === 'weeks') {
		d.setUTCDate(d.getUTCDate() + n * 7);
		return d.toISOString().slice(0, 10);
	}
	const day = d.getUTCDate();
	d.setUTCDate(1);
	d.setUTCMonth(d.getUTCMonth() + n);
	const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
	d.setUTCDate(Math.min(day, last));
	return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
	return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export type UpkeepState = 'later' | 'soon' | 'due' | 'overdue';

/** Where a job stands today. Neutral except `overdue`, which is amber words, never red. */
export function upkeepState(nextDue: string, today: string): UpkeepState {
	const days = daysBetween(today, nextDue);
	if (days > UPKEEP_LIMITS.soonDays) return 'later';
	if (days > 0) return 'soon';
	if (-days > UPKEEP_LIMITS.graceDays) return 'overdue';
	return 'due';
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function gap(days: number): string {
	if (days >= 14) return plural(Math.round(days / 7), 'week');
	return plural(days, 'day');
}

/** "Due today", "Due in 5 days", "Due 3 days ago", "Overdue by 3 weeks". */
export function upkeepWords(nextDue: string, today: string): string {
	const days = daysBetween(today, nextDue);
	if (days === 0) return 'Due today';
	if (days > 0) return `Due in ${gap(days)}`;
	const s = upkeepState(nextDue, today);
	return s === 'overdue' ? `Overdue by ${gap(-days)}` : `Due ${gap(-days)} ago`;
}

export const everyWords = (n: number, unit: UpkeepUnit): string =>
	n === 1 ? (unit === 'weeks' ? 'Every week' : 'Every month') : `Every ${n} ${unit}`;

/** Jobs that are due now or overdue, soonest first (the quiet items on Needs you and pre-flight). */
export function dueNow<T extends { nextDue: string }>(jobs: T[], today: string): T[] {
	return jobs
		.filter((j) => daysBetween(today, j.nextDue) <= 0)
		.sort((a, b) => a.nextDue.localeCompare(b.nextDue));
}

export const upkeepHref = '/my/gear/upkeep';

// ---- Wishlist ------------------------------------------------------------------------------

export const WISH_PRIORITIES = ['now', 'soon', 'someday'] as const;
export type WishPriority = (typeof WISH_PRIORITIES)[number];
export const WISH_PRIORITY_WORDS: Record<WishPriority, string> = {
	now: 'Now',
	soon: 'Soon',
	someday: 'Someday'
};

export const WISH_STATUSES = ['idea', 'asked', 'got', 'notnow'] as const;
export type WishStatus = (typeof WISH_STATUSES)[number];
export const WISH_STATUS_WORDS: Record<WishStatus, string> = {
	idea: 'Idea',
	asked: 'Asked for',
	got: 'Got it',
	notnow: 'Not now'
};

export const WISH_LIMITS = { name: 60, why: 300, link: 300, perDay: 5 };

export interface Wish {
	id: string;
	name: string;
	why: string;
	priority: WishPriority;
	link: string;
	status: WishStatus;
	/** A count only, never who. */
	votes: number;
	/** The reader's own vote: the only vote anyone sees named. */
	mine: boolean;
	/** The first name of the person who suggested it ('' when unknown). */
	from: string;
	createdAt: string;
}

export interface WishInput {
	name: string;
	why: string;
	priority: string;
	link: string;
}
export type WishProblems = Partial<Record<'name' | 'why' | 'priority' | 'link', string>>;

export function cleanWishInput(
	i: WishInput
):
	| { ok: true; value: { name: string; why: string; priority: WishPriority; link: string } }
	| { ok: false; problems: WishProblems } {
	const problems: WishProblems = {};
	const name = tidy(i.name, WISH_LIMITS.name);
	if (!name) problems.name = 'Say what you would like.';
	const why = String(i.why ?? '')
		.replace(/\r\n?/g, '\n')
		.trim();
	if (why.length > WISH_LIMITS.why || CONTROL.test(why))
		problems.why = `Keep it under ${WISH_LIMITS.why} characters.`;
	const priority = WISH_PRIORITIES.find((p) => p === i.priority);
	if (!priority) problems.priority = 'Pick now, soon or someday.';
	const link = String(i.link ?? '').trim();
	if (link) {
		let okLink = link.length <= WISH_LIMITS.link && !CONTROL.test(link) && !/\s/.test(link);
		if (okLink) {
			try {
				const u = new URL(link);
				okLink = u.protocol === 'https:' || u.protocol === 'http:';
			} catch {
				okLink = false;
			}
		}
		if (!okLink) problems.link = 'Use a full web address starting with https://.';
	}
	if (Object.keys(problems).length) return { ok: false, problems };
	return { ok: true, value: { name, why, priority: priority!, link } };
}

/** Open wishes first by priority then votes; finished ones sink. */
export function sortWishes(ws: Wish[]): Wish[] {
	const done = (w: Wish) => (w.status === 'got' || w.status === 'notnow' ? 1 : 0);
	return [...ws].sort(
		(a, b) =>
			done(a) - done(b) ||
			WISH_PRIORITIES.indexOf(a.priority) - WISH_PRIORITIES.indexOf(b.priority) ||
			b.votes - a.votes ||
			b.createdAt.localeCompare(a.createdAt)
	);
}
