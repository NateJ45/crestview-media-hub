// A Photo or Video place on the rota is not a gap when someone holds that job on the service's
// shoot (docs/FEATURE-RULES.md "Leaders desks"; `coveredByShoot`, `creativeDesk`).
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil.js';
import { seedRota } from './rota-seed.testutil.js';
import { creativeDesk } from './creative-desk.js';
import { coveredByShoot, type ShootClaim } from '#lib/shoots.js';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import fixture from '../../../fixtures/snapshot.json';

const claim = (job: 'photo' | 'video'): ShootClaim => ({
	person: 'Sam',
	job,
	claimedAt: '',
	uploadedAt: null,
	uploadNote: ''
});
const shoot = (start: string, job: 'photo' | 'video' = 'video') => ({
	date: '2026-12-24',
	start,
	status: 'open' as const,
	claims: [claim(job)]
});
const eve = { date: '2026-12-24', special: true, at: '17:00' };

describe('coveredByShoot', () => {
	it('counts the same job on a shoot near the service', () => {
		expect(coveredByShoot([shoot('16:00')], eve, 'video')).toBe(true);
		expect(coveredByShoot([shoot('16:00')], eve, 'photo')).toBe(false);
		expect(coveredByShoot([{ ...shoot('16:00'), claims: [] }], eve, 'video')).toBe(false);
	});
	it('leaves out another day, an archived shoot and one at another time of day', () => {
		expect(coveredByShoot([shoot('16:00')], { ...eve, date: '2026-12-27' }, 'video')).toBe(false);
		expect(coveredByShoot([{ ...shoot('16:00'), status: 'archived' }], eve, 'video')).toBe(false);
		expect(coveredByShoot([shoot('09:00')], eve, 'video')).toBe(false);
		expect(coveredByShoot([shoot('09:00')], { ...eve, at: null }, 'video')).toBe(true);
	});
	it('on an ordinary Sunday takes a morning shoot, never an afternoon one', () => {
		const sunday = { ...eve, special: false, at: null };
		expect(coveredByShoot([shoot('08:30')], sunday, 'video')).toBe(true);
		expect(coveredByShoot([shoot('15:00')], sunday, 'video')).toBe(false);
	});
});

describe('Needs you', () => {
	const roles: AnyRole[] = ['admin'];
	const DAY = '2099-01-04';
	let db: ReturnType<typeof memoryD1>;
	const open = async () => {
		const d = await creativeDesk(db, roles, { key: 'Pat', rota: 'Pat', roles }, '2098-12-30');
		return d.weeks.flatMap((w) => w.slots.filter((s) => s.date === DAY).map((s) => s.slot));
	};
	beforeEach(async () => {
		const snap = structuredClone(fixture) as unknown as Snapshot;
		const row = structuredClone(snap.services.find((s) => !s.special)!);
		snap.services.push({
			...row,
			id: DAY,
			date: DAY,
			slots: { ...row.slots, photo: '', video: '' }
		});
		db = memoryD1();
		await seedRota(db, snap);
	});
	it('stops calling a job open once someone is on that shoot for it', async () => {
		expect((await open()).sort()).toEqual(['photo', 'video']);
		await db
			.prepare(
				`INSERT INTO shoots (id, date, start, title, kind, needs, created_by, created_at, updated_at)
				 VALUES ('s1', ?, '08:30', 'Sunday', 'both', 2, 'Pat', '', '')`
			)
			.bind(DAY)
			.run();
		await db
			.prepare(
				`INSERT INTO shoot_claims (shoot_id, person, job, claimed_at) VALUES ('s1', 'Sam', 'video', '')`
			)
			.run();
		expect(await open()).toEqual(['photo']);
	});
});
