// Per-person daily caps (table self_limits, migration 0138; docs/REFERENCE.md "Daily caps"). Each take is
// ONE guarded upsert, so two requests at once can never both slip past the cap. The person is
// stored only as a one-way hash, and rows older than yesterday go on the next write.
import { addDays } from './db.js';

export const SELF_LIMITS = {
	/** "Away from ... to ..." saves. */
	away: 20,
	/** New or moved push devices. */
	push: 10,
	/** Feature-use counter posts (the order page and the help cards). */
	usage: 300,
	/** Speed timing sends (`/vitals`, #lib/server/speed.ts): a phone sends a few an hour. */
	vitals: 200,
	/** "Email my leader" notes (leader-note.ts). */
	leaderNote: 5,
	/** "Stream not working?" taps from one address (stream-problem.ts). */
	stream: 6
} as const;
export type SelfLimitKind = keyof typeof SELF_LIMITS;

async function whoHash(person: string): Promise<string> {
	const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`self-limit:${person}`));
	return [...new Uint8Array(d).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Take one from today's allowance. False once the person has used it all (nothing changes). */
export async function takeSelfLimit(
	db: D1Database,
	kind: SelfLimitKind,
	person: string,
	day: string
): Promise<boolean> {
	if (!person.trim()) return false;
	const who = await whoHash(person);
	const [, take] = await db.batch([
		db.prepare(`DELETE FROM self_limits WHERE day < ?`).bind(addDays(day, -1)),
		db
			.prepare(
				`INSERT INTO self_limits (day, who, kind, n) VALUES (?1, ?2, ?3, 1)
				 ON CONFLICT (day, who, kind) DO UPDATE SET n = n + 1 WHERE n < ?4`
			)
			.bind(day, who, kind, SELF_LIMITS[kind])
	]);
	return !!take.meta?.changes;
}
