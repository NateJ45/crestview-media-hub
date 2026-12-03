// The calm passkey offer on My Sundays ("Sign in faster on this device"). Pure: the rule for
// when the card may show. The server reads the three facts (src/lib/server/passkey-offer.ts);
// the card itself still checks that this browser can do it before drawing anything.

/** "Not now" keeps the card away this long. */
export const PASSKEY_LATER_DAYS = 30;

const DAY_MS = 86_400_000;

/**
 * Whether to offer a passkey: never on a shared session, never to someone who has one, and
 * not within 30 days of "Not now". A mark that cannot be read as a time counts as no mark.
 */
export function offerPasskey(i: {
	shared: boolean;
	passkeys: number;
	/** ISO instant of the last "Not now", or null. */
	laterAt: string | null;
	now: Date;
}): boolean {
	if (i.shared || i.passkeys > 0) return false;
	if (!i.laterAt) return true;
	const at = Date.parse(i.laterAt);
	if (Number.isNaN(at)) return true;
	return i.now.getTime() - at >= PASSKEY_LATER_DAYS * DAY_MS;
}
