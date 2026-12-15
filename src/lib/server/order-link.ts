// The print version of a sent order (docs/SERVICE-PAGE-PLAN.md section 4 "The email"). The email's
// "Print version" button opens /go/order/<token>: no sign-in, read only. The token is signed with
// LINK_SECRET under its own domain (`order1.`) and names one send; the send's own row decides
// whether it still works (not cancelled, until 14 days after the service).
import { fromB64, hmacKey, toB64 } from './go-links.js';

const DOMAIN = 'order1.';
const enc = new TextEncoder();

/** The page works until this many days after the service. */
export const PRINT_DAYS = 14;

export async function signOrderToken(secret: string, sendId: string): Promise<string> {
	const body = toB64(enc.encode(sendId));
	const sig = await crypto.subtle.sign(
		'HMAC',
		await hmacKey(secret, 'sign'),
		enc.encode(DOMAIN + body)
	);
	return `${body}.${toB64(new Uint8Array(sig))}`;
}

/** The send's id, or null. Never writes. */
export async function verifyOrderToken(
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
