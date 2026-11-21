import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import {
	ContractError,
	MAX_SKEW_MS,
	callAction,
	checkContract,
	hmacHex,
	pullSnapshot,
	sameData,
	sign,
	verify,
	verifyHook
} from './sheet';

const SECRET = 'a'.repeat(64);
const NOW = 1_763_733_912_345;

describe('signing', () => {
	it('matches the RFC 4231 / Wikipedia HMAC-SHA256 known vector', async () => {
		expect(await hmacHex('key', 'The quick brown fox jumps over the lazy dog')).toBe(
			'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8'
		);
	});

	it('signs ts + "." + payload with the secret string as the key, like Apps Script', async () => {
		const payload = JSON.stringify({ op: 'snapshot' });
		const s = await sign(SECRET, payload, NOW);
		expect(s.ts).toBe(String(NOW));
		expect(s.payload).toBe(payload);
		const expected = createHmac('sha256', Buffer.from(SECRET, 'utf8'))
			.update(`${NOW}.${payload}`)
			.digest('hex');
		expect(s.sig).toBe(expected);
		expect(s.sig).toMatch(/^[0-9a-f]{64}$/);
	});

	it('verifies its own signature and returns the parsed payload', async () => {
		const s = await sign(SECRET, '{"a":1}', NOW);
		expect(await verify(SECRET, s, NOW + 1000)).toEqual({ ok: true, payload: { a: 1 } });
	});

	it('refuses a wrong secret, a tampered payload or a bad signature', async () => {
		const s = await sign(SECRET, '{"a":1}', NOW);
		expect(await verify('b'.repeat(64), s, NOW)).toEqual({ ok: false, reason: 'bad_signature' });
		expect(await verify(SECRET, { ...s, payload: '{"a":2}' }, NOW)).toMatchObject({
			reason: 'bad_signature'
		});
		expect(await verify(SECRET, { ...s, sig: 'zz' }, NOW)).toMatchObject({
			reason: 'bad_signature'
		});
		expect(await verify(SECRET, { ...s, sig: s.sig.toUpperCase() }, NOW)).toMatchObject({
			ok: true
		});
		expect(await verify('', s, NOW)).toMatchObject({ reason: 'bad_signature' });
	});

	it('refuses anything outside the five-minute window, either side', async () => {
		const s = await sign(SECRET, '{}', NOW);
		expect(await verify(SECRET, s, NOW + MAX_SKEW_MS)).toMatchObject({ ok: true });
		expect(await verify(SECRET, s, NOW + MAX_SKEW_MS + 1)).toEqual({
			ok: false,
			reason: 'expired'
		});
		expect(await verify(SECRET, s, NOW - MAX_SKEW_MS - 1)).toEqual({
			ok: false,
			reason: 'expired'
		});
	});

	it('refuses malformed messages', async () => {
		expect(await verify(SECRET, null, NOW)).toMatchObject({ reason: 'malformed' });
		expect(await verify(SECRET, { ts: NOW, payload: '{}', sig: '' }, NOW)).toMatchObject({
			reason: 'malformed'
		});
		expect(await verify(SECRET, { ts: '12x', payload: '{}', sig: '' }, NOW)).toMatchObject({
			reason: 'malformed'
		});
	});
});

describe('verifyHook', () => {
	const event = { event: 'changed', reason: 'onEdit', version: 'v2' };

	it('accepts a signed changed event', async () => {
		const body = JSON.stringify(await sign(SECRET, JSON.stringify(event), NOW));
		expect(await verifyHook(SECRET, body, NOW)).toEqual({ ok: true, event });
	});

	it('refuses a signed payload that is not a changed event', async () => {
		for (const p of [
			{ event: 'other', reason: 'onEdit', version: 'v' },
			{ ...event, reason: 'x' }
		]) {
			const body = JSON.stringify(await sign(SECRET, JSON.stringify(p), NOW));
			expect(await verifyHook(SECRET, body, NOW)).toEqual({ ok: false, reason: 'malformed' });
		}
	});

	it('refuses a body that is not JSON', async () => {
		expect(await verifyHook(SECRET, 'nope', NOW)).toEqual({ ok: false, reason: 'malformed' });
	});
});

describe('sameData', () => {
	it('compares only the hash, since pulledAt changes on every read', () => {
		expect(sameData('2026-11-21T14:50:58.994Z#4ea5df', '2026-11-21T14:51:07.387Z#4ea5df')).toBe(
			true
		);
		expect(sameData('2026-11-21T14:50:58.994Z#4ea5df', '2026-11-21T14:50:58.994Z#8b5e3e')).toBe(
			false
		);
		expect(sameData('v1', 'v1')).toBe(true);
		expect(sameData(null, 'v1')).toBe(false);
	});
});

describe('contract', () => {
	it('accepts the fixture and refuses an unknown contract', () => {
		expect(checkContract(structuredClone(fixture)).version).toBe(fixture.version);
		expect(() => checkContract({ ...fixture, contract: 2 })).toThrow(ContractError);
		expect(() => checkContract({ contract: 1 })).toThrow(/missing/);
	});
});

describe('pullSnapshot and callAction', () => {
	it('reads the fixture when SHEET_URL is unset', async () => {
		const snap = await pullSnapshot({ SHEET_SECRET: SECRET });
		expect(snap.people.length).toBeGreaterThan(5);
		expect(snap.services.some((s) => s.id.includes('#'))).toBe(true);
	});

	it('GETs a signed snapshot request and follows the redirect', async () => {
		const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
			const u = new URL(String(url));
			expect(init?.redirect).toBe('follow');
			expect(JSON.parse(u.searchParams.get('payload')!)).toEqual({ op: 'snapshot' });
			const v = await verify(SECRET, {
				ts: u.searchParams.get('ts'),
				payload: u.searchParams.get('payload'),
				sig: u.searchParams.get('sig')
			});
			expect(v.ok).toBe(true);
			return Response.json(fixture);
		});
		const snap = await pullSnapshot(
			{ SHEET_SECRET: SECRET, SHEET_URL: 'https://script.example/exec' },
			fetcher as typeof fetch
		);
		expect(snap.version).toBe(fixture.version);
		expect(fetcher).toHaveBeenCalledOnce();
	});

	it('turns a Sheet error reply into a thrown SheetError', async () => {
		const fetcher = async () =>
			Response.json({ ok: false, reason: 'bad_signature', message: 'no' });
		await expect(
			pullSnapshot({ SHEET_SECRET: SECRET, SHEET_URL: 'https://s.example/exec' }, fetcher)
		).rejects.toMatchObject({ name: 'SheetError', reason: 'bad_signature' });
	});

	it('POSTs a signed action as text/plain and returns the result', async () => {
		const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
			expect(init?.method).toBe('POST');
			expect(new Headers(init?.headers).get('content-type')).toMatch(/^text\/plain/);
			const v = await verify(SECRET, JSON.parse(String(init?.body)));
			expect(v).toMatchObject({ ok: true, payload: { action: 'setNote', by: 'Nathan' } });
			return Response.json({ ok: true, version: 'v9' });
		});
		const out = await callAction(
			{ SHEET_SECRET: SECRET, SHEET_URL: 'https://s.example/exec' },
			{ action: 'setNote', by: 'Nathan', id: '2026-11-29', value: 'Communion', expected: '' },
			fetcher as typeof fetch
		);
		expect(out).toEqual({ ok: true, version: 'v9' });
	});

	it('never throws from callAction', async () => {
		const fetcher = async () => {
			throw new Error('network down');
		};
		const out = await callAction(
			{ SHEET_SECRET: SECRET, SHEET_URL: 'https://s.example/exec' },
			{ action: 'setAway', by: 'Pat', id: '2026-11-29', person: 'Pat', away: true },
			fetcher
		);
		expect(out).toEqual({ ok: false, reason: 'unreachable', message: 'network down' });
		expect(
			await callAction({ SHEET_SECRET: SECRET }, { action: 'cantMakeIt', by: 'Pat', id: 'x' })
		).toMatchObject({ ok: false, reason: 'forbidden' });
	});
});
