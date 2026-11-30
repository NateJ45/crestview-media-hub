// The composer's "Everyone (14)": audience sizes counted on the server with the News page's own
// rule (readerFor, fitsReader), as numbers only. Placeholder names from the fixture rota.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { fitsReader } from '#lib/announcements.js';
import { audienceSizes, readerFor } from './announcements';
import { memoryD1 } from './d1-sqlite.testutil';
import { listPeople, upsertSnapshot } from './db';
import { grantRole } from './role-grants';

const TODAY = '2026-11-25';

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

describe('audience sizes for the composer', () => {
	it('counts people with the same rule the News page uses, never names', async () => {
		const sizes = await audienceSizes(db, TODAY, 'Pat', '');
		// Everyone on the rota: the paused person is not counted.
		const eligible = (await listPeople(db)).filter(
			(p) => p.status.toLowerCase() === 'on rota' && p.email
		);
		expect(sizes.all).toBe(eligible.length);
		// Each job and service count equals asking readerFor person by person.
		for (const aud of ['Sound', 'Stream', 'Traditional', 'Contemporary'] as const) {
			let want = 0;
			for (const p of eligible) {
				const r = await readerFor(db, p.rota, ['volunteer'], TODAY);
				if (fitsReader(aud, r)) want++;
			}
			expect(sizes[aud]).toBe(want);
		}
		// Worship: the coordinator is in it, nobody else until they hold a worship role.
		expect(sizes.worship).toBe(1);
		expect(JSON.stringify(sizes)).not.toMatch(/Sam|Pat|example/);
	});

	it('adds worship grants, on and off the Roster, to Worship and Everyone', async () => {
		const before = await audienceSizes(db, TODAY, 'Pat', '');
		await grantRole(db, { subject: 'Sam', kind: 'rota', role: 'worship' }, 'Pat');
		await grantRole(
			db,
			{ subject: 'guest@example.com', kind: 'email', role: 'worshipLead', name: 'Guest' },
			'Pat'
		);
		const after = await audienceSizes(db, TODAY, 'Pat', '');
		expect(after.worship).toBe(before.worship + 2);
		expect(after.all).toBe(before.all + 1);
		expect(after.Sound).toBe(before.Sound);
	});
});
