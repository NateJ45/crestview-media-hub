import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import {
	ContractError,
	MAX_SKEW_MS,
	callAction,
	checkContract,
	hmacHex,
	fixtureSnapshot,
	sameData,
	sign,
	verify
} from './sheet';
import { memoryD1 } from './d1-sqlite.testutil';
import { getService } from './db';
import { seedRota } from './rota-seed.testutil';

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

describe('fixtureSnapshot', () => {
	it('is the contract-checked placeholder rota', () => {
		const snap = fixtureSnapshot();
		expect(snap.people.length).toBeGreaterThan(5);
		expect(snap.services.some((s) => s.id.includes('#'))).toBe(true);
	});
});

describe('callAction', () => {
	it('answers a rota write from the hub, with the guarded shape', async () => {
		const db = memoryD1();
		await seedRota(db);
		const id = fixtureSnapshot().services[0].id;
		const was = (await getService(db, id))!;
		const out = await callAction(
			{ DB: db },
			{ action: 'setNote', by: 'Sam', id, value: 'Communion', expected: was.note }
		);
		expect(out).toMatchObject({ ok: true });
		const stale = await callAction(
			{ DB: db },
			{ action: 'setNote', by: 'Sam', id, value: 'Other', expected: 'not what is there' }
		);
		expect(stale).toMatchObject({ ok: false });
	});

	it('never throws, and refuses with no database', async () => {
		expect(
			await callAction({ SHEET_SECRET: SECRET }, { action: 'cantMakeIt', by: 'Pat', id: 'x' })
		).toMatchObject({ ok: false, reason: 'forbidden' });
	});
});
