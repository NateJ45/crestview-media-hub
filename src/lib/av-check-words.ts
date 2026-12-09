// Words for the Schedule check (step A3, docs/REFERENCE.md "AV rota in the hub"): the Today card
// and the /admin/rota-check page. Calm words only: a difference is something to look at, never an
// error, never red. Pure, so the spec can read every sentence.

export const AV_AREA_WORDS = {
	sundays: 'Sundays',
	people: 'Roster',
	training: 'Training',
	setup: 'Setup',
	specials: 'Special services'
} as const;
export type AvAreaKey = keyof typeof AV_AREA_WORDS;

export interface OverlapView {
	checkedAt: string;
	total: number;
	counts: Record<AvAreaKey, number>;
	cleanSince: string | null;
	hubSince: string | null;
}

/** Whole days from `since` to `now` (0 on the first day). */
export function daysSince(since: string, now: number): number {
	const t = new Date(since).getTime();
	return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((now - t) / 86_400_000));
}

/** "Clean for 3 days", "Clean since today", "4 places differ", "Not checked yet". */
export function overlapFigure(o: OverlapView | null, now: number): string {
	if (!o) return 'Not checked yet';
	if (o.total > 0) return `${o.total} ${o.total === 1 ? 'place differs' : 'places differ'}`;
	if (!o.cleanSince) return 'Clean';
	const d = daysSince(o.cleanSince, now);
	return d === 0 ? 'Clean since today' : `Clean for ${d} ${d === 1 ? 'day' : 'days'}`;
}

/** The areas that differ, in words: "2 in Sundays, 1 in Roster". */
export function areaWords(o: OverlapView): string {
	return (Object.keys(AV_AREA_WORDS) as AvAreaKey[])
		.filter((a) => o.counts[a] > 0)
		.map((a) => `${o.counts[a]} in ${AV_AREA_WORDS[a]}`)
		.join(', ');
}

/** The headline: "Clean since Mon, Dec 7, 9:05 PM", else the figure. */
export function overlapLead(
	o: OverlapView | null,
	day: (iso: string) => string,
	now: number
): string {
	if (o && o.total === 0 && o.cleanSince) return `Clean since ${day(o.cleanSince)}`;
	return overlapFigure(o, now);
}

/** The sentence under the headline. */
export function overlapLine(o: OverlapView | null): string {
	if (!o) return 'The first check runs at the next sync from the Sheet.';
	if (o.hubSince)
		return 'The hub keeps the AV rota now and the Sheet is a frozen copy, so differences are expected. They only matter if anyone goes back to the Sheet.';
	if (o.total === 0)
		return o.cleanSince
			? "The Sheet and the hub's copy of the AV rota have agreed at every check since then."
			: "The Sheet and the hub's copy of the AV rota agree.";
	return `At the last check they differed: ${areaWords(o)}. The clean run starts again once they agree.`;
}
