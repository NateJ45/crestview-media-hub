// A band member off the Roster (docs/REFERENCE.md "Band people off the Roster"): a signed-in worship
// person keyed `guest:<sign-in id>` can be put on the band and in a seat, answer for themselves, offer,
// tick "learned it" and be named by first name, end to end. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';
import {
	bandAddable,
	bandNewcomers,
	bandGuestPicks,
	ensureBandServices,
	listBandPeople,
	listBandServices,
	resolveBandPerson,
	setBandMember,
	setBandSkill,
	setBandSlot
} from './band-rota';
import {
	bandRotaByFirst,
	coverList,
	leaderInbox,
	mySundays,
	openSeatsFor,
	setBandConfirm,
	setBandDecline,
	setBandOffer
} from './band-member';
import { learnedFor, setLearned } from './band-setlist';

const FROM = '2026-11-20';
const TO = '2026-12-31';
const SALT = 'test-salt-not-real';
const G = 'guest:u-sam';

function user(db: ReturnType<typeof memoryD1>, id: string, name: string, email: string) {
	db.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
			 VALUES (?, ?, ?, 1, '2026-11-01', '2026-11-01')`
		)
		.run(id, name, email);
}

async function ready() {
	const db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	user(db, 'u-sam', 'Sam Example', 'sam.guest@example.org');
	user(db, 'u-addr', 'someone@example.org', 'someone@example.org');
	await ensureBandServices(db, FROM, TO, 'Pat');
	const cont = (await listBandServices(db, FROM, TO)).filter((s) => s.kind === 'cont' && s.needed);
	return { db, a: cont[0], b: cont[1] };
}

const seatKeys = (s: { seats: { positionId: string; seat: number }[] }) =>
	s.seats.find((x) => x.positionId === 'keys')!;

describe('putting a guest on the band', () => {
	it('refuses a guest id that never signed in, accepts one that did', async () => {
		const { db } = await ready();
		expect(
			await setBandMember(db, { rota: 'guest:nobody', on: true, expected: false, by: 'Pat' })
		).toEqual({
			ok: false,
			reason: 'not-roster'
		});
		expect(await setBandMember(db, { rota: G, on: true, expected: false, by: 'Pat' })).toEqual({
			ok: true,
			changed: true
		});
		const people = await listBandPeople(db, { withContact: false });
		const sam = people.members.find((m) => m.rota === G)!;
		expect(sam.guest).toBe(true);
		expect(sam.label).toBe('Sam E.');
		expect(sam.first).toBe('Sam');
		expect(sam.email).toBe('');
		const lead = await listBandPeople(db, { withContact: true });
		expect(lead.members.find((m) => m.rota === G)!.email).toBe('sam.guest@example.org');
	});

	it('the picker lists signed-in worship people by opaque key and the key resolves back', async () => {
		const { db } = await ready();
		db.raw
			.prepare(
				`INSERT INTO team_members (kind, subject, team, level, name, granted_at, granted_by) VALUES ('email', 'sam.guest@example.org', 'worship', 'member', 'Sam Example', '2026-11-01', 'x')`
			)
			.run();
		const picks = await bandGuestPicks(db, SALT);
		expect(picks.map((p) => p.label)).toEqual(['Sam Example']);
		expect(picks[0].key).toMatch(/^[0-9a-f]{20}$/);
		expect(JSON.stringify(picks)).not.toContain('u-sam');
		expect(await resolveBandPerson(db, SALT, picks[0].key)).toBe(G);
		expect(await resolveBandPerson(db, SALT, 'Some Roster Name')).toBe('Some Roster Name');
		expect(await resolveBandPerson(db, SALT, 'a'.repeat(20))).toBe('');
		await setBandMember(db, { rota: G, on: true, expected: false, by: 'Pat' });
		expect(await bandGuestPicks(db, SALT)).toEqual([]);
	});
});

describe('the worship team a seat can be given to', () => {
	it('lists worship team people on the Roster and signed-in ones, until they are on the band', async () => {
		const { db } = await ready();
		const roster = (await db.raw.prepare('SELECT rota FROM people LIMIT 1').get()) as {
			rota: string;
		};
		db.raw
			.prepare(
				`INSERT INTO team_members (kind, subject, team, level, granted_at, granted_by) VALUES ('rota', ?, 'worship', 'member', '2026-11-01', 'x')`
			)
			.run(roster.rota.toLowerCase());
		db.raw
			.prepare(
				`INSERT INTO team_members (kind, subject, team, level, name, granted_at, granted_by) VALUES ('email', 'sam.guest@example.org', 'worship', 'member', 'Sam Example', '2026-11-01', 'x')`
			)
			.run();
		const picks = await bandAddable(db, SALT);
		expect(picks.map((p) => p.label).sort()).toEqual([roster.rota, 'Sam Example'].sort());
		await setBandMember(db, { rota: roster.rota, on: true, expected: false, by: 'Pat' });
		expect((await bandAddable(db, SALT)).map((p) => p.label)).toEqual(['Sam Example']);
	});
});

describe('a band member is never offered as someone new', () => {
	it('leaves out a signed-in worship person whose address is a Roster person already on the band', async () => {
		const { db } = await ready();
		const row = (await db.raw
			.prepare("SELECT rota, email FROM people WHERE email <> '' LIMIT 1")
			.get()) as { rota: string; email: string };
		db.raw
			.prepare(
				`INSERT INTO team_members (kind, subject, team, level, name, granted_at, granted_by) VALUES ('email', ?, 'worship', 'member', 'Same Person', '2026-11-01', 'x')`
			)
			.run(row.email.toLowerCase());
		db.raw
			.prepare(
				`INSERT OR IGNORE INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES ('u-same', 'Same Person', ?, 1, 1, 1)`
			)
			.run(row.email.toLowerCase());
		await setBandMember(db, { rota: row.rota, on: true, expected: false, by: 'Pat' });
		const labels = (await bandAddable(db, SALT)).map((p) => p.label);
		expect(labels).not.toContain('Same Person');
		expect(labels).not.toContain(row.rota);
	});
});

describe('the worship team who never signed in', () => {
	it('are offered for a seat by an opaque key, with no sign-in row and no Roster row', async () => {
		const { db } = await ready();
		db.raw
			.prepare(
				`INSERT INTO team_members (kind, subject, team, level, name, granted_at, granted_by) VALUES ('email', 'new.person@example.org', 'worship', 'member', 'Riley Newcomer', '2026-11-01', 'x')`
			)
			.run();
		const n = await bandNewcomers(db, SALT);
		expect(n.map((x) => x.label)).toEqual(['Riley Newcomer']);
		expect(n[0].key).toMatch(/^[0-9a-f]{20}$/);
		expect(n[0].email).toBe('new.person@example.org');
		expect((await bandAddable(db, SALT)).map((p) => p.label)).toContain('Riley Newcomer');
		expect(JSON.stringify(await bandAddable(db, SALT))).not.toContain('example.org');
	});
});

describe('a guest in a seat', () => {
	async function seated() {
		const { db, a, b } = await ready();
		await setBandMember(db, { rota: G, on: true, expected: false, by: 'Pat' });
		await setBandSkill(db, {
			rota: G,
			positionId: 'keys',
			level: 'plays',
			expected: null,
			by: 'Pat'
		});
		const r = await setBandSlot(db, {
			serviceKey: a.key,
			positionId: 'keys',
			seat: seatKeys(a).seat,
			person: G,
			expected: '',
			by: 'Pat'
		});
		expect(r.ok).toBe(true);
		return { db, a, b };
	}

	it('sees the seat, confirms, declines and takes it back, by their own key', async () => {
		const { db, a } = await seated();
		const mine = await mySundays(db, G, FROM, TO);
		expect(mine.map((m) => m.serviceKey)).toEqual([a.key]);
		expect((await setBandConfirm(db, { rota: G, serviceKey: a.key, on: true })).ok).toBe(true);
		expect((await mySundays(db, G, FROM, TO))[0].confirmed).toBe(true);
		await setBandDecline(db, { rota: G, serviceKey: a.key, on: true });
		const inbox = await leaderInbox(db, FROM);
		expect(inbox.declines.map((d) => d.first)).toEqual(['Sam']);
		await setBandDecline(db, { rota: G, serviceKey: a.key, on: false });
		expect((await leaderInbox(db, FROM)).declines).toEqual([]);
	});

	it('others see only the first name, and never the sign-in id or an address', async () => {
		const { db, a } = await seated();
		const rows = await bandRotaByFirst(db, 'Someone Else', FROM, TO);
		const row = rows.find((r) => r.key === a.key)!;
		expect(row.seats.find((s) => s.positionId === 'keys')!.first).toBe('Sam');
		expect(JSON.stringify(rows)).not.toMatch(/u-sam|example\.org/);
	});

	it('a guest whose sign-in name is an address shows as "Worship team"', async () => {
		const { db, a } = await ready();
		await setBandMember(db, { rota: 'guest:u-addr', on: true, expected: false, by: 'Pat' });
		await setBandSlot(db, {
			serviceKey: a.key,
			positionId: 'keys',
			seat: seatKeys(a).seat,
			person: 'guest:u-addr',
			expected: '',
			by: 'Pat'
		});
		const rows = await bandRotaByFirst(db, '', FROM, TO);
		expect(
			rows.find((r) => r.key === a.key)!.seats.find((s) => s.positionId === 'keys')!.first
		).toBe('Worship team');
	});

	it('offers for an open seat they play, and is on the cover list for another', async () => {
		const { db, a, b } = await seated();
		const open = await openSeatsFor(db, G, FROM, TO);
		const seat = open.find((o) => o.serviceKey === b.key && o.positionId === 'keys')!;
		expect(seat).toBeTruthy();
		expect((await setBandOffer(db, { rota: G, slotId: seat.slotId, on: true })).ok).toBe(true);
		expect((await leaderInbox(db, FROM)).offers.map((o) => o.first)).toEqual(['Sam']);
		const cover = await coverList(db, b.key, 'keys', 'Someone Else');
		expect(cover.map((c) => c.first)).toContain('Sam');
		// not on service a's cover list: they already hold a seat there
		expect((await coverList(db, a.key, 'keys', 'Someone Else')).map((c) => c.first)).not.toContain(
			'Sam'
		);
	});

	it('ticks "learned it" only on a service they hold, shown by first name', async () => {
		const { db, a, b } = await seated();
		expect(await setLearned(db, { rota: G, serviceKey: b.key, on: true })).toBe(false);
		expect(await setLearned(db, { rota: G, serviceKey: a.key, on: true })).toBe(true);
		const got = await learnedFor(db, [a.key], G);
		expect(got.get(a.key)).toEqual({ mine: true, names: ['Sam'] });
	});
});
