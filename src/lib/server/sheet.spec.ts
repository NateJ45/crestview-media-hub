import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { ContractError, callAction, checkContract, fixtureSnapshot, sameData } from './sheet';
import { memoryD1 } from './d1-sqlite.testutil';
import { getService } from './db';
import { seedRota } from './rota-seed.testutil';

const SECRET = 'a'.repeat(64);
const NOW = 1_763_733_912_345;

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
		expect(await callAction({}, { action: 'cantMakeIt', by: 'Pat', id: 'x' })).toMatchObject({
			ok: false,
			reason: 'forbidden'
		});
	});
});
