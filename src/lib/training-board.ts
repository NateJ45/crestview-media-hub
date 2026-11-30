// The Training board (/admin/training?view=board): one job at a time, three stages read from
// the same Training tab values the table shows. Moves go only up, and only through the
// Sunday sign-off path (signOff in server/training-paths.ts), so the rules live here, pure.
import type { Stage } from './stage-board.js';
import type { StepKind } from './training-paths.js';

export type TrainingStage = 'not' | 'learning' | 'trained';

export const TRAINING_STAGES: Stage[] = [
	{ id: 'not', label: 'Not started', sem: 'stage-not', hint: 'Not on a Sunday with this job yet' },
	{
		id: 'learning',
		label: 'Learning',
		sem: 'stage-learning',
		hint: 'Shadowing, or with someone beside them'
	},
	{ id: 'trained', label: 'Trained', sem: 'stage-trained', hint: 'Can do it alone' }
];

const RANK: Record<TrainingStage, number> = { not: 0, learning: 1, trained: 2 };
export const isTrainingStage = (v: unknown): v is TrainingStage =>
	typeof v === 'string' && v in RANK;

/** The column a Training tab value sits in. Blank and "Not trained" are not started. */
export function stageOfLevel(level: string): TrainingStage {
	const l = level.trim();
	return l === 'Trained' ? 'trained' : l === 'Training' ? 'learning' : 'not';
}

/** Only up: the Training tab is never lowered by a sign-off. */
export const canMoveUp = (from: TrainingStage, to: TrainingStage) => RANK[to] > RANK[from];

/** The Sunday steps that make the sign-off for a move, best first. */
export function stepKindsFor(to: TrainingStage): StepKind[] {
	if (to === 'trained') return ['alone'];
	if (to === 'learning') return ['shadow', 'beside'];
	return [];
}

export type BoardCheck = { ok: true; kinds: StepKind[] } | { ok: false; message: string };

/** Is this move allowed for someone whose Training tab says `level` now? */
export function checkBoardMove(level: string, to: unknown): BoardCheck {
	if (!isTrainingStage(to)) return { ok: false, message: 'That is not a column on this board.' };
	const from = stageOfLevel(level);
	if (!canMoveUp(from, to))
		return {
			ok: false,
			message: 'The board only moves people up. To correct a mistake, change it on the table.'
		};
	return { ok: true, kinds: stepKindsFor(to) };
}

/** The most recent Sunday on or before this yyyy-MM-dd date (the default for a sign-off). */
export function lastSunday(today: string): string {
	const d = new Date(`${today}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() - d.getUTCDay());
	return d.toISOString().slice(0, 10);
}
