// The leaders' glance in the team directory's panel, over the real migrations and the
// placeholder fixture snapshot. The under-18 rules are the point: a locked under-18's email
// stays off the panel, and only a minors.read reader learns that someone is under 18.
import { beforeEach, describe, expect, it } from 'vitest';
import snapshot from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { leaderGlance } from './people-glance';
import { markMinor } from './minors';
import { tickSelf } from './training-paths';

const TODAY = '2026-12-09';
const NOW = new Date(`${TODAY}T12:00:00Z`);
let db: ReturnType<typeof memoryD1>;
const snap = snapshot as unknown as Snapshot;
const onRota = () => snap.people.find((p) => p.status === 'On rota' && p.email)!;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, snap);
});

describe('leaderGlance', () => {
	it('is null for a name nobody has', async () => {
		expect(await leaderGlance(db, 'Nobody At All', TODAY, { minors: true })).toBeNull();
	});

	it('gives training per job, Sundays ahead and the Roster email', async () => {
		const sam = onRota();
		await tickSelf(db, sam.rota, 'sound', 'start-guide', true);
		const g = (await leaderGlance(db, sam.rota.toUpperCase(), TODAY, { minors: false }))!;
		expect(g.rota).toBe(sam.rota);
		expect(g.email).toBe(sam.email);
		expect(g.emailHeld).toBe(false);
		const sound = g.jobs.find((j) => j.job === 'sound')!;
		expect(sound.done).toBe(1);
		expect(sound.av).toBe(true);
		expect(g.jobs.find((j) => j.job === 'photo')?.av).toBe(false);
		expect(g.sundays.length).toBeLessThanOrEqual(4);
		for (const s of g.sundays) expect(s.date >= TODAY).toBe(true);
	});

	it('never says who is under 18 without minors.read', async () => {
		const sam = onRota();
		expect((await markMinor(db, sam.rota, '2029-03', 'Pat', NOW)).ok).toBe(true);
		const g = (await leaderGlance(db, sam.rota, TODAY, { minors: false }))!;
		expect('under18' in g).toBe(false);
		const m = (await leaderGlance(db, sam.rota, TODAY, { minors: true }))!;
		expect(m.under18).toBe(true);
		const other = snap.people.find((p) => p.status === 'On rota' && p.rota !== sam.rota)!;
		expect((await leaderGlance(db, other.rota, TODAY, { minors: true }))!.under18).toBe(false);
	});

	it('keeps a locked under-18 email off the panel and carries no guardian detail', async () => {
		const sam = onRota();
		await markMinor(db, sam.rota, '2029-03', 'Pat', NOW);
		const g = (await leaderGlance(db, sam.rota, TODAY, { minors: true }))!;
		expect(g.email).toBeNull();
		expect(g.emailHeld).toBe(true);
		expect(JSON.stringify(g)).not.toMatch(/guardian/i);
	});
});
