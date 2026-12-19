// People can be put on dates in the jobs of a team added in the hub (docs/TEAMS-AS-DATA-AUDIT.md
// slice 6). Its leader fills its places with the same writer, pick list and stale check as an AV
// job, and nobody else's. The person sees the seat as theirs; the AV and Creative numbers, gaps and
// email lists do not move. Made-up team `xyz`, placeholder people.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The Places page reads which emails are on; none are here.
vi.hoisted(() => {
	(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
		env: {}
	};
});
import fixture from '../../../fixtures/snapshot.json';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { jobName, setCatalog } from '#lib/catalog.js';
import { crewOf } from '#lib/chat-crew.js';
import { mayOpenPage, adminPages } from '#lib/admin-nav.js';
import { NOT_NEEDED, type Action, type Snapshot, type SlotKey } from '#lib/rota-types.js';
import {
	boardSlots,
	everySeat,
	personIn,
	serviceSlots,
	slotsHeld,
	slotTeam,
	teamSeats
} from '#lib/slots.js';
import { setTeamFeatures } from '#lib/team-features.js';
import { setTeamNames } from '#lib/team-names.js';
import { askableFor, jobStats, weekStats } from './admin-data';
import { fillCandidates } from './admin-fill';
import { hubCatalogAction, loadCatalog } from './catalog';
import { confirm, confirmationsFor, heldSlots, isConfirmed } from './confirmations';
import { forYou } from './for-you';
import { learnOptions } from './learn-requests';
import { addDays, listPeople, listTraining, servicesInRange, withTeamSeats } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { seatPeople } from './order-recipients';
import { refreshMirror } from './sync';
import { seedRota } from './rota-seed.testutil';
import { unansweredOnRow } from './service-nudges';
import { callAction } from './sheet';
import { loadTeamFeatures, loadTeamNames } from './teams-db';
import { addTeamMember } from './team-members';
import { createTeam, retireTeam } from './teams-manage';
import { loadMySundays } from './team-sundays';
import { loadPeople } from './service-page/people';
import { leadTeams } from '#lib/service-lead.js';
import { answerCards } from '#lib/home/my-home.js';
import { swapPage } from './swaps';
import { cantPart, confirmPart, isPartId, myTeamCards, partId, rowOf } from './team-part';
import { teamSeatActions, teamSeatDays } from './team-seats';
import { loadYourPart } from './service-page/your-part';
import { render } from 'svelte/server';
import CoverPicker from '#lib/components/CoverPicker.svelte';

const NOW = new Date('2026-12-15T15:00:00Z');
const TODAY = '2026-12-15';
const ROLES = {
	xyz: ['volunteer', 'av:member', 'xyz:lead'],
	creative: ['volunteer', 'creative:lead'],
	av: ['volunteer', 'coordinator', 'av:member'],
	worship: ['guest', 'worship:lead'],
	member: ['volunteer', 'xyz:member'],
	admin: ['volunteer', 'admin']
} as unknown as Record<string, AnyRole[]>;
/** A home with nothing on it but the rota's dates. */
const HOME = { from: TODAY, handed: [], band: [], choir: null, requests: [], events: [] };
const OTHERS = ['creative', 'av', 'worship', 'member'];

let db: ReturnType<typeof memoryD1>;
let sam: string;
let pat: string;
let door: string;
const act = (a: Action) => callAction({ DB: db } as never, a);
const mirror = () => refreshMirror({ DB: db }, { force: true, who: 'test' });
const rows = async () => withTeamSeats(db, await servicesInRange(db, TODAY, addDays(TODAY, 55)));
const first = async () => (await rows()).find((r) => !r.special)!;
const seats = () =>
	db.raw
		.prepare(`SELECT service_id, slot, person, version FROM assignments ORDER BY 1, 2`)
		.all() as { service_id: string; slot: string; person: string }[];
const others = () => seats().filter((r) => !r.slot.includes(`:${door}:`));
const actions = teamSeatActions(() => ({
	env: { DB: db } as never,
	db,
	refresh: mirror
}));

/** Posts one of the page's actions; the status, thrown or returned (200 when it worked). */
async function post(who: string, action: 'slot' | 'seat', body: Record<string, string>) {
	const url = new URL('https://hub.example/admin/setup/places');
	const locals = { roles: ROLES[who], role: 'volunteer', rota: 'Pat', user: { id: 'u1' } };
	try {
		const r = await actions[action]({
			locals: locals as unknown as App.Locals,
			url,
			request: new Request(url, { method: 'POST', body: new URLSearchParams(body) })
		});
		return 'status' in r ? (r.status as number) : 200;
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return e.status;
		throw e;
	}
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
	db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	await createTeam(db, 'Pat', ['admin'], { key: 'xyz', name: 'Welcome' });
	await loadTeamNames(db);
	await loadTeamFeatures(db);
	await loadCatalog(db);
	const people = (await listPeople(db)).filter((p) => p.full && p.status === 'On rota');
	[sam, pat] = people.map((p) => p.rota);
	for (const subject of [sam, pat])
		await addTeamMember(db, { subject, kind: 'rota', team: 'xyz', level: 'member' }, 'Pat');
	const job = { team: 'xyz', name: 'Door', hue: 'cam', icon: 'mic', arriveMinutes: 15 };
	expect(
		await hubCatalogAction(db, { action: 'addJob', by: 'Pat', ...job } as Action)
	).toMatchObject({ ok: true });
	door = (await loadCatalog(db)).jobs.find((j) => j.name === 'Door')!.key;
	// Sam is trained for it; Pat is on the team and is not.
	db.raw
		.prepare(
			`INSERT INTO job_marks (job, name, value, changed_at, changed_by) VALUES (?, ?, 'Trained', ?, 'Pat')`
		)
		.run(door, people[0].full, NOW.toISOString());
	await mirror();
});
afterEach(() => {
	vi.useRealTimers();
	setCatalog(null);
	setTeamNames(null);
	setTeamFeatures(null);
});

/** A Door place on the first Sunday, with `person` in it when one is given. */
async function place(person = '') {
	const row = await first();
	expect(await post('xyz', 'seat', { id: row.id, seat: `trad ${door}` })).toBe(200);
	const slot = `trad:${door}:1` as SlotKey;
	if (person)
		expect(await post('xyz', 'slot', { id: row.id, slot, value: person, expected: '' })).toBe(200);
	return { id: row.id, slot, row: (await rows()).find((r) => r.id === row.id)! };
}

describe('the team’s leader', () => {
	it('adds a place, fills it, empties it and takes it away; no other seat changes', async () => {
		const was = others();
		const { id, slot, row } = await place(sam);
		expect(slotTeam(slot)).toBe('xyz');
		expect(personIn(row, slot)).toBe(sam);
		expect(teamSeats(row, 'xyz')).toEqual([slot]);
		const set = (value: string, expected: string) =>
			post('xyz', 'slot', { id, slot, value, expected });
		expect(await set('', sam)).toBe(200);
		expect(await set(NOT_NEEDED, '')).toBe(200);
		expect(teamSeats(await first())).toEqual([]);
		expect(others()).toEqual(was);
		// And back again: the same place, not a second one.
		expect(await post('xyz', 'seat', { id, seat: `trad ${door}` })).toBe(200);
		expect(teamSeats(await first())).toEqual([slot]);
	});

	it('is refused a stale edit, someone not trained for it and someone not on the team', async () => {
		const { id, slot } = await place(sam);
		const try_ = (value: string, expected: string) =>
			post('xyz', 'slot', { id, slot, value, expected });
		expect(await try_('', '')).toBe(409);
		expect(await try_(pat, sam)).toBe(400);
		const outsider = (await listPeople(db)).find((p) => ![sam, pat].includes(p.rota))!;
		db.raw
			.prepare(
				`INSERT INTO job_marks (job, name, value, changed_at, changed_by) VALUES (?, ?, 'Trained', ?, 'Pat')`
			)
			.run(door, outsider.full, NOW.toISOString());
		expect(await try_(outsider.rota, sam)).toBe(400);
		expect(personIn(await first(), slot)).toBe(sam);
	});

	it('sees its own places only, with who is busy said beside the name, never why', async () => {
		const row = await first();
		await act({ action: 'setAway', by: 'Pat', id: row.id, person: sam, away: true });
		await place();
		const got = await teamSeatDays(db, 'xyz', TODAY);
		expect(got).toMatchObject({ name: 'Welcome', jobs: 1, anyone: true });
		const day = got.days.find((d) => d.id === row.id)!;
		expect(day.seats).toHaveLength(1);
		expect(day.seats[0]).toMatchObject({ job: 'Door', person: '', yes: false });
		expect(day.seats[0].options.map((o) => o.label)).toEqual([
			'Needed',
			`${sam} (busy that day)`,
			'Take this place away'
		]);
		expect(JSON.stringify(got)).not.toMatch(/"away"|\(away\)/);
	});
});

describe('someone on no rota who has no email', () => {
	it('is named and never offered or accepted: they could not sign in to see the seat', async () => {
		const { id, slot } = await place();
		const off = (await listPeople(db)).find((p) => p.rota === sam)!;
		db.raw.prepare(`UPDATE av_people SET status = 'Not on rota' WHERE rota = ?`).run(off.rota);
		db.raw.prepare(`UPDATE people SET creative_rota = 0, band_rota = 0`).run();
		db.raw.prepare(`UPDATE av_people SET email = '' WHERE rota = ?`).run(off.rota);
		await mirror();
		const p = (await listPeople(db)).find((x) => x.rota === sam)!;
		expect([p.status, !!p.creativeRota, !!p.bandRota]).toEqual(['Not on rota', false, false]);
		const got = await teamSeatDays(db, 'xyz', TODAY);
		expect(got).toMatchObject({ anyone: false, unseen: [sam] });
		expect(await post('xyz', 'slot', { id, slot, value: sam, expected: '' })).toBe(400);
	});
});

describe('nobody else’s', () => {
	it('fills no AV or Creative place, and no other leader fills the team’s', async () => {
		const { id, slot } = await place(sam);
		const was = seats();
		for (const s of ['tradSound', 'photo', 'trad:camera:2', 'day:photo:2', 'nonsense'])
			expect(await post('xyz', 'slot', { id, slot: s, value: '' }), s).toBe(403);
		for (const job of ['sound', 'photo', 'nonsense'])
			expect(await post('xyz', 'seat', { id, seat: `trad ${job}` }), job).toBe(403);
		for (const who of OTHERS) {
			expect(await post(who, 'slot', { id, slot, value: '', expected: sam }), who).toBe(403);
			expect(await post(who, 'seat', { id, seat: `trad ${door}` }), who).toBe(403);
		}
		expect(seats()).toEqual(was);
		expect(await post('admin', 'slot', { id, slot, value: '', expected: sam })).toBe(200);
	});

	it('the page is the team’s leader’s and an admin’s, and nobody’s once the team is retired', async () => {
		const page = adminPages.find((p) => p.href === '/admin/setup/places')!;
		const open = () => Object.keys(ROLES).filter((who) => mayOpenPage(page, ROLES[who]));
		expect(open()).toEqual(['xyz', 'admin']);
		const { id, slot } = await place(sam);
		await retireTeam(db, 'Pat', ['admin'], 'xyz');
		await loadTeamNames(db);
		await loadTeamFeatures(db);
		expect(open()).toEqual([]);
		expect(await post('admin', 'slot', { id, slot, value: '', expected: sam })).toBe(403);
		// The date still reads: the seat is kept, and nothing that reads it fails.
		expect(personIn(await first(), slot)).toBe(sam);
	});
});

describe('what the seat changes, and what it does not', () => {
	/** A date with a Door place for Sam, who has an AV job the same day. */
	async function both() {
		const { id, slot } = await place(sam);
		const row = (await rows()).find((r) => r.id === id)!;
		const free = serviceSlots(row.slots).find((k) => row.slots[k] !== sam)!;
		if (!slotsHeld(row.slots, sam).length)
			db.raw
				.prepare(`UPDATE assignments SET person = ? WHERE service_id = ? AND slot = ?`)
				.run(sam, id, free);
		await mirror();
		return { id, slot, row: (await rows()).find((r) => r.id === id)! };
	}
	const deps = { db, refresh: mirror } as unknown as Parameters<typeof cantPart>[0];
	const run = () => ({ ...deps, db, sheet: { DB: db } as never });
	const home = async () => {
		const { next, upcoming } = await loadMySundays(db, sam, TODAY);
		const cards = [...(next ? [next] : []), ...upcoming, ...(await myTeamCards(db, sam, TODAY))];
		return answerCards({ ...HOME, cards });
	};
	/** Sam's AV yes for a row still counts. */
	const avYes = async (id: string) => {
		const row = (await rows()).find((r) => r.id === id)!;
		const said = (await confirmationsFor(db, [id])).find((c) => c.person === sam);
		return isConfirmed(row, sam, said);
	};

	it('asks on their home for both jobs of one date, each with its own answer', async () => {
		const { id, slot, row } = await both();
		const av = slotsHeld(row.slots, sam);
		const card = async () => (await home()).find((c) => c.date === row.date);
		const items = (await card())!.items;
		expect(items.map((x) => x.key).sort()).toEqual(
			[...av.map((k) => `job:${id}:${k}`), `job:${partId(id)}:${slot}`].sort()
		);
		const door_ = items.find((x) => x.key.endsWith(slot))!;
		expect(door_).toMatchObject({ team: 'xyz', name: 'Door', tag: 'Welcome' });
		expect(door_.accept.fields).toEqual({ id: partId(id) });
		expect(door_.decline).toEqual({ url: '/my?/cantPart', fields: { id: partId(id) } });
		expect([isPartId(partId(id)), isPartId(id), rowOf(partId(id))]).toEqual([true, false, id]);

		// Yes to Door says nothing about the AV job, and the other way round.
		expect(await confirmPart(db, sam, partId(id), TODAY)).toMatchObject({ ok: true });
		expect(await avYes(id)).toBe(false);
		expect((await card())!.items.map((x) => x.team)).not.toContain('xyz');
		const seat = async () =>
			(await teamSeatDays(db, 'xyz', TODAY)).days.find((d) => d.id === id)!.seats[0];
		expect(await seat()).toMatchObject({ person: sam, yes: true });
		expect(await confirm(db, sam, id, TODAY)).toMatchObject({ ok: true });
		expect(await avYes(id)).toBe(true);
		expect(await card()).toBeUndefined();
	});

	it('"I can’t make it" opens that place only, and tells the team’s leader and nobody else', async () => {
		const { id, slot, row } = await both();
		const av = slotsHeld(row.slots, sam);
		await confirm(db, sam, id, TODAY);
		await confirmPart(db, sam, partId(id), TODAY);
		const was = others();
		expect(await cantPart(run(), sam, partId(id), TODAY, 'Back next week')).toMatchObject({
			ok: true
		});
		const now = (await rows()).find((r) => r.id === id)!;
		expect(personIn(now, slot)).toBe('');
		expect([slotsHeld(now.slots, sam), now.away.includes(sam), others()]).toEqual([av, false, was]);
		expect(await avYes(id)).toBe(true);
		const notes = async (who: string) =>
			(
				await forYou(db, {
					rota: 'Lee',
					roles: ROLES[who],
					today: TODAY,
					now: NOW.toISOString()
				})
			).items.filter((i) => i.kind === 'cant');
		expect(await notes('xyz')).toEqual([
			expect.objectContaining({
				detail: 'Still open: Door, Traditional. They said: Back next week',
				href: '/admin/setup/places'
			})
		]);
		for (const who of OTHERS) expect(await notes(who), who).toEqual([]);
		// Put back, the old yes does not count; filled, the note goes.
		expect(await post('xyz', 'slot', { id, slot, value: sam, expected: '' })).toBe(200);
		expect(await notes('xyz')).toEqual([]);
		const seat = (await teamSeatDays(db, 'xyz', TODAY)).days.find((d) => d.id === id)!.seats[0];
		expect(seat).toMatchObject({ person: sam, yes: false });
	});

	it('is refused to anyone who does not hold a place there, and on a past date', async () => {
		const { id } = await place(sam);
		const no = { ok: false };
		expect(await confirmPart(db, pat, partId(id), TODAY)).toMatchObject(no);
		expect(await cantPart(run(), pat, partId(id), TODAY)).toMatchObject(no);
		expect(await cantPart(run(), sam, partId(id), '2027-06-01')).toMatchObject(no);
		expect(await confirmPart(db, sam, partId('nope'), TODAY)).toMatchObject(no);
		// Today, once its services are over.
		const { date } = await first();
		vi.setSystemTime(new Date(`${date}T23:30:00Z`));
		expect(await cantPart(run(), sam, partId(id), date)).toMatchObject(no);
	});

	it('the AV "I can’t make it" leaves the place alone, and no swap or learner is offered for it', async () => {
		const { id, slot, row } = await both();
		const held = heldSlots(row, sam);
		expect(held.split(',')).not.toContain(slot);
		const swap = JSON.stringify(await swapPage(db, sam, id, TODAY, NOW));
		const learn = JSON.stringify(await learnOptions(db, pat, TODAY));
		expect([swap.includes(door), learn.includes(door)]).toEqual([false, false]);
		expect(
			await act({ action: 'cantMakeIt', by: sam, id, expected: held } as Action)
		).toMatchObject({ ok: true });
		await mirror();
		const now = (await rows()).find((r) => r.id === id)!;
		expect([slotsHeld(now.slots, sam), personIn(now, slot)]).toEqual([[], sam]);
	});

	it('the service page shows both jobs as theirs, the added team’s in a block of its own', async () => {
		const { id, slot, row } = await both();
		const day = async () => ({
			date: row.date,
			today: TODAY,
			rows: await servicesInRange(db, row.date, row.date),
			team: 'av' as const
		});
		const me = { roles: ROLES.member, rota: sam, person: sam, acting: false };
		const part = await loadYourPart(db, me, await day());
		expect(part!.rota.map((r) => [r.id, r.jobs.map((j) => j.slot)])).toEqual([
			[id, slotsHeld(row.slots, sam)],
			[partId(id), [slot]]
		]);
		// The sheet prints the job as it comes: a name, never the added job's key.
		expect(part!.rota[1].jobs.map((j) => j.job)).toEqual([jobName(door)]);
		expect(jobName(door)).not.toBe(door);
		// "I can't": cover is only looked up for the desks, so it says nothing of this place.
		const shown = (r: (typeof part & object)['rota'][number]) =>
			render(CoverPicker, {
				props: {
					id: r.id,
					jobs: r.jobs.map((j) => ({ slot: j.slot, role: j.job, tone: j.tone as never }))
				}
			}).body;
		expect(shown(part!.rota[0])).toContain('Has someone already said yes?');
		expect(shown(part!.rota[1])).not.toContain('Nobody else is free');
		const { you } = await loadPeople(db, me, await day());
		expect(you).toHaveLength(slotsHeld(row.slots, sam).length + 1);
	});

	it('someone on an AV job that day is busy too, and the job is not named', async () => {
		const { id, slot, row } = await both();
		const jobs = slotsHeld(row.slots, sam).map((k) => SLOT_INFO[k].job);
		expect(jobs.length).toBeGreaterThan(0);
		const day = async () =>
			(await teamSeatDays(db, 'xyz', TODAY)).days.find((d) => d.id === id)!.seats;
		expect((await day()).find((s) => s.slot === slot)).toMatchObject({ person: sam, busy: true });
		expect(await post('xyz', 'slot', { id, slot, value: '', expected: sam })).toBe(200);
		const open = (await day()).find((s) => s.slot === slot)!;
		expect(open.busy).toBe(false);
		expect(open.options.map((o) => o.label)).toContain(`${sam} (busy that day)`);
		for (const job of jobs) expect(JSON.stringify(await day())).not.toContain(job);
	});

	it('a retired team’s later places ask for nothing on home', async () => {
		const { slot } = await place(sam);
		const asked = async () => (await home()).flatMap((c) => c.items.map((x) => x.key));
		expect((await asked()).some((k) => k.endsWith(slot))).toBe(true);
		await retireTeam(db, 'Pat', ['admin'], 'xyz');
		await loadTeamNames(db);
		await loadTeamFeatures(db);
		expect(await myTeamCards(db, sam, TODAY)).toEqual([]);
		expect((await asked()).some((k) => k.endsWith(slot))).toBe(false);
	});

	/** The service page's People part on the first Sunday, for someone with these roles. */
	const peopleFor = async (roles: AnyRole[], rota = 'Lee') => {
		const { date } = await first();
		return loadPeople(
			db,
			{ roles, rota, person: rota, acting: false },
			{ date, today: TODAY, rows: await servicesInRange(db, date, date), team: 'av' }
		);
	};
	const cardOf = (p: Awaited<ReturnType<typeof peopleFor>>) =>
		p.people.services.flatMap((s) => s.cards).filter((c) => c.team === 'xyz');

	it('is a card of its own on the service page, and the other cards stay as they were', async () => {
		const was = await peopleFor(ROLES.av);
		expect(cardOf(was)).toEqual([]);
		const { id, slot } = await place(sam);
		expect(await post('xyz', 'seat', { id, seat: `trad ${door}` })).toBe(200);
		const now = await peopleFor(ROLES.av);
		expect(cardOf(now)).toEqual([
			expect.objectContaining({ label: 'Welcome', yours: false, total: 2, filled: 1 })
		]);
		expect(cardOf(now)[0].seats[0]).toMatchObject({ key: slot, job: 'Door', mark: 'wait' });
		const without = (p: typeof now) =>
			p.people.services.map((s) => s.cards.filter((c) => c.team !== 'xyz'));
		expect(without(now)).toEqual(without(was));
		// Counted in its own service only.
		const totals = (p: typeof now) =>
			Object.fromEntries(p.people.services.map((s) => [s.title, s.total]));
		expect(totals(now)).toEqual({ ...totals(was), Traditional: totals(was).Traditional + 2 });
	});

	it('shows someone outside the team what another team’s card shows, and no more', async () => {
		await place(sam);
		for (const who of ['av', 'creative', 'worship'] as const) {
			const page = await peopleFor(ROLES[who]);
			const [card] = cardOf(page);
			const av = page.people.services.flatMap((s) => s.cards).find((c) => c.team === 'av')!;
			expect(Object.keys(card).sort(), who).toEqual(Object.keys(av).sort());
			expect(Object.keys(card.seats[0]).sort(), who).toEqual(Object.keys(av.seats[0]).sort());
			expect([card.yours, card.seats[0].you], who).toEqual([false, false]);
			const full = (await listPeople(db)).find((p) => p.rota === sam)!.full;
			expect(JSON.stringify(page), who).not.toContain(full);
		}
	});

	it('comes first for the team’s own people, with the chip for who is on', async () => {
		await place(sam);
		const at = async (roles: string[], rota: string) => {
			const p = await peopleFor(roles as AnyRole[], rota);
			const trad = p.people.services.find((s) => s.title === 'Traditional')!;
			return { first: trad.cards[0].team, you: p.you.filter((y) => y.job === 'Door') };
		};
		expect(await at(['guest', 'xyz:member'], pat)).toEqual({ first: 'xyz', you: [] });
		const mine = await at(['guest', 'xyz:member'], sam);
		expect(mine.you).toEqual([expect.objectContaining({ service: 'Traditional', answer: 'wait' })]);
	});

	it('asks for nobody once the team is retired, and still says who was on', async () => {
		const { id } = await place(sam);
		expect(await post('xyz', 'seat', { id, seat: `trad ${door}` })).toBe(200);
		await retireTeam(db, 'Pat', ['admin'], 'xyz');
		await loadTeamNames(db);
		await loadTeamFeatures(db);
		expect(cardOf(await peopleFor(ROLES.av))).toEqual([
			expect.objectContaining({ label: 'Welcome', total: 1, filled: 1 })
		]);
	});

	it('gives its leader no leader part on the service page', async () => {
		expect(leadTeams(ROLES.xyz, true)).toEqual([]);
	});

	it('is never an AV or Creative gap, count, ask, nudge, crew member or order email', async () => {
		const before = await rows();
		const facts = async (list: typeof before) => {
			const [people, training] = await Promise.all([listPeople(db), listTraining(db)]);
			return {
				weeks: weekStats(list),
				jobs: jobStats(list),
				board: boardSlots(list),
				gaps: fillCandidates(list, people, training).map((f) => `${f.id} ${f.slot}`),
				crew: list.map((r) => crewOf(r.slots, 'Traditional')),
				order: list.map((r) => seatPeople(r, { service: 'Traditional', special: false } as never)),
				service: list.map((r) => serviceSlots(r.slots))
			};
		};
		const was = await facts(before);
		const { id, slot } = await place();
		expect(await facts(await rows())).toEqual(was);
		expect(await askableFor(db, TODAY, id, slot)).toEqual([]);
		// With someone in it who holds nothing else that day, they are still on neither desk's list.
		const free = { slots: {}, teamSlots: { [slot]: sam } } as never;
		expect(everySeat(free)).toContain(slot);
		expect(unansweredOnRow(free, [])).toEqual({ av: [], creative: [] });
	});

	it('stopping the job takes it off later dates, and bringing it back puts it back', async () => {
		const { slot } = await place(sam);
		const retire = (retired: boolean) =>
			hubCatalogAction(db, {
				action: 'retireJob',
				by: 'Pat',
				team: 'xyz',
				key: door,
				retired
			} as Action);
		expect(await retire(true)).toMatchObject({ ok: true });
		await loadCatalog(db);
		await mirror();
		expect(teamSeats(await first())).toEqual([]);
		expect(await retire(false)).toMatchObject({ ok: true });
		await loadCatalog(db);
		await mirror();
		expect(personIn(await first(), slot)).toBe(sam);
	});

	it('an added service cannot be stopped while only this team’s person is on it', async () => {
		const add = { name: 'Evening', time: '17:00', placeId: 'main', streamed: false, from: TODAY };
		await hubCatalogAction(
			db,
			{ action: 'addService', by: 'Pat', ...add, counts: { sound: 1 } } as Action,
			NOW
		);
		const key = (await loadCatalog(db)).types.find((t) => t.name === 'Evening')!.key;
		await mirror();
		const { id } = await first();
		expect(await post('xyz', 'seat', { id, seat: `${key} ${door}` })).toBe(200);
		const at = { id, slot: `${key}:${door}:1` };
		expect(await post('xyz', 'slot', { ...at, value: sam, expected: '' })).toBe(200);
		const stop = () =>
			hubCatalogAction(
				db,
				{ action: 'retireService', by: 'Pat', key, retired: true } as Action,
				NOW
			);
		expect(await stop()).toMatchObject({ ok: false, reason: 'invalid' });
		expect(await post('xyz', 'slot', { ...at, value: '', expected: sam })).toBe(200);
		expect(await stop()).toMatchObject({ ok: true });
	});
});
