// The one list an order of service is drawn from (docs/FEATURE-RULES.md "Order"): the same lines for
// a volunteer reading, a leader changing it, the print sheet and the live page. Pure. A line holds
// the start (worked out, never stored), length, item and key, who leads and a note per team, plus
// what the opened item shows: booth cues, the planner's own words and the blocking chart's row.
import type { Cues, ItemKind, ServiceOrder } from './content/order.js';
import { NOTE_WORDS, type SentRow } from './order-send.js';
import { NOTE_TEAMS } from './service-order.js';
import { clockWords, lengthWords, totalWords } from './service-order-edit.js';
import type { JobTone } from './team.js';
import type { PageDoc } from './server/worship-docs.js';

/** Where the order on the page came from, the first that exists: planned here, a plan, her file, the usual. */
export type OrderFrom = 'hub' | 'planning-center' | 'document' | 'usual' | 'none';

/** One service's order as everyone reads it. What this viewer may not read is already left out. */
export interface OrderView {
	/** `${serviceId}|${service}`: the same key the leaders' part uses. */
	key: string;
	serviceId: string;
	service: string;
	title: string;
	/** "9:00 am", or null when the service has no time. */
	time: string | null;
	/** Minutes after midnight it starts; null without a time. */
	startAt: number | null;
	from: OrderFrom;
	/** When it was shown, changed or received; null for the usual order. */
	at: string | null;
	/** The planner's file was read by a computer: "check it". */
	byAi: boolean;
	/** Lines of the file that could not be placed. */
	unplaced: number;
	/** The leader's words from a recent change to the usual order. */
	changed: string;
	order: ServiceOrder | null;
	/** The viewer's own jobs on this service: their cue shows under the item. */
	mine: JobTone[];
	/** The files that came for it, with their words; empty for a viewer who may not read them. */
	docs: PageDoc[];
}

export interface OrderLine extends SentRow {
	id: string;
	/** 1-based place in the order. */
	n: number;
	kind: ItemKind;
	/** This week's own words under the item's name ("Hymn 2"). */
	detail: string;
	cues: Cues;
	words?: string;
	chart?: { label: string; value: string }[];
}

const secondsOf = (o: ServiceOrder) =>
	o.sections.reduce((n, s) => n + s.items.reduce((m, i) => m + (i.length ?? 0), 0), 0);

/**
 * Every line in order, with its running start: drawn on the first line and wherever the clock has
 * moved, so items with no length do not repeat one time. With no lengths there are no starts.
 */
export function linesOf(order: ServiceOrder | null, startAt: number | null): OrderLine[] {
	if (!order) return [];
	const timed = secondsOf(order) > 0;
	let secs = 0;
	let n = 0;
	let moved = true;
	return order.sections.flatMap((s) =>
		s.items.map((i): OrderLine => {
			const start =
				!timed || !moved
					? ''
					: startAt === null
						? `+${lengthWords(secs) || '0:00'}`
						: clockWords(startAt + secs / 60);
			secs += i.length ?? 0;
			moved = !!i.length;
			n++;
			return {
				id: i.id ?? String(n - 1),
				n,
				section: s.title,
				start,
				length: lengthWords(i.length ?? 0),
				title: i.title,
				key: i.key ?? '',
				who: [i.who, i.where].filter(Boolean).join(', '),
				notes: NOTE_TEAMS.filter((t) => (i.notes?.[t] ?? '').trim()).map((t) => ({
					team: NOTE_WORDS[t],
					text: i.notes![t]!.trim()
				})),
				kind: i.kind,
				detail: i.detail ?? '',
				cues: i.cues,
				...(i.words ? { words: i.words } : {}),
				...(i.chart?.length ? { chart: i.chart } : {})
			};
		})
	);
}

/** "1 h 4 min, ending about 10:04 am", or '' with no lengths. */
export function orderTotal(order: ServiceOrder | null, startAt: number | null): string {
	const secs = order ? secondsOf(order) : 0;
	if (!secs) return '';
	const end = startAt === null ? '' : `, ending about ${clockWords(startAt + secs / 60)}`;
	return `${totalWords(secs)}${end}`;
}

/** The line starts a new part of the service, so its heading is drawn above it. */
export const startsSection = (lines: readonly { section: string }[], i: number) =>
	!!lines[i].section && (i === 0 || lines[i - 1].section !== lines[i].section);

/** "Contemporary, 9:00 am". */
export const viewWords = (v: Pick<OrderView, 'title' | 'time'>) =>
	v.time ? `${v.title}, ${v.time}` : v.title;

/** Which columns a list draws: one with nothing in it is left out. */
export interface OrderCols {
	start: boolean;
	length: boolean;
	who: boolean;
	notes: boolean;
}

export const colsOf = (lines: readonly OrderLine[]): OrderCols => {
	const length = lines.some((l) => l.length);
	return {
		start: length,
		length,
		who: lines.some((l) => l.who),
		notes: lines.some((l) => l.notes.length)
	};
};

/** The list's columns as CSS: wide has notes beside, middle under the item, narrow stacks. */
export function gridStyle(c: OrderCols): string {
	const lead = [...(c.start ? ['start'] : []), ...(c.length ? ['len'] : [])];
	const who = c.who ? ['who'] : [];
	const widths: Record<string, string> = {
		start: '4.5rem',
		len: '3.5rem',
		title: 'minmax(0, 1.4fr)',
		who: 'minmax(0, 8rem)',
		notes: 'minmax(0, 1fr)'
	};
	const row = (cells: string[]) => `"${cells.join(' ')}"`;
	const widthsOf = (cells: string[]) => cells.map((x) => widths[x]).join(' ');
	const wide = [...lead, 'title', ...who, ...(c.notes ? ['notes'] : [])];
	const mid = [...lead, 'title', ...who];
	const under = (cell: string) => row([...lead.map(() => '.'), cell, ...who.map(() => cell)]);
	const timed = lead.length > 0;
	return [
		`--cw: ${widthsOf(wide)}`,
		`--aw: ${row(wide)} ${under('cue').replace(/"$/, c.notes ? ' cue"' : '"')}`,
		`--cm: ${widthsOf(mid)}`,
		`--am: ${row(mid)} ${under('notes')} ${under('cue')}`,
		`--cn: ${timed ? '4rem ' : ''}minmax(0, 1fr)`,
		`--an: ${timed ? '"start title" "len who" ". notes" ". cue"' : '"title" "who" "notes" "cue"'}`
	].join('; ');
}
