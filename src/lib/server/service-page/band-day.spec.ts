// `ensureBandDay` writes while a page loads, so it is held to: once per request, no double places
// when two people open the page at once, and nothing for a past day, a guest, a guardian's child
// view, or with the band rota switch off. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from '../d1-sqlite.testutil';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';
import { withTiming } from '../timing';
import { ensureBandDay } from './people';

const SUNDAY = '2026-12-06';
const TODAY = '2026-11-30';
const member = { person: 'Sam', acting: false };

async function ready(band = true) {
	const db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	if (band) await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	return db;
}
const count = (db: ReturnType<typeof memoryD1>, table: 'band_services' | 'band_slots') =>
	(db.raw.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number }).c;

describe('ensureBandDay', () => {
	it('makes the date\u0027s band services and seats for a team member', async () => {
		const db = await ready();
		expect(count(db, 'band_services')).toBe(0);
		await ensureBandDay(db, SUNDAY, TODAY, member);
		expect(count(db, 'band_services')).toBeGreaterThan(0);
		expect(count(db, 'band_slots')).toBeGreaterThan(0);
	});

	it('does not double the places when two people open the page at once, or again', async () => {
		const db = await ready();
		await Promise.all([
			ensureBandDay(db, SUNDAY, TODAY, member),
			ensureBandDay(db, SUNDAY, TODAY, { person: 'Pat', acting: false })
		]);
		const services = count(db, 'band_services');
		const slots = count(db, 'band_slots');
		await ensureBandDay(db, SUNDAY, TODAY, member);
		expect(count(db, 'band_services')).toBe(services);
		expect(count(db, 'band_slots')).toBe(slots);
		const dup = db.raw
			.prepare(
				`SELECT COUNT(*) AS c FROM (SELECT 1 FROM band_slots GROUP BY service_key, position_id, seat HAVING COUNT(*) > 1)`
			)
			.get() as { c: number };
		expect(dup.c).toBe(0);
	});

	it('runs once per request', async () => {
		const db = await ready();
		let reads = 0;
		const spy = Object.create(db) as typeof db;
		spy.prepare = (q: string) => {
			if (/COUNT\(\*\) AS c FROM band_services WHERE date = /.test(q)) reads++;
			return db.prepare(q);
		};
		await withTiming(async () => {
			await ensureBandDay(spy, SUNDAY, TODAY, member);
			await ensureBandDay(spy, SUNDAY, TODAY, member);
			await ensureBandDay(spy, SUNDAY, TODAY, member);
		});
		expect(reads).toBe(1);
	});

	it('writes nothing for a past day', async () => {
		const db = await ready();
		await ensureBandDay(db, SUNDAY, '2026-12-07', member);
		expect(count(db, 'band_services')).toBe(0);
	});

	it('writes nothing for a guest off the rota', async () => {
		const db = await ready();
		await ensureBandDay(db, SUNDAY, TODAY, { person: 'guest:abc123', acting: false });
		expect(count(db, 'band_services')).toBe(0);
	});

	it('writes nothing in a guardian\u0027s view of a child\u0027s hub', async () => {
		const db = await ready();
		await ensureBandDay(db, SUNDAY, TODAY, { person: 'Riley', acting: true });
		expect(count(db, 'band_services')).toBe(0);
	});

	it('writes nothing while the band rota switch is off', async () => {
		const db = await ready(false);
		await ensureBandDay(db, SUNDAY, TODAY, member);
		expect(count(db, 'band_services')).toBe(0);
	});
});
