// "Can't make it" on a Photo or Video job reaches the Creative desk only (and its For you item):
// the AV desk's own rows never carry it, and a Creative lead never reads an AV job's.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { creativeCantsOf } from './creative-desk';
import { FOR_YOU_SOURCES, forYou } from './for-you';

describe('creativeCantsOf', () => {
	it('keeps Photo and Video on the next service day, never an AV job or a later day', () => {
		const sched = {
			services: [
				{ id: 'a', date: '2026-12-13' },
				{ id: 'b', date: '2026-12-20' }
			],
			states: {
				a: {
					photo: { status: 'cant', who: 'Pat' },
					tradSound: { status: 'cant', who: 'Sam' },
					video: { status: 'confirmed', who: 'Jordan' }
				},
				b: { video: { status: 'cant', who: 'Robin' } }
			}
		} as never;
		expect(creativeCantsOf(sched)).toEqual([{ person: 'Pat', slot: 'photo' }]);
		expect(creativeCantsOf(null)).toEqual([]);
	});
});

describe('the cant For you item by desk', () => {
	let db: ReturnType<typeof memoryD1>;
	beforeEach(async () => {
		db = memoryD1();
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	});
	const v = (roles: string[]) =>
		({ rota: 'Sam', roles, today: '2026-11-21', now: new Date().toISOString() }) as never;

	it('is read for a Creative lead (no hub-wide rota.read) without error, never for a volunteer', async () => {
		expect(FOR_YOU_SOURCES.find((s) => s.kind === 'cant')!.cap).toBe('admin.enter');
		const lead = await forYou(db, v(['volunteer', 'creative:lead']));
		expect(lead.items.filter((i) => i.kind === 'cant')).toEqual([]);
		const plain = await forYou(db, v(['volunteer']));
		expect(plain.items.filter((i) => i.kind === 'cant')).toEqual([]);
	});
});
