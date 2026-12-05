// Serving milestones: "1 year on the team", "25 Sundays", "50 Sundays", "100 Sundays". Pure rules
// over what the hub already holds (the past service days a person held a job on, from the
// mirror), never a stored date and never a birthday. Two readers share them: the person's own
// badge and moment (badges.ts, through the game layer) and the leaders' "Coming up" row, which
// says whose milestone lands on the next service day so a leader can say thanks. A volunteer
// never sees anyone else's, and nothing here ranks or counts across people.

export type MilestoneKind = 'sundays' | 'year';

export interface Milestone {
	id: string;
	kind: MilestoneKind;
	/** Sundays to reach, or years on the team. */
	n: number;
	/** The leaders' words: "25 Sundays", "1 year on the team". */
	words: string;
}

export const MILESTONES: readonly Milestone[] = [
	{ id: 'year-1', kind: 'year', n: 1, words: '1 year on the team' },
	{ id: 'sundays-25', kind: 'sundays', n: 25, words: '25 Sundays' },
	{ id: 'sundays-50', kind: 'sundays', n: 50, words: '50 Sundays' },
	{ id: 'sundays-100', kind: 'sundays', n: 100, words: '100 Sundays' }
];

/** The date `years` after `iso` (a Feb 29 start lands on Mar 1). yyyy-MM-dd in and out. */
export function anniversary(iso: string, years: number): string {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCFullYear(d.getUTCFullYear() + years);
	return d.toISOString().slice(0, 10);
}

/** Whole years since the first Sunday served, as of `today`. */
export function yearsOnTeam(first: string, today: string): number {
	if (!first || !today) return 0;
	let n = 0;
	while (anniversary(first, n + 1) <= today) n++;
	return n;
}

/**
 * Milestones that land on `onDate`, a service day the person is on the rota for. `served` is the
 * distinct past service days they held a job on, oldest first. Sundays: the one on `onDate`
 * would be the nth. A year: `onDate` is the first service day on or after the anniversary of
 * their first Sunday.
 */
export function milestonesOn(served: readonly string[], onDate: string): Milestone[] {
	const past = served.filter((d) => d < onDate);
	if (!past.length) return [];
	const first = past[0];
	const last = past[past.length - 1];
	const out: Milestone[] = [];
	for (const m of MILESTONES) {
		if (m.kind === 'sundays') {
			if (past.length + 1 === m.n) out.push(m);
		} else {
			const day = anniversary(first, m.n);
			if (onDate >= day && last < day) out.push(m);
		}
	}
	return out;
}
