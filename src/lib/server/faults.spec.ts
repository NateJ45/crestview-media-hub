// Faults over the real migrations (node:sqlite), placeholder names only: the "Needs you" rows
// carry the reporter's first name, and a reporter hears in For you, in the hub only, when their
// own fault is marked Fixed.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { KIND_META } from '#lib/notices.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { reportFault, setFaultArchived, setFaultState, stoppingFaults } from './faults';
import { FOR_YOU_SOURCES, forYou, type ForYouViewer } from './for-you';
import { addGear } from './search/seed.testutil';
import { PUSH_SOURCES } from './push';

const NOW = new Date('2026-11-21T10:00:00.000Z');
const LATER = new Date('2026-11-22T10:00:00.000Z');
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	await addGear(db, 'cam2', 'Camera 2', 'The side camera');
});

const report = async (person: string, gearId: string | null = 'cam2') => {
	const r = await reportFault(
		db,
		person,
		{ gearId, what: 'No picture', stopping: 'yes', service: '' },
		{ now: NOW }
	);
	if (!r.ok) throw new Error('report refused');
	return r.id;
};
const viewer = (rota: string, now = LATER.toISOString()): ForYouViewer => ({
	rota,
	roles: ['volunteer', 'av:member'] as AnyRole[],
	today: '2026-11-22',
	now
});
const fixedKeys = async (v: ForYouViewer) =>
	(await forYou(db, v)).items.filter((i) => i.kind === 'fault-fixed');

describe('stoppingFaults', () => {
	it('carries the id, the reporter first name only and the time', async () => {
		const id = await report('Sam Placeholder');
		const rows = await stoppingFaults(db);
		expect(rows).toEqual([
			{ id, title: 'Camera 2', what: 'No picture', from: 'Sam', at: NOW.toISOString() }
		]);
	});
});

describe('the reporter hears when their fault is fixed', () => {
	it('shows the reporter the item after Fixed, naming the gear and nobody else', async () => {
		const id = await report('Pat');
		expect(await fixedKeys(viewer('Pat'))).toEqual([]); // not fixed yet
		await setFaultState(db, 'Jordan', id, 'fixed', LATER);
		const items = await fixedKeys(viewer('Pat'));
		expect(items).toHaveLength(1);
		expect(items[0].title).toBe('The Camera 2 fault you reported is fixed');
		expect(JSON.stringify(items[0])).not.toContain('Jordan');
	});

	it('words a fault with no item without a name', async () => {
		const id = await report('Pat', null);
		await setFaultState(db, 'Jordan', id, 'fixed', LATER);
		expect((await fixedKeys(viewer('Pat')))[0].title).toBe('The fault you reported is fixed');
	});

	it('does not show another volunteer, an unfixed, an archived or an old fault', async () => {
		const id = await report('Pat');
		await setFaultState(db, 'Jordan', id, 'looking', LATER);
		expect(await fixedKeys(viewer('Pat'))).toEqual([]);
		await setFaultState(db, 'Jordan', id, 'fixed', LATER);
		expect(await fixedKeys(viewer('Sam'))).toEqual([]);
		// Thirty-one days on it has dropped off.
		const old = new Date(LATER.getTime() + 31 * 86_400_000).toISOString();
		expect(await fixedKeys(viewer('Pat', old))).toEqual([]);
		await setFaultArchived(db, 'Jordan', id, true, LATER);
		expect(await fixedKeys(viewer('Pat'))).toEqual([]);
	});

	it('is a quiet heads-up that is never pushed', () => {
		expect(KIND_META['fault-fixed'].push).toBeFalsy();
		expect(KIND_META['fault-fixed'].priority).toBe('heads');
		expect(PUSH_SOURCES.map((s) => s.kind)).not.toContain('fault-fixed');
		expect(FOR_YOU_SOURCES.find((s) => s.kind === 'fault-fixed')?.cap).toBe('faults.report');
	});
});
