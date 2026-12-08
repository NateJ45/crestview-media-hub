// The no-sign-in answer to "can you cover?" (docs/REFERENCE.md "Member emails"). The email's buttons
// open /go/ask/<token>: a page with Yes and No. A GET never writes (mail scanners open links); the
// page's own POST goes through `answerRequest`, the same path as My Sundays. The token is signed with
// LINK_SECRET under its own domain (`ask1.`) and names one ask; the ask's own state and expiry decide
// whether it still works.
import { fromB64, hmacKey, toB64 } from './go-links.js';

const DOMAIN = 'ask1.';
const enc = new TextEncoder();

export async function signAskToken(secret: string, id: string): Promise<string> {
	const body = toB64(enc.encode(id));
	const sig = await crypto.subtle.sign(
		'HMAC',
		await hmacKey(secret, 'sign'),
		enc.encode(DOMAIN + body)
	);
	return `${body}.${toB64(new Uint8Array(sig))}`;
}

/** The ask's id, or null. Never writes. */
export async function verifyAskToken(
	secret: string | undefined,
	token: string
): Promise<string | null> {
	if (!secret || token.length > 300) return null;
	const [body, signature, extra] = token.split('.');
	const raw = fromB64(body ?? '');
	const sig = fromB64(signature ?? '');
	if (extra !== undefined || !raw || !sig || sig.length !== 32) return null;
	const good = await crypto.subtle.verify(
		'HMAC',
		await hmacKey(secret, 'verify'),
		sig,
		enc.encode(DOMAIN + body)
	);
	return good ? new TextDecoder().decode(raw) : null;
}
