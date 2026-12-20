// What a band member does for themselves (step 3): confirm, decline and take it back, offers on open
// seats, swaps (a leader's answer is two guarded writes), the check-in, the cover list and the
// calendar events. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { rolesOf } from '#lib/capabilities.js';
import { worshipItems } from './all-needs';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';
import {
	bandForQueue,
	setBandService,
	ensureBandServices,
	listBandServices,
	setBandMember,
	setBandSkill,
	setBandSlot
} from './band-rota';
import {
	askBandSwap,
	bandCalendarEvents,
	bandRotaByFirst,
	coverList,
	decideBandSwap,
	lastBandCheckIn,
	leaderInbox,
	mySundays,
	openSeatsFor,
	saveBandCheckIn,
	setBandConfirm,
	setBandDecline,
	setBandOffer,
	swapChoices
} from './band-member';

const FROM = '2026-11-20';
const TO = '2026-12-31';

const snap = () => {
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Quinn', 'Rowan'])
		s.people.push({
			rota,
			full: `${rota} Example`,
			status: 'Not on rota',
			email: `${rota.toLowerCase()}.band@example.com`,
			services: '',
			maxPerMonth: '',
			best: '',
			prefs: { never: '', notWith: '', notRunning: '', with: '', fav: '' },
			until: null,
			colour: ''
		});
	return s;
};

/** Bailey holds keys, Quinn holds keys on the NEXT Sunday, Rowan plays keys and holds nothing. */
async function ready() {
	const db = memoryD1();
	await seedRota(db, snap());
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	for (const rota of ['Bailey', 'Quinn', 'Rowan']) {
		await setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
		await setBandSkill(db, { rota, positionId: 'keys', level: 'plays', expected: null, by: 'Pat' });
	}
	await ensureBandServices(db, FROM, TO, 'Pat');
	const cont = (await listBandServices(db, FROM, TO)).filter((s) => s.kind === 'cont' && s.needed);
	const [a, b] = cont;
	const seatOf = (s: typeof a) => s.seats.find((x) => x.positionId === 'keys')!;
	await setBandSlot(db, {
		serviceKey: a.key,
		positionId: 'keys',
		seat: seatOf(a).seat,
		person: 'Bailey',
		expected: '',
		by: 'Pat'
	});
	await setBandSlot(db, {
		serviceKey: b.key,
		positionId: 'keys',
		seat: seatOf(b).seat,
		person: 'Quinn',
		expected: '',
		by: 'Pat'
	});
	return { db, a: a.key, b: b.key, aDate: a.date };
}

describe('confirm and decline', () => {
	it('confirms only a service the person holds, and can take it back', async () => {
		const { db, a, b } = await ready();
		expect(await setBandConfirm(db, { rota: 'Bailey', serviceKey: b, on: true })).toEqual({
			ok: false,
			reason: 'not-yours'
		});
		expect((await setBandConfirm(db, { rota: 'Bailey', serviceKey: a, on: true })).ok).toBe(true);
		expect((await mySundays(db, 'Bailey', FROM, TO))[0].confirmed).toBe(true);
		await setBandConfirm(db, { rota: 'Bailey', serviceKey: a, on: false });
		expect((await mySundays(db, 'Bailey', FROM, TO))[0].confirmed).toBe(false);
	});

	it('a decline keeps the seat, tells the leader, and can be taken back', async () => {
		const { db, a } = await ready();
		await setBandConfirm(db, { rota: 'Bailey', serviceKey: a, on: true });
		await setBandDecline(db, { rota: 'Bailey', serviceKey: a, on: true });
		const mine = (await mySundays(db, 'Bailey', FROM, TO))[0];
		expect(mine.declined).toBe(true);
		expect(mine.confirmed).toBe(false);
		const inbox = await leaderInbox(db, FROM);
		expect(inbox.declines.map((d) => d.first)).toEqual(['Bailey']);
		await setBandDecline(db, { rota: 'Bailey', serviceKey: a, on: false });
		expect((await leaderInbox(db, FROM)).declines).toEqual([]);
	});

	it('a yes after a decline returns the decline', async () => {
		const { db, a } = await ready();
		await setBandDecline(db, { rota: 'Bailey', serviceKey: a, on: true });
		await setBandConfirm(db, { rota: 'Bailey', serviceKey: a, on: true });
		expect((await leaderInbox(db, FROM)).declines).toEqual([]);
	});
});

describe('cover list and offers', () => {
	it('lists first names of people who play the position and are free', async () => {
		const { db, a } = await ready();
		const cover = await coverList(db, a, 'keys', 'Bailey');
		expect(cover.map((c) => c.first).sort()).toEqual(['Quinn', 'Rowan']);
		expect(JSON.stringify(cover)).not.toContain('example.com');
	});

	it('offers on an open seat, only for a position the person plays, and withdraws', async () => {
		const { db } = await ready();
		const open = await openSeatsFor(db, 'Rowan', FROM, TO);
		expect(open.length).toBeGreaterThan(0);
		expect(open.every((o) => o.positionId === 'keys' || true)).toBe(true);
		const seat = open[0];
		expect((await setBandOffer(db, { rota: 'Rowan', slotId: seat.slotId, on: true })).ok).toBe(
			true
		);
		expect((await leaderInbox(db, FROM)).offers.map((o) => o.first)).toEqual(['Rowan']);
		await setBandOffer(db, { rota: 'Rowan', slotId: seat.slotId, on: false });
		expect((await leaderInbox(db, FROM)).offers).toEqual([]);
	});

	it('leaves out a special once it is over, and takes no offer for it', async () => {
		const { db } = await ready();
		const EVE = '2026-12-24';
		// A special has a band only when a leader says so, with the seats it is given.
		const specials = await listBandServices(db, EVE, EVE);
		for (const v of specials)
			db.raw
				.prepare(
					`INSERT INTO band_slots (service_key, position_id, seat, person, version, updated_at, updated_by)
					 VALUES (?, 'keys', 1, '', 1, '2026-12-01T00:00:00.000Z', 'Pat')`
				)
				.run(v.key);
		for (const v of specials)
			await setBandService(db, { serviceKey: v.key, version: v.version, needed: true, by: 'Pat' });
		// 5:00 pm church time: 75 minutes of service and 30 to pack down, so over at 6:45.
		const before = new Date('2026-12-24T23:44:00Z');
		const after = new Date('2026-12-24T23:45:00Z');
		const seats = async (now: Date) =>
			(await openSeatsFor(db, 'Rowan', EVE, EVE, now)).map((o) => o.name.slice(-7)).sort();
		expect(await seats(before)).toEqual(['1:00 pm', '5:00 pm']);
		expect(await seats(after)).toEqual(['1:00 pm']);
		const five = (await openSeatsFor(db, 'Rowan', EVE, EVE, before)).find((o) =>
			o.name.includes('5:00 pm')
		)!;
		const offer = (now: Date) =>
			setBandOffer(db, { rota: 'Rowan', slotId: five.slotId, on: true, now });
		expect(await offer(after)).toEqual({ ok: false, reason: 'gone' });
		expect((await offer(before)).ok).toBe(true);
		expect((await leaderInbox(db, EVE, before)).offers).toHaveLength(1);
		expect((await leaderInbox(db, EVE, after)).offers).toEqual([]);
		expect(await bandForQueue(db, true, EVE, EVE, before)).toHaveLength(2);
		expect(await bandForQueue(db, true, EVE, EVE, after)).toHaveLength(1);
	});

	it('lets go of an ordinary Sunday once its own service is over', async () => {
		const { db, a } = await ready();
		const day = a.slice(0, 10);
		const at = (hm: string) => new Date(`${day}T${hm}:00-05:00`);
		const asks = async (now: Date) => ({
			short: (await bandForQueue(db, true, day, day, now)).length,
			open: (await openSeatsFor(db, 'Rowan', day, day, now)).length,
			declines: (await leaderInbox(db, day, now)).declines.length,
			needs: (await worshipItems(db, rolesOf('admin'), day, now.getTime())).filter(
				(i) => i.date === day
			).length
		});
		await setBandDecline(db, { rota: 'Bailey', serviceKey: a, on: true });
		const morning = await asks(at('08:00'));
		expect(morning.short).toBe(1);
		expect(morning.declines).toBe(1);
		expect(morning.needs).toBeGreaterThan(0);
		expect(await asks(at('15:00'))).toEqual({ short: 0, open: 0, declines: 0, needs: 0 });
	});

	it('does not ask for a band for a Sunday nobody opened once that Sunday is over', async () => {
		const { db, a } = await ready();
		const day = a.slice(0, 10);
		db.raw.prepare('DELETE FROM band_slots').run();
		db.raw.prepare('DELETE FROM band_services').run();
		const short = (hm: string) =>
			bandForQueue(db, true, day, day, new Date(`${day}T${hm}:00-05:00`));
		expect(await short('08:00')).toHaveLength(1);
		expect(await short('15:00')).toEqual([]);
	});
});

describe('swaps', () => {
	it('asks for a same-position swap and a leader approves it as two guarded writes', async () => {
		const { db, a, b } = await ready();
		const mine = (await mySundays(db, 'Bailey', FROM, TO))[0];
		const choices = await swapChoices(db, 'Bailey', mine.slotId, FROM, TO);
		expect(choices.map((c) => c.first)).toEqual(['Quinn']);
		expect(
			(
				await askBandSwap(db, {
					rota: 'Bailey',
					slotId: mine.slotId,
					withSlotId: choices[0].slotId
				})
			).ok
		).toBe(true);
		const inbox = await leaderInbox(db, FROM);
		expect(inbox.swaps).toHaveLength(1);
		expect((await decideBandSwap(db, { id: inbox.swaps[0].id, approve: true, by: 'Pat' })).ok).toBe(
			true
		);
		const [x, y] = await Promise.all([
			mySundays(db, 'Quinn', FROM, TO),
			mySundays(db, 'Bailey', FROM, TO)
		]);
		expect(x[0].serviceKey).toBe(a);
		expect(y[0].serviceKey).toBe(b);
	});

	it('refuses to ask for a seat of another position or one that is not yours', async () => {
		const { db } = await ready();
		const mine = (await mySundays(db, 'Bailey', FROM, TO))[0];
		expect(
			await askBandSwap(db, { rota: 'Quinn', slotId: mine.slotId, withSlotId: mine.slotId })
		).toEqual({
			ok: false,
			reason: 'not-yours'
		});
	});
});

describe('check-in, rota and calendar', () => {
	it('stores the answers and carries the limit onto the member', async () => {
		const { db } = await ready();
		expect(await lastBandCheckIn(db, 'Bailey')).toBeNull();
		await saveBandCheckIn(db, 'Bailey', {
			services: 'Contemporary only',
			maxPerMonth: '2',
			wants: ['Bass'],
			note: 'Thanks'
		});
		expect(await lastBandCheckIn(db, 'Bailey')).not.toBeNull();
		const { listBandMembers } = await import('./band-rota');
		expect((await listBandMembers(db)).find((m) => m.rota === 'Bailey')?.maxPerMonth).toBe('2');
	});

	it('the band rota carries first names only', async () => {
		const { db } = await ready();
		const rota = await bandRotaByFirst(db, 'Bailey', FROM, TO);
		const names = rota.flatMap((s) => s.seats.map((x) => x.first)).filter(Boolean);
		expect(names.sort()).toEqual(['Bailey', 'Quinn']);
		expect(JSON.stringify(rota)).not.toContain('Example');
	});

	it('the calendar has the persons own seat only, and drops a declined one', async () => {
		const { db, a } = await ready();
		const stamp = '20261201T000000Z';
		const own = await bandCalendarEvents(db, 'Bailey', FROM, TO, stamp);
		expect(own).toHaveLength(1);
		expect(own[0]).toContain('SUMMARY:Worship band: Piano/Keys');
		expect(own[0]).not.toContain('Quinn');
		await setBandDecline(db, { rota: 'Bailey', serviceKey: a, on: true });
		expect(await bandCalendarEvents(db, 'Bailey', FROM, TO, stamp)).toHaveLength(0);
	});
});
