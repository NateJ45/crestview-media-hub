// "Your reports, last 30 days" on the help door: the signed-in person's OWN fault reports, so
// they can see whether anyone is looking at them. One query, no names (not even their own).
// The person is always `locals.rota`, passed in by the load; never a request value.
import type { FaultState } from '#lib/faults.js';

export const MY_REPORT_DAYS = 30;
const MAX_ROWS = 20;

export interface MyReport {
	id: string;
	/** The words the person (or the card outcome) wrote. */
	what: string;
	/** The item it was about, when one was named. */
	gear: string | null;
	/** When it was sent (ISO). */
	sentAt: string;
	state: FaultState;
}

/**
 * Reports this person sent in the last 30 days, newest first, archived ones left out. A help
 * card's "This fixed it" is stored as a fixed fault by the same person; it is the person's own
 * note, not something a leader fixed, so it is not listed.
 */
export async function myReports(
	db: D1Database,
	person: string,
	now = new Date()
): Promise<MyReport[]> {
	const since = new Date(now.getTime() - MY_REPORT_DAYS * 86_400_000).toISOString();
	const { results } = await db
		.prepare(
			`SELECT f.id, f.what, f.state, f.created_at, g.name AS gear_name
			 FROM faults f LEFT JOIN gear g ON g.id = f.gear_id
			 WHERE f.person = ?1 AND f.created_at >= ?2 AND f.archived_at IS NULL
			   AND NOT (f.state = 'fixed' AND f.updated_by = ?1)
			 ORDER BY f.created_at DESC, f.id LIMIT ?3`
		)
		.bind(person, since, MAX_ROWS)
		.all<{
			id: string;
			what: string;
			state: string;
			created_at: string;
			gear_name: string | null;
		}>();
	return results.map((r) => ({
		id: r.id,
		what: r.what,
		gear: r.gear_name,
		sentAt: r.created_at,
		state: r.state as FaultState
	}));
}
