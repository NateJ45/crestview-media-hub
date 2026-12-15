// A service with two places of one job (two Sound): every screen that lists the crew keys it, so
// the two need telling apart. Fixture rota, placeholder names.
import { describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { refreshMirror } from './sync';
import { loadChecklist } from './team-ticks';
import { loadWorshipSunday } from './worship-view';

const TODAY = '2026-11-21';

/** The fixture rota with a second Sound place on the first Sunday, added as the hub adds one. */
async function withTwoSound(second: string) {
	const db = memoryD1();
	await seedRota(db);
	db.raw
		.prepare(
			`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
			 VALUES ('2026-11-22', 'trad:sound:2', ?, ?, 'test')`
		)
		.run(second, TODAY);
	await refreshMirror({ DB: db }, { force: true, who: 'test' });
	return db;
}

describe('two places of one job on a service', () => {
	it('gives the worship home a key per seat and numbers the second', async () => {
		const sunday = await loadWorshipSunday(await withTwoSound('Alex'), TODAY);
		const trad = sunday.services.find((s) => s.title === 'Traditional')!;
		const slots = trad.members.map((m) => m.slot);
		expect(new Set(slots).size).toBe(slots.length);
		expect(trad.members.filter((m) => m.job.startsWith('Sound'))).toMatchObject([
			{ job: 'Sound', first: 'Pat' },
			{ job: 'Sound 2', first: 'Alex' }
		]);
	});

	it('gives someone holding both seats one checklist for the job', async () => {
		const c = await loadChecklist(await withTwoSound('Pat'), 'Pat', TODAY, '2026-11-22');
		const lists = c.lists.map((l) => `${l.service} ${l.role}`);
		expect(new Set(lists).size).toBe(lists.length);
	});
});
