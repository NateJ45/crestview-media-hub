// The top rail's server side over the real migrations: the clock follows a live run for the
// caller and for anyone else (the rail reads the run, not the schedule), and the coordinators'
// count is remembered for a few seconds and forgotten when something is written.
import { beforeEach, describe, expect, it } from 'vitest';
import { ORDERS } from '#lib/content/order.js';
import { runItems } from '#lib/live-run.js';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil.js';
import { todayIso, upsertSnapshot } from './db.js';
import { addEnquiry } from './enquiries.js';
import { endRun, go, startRun } from './live.js';
import { homeNeeds, loadRail, needsCount, railLive, railSunday } from './rail.js';
import { setPlan } from './newcomer.js';
import { clearShortCache } from './short-cache.js';

const now = new Date();
const today = todayIso(now);
const plan = {
	date: '',
	service: 'Traditional' as const,
	serviceId: 'svc',
	order: ORDERS.Traditional,
	time: '9:30'
};
const count = runItems(ORDERS.Traditional).length;

let db: D1Database;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, fixture as unknown as Snapshot);
	clearShortCache();
});

describe('railLive', () => {
	it('is null with no run, follows the run item by item, and goes when it ends', async () => {
		expect(await railLive(db, now)).toBeNull();
		const started = await startRun(db, 'Sam', { ...plan, date: today }, now);
		if (!started.ok) throw new Error(started.message);
		// The caller and a follower read the same thing: the run, whatever the schedule says.
		expect(await railLive(db, now)).toEqual({ service: 'Traditional', name: '', item: 1, count });
		const moved = await go(db, 'Sam', started.run.id, 0, 1, now);
		if (!moved.ok) throw new Error(moved.message);
		expect(await railLive(db, now)).toEqual({ service: 'Traditional', name: '', item: 2, count });
		await endRun(db, 'Sam', started.run.id, now);
		expect(await railLive(db, now)).toBeNull();
	});
});

describe('homeNeeds', () => {
	const who = (...roles: AnyRole[]) => ({ key: 'Pat', roles });

	it('is null for someone who leads nothing, so Home draws no list', async () => {
		expect(await homeNeeds({}, db, who('volunteer', 'av:member'), today)).toBeNull();
	});

	it("is the same queue as the leaders' page, cut to a few, with the way to all of it", async () => {
		const roles: AnyRole[] = ['volunteer', 'coordinator'];
		const needs = await homeNeeds({}, db, who(...roles), today);
		expect(needs?.all).toBe('/admin');
		const list = await needs!.list;
		expect(list.failed).toBeUndefined();
		expect(list.total).toBe(await needsCount({}, db, roles, today, 'av', 'Pat'));
		expect(list.rows.length).toBe(Math.min(list.total, 5));
	});

	it('says how many rows to leave room for: a full list at first, then as many as last time', async () => {
		const sam = { key: 'Sam', roles: ['volunteer', 'coordinator'] as AnyRole[] };
		const first = await homeNeeds({}, db, sam, today);
		expect(first?.rows).toBe(5);
		const { rows } = await first!.list;
		expect((await homeNeeds({}, db, sam, today))?.rows).toBe(Math.max(1, rows.length));
	});

	it('sends a Creative leader to the one queue', async () => {
		const needs = await homeNeeds({}, db, who('volunteer', 'creative:lead'), today);
		expect(needs?.all).toBe('/admin');
	});
});

describe('needsCount', () => {
	const roles = ['coordinator'] as const;
	const enquire = (n: number) =>
		addEnquiry(
			db,
			{ name: `Pat ${n}`, contact: `pat${n}@example.com`, job: 'sound' },
			`ip${n}`,
			now
		);

	it('is remembered for a moment, forgotten on a write, and the same count is not rebuilt', async () => {
		const before = await needsCount({}, db, roles, today);
		await enquire(1);
		// A second look inside the window answers from memory.
		expect(await needsCount({}, db, roles, today)).toBe(before);
		// Anything written clears it (hooks.server.ts does this for every non-GET request).
		clearShortCache();
		expect(await needsCount({}, db, roles, today)).toBe(before + 1);
	});

	it('is separate per database', async () => {
		await needsCount({}, db, roles, today);
		const other = memoryD1();
		await upsertSnapshot(other, fixture as unknown as Snapshot);
		await addEnquiry(other, { name: 'Sam', contact: 'sam@example.com', job: 'sound' }, 'ipx', now);
		expect(await needsCount({}, other, roles, today)).toBeGreaterThan(
			await needsCount({}, db, roles, today)
		);
	});
});

// The bell's timestamps are the moment of the read; nothing else may differ.
const same = <T extends { notices?: object[] }>(r: T) => ({
	...r,
	notices: (r.notices ?? []).map((n) => ({ ...n, at: '' }))
});

describe('loadRail and the short cache', () => {
	// One person must never be served another person's list, badge or count.
	it('keeps each person and role set apart', async () => {
		const sam = { rota: 'Sam', key: 'rota:Sam', roles: ['coordinator'] as const };
		const pat = { rota: 'Pat', key: 'rota:Pat', roles: ['volunteer'] as const };
		const samAlone = await loadRail({}, db, sam);
		clearShortCache();
		const patAlone = await loadRail({}, db, pat);
		clearShortCache();
		// Sam first, then Pat inside the 20-second window: Pat's answer is Pat's own.
		await loadRail({}, db, sam);
		expect(same(await loadRail({}, db, pat))).toEqual(same(patAlone));
		// And the other way round.
		clearShortCache();
		await loadRail({}, db, pat);
		expect(same(await loadRail({}, db, sam))).toEqual(same(samAlone));
		// A volunteer never gets the coordinators' count, cached or not.
		expect(patAlone.needs).toBeNull();
		expect(typeof samAlone.needs).toBe('number');
	});
});

describe('railSunday and a planned first Sunday', () => {
	// The chip names the same "next Sunday" the home hero leads with.
	const services = (fixture as unknown as Snapshot).services;
	const ahead = services.filter((s) => s.date > '2026-11-30');
	const mine = ahead.find((s) => Object.values(s.slots).some((v) => v === 'Jordan'));

	it('leads with the planned Sunday when it comes before the first rota Sunday', async () => {
		const first = mine!.date;
		const earlier = ahead.map((s) => s.date).filter((d) => d < first)[0];
		expect(earlier).toBeTruthy();
		await setPlan(
			db,
			{ person: 'Jordan', date: earlier, job: 'camera', buddy: 'Sam' },
			'Pat',
			'2026-11-30'
		);
		const chip = await railSunday(db, 'Jordan', '2026-11-30');
		expect(chip).toMatchObject({ date: earlier, role: 'Camera', shadow: true, confirmed: false });
	});

	it('keeps the rota Sunday when the planned one is later or there is no plan', async () => {
		const first = mine!.date;
		expect((await railSunday(db, 'Jordan', '2026-11-30'))?.shadow).toBeUndefined();
		const later = ahead.map((s) => s.date).filter((d) => d > first)[0];
		await setPlan(
			db,
			{ person: 'Jordan', date: later, job: 'camera', buddy: 'Sam' },
			'Pat',
			'2026-11-30'
		);
		const chip = await railSunday(db, 'Jordan', '2026-11-30');
		expect(chip?.date).toBe(first);
		expect(chip?.shadow).toBeUndefined();
	});
});
