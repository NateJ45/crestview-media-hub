// Team chat on the wire (docs/CHAT-PLAN.md), kept pure so the hub's tests can check it
// (src/lib/chat-wire.spec.ts). Two things live here:
//
//  1. The nudge: {type:'chat', room, rev}. A room id and a counter, nothing else. No names, no
//     words: a screen that hears it asks the hub (which runs every read check) for the messages.
//  2. The ticket: a short signed pass the hub mints for a person who may read one room, so only
//     allowed people can even watch that room's counter. It names the room and an expiry, never a
//     person. token = base64url(JSON [1, room, expUnixSeconds]) + "." + base64url(HMAC-SHA256 over
//     "chat1." + payload), keyed with NOTIFY_SECRET (the secret the hub and this Worker already
//     share), under its own domain string so it can never stand in for any other signed value.

const enc = new TextEncoder();
const dec = new TextDecoder();
const DOMAIN = 'chat1.';
const VERSION = 1;

/** A ticket lives this long: long enough to open a room, short enough that it is not a key. */
export const TICKET_SECONDS = 120;
const MAX_TICKET = 400;
/** Room ids the hub makes: letters, digits, colon, dash, underscore, up to 100 characters. */
export const isRoomId = (v: unknown): v is string =>
	typeof v === 'string' && /^[A-Za-z0-9:_-]{1,100}$/.test(v);

/** The frame for a valid {room, rev}, else null. Whatever else the caller sent is dropped. */
export function chatNudge(body: unknown): string | null {
	const b = body as { room?: unknown; rev?: unknown } | null;
	if (!b || !isRoomId(b.room)) return null;
	if (typeof b.rev !== 'number' || !Number.isSafeInteger(b.rev) || b.rev < 0) return null;
	return JSON.stringify({ type: 'chat', room: b.room, rev: b.rev });
}

function toB64(bytes: Uint8Array): string {
	let s = '';
	for (const b of bytes) s += String.fromCharCode(b);
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64(text: string): Uint8Array<ArrayBuffer> | null {
	if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
	const std = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
	try {
		const bin = atob(std);
		const out = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
		return out;
	} catch {
		return null;
	}
}

const key = (secret: string, usage: 'sign' | 'verify') =>
	crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
		usage
	]);

/** Mint a ticket for one room. `nowMs` is for tests. */
export async function signChatTicket(
	secret: string,
	room: string,
	nowMs = Date.now()
): Promise<string> {
	const exp = Math.floor(nowMs / 1000) + TICKET_SECONDS;
	const body = toB64(enc.encode(JSON.stringify([VERSION, room, exp])));
	const sig = await crypto.subtle.sign(
		'HMAC',
		await key(secret, 'sign'),
		enc.encode(DOMAIN + body)
	);
	return `${body}.${toB64(new Uint8Array(sig))}`;
}

export type TicketResult = { ok: true; room: string } | { ok: false };

/** The room a valid, unexpired ticket is for. The signature compare is constant-time. */
export async function verifyChatTicket(
	secret: string | undefined,
	token: string,
	nowMs = Date.now()
): Promise<TicketResult> {
	const bad = { ok: false } as const;
	if (!secret || token.length > MAX_TICKET) return bad;
	const parts = token.split('.');
	if (parts.length !== 2) return bad;
	const raw = fromB64(parts[0]);
	const sig = fromB64(parts[1]);
	if (!raw || !sig || sig.length !== 32) return bad;
	const good = await crypto.subtle.verify(
		'HMAC',
		await key(secret, 'verify'),
		sig,
		enc.encode(DOMAIN + parts[0])
	);
	if (!good) return bad;
	let v: unknown;
	try {
		v = JSON.parse(dec.decode(raw));
	} catch {
		return bad;
	}
	if (
		!Array.isArray(v) ||
		v.length !== 3 ||
		v[0] !== VERSION ||
		!isRoomId(v[1]) ||
		typeof v[2] !== 'number' ||
		v[2] * 1000 <= nowMs
	)
		return bad;
	return { ok: true, room: v[1] };
}
