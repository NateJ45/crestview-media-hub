// The numbers band (`figures` block, home): which totals a page may show, and what each is.
// Two come from the bench the rota already makes public on /av (trainings complete and under
// way, added up across the AV jobs: one person trained on two jobs counts twice, so the words
// say "trainings", never "people"); two are fixed facts from the team lists (jobs a newcomer can
// try, teams). Totals only, never a name, and nothing here reads a person's own rota history.
import { TEAM_INFO, PUBLIC_TEAMS } from '#lib/content/teams.js';
import { jobInUse } from '#lib/catalog.js';
import type { FiguresBlock, LiveData } from './types';

/** Totals behind the bench rows. */
export function figuresFrom(bench: readonly { trained: number; learning: number }[]): {
	trained: number;
	learning: number;
} {
	return {
		trained: bench.reduce((n, r) => n + r.trained, 0),
		learning: bench.reduce((n, r) => n + r.learning, 0)
	};
}

/** Jobs a newcomer can pick on the Try form, across the three teams ("any band" is no job). */
export const JOBS_TO_TRY = PUBLIC_TEAMS.reduce(
	(n, t) => n + TEAM_INFO[t].jobs.filter((j) => j !== 'band' && jobInUse(j)).length,
	0
);

export type FigureRow = { key: string; label: string; value: number };

/** The rows that can be drawn now: a live total that is missing or zero leaves its row out. */
export function figureRows(block: FiguresBlock, live: LiveData): FigureRow[] {
	const out: FigureRow[] = [];
	for (const [i, it] of block.items.entries()) {
		const value =
			it.figure === 'jobs'
				? JOBS_TO_TRY
				: it.figure === 'teamCount'
					? PUBLIC_TEAMS.length
					: live.figures?.[it.figure];
		if (value && value > 0 && it.label.trim())
			out.push({ key: `${it.figure}-${i}`, label: it.label, value });
	}
	return out;
}
