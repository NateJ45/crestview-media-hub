// The service page's People part over the real migrations (node:sqlite): the rota fixture, the
// band switched on and off, a band seat marked can't, a special service, an added service, an
// event with no service, a date with nothing, and a name shared by two people. Placeholder names.
import { describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { Service, Snapshot } from '#lib/rota-types.js';
import { DEFAULT_CATALOG, setCatalog } from '#lib/catalog.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { serviceKey } from '#lib/band.js';
import { ensureBandServices, setBandMember, setBandSlot } from '../band-rota';
import { heldSlots } from '../confirmations';
import { memoryD1 } from '../d1-sqlite.testutil';
import { servicesInRange } from '../db';
import { saveEvent } from '../events';
import { claimShoot, createShoot } from '../shoots';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';
import { buildPeople, loadPeople, type PeopleInput } from './people';
import type { ServiceDay, ServiceViewer } from './context';

const SUNDAY = '2026-12-06';
const TODAY = '2026-11-30';
const SPECIAL = '2026-12-24';
const FROM = '2026-11-20';
const TO = '2027-01-31';

const snap = () => {
	const s = structuredClone(fixture) as Snapshot;
	for (const [rota, full] of [
		['Bailey', 'Bailey Example'],
		['Quinn', 'Quinn Example']
	])
		s.people.push({
			rota,
			full,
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

async function ready(band = true) {
	const db = memoryD1();
	await seedRota(db, snap());
	if (band) {
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		for (const rota of ['Bailey', 'Quinn'])
			await setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
		await ensureBandServices(db, FROM, TO, 'Pat');
	}
	return db;
}

const viewer = (over: Partial<ServiceViewer> = {}): ServiceViewer => ({
	roles: ['volunteer', 'av:member'],
	rota: 'Lee',
	person: 'Lee',
	acting: false,
	...over
});

async function peopleOn(db: ReturnType<typeof memoryD1>, date: string, v = viewer()) {
	const rows = await servicesInRange(db, date, date);
	const day: ServiceDay = { date, today: TODAY, rows, team: 'av' };
	return loadPeople(db, v, day);
}

const seatOf = (db: ReturnType<typeof memoryD1>, key: string, position: string, seat = 1) =>
	db.raw
		.prepare(
			`SELECT s.person, s.service_key FROM band_slots s WHERE s.service_key = ? AND s.position_id = ? AND s.seat = ?`
		)
		.get(key, position, seat);

describe('one Sunday from the rota', () => {
	it('shows each service with its seats, in time order, and counts Photo and Video once', async () => {
		const db = await ready(false);
		const { people } = await peopleOn(db, SUNDAY);
		expect(people.services.map((s) => s.title)).toEqual(['Contemporary', 'Traditional']);
		const first = people.services[0];
		const creative = first.cards.find((c) => c.team === 'creative')!;
		// Photo is open and Video is Taylor: both on the first service, once.
		expect(creative.seats.map((s) => s.job)).toEqual(['Photo', 'Video']);
		expect(people.services[1].cards.some((c) => c.team === 'creative')).toBe(false);
		expect(people.services[0].time).toBe('9:00 am');
		const av = first.cards.find((c) => c.team === 'av')!;
		expect(first.total).toBe(av.total + creative.total);
		// Traditional has no ProPresenter yet: an open place, said in the count.
		const trad = people.services[1];
		const tradAv = trad.cards.find((c) => c.team === 'av')!;
		expect(tradAv.seats.find((s) => s.job === 'ProPresenter')?.mark).toBe('open');
		expect(trad.filled).toBeLessThan(trad.total);
	});

	it('marks the viewer, their answer and their team first', async () => {
		const db = await ready(false);
		const row = (await servicesInRange(db, SUNDAY, SUNDAY))[0];
		db.raw
			.prepare(`INSERT INTO confirmations (person, service_id, slots, at) VALUES (?, ?, ?, ?)`)
			.run('Lee', row.id, heldSlots(row, 'Lee'), '2026-11-29T12:00:00Z');
		const { people, you } = await peopleOn(db, SUNDAY);
		const cont = people.services.find((s) => s.title === 'Contemporary')!;
		const sound = cont.cards[0].seats.find((s) => s.you)!;
		expect(sound).toMatchObject({ job: 'Sound', name: 'Lee', mark: 'yes' });
		expect(you).toEqual([
			expect.objectContaining({ job: 'Sound', answer: 'yes', service: 'Contemporary' })
		]);
		// Said yes is counted, the unanswered are not.
		expect(cont.yes).toBe(1);
	});

	it('gives first names only, with an initial when two people share one', async () => {
		const s = snap();
		s.people.push({ ...s.people[0], rota: 'Sam Lopez', full: 'Sam Lopez' });
		s.people.push({ ...s.people[0], rota: 'Jordan Rivera', full: 'Jordan Rivera' });
		const row = s.services.find((x) => x.id === SUNDAY)!;
		row.slots.contSound = 'Jordan Rivera';
		row.slots.tradSound = 'Sam Lopez';
		row.slots.tradPro = 'Sam';
		const db = memoryD1();
		await seedRota(db, s);
		const { people } = await peopleOn(db, SUNDAY);
		const text = JSON.stringify(people);
		expect(text).not.toContain('Rivera');
		expect(text).not.toContain('Lopez');
		expect(text).toContain('Jordan');
		expect(text).toContain('Sam L.');
	});

	it('is the same for a viewer on no team, with every card closed to start', async () => {
		const db = await ready(false);
		const { people } = await peopleOn(
			db,
			SUNDAY,
			viewer({ roles: ['guest', 'pastor'], rota: '', person: 'guest:p1' })
		);
		for (const b of people.services) for (const c of b.cards) expect(c.yours).toBe(false);
	});
});

describe('standby, learning and who is away', () => {
	it('gives them to the AV side and away names only to a reader with rota.read', async () => {
		const db = await ready(false);
		const vol = (await peopleOn(db, SUNDAY)).people;
		expect(vol.learning).toBe('Alex');
		expect(vol.away).toBeNull();
		const lead = (await peopleOn(db, SUNDAY, viewer({ roles: ['admin'] }))).people;
		expect(lead.away).toEqual({ count: 1, names: ['Sam'] });
	});
	it('never gives standby or learning to a worship-only or Creative-only person', async () => {
		const db = await ready(false);
		for (const role of ['worship:member', 'creative:member'] as const) {
			const p = (
				await peopleOn(db, SUNDAY, viewer({ roles: ['guest', role], rota: '', person: 'guest:g1' }))
			).people;
			expect(p.learning).toBe('');
			expect(p.standby).toBe('');
		}
	});
});

describe('the band', () => {
	it('is drawn for everyone with seats, and a seat marked can not reads as open with no name', async () => {
		const db = await ready();
		const key = serviceKey(SUNDAY, 'cont');
		for (const [position, seat, rota] of [
			['keys', 1, 'Bailey'],
			['vocals', 1, 'Quinn']
		] as const)
			await setBandSlot(db, {
				serviceKey: key,
				positionId: position,
				seat,
				person: rota,
				expected: '',
				by: 'Pat'
			});
		db.raw
			.prepare(
				`INSERT INTO band_confirmations (service_key, rota, position_id, seat, confirmed_at) VALUES (?, 'Bailey', 'keys', 1, '2026-12-01T00:00:00Z')`
			)
			.run(key);
		db.raw
			.prepare(
				`INSERT INTO band_declines (service_key, rota, position_id, seat, declined_at) VALUES (?, 'Quinn', 'vocals', 1, '2026-12-02T00:00:00Z')`
			)
			.run(key);
		expect(seatOf(db, key, 'keys')).toMatchObject({ person: 'Bailey' });
		const { people } = await peopleOn(db, SUNDAY);
		const band = people.services
			.find((s) => s.title === 'Contemporary')!
			.cards.find((c) => c.team === 'band')!;
		expect(band.seats.find((s) => s.job === 'Piano/Keys')).toMatchObject({
			name: 'Bailey',
			mark: 'yes'
		});
		const vocals = band.seats.find((s) => s.job === 'Vocals')!;
		expect(vocals).toMatchObject({ name: '', mark: 'open' });
		expect(JSON.stringify(people)).not.toContain('Quinn');
		// An open optional seat is not a place anyone needs.
		const optional = band.seats.find((s) => s.optional)!;
		expect(optional.mark).toBe('open');
		expect(band.total).toBe(band.seats.filter((s) => !(s.optional && s.mark === 'open')).length);
	});

	it('is left out while the band rota is switched off', async () => {
		const db = await ready(false);
		const { people } = await peopleOn(db, SUNDAY);
		for (const b of people.services) expect(b.cards.some((c) => c.team === 'band')).toBe(false);
	});

	it('marks the viewer on a band seat', async () => {
		const db = await ready();
		const key = serviceKey(SUNDAY, 'cont');
		await setBandSlot(db, {
			serviceKey: key,
			positionId: 'keys',
			seat: 1,
			person: 'Bailey',
			expected: '',
			by: 'Pat'
		});
		const { you } = await peopleOn(
			db,
			SUNDAY,
			viewer({ roles: ['guest', 'worship:member'], rota: 'Bailey', person: 'Bailey' })
		);
		expect(you).toEqual([expect.objectContaining({ job: 'Piano/Keys', answer: 'wait' })]);
	});
});

describe('special services, added services and events', () => {
	it('shows a special service as one block under its own name', async () => {
		const db = await ready(false);
		const { people } = await peopleOn(db, SPECIAL);
		const specials = people.services.filter((s) => s.special);
		expect(specials.length).toBeGreaterThan(0);
		expect(specials[0].time).toBeNull();
		expect(specials[0].title.length).toBeGreaterThan(0);
	});

	it('shows an added service by itself, with its own time', () => {
		const ID = 'svc1a2b3c';
		setCatalog({
			...DEFAULT_CATALOG,
			types: [
				...DEFAULT_CATALOG.types,
				{
					key: ID,
					name: 'Evening',
					placeId: 'main',
					streamed: false,
					time: '17:00',
					retired: false,
					version: 1
				}
			]
		} as never);
		const row = {
			id: 'r1',
			date: SUNDAY,
			special: false,
			note: '',
			standby: '',
			learning: '',
			away: [],
			slots: {
				tradSound: 'Sam',
				contSound: 'Pat',
				[`${ID}:sound:1`]: 'Jordan',
				photo: '',
				video: ''
			}
		} as unknown as Service;
		const { people } = buildPeople({
			date: SUNDAY,
			today: TODAY,
			rows: [row],
			confirms: [],
			setup: null,
			band: null,
			events: [],
			guests: new Map(),
			viewer: viewer(),
			showStandby: false,
			showAway: false
		} satisfies PeopleInput);
		expect(people.services.map((s) => s.title)).toContain('Evening');
		const evening = people.services.find((s) => s.title === 'Evening')!;
		expect(evening.cards[0].seats.map((s) => s.name)).toEqual(['Jordan']);
		setCatalog(null);
	});

	it('shows an event on a date with no service, and nothing else', async () => {
		const db = await ready(false);
		const r = await saveEvent(
			db,
			null,
			{
				team: 'av',
				title: 'Carol sing',
				date: '2026-12-18',
				start: '18:00',
				endTime: '19:00',
				place: 'Sanctuary',
				notes: '',
				roles: [{ id: '', name: 'Sound', needs: 2, jobKey: 'sound' }]
			},
			'Pat'
		);
		expect(r.ok).toBe(true);
		const { people } = await peopleOn(db, '2026-12-18', viewer({ roles: ['admin'] }));
		expect(people.services).toEqual([]);
		expect(people.events).toHaveLength(1);
		expect(people.events[0].crew[0]).toMatchObject({ job: 'Sound', open: 2 });
	});

	it("fills an empty Photo or Video place with the service's shoot crew", () => {
		const row = {
			id: SPECIAL,
			date: SPECIAL,
			special: true,
			note: 'Christmas Eve, one service at 5:00 pm',
			standby: '',
			learning: '',
			away: [],
			slots: { tradStream: 'Morgan', photo: 'Sam', video: '' }
		} as unknown as Service;
		const claim = (person: string, job: 'photo' | 'video') => ({
			person,
			job,
			claimedAt: '',
			uploadedAt: null,
			uploadNote: ''
		});
		const input = (shoots: PeopleInput['shoots'], who = viewer({ rota: 'Lee', person: 'Lee' })) =>
			buildPeople({
				date: SPECIAL,
				today: TODAY,
				rows: [row],
				confirms: [],
				setup: null,
				band: null,
				events: [],
				guests: new Map(),
				viewer: who,
				showStandby: false,
				showAway: false,
				shoots
			});
		const seat = (r: ReturnType<typeof buildPeople>, job: string) =>
			r.people.services[0].cards.flatMap((c) => c.seats).find((s) => s.job === job)!;
		const eve = (start: string) => ({
			date: SPECIAL,
			start,
			status: 'open' as const,
			claims: [claim('Lee', 'video'), claim('Jordan', 'photo')]
		});
		// No shoot: Video is open.
		expect(seat(input([]), 'Video')).toMatchObject({ name: '', mark: 'open' });
		// Lee took Video on the 4pm shoot: Lee is on Video, it is Lee's own, and a chip says so.
		const on = input([eve('16:00')]);
		expect(seat(on, 'Video')).toMatchObject({ name: 'Lee', mark: 'yes', you: true });
		expect(on.you.map((y) => y.job)).toContain('Video');
		// The rota's own Photo person keeps the place.
		expect(seat(on, 'Photo')).toMatchObject({ name: 'Sam' });
		// Someone else sees Lee there, not as their own.
		expect(
			seat(input([eve('16:00')], viewer({ rota: 'Pat', person: 'Pat' })), 'Video')
		).toMatchObject({ name: 'Lee', you: false });
		// A morning shoot that day is not this service's.
		expect(seat(input([eve('09:00')]), 'Video')).toMatchObject({ name: '', mark: 'open' });
	});

	it('names a shoot crew member who is off the rota, never a blank place', async () => {
		const db = await ready(false);
		db.raw
			.prepare(
				`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
				 VALUES ('u-quinn', 'Quinn Example', 'quinn.guest@example.org', 1, '2026-11-01', '2026-11-01')`
			)
			.run();
		const made = await createShoot(
			db,
			{
				title: 'Carols',
				date: SPECIAL,
				start: '16:00',
				endTime: '',
				place: 'Hall',
				kind: 'video',
				needs: '1',
				brief: 'Video: The choir',
				situations: '',
				uploadBy: '2026-12-28',
				albumUrl: ''
			},
			'Pat'
		);
		if (!made.ok) throw new Error('shoot not made');
		await claimShoot(db, made.shoot.id, 'guest:u-quinn', 'video', TODAY);
		const { people } = await peopleOn(db, SPECIAL, viewer({ rota: 'Pat', person: 'Pat' }));
		const video = people.services[0].cards.flatMap((c) => c.seats).find((s) => s.job === 'Video')!;
		expect(video).toMatchObject({ name: 'Quinn', mark: 'yes' });
	});

	it('is empty on a date with nothing', async () => {
		const db = await ready(false);
		const { people } = await peopleOn(db, '2026-12-02');
		expect(people.services).toEqual([]);
		expect(people.events).toEqual([]);
	});
});

describe('AV, the band and Creative', () => {
	const VIEWERS: Record<string, Partial<ServiceViewer>> = {
		av: {},
		creative: { roles: ['guest', 'creative:member'], rota: 'Taylor', person: 'Taylor' },
		band: { roles: ['guest', 'worship:member'], rota: 'Bailey', person: 'Bailey' },
		admin: { roles: ['volunteer', 'admin', 'av:member'], rota: 'Pat', person: 'Pat' },
		pastor: { roles: ['guest', 'pastor'], rota: '', person: 'guest:p1' }
	};
	/** The band's seat ids are made at random: numbered in the order they appear. */
	const steady = (v: unknown) => {
		const ids = new Map<string, string>();
		return JSON.stringify(v, null, '\t').replace(/"band:([^"]+)"/g, (_, id: string) => {
			if (!ids.has(id)) ids.set(id, `band:#${ids.size + 1}`);
			return `"${ids.get(id)}"`;
		});
	};

	// The file was written by the code before a hub-added team had a card (main, 2026-12-15).
	it('read exactly as they did before a team added in the hub had a card', async () => {
		const db = await ready();
		const out: string[] = [];
		for (const date of [SUNDAY, '2026-12-13', SPECIAL])
			for (const [who, v] of Object.entries(VIEWERS))
				out.push(`# ${date} ${who}`, steady(await peopleOn(db, date, viewer(v))));
		await expect(out.join('\n') + '\n').toMatchFileSnapshot('./people.snap.txt');
	});
});
