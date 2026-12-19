// nav_team over the real migrations (node:sqlite): the team workspace a person last switched to,
// no row = no choice, a switch updates the row, and only a workspace team is ever stored.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fixedAudiences, audienceTeam } from '../announcements';
import { rolesOf, type AnyRole } from '../capabilities';
import { setTeamFeatures } from '../team-features';
import { setTeamNames } from '../team-names';
import { loadTeamFeatures, loadTeamNames } from './teams-db';
import { createTeam } from './teams-manage';
import { memoryD1 } from './d1-sqlite.testutil';
import { getNavTeam, setNavTeam, workspaceFor } from './nav-team';

describe('nav_team', () => {
	it('has no choice until the person switches, then remembers the last one', async () => {
		const db = memoryD1();
		expect(await getNavTeam(db, 'Sam')).toBeNull();
		expect(await setNavTeam(db, 'Sam', 'creative')).toBe(true);
		expect(await getNavTeam(db, 'Sam')).toBe('creative');
		expect(await setNavTeam(db, 'Sam', 'av')).toBe(true);
		expect(await getNavTeam(db, 'Sam')).toBe('av');
		expect(await getNavTeam(db, 'Pat')).toBeNull();
		const n = db.raw.prepare(`SELECT COUNT(*) AS n FROM nav_team`).get() as { n: number };
		expect(n.n).toBe(1);
	});

	it('refuses a team that is not a workspace, and an empty person', async () => {
		const db = memoryD1();
		for (const team of ['youth', 'tv', '', null, 7]) {
			expect(await setNavTeam(db, 'Sam', team)).toBe(false);
		}
		expect(await setNavTeam(db, '', 'av')).toBe(false);
		expect(await getNavTeam(db, 'Sam')).toBeNull();
		expect(await getNavTeam(db, '')).toBeNull();
	});
});

describe('workspaceFor and audienceTeam', () => {
	const both = rolesOf('volunteer', [], ['av:member', 'creative:member']);
	const one = rolesOf('volunteer', [], ['av:member']);

	it('gives no workspace to someone with one team, so their pages are not split', async () => {
		const db = memoryD1();
		await setNavTeam(db, 'Sam', 'creative');
		expect(await workspaceFor(db, { roles: one, person: 'Sam' }, '/my/news')).toBeUndefined();
	});

	it('follows the stored choice on shared pages and the page itself on a team page', async () => {
		const db = memoryD1();
		const who = { roles: both, person: 'Sam' };
		expect(await workspaceFor(db, who, '/my/news')).toBe('av');
		await setNavTeam(db, 'Sam', 'creative');
		expect(await workspaceFor(db, who, '/my/news')).toBe('creative');
		expect(await workspaceFor(db, who, '/my/learn/library')).toBe('creative');
		expect(await workspaceFor(db, who, '/my/gear')).toBe('av');
	});

	it('sorts news audiences into a team workspace, or none for shared ones', () => {
		expect(fixedAudiences().map((a) => [a.value, audienceTeam(a.value)])).toEqual([
			['all', null],
			['worship', null],
			['creative', 'creative'],
			['Sound', 'av'],
			['ProPresenter', 'av'],
			['Stream', 'av'],
			['Camera', 'av'],
			['Photo', 'creative'],
			['Video', 'creative'],
			['Contemporary', 'av'],
			['Traditional', 'av']
		]);
	});
});

// A team added in the hub (docs/TEAMS-AS-DATA-AUDIT.md): its tab is remembered for its own people,
// and the pages that differ by workspace read as if nothing were stored.
describe('the remembered tab of a hub-added team', () => {
	const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
	(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
		env
	};
	const ON_ROTA = ['volunteer', 'av:member', 'creative:member', 'xyz:member'] as AnyRole[];
	const GUEST = ['guest', 'xyz:lead', 'worship:member'] as AnyRole[];
	const stored = () =>
		(env.DB.raw.prepare(`SELECT team AS t FROM nav_team`).get() as { t: string } | undefined)?.t;

	async function post(roles: AnyRole[], team: unknown, form = false) {
		const { POST } = await import('../../routes/(team)/my/nav/team/+server.js');
		const url = new URL('https://hub.example/my/nav/team');
		const body = new FormData();
		body.set('team', String(team));
		const request = form
			? new Request(url, { method: 'POST', body })
			: new Request(url, {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ team })
				});
		const off = roles[0] === 'guest';
		const locals = {
			user: { id: 'u1', email: 'sam@example.com', name: 'Sam' },
			rota: off ? null : 'Sam',
			role: roles[0],
			roles,
			onRota: !off
		};
		return (await Promise.resolve(POST({ locals, request, url } as never)).catch(
			(e: unknown) => e
		)) as {
			status?: number;
			location?: string;
		};
	}
	const opensOn = async (roles: AnyRole[]) => {
		const route = await import('../../routes/(team)/my/tools/+page.server.js');
		const off = roles[0] === 'guest';
		const data = (await route.load({
			locals: {
				user: { id: 'u1', email: 'sam@example.com', name: 'Sam' },
				rota: off ? null : 'Sam',
				role: roles[0],
				roles,
				onRota: !off
			},
			url: new URL('https://hub.example/my/tools'),
			parent: async () => ({})
		} as never)) as { first?: string };
		return data.first;
	};

	beforeEach(async () => {
		env.DB = memoryD1();
		await createTeam(env.DB, 'boss', ['guest', 'admin'] as AnyRole[], { key: 'xyz', name: 'Xyz' });
		await loadTeamFeatures(env.DB);
		setTeamNames(await loadTeamNames(env.DB));
	});
	afterEach(() => {
		setTeamFeatures(null);
		setTeamNames(null);
	});

	it('opens the Tools page on it, and the workspace pages on the first workspace', async () => {
		expect((await post(ON_ROTA, 'xyz')).status).toBe(200);
		expect(stored()).toBe('xyz');
		expect(await opensOn(ON_ROTA)).toBe('xyz');
		expect(await getNavTeam(env.DB, 'Sam')).toBeNull();
		expect(await workspaceFor(env.DB, { roles: ON_ROTA, person: 'Sam' }, '/my/news')).toBe('av');
		// The four first teams are remembered as before.
		expect((await post(ON_ROTA, 'creative')).status).toBe(200);
		expect(await opensOn(ON_ROTA)).toBe('creative');
	});

	it('works off the rota, for every tab that person has', async () => {
		expect((await post(GUEST, 'xyz')).status).toBe(200);
		expect(await opensOn(GUEST)).toBe('xyz');
		expect((await post(GUEST, 'worship')).status).toBe(200);
		expect(await opensOn(GUEST)).toBe('worship');
	});

	it('refuses a team the person is not on, and stores nothing', async () => {
		expect((await post(['volunteer', 'av:member', 'creative:member'], 'xyz')).status).toBe(400);
		expect((await post(ON_ROTA, 'abc')).status).toBe(400);
		expect((await post(GUEST, 'creative')).status).toBe(400);
		// Off the rota with no hub-added team: sent away, as today.
		expect((await post(['guest', 'worship:member'], 'worship')).status).toBe(303);
		expect(stored()).toBeUndefined();
	});

	it('never opens a stored team the person has left', async () => {
		await post(ON_ROTA, 'xyz');
		expect(await opensOn(['volunteer', 'av:member', 'creative:member'])).toBe('av');
	});

	it('sends the older form to the tab', async () => {
		const r = await post(ON_ROTA, 'xyz', true);
		expect([r.status, r.location]).toEqual([303, '/my/tools?team=xyz']);
	});
});
