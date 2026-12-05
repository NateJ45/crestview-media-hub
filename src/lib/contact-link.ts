// A sign-up's contact as a link: a bare email address (no ?, #, quotes or anything that could
// carry cc, bcc or a body into a mail link) or a phone number. Used by the sign-up check
// (`contactKind`) and the leaders' enquiry panel.

/** Letters, digits and . _ + - before the @; a domain with a dot after it. Nothing else. */
const BARE_EMAIL = /^[\p{L}\p{N}._+-]+@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.[\p{L}]{2,}$/u;

export function isBareEmail(s: string): boolean {
	return BARE_EMAIL.test(s.trim());
}

/**
 * The link for a contact: `mailto:` with the bare address only, `tel:` with the digits, or null
 * when neither can be made. An older stored contact with anything after the address links to
 * the address alone.
 */
export function contactHref(contact: string): string | null {
	const c = contact.trim();
	if (c.includes('@')) {
		const address = c.split(/[?#]/)[0];
		return isBareEmail(address) ? `mailto:${address}` : null;
	}
	const digits = c.replace(/[^\d+]/g, '');
	return digits ? `tel:${digits}` : null;
}
