// Hub events, the D1 side (README "Hub integrations"). Producers (one file each, one exported
// function) return `HubEvent`s; `runHubEvents` runs the ones whose switch is on, from the pull only,
// and stores each new event once in the outbox (`hub_events`, unique `key`). The chat build
// drains it: `takeHubEvents` hands the open ones over and `markHubEventsTaken` stamps them after
// they are posted with postHubLine. Never throws; a producer that fails is skipped and the rest run.
// Nothing here is emailed or pushed, and no event holds a person's name or a secret.
import { cleanHubEvent, type HubEvent } from '#lib/hub-events.js';

/** What every producer gets. `env` is read by name only (`envText`); `fetch` is a fake in tests. */
export interface ProducerCtx {
	db: D1Database;
	env: Record<string, unknown>;
	now: Date;
	fetch: typeof fetch;
}

export type Producer = (ctx: ProducerCtx) => Promise<HubEvent[]>;

/** Small producer memory in `hub_state` (when it last looked, a peak so far). */
export async function getState(db: D1Database, key: string): Promise<string | null> {
	const r = await db
		.prepare('SELECT value FROM hub_state WHERE key = ?1')
		.bind(key)
		.first<{ value: string }>()
		.catch(() => null);
	return r?.value ?? null;
}

export async function setState(
	db: D1Database,
	key: string,
	value: string,
	now = new Date()
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO hub_state (key, value, at) VALUES (?1, ?2, ?3)
			 ON CONFLICT (key) DO UPDATE SET value = ?2, at = ?3`
		)
		.bind(key, value.slice(0, 2000), now.toISOString())
		.run();
}

/** True when `key` was looked at less than `ms` ago (so a producer can rest between pulls). */
export async function recently(
	db: D1Database,
	key: string,
	ms: number,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare('SELECT at FROM hub_state WHERE key = ?1')
		.bind(key)
		.first<{ at: string }>()
		.catch(() => null);
	return !!r && now.getTime() - Date.parse(r.at) < ms;
}

/** Store events, each only if its key is new. Returns how many were new. */
export async function storeHubEvents(db: D1Database, events: HubEvent[]): Promise<number> {
	let added = 0;
	for (const raw of events.slice(0, 50)) {
		const e = cleanHubEvent(raw);
		if (!e) continue;
		const res = await db
			.prepare(
				`INSERT OR IGNORE INTO hub_events (key, kind, room, subject, text, href, at)
				 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
			)
			.bind(e.key, e.kind, e.room, e.subject ?? '', e.text, e.href ?? '', e.at)
			.run();
		added += res.meta.changes ?? 0;
	}
	return added;
}

/** Events not yet turned into lines, oldest first (for the chat build). Never throws. */
export async function takeHubEvents(
	db: D1Database,
	limit = 20
): Promise<(HubEvent & { id: number })[]> {
	const { results } = await db
		.prepare(
			`SELECT id, key, kind, room, subject, text, href, at FROM hub_events
			 WHERE taken_at IS NULL ORDER BY id LIMIT ?1`
		)
		.bind(Math.max(1, Math.min(limit, 100)))
		.all<HubEvent & { id: number }>()
		.catch(() => ({ results: [] as (HubEvent & { id: number })[] }));
	return results;
}

/** Stamp events as posted. */
export async function markHubEventsTaken(
	db: D1Database,
	ids: number[],
	now = new Date()
): Promise<void> {
	for (const id of ids.slice(0, 100))
		await db
			.prepare('UPDATE hub_events SET taken_at = ?2 WHERE id = ?1 AND taken_at IS NULL')
			.bind(id, now.toISOString())
			.run();
}
