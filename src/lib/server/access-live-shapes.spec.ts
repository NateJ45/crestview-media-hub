// Three kinds of person, built the way the LIVE data holds them, must get in (2026-12-15 access
// check after the teams-as-data slices). Each goes through the real sign-in read (`accessByEmail`)
// and then the real guard or page load. Placeholder people only.
//   1. An AV-only leader: a row in `av_leaders` (Setup C10), nothing else. Entering /admin.
//   2. Someone in AV and Creative: an `av_people` row, plus Creative from a `team_members` row or
//      the Roster's Creative flag. /my/tools tabs and /my/shoots.
//   3. A guest editor: a role grant, no team, not on the rota. The guides (/wiki) and the library.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import { guestMayOpen } from './guest-pages';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { accessByEmail } from './sign-in-access';
import { requireCan } from './guards';
import { grantRole } from './role-grants';
import { addTeamMember } from './team-members';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const teamRoute = await import('../../routes/(team)/my/tools/+page.server.js');
const shootsRoute = await import('../../routes/(team)/my/shoots/+page.server.js');

// Snapshot people: Pat is on the Roster with an address. Drew has none here, so one is set below.
const ADMINS = 'boss@example.org';

async function seed(edit: (s: Snapshot) => void = () => {}) {
	const s = structuredClone(fixture) as Snapshot;
	s.setup.coordinators = 'Nathan'; // the live C10 names nobody we test; each case adds its own row
	edit(s);
	await seedRota(env.DB, s);
}

async function localsFor(email: string): Promise<App.Locals> {
	const who = await accessByEmail(env.DB, email, ADMINS);
	expect(who, `${email} gets an access`).not.toBeNull();
	return {
		user: { id: 'u1', email, name: who!.name },
		rota: who!.name,
		role: who!.role,
		roles: who!.roles,
		shared: false,
		onRota: who!.onRota
	} as App.Locals;
}

const url = (p: string) => new URL(`https://hub.example${p}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const run = (route: any, locals: App.Locals, path: string): Promise<any> =>
	route.load({
		locals,
		url: url(path),
		params: {},
		depends: () => {},
		parent: async () => ({ chatOn: true, youthOn: false, bandOn: true })
	});

beforeEach(async () => {
	env.DB = memoryD1();
	await seed();
});

describe('1. an AV-only leader (a row in av_leaders, role coordinator)', () => {
	const addLeaderRow = (name: string) =>
		env.DB.prepare(`INSERT INTO av_leaders (rota, changed_at, changed_by) VALUES (?, ?, 'hub')`)
			.bind(name, '2026-01-01T00:00:00Z')
			.run();

	it('is a coordinator and enters /admin, with only the av_leaders row', async () => {
		await addLeaderRow('Pat');
		const l = await localsFor('pat@example.com');
		expect(l.role).toBe('coordinator');
		expect(l.roles).toContain('coordinator');
		expect(can(l.roles as AnyRole[], 'admin.enter')).toBe(true);
		expect(() => requireCan(l, 'admin.enter', url('/admin'))).not.toThrow();
	});

	it('still enters /admin when the migration also copied the row into team_members', async () => {
		await addLeaderRow('Pat');
		await env.DB.prepare(
			`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at)
			 VALUES ('pat', 'rota', 'av', 'lead', 'migrated', 'migration', '2026-01-01T00:00:00Z')`
		).run();
		const l = await localsFor('pat@example.com');
		expect(l.role).toBe('coordinator');
		expect(() => requireCan(l, 'admin.enter', url('/admin'))).not.toThrow();
		// and the leader reaches the pages a leader owns
		for (const c of ['rota.edit', 'teams.manage', 'enquiries.read', 'jobs.manage'] as const)
			expect(can(l.roles as AnyRole[], c, 'av'), c).toBe(true);
	});

	it('is shut out of /admin only without the row (the fixture artefact)', async () => {
		const l = await localsFor('pat@example.com');
		expect(l.role).toBe('volunteer');
		expect(() => requireCan(l, 'admin.enter', url('/admin'))).toThrow();
	});
});

describe('2. someone in both AV and Creative', () => {
	it('with a stored Creative member row: team tabs on /my/tools and /my/shoots opens', async () => {
		const r = await addTeamMember(
			env.DB,
			{ subject: 'Pat', kind: 'rota', team: 'creative', level: 'member' },
			'boss'
		);
		expect(r.ok).toBe(true);
		const l = await localsFor('pat@example.com');
		expect(l.roles).toEqual(expect.arrayContaining(['volunteer', 'av:member', 'creative:member']));
		const data = await run(teamRoute, l, '/my/tools');
		const teams = data.views.map((v: { team: string }) => v.team);
		expect(teams).toEqual(expect.arrayContaining(['av', 'creative']));
		const shoots = await run(shootsRoute, l, '/my/shoots');
		expect(shoots).toBeTruthy();
	});

	it('with the Roster Creative flag (Roster S) instead of a stored row', async () => {
		// Roster S: the fixture marks Creative people on the mirror; use the real flag path.
		await seed((s) => {
			const p = s.people.find((x) => x.rota === 'Pat')!;
			(p as { creativeRota?: boolean }).creativeRota = true;
		});
		const l = await localsFor('pat@example.com');
		expect(l.roles).toEqual(expect.arrayContaining(['av:member', 'creative:member']));
		const data = await run(teamRoute, l, '/my/tools');
		expect(data.views.map((v: { team: string }) => v.team)).toEqual(
			expect.arrayContaining(['av', 'creative'])
		);
		expect(await run(shootsRoute, l, '/my/shoots')).toBeTruthy();
	});

	it('shoots stay closed to someone who is only in AV (the fixture artefact)', async () => {
		const l = await localsFor('pat@example.com');
		let status = 0;
		try {
			await run(shootsRoute, l, '/my/shoots');
		} catch (e) {
			status = isHttpError(e) ? e.status : 0;
		}
		expect(status).toBe(403);
	});
});

describe('3. a guest editor (a grant, no team, not on the rota)', () => {
	it('opens the guides (/wiki); the Academy library was never theirs', async () => {
		const g = await grantRole(
			env.DB,
			{ subject: 'editor.sam@example.org', kind: 'email', role: 'editor', name: 'Sam Editor' },
			'boss'
		);
		expect(g.ok).toBe(true);
		const l = await localsFor('editor.sam@example.org');
		expect(l.role).toBe('guest');
		expect(can(l.roles as AnyRole[], 'guides.read')).toBe(true);
		expect(guestMayOpen('/wiki', l.roles as AnyRole[], false)).toBe(true);
		// The Academy library is for the worship and Creative teams (academy.guest), as it was at
		// 4960f311: an editor with no team never had it; the guides are their library.
		expect(guestMayOpen('/my/learn/library', l.roles as AnyRole[], false)).toBe(false);
		expect(() => requireCan(l, 'guides.read', url('/wiki'))).not.toThrow();
		const wiki = await import('../../routes/(team)/wiki/+layout.server.js');
		await expect(run(wiki, l, '/wiki')).resolves.toBeTruthy();
	});
});
