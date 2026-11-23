// "Get set up" (the first-run card on My Sundays): remembered per person in D1 (first_run,
// migration 0029), never in the browser, so it follows them to a new phone. Steps are only
// ever added; "Not now" puts the card away for good. The person is always locals.rota.
import { isFirstRunStep, type FirstRunState, type FirstRunStep } from '#lib/first-run.js';

export async function firstRunFor(db: D1Database, rota: string): Promise<FirstRunState> {
	const r = await db
		.prepare(`SELECT done, dismissed_at FROM first_run WHERE rota = ?`)
		.bind(rota)
		.first<{ done: string; dismissed_at: string | null }>();
	if (!r) return { done: [], dismissed: false };
	let done: FirstRunStep[] = [];
	try {
		const v = JSON.parse(r.done);
		if (Array.isArray(v)) done = v.filter(isFirstRunStep);
	} catch {
		// A spoiled row: start from nothing rather than fail the page.
	}
	return { done, dismissed: !!r.dismissed_at };
}

/** Tick one step (a repeat is a no-op). Returns the new state. */
export async function markStep(
	db: D1Database,
	rota: string,
	step: FirstRunStep,
	now = new Date()
): Promise<FirstRunState> {
	const cur = await firstRunFor(db, rota);
	if (cur.done.includes(step)) return cur;
	const done = [...cur.done, step];
	await db
		.prepare(
			`INSERT INTO first_run (rota, done, updated_at) VALUES (?, ?, ?)
			 ON CONFLICT (rota) DO UPDATE SET done = excluded.done, updated_at = excluded.updated_at`
		)
		.bind(rota, JSON.stringify(done), now.toISOString())
		.run();
	return { ...cur, done };
}

/** "Show Get set up again" (/my/settings): no steps ticked and not put away. Nothing deleted. */
export async function resetFirstRun(
	db: D1Database,
	rota: string,
	now = new Date()
): Promise<FirstRunState> {
	await db
		.prepare(`UPDATE first_run SET done = '[]', dismissed_at = NULL, updated_at = ? WHERE rota = ?`)
		.bind(now.toISOString(), rota)
		.run();
	return { done: [], dismissed: false };
}

/** "Not now": the card stays away. */
export async function dismissFirstRun(
	db: D1Database,
	rota: string,
	now = new Date()
): Promise<void> {
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO first_run (rota, dismissed_at, updated_at) VALUES (?, ?, ?)
			 ON CONFLICT (rota) DO UPDATE SET dismissed_at = COALESCE(first_run.dismissed_at, excluded.dismissed_at), updated_at = excluded.updated_at`
		)
		.bind(rota, at, at)
		.run();
}
