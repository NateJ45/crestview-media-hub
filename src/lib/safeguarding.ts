// Safeguarding training dates (docs/REFERENCE.md "Safeguarding training dates"). For leaders and adults who
// serve with under-18s the hub keeps ONLY three things per person: a training name (from a
// leader-edited list), the date it was done and the date it runs out. No certificate numbers,
// check results, documents or notes, and the words never say what the church requires: the
// policy is the church's, the hub only keeps dates. Read and written with `safeguarding.manage`
// only (src/lib/server/safeguarding.ts). Pure rules here; calm words, never red.

/** "Due soon" starts this many days before a date runs out. */
export const DUE_SOON_DAYS = 60;

export const NAME_MAX = 60;

export type DateState = 'current' | 'soon' | 'lapsed';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function validDay(s: string): boolean {
	if (!DAY.test(s)) return false;
	const d = new Date(`${s}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** A training name: one line, trimmed, 1 to NAME_MAX characters; null when it is not usable. */
export function cleanName(s: string): string | null {
	const t = s.replace(/\s+/g, ' ').trim();
	return t.length >= 1 && t.length <= NAME_MAX ? t : null;
}

function daysBetween(from: string, to: string): number {
	return Math.round(
		(new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86400000
	);
}

/** Where an expiry date stands today. The expiry day itself still counts as current. */
export function dateState(expires: string, today: string): DateState {
	const left = daysBetween(today, expires);
	if (left < 0) return 'lapsed';
	return left <= DUE_SOON_DAYS ? 'soon' : 'current';
}

/** Calm words for the state: "Runs out in 20 days", "Ran out 3 days ago". Never red, no policy. */
export function stateWords(expires: string, today: string): string {
	const left = daysBetween(today, expires);
	const n = Math.abs(left);
	const days = `${n} ${n === 1 ? 'day' : 'days'}`;
	if (left < 0) return `Ran out ${days} ago`;
	if (left === 0) return 'Runs out today';
	return left <= DUE_SOON_DAYS ? `Runs out in ${days}` : 'Up to date';
}

/** The default list a church starts from; leaders edit it. Names only, no policy wording. */
export const DEFAULT_TRAININGS = ['Safeguarding course', 'Refresher'] as const;

export interface SafeguardingDate {
	id: string;
	/** Rota name. */
	person: string;
	trainingId: string;
	training: string;
	doneOn: string;
	expiresOn: string;
}

/** The "Needs you" summary: who has a date that is soon or lapsed (first names, counts). */
export interface DueSummary {
	soon: string[];
	lapsed: string[];
}

export function summarise(rows: readonly SafeguardingDate[], today: string): DueSummary {
	const soon = new Set<string>();
	const lapsed = new Set<string>();
	// A person's latest date per training is the one that counts, so a renewal clears the row.
	const latest = new Map<string, SafeguardingDate>();
	for (const r of rows) {
		const k = `${r.person}\u0000${r.trainingId}`;
		const cur = latest.get(k);
		if (!cur || r.expiresOn > cur.expiresOn) latest.set(k, r);
	}
	for (const r of latest.values()) {
		const s = dateState(r.expiresOn, today);
		if (s === 'lapsed') lapsed.add(r.person);
		else if (s === 'soon') soon.add(r.person);
	}
	return { soon: [...soon].sort(), lapsed: [...lapsed].sort() };
}
