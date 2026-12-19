// "Who's away" for leaders planning a month (flow audit 2026-12-11, package 5, AV leader 9):
// Sundays down, names across, from the very `away` lists the Schedule's pickers read (each
// service row's `away`). A date with two rows (Christmas Eve) is one line. Leaders only: the
// Schedule desk is the only place that draws it, and it already holds these names.

export interface AwayMonth {
	/** Everyone away at least once, most Sundays away first, then by name. */
	people: string[];
	/** One line a date, in date order: who is away that day. */
	days: { date: string; away: string[]; why?: Record<string, string> }[];
}

/** "Pat (family wedding), Sam": names with the reasons leaders may read (away-reasons.ts). */
export const withReasons = (names: readonly string[], why: Record<string, string> = {}): string =>
	names.map((n) => (why[n] ? `${n} (${why[n]})` : n)).join(', ');

export function awayMonth(
	services: { id?: string; date: string; away: readonly string[] }[],
	/** Reasons by service row id, then name. */
	why: Record<string, Record<string, string>> = {}
): AwayMonth {
	const byDate = new Map<string, Set<string>>();
	const whyOn = new Map<string, Record<string, string>>();
	for (const s of services) {
		const d = s.date.slice(0, 10);
		const set = byDate.get(d) ?? new Set<string>();
		for (const p of s.away) if (p.trim()) set.add(p.trim());
		byDate.set(d, set);
		whyOn.set(d, { ...whyOn.get(d), ...why[s.id ?? ''] });
	}
	const count = new Map<string, number>();
	for (const set of byDate.values()) for (const p of set) count.set(p, (count.get(p) ?? 0) + 1);
	const people = [...count.keys()].sort(
		(a, b) => count.get(b)! - count.get(a)! || a.localeCompare(b)
	);
	const days = [...byDate.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([date, set]) => ({
			date,
			away: people.filter((p) => set.has(p)),
			...(Object.keys(whyOn.get(date) ?? {}).length ? { why: whyOn.get(date) } : {})
		}));
	return { people, days };
}
