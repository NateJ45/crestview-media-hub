// Away dates, hub first (docs/ROTA-MASTER-PLAN.md stage 4, docs/REFERENCE.md "Availability"): the pure
// rules. What a stored row covers, and how the hub's rows compare with the Sheet's Away column.
// Server side: src/lib/server/away-dates.ts.

/** The one switch: on only when the Worker value is exactly "on". Unset means today's Sheet-only behaviour. */
export function awayHubOn(env: { AWAY_HUB?: string }): boolean {
	return env.AWAY_HUB === 'on';
}

export type AwayKind = 'date' | 'range' | 'nth';
export type AwaySource = 'self' | 'coordinator' | 'sheet';
/** Whether the Sheet took the write that followed the hub's save. */
export type SheetState = 'pending' | 'sent' | 'refused' | 'none';

export interface AwayRow {
	id: number;
	person: string;
	kind: AwayKind;
	/** yyyy-MM-dd; null only on a standing "never the Nth Sunday". */
	from: string | null;
	to: string | null;
	/** 1 to 5 on an `nth` row. */
	week: number | null;
	setBy: string;
	setAt: string;
	source: AwaySource;
	sheet: SheetState;
	sheetReason: string | null;
}

export const WEEK_WORDS = ['1st', '2nd', '3rd', '4th', '5th'] as const;

const isSunday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay() === 0;

/** 1 for the first Sunday of its month, and so on; 0 when the date is not a Sunday. */
export function sundayOfMonth(iso: string): number {
	return isSunday(iso) ? Math.ceil(Number(iso.slice(8, 10)) / 7) : 0;
}

/** A standing wish ("never the 1st Sunday", no dates): a preference, not a day away. */
export function isWish(r: Pick<AwayRow, 'kind' | 'from'>): boolean {
	return r.kind === 'nth' && r.from === null;
}

/**
 * Whether a row makes its person away on `date`. A standing wish never does: like the Roster's
 * "never on" column it only ranks the person last in a draft.
 */
export function covers(r: Pick<AwayRow, 'kind' | 'from' | 'to' | 'week'>, date: string): boolean {
	if (r.from === null || r.to === null) return false;
	if (date < r.from || date > r.to) return false;
	return r.kind === 'nth' ? sundayOfMonth(date) === r.week : true;
}

/** A single day is exact; a stretch or a pattern gives way to a job the person already holds. */
export const isPattern = (r: Pick<AwayRow, 'kind'>) => r.kind !== 'date';

export interface DayRow {
	id: string;
	date: string;
	/** Rota names holding a job on this row. */
	on: string[];
	/** Rota names in the Sheet's Away column for this row. */
	away: string[];
}

/**
 * Who the hub's rows make away on each service row, by row id. A stretch or pattern skips a row
 * the person holds a job on ("I can't make it" is the way out of a job, so cover is found).
 */
export function hubAwayByRow(rows: DayRow[], live: AwayRow[]): Map<string, string[]> {
	const out = new Map<string, string[]>();
	if (!live.length) return out;
	for (const row of rows) {
		const names = new Set<string>();
		for (const r of live) {
			if (!covers(r, row.date)) continue;
			if (isPattern(r) && row.on.includes(r.person)) continue;
			names.add(r.person);
		}
		if (names.size) out.set(row.id, [...names]);
	}
	return out;
}

/** The standing "never" weeks each person holds in the hub, as the Roster writes them. */
export function hubWishes(live: AwayRow[]): Map<string, string[]> {
	const out = new Map<string, Set<number>>();
	for (const r of live) {
		if (!isWish(r) || !r.week) continue;
		out.set(r.person, (out.get(r.person) ?? new Set()).add(r.week));
	}
	return new Map(
		[...out].map(([p, weeks]) => [p, [...weeks].sort().map((w) => WEEK_WORDS[w - 1])])
	);
}

export type Difference =
	/** The hub says away, the Sheet's Away column does not. */
	| {
			kind: 'hub-only';
			rowId: string;
			date: string;
			person: string;
			sheet: SheetState;
			/** The hub row behind it: a single day can be ended from the check, a stretch cannot. */
			awayId: number;
			awayKind: AwayKind;
	  }
	/** The Sheet says away, the hub holds nothing for that day. */
	| { kind: 'sheet-only'; rowId: string; date: string; person: string; endedInHub: boolean }
	/** The "never on" weeks differ between the hub and the Roster. */
	| { kind: 'wishes'; person: string; hub: string[]; sheet: string[] };

/**
 * Every place the hub and the Sheet disagree, in date order then by name. Nothing is changed by
 * this: a coordinator settles each one. `ended` is the hub rows a person or coordinator ended,
 * so a Sheet-only day can say it was taken back in the hub.
 */
export function differences(
	rows: DayRow[],
	live: AwayRow[],
	ended: Pick<AwayRow, 'person' | 'kind' | 'from' | 'to' | 'week'>[],
	people: { rota: string; never: string[] }[]
): Difference[] {
	const hub = hubAwayByRow(rows, live);
	const out: Difference[] = [];
	const sorted = [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
	for (const row of sorted) {
		const h = hub.get(row.id) ?? [];
		const s = [...new Set(row.away.map((a) => a.trim()).filter(Boolean))];
		for (const person of [...h].sort()) {
			if (s.includes(person)) continue;
			const from = live.find((r) => r.person === person && covers(r, row.date));
			if (!from) continue;
			out.push({
				kind: 'hub-only',
				rowId: row.id,
				date: row.date,
				person,
				sheet: from.sheet,
				awayId: from.id,
				awayKind: from.kind
			});
		}
		for (const person of [...s].sort()) {
			if (h.includes(person)) continue;
			out.push({
				kind: 'sheet-only',
				rowId: row.id,
				date: row.date,
				person,
				endedInHub: ended.some((r) => r.person === person && covers(r, row.date))
			});
		}
	}
	const wishes = hubWishes(live);
	for (const p of [...people].sort((a, b) => a.rota.localeCompare(b.rota))) {
		const h = wishes.get(p.rota) ?? [];
		const s = WEEK_WORDS.filter((w) => p.never.includes(w));
		if (h.join() !== s.join()) out.push({ kind: 'wishes', person: p.rota, hub: h, sheet: s });
	}
	return out;
}

export function countDifferences(d: Difference[]) {
	return {
		hubOnly: d.filter((x) => x.kind === 'hub-only').length,
		sheetOnly: d.filter((x) => x.kind === 'sheet-only').length,
		wishes: d.filter((x) => x.kind === 'wishes').length
	};
}
