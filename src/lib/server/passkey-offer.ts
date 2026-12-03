// The passkey offer card on My Sundays: the facts behind `offerPasskey`
// (src/lib/passkey-offer.ts). "Not now" is a home mark (`passkey-later`, table home_marks):
// per person, never on the device, only ever moved forward. Reading never throws: with any
// doubt there is no card.
import { offerPasskey } from '#lib/passkey-offer.js';
import { getMark, moveMarkForward } from './home-marks.js';

export async function passkeyOfferFor(
	db: D1Database,
	who: { userId: string | undefined; person: string; shared: boolean },
	now = new Date()
): Promise<boolean> {
	if (who.shared || !who.userId || !who.person) return false;
	try {
		const [row, later] = await Promise.all([
			db
				.prepare(`SELECT count(*) AS n FROM passkey WHERE userId = ?`)
				.bind(who.userId)
				.first<{ n: number }>(),
			getMark(db, who.person, 'passkey-later')
		]);
		return offerPasskey({
			shared: who.shared,
			passkeys: row?.n ?? 0,
			laterAt: later?.at ?? null,
			now
		});
	} catch {
		return false;
	}
}

/** "Not now": the card stays away for 30 days from this moment. */
export const passkeyLater = (db: D1Database, person: string, now = new Date()) =>
	moveMarkForward(db, person, 'passkey-later', '', now);
