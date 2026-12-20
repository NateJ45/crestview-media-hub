// The Creative team's shoot board, pure parts shared by the server module, the pages and the
// tests: kinds, words, form checking and the Upcoming / Mine / Past split. No bindings.
// Server side (D1): src/lib/server/shoots.ts. docs/REFERENCE.md "Shoot board".

import { cleanSituations, type SituationKey } from './shot-list.js';

export type ShootKind = 'photo' | 'video' | 'both';
export type ShootJob = 'photo' | 'video';
export type ShootStatus = 'open' | 'done' | 'archived';

export const SHOOT_KINDS: readonly ShootKind[] = ['photo', 'video', 'both'];
export const MAX_NEEDS = 12;

export const KIND_WORDS: Record<ShootKind, string> = {
	photo: 'Photo',
	video: 'Video',
	both: 'Photo and video'
};

export interface ShootClaim {
	person: string;
	job: ShootJob;
	claimedAt: string;
	uploadedAt: string | null;
	uploadNote: string;
}

export interface Shoot {
	id: string;
	date: string;
	start: string;
	endTime: string | null;
	title: string;
	place: string;
	kind: ShootKind;
	needs: number;
	brief: string;
	albumUrl: string | null;
	/** When the pictures are due (a date), or null. A passed date is "Was due", never red. */
	uploadBy: string | null;
	/** What makes it tricky: keys from SITUATIONS, in that order. */
	situations: SituationKey[];
	status: ShootStatus;
	createdBy: string;
	createdAt: string;
	updatedAt: string;
	/** Live claims only (unclaiming archives the row). */
	claims: ShootClaim[];
}

export interface ShootInput {
	date: string;
	start: string;
	endTime: string | null;
	title: string;
	place: string;
	kind: ShootKind;
	needs: number;
	brief: string;
	albumUrl: string | null;
	uploadBy: string | null;
	situations: SituationKey[];
}

/** Anything with `needs` and a list of live claims (the server's Shoot or the page's copy). */
type Spots = { needs: number; claims: readonly unknown[] };

export const spotsLeft = (s: Spots) => Math.max(0, s.needs - s.claims.length);

/** "2 spots left", "1 spot left", "Full". */
export function spotsWords(s: Spots): string {
	const n = spotsLeft(s);
	return n === 0 ? 'Full' : `${n} ${n === 1 ? 'spot' : 'spots'} left`;
}

export const isPast = (s: Pick<Shoot, 'date'>, today: string) => s.date < today;

/** A shoot nobody can claim any more. */
export const isClosed = (s: Pick<Shoot, 'date' | 'status'>, today: string) =>
	s.status !== 'open' || isPast(s, today);

export const claimOf = (s: Pick<Shoot, 'claims'>, person: string): ShootClaim | undefined =>
	s.claims.find((c) => c.person === person);

/** The jobs a person may take on a shoot: its kind, or either for "both". */
export function jobsFor(kind: ShootKind): ShootJob[] {
	return kind === 'both' ? ['photo', 'video'] : [kind];
}

export interface ShootViews {
	upcoming: Shoot[];
	mine: Shoot[];
	past: Shoot[];
}

/**
 * The three tabs. Upcoming: open, not past, soonest first. Mine: the person's live claims on
 * anything not archived, soonest first (a past shoot stays until its upload is marked).
 * Past: past or done, newest first. Archived shoots are in none of them.
 */
export function shootViews(all: Shoot[], person: string, today: string): ShootViews {
	const live = all.filter((s) => s.status !== 'archived');
	const byDate = (a: Shoot, b: Shoot) =>
		a.date.localeCompare(b.date) || a.start.localeCompare(b.start);
	const mine = (s: Shoot) => {
		const c = claimOf(s, person);
		return !!c && (!isClosed(s, today) || !c.uploadedAt);
	};
	return {
		upcoming: live.filter((s) => !isClosed(s, today)).sort(byDate),
		mine: live.filter(mine).sort(byDate),
		past: live.filter((s) => isClosed(s, today)).sort((a, b) => byDate(b, a))
	};
}

// ---------- form checking ----------

export type ShootProblem =
	| 'title'
	| 'title-long'
	| 'date'
	| 'start'
	| 'end'
	| 'place-long'
	| 'kind'
	| 'needs'
	| 'brief-long'
	| 'album'
	| 'upload';

export const SHOOT_PROBLEM_WORDS: Record<ShootProblem, string> = {
	title: 'Give the shoot a short title.',
	'title-long': 'Keep the title under 120 letters.',
	date: 'Pick the day of the shoot.',
	start: 'Add a start time.',
	end: 'The end time has to be after the start.',
	'place-long': 'Keep the place under 120 letters.',
	kind: 'Pick photo, video or both.',
	needs: `How many people? A number from 1 to ${MAX_NEEDS}.`,
	'brief-long': 'Keep the brief under 4000 letters.',
	album: 'The album link has to start with https:// or http://.',
	upload: 'The upload date has to be a real day, on or after the shoot.'
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const validDate = (v: string) =>
	DATE.test(v) &&
	!Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
	new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** An https or http link, or null. Anything else is a problem, never stored. */
export function cleanUrl(v: string): string | null | 'bad' {
	const t = v.trim();
	if (!t) return null;
	if (t.length > 500 || !/^https?:\/\//i.test(t)) return 'bad';
	try {
		new URL(t);
	} catch {
		return 'bad';
	}
	return t;
}

const flat = (v: unknown) =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.trim();

/** Checks the coordinator's form. Never throws; the first problem comes back. */
export function cleanShootInput(
	raw: Record<string, unknown>
): { ok: true; input: ShootInput } | { ok: false; problem: ShootProblem } {
	const title = flat(raw.title);
	if (!title) return { ok: false, problem: 'title' };
	if (title.length > 120) return { ok: false, problem: 'title-long' };
	const date = String(raw.date ?? '').trim();
	if (!validDate(date)) return { ok: false, problem: 'date' };
	const start = String(raw.start ?? '').trim();
	if (!TIME.test(start)) return { ok: false, problem: 'start' };
	const endRaw = String(raw.endTime ?? '').trim();
	if (endRaw && (!TIME.test(endRaw) || endRaw <= start)) return { ok: false, problem: 'end' };
	const place = flat(raw.place);
	if (place.length > 120) return { ok: false, problem: 'place-long' };
	const kind = String(raw.kind ?? '');
	if (!SHOOT_KINDS.includes(kind as ShootKind)) return { ok: false, problem: 'kind' };
	const needs = Number(raw.needs);
	if (!Number.isInteger(needs) || needs < 1 || needs > MAX_NEEDS)
		return { ok: false, problem: 'needs' };
	const brief = String(raw.brief ?? '')
		.replace(/\r\n/g, '\n')
		.trim();
	if (brief.length > 4000) return { ok: false, problem: 'brief-long' };
	const album = cleanUrl(String(raw.albumUrl ?? ''));
	if (album === 'bad') return { ok: false, problem: 'album' };
	const uploadRaw = String(raw.uploadBy ?? '').trim();
	if (uploadRaw && (!validDate(uploadRaw) || uploadRaw < date))
		return { ok: false, problem: 'upload' };
	return {
		ok: true,
		input: {
			date,
			start,
			endTime: endRaw || null,
			title,
			place,
			kind: kind as ShootKind,
			needs,
			brief,
			albumUrl: album,
			uploadBy: uploadRaw || null,
			situations: cleanSituations(raw.situations)
		}
	};
}

const minutesOf = (hhmm: string) => {
	const [h, m] = hhmm.split(':').map(Number);
	return h * 60 + m;
};

/** How far from a special service's start a shoot may begin and still be that service's shoot. */
const BEFORE = 3 * 60;
const AFTER = 90;

/**
 * Someone holds this job on a shoot of the same service, so the rota's empty Photo or Video place
 * is not a gap (2026-12-20: a leader put on the Christmas Eve shoot still read "Video is open").
 * The shoot board and the rota stay two records; this only compares them. The shoot must belong to
 * the service: it starts in the morning on an ordinary Sunday, or near a special service's own
 * start (`at`, "17:00"; with no time known, the same day is enough).
 */
export function coveredByShoot(
	shoots: readonly Pick<Shoot, 'date' | 'start' | 'status' | 'claims'>[],
	service: { date: string; special: boolean; at: string | null },
	job: string
): boolean {
	return shootCrew(shoots, service, job).length > 0;
}

/**
 * Who holds this job on the service's shoot (the same match as `coveredByShoot`), soonest claim
 * first, each person once. The service page shows them in the rota's empty Photo or Video place
 * (docs/REFERENCE.md "Service page"); the rota itself is never written.
 */
export function shootCrew(
	shoots: readonly Pick<Shoot, 'date' | 'start' | 'status' | 'claims'>[],
	service: { date: string; special: boolean; at: string | null },
	job: string
): string[] {
	const out: string[] = [];
	for (const s of shoots) {
		if (s.status === 'archived' || s.date !== service.date.slice(0, 10)) continue;
		const start = minutesOf(s.start);
		if (!service.special) {
			if (start >= 12 * 60) continue;
		} else if (service.at) {
			const at = minutesOf(service.at);
			if (start < at - BEFORE || start > at + AFTER) continue;
		}
		for (const c of s.claims)
			if (c.job === job && c.person && !out.includes(c.person)) out.push(c.person);
	}
	return out;
}

/** The day plus a number of days, as a date ("2026-12-24" plus 3 is "2026-12-27"). */
export function addDays(date: string, n: number): string {
	return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** "Upload by Sunday 27 December" words for a date, or "Was due ..." once it has passed. Never red. */
export function uploadByWords(
	s: Pick<Shoot, 'uploadBy'>,
	today: string,
	day: (d: string) => string
): string {
	if (!s.uploadBy) return '';
	return `${s.uploadBy < today ? 'Was due' : 'Upload by'} ${day(s.uploadBy)}`;
}

/** "9:30 am" from "09:30"; "9:30 to 11:00 AM" style is left to the caller. */
export function clockWords(t: string): string {
	const [h, m] = t.split(':').map(Number);
	const hh = h % 12 === 0 ? 12 : h % 12;
	return `${hh}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export function timeWords(s: Pick<Shoot, 'start' | 'endTime'>): string {
	return s.endTime ? `${clockWords(s.start)} to ${clockWords(s.endTime)}` : clockWords(s.start);
}
