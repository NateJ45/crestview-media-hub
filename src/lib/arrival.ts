// How long before the service each job arrives, and the week-by-day phase of My Sundays.
// Pure, tested in arrival.spec.ts.
import type { JobInfo } from './team.js';

/**
 * Minutes before the service starts, per job. These come from the role guides; change them
 * here when the guides change. A checklist's own "arrive" minutes, when a coordinator set them, still win
 * (src/lib/server/team-sundays.ts); this is the fallback and the rule of thumb.
 */
export const ARRIVE_MINUTES: Record<JobInfo['role'], number> = {
	Sound: 60,
	ProPresenter: 45,
	Stream: 45,
	Camera: 30,
	// Photo and Video cover both services: the same lead time as a camera.
	Photo: 30,
	Video: 30
};

/**
 * Where the week is for your next Sunday, in church time:
 * - `day`: it is today;
 * - `close`: one to three days to go (Thursday to Saturday before a Sunday): arrive by, checklist;
 * - `early`: four to seven days to go (Sunday after one, Monday to Wednesday): what is coming;
 * - `later`: further off, or nothing on the rota.
 */
export type WeekPhase = 'day' | 'close' | 'early' | 'later';

export function weekPhase(today: string, date: string | null | undefined): WeekPhase {
	if (!date) return 'later';
	const days = Math.round(
		(Date.parse(`${date.slice(0, 10)}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 864e5
	);
	if (days <= 0) return 'day';
	if (days <= 3) return 'close';
	if (days <= 7) return 'early';
	return 'later';
}

/** "Wednesday": the planner sends the order of worship then (the Gmail import). */
export const ORDER_ARRIVES = 'Wednesday';
