// Pure helpers for the AV page's control room (ControlRoomBlock.svelte): the signal path's lanes
// and the live counts shown beside a job. No DOM here, so the numbers can be tested.
import type { ControlRoomBlock, LiveData } from './types.js';

type Stage = ControlRoomBlock['stages'][number];
export type Lane = { name: string; nodes: { stage: Stage; col: number }[] };

/** Columns a lane of `n` nodes uses on the four-column path: the last node always sits in the
 * last column, so every lane ends at the same edge and the hairline runs through any gap. */
export function laneColumns(n: number): number[] {
	if (n <= 0) return [];
	if (n === 1) return [1];
	if (n === 2) return [1, 4];
	if (n === 3) return [1, 2, 4];
	return Array.from({ length: n }, (_, i) => Math.min(i + 1, 4));
}

/**
 * Group the stages into lanes: consecutive stages with the same `lane` words share one. A stage
 * with no lane words joins the lane before it (or starts the first one).
 */
export function lanesOf(stages: readonly (Stage & { lane?: string })[]): Lane[] {
	const groups: { name: string; stages: Stage[] }[] = [];
	for (const s of stages) {
		const name = (s.lane ?? '').trim();
		const last = groups.at(-1);
		if (last && (name === '' || name === last.name)) last.stages.push(s);
		else groups.push({ name, stages: [s] });
	}
	return groups.map((g) => {
		const cols = laneColumns(g.stages.length);
		return { name: g.name, nodes: g.stages.map((stage, i) => ({ stage, col: cols[i] })) };
	});
}

/** The live counts for a job, or null when the bench has nothing for it (nothing is drawn then). */
export function countsFor(
	bench: LiveData['bench'] | undefined,
	key: string
): { trained: number; learning: number; wanted: boolean } | null {
	const row = bench?.find((b) => b.key === key);
	if (!row) return null;
	return { trained: row.trained, learning: row.learning, wanted: row.trained < 3 };
}
