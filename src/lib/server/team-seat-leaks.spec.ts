// The places of a team added in the hub never reach an AV, Creative or band figure, list or email,
// nor anyone's calendar feed but the person's own (docs/TEAMS-AS-DATA-AUDIT.md slice 6). Two hubs, the same but for those places: one person
// seated only there (past dates too), one holding an AV job as well on the same date, one on
// standby, one away, a yes and a "can't make it". Every reader below must answer the same on both.
// A new reader of the rota gets a line here. Made-up team `xyz`, placeholder people.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { hubCatalogAction, loadCatalog } from './catalog';
import { setCatalog } from '#lib/catalog.js';
import { crewOf, crewRoomId } from '#lib/chat-crew.js';
import { creativeHealth } from '#lib/creative-health.js';
import { fullRota } from '#lib/full-rota.js';
import { myYear } from '#lib/my-year.js';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { allSlots, boardSlots, everySeat, slotsHeld, teamSeats } from '#lib/slots.js';
import { setTeamFeatures } from '#lib/team-features.js';
import { setTeamNames } from '#lib/team-names.js';
import { jobStats, overviewData, scheduleData, weekStats } from './admin-data';
import { arrivalBoard } from './arrivals';
import { buildFeed } from './calendar-feed';
import { crewFacts, crewRoomsNow } from './chat-crew';
import { companionFeed } from './companion';
import { confirmationsBetween, dayConfirmation, heldSlots, slotStates } from './confirmations';
import { creativeCants } from './creative-desk';
import { creativeAlerts, loadWeek, runCreativeMail } from './creative-mail';
import { creativePeople } from './creative-people';
import {
	addDays,
	listPeople,
	listTraining,
	openSlots,
	servicesInRange,
	sundaysFor,
	withTeamSeats
} from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { forYou } from './for-you';
import { runFridayMail } from './friday-mail';
import { loadInsights } from './insights';
import { runLaterMail } from './later-mail';
import { learnOptions } from './learn-requests';
import { futureJobs } from './leaving';
import { jobsOnService } from './live-view';
import { minorsNow } from './minors';
import { needsItems, railSunday } from './rail';
import { leaderGlance } from './people-glance';
import { profileData } from './people-profile';
import { loadPublicSunday, loadBench, loadOpenRoles } from './public-sunday';
import { gatherRecap, recapDays } from './recap';
import { reportData } from './report-data';
import { requestStats } from './requests';
import { draftHelper, draftInput } from './rota-draft';
import { aheadShareFor, healthData, teamHealth } from './rota-health';
import { seedRota } from './rota-seed.testutil';
import { buildSearchIndex, searchNow } from './search-sources';
import { callAction } from './sheet';
import { unansweredFor } from './service-nudges';
import { openJobsFor } from './slot-offers';
import { computeStats } from './stats';
import { runSundayMail } from './sunday-mail';
import { swapPage } from './swaps';
import { refreshMirror } from './sync';
import { addTeamMember, teamInputsFor } from './team-members';
import { loadMySundays, loadThisSunday } from './team-sundays';
import { createTeam, retireTeam } from './teams-manage';
import { loadTeamFeatures, loadTeamNames } from './teams-db';
import { runTeamPlaceMail } from './team-place-mail';
import { sundayTeam } from './thanks';
import { staffData } from './staff-data';
import { housekeepingPlan } from './av-housekeeping';
import { runWeekMail } from './week-mail';
import { loadOrderAlerts } from './worship-watch';
import { loadXpFacts, sundaysServed } from './xp';

const NOW = new Date('2026-12-15T15:00:00Z');
const TODAY = '2026-12-15';
const BOTH = '2026-12-20'; // Sam is on Camera here, and on Door in the hub that has the seats
const PEOPLE = ['Sam', 'Quinn', 'Pat', 'Jordan', 'Lee'];
const ORIGIN = 'https://hub.example.org';
const LEADER = ['volunteer', 'admin'] as AnyRole[];
type Db = ReturnType<typeof memoryD1>;

let door: string;

async function hub(withSeats: boolean): Promise<Db> {
	const db = memoryD1();
	const snap = structuredClone(fixture) as Snapshot;
	snap.people.push({
		...structuredClone(snap.people[0]),
		rota: 'Quinn',
		full: 'Quinn Example',
		email: 'quinn@example.com'
	});
	await seedRota(db, snap);
	await createTeam(db, 'Pat', ['admin'], { key: 'xyz', name: 'Welcome' });
	await loadTeamNames(db);
	await loadTeamFeatures(db);
	await loadCatalog(db);
	for (const subject of ['Sam', 'Quinn'])
		await addTeamMember(db, { subject, kind: 'rota', team: 'xyz', level: 'member' }, 'Pat');
	const job = { team: 'xyz', name: 'Door', hue: 'cam', icon: 'mic', arriveMinutes: 15 };
	await hubCatalogAction(db, { action: 'addJob', by: 'Pat', ...job } as Action);
	door = (await loadCatalog(db)).jobs.find((j) => j.name === 'Door')!.key;
	await refreshMirror({ DB: db }, { force: true, who: 'test' });
	const say = (person: string, id: string, slots: string) =>
		db.raw
			.prepare(`INSERT INTO confirmations (person, service_id, slots, at) VALUES (?, ?, ?, ?)`)
			.run(person, id, slots, NOW.toISOString());
	// Sam has said yes to Camera in both hubs: a Door place must not cancel it.
	const [row] = await servicesInRange(db, BOTH, BOTH);
	say('Sam', BOTH, heldSlots(row, 'Sam'));
	// An AV change in both, so there is a note for someone to compare.
	const change = { id: '2026-12-27', slot: 'tradPro', value: 'Jordan', expected: '' };
	expect(
		await callAction({ DB: db } as never, { action: 'setSlot', by: 'Pat', ...change } as Action)
	).toMatchObject({ ok: true });
	if (withSeats) {
		const seat = (id: string, slot: string, person: string) =>
			db.raw
				.prepare(
					`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by) VALUES (?, ?, ?, ?, 'Pat')`
				)
				.run(id, slot.replace('door', door), person, NOW.toISOString());
		for (const id of ['2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13'])
			seat(id, 'trad:door:1', 'Quinn');
		seat('2026-11-29', 'trad:door:2', 'Sam');
		seat(BOTH, 'trad:door:1', 'Sam');
		seat(BOTH, 'trad:door:2', 'Quinn');
		seat(BOTH, 'trad:door:3', 'Pat'); // on standby that day
		seat(BOTH, 'day:door:1', 'Jordan'); // away that day
		seat('2026-12-24', 'day:door:1', 'Quinn');
		seat('2026-12-27', 'trad:door:1', 'Quinn');
		seat('2026-12-27', 'trad:door:2', '');
		seat('2026-12-27', 'trad:door:3', 'Lee'); // away that day
		say('Quinn', `${BOTH}#teams`, `trad:${door}:2`);
		db.raw
			.prepare(`INSERT INTO declines (id, person, service_id, slot, at) VALUES ('d1', ?, ?, ?, ?)`)
			.run('Quinn', '2026-12-27', `trad:${door}:2`, NOW.toISOString());
	}
	await refreshMirror({ DB: db }, { force: true, who: 'test' });
	return db;
}

const crewRoom = crewRoomId(BOTH, 'Traditional');
const viewer = (rota: string, roles: AnyRole[]) => ({
	rota,
	roles,
	today: TODAY,
	now: NOW.toISOString()
});

const entries = (ics: string) => ics.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT\r\n/g) ?? [];
const plain = (event: string) => event.replaceAll('\r\n ', '');
const doors = (ics: string) => entries(ics).filter((e) => plain(e).includes(door));
const withoutDoor = (ics: string) => doors(ics).reduce((rest, e) => rest.replace(e, ''), ics);

/** Every reader of the rota that is AV's, Creative's, the band's or a person's AV and Creative list. */
const READERS: Record<string, (db: Db) => Promise<unknown>> = {
	'the seats of every row': async (db) => {
		const rows = await servicesInRange(db, '2026-01-01', '2027-12-31');
		return rows.map((r) => [
			r.id,
			r.slots,
			allSlots(r.slots),
			PEOPLE.map((p) => [slotsHeld(r.slots, p), heldSlots(r, p)]),
			crewOf(r.slots, 'Traditional')
		]);
	},
	'board, weeks and jobs figures': async (db) => {
		const rows = await servicesInRange(db, TODAY, addDays(TODAY, 55));
		return [boardSlots(rows), weekStats(rows), jobStats(rows), await openSlots(db, TODAY, 60)];
	},
	insights: (db) => Promise.all(PEOPLE.map((p) => loadInsights(db, { rota: p, person: p }, TODAY))),
	'rota health': (db) =>
		Promise.all([healthData(db, TODAY), teamHealth(db, TODAY), aheadShareFor(db, TODAY)]),
	'creative health': async (db) =>
		creativeHealth(
			await servicesInRange(db, '2026-01-01', '2027-12-31'),
			await listPeople(db),
			await listTraining(db),
			TODAY,
			'2026-01-01'
		),
	'daily figures': (db) => computeStats(db, TODAY),
	report: (db) => reportData(db, TODAY),
	'cover figures': (db) => requestStats(db, '2026-01-01T00:00:00Z', '2027-01-01T00:00:00Z'),
	'draft fairness': (db) => Promise.all([draftHelper(db, TODAY, 8, NOW), counts(db)]),
	'said yes, not yet, can’t': async (db) => {
		const rows = await servicesInRange(db, TODAY, '2026-12-31');
		const said = (await confirmationsBetween(db, TODAY, '2026-12-31')).filter(
			(c) => !c.serviceId.endsWith('#teams')
		);
		return [dayConfirmation(rows, said, []), rows.map((r) => slotStates(r, said, []))];
	},
	'the leaders’ overview': (db) => overviewData(db, TODAY, NOW.toISOString()),
	'the schedule desk': (db) => scheduleData(db, TODAY, 8, NOW),
	'Needs you rows': (db) => needsItems({}, db, LEADER, TODAY),
	'Creative can’t-make-its and alerts': async (db) => [
		await creativeCants(db, TODAY),
		await creativeAlerts(db, '2026-12-01T00:00:00Z', TODAY),
		await loadWeek(db, BOTH),
		await creativePeople(db, TODAY)
	],
	'who has not answered': async (db) =>
		Promise.all(
			(await servicesInRange(db, TODAY, '2026-12-31')).map((r) =>
				unansweredFor(db, r, { band: false })
			)
		),
	// A person's own feed has their own place in it and no other change (calendar-feed.ts).
	'calendar feed, less your own places': async (db) =>
		Promise.all(PEOPLE.map(async (p) => withoutDoor((await buildFeed(db, p, TODAY, NOW))!))),
	'companion feed': (db) => Promise.all(PEOPLE.map((p) => companionFeed(db, p, NOW))),
	'the top bar’s Sunday': (db) => Promise.all(PEOPLE.map((p) => railSunday(db, p, TODAY))),
	'a person’s AV and Creative dates': (db) =>
		Promise.all(
			PEOPLE.map(async (p) => [
				await loadMySundays(db, p, TODAY),
				await sundaysFor(db, p, TODAY, 20),
				await loadThisSunday(db, p, TODAY),
				await openJobsFor(db, p, TODAY),
				await swapPage(db, p, BOTH, TODAY, NOW),
				await learnOptions(db, p, TODAY)
			])
		),
	'full rota': async (db) => {
		const rows = await servicesInRange(db, TODAY, '2027-01-31');
		return PEOPLE.map((p) => fullRota(rows, p, ['photo', 'video']));
	},
	'served, year, thanks and recap': async (db) => [
		await Promise.all(
			PEOPLE.map(async (p) => [
				await sundaysServed(db, p, TODAY),
				await loadXpFacts(db, {
					person: p,
					rota: p,
					roles: ['volunteer', 'av:member'],
					today: TODAY
				}),
				myYear(await servicesInRange(db, '2026-01-01', '2026-12-31'), p, TODAY)
			])
		),
		await sundayTeam(db, '2026-12-13'),
		await gatherRecap(db, '2026-12-13', TODAY),
		await recapDays(db, TODAY)
	],
	'a person’s page for leaders': (db) =>
		Promise.all(
			PEOPLE.map(async (p) => [
				await profileData(db, p, TODAY),
				await leaderGlance(db, p, TODAY, { minors: true })
			])
		),
	'teams worked out from the rota': (db) =>
		listPeople(db).then((all) => Promise.all(all.map((p) => teamInputsFor(db, p, TODAY)))),
	'housekeeping of the rota': async (db) => {
		const plan = await housekeepingPlan(db, NOW);
		return [plan, await staffData(db, TODAY, NOW)];
	},
	'future jobs, live run, arrivals, crews': async (db) => [
		await futureJobs(db, TODAY),
		await Promise.all(
			PEOPLE.map((rota) =>
				jobsOnService(db, { rota, roles: ['volunteer'] as AnyRole[] }, BOTH, 'Traditional')
			)
		),
		await arrivalBoard(db, BOTH),
		await crewRoomsNow(db, NOW),
		await crewFacts(db, crewRoom),
		[...(await minorsNow(db, TODAY))],
		await loadOrderAlerts(db, NOW)
	],
	'public pages': async (db) => [
		await loadPublicSunday(db, TODAY),
		await loadOpenRoles(db, TODAY),
		await loadBench(db, TODAY)
	],
	search: async (db) => {
		const who = { roles: LEADER, rota: 'Quinn', today: TODAY, now: NOW };
		return [await searchNow(db, who), await buildSearchIndex(db, who)];
	},
	// A person's own line about their own place is theirs (team-place-mail.ts); no other line moves.
	'For you, less your own places': (db) =>
		Promise.all(
			PEOPLE.flatMap((p) =>
				['av:member', 'coordinator', 'creative:lead'].map(async (role) => {
					const { items } = await forYou(db, viewer(p, ['volunteer', role] as AnyRole[]));
					for (const i of items.filter((x) => x.key.startsWith('place:')))
						for (const o of PEOPLE.filter((x) => x !== p))
							expect(JSON.stringify(i)).not.toMatch(new RegExp(`\\b${o}\\b`));
					return items.filter((i) => !i.key.startsWith('place:'));
				})
			)
		),
	'notes written for people': async (db) =>
		db.raw
			.prepare(`SELECT person, kind, date, title, detail FROM notifications ORDER BY 1, 2, 3, 4`)
			.all()
};

/** Everything the draft weighs, less the rows themselves. */
async function counts(db: Db) {
	const { rows, ...rest } = await draftInput(db, TODAY, 8, NOW);
	return [rest, PEOPLE.map((p) => rows.filter((r) => slotsHeld(r.slots, p).length).length)];
}

/** Every email run over a week of ten o'clocks: who it goes to and what it says. */
async function mail(db: Db) {
	const out: { to: string[]; subject: string; text: string }[] = [];
	const fetch = (async (_: unknown, init?: RequestInit) => {
		out.push(JSON.parse(init!.body as string));
		return new Response('{"id":"x"}');
	}) as unknown as typeof globalThis.fetch;
	const on = Object.fromEntries(
		'WEEK SPECIAL FRIDAY ROTA COVER LEADERS DATES POSTER AWAY YEAR'
			.split(' ')
			.map((k) => [`MAIL_${k}`, 'on'])
	);
	const env = {
		...on,
		CREATIVE_EMAILS: 'on',
		MAIL_API_KEY: 'test-key-not-real',
		MAIL_FROM: 'Crestview Media <media@example.org>',
		LINK_SECRET: 'test-link-secret-not-real',
		PUBLIC_ORIGIN: 'https://hub.example.org'
	} as never;
	for (let d = 0; d < 7; d++) {
		const now = new Date(NOW.getTime() + d * 864e5);
		vi.setSystemTime(now);
		// A run sends a few at a time, so each is asked until it has nothing left.
		for (const run of [
			runWeekMail,
			runFridayMail,
			runSundayMail,
			runLaterMail,
			runCreativeMail,
			// Off until a leader switches it on, so it must add nothing here.
			runTeamPlaceMail
		])
			for (let n = 0; n < 5 && (await run(db, env, now, { fetch })); n++);
	}
	vi.setSystemTime(NOW);
	return out.map(({ to, subject, text }) => ({ to, subject, text }));
}

let without: Db;
let withSeats: Db;

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
	without = await hub(false);
	withSeats = await hub(true);
});
afterEach(() => {
	vi.useRealTimers();
	setCatalog(null);
	setTeamNames(null);
	setTeamFeatures(null);
});

describe('with and without an added team’s places', () => {
	it('the two hubs do differ: the places are there for the readers that ask for them', async () => {
		const plain = (db: Db) => servicesInRange(db, BOTH, BOTH);
		const at = async (db: Db) => (await withTeamSeats(db, await plain(db)))[0];
		// An ordinary read never carries them, so no page can send them by accident.
		expect((await plain(withSeats))[0]).not.toHaveProperty('teamSlots');
		expect(teamSeats(await at(without))).toEqual([]);
		const row = await at(withSeats);
		expect(teamSeats(row, 'xyz')).toHaveLength(4);
		expect(everySeat(row)).toHaveLength(allSlots(row.slots).length + 4);
		expect(await listTraining(withSeats)).toEqual(await listTraining(without));
	});

	it.each(Object.keys(READERS))('%s', async (name) => {
		const was = await READERS[name](without);
		expect(JSON.stringify(was).length).toBeGreaterThan(10);
		expect(await READERS[name](withSeats)).toEqual(was);
	});

	it('every email of a week, Friday’s included: the same people and the same words', async () => {
		const was = await mail(without);
		expect(was.some((m) => m.to.join().startsWith('sam@'))).toBe(true);
		expect(await mail(withSeats)).toEqual(was);
	}, 60_000);

	it('a person’s own calendar feed has their own places, and nobody else’s feed changes', async () => {
		const feed = async (db: Db, p: string) => (await buildFeed(db, p, TODAY, NOW, ORIGIN))!;
		const holders = ['Sam', 'Quinn', 'Pat', 'Jordan', 'Lee'];
		const others = (await listPeople(withSeats)).map((p) => p.rota);
		const rest = others.filter((p) => !holders.includes(p));
		expect(rest.length).toBeGreaterThan(0);
		for (const p of rest) expect(await feed(withSeats, p), p).toBe(await feed(without, p));
		for (const p of holders) {
			const now = await feed(withSeats, p);
			expect(doors(now).length, p).toBeGreaterThan(0);
			// Nobody else's name, and less those entries the file is the same, byte for byte.
			for (const o of others.filter((x) => x !== p))
				for (const e of doors(now)) expect(plain(e)).not.toMatch(new RegExp(`\\b${o}\\b`));
			expect(withoutDoor(now), p).toBe(await feed(without, p));
		}
		// Quinn is on Door on four Sundays back, all inside the feed's 28 days, and three dates ahead.
		const quinn = doors(await feed(withSeats, 'Quinn')).map(plain);
		const days = quinn.map((e) => /DTSTART[^:]*:(\d{8})/.exec(e)![1]);
		expect(days).toEqual([
			'20261122',
			'20261129',
			'20261206',
			'20261213',
			'20261220',
			'20261224',
			'20261227'
		]);
		const uids = quinn.map((e) => /UID:(.*)/.exec(e)![1].trim());
		expect(new Set(uids).size).toBe(uids.length);
		expect(uids[4]).toBe(`${BOTH}-${door}-traditional@crestview-media-hub`);
		expect(quinn[4]).toContain('SUMMARY:Crestview: Door\\, ');
		expect(quinn[4]).toContain(`URL:${ORIGIN}/my/schedule/${BOTH}`);
	});

	it('a renamed job keeps its entry, and a retired team’s places leave the feed', async () => {
		const quinn = async () => doors((await buildFeed(withSeats, 'Quinn', TODAY, NOW))!).map(plain);
		const uid = (e: string) => /UID:.*/.exec(e)![0];
		const was = await quinn();
		withSeats.raw.prepare(`UPDATE jobs SET name = 'Front door' WHERE key = ?`).run(door);
		await loadCatalog(withSeats);
		const renamed = await quinn();
		expect(renamed.map(uid)).toEqual(was.map(uid));
		expect(renamed[0]).toContain('Crestview: Front door');
		await retireTeam(withSeats, 'Pat', ['admin'], 'xyz');
		await loadTeamNames(withSeats);
		expect(await quinn()).toEqual([]);
	});

	// No catalogue: what a Worker whose read of it failed has. An added job is nobody's, never AV's.
	it.each(Object.keys(READERS))('%s, with no catalogue read', async (name) => {
		setCatalog(null);
		const was = await READERS[name](without);
		setCatalog(null);
		expect(await READERS[name](withSeats)).toEqual(was);
	});

	it('every email of a week, with no catalogue read', async () => {
		setCatalog(null);
		const was = await mail(without);
		expect(was.some((m) => m.to.join().startsWith('sam@'))).toBe(true);
		expect(await mail(withSeats)).toEqual(was);
	}, 60_000);
});
