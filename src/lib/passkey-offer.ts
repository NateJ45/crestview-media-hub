// The one quiet offer to set up a passkey: a line in For you after a person's third sign-in,
// gone at their fourth. Never a card on home, never a pop-up. Pure: the rule only; the server
// counts sign-ins (src/lib/server/passkey-offer.ts). Settings always has the passkey row.

/** The sign-in the offer belongs to. */
export const PASSKEY_OFFER_SIGN_IN = 3;

/** Never on a shared computer, never to someone who has one, and only that once. */
export function offerPasskey(i: { shared: boolean; passkeys: number; signIns: number }): boolean {
	return !i.shared && i.passkeys === 0 && i.signIns === PASSKEY_OFFER_SIGN_IN;
}
