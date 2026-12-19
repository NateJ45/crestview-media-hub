// Licensing, the pure part (docs/REFERENCE.md "Licensing"): the song use log for CCLI reporting and the list
// of the team's licences. No lyrics, no prices, no account numbers, logins or keys are ever held
// (this repo is public and so is the rule: see `looksPrivate`). Nothing here reads the database.
import { byDayThenService } from './service-sort.js';
import { serviceName } from './catalog.js';
import type { ServiceName } from './team.js';

export const SONG_LIMITS = { title: 120, writers: 160, ccli: 9 } as const;
export const LICENCE_LIMITS = { name: 80, covers: 200, keptBy: 60, link: 300 } as const;

/** How many days before a renewal the leaders' "Needs you" row appears. */
export const RENEWAL_NOTICE_DAYS = 30;

export const SONG_SOURCES = ['leader', 'order', 'planning-center'] as const;
export type SongSource = (typeof SONG_SOURCES)[number];

export const sourceWords = (s: SongSource) =>
	s === 'order'
		? 'From the order of worship'
		: s === 'planning-center'
			? 'From Planning Center'
			: 'Typed by a leader';

/** Whether the streaming licence covers a song. "Not checked" is neutral, never a fault. */
export const COVERED = ['yes', 'no', 'unchecked'] as const;
export type Covered = (typeof COVERED)[number];

export const coveredWords = (c: Covered) =>
	c === 'yes' ? 'Covered for streaming' : c === 'no' ? 'Not covered for streaming' : 'Not checked';

export const SERVICES: ServiceName[] = ['Traditional', 'Contemporary'];

export interface Song {
	id: string;
	title: string;
	writers: string;
	ccli: string;
	covered: Covered;
	archivedAt: string | null;
}

export interface SongUse {
	id: string;
	songId: string;
	date: string;
	service: ServiceName;
	streamed: boolean;
	recorded: boolean;
	source: SongSource;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isDay(s: string): boolean {
	if (!DAY.test(s)) return false;
	const d = new Date(`${s}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** The date `months` back from `iso`, as YYYY-MM-DD. */
export function monthsBack(iso: string, months: number): string {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCMonth(d.getUTCMonth() - months);
	return d.toISOString().slice(0, 10);
}

/** The report range from the address: a valid pair in order, else the last six months. */
export function rangeOf(url: URL, today: string): { from: string; to: string } {
	const from = url.searchParams.get('from') ?? '';
	const to = url.searchParams.get('to') ?? '';
	if (isDay(from) && isDay(to) && from <= to) return { from, to };
	return { from: monthsBack(today, 6), to: today };
}

const squash = (s: string) =>
	s
		.replace(/[\u0000-\u001f\u007f]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

/** The key a title is matched on: case, accents, punctuation and spacing do not matter. */
export const titleKey = (title: string) =>
	squash(title)
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

/**
 * Words that say a price, an account or a login is being typed. The licence list is public-safe
 * (nothing private in the repo or in anything an export could carry), so these are refused.
 */
export function looksPrivate(s: string): boolean {
	return (
		/[$£€]\s?\d|\d\s?(usd|gbp|eur|dollars?|pounds?)\b/i.test(s) ||
		/\b(password|passwd|passcode|login|log-in|username|api[ -]?key|secret|token|account\s*(number|no\b|#)|acct)\b/i.test(
			s
		)
	);
}

// ---------------------------------------------------------------------------------------------
// Songs

export interface SongInput {
	title: string;
	writers: string;
	ccli: string;
	covered: string;
}

export interface SongProblems {
	title?: string;
	writers?: string;
	ccli?: string;
	covered?: string;
}

export function cleanSongInput(
	input: SongInput
): { ok: true; value: Omit<Song, 'id' | 'archivedAt'> } | { ok: false; problems: SongProblems } {
	const problems: SongProblems = {};
	const title = squash(input.title);
	const writers = squash(input.writers);
	const ccli = input.ccli.replace(/[\s-]/g, '');
	if (!title) problems.title = 'Give the song a title.';
	else if (title.length > SONG_LIMITS.title)
		problems.title = `Keep the title to ${SONG_LIMITS.title} characters.`;
	else if (!titleKey(title)) problems.title = 'The title needs some letters or numbers.';
	if (writers.length > SONG_LIMITS.writers)
		problems.writers = `Keep the writers to ${SONG_LIMITS.writers} characters.`;
	if (ccli && !/^\d{1,9}$/.test(ccli)) problems.ccli = 'A CCLI song number is digits only.';
	if (!COVERED.includes(input.covered as Covered))
		problems.covered = 'Pick yes, no or not checked.';
	if (Object.keys(problems).length) return { ok: false, problems };
	return { ok: true, value: { title, writers, ccli, covered: input.covered as Covered } };
}

export interface UseInput {
	date: string;
	service: string;
	streamed: boolean;
	recorded: boolean;
}

export function cleanUseInput(
	input: UseInput
):
	| { ok: true; value: Pick<SongUse, 'date' | 'service' | 'streamed' | 'recorded'> }
	| { ok: false; message: string } {
	if (!isDay(input.date)) return { ok: false, message: 'Pick the Sunday or the day it was sung.' };
	if (!SERVICES.includes(input.service as ServiceName))
		return { ok: false, message: 'Pick the service.' };
	return {
		ok: true,
		value: {
			date: input.date,
			service: input.service as ServiceName,
			streamed: !!input.streamed,
			recorded: !!input.recorded
		}
	};
}

// ---------------------------------------------------------------------------------------------
// The report

export interface SongLine {
	song: Song;
	/** Times sung in the range. */
	times: number;
	streamed: number;
	recorded: number;
	first: string;
	last: string;
}

export interface SongReport {
	from: string;
	to: string;
	lines: SongLine[];
	/** Sunday services in the range with at least one song logged. */
	services: number;
	/** Streamed songs whose streaming cover is "not checked": a calm flag, not a fault. */
	unchecked: Song[];
}

/** Counts per song for uses between `from` and `to` (inclusive), most sung first. */
export function songReport(
	songs: readonly Song[],
	uses: readonly SongUse[],
	from: string,
	to: string
): SongReport {
	const byId = new Map(songs.map((s) => [s.id, s]));
	const lines = new Map<string, SongLine>();
	const services = new Set<string>();
	for (const u of uses) {
		if (u.date < from || u.date > to) continue;
		const song = byId.get(u.songId);
		if (!song) continue;
		services.add(`${u.date}|${u.service}`);
		const l = lines.get(song.id) ?? {
			song,
			times: 0,
			streamed: 0,
			recorded: 0,
			first: u.date,
			last: u.date
		};
		l.times += 1;
		if (u.streamed) l.streamed += 1;
		if (u.recorded) l.recorded += 1;
		if (u.date < l.first) l.first = u.date;
		if (u.date > l.last) l.last = u.date;
		lines.set(song.id, l);
	}
	const out = [...lines.values()].sort(
		(a, b) => b.times - a.times || a.song.title.localeCompare(b.song.title)
	);
	return {
		from,
		to,
		lines: out,
		services: services.size,
		unchecked: out
			.filter((l) => (l.streamed > 0 || l.recorded > 0) && l.song.covered === 'unchecked')
			.map((l) => l.song)
	};
}

/** One CSV cell: quoted when it needs it, and never read as a formula by a spreadsheet. */
export function csvCell(v: string | number): string {
	let s = String(v);
	if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
	return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const csv = (rows: (string | number)[][]) =>
	rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

export const SUMMARY_COLUMNS = [
	'Song title',
	'CCLI song number',
	'Writers',
	'Times sung',
	'Times streamed',
	'Times recorded',
	'First sung',
	'Last sung',
	'Streaming cover'
];

/** The report as one row per song, for the CCLI reporting site. */
export function summaryCsv(r: SongReport): string {
	return csv([
		SUMMARY_COLUMNS,
		...r.lines.map((l) => [
			l.song.title,
			l.song.ccli,
			l.song.writers,
			l.times,
			l.streamed,
			l.recorded,
			l.first,
			l.last,
			coveredWords(l.song.covered)
		])
	]);
}

export const USE_COLUMNS = [
	'Date',
	'Service',
	'Song title',
	'CCLI song number',
	'Streamed',
	'Recorded'
];

/** Every use in the range, one row each. */
export function usesCsv(
	songs: readonly Song[],
	uses: readonly SongUse[],
	from: string,
	to: string
): string {
	const byId = new Map(songs.map((s) => [s.id, s]));
	const inRange = uses.filter((u) => u.date >= from && u.date <= to && byId.has(u.songId));
	const rows = byDayThenService(inRange, (u) => u).map((u) => {
		const s = byId.get(u.songId)!;
		return [
			u.date,
			serviceName(u.service),
			s.title,
			s.ccli,
			u.streamed ? 'Yes' : 'No',
			u.recorded ? 'Yes' : 'No'
		];
	});
	return csv([USE_COLUMNS, ...rows]);
}

// ---------------------------------------------------------------------------------------------
// Licences

export interface Licence {
	id: string;
	name: string;
	covers: string;
	/** YYYY-MM-DD, or '' when it has no date. */
	renewsOn: string;
	/** A role in words, never a person. */
	keptBy: string;
	link: string;
	archivedAt: string | null;
}

export interface LicenceInput {
	name: string;
	covers: string;
	renewsOn: string;
	keptBy: string;
	link: string;
}

export interface LicenceProblems {
	name?: string;
	covers?: string;
	renewsOn?: string;
	keptBy?: string;
	link?: string;
}

const PRIVATE_NOTE = 'Leave out prices, account numbers and logins. This list is kept public-safe.';

export function cleanLicenceInput(
	input: LicenceInput
):
	| { ok: true; value: Omit<Licence, 'id' | 'archivedAt'> }
	| { ok: false; problems: LicenceProblems } {
	const problems: LicenceProblems = {};
	const name = squash(input.name);
	const covers = squash(input.covers);
	const keptBy = squash(input.keptBy);
	const link = input.link.trim();
	const renewsOn = input.renewsOn.trim();
	if (!name) problems.name = 'Give the licence a name.';
	else if (name.length > LICENCE_LIMITS.name)
		problems.name = `Keep the name to ${LICENCE_LIMITS.name} characters.`;
	else if (looksPrivate(name)) problems.name = PRIVATE_NOTE;
	if (covers.length > LICENCE_LIMITS.covers)
		problems.covers = `Keep it to ${LICENCE_LIMITS.covers} characters.`;
	else if (looksPrivate(covers)) problems.covers = PRIVATE_NOTE;
	if (keptBy.length > LICENCE_LIMITS.keptBy)
		problems.keptBy = `Keep it to ${LICENCE_LIMITS.keptBy} characters.`;
	else if (looksPrivate(keptBy)) problems.keptBy = PRIVATE_NOTE;
	if (renewsOn && !isDay(renewsOn)) problems.renewsOn = 'Pick a date, or leave it empty.';
	if (link) {
		let ok = link.length <= LICENCE_LIMITS.link && /^https:\/\//i.test(link);
		if (ok) {
			try {
				const u = new URL(link);
				// No sign-in details or tokens in a link: the page itself is enough.
				ok = u.protocol === 'https:' && !u.username && !u.password && !u.search;
			} catch {
				ok = false;
			}
		}
		if (!ok) problems.link = 'Use the provider’s public https page, with nothing after a ?.';
	}
	if (Object.keys(problems).length) return { ok: false, problems };
	return { ok: true, value: { name, covers, renewsOn, keptBy, link } };
}

export type RenewalState = 'undated' | 'later' | 'soon' | 'lapsed';

const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

/** Whole days from `today` to the renewal (negative once it has passed); null with no date. */
export function daysUntil(renewsOn: string, today: string): number | null {
	if (!isDay(renewsOn) || !isDay(today)) return null;
	return Math.round(dayNumber(renewsOn) - dayNumber(today));
}

export function renewalState(renewsOn: string, today: string): RenewalState {
	const d = daysUntil(renewsOn, today);
	if (d === null) return 'undated';
	if (d < 0) return 'lapsed';
	return d <= RENEWAL_NOTICE_DAYS ? 'soon' : 'later';
}

export function renewalWords(renewsOn: string, today: string): string {
	const d = daysUntil(renewsOn, today);
	if (d === null) return 'No date set';
	if (d < 0) return d === -1 ? 'Renewal date was yesterday' : `Renewal date was ${-d} days ago`;
	if (d === 0) return 'Renews today';
	if (d === 1) return 'Renews tomorrow';
	return `Renews in ${d} days`;
}

/** Licences to look at now (renewing within the notice window, or past the date), soonest first. */
export function dueLicences(list: readonly Licence[], today: string): Licence[] {
	return list
		.filter((l) => !l.archivedAt && ['soon', 'lapsed'].includes(renewalState(l.renewsOn, today)))
		.sort((a, b) => a.renewsOn.localeCompare(b.renewsOn) || a.name.localeCompare(b.name));
}

/** The order the list is drawn in: dated soonest first, undated last. */
export function sortLicences<T extends Pick<Licence, 'renewsOn' | 'name'>>(
	list: readonly T[]
): T[] {
	return [...list].sort((a, b) => {
		if (!a.renewsOn !== !b.renewsOn) return a.renewsOn ? -1 : 1;
		return a.renewsOn.localeCompare(b.renewsOn) || a.name.localeCompare(b.name);
	});
}

/** The licences a team usually keeps, as examples for the empty list (words only). */
export const LICENCE_EXAMPLES = [
	'CCLI copyright licence',
	'CCLI streaming licence',
	'Movie clip licence',
	'Stock footage subscription',
	'Fonts',
	'Editing software'
];
