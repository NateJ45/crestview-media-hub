// Academy numbers on chat profiles (docs/CHAT-NEXT-PLAN.md 1c; Nathan, 2026-12-05, "Everything, for
// everyone": level, XP and earned badges show on chat profiles, replacing the own-numbers-only rule
// for chat profiles only). Derived by the game layer's own functions (`loadXp`, never stored here).
// Still never: a leaderboard, sorting people by XP, a "not yet" badge on someone else, lost XP, red.
// The caller passes only keys it already resolved among the people chat may draw (`chatPeople`), so
// the directory's cuts (hidden profiles, young people while chatMinors is off) have been applied.
// Kept for ten minutes in the Worker: these are many reads for a number that moves slowly.
import { badgeById } from '#lib/badges.js';
import type { GameCard } from '#lib/chat-roles.js';
import { MEMBER_BADGES } from '#lib/chat-roles.js';
import { todayIso } from './db.js';
import { personKey } from './person-key.js';
import { accessByEmail } from './sign-in-access.js';
import { loadXp, readXpSeen } from './xp.js';

const TTL_MS = 10 * 60_000;
const cache = new Map<string, { at: number; card: GameCard | null }>();
/** At most this many people in one call (a screenful of the people column). */
export const MAX_CARDS = 12;

/** For tests: forget the kept cards. */
export function forgetGameCards(): void {
	cache.clear();
}

async function one(
	db: D1Database,
	key: string,
	adminEmails: string | undefined,
	now: Date
): Promise<GameCard | null> {
	// Off the Roster (a grant-only person) has no Roster row and so no Academy numbers here.
	const row = await db
		.prepare(`SELECT email FROM people WHERE rota = ?`)
		.bind(key)
		.first<{ email: string }>();
	if (!row?.email) return null;
	const who = await accessByEmail(db, row.email, adminEmails);
	if (!who) return null;
	const person = personKey({ role: who.role, rota: who.name, user: null });
	const [profile, seen] = await Promise.all([
		loadXp({}, db, { person, rota: who.name, roles: who.roles, today: todayIso(now) }),
		readXpSeen(db, person)
	]);
	// Newest first: badges not yet celebrated, then by when they were celebrated (last is newest).
	const order = seen?.badges ?? [];
	const earned = [...profile.earned].sort((a, b) => {
		const ia = order.indexOf(a);
		const ib = order.indexOf(b);
		return (ib === -1 ? Infinity : ib) - (ia === -1 ? Infinity : ia);
	});
	return {
		level: profile.level.def.level,
		title: profile.level.def.title,
		xp: profile.total,
		badges: earned.flatMap((id) => {
			const b = badgeById(id);
			return b ? [{ id, name: b.name, tier: b.tier }] : [];
		})
	};
}

/**
 * Game cards by person key. `full` keeps every badge (the profile card); otherwise the newest
 * three (the member card). Never throws: a failed read leaves that person out.
 */
export async function gameCards(
	db: D1Database,
	keys: readonly string[],
	opts: { adminEmails?: string; full?: boolean; now?: Date } = {}
): Promise<Map<string, GameCard>> {
	const now = opts.now ?? new Date();
	const out = new Map<string, GameCard>();
	for (const key of [...new Set(keys)].slice(0, MAX_CARDS)) {
		let hit = cache.get(key);
		if (!hit || now.getTime() - hit.at > TTL_MS) {
			hit = {
				at: now.getTime(),
				card: await one(db, key, opts.adminEmails, now).catch(() => null)
			};
			cache.set(key, hit);
		}
		if (hit.card)
			out.set(
				key,
				opts.full ? hit.card : { ...hit.card, badges: hit.card.badges.slice(0, MEMBER_BADGES) }
			);
	}
	return out;
}
