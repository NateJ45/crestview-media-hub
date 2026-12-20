// Sign-ups, one page with up to three parts (step 11, part 2): the AV and Creative board, the worship
// band and choir board, and new people in their first eight weeks. Each kind of person gets exactly
// the parts the old pages gave them and nothing of the others (left out of the data, not hidden);
// every action re-checks its capability; the two old addresses forward with the query kept and still
// export their actions. Over the real migrations (node:sqlite). Placeholder names only.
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

describe('Sign-ups: who gets which part', () => {
	it('an AV leader gets the AV board and the first eight weeks, nothing of band or Creative', async () => {
		const d = await open(avLead);
		expect(d.parts).toEqual({ av: true, band: false, weeks: true });
		expect(names(d.enquiries)).toEqual(['Sound Sam']);
		expect(d.band).toBeUndefined();
		expect(d.weeks.people).toEqual(await newPeople(env.DB, todayIso()));
		expect(JSON.stringify(d)).not.toMatch(/Photo Jordan|Vocal Riley/);
	});

	it('a Creative-only leader gets Creative\u2019s cards and "Not sure yet", whatever the address asks', async () => {
		await signUp('Unsure Alex', 'any');
		for (const path of ['', '?team=creative', '?team=av', '?view=weeks', '?view=band']) {
			const d = await open(creativeLead, `/admin/enquiries${path}`);
			expect(d.parts, path).toEqual({ av: true, band: false, weeks: false });
			expect(d.desk, path).toBe('creative');
			expect(names(d.enquiries).sort(), path).toEqual(['Photo Jordan', 'Unsure Alex']);
			expect(d.firstSunday, path).toBeNull();
			expect(JSON.stringify(d), path).not.toMatch(/Sound Sam|Vocal Riley/);
		}
	});

	it('a leader of AV and Creative gets either desk by its address, and no band sign-up', async () => {
		const both = rolesOf('coordinator', [], ['creative:lead']);
		const av = await open(both, '/admin/enquiries?team=av');
		expect(names(av.enquiries)).toEqual(['Sound Sam']);
		const creative = await open(both, '/admin/enquiries?team=creative');
		expect(names(creative.enquiries)).toEqual(['Photo Jordan']);
		expect(creative.parts).toEqual({ av: true, band: false, weeks: true });
	});

	it('an AV-only leader asking for Creative stays on AV', async () => {
		const d = await open(avLead, '/admin/enquiries?team=creative');
		expect(d.desk).toBe('av');
		expect(names(d.enquiries)).toEqual(['Sound Sam']);
	});

	it('a worship leader gets the band and choir board and none of the top-level AV fields', async () => {
		const d = await open(worshipLead);
		expect(d.parts).toEqual({ av: false, band: true, weeks: false });
		expect(names(d.band.enquiries)).toEqual(['Vocal Riley']);
		expect(d.band.desk).toBe('band');
		expect(d.enquiries).toBeUndefined();
		expect(d.weeks).toBeUndefined();
		expect(JSON.stringify(d)).not.toMatch(/Sound Sam|Photo Jordan/);
	});

	it('an admin gets all three; the band board lists band sign-ups only', async () => {
		const d = await open(admin);
		expect(d.parts).toEqual({ av: true, band: true, weeks: true });
		expect(names(d.band.enquiries)).toEqual(['Vocal Riley']);
		expect(names(d.enquiries)).not.toContain('Vocal Riley');
		expect(d.weeks).toBeDefined();
	});

	it('?team= still picks the desk an old address or a leaders\u2019 email asked for', async () => {
		const d = await open(admin, '/admin/enquiries?team=creative');
		expect(d.desk).toBe('creative');
		expect(names(d.enquiries)).toEqual(['Photo Jordan']);
	});

	it('a pastor reads the AV and Creative board as before, and nothing else', async () => {
		const d = await open(pastor);
		expect(d.parts).toEqual({ av: true, band: false, weeks: false });
		expect(d.enquiries).toBeDefined();
		expect(d.band).toBeUndefined();
		expect(d.weeks).toBeUndefined();
	});

	it('a plain member, church staff and an editor are refused', async () => {
		for (const roles of [member, staff, editor]) expect(await outcome(() => open(roles))).toBe(403);
	});
});

describe('Sign-ups: every action asks its own capability', () => {
	it('the AV move: leaders and a pastor pass the guard; a worship leader and a member are refused', async () => {
		const id = await idOf('Sound Sam');
		const go = (roles: AnyRole[]) =>
			outcome(() => act(signups.actions, 'move', roles, { id, stage: 'contacted' }));
		expect(await go(avLead)).toBe('ok');
		expect(await go(worshipLead)).toBe(403);
		expect(await go(member)).toBe(403);
		expect(await go(staff)).toBe(403);
	});

	it('an AV leader cannot move a Creative card or a band card', async () => {
		for (const name of ['Photo Jordan', 'Vocal Riley']) {
			const id = await idOf(name);
			expect(
				await outcome(() => act(signups.actions, 'move', avLead, { id, stage: 'contacted' }))
			).toBe(404);
		}
	});

	it('a Creative-only leader moves a Creative or "Not sure yet" card, never an AV-only or band one', async () => {
		await signUp('Unsure Alex', 'any');
		const go = async (name: string) => {
			const id = await idOf(name);
			return outcome(() => act(signups.actions, 'move', creativeLead, { id, stage: 'contacted' }));
		};
		const stageOf = (name: string) =>
			env.DB.prepare('SELECT stage FROM enquiries WHERE name = ?')
				.bind(name)
				.first<{ stage: string }>()
				.then((r) => r!.stage);
		for (const name of ['Photo Jordan', 'Unsure Alex']) {
			expect(await go(name), name).toBe('ok');
			expect(await stageOf(name), name).toBe('contacted');
		}
		for (const name of ['Sound Sam', 'Vocal Riley']) {
			expect(await go(name), name).toBe(404);
			expect(await stageOf(name), name).toBe('new');
		}
	});

	it('the band move and "Bring them in" are for band.enquiries only', async () => {
		const id = await idOf('Vocal Riley');
		const move = (roles: AnyRole[], who = id) =>
			outcome(() => act(signups.actions, 'bandMove', roles, { id: who, stage: 'contacted' }));
		expect(await move(worshipLead)).toBe('ok');
		expect(await move(admin)).toBe('ok');
		for (const roles of [avLead, creativeLead, pastor, member, staff])
			expect(await move(roles)).toBe(403);
		// A worship lead may not move an AV card on the band board.
		expect(await move(worshipLead, await idOf('Sound Sam'))).toBe(404);
		const bring = (roles: AnyRole[]) =>
			outcome(() => act(signups.actions, 'bringIn', roles, { id, email: 'riley@example.org' }));
		for (const roles of [avLead, creativeLead, pastor, member])
			expect(await bring(roles)).toBe(403);
		// Not yet Joined: the action's own 400 for someone who may, never a 403.
		expect(await bring(worshipLead)).toBe(400);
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
