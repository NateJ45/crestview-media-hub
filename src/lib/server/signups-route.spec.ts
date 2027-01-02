// Sign-ups: one list of whoever signed up for a team this person answers for, and new people in their
// first eight weeks. Each kind of person gets only their own teams' (left out of the data, not hidden)
// and a count for the others; every action re-checks its capability; the two old addresses forward
// with the query kept and still export their actions. Over the real migrations (node:sqlite). Placeholder names only.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { DEFAULT_TEAM_FEATURES, setTeamFeatures } from '#lib/team-features.js';
import { bandEnquiriesForward, newPeopleForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const signups = await import('../../routes/(admin)/admin/enquiries/+page.server.js');
const oldWeeks = await import('../../routes/(admin)/admin/new-people/+page.server.js');
const oldBand = await import('../../routes/(admin)/admin/worship/band/enquiries/+page.server.js');
const { newPeople } = await import('./newcomer.js');
const { todayIso } = await import('./db.js');

const avLead = rolesOf('coordinator');
const creativeLead = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const worshipLead = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
const admin = rolesOf('admin');
const member = rolesOf('volunteer');
const pastor: AnyRole[] = ['guest', 'pastor'];
/** A pastor who also serves: the hook lets their writes through, so each action has to ask. */
const pastorOnTeam = rolesOf('volunteer', ['pastor']);
const staff: AnyRole[] = ['guest', 'viewer'];
const editor: AnyRole[] = ['guest', 'editor'];

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u-pat', email: 'pat@example.org', name: 'Pat Kim' },
	rota: 'Pat Kim',
	role: roles.includes('admin')
		? 'admin'
		: roles.includes('coordinator')
			? 'coordinator'
			: roles.includes('volunteer')
				? 'volunteer'
				: 'guest',
	roles,
	shared: false,
	onRota: roles.includes('volunteer')
});
const url = (path: string) => new URL(`https://hub.example${path}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const open = (roles: AnyRole[], path = '/admin/enquiries', load: any = signups.load) =>
	load({
		url: url(path),
		locals: locals(roles),
		parent: async () => ({ myRoles: roles }),
		depends: () => {},
		params: {}
	});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const act = (actions: any, name: string, roles: AnyRole[], o: Record<string, string>) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(o)) body.set(k, v);
	const request = new Request(url('/admin/enquiries'), { method: 'POST', body });
	return actions[name]({ request, locals: locals(roles), url: url('/admin/enquiries') });
};
async function outcome(p: () => unknown): Promise<unknown> {
	try {
		const r = (await p()) as { status?: number } | undefined;
		return typeof r?.status === 'number' ? r.status : 'ok';
	} catch (e) {
		if (isRedirect(e)) return `${e.status} ${e.location}`;
		if (isHttpError(e)) return e.status;
		throw e;
	}
}

const signUp = (name: string, job: string) =>
	env.DB.prepare(
		`INSERT INTO enquiries (created_at, name, contact, job, jobs, ip_hash) VALUES (?, ?, 'x@example.org', ?, ?, 'h')`
	)
		.bind(new Date().toISOString(), name, job, JSON.stringify([job]))
		.run();
const idOf = async (name: string) =>
	String(
		(await env.DB.prepare(`SELECT id FROM enquiries WHERE name = ?`)
			.bind(name)
			.first<{ id: number }>())!.id
	);
afterEach(() => setTeamFeatures(null));
const names = (l: { name: string }[]) => l.map((e) => e.name);

beforeEach(async () => {
	// What each team may do comes from the hub's team features, loaded on every request.
	setTeamFeatures(
		Object.entries(DEFAULT_TEAM_FEATURES).flatMap(([team, fs]) =>
			fs.map((feature) => ({ team, feature }))
		)
	);
	env.DB = memoryD1();
	await seedRota(env.DB);
	await signUp('Sound Sam', 'sound');
	await signUp('Photo Jordan', 'photo');
	await signUp('Vocal Riley', 'vocals');
});

describe('Sign-ups: one list, of the teams a person answers for', () => {
	it('an AV leader gets AV\u2019s and the first eight weeks, nobody of the band or Creative', async () => {
		const d = await open(avLead);
		expect(d.parts).toEqual({ av: true, band: false, weeks: true });
		expect(d.teams).toEqual(['av']);
		expect(names(d.signups)).toEqual(['Sound Sam']);
		expect(d.weeks.people).toEqual(await newPeople(env.DB, todayIso()));
		expect(JSON.stringify(d)).not.toMatch(/Photo Jordan|Vocal Riley/);
	});

	it('a Creative-only leader gets Creative\u2019s and "Not sure yet", whatever the address asks', async () => {
		await signUp('Unsure Alex', 'any');
		for (const path of ['', '?team=creative', '?team=av', '?view=weeks', '?view=band']) {
			const d = await open(creativeLead, `/admin/enquiries${path}`);
			expect(d.parts, path).toEqual({ av: true, band: false, weeks: false });
			expect(d.teams, path).toEqual(['creative']);
			expect(names(d.signups).sort(), path).toEqual(['Photo Jordan', 'Unsure Alex']);
			expect(d.firstSunday, path).toBeNull();
			expect(JSON.stringify(d), path).not.toMatch(/Sound Sam|Vocal Riley/);
		}
	});

	it('a leader of two teams gets both in one list, and somebody on both once', async () => {
		await signUp('Unsure Alex', 'any');
		const d = await open(rolesOf('coordinator', [], ['creative:lead']));
		expect(d.teams).toEqual(['av', 'creative']);
		expect(names(d.signups).sort()).toEqual(['Photo Jordan', 'Sound Sam', 'Unsure Alex']);
		const alex = d.signups.find((s: { name: string }) => s.name === 'Unsure Alex');
		expect(alex.teams).toEqual(['av', 'creative']);
		// No job to thank them for when they were not sure.
		expect(alex.asked).toEqual({ jobs: '', sunday: '' });
		expect(d.parts).toEqual({ av: true, band: false, weeks: true });
	});

	it('a worship leader gets the band\u2019s and the choir\u2019s, each with its way in', async () => {
		const d = await open(worshipLead);
		expect(d.parts).toEqual({ av: false, band: true, weeks: false });
		expect(d.teams).toEqual(['worship']);
		expect(names(d.signups)).toEqual(['Vocal Riley']);
		expect(d.signups[0].bring).toEqual({ place: 'band', done: null, needsEmail: false });
		expect(d.weeks).toBeUndefined();
		expect(JSON.stringify(d)).not.toMatch(/Sound Sam|Photo Jordan/);
	});

	it('an admin gets everybody, each with the team they are for', async () => {
		const d = await open(admin);
		expect(d.parts).toEqual({ av: true, band: true, weeks: true });
		expect(
			d.signups.map((s: { name: string; teams: string[] }) => [s.name, s.teams]).sort()
		).toEqual([
			['Photo Jordan', ['creative']],
			['Sound Sam', ['av']],
			['Vocal Riley', ['worship']]
		]);
		expect(d.others).toEqual([]);
	});

	it('a pastor reads AV\u2019s and Creative\u2019s as before, and nobody else\u2019s', async () => {
		const d = await open(pastor);
		expect(d.parts).toEqual({ av: true, band: false, weeks: false });
		expect(names(d.signups)).not.toContain('Vocal Riley');
		expect(d.weeks).toBeUndefined();
	});

	it('says how many wait on another team, never who, and never one twice', async () => {
		await signUp('Unsure Alex', 'any');
		expect((await open(worshipLead)).others).toEqual([
			{ team: 'av', waiting: 2 },
			{ team: 'creative', waiting: 1 }
		]);
		// Alex is on this leader's own list, so is not counted for Creative as well.
		expect((await open(avLead)).others).toEqual([
			{ team: 'creative', waiting: 1 },
			{ team: 'worship', waiting: 1 }
		]);
		// Somebody with an answer is not waiting.
		await act(signups.actions, 'move', worshipLead, {
			id: await idOf('Vocal Riley'),
			stage: 'contacted'
		});
		expect((await open(avLead)).others).toEqual([{ team: 'creative', waiting: 1 }]);
	});

	it('a plain member, church staff and an editor are refused', async () => {
		for (const roles of [member, staff, editor]) expect(await outcome(() => open(roles))).toBe(403);
	});
});

describe('Sign-ups: every action asks its own capability', () => {
	const stageOf = async (name: string) =>
		(await env.DB.prepare('SELECT stage, stage_changed_by FROM enquiries WHERE name = ?')
			.bind(name)
			.first<{ stage: string; stage_changed_by: string | null }>())!;
	const go = async (roles: AnyRole[], name: string) => {
		const id = await idOf(name);
		return outcome(() => act(signups.actions, 'move', roles, { id, stage: 'contacted' }));
	};

	it('a leader moves whoever is on their own list, and for anybody else it is not there', async () => {
		await signUp('Unsure Alex', 'any');
		const own: [AnyRole[], string[]][] = [
			[avLead, ['Sound Sam', 'Unsure Alex']],
			[creativeLead, ['Photo Jordan', 'Unsure Alex']],
			[worshipLead, ['Vocal Riley']]
		];
		const all = ['Sound Sam', 'Photo Jordan', 'Vocal Riley', 'Unsure Alex'];
		for (const [roles, mine] of own) {
			for (const name of all) {
				await env.DB.prepare(`UPDATE enquiries SET stage = 'new'`).run();
				expect(await go(roles, name), name).toBe(mine.includes(name) ? 'ok' : 404);
				expect((await stageOf(name)).stage, name).toBe(mine.includes(name) ? 'contacted' : 'new');
			}
		}
	});

	it('a member, church staff and a pastor may move nobody', async () => {
		for (const roles of [member, staff, pastor, pastorOnTeam]) {
			expect(await go(roles, 'Sound Sam')).toBe(403);
			expect((await stageOf('Sound Sam')).stage).toBe('new');
		}
	});

	it('the band\u2019s own move and "Add to the band" are for band.enquiries only', async () => {
		const id = await idOf('Vocal Riley');
		const move = (roles: AnyRole[], who = id, stage = 'contacted') =>
			outcome(() => act(signups.actions, 'bandMove', roles, { id: who, stage }));
		expect(await move(worshipLead)).toBe('ok');
		expect(await move(admin)).toBe('ok');
		for (const roles of [avLead, creativeLead, pastor, member, staff])
			expect(await move(roles)).toBe(403);
		// A worship lead may not move an AV sign-up from a tab left open on the old page.
		expect(await move(worshipLead, await idOf('Sound Sam'))).toBe(404);
		const bring = (roles: AnyRole[]) =>
			outcome(() => act(signups.actions, 'bringIn', roles, { id, email: 'riley@example.org' }));
		for (const roles of [avLead, creativeLead, pastor, member])
			expect(await bring(roles)).toBe(403);
		// Not going ahead: the action's own 400 for someone who may, and nobody is added.
		await move(worshipLead, id, 'closed');
		expect(await bring(worshipLead)).toBe(400);
		// Anybody still open can be added, and that says Joined by itself.
		await move(worshipLead, id, 'new');
		expect(await bring(worshipLead)).toBe('ok');
		expect(await stageOf('Vocal Riley')).toEqual({ stage: 'joined', stage_changed_by: 'Pat Kim' });
	});
});

describe('the old addresses', () => {
	it('/admin/new-people forwards to the first eight weeks, keeping the query', () => {
		expect(newPeopleForward(url('/admin/new-people'))).toBe('/admin/enquiries?view=weeks');
		expect(newPeopleForward(url('/admin/new-people?team=av&view=x&/move='))).toBe(
			'/admin/enquiries?team=av&view=weeks'
		);
	});

	it('/admin/worship/band/enquiries forwards to band and choir, keeping the query', () => {
		expect(bandEnquiriesForward(url('/admin/worship/band/enquiries'))).toBe(
			'/admin/enquiries?view=band'
		);
		expect(bandEnquiriesForward(url('/admin/worship/band/enquiries?team=worship&q=a'))).toBe(
			'/admin/enquiries?team=worship&q=a&view=band'
		);
	});

	it('each old load keeps its old check and then answers 308', async () => {
		const weeks = (roles: AnyRole[]) =>
			outcome(() => open(roles, '/admin/new-people?team=av', oldWeeks.load));
		expect(await weeks(avLead)).toBe('308 /admin/enquiries?team=av&view=weeks');
		expect(await weeks(worshipLead)).toBe(403);
		expect(await weeks(pastor)).toBe(403);
		const band = (roles: AnyRole[]) =>
			outcome(() => open(roles, '/admin/worship/band/enquiries?x=1', oldBand.load));
		expect(await band(worshipLead)).toBe('308 /admin/enquiries?x=1&view=band');
		expect(await band(avLead)).toBe(403);
		expect(await band(member)).toBe(403);
	});

	it('the old band address still exports move and bringIn, with the same checks', async () => {
		expect(Object.keys(oldBand.actions).sort()).toEqual(['bringIn', 'move']);
		const id = await idOf('Vocal Riley');
		const move = (roles: AnyRole[]) =>
			outcome(() => act(oldBand.actions, 'move', roles, { id, stage: 'contacted' }));
		expect(await move(worshipLead)).toBe('ok');
		expect(await move(avLead)).toBe(403);
	});
});
