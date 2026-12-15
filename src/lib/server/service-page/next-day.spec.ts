// `/my/schedule/next` picks the first date with a service or event, on a weekday with nothing, a
// service later today, one earlier today that has finished, and with nothing planned at all.
// Placeholder names only; the clock is fixed (church time is New York, UTC-5 in winter).
import { describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from '../d1-sqlite.testutil';
import { seedRota } from '../rota-seed.testutil';
import { nextServiceDate } from './next-day';

async function ready(snapshot: Snapshot = structuredClone(fixture) as Snapshot) {
	const db = memoryD1();
	await seedRota(db, snapshot);
	return db;
}
const at = (iso: string) => new Date(iso);

describe('nextServiceDate', () => {
	it('skips a weekday with nothing on it', async () => {
		const db = await ready();
		// Tuesday 15 December, noon: the next date with a service is Sunday 20 December.
		expect(await nextServiceDate(db, '2026-12-15', at('2026-12-15T17:00:00Z'))).toBe('2026-12-20');
	});
	it('stays on today while a service is still to come', async () => {
		const db = await ready();
		expect(await nextServiceDate(db, '2026-12-20', at('2026-12-20T12:00:00Z'))).toBe('2026-12-20');
	});
	it('moves on once today’s services are over', async () => {
		const db = await ready();
		expect(await nextServiceDate(db, '2026-12-20', at('2026-12-20T22:00:00Z'))).toBe('2026-12-24');
	});
	it('says null when nothing is planned from today on', async () => {
		const db = await ready();
		expect(await nextServiceDate(db, '2030-01-01', at('2030-01-01T17:00:00Z'))).toBeNull();
	});
});
