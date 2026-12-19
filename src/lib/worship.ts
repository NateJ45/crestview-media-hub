// This week's worship documents (CMS 9, 2026-11-22): the pure parts, shared by the server
// (worship-docs.ts) and the pages. What a file belongs to (which Sunday, which service, order or
// blocking chart), the run of service read from the Traditional order's Word file, the blocking
// chart's table, and the job cues matched from the usual order (content/order.ts).
//
// Never invent items: every item here is a heading found in the document. Cues come from the
// usual order's matching item, and an item with no match simply has none.
import { inTimeOrder } from './service-sort.js';
import { serviceName, serviceNamed } from './catalog.js';
import { easterOf } from './church-year.js';
import {
	ORDERS,
	type Cues,
	type ItemKind,
	type OrderItem,
	type ServiceOrder
} from './content/order.js';
import { defaultOrder } from './order-doc.js';
import type { Setup } from './rota-types.js';
import { serviceTime, type ServiceName } from './team.js';
import type { JobTone } from './team.js';
import { itemWords } from './worship-words.js';

export type WorshipKind = 'order' | 'blocking' | 'other';
export const WORSHIP_KINDS: WorshipKind[] = ['order', 'blocking', 'other'];
export const WORSHIP_SERVICES: ServiceName[] = ['Traditional', 'Contemporary'];

export const kindName = (k: WorshipKind) =>
	k === 'order' ? 'Order of worship' : k === 'blocking' ? 'Blocking chart' : 'Other document';

/** One paragraph or table as the Word reader gives it (server/docx.ts). */
export type DocBlock =
	{ type: 'p'; text: string; align: string } | { type: 'table'; rows: string[][] };

/** One item of a run of service, as found in the order of worship. */
export interface OrderLine {
	/** The heading as printed, in capitals: "SONG OF PRAISE". */
	heading: string;
	/** What is sung or read, when the line names it: "Now Thank We All Our God". */
	title: string;
	/** Who leads it, when the line names them. */
	who: string;
	/** A hymn number from the heading, "(374)". */
	hymn: string | null;
	/** Up to two short lines under the heading (a sermon title, a scripture reference). */
	notes: string[];
	kind: ItemKind;
	/** The planner's own directions, dashed under the item ("- House lights lifted"; a PDF order). */
	directions?: string[];
	/** Where it happens, when the order says so in brackets ("Right Chancel"; the PDF order). */
	where?: string;
	/** Seconds, when the plan gives a length (a Planning Center plan, #lib/planning-center.ts). */
	length?: number;
}

export interface ParsedOrder {
	type: 'order';
	/** The lines above the first item: date, service, sermon, preacher. */
	header: string[];
	items: OrderLine[];
	/**
	 * Lines the reader could not place as an item (a liturgy at the margin, a line too long to be
	 * who leads). They are left out of the run, never guessed at; the document's full text
	 * (worship-text.ts) still has them. Absent when every line was placed.
	 */
	unplaced?: number;
	/**
	 * The lines the reader could not place, in their own words, for a leader to place by hand
	 * beside the order (order-from-doc.ts). Files read before 2026-12-19 have only the count.
	 */
	left?: string[];
	/**
	 * 'ai' when the code readers found no run of service and the AI fallback picked the items out
	 * of the document's words (server/worship-ai.ts). The pages then say "Read by AI, check it".
	 * Absent for everything the code readers read.
	 */
	readBy?: 'ai';
}

export interface ParsedBlocking {
	type: 'blocking';
	head: string[];
	rows: string[][];
}

export type Parsed = ParsedOrder | ParsedBlocking;

export type WorshipStatus = 'active' | 'archived';

/** One file as the pages list it (no parsed content). */
export interface WorshipFile {
	id: string;
	kind: WorshipKind;
	service: ServiceName;
	fileName: string;
	/** Lower-case extension: "pdf", "docx". */
	ext: string;
	bytes: number;
	receivedAt: string;
	status: WorshipStatus;
	/** The special or added service it was given to (`FileTarget.key`); '' = by date and service. */
	target: string;
}

/** A special service, or one added in the hub, that a file can be given to. */
export interface FileTarget {
	/** Its row and service. */
	key: string;
	title: string;
	date: string;
}

/** One Sunday's files for the documents card. */
export interface WorshipWeek {
	sunday: string;
	/** The usual two services' files. */
	files: Record<ServiceName, WorshipFile[]>;
	/** A special or added service's own files, under its own name. */
	own: { key: string; title: string; files: WorshipFile[] }[];
	/** Services whose order of worship could be read into a run of service. */
	ordered: ServiceName[];
	/** When the newest file arrived, or null when none has. */
	latest: string | null;
}

/** A date's files under the service each belongs to, the usual two first, earliest of them first. Nothing for a service with none. */
export const filesByService = (
	w: WorshipWeek
): { key: string; title: string; files: WorshipFile[] }[] => [
	...inTimeOrder(WORSHIP_SERVICES, w.sunday)
		.filter((s) => w.files[s].length)
		.map((s) => ({
			key: s,
			title: serviceName(s),
			files: w.files[s]
		})),
	// An old tab's data can lack it.
	...(w.own ?? [])
];

// ---------------------------------------------------------------------------------------------
// Dates and names

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

function validDay(y: number, m: number, d: number): boolean {
	const t = new Date(Date.UTC(y, m - 1, d));
	return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** The calendar day in New York for an instant. */
export function nyDay(at: string | Date): string {
	const p = new Intl.DateTimeFormat('en-CA', {
		timeZone: 'America/New_York',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(new Date(at));
	return p;
}

const dayMs = (s: string) => Date.parse(`${s}T12:00:00Z`);

/** The Sunday on or after a day. */
export function sundayOnOrAfter(day: string): string {
	const t = new Date(dayMs(day));
	t.setUTCDate(t.getUTCDate() + ((7 - t.getUTCDay()) % 7));
	return t.toISOString().slice(0, 10);
}

/** Month and day with no year: the year that puts it nearest after the email arrived. */
function withYear(m: number, d: number, received: string): string | null {
	const y0 = Number(received.slice(0, 4));
	for (const y of [y0, y0 + 1, y0 - 1]) {
		if (!validDay(y, m, d)) continue;
		const gap = (dayMs(iso(y, m, d)) - dayMs(received)) / 86_400_000;
		if (gap >= -7 && gap <= 60) return iso(y, m, d);
	}
	return null;
}

/** Every date written in a piece of text, first one first. */
function datesIn(text: string, received: string): string[] {
	const out: string[] = [];
	// 26-11-22 (yy-mm-dd, the planner's usual file names) or 12-24-26 (mm-dd-yy): the first of the
	// two that falls near the email, so 12-10-26 is December 2026 and never October 2012.
	for (const m of text.matchAll(/(?<!\d)(\d{2})-(\d{2})-(\d{2})(?!\d)/g)) {
		const [a, b, c] = m.slice(1).map(Number);
		const days = [
			[2000 + a, b, c],
			[2000 + c, a, b]
		]
			.filter(([y, mo, d]) => validDay(y, mo, d))
			.map(([y, mo, d]) => iso(y, mo, d));
		const near = days.find((x) => Math.abs(dayMs(x) - dayMs(received)) <= 200 * 86_400_000);
		if (near ?? days[0]) out.push(near ?? days[0]);
	}
	// November 22, Nov. 1, Nov 22
	const re =
		/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?!\d)/gi;
	for (const m of text.matchAll(re)) {
		const mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1;
		const d = withYear(mo, Number(m[2]), received);
		if (d) out.push(d);
	}
	// 11/22/26 or 11/22
	for (const m of text.matchAll(/(?<!\d)(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?!\d)/g)) {
		const mo = Number(m[1]),
			d = Number(m[2]);
		if (m[3]) {
			const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
			if (validDay(y, mo, d)) out.push(iso(y, mo, d));
		} else {
			const day = withYear(mo, d, received);
			if (day) out.push(day);
		}
	}
	return out;
}

/** A service named by its day, with no date written ("Christmas Eve 2026", "Good Friday"). */
function namedDay(text: string, received: string): string | null {
	const fixed: [RegExp, number, number][] = [
		[/christmas[\s_-]*eve/i, 12, 24],
		[/christmas[\s_-]*day/i, 12, 25]
	];
	for (const [re, m, d] of fixed) if (re.test(text)) return withYear(m, d, received);
	const fromEaster: [RegExp, number][] = [
		[/ash[\s_-]*wednesday/i, -46],
		[/(?:maundy|holy)[\s_-]*thursday/i, -3],
		[/good[\s_-]*friday/i, -2]
	];
	for (const [re, days] of fromEaster) {
		if (!re.test(text)) continue;
		const day = new Date(dayMs(easterOf(Number(received.slice(0, 4)))) + days * 86_400_000);
		return withYear(day.getUTCMonth() + 1, day.getUTCDate(), received);
	}
	return null;
}

export interface Classified {
	sunday: string;
	service: ServiceName;
	kind: WorshipKind;
}

export interface ClassifyInput {
	subject: string;
	fileName: string;
	/** ISO instant the email arrived. */
	receivedAt: string;
	/** The order's header lines, when the file was a Word order that could be read. */
	header?: string[];
	setup?: Setup | null;
}

/** A clock time written in a file name: "930" -> 9:30, "11 AM" -> 11:00. */
function timeIn(name: string): string | null {
	const s = name.replace(/(?<!\d)\d{2}-\d{2}-\d{2}(?!\d)/g, ' ');
	if (/(?<!\d)9[:.]?30(?!\d)/.test(s)) return '9:30';
	if (/(?<!\d)9(?:[:.]?00)?\s*a\.?m\b|(?<!\d)9[:.]00(?!\d)|(?<!\d)900(?!\d)/i.test(s))
		return '9:00';
	if (
		/(?<!\d)11(?:[:.]?00)?\s*a\.?m\b|(?<!\d)11[:.]00(?!\d)|(?<!\d)1100(?!\d)|(?<!\d)11(?=\s)/i.test(
			s
		)
	)
		return '11:00';
	return null;
}

function serviceWord(text: string): ServiceName | null {
	if (/contemporary/i.test(text)) return 'Contemporary';
	if (/traditional/i.test(text)) return 'Traditional';
	return serviceNamed(text);
}

/**
 * Which day, service and kind an attachment belongs to. The day comes from the file name (a date,
 * else a named day such as Christmas Eve), then the subject the same way, else the Sunday after
 * the email: one email may carry files for two days, so a file's own name always wins. The service comes from the document's own
 * words ("9:30 Traditional Worship"), then the file name's words, then its clock time matched
 * against Setup's times for that Sunday (the times swap at the swap date, so 11 AM is
 * Contemporary before it and Traditional after), else Traditional. A sheet named only for its
 * liturgy ("Advent Candle Liturgy") is an "other" document, shown beside the order, not an order.
 */
export function classify(input: ClassifyInput): Classified {
	const received = nyDay(input.receivedAt);
	const name = input.fileName;
	const kind: WorshipKind = /block/i.test(name)
		? 'blocking'
		: /order|worship|bulletin|(?<![a-z])oow(?![a-z])/i.test(name)
			? 'order'
			: 'other';
	const sunday =
		datesIn(name, received)[0] ??
		namedDay(name, received) ??
		datesIn(input.subject, received)[0] ??
		namedDay(input.subject, received) ??
		sundayOnOrAfter(received);

	let service: ServiceName | null = serviceWord((input.header ?? []).slice(0, 4).join(' '));
	service ??= serviceWord(name);
	if (!service && kind !== 'blocking') {
		const t = timeIn(name);
		if (t) {
			const hour = (v: string | null) => (v ? Number(v.split(':')[0]) : NaN);
			service =
				WORSHIP_SERVICES.find((s) => hour(serviceTime(input.setup, s, sunday)) === hour(t)) ??
				(input.setup ? null : t === '11:00' ? 'Contemporary' : 'Traditional');
		}
	}
	return { sunday, service: service ?? 'Traditional', kind };
}

/** "Wednesday 1:13pm" within a week, else "Nov 18, 1:13pm". */
export function receivedLabel(at: string, now = new Date()): string {
	const d = new Date(at);
	const time = new Intl.DateTimeFormat('en-US', {
		timeZone: 'America/New_York',
		hour: 'numeric',
		minute: '2-digit'
	})
		.format(d)
		.replace(/\s?([AP])M$/i, (_, x: string) => `${x.toLowerCase()}m`);
	const age = (now.getTime() - d.getTime()) / 86_400_000;
	const day = new Intl.DateTimeFormat('en-US', {
		timeZone: 'America/New_York',
		...(age >= 0 && age < 6 ? { weekday: 'long' } : { month: 'short', day: 'numeric' })
	}).format(d);
	return `${day} ${age >= 0 && age < 6 ? '' : ', '}${time}`.replace(' , ', ', ');
}

// ---------------------------------------------------------------------------------------------
// The order of worship (Word)

const clean = (s: string) => s.replace(/ /g, ' ').trim();

/** Pieces of a line split at tabs or runs of three or more spaces. */
const segments = (s: string) =>
	s
		.replace(/ /g, ' ')
		.split(/\t+| {3,}|\n/)
		.map((x) => x.trim())
		.filter(Boolean);

const HEADING = /^[A-Z][A-Z '’&/-]*[A-Z]$/;
/** "LESSON 1 FROM THE GOSPELS", "CAROL 2": only these are numbered, so "PSALM 23" stays a label. */
const NUMBERED_HEADING =
	/^(?:LESSON|READING|SCRIPTURE|CAROL|HYMN|SONG|ANTHEM|PRAYER|CANDLE) \d{1,2}(?: [A-Z][A-Z '’&/-]*[A-Z])?$/;
/** A Bible reference on its own: "Luke 1:46-55", "2 Samuel 7:1-11". */
const REFERENCE =
	/^(?:[1-3] )?[A-Z][a-z]+(?: of [A-Z][a-z]+)? \d{1,3}:\d{1,3}(?:\s?[-–,;]\s?\d{1,3}(?::\d{1,3})?)*$/;

/** A heading at the start of a line: capitals only, then maybe "(374)" or "(From Psalm 105)". */
function headingOf(first: string): { heading: string; paren: string | null } | null {
	const m = /^(.*?)\s*(?:\(([^)]*)\)(?:\s*[-–—])?)?$/.exec(first.trim());
	if (!m) return null;
	const base = m[1]
		.replace(/\s+/g, ' ')
		.replace(/\s*[-–—]$/, '')
		.trim();
	if (base.length < 4 || !(HEADING.test(base) || NUMBERED_HEADING.test(base))) return null;
	if (!/[A-Z]{3}/.test(base)) return null;
	return { heading: base, paren: m[2]?.trim() || null };
}

/** Spoken parts of a service that can carry a title after a dash. */
const PART =
	/WELCOME|CALL TO|INVOCATION|PRAYER|CONFESSION|ASSURANCE|PARDON|CREED|AFFIRMATION|OFFER|LITANY|CANDLE|COMMUNION|LORD['’]S SUPPER|BAPTISM|CHILDREN|BLESSING|BENEDICTION|CHARGE/;

/**
 * A heading with its title on the same line: "HYMN OF RESPONSE(155) O Little Town", "LESSON 1 - Isaiah
 * 9:2-7". Only after a hymn number, or a dash when the capitals name a part of a service: the
 * document's own title ("ORDER OF WORSHIP - First Church") or a notice starts no item.
 */
function headingWithTitle(
	first: string
): { heading: string; paren: string | null; title: string } | null {
	const m =
		/^([^()]*?\s*\(\d{1,4}\))\s*(?:[-–—]\s*)?([^\s(–—-].*)$/.exec(first) ??
		/^([^()]*?(?:\s*\([^)]*\))?)\s*[-–—]\s+((?=.*[a-z])[A-Z\d“"'‘].*)$/.exec(first);
	const h = m && headingOf(m[1]);
	if (
		h &&
		!/^\d{1,4}$/.test(h.paren ?? '') &&
		kindOf(h.heading) === 'talk' &&
		!PART.test(h.heading)
	)
		return null;
	return h ? { ...h, title: m[2].trim() } : null;
}

export function kindOf(heading: string): ItemKind {
	const h = heading.toUpperCase();
	if (/MEDITATION/.test(h)) return 'song';
	if (/SERMON (?:SCRIPTURE|READING|TEXT)/.test(h)) return 'read';
	if (/SERMON|MESSAGE|HOMILY/.test(h)) return 'word';
	if (/SCRIPTURE|READING|LESSON|GOSPEL|EPISTLE/.test(h)) return 'read';
	if (
		/MUSIC|PRELUDE|POSTLUDE|ANTHEM|HYMN|SONG|CAROLS?\b|DOXOLOGY|RESPONSE OF PRAISE|GLORIA|CHORAL/.test(
			h
		)
	)
		return 'song';
	return 'talk';
}

const NOT_NAMES = new Set(
	'all our we the of to and in a an now let come god lord thy thee thine us my his her holy praise be is are with for on from you your thou o oh great how sing'.split(
		' '
	)
);

/** Looks like a person or group (who leads), not a hymn title. */
function namey(s: string): boolean {
	if (/choir|\+|\/|^all$|^(?:standing|seated)\b|congregation|screens|band|organ|piano/i.test(s))
		return true;
	const words = s.split(/\s+/);
	if (words.length > 4) return false;
	return words.every((w) => /^[A-Z][\w'’.-]*$/.test(w) && !NOT_NAMES.has(w.toLowerCase()));
}

/** Who says the next words: "Leader: ...", "Reader 2:", or "Pastor" alone on its line. */
const LITURGY =
	/^(?:(?:leader|all|people|pastor|liturgist|one|many|congregation|reader(?:\s*\d+)?)\s*:|(?:leader|people|pastor|liturgist|congregation|reader(?:\s*\d+)?)$)/i;
/** Looks like an item's heading, though it did not read as one. */
const CAPITALS = /^[A-Z][A-Z'’&/-]+ (?:[A-Z\d'’&/()-]+ )*[A-Z\d'’&/()-]{2,}/;

/** Read the run of service out of the order of worship's paragraphs. Null when it finds none. */
export function parseOrder(blocks: DocBlock[]): ParsedOrder | null {
	const header: string[] = [];
	const items: OrderLine[] = [];
	const left: string[] = [];
	let current: OrderLine | null = null;
	let liturgy = false;
	for (const b of blocks) {
		if (b.type !== 'p') continue;
		const text = clean(b.text);
		if (!text) continue;
		if (/^[.…_\-=*\s]{6,}$/.test(text)) {
			current = null;
			continue;
		}
		const segs = segments(b.text);
		const named = segs.length && b.align !== 'note' ? headingWithTitle(segs[0]) : null;
		const h = named ?? (segs.length && b.align !== 'note' ? headingOf(segs[0]) : null);
		if (h) {
			const hymn = h.paren && /^\d{1,4}$/.test(h.paren) ? h.paren : null;
			const read = kindOf(h.heading);
			const kind = hymn && read === 'talk' ? 'song' : read;
			const rest = segs.slice(1);
			let title = '',
				who = '',
				where = '';
			if (named) {
				title = [named.title, ...rest.slice(0, -1)].join(' ');
				who = rest[rest.length - 1] ?? '';
			} else if (rest.length >= 2) {
				title = rest.slice(0, -1).join(' ');
				who = rest[rest.length - 1];
			} else if (rest.length === 1) {
				if (REFERENCE.test(rest[0]) || (kind === 'song' && !namey(rest[0]))) title = rest[0];
				else who = rest[0];
			}
			// "In the Entrance" says where, not who.
			if (/^(?:in|at) the /i.test(who)) [who, where] = ['', who];
			current = {
				heading: h.heading,
				title,
				who,
				hymn,
				notes: h.paren && !hymn ? [h.paren] : [],
				kind,
				...(where ? { where } : {})
			};
			items.push(current);
			liturgy = false;
			continue;
		}
		if (!items.length) {
			if (header.length < 6) header.push(text.replace(/\s+/g, ' '));
			continue;
		}
		if (b.align === 'note') {
			const line = text.replace(/\s+/g, ' ');
			if (current && line.length <= 100 && (current.directions?.length ?? 0) < 3)
				(current.directions ??= []).push(line);
			else left.push(line);
			continue;
		}
		if (liturgy) {
			// Words to be said are skipped, but never a line that looks like the next item.
			if (b.align !== 'center' && !LITURGY.test(text) && CAPITALS.test(text))
				left.push(text.replace(/\s+/g, ' '));
			continue;
		}
		if (LITURGY.test(text)) {
			liturgy = true;
			continue;
		}
		if (b.align === 'center') continue; // words to be sung or said, not part of the run
		if (/^[a-z("“]|[.!?]\s+\S|[,;]$/.test(text)) continue; // running words, not a label
		const line = text.replace(/\s+/g, ' ');
		if (current && current.notes.length < 2 && text.length <= 80) current.notes.push(line);
		else left.push(line); // a label with no place: kept in words for a leader
	}
	return items.length ? { type: 'order', header, items, ...(left.length ? { left } : {}) } : null;
}

// ---------------------------------------------------------------------------------------------
// The Contemporary order of worship (a Google Docs PDF, read by server/pdf-text.ts)

/** One line of the PDF as the reader gives it: left edge, type size, pieces split at wide gaps. */
export interface PdfLine {
	x: number;
	size: number;
	segments: string[];
}

/** Item names as the planner writes them: "Opening Scripture & Prayer", "Song of Response". */
const PDF_HEADING = /^[A-Z][A-Za-z'’&+/ -]{2,48}$/;
/** A song's key at the end of its line: "Build My Life - C", "You Revive Me- D", "- Ab". */
const SONG_KEY = /\s*-\s*[A-G](?:#|b|♯|♭)?m?$/;
const DOTS = /^[.…_\-=*\s]{6,}$/;
const BRACKETS = /\[([^\]]*)\]/;
/** A line of running words: lower-case or "(" start, a sentence stop inside, or a trailing stop. */
const PROSE = /^[a-z(“"]|[.!?]\s|[.,;]$/;
const SPOKEN = LITURGY;
const NUMBERED = /^\d{1,2}\.\s/;

/**
 * Read the run of service out of the Contemporary order's text lines. An item is a line at the
 * left margin: its name, then " - " and what is sung or said, and at the right edge who leads
 * it and [where]. Numbered lines under it are its songs; bullet lines (verse orders), small
 * print and anything after the dotted rule are left out. A margin line that does not read as an
 * item (a "Leader:" line, a numbered line, one too long to be a name) is left out and counted in
 * `unplaced`: the items that read are kept and the rest stays in the document's full text, never
 * a guessed item. After a spoken part at the margin only a line with a dash or someone at the
 * right edge starts an item again, so a short response is never taken for one. Null only when
 * fewer than four items read (a liturgy sheet, another layout altogether).
 */
export function parsePdfOrder(lines: PdfLine[]): ParsedOrder | null {
	if (!lines.length) return null;
	// The body type size is the most common one; smaller lines are footers and labels.
	const sizes = new Map<number, number>();
	for (const l of lines) {
		const s = Math.round(l.size);
		sizes.set(s, (sizes.get(s) ?? 0) + 1);
	}
	const body = [...sizes].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
	const main = lines.filter((l) => l.size >= body * 0.85);
	if (!main.length) return null;
	const margin = Math.min(...main.map((l) => l.x));

	const header: string[] = [];
	const items: OrderLine[] = [];
	let current: (OrderLine & { songs: string[]; detail: string }) | null = null;
	const all: (OrderLine & { songs: string[]; detail: string })[] = [];
	const left: string[] = [];
	const leave = (text: string) => void left.push(text.replace(/\s+/g, ' '));
	let spoken = false;

	for (const l of main) {
		const text = l.segments.join(' ').trim();
		if (!text) continue;
		if (DOTS.test(text)) {
			if (all.length) break;
			continue;
		}
		if (/^\[[^\]]*\]$/.test(text)) continue; // the "[Blocking]" column label
		const atMargin = Math.abs(l.x - margin) <= 3;
		if (atMargin) {
			// Who speaks next, alone on its line, or the reading's reference: both belong to the item.
			if (current && LITURGY.test(text) && !text.includes(':')) {
				spoken = true;
				continue;
			}
			if (current && REFERENCE.test(text) && current.notes.length < 2) {
				current.notes.push(text);
				continue;
			}
			const [left, ...rightParts] = l.segments;
			const dash = /^(.*?)\s+-(?:\s+|$)(.*)$/.exec(left) ?? /^(.*?)\s*-$/.exec(left);
			const name = (dash ? dash[1] : left).trim();
			const lines = SPOKEN.test(text);
			const strong = !!dash || rightParts.length > 0;
			if (!PDF_HEADING.test(name) || name.split(/\s+/).length > 6 || lines || (spoken && !strong)) {
				// A wrapped prayer or reading printed at the margin under its item is words to be
				// said, not part of the run.
				if (current && PROSE.test(text) && !lines && !NUMBERED.test(text)) continue;
				// Anything else that is not an item is left to the full text, and nothing under
				// it is hung on the item above.
				if (lines) spoken = true;
				if (all.length) leave(text);
				current = null;
				continue;
			}
			const detail = (dash?.[2] ?? '')
				.replace(/^[-\s]+/, '')
				.replace(SONG_KEY, '')
				.trim();
			let right = rightParts.join(' ').trim();
			const where = BRACKETS.exec(right)?.[1].trim() ?? '';
			right = right
				.replace(BRACKETS, '')
				.replace(/^led by\s+/i, '')
				.replace(/[\s,]+$/, '')
				.trim();
			if (right.length > 60 || where.length > 60 || detail.length > 120) {
				leave(text);
				current = null;
				continue;
			}
			spoken = false;
			const heading = name.replace(/\s+/g, ' ').toUpperCase();
			current = {
				heading,
				title: '',
				who: right,
				hymn: null,
				notes: [],
				kind: kindOf(heading),
				...(where ? { where } : {}),
				songs: [],
				detail
			};
			all.push(current);
			continue;
		}
		if (!all.length) {
			if (header.length < 6) header.push(text.replace(/\s+/g, ' '));
			continue;
		}
		// Indented lines belong to the item above, and only close under it.
		if (!current || l.x > margin + 100) continue;
		const song = /^\d{1,2}\.\s+(.+)$/.exec(text);
		if (song) {
			const title = song[1].replace(SONG_KEY, '').trim();
			if (title) current.songs.push(title);
			continue;
		}
		if (/^[○•●◦▪■□–-]\s/.test(text)) continue; // verse orders
		if (l.x >= margin + 30) continue; // a paragraph indent: a prayer or the Lord's Prayer, said not run
		if (current.notes.length < 2 && text.length <= 80) current.notes.push(text);
	}

	for (const { songs, detail, ...line } of all) {
		line.title = [detail, ...songs].filter(Boolean).join(' · ');
		items.push(line);
	}
	if (items.length < 4) return null;
	return { type: 'order', header, items, ...(left.length ? { unplaced: left.length, left } : {}) };
}

/**
 * The Traditional order of worship when only its PDF came (the Word copy is read when there is
 * one). The lines are turned into the same paragraphs the Word reader gives (a line set away
 * from the left margin is centred: hymn words, readings) and read by `parseOrder`, so both
 * formats follow one set of rules. Needs four items, so a liturgy or candle-lighting sheet is
 * never taken for the order.
 */
export function parseTraditionalPdf(lines: PdfLine[]): ParsedOrder | null {
	const main = lines.filter(
		(l) => l.segments.join('').trim() && !/^\d{1,3}$/.test(l.segments.join('').trim())
	);
	if (!main.length) return null;
	const sizes = new Map<number, number>();
	for (const l of main) sizes.set(Math.round(l.size), (sizes.get(Math.round(l.size)) ?? 0) + 1);
	const body = [...sizes].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
	const kept = main.filter((l) => l.size >= body * 0.85);
	const margin = Math.min(...kept.map((l) => l.x));
	// A heading and its title can sit closer than the reader's gap: "HYMN OF PRAISE(135) Come Thou".
	// (One with a dash, or a title like "O Little Town" after its number, parseOrder splits itself.)
	const GLUED = /^([A-Z][A-Z '’&/-]*?[A-Z](?:\s*\(\d{1,4}\))?)\s+((?:[OAI] )?["“‘]?[A-Z][a-z].*)$/;
	const WHO_END = /\s+(Chancel Choir|Choir\s*\+\s*All|Choir|Congregation|All)$/;
	/** A dashed line just under an item is the planner's direction for it, never words to sing. */
	const BULLET = /^[-–•](?:\s+|$)/;
	const blocks: DocBlock[] = kept
		.map((l) => {
			let segs = l.segments;
			const glued = / [-–—] /.test(segs[0]) ? null : GLUED.exec(segs[0]);
			if (glued) {
				const who = segs.length === 1 ? WHO_END.exec(glued[2]) : null;
				segs = [
					glued[1],
					...(who ? [glued[2].slice(0, who.index), who[1]] : [glued[2]]),
					...segs.slice(1)
				];
			}
			return { l, segs };
		})
		.map(({ l, segs }) => ({
			type: 'p' as const,
			...(BULLET.test(segs[0]) && l.x <= margin + 30
				? { text: segs.join(' ').replace(BULLET, ''), align: 'note' }
				: { text: segs.join('\t'), align: Math.abs(l.x - margin) <= 6 ? 'left' : 'center' })
		}));
	const order = parseOrder(blocks);
	return order && order.items.length >= 4 ? order : null;
}

/** The blocking chart: the first table, its first row as the column names. */
export function parseBlocking(blocks: DocBlock[]): ParsedBlocking | null {
	const table = blocks.find((b) => b.type === 'table');
	if (!table || table.type !== 'table' || table.rows.length < 2) return null;
	const width = Math.max(...table.rows.map((r) => r.length));
	const head = Array.from({ length: width }, (_, i) => {
		const h = clean(table.rows[0][i] ?? '');
		return h ? h[0] + h.slice(1).toLowerCase() : i === 1 ? 'Who' : '';
	});
	const rows = table.rows
		.slice(1)
		.map((r) => Array.from({ length: width }, (_, i) => clean(r[i] ?? '')))
		.filter((r) => r.some(Boolean));
	return rows.length ? { type: 'blocking', head, rows } : null;
}

// ---------------------------------------------------------------------------------------------
// Cues from the usual order

type Rule = [RegExp, string, JobTone[]?];

const RULES: Record<ServiceName, Rule[]> = {
	Traditional: [
		[/ON-?LINE|LIVE ?STREAM/, 'Prelude', ['stream', 'cam']],
		[/PRELUDE|PREPARATION|GATHERING MUSIC/, 'Prelude'],
		[/ANNOUNCE|^WELCOME$/, 'Welcome and announcements'],
		[/CALL TO WORSHIP|INVOCATION/, 'Call to worship'],
		[/CONFESSION/, 'Prayer of confession'],
		[/ASSURANCE|PEACE|PARDON/, 'Assurance and the peace'],
		[/ANTHEM/, 'Anthem'],
		[/DOXOLOGY|RESPONSE OF PRAISE/, 'Offering and Doxology'],
		[/MEDITATION/, ''],
		[/SERMON (?:SCRIPTURE|READING|TEXT)/, 'First reading'],
		[/SERMON|MESSAGE|HOMILY/, 'Sermon'],
		[/READING|SCRIPTURE|LESSON/, 'First reading'],
		[/HYMN OF RESPONSE|SONG OF RESPONSE/, 'Hymn of response'],
		[/AFFIRMATION|CREED/, 'Affirmation of faith'],
		[/PRAYERS OF THE PEOPLE|LORD'?’?S PRAYER/, "Prayers of the people and the Lord's Prayer"],
		[/OFFERING|OFFERTORY/, 'Offering and Doxology'],
		[/CLOSING HYMN|SENDING HYMN/, 'Closing hymn'],
		[/BENEDICTION|BLESSING|CHARGE/, 'Benediction'],
		[/POSTLUDE|CLOSING MUSIC|DEPARTING MUSIC/, 'Postlude'],
		[/HYMN|SONG|CAROLS?\b/, 'Opening hymn']
	],
	Contemporary: [
		[/COUNTDOWN/, 'Countdown'],
		[/MEDITATION/, ''],
		[/WELCOME/, 'Welcome and prayer'],
		[/SERMON (?:SCRIPTURE|READING|TEXT)/, 'Reading'],
		[/SERMON|MESSAGE/, 'Message'],
		[/READING|SCRIPTURE/, 'Reading'],
		[/RESPONSE/, 'Song of response'],
		[/PRAYER|OFFERING/, 'Prayers and offering'],
		[/BLESSING|BENEDICTION/, 'Blessing'],
		[/CLOSING/, 'Closing song'],
		[/SONG|WORSHIP|MUSIC/, 'Opening songs']
	]
};

/**
 * The usual order's cues for an item found in this week's order (none when nothing matches).
 * `usual` is the published usual order (getUsualOrders); the code order when not given.
 */
export function cuesFor(
	service: ServiceName,
	heading: string,
	usual: ServiceOrder = ORDERS[service]
): Cues {
	const found = usualItemFor(service, heading, usual);
	if (!found) return {};
	const { item, jobs } = found;
	if (!jobs) return { ...item.cues };
	return Object.fromEntries(jobs.filter((j) => item.cues[j]).map((j) => [j, item.cues[j]]));
}

/** The usual order's item a document's heading names, and the jobs its cues are for; null = none. */
export function usualItemFor(
	service: ServiceName,
	heading: string,
	usual: ServiceOrder = ORDERS[service]
): { item: OrderItem; jobs?: JobTone[] } | null {
	const rule = RULES[service]?.find(([re]) => re.test(heading.toUpperCase()));
	if (!rule || !rule[1]) return null;
	// Matched by the item's permanent id (its place in the code order), so renaming an item in
	// the usual order keeps its cues; by title for anything without one.
	const items = usual.sections.flatMap((s) => s.items);
	const id = defaultOrder(service)
		.sections.flatMap((s) => s.items)
		.find((i) => i.title === rule[1])?.id;
	const item =
		(id !== undefined && items.find((i) => i.id === id)) || items.find((i) => i.title === rule[1]);
	return item ? { item, ...(rule[2] ? { jobs: rule[2] } : {}) } : null;
}

const words = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z ]+/g, ' ')
		.split(/\s+/)
		.filter((w) => w.length > 2 && !['and', 'the', 'for', 'from'].includes(w));

/** Words too common in item names to match two items on their own ("Silent prayer"). */
const COMMON = new Set(['prayer', 'prayers', 'worship', 'people', 'service', 'silent']);

/** Do a blocking chart row's "What" and an item's heading name the same thing? */
function sameItem(what: string, heading: string): boolean {
	// The music after the sermon is not the sermon, and a chart may call the sermon the message.
	const music = /meditation/i;
	if (music.test(what) !== music.test(heading)) return false;
	const same = (s: string) => words(s).map((w) => (w === 'message' ? 'sermon' : w));
	const a = same(what),
		b = same(heading);
	if (!a.length || !b.length) return false;
	if (a[0] === b[0]) return true;
	return a.some((w) => w.length >= 6 && !COMMON.has(w) && b.includes(w));
}

/** When both name what is sung or read, they must share a word (two rows can both say "Song"). */
function sameDetail(details: string, title: string): boolean {
	const a = words(details),
		b = words(title);
	return !a.length || !b.length || a.some((w) => b.includes(w));
}

const sentence = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

/** "SONG OF PRAISE" -> "Song of praise", keeping small words like ON-LINE readable. */
export const headingLabel = (h: string) =>
	sentence(h)
		.replace(/\bon-line\b/i, 'On-line')
		.replace(
			/\b(?:(?:old|new) testament|advent|christmas|christ|easter|lord|god|gospels?|epistles?)\b/g,
			(w) => w.replace(/\b[a-z]/g, (c) => c.toUpperCase())
		);

/**
 * A planner's line that is only a label ("Scripture:", "Reading: ") has nothing to say, so it is
 * dropped; "Scripture: John 3" and a trailing empty label are kept or trimmed to what is there.
 */
export function withoutEmptyLabel(s: string): string {
	return s
		.trim()
		.replace(/(^|\s*[·;,|-]\s*)[A-Za-z][A-Za-z ]{0,24}:\s*$/, '')
		.trim();
}

/**
 * This week's order as the usual order's shape (one section), with the cues matched per item,
 * who leads and where from the blocking chart when one came. The stream's "go live" cue stays on
 * the first item that has it only.
 */
export function weekOrder(
	service: ServiceName,
	order: ParsedOrder,
	blocking?: ParsedBlocking | null,
	/** The published usual order, for the cues; the code order when not given. */
	usual: ServiceOrder = ORDERS[service],
	/** The order document's full words (worship-text.ts), for each item's own words. */
	text?: string | null
): ServiceOrder {
	const words = itemWords(text, order.items, order.readBy === 'ai');
	const whereAt = blocking ? blocking.head.findIndex((h) => /where/i.test(h)) : -1;
	const detailAt = blocking ? blocking.head.findIndex((h) => /detail/i.test(h)) : -1;
	let next = 0;
	let streamed = false;
	const items = order.items.map((line, n) => {
		const cues = cuesFor(service, line.heading, usual);
		if (cues.stream && /go live/i.test(cues.stream)) {
			if (streamed) delete cues.stream;
			streamed = true;
		}
		let where = line.where ?? '';
		// The blocking chart's row for this item, as written: every cell that says something,
		// beside its column's name. The first cell is left out: it names the item, as the title does.
		let chart: { label: string; value: string }[] | undefined;
		if (blocking) {
			for (let k = next; k < Math.min(blocking.rows.length, next + 4); k++) {
				const row = blocking.rows[k];
				if (
					sameItem(row[0] ?? '', line.heading) &&
					sameDetail(detailAt >= 0 ? (row[detailAt] ?? '') : '', line.title)
				) {
					if (!where && whereAt >= 0) where = row[whereAt] ?? '';
					chart = row
						.map((value, i) => ({ label: blocking.head[i] ?? '', value }))
						.filter((c, i) => i > 0 && c.value);
					next = k + 1;
					break;
				}
			}
		}
		const title = headingLabel(line.heading) + (line.hymn ? ` (${line.hymn})` : '');
		const detail = [line.title, ...line.notes, ...(line.directions ?? [])]
			.map(withoutEmptyLabel)
			.filter(Boolean)
			.join(' · ');
		return {
			title,
			kind: line.kind,
			cues,
			detail,
			who: line.who,
			where,
			...(line.length ? { length: line.length } : {}),
			...(words[n] ? { words: words[n]! } : {}),
			...(chart?.length ? { chart } : {})
		};
	});
	return {
		service,
		jobs: usual.jobs,
		sections: [{ title: 'This Sunday', items }]
	};
}
