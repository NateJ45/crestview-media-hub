// What a leader has done of their first week, out of the steps they can do. Some tick on opening
// them; the rest the hub sees: the welcome tour finished, a meeting or news item made, a help card
// changed, a service called. Seen once, an item is recorded so the count stays true. Nothing else is
// written, nothing is emailed.
import type { AnyRole } from '#lib/capabilities.js';
import { weekItemsFor, type WeekId } from '#lib/coordinator-week.js';
import { markTour, tourStateFor } from './tours.js';

export interface CoordinatorWeek {
	/** The steps that are theirs, in order. */
	items: WeekId[];
	done: WeekId[];
}

const did = async (db: D1Database, sql: string, who: string) =>
	!!(await db.prepare(sql).bind(who).first());

/** Null when the card has no place: put away, all theirs done, tips off or a service being called. */
export async function coordinatorWeek(
	db: D1Database,
	person: string,
	rota: string,
	roles: readonly AnyRole[]
): Promise<CoordinatorWeek | null> {
	const items = weekItemsFor(roles).map((i) => i.id);
	if (!person || !rota || !items.length) return null;
	const state = await tourStateFor(db, person);
	if (state.off || state.live) return null;
	if (state.seen['week:card']?.outcomes.includes('dismissed')) return null;
	const finished = (key: string) => !!state.seen[key]?.outcomes.includes('finished');
	const done = new Set<WeekId>(items.filter((id) => finished(`week:${id}`)));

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
	// The open checks are independent: asked together, then each new one recorded once.
	const open = (Object.entries(seen) as [WeekId, () => Promise<boolean> | boolean][]).filter(
		([id]) => items.includes(id) && !done.has(id)
	);
	const results = await Promise.all(open.map(([, check]) => check()));
	const fresh = open.filter((_, i) => results[i]).map(([id]) => id);
	for (const id of fresh) done.add(id);
	await Promise.all(fresh.map((id) => markTour(db, person, `week:${id}`, 1, 'finished')));
	return done.size === items.length ? null : { items, done: [...done] };
}
