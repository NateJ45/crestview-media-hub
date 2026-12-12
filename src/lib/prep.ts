// Sunday content prep (docs/REFERENCE.md "Sunday prep", DESIGN.md "Sunday prep"): the sermon series
// calendar, what we need for a Sunday, and the announcement loop. Pure rules, no bindings.
// Hub only: nothing here is emailed or pushed, and preachers are first names, never contacts.
import { churchTimeToUtc } from './service-status.js';

// ---- words -------------------------------------------------------------------------------

export type ArtStatus = 'not-started' | 'in-progress' | 'done';
export const ART_STATUSES: { key: ArtStatus; label: string }[] = [
	{ key: 'not-started', label: 'Not started' },
	{ key: 'in-progress', label: 'In progress' },
	{ key: 'done', label: 'Done' }
];

export type NeedStatus = 'waiting' | 'in' | 'not-needed';
export const NEED_STATUSES: { key: NeedStatus; label: string }[] = [
	{ key: 'waiting', label: 'Waiting' },
	{ key: 'in', label: 'In' },
	{ key: 'not-needed', label: 'Not needed' }
];

/** The usual list, added in one tap and then edited like any other row. */
export const USUAL_NEEDS: { what: string; from: string }[] = [
	{ what: 'Slides', from: 'Preacher' },
	{ what: 'Scripture reading', from: 'Preacher' },
	{ what: 'Video or clip', from: '' },
	{ what: 'Announcements', from: 'Office' }
];

export type SlideKind = 'slide' | 'countdown';
export const SLIDE_KINDS: { key: SlideKind; label: string }[] = [
	{ key: 'slide', label: 'Announcement' },
	{ key: 'countdown', label: 'Countdown' }
];

export const PREP_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

// ---- dates -------------------------------------------------------------------------------

const isDate = (s: string) =>
	/^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export const isIsoDate = isDate;

export function addDaysIso(iso: string, n: number): string {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

/** Days from `a` to `b` (both yyyy-MM-dd). */
export function daysBetween(a: string, b: string): number {
	return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** The Sunday on or after a date. */
export function sundayOnOrAfter(iso: string): string {
	const dow = new Date(`${iso}T00:00:00Z`).getUTCDay();
	return addDaysIso(iso, (7 - dow) % 7);
}

/** The default due time for a Sunday: the Thursday before, at five in the evening. */
export function defaultDue(sunday: string): string {
	return `${addDaysIso(sunday, -3)}T17:00`;
}

/** The UTC moment a due time ("2026-12-10T17:00", church clock) falls on, or null. */
export function dueMoment(due: string): Date | null {
	const [d, t] = due.split('T');
	return churchTimeToUtc(d ?? '', t ?? '');
}

// ---- cleaning ----------------------------------------------------------------------------

const clip = (v: unknown, max: number) =>
	String(v ?? '')
		.replace(/[\u0000-\u001f\u007f]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, max);

export type PrepProblem =
	| 'title'
	| 'dates'
	| 'order'
	| 'preachers'
	| 'art-due'
	| 'art'
	| 'what'
	| 'sunday'
	| 'due'
	| 'who'
	| 'media'
	| 'people'
	| 'missing';

export const PREP_PROBLEM_WORDS: Record<PrepProblem, string> = {
	title: 'Give it a short title.',
	dates: 'Pick real first and last Sundays.',
	order: 'The last Sunday needs to be on or after the first.',
	preachers: 'Use first names only, a few at most, with no emails or numbers.',
	'art-due': 'That art due date is not a real date.',
	art: 'Pick one of the art statuses.',
	what: 'Say what you need, in a few words.',
	sunday: 'Pick a real Sunday.',
	due: 'Pick a real due day and time.',
	who: 'Say who it is from by role or first name, with no emails or numbers.',
	media: 'That picture or clip is not in the library, or it is held back.',
	people:
		'This picture is not ready to show: it needs a release on file, or tick that nobody is in it.',
	missing: 'That is not in the list any more.'
};

/** A first-name list: at most four, letters only, no contact details. */
export function cleanPreachers(raw: unknown): string | null {
	const parts = String(raw ?? '')
		.split(/[,&]|\band\b/i)
		.map((p) => clip(p, 24))
		.filter(Boolean);
	if (parts.length > 4) return null;
	if (parts.some((p) => !/^[\p{L}][\p{L} '’.-]*$/u.test(p))) return null;
	return parts.join(', ');
}

/** A role or a first name: a short label that is not an email or a number. */
export function cleanWho(raw: unknown): string | null {
	const s = clip(raw, 40);
	if (/[@\d]/.test(s)) return null;
	return s;
}

export interface SeriesInput {
	title: string;
	firstSunday: string;
	lastSunday: string;
	preachers: string;
	artDue: string;
	artStatus: ArtStatus;
	artMedia: string;
	artNoPeople: boolean;
}

export type Cleaned<T> = { ok: true; value: T } | { ok: false; problem: PrepProblem };

export function cleanSeriesInput(raw: Record<string, unknown>): Cleaned<SeriesInput> {
	const title = clip(raw.title, 80);
	if (!title) return { ok: false, problem: 'title' };
	const firstSunday = String(raw.firstSunday ?? '');
	const lastSunday = String(raw.lastSunday ?? '');
	if (!isDate(firstSunday) || !isDate(lastSunday)) return { ok: false, problem: 'dates' };
	if (lastSunday < firstSunday) return { ok: false, problem: 'order' };
	const preachers = cleanPreachers(raw.preachers);
	if (preachers === null) return { ok: false, problem: 'preachers' };
	const artDue = String(raw.artDue ?? '');
	if (artDue && !isDate(artDue)) return { ok: false, problem: 'art-due' };
	const artStatus = String(raw.artStatus ?? 'not-started') as ArtStatus;
	if (!ART_STATUSES.some((s) => s.key === artStatus)) return { ok: false, problem: 'art' };
	return {
		ok: true,
		value: {
			title,
			firstSunday,
			lastSunday,
			preachers,
			artDue,
			artStatus,
			artMedia: mediaIdOf(raw.artMedia),
			artNoPeople: raw.artNoPeople === 'on' || raw.artNoPeople === true
		}
	};
}

/** "media:<id>" or a bare id, down to the bare id ('' when none or not an id). */
export function mediaIdOf(raw: unknown): string {
	const s = String(raw ?? '')
		.trim()
		.replace(/^media:/, '');
	return PREP_ID_RE.test(s) ? s : '';
}

export interface NeedInput {
	sunday: string;
	service: string;
	what: string;
	from: string;
	dueAt: string;
	status: NeedStatus;
}

export function cleanNeedInput(raw: Record<string, unknown>): Cleaned<NeedInput> {
	const sunday = String(raw.sunday ?? '');
	if (!isDate(sunday)) return { ok: false, problem: 'sunday' };
	const what = clip(raw.what, 80);
	if (!what) return { ok: false, problem: 'what' };
	const from = cleanWho(raw.from);
	if (from === null) return { ok: false, problem: 'who' };
	const dueAt = String(raw.dueAt || defaultDue(sunday));
	if (!dueMoment(dueAt)) return { ok: false, problem: 'due' };
	const status = String(raw.status ?? 'waiting') as NeedStatus;
	return {
		ok: true,
		value: {
			sunday,
			service: clip(raw.service, 40),
			what,
			from,
			dueAt,
			status: NEED_STATUSES.some((s) => s.key === status) ? status : 'waiting'
		}
	};
}

export interface SlideInput {
	title: string;
	kind: SlideKind;
	media: string;
	noPeople: boolean;
	startsOn: string;
	endsOn: string;
	seconds: number;
}

export function cleanSlideInput(raw: Record<string, unknown>): Cleaned<SlideInput> {
	const title = clip(raw.title, 80);
	if (!title) return { ok: false, problem: 'title' };
	const media = mediaIdOf(raw.media);
	if (!media) return { ok: false, problem: 'media' };
	const startsOn = String(raw.startsOn ?? '');
	const endsOn = String(raw.endsOn ?? '');
	if (!isDate(startsOn) || (endsOn && !isDate(endsOn))) return { ok: false, problem: 'dates' };
	if (endsOn && endsOn < startsOn) return { ok: false, problem: 'order' };
	const kind = String(raw.kind ?? 'slide') as SlideKind;
	const seconds = Math.min(60, Math.max(3, Math.round(Number(raw.seconds) || 10)));
	return {
		ok: true,
		value: {
			title,
			kind: SLIDE_KINDS.some((k) => k.key === kind) ? kind : 'slide',
			media,
			noPeople: raw.noPeople === 'on' || raw.noPeople === true,
			startsOn,
			endsOn,
			seconds
		}
	};
}

// ---- records -----------------------------------------------------------------------------

export interface Series extends SeriesInput {
	id: string;
	updatedAt: string;
	archivedAt: string | null;
}

export interface Need extends NeedInput {
	id: string;
	updatedAt: string;
}

export interface Slide extends SlideInput {
	id: string;
	position: number;
	archivedAt: string | null;
}

// ---- page data (what each load hands its component) -------------------------------------

export interface PrepChoice {
	ref: string;
	src: string | null;
	title: string;
	meta: string;
}

export interface PrepNeedsData {
	today: string;
	now: string;
	sundays: {
		date: string;
		series: string;
		/** Who preaches that series, first names only; '' when no series is set. */
		preaching?: string;
		services: string[];
		needs: Need[];
	}[];
}

export interface PrepSeriesData {
	today: string;
	series: Series[];
	choices: PrepChoice[];
}

export interface PrepLoopData {
	today: string;
	slides: Slide[];
	choices: PrepChoice[];
}

export interface SeriesCardsData {
	today: string;
	/** May open the loop player (loop.view): the header's "Play the loop slides". */
	loop?: boolean;
	series: {
		id: string;
		title: string;
		firstSunday: string;
		lastSunday: string;
		preachers: string;
		state: 'ahead' | 'now' | 'past';
		art: { src: string; alt: string; width: number; height: number } | null;
		/** Creative people only: where the series art has got to (artWords). */
		artLine?: string;
	}[];
}

export interface LoopPlayerData {
	slides: {
		id: string;
		title: string;
		video: boolean;
		src: string;
		alt: string;
		seconds: number;
	}[];
}

// ---- rules -------------------------------------------------------------------------------

/** A series is running when today falls between its first Sunday and the day after its last. */
export function seriesState(s: Pick<Series, 'firstSunday' | 'lastSunday'>, today: string) {
	if (today < s.firstSunday) return 'ahead' as const;
	if (today > addDaysIso(s.lastSunday, 1)) return 'past' as const;
	return 'now' as const;
}

/** Sundays a series covers, first to last. */
export function sundaysOf(s: Pick<Series, 'firstSunday' | 'lastSunday'>): string[] {
	const out: string[] = [];
	for (let d = s.firstSunday; d <= s.lastSunday && out.length < 60; d = addDaysIso(d, 7))
		out.push(d);
	return out;
}

/** The series that covers a Sunday, if any. */
export function seriesFor<T extends Pick<Series, 'firstSunday' | 'lastSunday'>>(
	list: T[],
	sunday: string
): T | undefined {
	return list.find((s) => s.firstSunday <= sunday && sunday <= s.lastSunday);
}

/** Art is "late" only as a calm fact (due date passed, not done); never a warning colour. */
export function artLate(s: Pick<Series, 'artDue' | 'artStatus'>, today: string) {
	return !!s.artDue && s.artStatus !== 'done' && s.artDue < today;
}

/**
 * A need that is still waiting and due within a day (or already past due). Not needed and In
 * never ask. `now` is any Date; the due time is on the church's clock.
 */
export function needsAttention(n: Pick<Need, 'status' | 'dueAt'>, now: Date): boolean {
	if (n.status !== 'waiting') return false;
	const due = dueMoment(n.dueAt);
	return !!due && due.getTime() - now.getTime() <= 24 * 3_600_000;
}

/** The slide is on the loop today: started, and not past its end date. */
export function slideLive(s: Pick<Slide, 'startsOn' | 'endsOn'>, today: string): boolean {
	return s.startsOn <= today && (!s.endsOn || s.endsOn >= today);
}

/** Live slides ending in the next seven days (today included). */
export function slidesEndingSoon(slides: Slide[], today: string): Slide[] {
	const last = addDaysIso(today, 6);
	return slides.filter((s) => slideLive(s, today) && !!s.endsOn && s.endsOn <= last);
}

/** "3 slides end this week", or '' for none. */
export function endingWords(n: number): string {
	return n === 0 ? '' : `${n} ${n === 1 ? 'slide ends' : 'slides end'} this week`;
}

/** Order for the loop: countdown first, then by position. Stable. */
export function loopOrder<T extends Pick<Slide, 'kind' | 'position'>>(slides: T[]): T[] {
	return [...slides].sort(
		(a, b) =>
			(a.kind === 'countdown' ? 0 : 1) - (b.kind === 'countdown' ? 0 : 1) || a.position - b.position
	);
}

/** File name for a slide in the ZIP: "03-welcome-banner.jpg". */
export function zipName(index: number, title: string, ext: string): string {
	const slug =
		title
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '')
			.slice(0, 40) || 'slide';
	return `${String(index + 1).padStart(2, '0')}-${slug}.${ext}`;
}

/** A person-friendly day: "Sun, Dec 13". */
export function dayWords(iso: string): string {
	return new Intl.DateTimeFormat('en-US', {
		timeZone: 'UTC',
		weekday: 'short',
		month: 'short',
		day: 'numeric'
	}).format(new Date(`${iso}T00:00:00Z`));
}

export function dueWords(due: string): string {
	const d = dueMoment(due);
	if (!d) return '';
	return new Intl.DateTimeFormat('en-US', {
		timeZone: 'America/New_York',
		weekday: 'short',
		hour: 'numeric',
		minute: '2-digit'
	}).format(d);
}

/**
 * The art line Creative people read on /my/series ("Art: In progress, due Mon, Dec 21"; flow
 * audit package 7). '' once the art is done (the picture shows instead). A passed due date is a
 * calm "was due", never a warning.
 */
export function artWords(s: Pick<Series, 'artDue' | 'artStatus'>, today: string): string {
	if (s.artStatus === 'done') return '';
	const label = ART_STATUSES.find((x) => x.key === s.artStatus)?.label ?? 'Not started';
	if (!s.artDue) return `Art: ${label}`;
	return `Art: ${label}, ${s.artDue < today ? 'was due' : 'due'} ${dayWords(s.artDue)}`;
}
