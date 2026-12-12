// A guardian looking at their child's hub opens This Sunday and its order only on a day the child
// is on (flow audit round 2, finding 5): the rows say who the child serves with, nothing else of
// the team area's live side. Every other day still needs `live.follow`, which the acting view
// never holds (ACTING_ALLOWED). `rota` is the child's own (the viewer while acting).
import { sundaysFor } from './db.js';

/** The child's day to show: the one asked for if they are on it, else their next; null if none. */
export async function childDay(
	db: D1Database,
	rota: string,
	asked: string,
	today: string
): Promise<string | null> {
	const days = (await sundaysFor(db, rota, today))
		.filter((s) => s.jobs.length || s.standby || s.learning)
		.map((s) => s.service.date.slice(0, 10));
	if (!asked) return days[0] ?? null;
	return days.includes(asked) ? asked : null;
}
