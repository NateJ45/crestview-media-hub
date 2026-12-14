// The week-by-day phase of My Sundays.
// Pure, tested in arrival.spec.ts. (How long before the service each job arrives is in the job
// catalogue: `jobArrive`.)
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
