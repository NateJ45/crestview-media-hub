// People: one filter by team and name, and every team the same shape (Planning Center plan, step
// 10). What a person sees about another and who may change which team must not widen, so each role
// is compared with the directory as it was, and every write is posted by every role. Real
// migrations, made-up teams `xyz` and `abc`, placeholder people.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { render } from 'svelte/server';
import fixture from '../../../fixtures/snapshot.json';
import { ACTING_ROLE, rolesOf, type AnyRole } from '#lib/capabilities.js';
import { catalog, setCatalog } from '#lib/catalog.js';
import type { PersonEdit } from '#lib/person-edit.js';
import type { DirectoryPerson } from '#lib/profiles.js';
import type { Action, Snapshot } from '#lib/rota-types.js';
import {
	followPicks,
	otherServiceSeats,
	type LeadPart,
	type LeadSeat,
	type PutOn
} from '#lib/service-lead.js';
import { setTeamFeatures } from '#lib/team-features.js';
import { setTeamNames } from '#lib/team-names.js';
import { dayPlaceUnused, eachService, wholeDayJob } from '#lib/teams.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

/** Who is looking: what the frame gives every page (ui/WhoCan.svelte). */
const shown: { data: Partial<App.PageData> } = { data: {} };
vi.mock('$app/state', () => ({ page: shown }));

const env: Record<string, unknown> = {
	DB: null,
	BETTER_AUTH_SECRET: 'spec',
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { hubCatalogAction, loadCatalog } = await import('./catalog');
const { servicesInRange } = await import('./db');
const { callAction } = await import('./sheet');
const { refreshMirror } = await import('./sync');
const { addTeamMember, listTeamMembers } = await import('./team-members');
const { loadTeamFeatures, loadTeamNames } = await import('./teams-db');
const { createTeam, setEachService } = await import('./teams-manage');
const { managedTeams, peopleTeams, shownAddedTeams } = await import('./people-teams');
const { loadDirectory } = await import('./profiles');
const { rosterDesk } = await import('./roster-route');
const { loadServicePage } = await import('./service-page/index');
const { leadActionsWith } = await import('./service-page/lead-actions');
const { personKeyOf } = await import('./teams-screen');
const page = await import('../../routes/(team)/my/team/people/+page.server');
const leaderPart = await import('../../routes/(team)/my/team/leader/+server');
const TeamCard = (await import('#lib/components/profile/TeamCard.svelte')).default;
const PickPeople = (await import('#lib/components/service/PickPeople.svelte')).default;

const NOW = new Date('2026-12-01T15:00:00Z');
const TODAY = '2026-12-01';
const team = (...t: string[]) => ['volunteer', ...t] as AnyRole[];
const ROLES: Record<string, AnyRole[]> = {
	volunteer: team('av:member'),
	worshipMember: ['guest', 'worship:member'] as AnyRole[],
	creative: team('creative:lead'),
	worship: team('worship:lead'),
	youth: team('youth:lead'),
	xyz: team('xyz:lead'),
	xyzMember: team('xyz:member'),
	av: rolesOf('coordinator'),
	admin: rolesOf('admin')
};
const WHO = Object.keys(ROLES);
let db: ReturnType<typeof memoryD1>;
const mirror = () => refreshMirror({ DB: db }, { force: true, who: 'test' });

const locals = (who: string) => ({
	roles: ROLES[who],
	role: who === 'admin' ? 'admin' : who === 'av' ? 'coordinator' : 'volunteer',
	rota: 'Sam',
	user: { id: 'u1', email: 'sam@example.com' }
});
const at = new URL('https://hub.example/my/team/people');
async function post(who: string, name: keyof typeof page.actions, body: Record<string, string>) {
	try {
		const r = (await page.actions[name]({
			locals: locals(who),
			url: at,
			request: new Request(at, { method: 'POST', body: new URLSearchParams(body) })
		} as never)) as { status?: number } | undefined;
		return r?.status ?? 200;
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return e.status;
		throw e;
	}
}
const load = async (who: string) =>
	(await page.load({ locals: locals(who), url: at, depends: () => {} } as never)) as {
		people: DirectoryPerson[];
		teams: Awaited<ReturnType<typeof peopleTeams>>;
		manages: string[];
	};

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
	db = memoryD1();
	env.DB = db;
	await seedRota(db, structuredClone(fixture) as Snapshot);
	await createTeam(db, 'Pat', ['admin'], { key: 'xyz', name: 'Welcome' });
	await createTeam(db, 'Pat', ['admin'], { key: 'abc', name: 'Kitchen' });
	await loadTeamNames(db);
	await loadTeamFeatures(db);
	const add = (subject: string, kind: 'rota' | 'email', t: string, level: 'member' | 'lead') =>
		addTeamMember(
			db,
			{ subject, kind, team: t, level, name: kind === 'email' ? 'Quinn Off' : null },
			'Pat'
		);
	await add('Riley', 'rota', 'xyz', 'member');
	await add('Jamie', 'rota', 'xyz', 'lead');
	await add('quinn@example.com', 'email', 'worship', 'member');
	await add('Robin', 'rota', 'creative', 'member');
	await add('Lee', 'rota', 'abc', 'member');
	await loadCatalog(db);
});
afterEach(() => {
	vi.useRealTimers();
	setCatalog(null);
	setTeamNames(null);
	setTeamFeatures(null);
});

describe('what each person sees', () => {
	it.each(WHO)('%s gets the directory as it was, and nothing more about anyone', async (who) => {
		const moderate = ['av', 'admin'].includes(who);
		const before = await loadDirectory(db, { person: 'Sam', moderate, all: moderate }, TODAY);
		const after = (await load(who)).people;
		// Somebody off the schedule is sent to the leaders who can put them on it, and to nobody else.
		expect(after.some((p) => p.off)).toBe(moderate);
		const four = ['av', 'creative', 'worship', 'youth'];
		const added = ['Welcome leader', 'Kitchen leader'];
		const cut = (p: DirectoryPerson) => {
			const { rows: _rows, ...rest } = p;
			return {
				...rest,
				tags: p.tags.filter((t) => !added.includes(t)),
				teams: p.teams.filter((t) => four.includes(t)),
				leads: p.leads.filter((t) => four.includes(t))
			};
		};
		expect(after.map(cut)).toEqual(before);
		// Nobody's hub-team place is in the directory as it was.
		expect(before.every((p) => p.teams.every((t) => four.includes(t)))).toBe(true);
	});

	it('who is on a team added in the hub shows only to its own leader and admins', async () => {
		for (const who of WHO) {
			const { people, teams } = await load(who);
			const seen = new Set(people.flatMap((p) => p.teams));
			const own = who === 'admin' ? ['xyz', 'abc'] : who === 'xyz' ? ['xyz'] : [];
			for (const t of ['xyz', 'abc']) {
				expect([who, t, seen.has(t)]).toEqual([who, t, own.includes(t)]);
				expect([who, t, teams.some((x) => x.id === t)]).toEqual([who, t, own.includes(t)]);
			}
			// Nor does a tag give it away: who leads it is said only to the same people.
			expect([who, people.some((p) => p.tags.includes('Welcome leader'))]).toEqual([
				who,
				own.includes('xyz')
			]);
		}
	});

	it('only whoever may change a team gets its controls', async () => {
		const may = async (who: string) => {
			const { people, teams } = await load(who);
			return {
				add: teams.filter((t) => t.add).map((t) => t.id),
				each: teams.filter((t) => t.each !== null).map((t) => t.id),
				jobs: teams.filter((t) => t.jobsHref).map((t) => t.id),
				roster: teams.filter((t) => t.addPerson).map((t) => t.id),
				off: [...new Set(people.flatMap((p) => Object.keys(p.rows ?? {})))].sort()
			};
		};
		const none = { add: [], each: [], jobs: [], roster: [], off: [] };
		for (const who of ['volunteer', 'worshipMember', 'xyzMember', 'youth'])
			expect([who, await may(who)]).toEqual([who, none]);
		expect(await may('creative')).toEqual({
			...none,
			add: ['creative'],
			each: ['creative'],
			jobs: ['creative'],
			off: ['creative']
		});
		expect(await may('worship')).toEqual({
			...none,
			add: ['worship'],
			each: ['worship'],
			jobs: ['worship'],
			off: ['worship']
		});
		expect(await may('xyz')).toEqual({
			...none,
			add: ['xyz'],
			each: ['xyz'],
			jobs: ['xyz'],
			off: ['xyz']
		});
		expect(await may('av')).toMatchObject({ add: [], each: ['av'], roster: ['av'], off: [] });
		expect(await may('admin')).toMatchObject({
			add: ['creative', 'worship', 'xyz', 'abc'],
			each: ['av', 'creative', 'worship', 'xyz', 'abc'],
			roster: ['av']
		});
	});

	it('the add list is short names behind opaque keys, and a lead’s row has no Take off', async () => {
		const { people, teams } = await load('xyz');
		const pick = teams.find((t) => t.id === 'xyz')!.add!;
		expect(pick.length).toBeGreaterThan(0);
		expect(pick.every((p) => /^[0-9a-f]{20}$/.test(p.value))).toBe(true);
		expect(JSON.stringify(teams)).not.toContain('Example');
		expect(JSON.stringify(teams)).not.toContain('@');
		expect(pick.map((p) => p.label)).not.toContain('Riley');
		expect(people.find((p) => p.rota === 'Jamie')!.rows).toBeUndefined();
		// Someone off the Roster: the row's number, never the address.
		const off = (await load('worship')).people.find((p) => p.offRoster)!;
		expect(off.rows).toEqual({ worship: expect.any(Number) });
		expect(JSON.stringify(off)).not.toContain('@');
	});

	it('a guardian looking at a child’s hub gets none of it', () => {
		const roles = ['acting', 'volunteer', 'creative:lead'] as unknown as AnyRole[];
		expect(managedTeams(roles, true)).toEqual([]);
		expect(shownAddedTeams(roles)).toEqual([]);
	});
});

describe('who may change a team', () => {
	const OWN: Record<string, string[]> = {
		creative: ['creative'],
		worship: ['worship'],
		xyz: ['xyz'],
		admin: ['creative', 'worship', 'xyz', 'abc']
	};
	it('adds a member to their own team only, and never a leader unless an admin', async () => {
		const key = await personKeyOf('spec', 'Alex');
		for (const who of WHO)
			for (const t of ['creative', 'worship', 'xyz', 'abc']) {
				const s = await post(who, 'teamAdd', { team: t, level: 'member', personKey: key });
				const ok = OWN[who]?.includes(t) ?? false;
				// 409 = already on it, from the role before.
				expect([who, t, ok ? [200, 409].includes(s) : s === 403]).toEqual([who, t, true]);
				if (who !== 'admin')
					expect(await post(who, 'teamAdd', { team: t, level: 'lead', personKey: key })).toBe(403);
			}
	});

	it('takes a member off their own team only', async () => {
		const row = (await listTeamMembers(db)).find((m) => m.team === 'creative')!;
		for (const who of WHO.filter((w) => !['creative', 'admin'].includes(w)))
			expect([who, await post(who, 'teamRemove', { id: String(row.id) })]).toEqual([who, 403]);
		expect(await post('creative', 'teamRemove', { id: String(row.id) })).toBe(200);
		expect((await listTeamMembers(db)).some((m) => m.id === row.id)).toBe(false);
	});

	it('changes "Different people at each service" for whoever runs that team’s jobs', async () => {
		const may: Record<string, string[]> = {
			av: ['av'],
			creative: ['creative'],
			worship: ['worship'],
			xyz: ['xyz'],
			admin: ['av', 'creative', 'worship', 'xyz', 'abc']
		};
		for (const who of WHO)
			for (const t of ['av', 'creative', 'worship', 'youth', 'xyz', 'abc']) {
				const s = await post(who, 'eachService', { team: t, on: 'yes' });
				if (may[who]?.includes(t)) expect([who, t, s]).toEqual([who, t, 200]);
				// Youth has no job list, so not even an admin's press changes it.
				else expect([who, t, s === 403 || s === 409]).toEqual([who, t, true]);
			}
	});
});

describe('the setting', () => {
	it('starts as each team already works', async () => {
		expect(['av', 'creative', 'band', 'worship', 'xyz'].map(eachService)).toEqual([
			true,
			false,
			true,
			true,
			true
		]);
		setTeamNames(null);
		expect(['av', 'creative', 'band'].map(eachService)).toEqual([true, false, true]);
	});

	it('keeps Photo and Video for the day until Creative has different people', async () => {
		const photo = { key: 'photo', team: 'creative', dayWide: true };
		expect(wholeDayJob(photo)).toBe(true);
		expect(dayPlaceUnused('photo', '')).toBe(false);
		await setEachService(db, 'Pat', ROLES.admin, 'creative', true);
		await loadTeamNames(db);
		expect([wholeDayJob(photo), wholeDayJob(photo, true)]).toEqual([false, true]);
		// A job its leader marked for the whole day stays that way.
		expect(wholeDayJob({ key: 'door', team: 'xyz', dayWide: true })).toBe(true);
		expect(dayPlaceUnused('photo', '')).toBe(true);
		expect(dayPlaceUnused('photo', 'Casey')).toBe(false);
	});

	it('lets a Photo place be added for one service only while it is on', async () => {
		const add = () =>
			callAction(
				{ DB: db } as never,
				{
					action: 'addSeat',
					by: 'Pat',
					id: '2026-12-06',
					part: 'cont',
					job: 'photo'
				} as Action
			);
		expect((await add()).ok).toBe(false);
		await setEachService(db, 'Pat', ROLES.admin, 'creative', true);
		expect((await add()).ok).toBe(true);
	});

	it('changes no date when it is switched', async () => {
		const was = await servicesInRange(db, TODAY, '9999-12-31');
		for (const t of ['av', 'creative', 'worship', 'xyz']) {
			await setEachService(db, 'Pat', ROLES.admin, t, true);
			await setEachService(db, 'Pat', ROLES.admin, t, false);
		}
		await mirror();
		expect(await servicesInRange(db, TODAY, '9999-12-31')).toEqual(was);
	});
});

describe('the same people all day', () => {
	const date = '2026-12-06';
	const lead = async (who: string) => {
		const v = { roles: ROLES[who], rota: 'Sam', person: 'Sam', acting: false };
		return (await loadServicePage(db, v, date, TODAY)).lead as Promise<LeadPart | null>;
	};
	const seat = (key: string, o: Partial<LeadSeat> = {}): LeadSeat => ({
		key: `r|${key}`,
		team: 'av',
		rowId: 'r',
		slot: key,
		band: null,
		person: '',
		candidates: ['Sam', 'Pat'].map((name) => ({
			name,
			label: name,
			why: [],
			lastServed: null,
			learning: false,
			warnings: []
		})),
		others: [],
		ask: null,
		pick: '',
		saidNo: '',
		...o
	});
	const all = (...s: LeadSeat[]) => Object.fromEntries(s.map((x) => [x.key, x]));

	it('offers the same job at the other service only when the team is off', () => {
		const [a, b, c] = [seat('tradSound'), seat('contSound'), seat('contPro')];
		expect(otherServiceSeats(all(a, b, c), [a])).toEqual([]);
		setTeamNames([{ key: 'av', name: 'AV', workspaceName: '', eachService: false }]);
		expect(otherServiceSeats(all(a, b, c), [a])).toEqual([b]);
		// A place that is taken is left alone, and changing one person is one place's business.
		expect(otherServiceSeats(all(a, { ...b, person: 'Lee' }), [a])).toEqual([]);
		expect(otherServiceSeats(all({ ...a, person: 'Lee' }, b), [{ ...a, person: 'Lee' }])).toEqual(
			[]
		);
	});

	it('puts on only people who are free there, one to a place', () => {
		const b = seat('contSound', { candidates: seat('x').candidates.slice(0, 1) });
		const got = followPicks([b], ['Pat', 'Sam', 'Lee']);
		expect(got.map((x) => [x.seat.slot, x.person])).toEqual([['contSound', 'Sam']]);
	});

	it('says so in the picker, and says nothing when the team is on', () => {
		const [a, b] = [seat('tradSound'), seat('contSound')];
		const html = () =>
			render(PickPeople, { props: { seats: [a], all: all(a, b), ondone: () => {} } }).body;
		expect(html()).not.toContain('Also put them on');
		setTeamNames([{ key: 'av', name: 'AV', workspaceName: '', eachService: false }]);
		expect(html()).toContain('Also put them on at Contemporary');
	});

	it('goes in as one write with one Undo, over the real rota', async () => {
		await setEachService(db, 'Pat', ROLES.admin, 'av', false);
		await loadTeamNames(db);
		db.raw
			.prepare(
				`UPDATE assignments SET person = '' WHERE service_id = ? AND slot IN ('tradSound', 'contSound')`
			)
			.run(date);
		await mirror();
		const part = (await lead('av'))!;
		const from = Object.values(part.seats).find((s) => s.slot === 'tradSound')!;
		const others = otherServiceSeats(part.seats, [from]);
		expect(others.map((s) => s.slot)).toEqual(['contSound']);
		const person = from.candidates.find((c) =>
			others[0].candidates.some((o) => o.name === c.name)
		)!.name;
		const acts = leadActionsWith(
			() => ({ env: { DB: db } as never, db, refresh: mirror }),
			() => TODAY
		);
		const url = new URL(`https://hub.example/my/schedule/${date}`);
		const send = (who: string, name: string, body: Record<string, string>) =>
			acts[name]({
				locals: locals(who),
				url,
				request: new Request(url, { method: 'POST', body: new URLSearchParams(body) })
			} as never) as Promise<{ message: string; suggested: { done: PutOn[] } }>;
		const picks = JSON.stringify(
			[{ seat: from, person }, ...followPicks(others, [person])].map((p) => ({
				rowId: p.seat.rowId,
				slot: p.seat.slot,
				person
			}))
		);
		const r = await send('av', 'putOn', { team: 'av', picks });
		expect(r.message).toBe('Put on 1 person.');
		const now = async () => {
			await mirror();
			const s = (await servicesInRange(db, date, date))[0].slots;
			return [s.tradSound, s.contSound];
		};
		expect(await now()).toEqual([person, person]);
		await send('av', 'undoSuggest', { team: 'av', done: JSON.stringify(r.suggested.done) });
		expect(await now()).toEqual(['', '']);
	});
});

it('a job added in the hub shows on whoever can do it, in the list and in the table', async () => {
	const run = async (a: Record<string, unknown>) =>
		expect((await callAction({ DB: db } as never, { by: 'Pat', ...a } as Action)).ok).toBe(true);
	await run({ action: 'addJob', team: 'av', name: 'Lights' });
	const job = catalog().jobs.find((j) => j.name === 'Lights')!.key;
	const before = (await load('av')).people;
	const sam = before.find((p) => p.rota === 'Sam')!;
	expect(before.some((p) => p.jobs.some((j) => j.job === job))).toBe(false);
	await run({ action: 'setTraining', name: 'Sam Example', job, value: 'Training' });
	await mirror();
	const now = (await load('volunteer')).people.find((p) => p.rota === 'Sam')!;
	expect(now.jobs).toEqual([
		...sam.jobs,
		expect.objectContaining({ job, label: 'Lights', level: 'training' })
	]);
	const desk = await rosterDesk({ roles: ROLES.av, rota: 'Pat' } as App.Locals);
	expect(desk!.jobs.Sam).toEqual(now.jobs);
	expect(desk!.jobList).toContainEqual({ value: job, label: 'Lights' });
});

it('who leads Youth is in nobody’s data', async () => {
	const lead = {
		subject: 'Riley',
		kind: 'rota',
		team: 'youth',
		level: 'lead',
		name: null
	} as const;
	await addTeamMember(db, lead, 'Pat');
	for (const who of WHO) {
		const riley = (await load(who)).people.find((p) => p.rota === 'Riley');
		expect(riley, who).toBeDefined();
		expect(riley!.leads, who).not.toContain('youth');
	}
});

it('the leaders’ part of a panel opens for the people a leader leads, and for no other name', async () => {
	const gone = (await load('av')).people.find((p) => p.off)!.rota;
	const ask = async (who: string, name: string, more: Record<string, unknown> = {}) => {
		const url = new URL(`https://hub.example/my/team/leader?who=${encodeURIComponent(name)}`);
		try {
			const r = (await leaderPart.GET({
				url,
				locals: { ...locals(who), ...more }
			} as never)) as Response;
			return ((await r.json()) as { edit: PersonEdit }).edit;
		} catch (e) {
			if (isHttpError(e)) return `${e.status} ${e.body.message}`;
			throw e;
		}
	};
	const nobody = await ask('admin', 'Nobody At All');
	expect(nobody).toMatch(/^404/);
	// Welcome's leader: Riley is on that team, Sam is on the schedule and not on it.
	expect(await ask('xyz', 'Riley')).toMatchObject({ roster: null, creative: null, access: null });
	expect(await ask('xyz', 'Sam')).toBe(nobody);
	expect(await ask('xyz', gone)).toBe(nobody);
	// Creative's leader picks from everybody on the schedule.
	expect(await ask('creative', 'Sam')).toMatchObject({ roster: null, creative: false });
	expect(await ask('creative', gone)).toBe(nobody);
	// The list is an AV leader's own, whoever is on it.
	expect(await ask('av', gone)).toMatchObject({ roster: { status: 'Not on rota' } });
	// A guardian on a child's hub changes nobody, whatever the child leads.
	const acting = { roles: [...ROLES.xyz, ACTING_ROLE], actor: { name: 'Lee' } };
	expect(await ask('xyz', 'Riley', acting)).toMatch(/^403/);
});

it('every team has the same card, and a volunteer’s has no controls', async () => {
	const { people: all, teams, manages } = await load('admin');
	// Riley leads AV, which the card says to everybody, and the youth, which it says to nobody.
	const people = all.map((p) =>
		p.rota === 'Riley' ? { ...p, teams: ['av', 'youth'], leads: ['av', 'youth'] } : p
	) as DirectoryPerson[];
	const html = (t: (typeof teams)[number], marked: readonly string[] = [], naming = false) =>
		render(TeamCard, {
			props: {
				team: t,
				people: people.filter((p) => p.teams.includes(t.id)),
				marks: marked.includes(t.id),
				jobHref: (key: string) => `/my/team/people?open=${key}`,
				personHref: (rota: string) => `/my/team/people?who=${rota}`,
				naming,
				onjob: () => {}
			}
		}).body;
	for (const t of teams.filter((x) => x.id !== 'youth')) {
		const card = html(t, manages);
		expect(card).toContain('Different people at each service');
		// Adding a person is the page's own button, in its header, never a second one here.
		expect(card).not.toMatch(/Add (someone|person)/);
		// The band's jobs are changed on its own page; every other job opens its own panel here.
		if (t.id === 'worship') expect(card).toContain('Change jobs');
		else expect(card).toContain('Add a job');
		// Welcome and Kitchen have no jobs yet.
		expect(card.includes('/my/team/people?open=')).toBe(['av', 'creative'].includes(t.id));
	}
	// "Add a job" in the page's header leads here with the box already open.
	const box = /<label[^>]*>What is the new job called\?<\/label>/;
	const own = teams.find((t) => t.id === 'av')!;
	expect(html(own, manages)).not.toMatch(box);
	expect(html(own, manages, true)).toMatch(box);
	const plain = (await load('volunteer')).teams;
	expect(plain.map((t) => t.id)).toEqual(['av', 'creative', 'worship', 'youth']);
	// Who leads a team is the one thing to press, for everybody: each name opens that person.
	const led = /Led by.*?<\/p>/s;
	const av = plain.find((t) => t.id === 'av')!;
	expect(html(av).match(led)?.[0]).toMatch(/<a href="\/my\/team\/people\?who=\w+">/);
	expect(html(plain.find((t) => t.id === 'youth')!)).not.toMatch(led);
	const rest = (t: (typeof teams)[number]) => html(t).replace(led, '');
	for (const t of plain) expect(rest(t)).not.toMatch(/<button|<form|<a /);
	// Instead it says who can, with the one button that writes to them; a leader of it never sees that.
	shown.data = { myRoles: ROLES.volunteer, whoLeads: { names: {}, write: 'ask', direct: [] } };
	for (const t of plain) {
		expect(html(t)).toMatch(/Only a leader of the .+ team can add people or change their jobs\./);
		expect(rest(t).match(/<button|<form|<a /g)).toEqual(['<button']);
		expect(html(t)).toContain('Ask the leaders');
	}
	shown.data = { myRoles: ROLES.admin, whoLeads: { names: {}, write: 'direct', direct: [] } };
	for (const t of teams) expect(html(t, manages)).not.toContain('Only a leader');
	// Kitchen has no leader: whoever may choose one is told so, and where; nobody else is.
	const kitchen = teams.find((t) => t.id === 'abc')!;
	expect(html(kitchen, manages)).toMatch(/No leader yet\..*Choose a leader/s);
	shown.data = { myRoles: ROLES.av };
	expect(html(kitchen)).not.toContain('No leader yet');
	shown.data = {};
});
