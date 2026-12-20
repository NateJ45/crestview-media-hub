// A service added in the hub (flexible services step 6): its seats open on ordinary Sundays from
// its first date, a date has it only then, and stopping it never drops anyone silently.
import { afterEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { serviceName, setCatalog } from '#lib/catalog.js';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { servicesOn } from '#lib/slots.js';
import { serviceTime } from '#lib/team.js';
import { hubAvAction } from './av-rota';
import { hubCatalogAction, loadCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

const NOW = new Date('2026-01-05T15:00:00Z');
const snap = () => structuredClone(fixture) as Snapshot;

async function hub() {
	const db = memoryD1();
	await seedRota(db, snap());
	await loadCatalog(db);
	const run = (a: Action) => hubCatalogAction(db, a, NOW);
	const sundays = db.raw
		.prepare(`SELECT service_id, date FROM av_sundays WHERE special = 0 ORDER BY date`)
		.all() as { service_id: string; date: string }[];
	const seats = (id: string) =>
		Object.fromEntries(
			(
				db.raw.prepare(`SELECT slot, person FROM assignments WHERE service_id = ?`).all(id) as {
					slot: string;
					person: string;
				}[]
			).map((r) => [r.slot, r.person])
		);
	const add = (from: string) =>
		run({
			action: 'addService',
			by: 'Sam',
			name: 'Evening',
			time: '17:00',
			placeId: 'main',
			streamed: false,
			from,
			counts: { sound: 1, camera: 2 }
		});
	const key = async () => (await loadCatalog(db)).types.find((t) => t.name === 'Evening')!.key;
	return { db, run, add, key, seats, sundays };
}

afterEach(() => setCatalog(null));

describe('adding a service', () => {
	it('opens its jobs on ordinary Sundays from the first one, and no earlier', async () => {
		const h = await hub();
		const [first, second] = h.sundays;
		expect(await h.add(second.date)).toMatchObject({ ok: true });
		const k = await h.key();
		expect(
			Object.keys(h.seats(second.service_id))
				.filter((s) => s.startsWith(k))
				.sort()
		).toEqual([`${k}:camera:1`, `${k}:camera:2`, `${k}:sound:1`]);
		expect(servicesOn(h.seats(second.service_id), second.date)).toContain(k);
		expect(servicesOn(h.seats(first.service_id), first.date)).not.toContain(k);
		expect(serviceName(k)).toBe('Evening');
		expect(serviceTime(null, k, second.date)).toBe('17:00');
	});

	it('refuses a taken name, an early time, a past date and no jobs', async () => {
		const h = await hub();
		const base = {
			action: 'addService' as const,
			by: 'Sam',
			name: 'Evening',
			time: '17:00',
			placeId: '',
			streamed: false,
			from: h.sundays[0].date,
			counts: { sound: 1 }
		};
		for (const bad of [
			{ name: 'Traditional' },
			{ time: '06:00' },
			{ from: '2025-12-28' },
			{ counts: {} }
		])
			expect(await h.run({ ...base, ...bad })).toMatchObject({ ok: false });
	});

	it('stops only when nobody is on it later, and comes back', async () => {
		const h = await hub();
		const [first] = h.sundays;
		await h.add(first.date);
		const k = await h.key();
		h.db.raw
			.prepare(`UPDATE assignments SET person = 'Sam' WHERE service_id = ? AND slot = ?`)
			.run(first.service_id, `${k}:sound:1`);
		const stop: Action = { action: 'retireService', by: 'Sam', key: k, retired: true };
		expect(await h.run(stop)).toMatchObject({ ok: false, reason: 'invalid' });
		h.db.raw
			.prepare(`UPDATE assignments SET person = '' WHERE service_id = ? AND slot = ?`)
			.run(first.service_id, `${k}:sound:1`);
		expect(await h.run(stop)).toMatchObject({ ok: true });
		await loadCatalog(h.db);
		expect(servicesOn(h.seats(first.service_id), first.date)).not.toContain(k);
		await h.run({ ...stop, retired: false });
		await loadCatalog(h.db);
		expect(servicesOn(h.seats(first.service_id), first.date)).toContain(k);
	});

	it('never touches the first two services', async () => {
		const h = await hub();
		expect(
			await h.run({ action: 'retireService', by: 'Sam', key: 'trad', retired: true })
		).toMatchObject({ ok: false });
	});
});

describe('the rota write path', () => {
	it('gives a new special the first two services only, and takes an added seat', async () => {
		const h = await hub();
		await h.add(h.sundays[0].date);
		const k = await h.key();
		await hubAvAction(
			h.db,
			{ action: 'addSpecialService', by: 'Sam', date: '2026-12-24', name: 'Carols', times: '7 pm' },
			NOW
		);
		const special = h.db.raw
			.prepare(`SELECT service_id FROM av_sundays WHERE date = '2026-12-24'`)
			.get() as { service_id: string };
		expect(Object.keys(h.seats(special.service_id)).some((s) => s.startsWith(k))).toBe(false);
		const [first] = h.sundays;
		expect(
			await hubAvAction(
				h.db,
				{ action: 'addSeat', by: 'Sam', id: first.service_id, part: k, job: 'sound' },
				NOW
			)
		).toMatchObject({ ok: true });
		expect(Object.keys(h.seats(first.service_id))).toContain(`${k}:sound:2`);
	});
});
