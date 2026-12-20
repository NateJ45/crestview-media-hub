// Insights (/my/insights, docs/REFERENCE.md "Insights"): the person's own numbers and the team's
// year as counts. Pure, so the rules are tested without a page (insights.spec.ts).
//
// Two halves with two different rules (Nathan, 2026-12-09):
// - "You" is the person's own numbers only. The one place another person appears is "Often
//   beside you": first names, a short list in alphabetical order, never a count or a ranking word,
//   and nothing at all for someone under 18 (the server leaves it out).
// - "The team" is counts only. No function here returns a name for it, and nothing in it can be
//   traced back to one person (no "busiest", no shares, no per-person rows).
// Never red, never a streak, nothing that counts down, never an away date.
import { NOT_NEEDED, type Service } from '#lib/rota-types.js';
import { orderedServiceIds } from './service-sort.js';
import { allSlots, serviceSlots } from '#lib/slots.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { firstNames } from '#lib/next-sunday.js';

type Row = Pick<Service, 'id' | 'date' | 'special' | 'slots'>;

const held = (v: string | undefined): string => {
	const n = (v ?? '').trim();
	return n && n !== NOT_NEEDED ? n : '';
};
const dayOf = (r: Row) => r.date.slice(0, 10);
const isOn = (r: Row, rota: string) => allSlots(r.slots).some((k) => held(r.slots[k]) === rota);

/** The past service days (any service, specials included) this person held a job on, oldest first. */
export function servedDates(rows: readonly Row[], rota: string, today: string): string[] {
	const name = rota.trim();
	if (!name) return [];
	const out = new Set<string>();
	for (const r of rows) if (dayOf(r) < today && isOn(r, name)) out.add(dayOf(r));
	return [...out].sort();
}

/** A special service's numbers are its own, never the seats' service. */
const SPECIALS = 'Special services';

export interface ServiceSplit {
	/** Words from SLOT_INFO: "Traditional", "Contemporary", "Both services". */
	name: string;
	count: number;
}

/**
 * Which services the person served this year: a day on a Traditional job counts once for
 * Traditional, and so on. Photo and Video cover both services, so they are their own line.
 */
export function servicesServed(rows: readonly Row[], rota: string, today: string): ServiceSplit[] {
	const name = rota.trim();
	const year = today.slice(0, 4);
	const days = new Map<string, Set<string>>();
	for (const r of rows) {
		const d = dayOf(r);
		if (!name || !d.startsWith(year) || d >= today) continue;
		for (const k of allSlots(r.slots)) {
			if (held(r.slots[k]) !== name) continue;
			const s = r.special ? SPECIALS : SLOT_INFO[k].service;
			days.set(s, (days.get(s) ?? new Set()).add(d));
		}
	}
	return [...orderedServiceIds(true), 'Both services', SPECIALS]
		.map((n) => ({ name: n, count: days.get(n)?.size ?? 0 }))
		.filter((s) => s.count > 0);
}

/**
 * "Often beside you": up to `limit` first names of the people who held a job on the same past
 * service days this year, picked by days shared, then shown in alphabetical order so the list
 * never reads as a ranking. No counts leave this function.
 */
export function besideYou(rows: readonly Row[], rota: string, today: string, limit = 5): string[] {
	const name = rota.trim();
	if (!name) return [];
	const year = today.slice(0, 4);
	const past = rows.filter((r) => dayOf(r).startsWith(year) && dayOf(r) < today);
	const mine = new Set(past.filter((r) => isOn(r, name)).map(dayOf));
	const shared = new Map<string, Set<string>>();
	for (const r of past) {
		const d = dayOf(r);
		if (!mine.has(d)) continue;
		for (const k of allSlots(r.slots)) {
			const who = held(r.slots[k]);
			if (!who || who === name) continue;
			shared.set(who, (shared.get(who) ?? new Set()).add(d));
		}
	}
	const picked = [...shared]
		.sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))
		.slice(0, limit)
		.map(([who]) => who);
	const label = firstNames(past.flatMap((r) => allSlots(r.slots).map((k) => held(r.slots[k]))));
	return [...new Set(picked.map(label))].filter(Boolean).sort((a, b) => a.localeCompare(b));
}

export interface AheadShare {
	/** Served days this year with an "I'll be there" stored before the day. */
	said: number;
	/** Served days this year. */
	of: number;
}

/** How often "I'll be there" came ahead: own confirmations against own served days this year. */
export function aheadOf(
	rows: readonly Row[],
	rota: string,
	today: string,
	confirmations: readonly { service_id: string; at: string }[]
): AheadShare {
	const name = rota.trim();
	const year = today.slice(0, 4);
	const ahead = new Set<string>();
	const byId = new Map(rows.map((r) => [r.id, dayOf(r)]));
	for (const c of confirmations) {
		const d = byId.get(c.service_id);
		if (d && c.at.slice(0, 10) < d) ahead.add(d);
	}
	const served = servedDates(rows, name, today).filter((d) => d.startsWith(year));
	return { said: served.filter((d) => ahead.has(d)).length, of: served.length };
}

export interface TeamYear {
	year: number;
	/** Past regular service days this year. */
	sundays: number;
	/** Of those, the days with every needed job filled. */
	fullyCovered: number;
	/** Jobs held on those days, Photo and Video included: the "together" total. */
	jobsDone: number;
	/** People who held at least one job this year (a count). */
	served: number;
	/**
	 * People whose first Sunday ever was this year (a count). Null while the rota holds nothing
	 * from before this year, when everyone would look new.
	 */
	newThisYear: number | null;
}

/** The team's year so far, counts only. */
export function teamYear(rows: readonly Row[], today: string): TeamYear {
	const year = today.slice(0, 4);
	const first = new Map<string, string>();
	const days = new Map<string, { needed: number; open: number }>();
	const people = new Set<string>();
	let jobsDone = 0;
	for (const r of rows) {
		const d = dayOf(r);
		if (d >= today) continue;
		for (const k of allSlots(r.slots)) {
			const who = held(r.slots[k]);
			if (who && (!first.has(who) || d < first.get(who)!)) first.set(who, d);
		}
		if (r.special || !d.startsWith(year)) continue;
		const day = days.get(d) ?? { needed: 0, open: 0 };
		for (const k of serviceSlots(r.slots)) {
			const v = (r.slots[k] ?? '').trim();
			if (v === NOT_NEEDED) continue;
			day.needed++;
			if (!v) day.open++;
		}
		days.set(d, day);
		for (const k of allSlots(r.slots)) {
			const who = held(r.slots[k]);
			if (!who) continue;
			jobsDone++;
			people.add(who);
		}
	}
	return {
		year: Number(year),
		sundays: days.size,
		fullyCovered: [...days.values()].filter((d) => d.needed > 0 && d.open === 0).length,
		jobsDone,
		served: people.size,
		newThisYear: rows.some((r) => dayOf(r) < `${year}-01-01`)
			? [...first.values()].filter((d) => d.startsWith(year)).length
			: null
	};
}

/** "1 Sunday", "3 Sundays". */
export const sundaysWord = (n: number) => `${n} ${n === 1 ? 'Sunday' : 'Sundays'}`;
