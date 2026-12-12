// Shared shot ticks (migration 0179, docs/REFERENCE.md "Shoot board"). The ONLY writer of
// `shoot_shot_ticks`. Anyone holding a live claim on the shoot may tick or untick, so the crew sees
// what is already got ("Got by Sam"). The person is ALWAYS `locals.rota`, never a form field.
//
// Ticking is one guarded INSERT (the person must hold a live claim on the shoot, and the unique
// partial index allows one live tick per shoot and shot key), so two people ticking the same shot
// at once cannot both win. Unticking archives the row; nothing is deleted. Audit rows hold ids
// only. Nothing goes to the Sheet and nobody is emailed.
import { parseShotList, allShots } from '#lib/shot-list.js';
import { audit } from './db.js';
import { holderFirst } from './guest-names.js';

export interface ShotTick {
	shootId: string;
	key: string;
	/** The rota name: first-name it before it leaves the server. */
	person: string;
	at: string;
}

export type TickOutcome =
	| { ok: true; on: boolean }
	| { ok: false; reason: 'no-claim' | 'unknown' | 'taken' | 'missing'; by?: string };

export const TICK_WORDS: Record<Exclude<TickOutcome, { ok: true }>['reason'], string> = {
	'no-claim': 'You need a spot on this shoot to tick shots off.',
	unknown: 'That shot is not on the list any more.',
	taken: 'Someone just ticked that one.',
	missing: 'That shoot is not on the board any more.'
};

interface TickRow {
	shoot_id: string;
	item_key: string;
	person: string;
	ticked_at: string;
}

/** The live ticks of these shoots (one query), by shoot id. */
export async function ticksForShoots(
	db: D1Database,
	shootIds: readonly string[]
): Promise<Map<string, ShotTick[]>> {
	const out = new Map<string, ShotTick[]>();
	const ids = [...new Set(shootIds)];
	if (!ids.length) return out;
	const { results } = await db
		.prepare(
			`SELECT shoot_id, item_key, person, ticked_at FROM shoot_shot_ticks
			 WHERE archived_at IS NULL AND shoot_id IN (${ids.map(() => '?').join(',')})
			 ORDER BY ticked_at`
		)
		.bind(...ids)
		.all<TickRow>();
	for (const r of results) {
		const list = out.get(r.shoot_id) ?? [];
		list.push({ shootId: r.shoot_id, key: r.item_key, person: r.person, at: r.ticked_at });
		out.set(r.shoot_id, list);
	}
	return out;
}

/** What a page may hold: the shot key to the first name who got it, and whether it was this person. */
export function tickView(
	ticks: readonly ShotTick[] | undefined,
	me: string,
	/** First names for people off the rota (guest-names.ts), so their key never leaves the server. */
	names: ReadonlyMap<string, string> = new Map()
): Record<string, { who: string; mine: boolean }> {
	const out: Record<string, { who: string; mine: boolean }> = {};
	for (const t of ticks ?? [])
		out[t.key] = { who: holderFirst(t.person, names), mine: !!me && t.person === me };
	return out;
}

async function shootBrief(db: D1Database, shootId: string): Promise<string | null> {
	const r = await db
		.prepare(`SELECT brief FROM shoots WHERE id = ? AND status != 'archived'`)
		.bind(shootId)
		.first<{ brief: string }>();
	return r ? r.brief : null;
}

/**
 * Tick (`on`) or untick a shot. The key must be one the shoot's brief has now. A tick someone
 * else already made is refused with `taken` and their name (the page then shows "Got by ...").
 */
export async function setShotTick(
	db: D1Database,
	shootId: string,
	key: string,
	on: boolean,
	person: string,
	now = new Date()
): Promise<TickOutcome> {
	const brief = await shootBrief(db, shootId);
	if (brief === null) return { ok: false, reason: 'missing' };
	if (!allShots(parseShotList(brief)).some((s) => s.key === key))
		return { ok: false, reason: 'unknown' };
	if (!person.trim()) return { ok: false, reason: 'no-claim' };
	const at = now.toISOString();
	if (on) {
		let r: D1Result | null = null;
		try {
			r = await db
				.prepare(
					`INSERT INTO shoot_shot_ticks (shoot_id, item_key, person, ticked_at)
				 SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (
				   SELECT 1 FROM shoot_claims WHERE shoot_id = ?1 AND person = ?3 AND archived_at IS NULL)`
				)
				.bind(shootId, key, person, at)
				.run();
		} catch {
			// The unique index refused it: someone else holds this shot.
		}
		if (!r || !r.meta.changes) {
			const held = await db
				.prepare(
					`SELECT person FROM shoot_shot_ticks WHERE shoot_id = ? AND item_key = ? AND archived_at IS NULL`
				)
				.bind(shootId, key)
				.first<{ person: string }>();
			if (held) return { ok: false, reason: 'taken', by: held.person };
			return { ok: false, reason: 'no-claim' };
		}
		await audit(db, person, 'shoot.tick', { id: shootId, on: true });
		return { ok: true, on: true };
	}
	const r = await db
		.prepare(
			`UPDATE shoot_shot_ticks SET archived_at = ?3
			 WHERE shoot_id = ?1 AND item_key = ?2 AND archived_at IS NULL AND EXISTS (
			   SELECT 1 FROM shoot_claims WHERE shoot_id = ?1 AND person = ?4 AND archived_at IS NULL)`
		)
		.bind(shootId, key, at, person)
		.run();
	if (!r.meta.changes) {
		const held = await db
			.prepare(
				`SELECT 1 AS x FROM shoot_claims WHERE shoot_id = ? AND person = ? AND archived_at IS NULL`
			)
			.bind(shootId, person)
			.first();
		// Already unticked is fine (a double tap); no claim is the only refusal.
		return held ? { ok: true, on: false } : { ok: false, reason: 'no-claim' };
	}
	await audit(db, person, 'shoot.tick', { id: shootId, on: false });
	return { ok: true, on: false };
}
