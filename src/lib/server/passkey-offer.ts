// Sign-ins counted for the one passkey offer (src/lib/passkey-offer.ts). Nothing else counted
// them: session rows go at sign-out and expiry. One home_marks row per ACCOUNT (person
// "account:<user id>", key "sign-ins"), written by the sign-in hook (auth.ts); it stops
// counting once past the offer, so its time stays put from then on.
import { offerPasskey, PASSKEY_OFFER_SIGN_IN } from '#lib/passkey-offer.js';

const account = (userId: string) => `account:${userId}`;

export async function noteSignIn(db: D1Database, userId: string, now = new Date()): Promise<void> {
	await db
		.prepare(
			`INSERT INTO home_marks (person, key, value, at) VALUES (?, 'sign-ins', '1', ?)
			 ON CONFLICT (person, key) DO UPDATE
			 SET value = CAST(value AS INTEGER) + 1, at = excluded.at
			 WHERE CAST(value AS INTEGER) <= ?`
		)
		.bind(account(userId), now.toISOString(), PASSKEY_OFFER_SIGN_IN)
		.run();
}

/** When to date the offer, or null for no offer. Reading never throws: in doubt, nothing. */
export async function passkeyOfferFor(
	db: D1Database,
	who: { userId: string | undefined; shared: boolean }
): Promise<{ at: string } | null> {
	if (who.shared || !who.userId) return null;
	try {
		const mark = await db
			.prepare(`SELECT value, at FROM home_marks WHERE person = ? AND key = 'sign-ins'`)
			.bind(account(who.userId))
			.first<{ value: string; at: string }>();
		const signIns = Number(mark?.value ?? 0);
		if (!mark || signIns !== PASSKEY_OFFER_SIGN_IN) return null;
		const row = await db
			.prepare(`SELECT count(*) AS n FROM passkey WHERE userId = ?`)
			.bind(who.userId)
			.first<{ n: number }>();
		return offerPasskey({ shared: who.shared, passkeys: row?.n ?? 0, signIns })
			? { at: mark.at }
			: null;
	} catch {
		return null;
	}
}
