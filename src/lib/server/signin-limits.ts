// Fixed-window counters for the sign-in pages, in D1 (migrations/0010_signin_code.sql).
// Keys are hashes (kind + SHA-256 of the email or network address), never the value itself.
// Better Auth's own rate limiter only runs for requests through its router; the hub's
// sign-in forms call auth.api directly, so these are the limits that apply to them.

export interface Rule {
	max: number;
	/** Window length in seconds. */
	window: number;
}

export const LIMITS = {
	/** Sign-in emails per address (checked only for Roster people, inside sendMagicLink). */
	sendPerEmail: { max: 5, window: 60 * 60 },
	/** Sign-in emails sent to one guardian's inbox for their children (every child and every link
	 *  together), checked inside sendMagicLink once a link resolves. */
	sendPerGuardian: { max: 8, window: 60 * 60 },
	/** Sign-in emails asked for from one network (a church building shares one). */
	sendPerIp: { max: 30, window: 60 * 60 },
	/** Codes typed from one network. */
	codePerIp: { max: 30, window: 60 * 10 },
	/** Wrong codes per address since the last email; same for every address, on the rota or not. */
	wrongPerEmail: { max: 5, window: 60 * 10 },
	/** Wrong codes per address in an hour. A new email does not reset this one, so asking again
	 *  and again cannot buy endless guesses. */
	wrongPerEmailHour: { max: 10, window: 60 * 60 },
	/** A leader's "Send me a test of each" on /admin/emails (email-samples.ts): a few an hour. */
	testMailPerPerson: { max: 3, window: 60 * 60 },
	/** One email's own test from its control page. */
	testOnePerPerson: { max: 12, window: 60 * 60 }
} as const satisfies Record<string, Rule>;

export type LimitKind =
	| 'send-email'
	| 'send-guardian'
	| 'send-ip'
	| 'code-ip'
	| 'wrong'
	| 'wrong-hour'
	| 'test-mail'
	| 'test-one-mail';

export async function limitKey(kind: LimitKind, value: string): Promise<string> {
	const bytes = await crypto.subtle.digest(
		'SHA-256',
		new TextEncoder().encode(`${kind}:${value.trim().toLowerCase()}`)
	);
	const hex = [...new Uint8Array(bytes).slice(0, 16)]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
	return `${kind}:${hex}`;
}

/** Counts one use. True while the count in this window is within `rule.max`. */
export async function hit(db: D1Database, key: string, rule: Rule, now = Date.now()) {
	const start = now - rule.window * 1000;
	const row = await db
		.prepare(
			`INSERT INTO signin_limits (key, count, window_start) VALUES (?1, 1, ?2)
			 ON CONFLICT(key) DO UPDATE SET
			   count = CASE WHEN window_start <= ?3 THEN 1 ELSE count + 1 END,
			   window_start = CASE WHEN window_start <= ?3 THEN ?2 ELSE window_start END
			 RETURNING count`
		)
		.bind(key, now, start)
		.first<{ count: number }>();
	// Old rows are only clutter; clear them now and then (one in about twenty calls).
	if (Math.random() < 0.05) {
		await db
			.prepare(`DELETE FROM signin_limits WHERE window_start < ?`)
			.bind(now - 86_400_000)
			.run();
	}
	return (row?.count ?? 1) <= rule.max;
}

/** The count in the current window, without adding to it. */
export async function used(db: D1Database, key: string, rule: Rule, now = Date.now()) {
	const row = await db
		.prepare(`SELECT count FROM signin_limits WHERE key = ? AND window_start > ?`)
		.bind(key, now - rule.window * 1000)
		.first<{ count: number }>();
	return row?.count ?? 0;
}

export async function reset(db: D1Database, key: string) {
	await db.prepare(`DELETE FROM signin_limits WHERE key = ?`).bind(key).run();
}
