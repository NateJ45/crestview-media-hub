// The extra addresses a leader types for the month-ahead summary (docs/REFERENCE.md "Leader alerts";
// Setup C12 in the Sheet today). The only reader and writer of `mail_extra`. Ended, never deleted;
// audit rows carry counts only.
import { isBareEmail } from '#lib/contact-link.js';

export const EXTRA_MAX = 10;

export async function listExtra(db: D1Database): Promise<{ id: number; address: string }[]> {
	const { results } = await db
		.prepare(`SELECT id, address FROM mail_extra WHERE ended_at IS NULL ORDER BY id`)
		.all<{ id: number; address: string }>();
	return results;
}

/** Replace the list with what was typed (one a line, or commas). Nothing changes on a bad entry. */
export async function saveExtra(
	db: D1Database,
	typed: string,
	now = new Date()
): Promise<{ ok: true; count: number } | { ok: false; message: string }> {
	const wanted = [
		...new Set(
			typed
				.split(/[\s,;]+/)
				.map((a) => a.trim().toLowerCase())
				.filter(Boolean)
		)
	];
	if (wanted.length > EXTRA_MAX) return { ok: false, message: `At most ${EXTRA_MAX} addresses.` };
	if (wanted.some((a) => !isBareEmail(a) || a.length > 200))
		return { ok: false, message: 'One of those is not an email address.' };
	const have = await listExtra(db);
	const at = now.toISOString();
	const statements = [
		...have
			.filter((h) => !wanted.includes(h.address))
			.map((h) => db.prepare(`UPDATE mail_extra SET ended_at = ? WHERE id = ?`).bind(at, h.id)),
		...wanted
			.filter((a) => !have.some((h) => h.address === a))
			.map((a) =>
				db.prepare(`INSERT INTO mail_extra (address, added_at) VALUES (?, ?)`).bind(a, at)
			)
	];
	if (statements.length) await db.batch(statements);
	return { ok: true, count: wanted.length };
}
