// Events rota, slice 2 (docs/REFERENCE.md "Events rota"): worship band members off the rota, the readers
// behind Needs you, For you and the supervision prompts. Real migrations (node:sqlite);
// placeholder names and addresses only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import type { EventInput } from '#lib/events.js';
import { guestMayJoin, isGuestKey } from '#lib/worship-access.js';
import { supervisionFlags } from '#lib/minors.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	assignPlace,
	crewsBetween,
	eventsForQueue,
	myUpcomingEvents,
	placesGivenTo,
	saveEvent,
	shortEvents,
	takePlace
} from './events';
import { guestFirst, placeName, worshipGuests } from './event-guests';

const TODAY = '2026-12-03';
let db: ReturnType<typeof memoryD1>;

const input = (over: Partial<EventInput> = {}): EventInput => ({
	team: 'worship',
	title: 'Carol night',
	date: '2026-12-10',
	start: '18:00',
	endTime: null,
	place: 'Sanctuary',
	notes: '',
	roles: [
		{ id: '', name: 'Keys', needs: 1, jobKey: null },
		{ id: '', name: 'Sound', needs: 1, jobKey: 'sound' }
	],
	...over
});

async function add(over: Partial<EventInput> = {}) {
	const r = await saveEvent(db, null, input(over), 'Jordan');
	if (!r.ok) throw new Error(r.problem);
	return r.event;
}

function signedIn(id: string, email: string) {
	db.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, '', ?, 1, 0, 0)`
		)
		.run(id, email);
}

function worshipRow(email: string, name: string | null) {
	db.raw
		.prepare(
			`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at, name)
			 VALUES (?, 'email', 'worship', 'member', 'grant', 'Jordan', '2026-12-01', ?)`
		)
		.run(email, name);
}

beforeEach(() => {
	db = memoryD1();
});

describe('worship band members off the rota', () => {
	it('the rule: Worship events only, never a job role', () => {
		expect(isGuestKey('guest:abc')).toBe(true);
		expect(isGuestKey('Sam Placeholder')).toBe(false);
		expect(guestMayJoin('worship', null)).toBe(true);
		expect(guestMayJoin('worship', 'sound')).toBe(false);
		expect(guestMayJoin('creative', null)).toBe(false);
		expect(guestMayJoin('av', null)).toBe(false);
	});

	it('lists only people who have signed in, by first name, never an address', async () => {
		worshipRow('pat@example.test', 'Pat Placeholder');
		worshipRow('lee@example.test', null);
		worshipRow('nobody@example.test', 'Never Signed');
		signedIn('u1', 'pat@example.test');
		signedIn('u2', 'lee@example.test');
		const guests = await worshipGuests(db, []);
		expect(guests).toEqual([
			{ key: 'guest:u1', name: 'Pat', full: 'Pat Placeholder' },
			{ key: 'guest:u2', name: 'Worship team', full: 'Worship team' }
		]);
		expect(JSON.stringify(guests)).not.toContain('@');
		expect(guestFirst('x@example.test')).toBe('Worship team');
	});

	it('leaves out anyone On rota (they are in the team list by rota name)', async () => {
		worshipRow('sam@example.test', 'Sam');
		signedIn('u3', 'sam@example.test');
		const guests = await worshipGuests(db, [{ email: 'sam@example.test', status: 'On rota' }]);
		expect(guests).toEqual([]);
	});

	it('a manager puts a guest on a Worship role; never on a job role or another team', async () => {
		const ev = await add();
		const keys = ev.roles.find((r) => r.name === 'Keys')!;
		const sound = ev.roles.find((r) => r.name === 'Sound')!;
		const ok = await assignPlace(db, ev.id, keys.id, 'guest:u1', 'Jordan', TODAY);
		expect(ok.ok).toBe(true);
		const job = await assignPlace(db, ev.id, sound.id, 'guest:u1', 'Jordan', TODAY);
		expect(job).toEqual({ ok: false, reason: 'guest' });
		const av = await add({
			team: 'av',
			roles: [{ id: '', name: 'Lights', needs: 1, jobKey: null }]
		});
		const other = await assignPlace(db, av.id, av.roles[0].id, 'guest:u1', 'Jordan', TODAY);
		expect(other).toEqual({ ok: false, reason: 'guest' });
	});

	it('a guest key never takes a place itself', async () => {
		const ev = await add();
		const r = await takePlace(db, ev.id, ev.roles[0].id, 'guest:u1', TODAY);
		expect(r).toEqual({ ok: false, reason: 'guest' });
	});

	it('their own events and "You\'re on" read by the key; others see a first name', async () => {
		const ev = await add();
		await assignPlace(db, ev.id, ev.roles[0].id, 'guest:u1', 'Jordan', TODAY);
		expect((await myUpcomingEvents(db, 'guest:u1', TODAY)).map((m) => m.roles)).toEqual([['Keys']]);
		const given = await placesGivenTo(db, 'guest:u1', TODAY);
		expect(given.map((g) => [g.event.title, g.role])).toEqual([['Carol night', 'Keys']]);
		const guests = [{ key: 'guest:u1', name: 'Pat' }];
		expect(placeName('guest:u1', guests, (n) => n)).toBe('Pat');
		expect(placeName('guest:zz', guests, (n) => n)).toBe('Worship team');
		expect(placeName('Sam Placeholder', guests, (n) => n.split(' ')[0])).toBe('Sam');
	});
});

describe('places given and places taken', () => {
	it('"You\'re on" is only for places a manager gave, not ones the person took', async () => {
		db.raw
			.prepare(
				`INSERT INTO training (name, camera, sound, pro, stream, note, sort) VALUES ('Sam Placeholder', '', 'Trained', '', '', '', 0)`
			)
			.run();
		const ev = await add({ team: 'av' });
		const sound = ev.roles.find((r) => r.name === 'Sound')!;
		await takePlace(db, ev.id, sound.id, 'Sam Placeholder', TODAY);
		expect(await placesGivenTo(db, 'Sam Placeholder', TODAY)).toEqual([]);
		const keys = ev.roles.find((r) => r.name === 'Keys')!;
		await assignPlace(db, ev.id, keys.id, 'Sam Placeholder', 'Jordan', TODAY);
		expect((await placesGivenTo(db, 'Sam Placeholder', TODAY)).map((g) => g.role)).toEqual([
			'Keys'
		]);
	});
});

describe('short of crew (Needs you, For you)', () => {
	const coord: AnyRole[] = ['coordinator'];
	const creativeLead: AnyRole[] = ['volunteer', 'creative:lead', 'creative:member'];

	it('own teams only, the next two weeks, places still open', async () => {
		// A role with no job is the event's own team's.
		const runner = { id: '', name: 'Runner', needs: 2, jobKey: null };
		await add({ team: 'creative', title: 'Soon creative', roles: [runner] });
		await add({ team: 'worship', title: 'Soon worship' });
		await add({ team: 'creative', title: 'Far creative', date: '2027-01-30' });
		const lead = await shortEvents(db, creativeLead, false, TODAY, '2026-12-17');
		expect(lead.map((e) => e.title)).toEqual(['Soon creative']);
		expect(lead[0].open).toBe(2);
		const all = await eventsForQueue(db, coord, TODAY);
		expect(all.map((e) => e.title).sort()).toEqual(['Soon creative', 'Soon worship']);
		expect(await eventsForQueue(db, ['volunteer', 'av:member'], TODAY)).toEqual([]);
	});

	it('a full event drops off', async () => {
		const ev = await add({ roles: [{ id: '', name: 'Keys', needs: 1, jobKey: null }] });
		await assignPlace(db, ev.id, ev.roles[0].id, 'Pat Placeholder', 'Jordan', TODAY);
		expect(await eventsForQueue(db, coord, TODAY)).toEqual([]);
	});
});

describe('supervision on events', () => {
	const day = (iso: string) => iso;
	const flags = (people: string[], minors: string[]) =>
		supervisionFlags({
			isMinor: (n) => minors.includes(n),
			services: [],
			plans: [],
			events: [{ id: 'e1', title: 'Carol night', date: '2026-12-10', people }],
			day
		});

	it('a calm prompt when everyone on the crew is under 18, and none with an adult', () => {
		const one = flags(['Robin'], ['Robin']);
		expect(one).toHaveLength(1);
		expect(one[0]).toMatchObject({ kind: 'event', event: 'e1', key: 'event:e1' });
		expect(one[0].text).toBe(
			'2026-12-10, Carol night: Robin is under 18 and is the only one on the crew.'
		);
		expect(flags(['Robin', 'Kit'], ['Robin', 'Kit'])[0].text).toContain(
			'everyone on the crew is under 18'
		);
		expect(flags(['Robin', 'Pat'], ['Robin'])).toEqual([]);
		// A band member off the rota is never marked under 18, so counts as the adult there.
		expect(flags(['Robin', 'guest:u1'], ['Robin'])).toEqual([]);
		expect(flags(['Pat'], [])).toEqual([]);
	});

	it('the words never sound like a rule or a block', () => {
		const t = flags(['Robin'], ['Robin'])[0].text;
		expect(t).not.toMatch(/must|not allowed|policy|cannot|blocked/i);
	});

	it('crewsBetween gives each event with anyone on it, and its people once', async () => {
		const ev = await add({ roles: [{ id: '', name: 'Keys', needs: 2, jobKey: null }] });
		await add({ title: 'Nobody yet' });
		await assignPlace(db, ev.id, ev.roles[0].id, 'Robin', 'Jordan', TODAY);
		const crews = await crewsBetween(db, TODAY, '2026-12-31');
		expect(crews).toEqual([
			{ id: ev.id, title: 'Carol night', date: '2026-12-10', people: ['Robin'] }
		]);
	});
});
