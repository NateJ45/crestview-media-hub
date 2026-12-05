// The push crypto against the published example (RFC 8291 section 5 and appendix A; those
// keys are public test values from the RFC), and the VAPID token (RFC 8292) checked with a
// key pair made on the spot.
import { describe, expect, it } from 'vitest';
import {
	b64url,
	encryptPayload,
	fromB64url,
	MAX_PLAINTEXT,
	pushRequest,
	validKeys,
	vapidAuthorization
} from './push-crypto';

const RFC = {
	plaintext: 'V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24',
	auth: 'BTBZMqHH6r4Tts7J_aSIgg',
	uaPublic:
		'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
	asPublic:
		'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
	asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
	salt: 'DGv6ra1nlYgDCS1FRnbzlw',
	body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
};

async function freshVapid() {
	const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
		'sign',
		'verify'
	])) as CryptoKeyPair;
	const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
	const raw = await crypto.subtle.exportKey('raw', pair.publicKey);
	return {
		pair,
		keys: { publicKey: b64url(raw), privateKey: jwk.d!, subject: 'https://hub.example' }
	};
}

describe('aes128gcm for Web Push', () => {
	it('matches the example in RFC 8291 byte for byte', async () => {
		const out = await encryptPayload(
			fromB64url(RFC.plaintext),
			{ p256dh: RFC.uaPublic, auth: RFC.auth },
			{ salt: RFC.salt, publicKey: RFC.asPublic, privateKey: RFC.asPrivate }
		);
		expect(b64url(out)).toBe(RFC.body);
		expect(new TextDecoder().decode(fromB64url(RFC.plaintext))).toBe(
			'When I grow up, I want to be a watermelon'
		);
	});

	it('uses a new key pair and salt every time', async () => {
		const keys = { p256dh: RFC.uaPublic, auth: RFC.auth };
		const a = await encryptPayload(new TextEncoder().encode('hello'), keys);
		const b = await encryptPayload(new TextEncoder().encode('hello'), keys);
		expect(b64url(a.slice(0, 16))).not.toBe(b64url(b.slice(0, 16)));
		expect(b64url(a.slice(21, 86))).not.toBe(b64url(b.slice(21, 86)));
		// header 86, then 5 bytes, the delimiter and the 16-byte tag
		expect(a.length).toBe(86 + 5 + 1 + 16);
	});

	it('refuses bad keys and a message that cannot fit', async () => {
		const good = { p256dh: RFC.uaPublic, auth: RFC.auth };
		expect(await validKeys(good)).toBe(true);
		expect(await validKeys({ p256dh: 'AAAA', auth: RFC.auth })).toBe(false);
		expect(await validKeys({ p256dh: RFC.uaPublic, auth: 'AAAA' })).toBe(false);
		expect(await validKeys({ p256dh: '***', auth: RFC.auth })).toBe(false);
		await expect(encryptPayload(new Uint8Array(MAX_PLAINTEXT + 1), good)).rejects.toThrow();
		// A 65-byte value that is not a point on the curve is refused on import.
		const off = new Uint8Array(65).fill(7);
		off[0] = 4;
		await expect(
			encryptPayload(new Uint8Array(1), { p256dh: b64url(off), auth: RFC.auth })
		).rejects.toThrow();
	});
});

describe('VAPID', () => {
	it('signs an ES256 token for the push service origin that verifies', async () => {
		const { pair, keys } = await freshVapid();
		const now = Date.parse('2026-11-29T15:00:00Z');
		const header = await vapidAuthorization('https://push.example.net/send/abc', keys, now);
		const m = /^vapid t=([^,]+), k=(.+)$/.exec(header)!;
		expect(m[2]).toBe(keys.publicKey);
		const [h, c, s] = m[1].split('.');
		const read = (x: string) => JSON.parse(new TextDecoder().decode(fromB64url(x)));
		expect(read(h)).toEqual({ typ: 'JWT', alg: 'ES256' });
		const claims = read(c);
		expect(claims.aud).toBe('https://push.example.net');
		expect(claims.sub).toBe('https://hub.example');
		expect(claims.exp - now / 1000).toBe(12 * 60 * 60);
		expect(fromB64url(s)).toHaveLength(64);
		const ok = await crypto.subtle.verify(
			{ name: 'ECDSA', hash: 'SHA-256' },
			pair.publicKey,
			fromB64url(s),
			new TextEncoder().encode(`${h}.${c}`)
		);
		expect(ok).toBe(true);
	});

	it('builds the request a push service expects', async () => {
		const { keys } = await freshVapid();
		const { url, init } = await pushRequest(
			{ endpoint: 'https://push.example.net/send/abc', p256dh: RFC.uaPublic, auth: RFC.auth },
			'{"t":"x"}',
			keys,
			{ ttl: 3600, topic: 'hub', urgency: 'high' }
		);
		expect(url).toBe('https://push.example.net/send/abc');
		const h = init.headers as Record<string, string>;
		expect(h['content-encoding']).toBe('aes128gcm');
		expect(h.ttl).toBe('3600');
		expect(h.topic).toBe('hub');
		expect(h.urgency).toBe('high');
		expect(init.method).toBe('POST');
		// Anything but 'follow' or 'manual' throws on Workers.
		expect(init.redirect).toBe('manual');
	});
});
