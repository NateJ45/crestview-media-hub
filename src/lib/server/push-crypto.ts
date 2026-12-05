// Web Push with nothing but Web Crypto (no dependency): VAPID (RFC 8292, an ES256 JWT) and
// message encryption (RFC 8291 over the aes128gcm content coding of RFC 8188, one record).
// push-crypto.spec.ts checks the encryption byte for byte against the example in RFC 8291.
// Runs the same on Workers and Node. Never log a key, an endpoint or a payload.

const enc = new TextEncoder();
const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;
const RECORD_SIZE = 4096;
/** 4096 bytes minus the 86-byte header, the delimiter and the 16-byte tag (RFC 8291 s4). */
export const MAX_PLAINTEXT = 3993;
/** A VAPID token may live 24 hours at most; half of that leaves room for clock drift. */
const TOKEN_SECONDS = 12 * 60 * 60;

export function b64url(bytes: Uint8Array | ArrayBuffer): string {
	const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
	let s = '';
	for (const b of u) s += String.fromCharCode(b);
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(text: string): Uint8Array<ArrayBuffer> {
	const clean = text.trim().replace(/=+$/, '');
	if (!/^[A-Za-z0-9_+/-]*$/.test(clean)) throw new Error('Not base64url.');
	const s = atob(clean.replace(/-/g, '+').replace(/_/g, '/'));
	const out = new Uint8Array(s.length);
	for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
	return out;
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
	const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
}

/** An uncompressed P-256 point: 0x04, then x and y. */
const isPoint = (u: Uint8Array) => u.length === 65 && u[0] === 4;

function jwkFor(publicKey: Uint8Array, d?: string): JsonWebKey {
	return {
		kty: 'EC',
		crv: 'P-256',
		x: b64url(publicKey.slice(1, 33)),
		y: b64url(publicKey.slice(33, 65)),
		...(d ? { d } : {}),
		ext: true
	};
}

async function hmac(key: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>) {
	const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, [
		'sign'
	]);
	return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

/** HKDF with one expand step (every length here is 32 bytes or less). */
async function hkdf(
	salt: Uint8Array<ArrayBuffer>,
	ikm: Uint8Array<ArrayBuffer>,
	info: Uint8Array,
	length: number
) {
	const prk = await hmac(salt, ikm);
	return (await hmac(prk, concat(info, Uint8Array.of(1)))).slice(0, length);
}

/** The browser's half of a subscription, as PushSubscription.toJSON() gives it. */
export interface PushKeys {
	/** base64url of the 65-byte P-256 public key. */
	p256dh: string;
	/** base64url of the 16-byte authentication secret. */
	auth: string;
}

/**
 * True when both halves are the right shape and the public key is a point on P-256 (importing
 * it checks that), so a key that could never be sent to is refused before it is stored.
 */
export async function validKeys(keys: PushKeys): Promise<boolean> {
	try {
		const pub = fromB64url(keys.p256dh);
		if (!isPoint(pub) || fromB64url(keys.auth).length !== 16) return false;
		await crypto.subtle.importKey('raw', pub, EC, false, []);
		return true;
	} catch {
		return false;
	}
}

/**
 * The aes128gcm body for one push message. `fixed` (the sender's key pair and salt) is for
 * the RFC test vector only: every real message gets a new pair and a new salt.
 */
export async function encryptPayload(
	plaintext: Uint8Array,
	keys: PushKeys,
	fixed?: { salt: string; publicKey: string; privateKey: string }
): Promise<Uint8Array<ArrayBuffer>> {
	if (plaintext.length > MAX_PLAINTEXT) throw new Error('The push message is too long.');
	const uaPublic = fromB64url(keys.p256dh);
	const authSecret = fromB64url(keys.auth);
	if (!isPoint(uaPublic) || authSecret.length !== 16) throw new Error('Bad subscription keys.');

	// Importing checks the point is on the curve (RFC 8291 s7).
	const uaKey = await crypto.subtle.importKey('raw', uaPublic, EC, false, []);

	let asPrivate: CryptoKey;
	let asPublic: Uint8Array<ArrayBuffer>;
	if (fixed) {
		asPublic = fromB64url(fixed.publicKey);
		asPrivate = await crypto.subtle.importKey(
			'jwk',
			jwkFor(asPublic, fixed.privateKey),
			EC,
			false,
			['deriveBits']
		);
	} else {
		const pair = (await crypto.subtle.generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair;
		asPrivate = pair.privateKey;
		asPublic = new Uint8Array(
			(await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer
		);
	}
	const salt = fixed ? fromB64url(fixed.salt) : crypto.getRandomValues(new Uint8Array(16));

	const shared = new Uint8Array(
		await crypto.subtle.deriveBits(
			{ name: 'ECDH', public: uaKey } as unknown as AlgorithmIdentifier,
			asPrivate,
			256
		)
	);
	const keyInfo = concat(enc.encode('WebPush: info\0'), uaPublic, asPublic);
	const ikm = await hkdf(authSecret, shared, keyInfo, 32);
	const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
	const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

	const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
	const sealed = new Uint8Array(
		await crypto.subtle.encrypt(
			{ name: 'AES-GCM', iv: nonce },
			aes,
			// 0x02 marks the last (and only) record.
			concat(plaintext, Uint8Array.of(2))
		)
	);

	// Header: salt (16), record size (4, big endian), key id length (1), the sender's key.
	const rs = new Uint8Array(4);
	new DataView(rs.buffer).setUint32(0, RECORD_SIZE);
	return concat(salt, rs, Uint8Array.of(asPublic.length), asPublic, sealed);
}

export interface VapidKeys {
	/** base64url of the 65-byte public key (also what the browser subscribes with). */
	publicKey: string;
	/** base64url of the 32-byte private scalar. A secret. */
	privateKey: string;
	/** "mailto:..." or an https address the push service can use to reach the sender. */
	subject: string;
}

/** The Authorization header for one push service: `vapid t=<jwt>, k=<public key>`. */
export async function vapidAuthorization(
	endpoint: string,
	keys: VapidKeys,
	now = Date.now()
): Promise<string> {
	const publicKey = fromB64url(keys.publicKey);
	if (!isPoint(publicKey)) throw new Error('The VAPID public key is not a P-256 point.');
	const key = await crypto.subtle.importKey(
		'jwk',
		jwkFor(publicKey, keys.privateKey),
		{ name: 'ECDSA', namedCurve: 'P-256' },
		false,
		['sign']
	);
	const part = (o: object) => b64url(enc.encode(JSON.stringify(o)));
	const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({
		aud: new URL(endpoint).origin,
		exp: Math.floor(now / 1000) + TOKEN_SECONDS,
		sub: keys.subject
	})}`;
	// Web Crypto's ECDSA signature is r then s, which is exactly the JWS form.
	const sig = await crypto.subtle.sign(
		{ name: 'ECDSA', hash: 'SHA-256' },
		key,
		enc.encode(unsigned)
	);
	return `vapid t=${unsigned}.${b64url(sig)}, k=${b64url(publicKey)}`;
}

/** One encrypted request to a push service (RFC 8030). */
export async function pushRequest(
	sub: { endpoint: string } & PushKeys,
	payload: string,
	vapid: VapidKeys,
	opts: { ttl: number; topic?: string; urgency?: 'normal' | 'high'; now?: number }
): Promise<{ url: string; init: RequestInit }> {
	const body = await encryptPayload(enc.encode(payload), sub);
	const headers: Record<string, string> = {
		authorization: await vapidAuthorization(sub.endpoint, vapid, opts.now),
		'content-encoding': 'aes128gcm',
		'content-type': 'application/octet-stream',
		ttl: String(opts.ttl),
		urgency: opts.urgency ?? 'normal'
	};
	// Topic: an undelivered message with the same one is replaced (RFC 8030 s5.4).
	if (opts.topic) headers.topic = opts.topic;
	// Workers has no redirect: 'error' (it throws); 'manual' never follows one either.
	return { url: sub.endpoint, init: { method: 'POST', headers, body, redirect: 'manual' } };
}
