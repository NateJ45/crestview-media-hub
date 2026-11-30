// What a coordinator has done of their first week. Some items tick on opening them; the rest
// the hub sees: the welcome tour finished, a meeting or news item made, a help card changed,
// a service called. Seen once, an item is recorded so the count stays true. Nothing else is
// written, nothing is emailed.
import { WEEK_ITEMS, type WeekId } from '#lib/coordinator-week.js';
import { markTour, tourStateFor } from './tours.js';

export interface CoordinatorWeek {
	done: WeekId[];
}

const did = async (db: D1Database, sql: string, who: string) =>
	!!(await db.prepare(sql).bind(who).first());

/** Null when the card has no place: put away, all done, tips off or a service being called. */
export async function coordinatorWeek(
	db: D1Database,
	person: string,
	rota: string
): Promise<CoordinatorWeek | null> {
	if (!person || !rota) return null;
	const state = await tourStateFor(db, person);
	if (state.off || state.live) return null;
	if (state.seen['week:card']?.outcomes.includes('dismissed')) return null;
	const finished = (key: string) => !!state.seen[key]?.outcomes.includes('finished');
	const done = new Set<WeekId>(WEEK_ITEMS.map((i) => i.id).filter((id) => finished(`week:${id}`)));

	const seen: Partial<Record<WeekId, () => Promise<boolean> | boolean>> = {
		tour: () => finished('tour:welcome-admin'),
		post: () =>
			did(
				db,
				`SELECT 1 FROM documents WHERE kind IN ('meeting', 'announcement') AND created_by = ? LIMIT 1`,
				rota
			),
		help: () =>
			did(
				db,
				`SELECT 1 FROM document_revisions r JOIN documents d ON d.id = r.document_id
				 WHERE d.kind = 'panic' AND r.edited_by = ? LIMIT 1`,
				rota
			),
		live: () => did(db, `SELECT 1 FROM live_runs WHERE started_by = ? LIMIT 1`, rota)
	};
	for (const [id, check] of Object.entries(seen) as [WeekId, () => Promise<boolean>][]) {
		if (done.has(id) || !(await check())) continue;
		done.add(id);
		await markTour(db, person, `week:${id}`, 1, 'finished');
	}
	return done.size === WEEK_ITEMS.length ? null : { done: [...done] };
}
