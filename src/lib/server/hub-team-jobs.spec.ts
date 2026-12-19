// A team added in the hub has a job list (docs/TEAMS-AS-DATA-AUDIT.md slice 10): its leader adds,
// renames, orders, stops and brings back its jobs and marks who can do them, exactly as the Creative
// leader does for Creative, and nothing of any other team's. Made-up team `xyz`, placeholder people.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { catalog, jobHues, setCatalog, TEAM_HUES, type Job } from '#lib/catalog.js';
import { setTeamFeatures } from '#lib/team-features.js';
import { setTeamNames } from '#lib/team-names.js';
import { addedJobTeams, hasJobList } from '#lib/team-reach.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { createTeam, retireTeam } from './teams-manage';
import { loadTeamFeatures, loadTeamNames } from './teams-db';
import { addTeamMember } from './team-members';
import { loadCatalog } from './catalog';
import { callAction } from './sheet';
import { listPeople } from './db';
import { eventDesk } from './creative-desk';
import { cellTeam } from './admin-route';
import { learnOptions } from './learn-requests';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const page = (await import(
	'../../routes/(admin)/admin/setup/+page.server.js'
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
)) as any;

const ROLES = {
	xyz: ['volunteer', 'av:member', 'xyz:lead'],
	creative: ['volunteer', 'creative:lead'],
	av: ['volunteer', 'coordinator', 'av:member'],
	worship: ['guest', 'worship:lead'],
	member: ['volunteer', 'xyz:member'],
	admin: ['volunteer', 'admin']
} as unknown as Record<string, AnyRole[]>;

// The Jobs part of Rota setup (it was /admin/setup/jobs; that address now forwards here).
const url = new URL('https://hub.example/admin/setup?show=jobs');
const locals = (roles: AnyRole[]) =>
	({
		user: { id: 'u1', email: 'sam@example.com', name: 'Sam' },
		rota: 'Sam',
		role: 'volunteer',
		roles,
		shared: false,
		onRota: true
	}) as unknown as App.Locals;
const load = (who: string) => page.load({ locals: locals(ROLES[who]), url, depends: () => {} });

/** Posts one of the page's actions; the status, thrown or returned (200 when it worked). */
async function post(who: string, action: 'job' | 'marks', body: Record<string, string>) {
	try {
		const r = await page.actions[action]({
			locals: locals(ROLES[who]),
			url,
			request: new Request(url, { method: 'POST', body: new URLSearchParams(body) })
		});
		return (r?.status as number | undefined) ?? 200;
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return e.status;
		throw e;
	}
}
const list = async (team: string) =>
	(await loadCatalog(env.DB)).jobs.filter((j) => j.team === team) as Job[];
const named = async (team: string, name: string) =>
	(await list(team)).find((j) => j.name === name)!;
const rows = async () =>
	(await env.DB.prepare(`SELECT * FROM jobs ORDER BY key`).all()).results as unknown[];

beforeEach(async () => {
	env.DB = memoryD1();
	await seedRota(env.DB);
	await createTeam(env.DB, 'Pat', ['admin'], { key: 'xyz', name: 'Welcome' });
	await loadTeamNames(env.DB);
	await loadTeamFeatures(env.DB);
	await loadCatalog(env.DB);
});
afterEach(() => {
	setCatalog(null);
	setTeamNames(null);
	setTeamFeatures(null);
});

describe('a leader and their own team’s jobs', () => {
	// The same steps for the Creative leader and for the new team's: the same answers.
	it.each(['creative', 'xyz'])('adds, renames, orders, stops and brings back: %s', async (team) => {
		const hue = jobHues(team)[0];
		const words = { team, hue, icon: 'sliders', arrive: '30' };
		const first = (await list(team)).length;
		expect(await post(team, 'job', { ...words, op: 'add', name: 'Door' })).toBe(200);
		expect(await post(team, 'job', { ...words, op: 'add', name: 'Coffee' })).toBe(200);
		expect((await list(team)).slice(first).map((j) => j.name)).toEqual(['Door', 'Coffee']);

		const door = await named(team, 'Door');
		const save = { ...words, op: 'save', key: door.key, version: String(door.version) };
		expect(await post(team, 'job', { ...save, name: 'Front door' })).toBe(200);
		// Opened before that save: refused, nothing written.
		expect(await post(team, 'job', { ...save, name: 'Side door' })).toBe(409);
		expect((await named(team, 'Front door')).key).toBe(door.key);

		expect(await post(team, 'job', { team, op: 'down', key: door.key, name: 'Front door' })).toBe(
			200
		);
		expect((await list(team)).slice(first).map((j) => j.name)).toEqual(['Coffee', 'Front door']);

		const stop = { team, key: door.key, name: 'Front door' };
		expect(await post(team, 'job', { ...stop, op: 'retire' })).toBe(200);
		expect((await named(team, 'Front door')).retired).toBe(true);
		expect(await post(team, 'job', { ...stop, op: 'restore' })).toBe(200);
		expect((await named(team, 'Front door')).retired).toBe(false);
	});

	it('refuses a name another job has, whichever team it is on', async () => {
		const words = { team: 'xyz', hue: 'cam', icon: 'mic', arrive: '30', op: 'add' };
		expect(await post('xyz', 'job', { ...words, name: 'Sound' })).toBe(400);
		expect(await list('xyz')).toEqual([]);
	});

	it('marks who can do it, for the team’s own people on the Roster only', async () => {
		const [one, two] = (await listPeople(env.DB)).filter((p) => p.full && p.status === 'On rota');
		await addTeamMember(
			env.DB,
			{ subject: one.rota, kind: 'rota', team: 'xyz', level: 'member' },
			'Pat'
		);
		await post('xyz', 'job', { team: 'xyz', op: 'add', name: 'Door', arrive: '15' });
		const { key } = await named('xyz', 'Door');
		const mark = (name: string) => ({
			team: 'xyz',
			job: key,
			mark: JSON.stringify([name, 'Not trained', 'Trained'])
		});
		expect(await post('xyz', 'marks', mark(two.full))).toBe(400);
		expect(await post('xyz', 'marks', mark(one.full))).toBe(200);
		const got = await load('xyz');
		expect(got.added).toEqual([{ team: 'xyz', name: 'Welcome', people: [one.full], unseen: [] }]);
		expect(got.marks).toEqual({ [key]: { [one.full]: 'Trained' } });
	});
});

describe('nobody else’s', () => {
	it('the new team’s leader changes no other team’s list, and no other leader changes theirs', async () => {
		await post('xyz', 'job', { team: 'xyz', op: 'add', name: 'Door', arrive: '15' });
		const { key } = await named('xyz', 'Door');
		const was = await rows();
		const everything = ['add', 'save', 'up', 'down', 'retire', 'restore'];
		for (const op of everything) {
			for (const team of ['av', 'creative', 'worship'])
				expect(await post('xyz', 'job', { team, op, key: 'sound', name: 'Mine' }), op).toBe(403);
			for (const who of ['av', 'creative', 'worship', 'member'])
				expect(await post(who, 'job', { team: 'xyz', op, key, name: 'Mine' }), who).toBe(403);
			// Their own team named, another team's job sent: not in their list.
			if (op !== 'add')
				expect(
					await post('xyz', 'job', { team: 'xyz', op, key: 'sound', name: 'Mine', version: '1' })
				).not.toBe(200);
		}
		for (const who of ['av', 'creative', 'worship', 'member'])
			expect(await post(who, 'marks', { team: 'xyz', job: key })).toBe(403);
		expect(await post('xyz', 'marks', { team: 'xyz', job: 'sound' })).toBe(400);
		expect(await rows()).toEqual(was);
	});

	it('the other leaders’ page is as it was; an admin also has the new team’s list', async () => {
		for (const who of ['av', 'creative', 'worship']) {
			const got = await load(who);
			expect(got.only, who).toBe(false);
			expect(got.added, who).toEqual([]);
		}
		expect((await load('admin')).added.map((t: { team: string }) => t.team)).toEqual(['xyz']);
		expect(await post('admin', 'job', { team: 'xyz', op: 'add', name: 'Door', arrive: '15' })).toBe(
			200
		);
	});

	it('a team that is no team, is retired or has Rota off has no list', async () => {
		expect(hasJobList('xyz')).toBe(true);
		expect(await post('admin', 'job', { team: 'nope', op: 'add', name: 'Door' })).toBe(400);
		expect(await post('admin', 'job', { team: 'youth', op: 'add', name: 'Door' })).toBe(400);
		setTeamFeatures([{ team: 'xyz', feature: 'base' }]);
		expect(addedJobTeams()).toEqual([]);
		expect(await post('xyz', 'job', { team: 'xyz', op: 'add', name: 'Door' })).toBe(400);
		await loadTeamFeatures(env.DB);
		await retireTeam(env.DB, 'Pat', ['admin'] as AnyRole[], 'xyz');
		await loadTeamNames(env.DB);
		expect(hasJobList('xyz')).toBe(false);
		expect(await post('admin', 'job', { team: 'xyz', op: 'add', name: 'Door' })).toBe(400);
	});
});

describe('what its jobs are not on yet', () => {
	// One place on one date is the team's own leader's to add (hub-team-seats.spec.ts).
	it('is refused as a usual number on a service type, an added service and a special', async () => {
		await post('xyz', 'job', { team: 'xyz', op: 'add', name: 'Door', arrive: '15' });
		const { key } = await named('xyz', 'Door');
		const seats = () =>
			env.DB.prepare(`SELECT count(*) AS n FROM assignments`).first<{ n: number }>();
		const was = await seats();
		const by = 'Sam';
		const tries = [
			{
				action: 'setTypeJobs',
				by,
				type: 'trad',
				team: 'xyz',
				counts: { [key]: 1 },
				expected: { [key]: 0 }
			},
			{
				action: 'addService',
				by,
				name: 'Evening',
				placeId: '',
				time: '18:00',
				from: '2099-01-04',
				counts: { [key]: 1 }
			},
			{
				action: 'addSpecialService',
				by,
				date: '2099-12-24',
				name: 'Carols',
				type: 'trad',
				counts: { [key]: 1 }
			}
		];
		for (const a of tries)
			expect((await callAction({ DB: env.DB } as never, a as never)).ok, a.action).toBe(false);
		expect(await seats()).toEqual(was);
	});

	it('is on neither desk, so a page for one never fails on it', async () => {
		await post('xyz', 'job', { team: 'xyz', op: 'add', name: 'Door', arrive: '15' });
		const { key } = await named('xyz', 'Door');
		expect(eventDesk('xyz')).toBeNull();
		expect(() => eventDesk('nope')).toThrow();
		const f = new FormData();
		f.set('job', key);
		expect(cellTeam('training', f)).toBeNull();
		f.set('slot', `day:${key}:1`);
		expect(cellTeam('slot', f)).toBeNull();
		expect(catalog().jobs.some((j) => j.key === key)).toBe(true);
	});

	it('is never offered to learn on a Sunday: nobody could answer the ask', async () => {
		await post('xyz', 'job', { team: 'xyz', op: 'add', name: 'Door', arrive: '15' });
		const { key } = await named('xyz', 'Door');
		const who = (await listPeople(env.DB)).find((p) => p.status === 'On rota')!;
		const got = await learnOptions(env.DB, who.rota, '2026-11-15');
		expect(got).not.toBeNull();
		expect(got!.jobs.length).toBeGreaterThan(0);
		expect(got!.jobs.map((j) => j.key)).not.toContain(key);
	});

	it('picks from every colour, while AV and Creative keep their own', () => {
		expect(jobHues('av')).toEqual(TEAM_HUES.av);
		expect(jobHues('creative')).toEqual(TEAM_HUES.creative);
		expect(jobHues('xyz')).toEqual([...TEAM_HUES.av, ...TEAM_HUES.creative]);
	});
});
