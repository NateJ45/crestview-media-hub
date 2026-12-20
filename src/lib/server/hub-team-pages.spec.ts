// What a leader of a team added in the hub reaches on the leader pages (docs/TEAMS-AS-DATA-AUDIT.md
// "What a hub-added team can and cannot do today"). Made-up team `xyz`, placeholder people. Every page
// `/admin/all` lists for them is opened here through its real load, and holds xyz's things only; a
// write that names another team's row is refused; everyone else sees what they saw.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { CAPABILITY_NAMES, can, type AnyRole } from '#lib/capabilities.js';
import { adminPages, mayOpenPage, settingsFinds, settingsPages } from '#lib/admin-nav.js';
import { setTeamFeatures } from '#lib/team-features.js';
import { TEAM_SWITCHES } from '#lib/team-feature-words.js';
import { setTeamNames } from '#lib/team-names.js';
import { reachesAll, teamReach } from '#lib/team-reach.js';
import { mayEditEvent } from '#lib/events.js';
import { setCatalog } from '#lib/catalog.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { createTeam, switchFeatures } from './teams-manage';
import { saveShootTemplates } from './shoot-templates';
import { loadTeamFeatures, loadTeamNames } from './teams-db';
import { addTeamMember } from './team-members';
import { createAnnouncement } from './announcements';
import { getEvent, listEvents, saveEvent } from './events';
import { loadCatalog } from './catalog';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
// The leaders' news list moved onto /my/news (`manage`); the old address keeps the actions.
const oldNews = await import('../../routes/(admin)/admin/news/+page.server.js');
const myNews = await import('../../routes/(team)/my/news/+page.server.js');
// The leaders' events screen is the `desk` of /my/events now (step 11); the old address only forwards.
const eventsPage = await import('../../routes/(team)/my/events/+page.server.js');
// "Your team" is a part of the Roles and teams page (step 11; /admin/people/team forwards there).
const rolesPage = await import('../../routes/(admin)/admin/people/roles/+page.server.js');
// Jobs is the `?show=jobs` part of Rota setup (step 11 part 5; /admin/setup/jobs forwards there).
const setupPage = await import('../../routes/(admin)/admin/setup/+page.server.js');
const routes = {
	'/admin/setup': setupPage,
	'/admin/setup/jobs': {
		actions: setupPage.actions,
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		load: (ev: any) =>
			setupPage.load({ ...ev, url: new URL('https://hub.example/admin/setup?show=jobs') })
	},
	'/admin/setup/places': await import('../../routes/(admin)/admin/setup/places/+page.server.js'),
	'/admin/content': await import('../../routes/(admin)/admin/content/+layout.server.js'),
	'/admin/events': {
		actions: eventsPage.actions,
		load: async (e: never) => ((await eventsPage.load(e)) as { desk: unknown }).desk
	},
	'/admin/news': {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		load: async (ev: any) => ((await myNews.load(ev)) as { manage: unknown }).manage,
		actions: oldNews.actions
	},
	'/admin/people/roles': {
		actions: rolesPage.actions,
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		load: async (ev: any) => ((await rolesPage.load(ev)) as { yourTeam: unknown }).yourTeam
	}
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
} as Record<string, any>;
const newsItem = await import('../../routes/(admin)/admin/news/[slug]/+page.server.js');

const LEAD = ['guest', 'xyz:lead'] as AnyRole[];
const ON_ROTA = ['volunteer', 'av:member', 'xyz:lead'] as AnyRole[];
const AV = ['volunteer', 'coordinator', 'av:member'] as AnyRole[];
const ADMIN = ['volunteer', 'admin'] as AnyRole[];
const CREATIVE = ['volunteer', 'creative:lead'] as AnyRole[];

const locals = (roles: AnyRole[]) =>
	({
		user: { id: 'u1', email: 'sam@example.com', name: 'Sam' },
		rota: 'Sam',
		role: roles[0] === 'guest' ? 'guest' : roles.includes('admin') ? 'admin' : 'volunteer',
		roles,
		shared: false,
		onRota: roles[0] !== 'guest'
	}) as unknown as App.Locals;

const at = (path: string) => new URL(`https://hub.example${path}`);
const load = (path: string, roles: AnyRole[]) =>
	routes[path].load({
		locals: locals(roles),
		url: at(path),
		params: {},
		depends: () => {},
		parent: async () => ({})
	});
const post = (
	path: string,
	action: string,
	roles: AnyRole[],
	body: Record<string, string>,
	q = ''
) =>
	routes[path].actions[action]({
		locals: locals(roles),
		url: at(`${path}?/${action}${q}`),
		params: {},
		request: new Request(at(path), { method: 'POST', body: new URLSearchParams(body) })
	});
/** The status of a refusal, thrown (error, redirect) or returned (fail). */
async function statusOf(run: () => unknown): Promise<number> {
	try {
		const r = (await run()) as { status?: number } | undefined;
		return r?.status ?? 200;
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return e.status;
		throw e;
	}
}

/** Saves one post as the hub-added team's leader, for this audience. */
const saveNews = (slug: string, audience: string) =>
	statusOf(() =>
		newsItem.actions.save({
			params: { slug },
			locals: locals(LEAD),
			url: at(`/admin/news/${slug}?/save`),
			request: new Request(at(`/admin/news/${slug}`), {
				method: 'POST',
				body: new URLSearchParams({ title: 'Hello', body: 'Words.', audience, note: 'new' })
			})
		} as never)
	);

const event = (team: string, title: string) => ({
	team,
	title,
	date: '2027-03-03',
	start: '19:00',
	endTime: null,
	place: '',
	notes: '',
	roles: [{ id: '', name: 'Door', needs: 1, jobKey: null }]
});

let ids: Record<string, string>;
beforeEach(async () => {
	env.DB = memoryD1();
	await seedRota(env.DB);
	await createTeam(env.DB, 'Pat', ['admin'], { key: 'xyz', name: 'Welcome' });
	await loadTeamNames(env.DB);
	await loadTeamFeatures(env.DB);
	// The events table still refuses a fifth team; its rows are put in here the way they will be held.
	await env.DB.prepare(`PRAGMA ignore_check_constraints = ON`).run();
	ids = {};
	for (const t of ['av', 'creative', 'worship', 'youth', 'xyz']) {
		const r = await saveEvent(env.DB, null, event(t, `${t} evening`), 'Pat');
		if (!r.ok) throw new Error(r.problem);
		ids[t] = r.event.id;
	}
	await env.DB.prepare(
		`INSERT INTO jobs (key, team, name, sort, hue, icon, arrive_minutes, changed_at, changed_by)
		 SELECT 'xyzDoor', 'xyz', 'Door', 900, hue, icon, arrive_minutes, changed_at, changed_by FROM jobs WHERE key = 'sound'`
	).run();
	await env.DB.prepare(`PRAGMA ignore_check_constraints = OFF`).run();
	await loadCatalog(env.DB);
	await addTeamMember(
		env.DB,
		{ subject: 'Pat', kind: 'rota', team: 'xyz', level: 'member' },
		'Pat'
	);
	await createAnnouncement(env.DB, 'For everyone', 'Pat');
	await createAnnouncement(env.DB, 'For Creative', 'Pat', new Date(), 'creative');
});
afterEach(() => {
	setTeamNames(null);
	setTeamFeatures(null);
	setCatalog(null);
});

describe('teamReach', () => {
	it('is "all" for everyone who held the capability before teams were data, whatever they also lead', () => {
		const shapes: AnyRole[][] = [
			['guest'],
			['volunteer'],
			AV,
			ADMIN,
			CREATIVE,
			['guest', 'worship:lead'],
			['guest', 'worship:member'],
			['guest', 'youth:lead'],
			['guest', 'editor'],
			['guest', 'viewer'],
			['guest', 'pastor']
		];
		for (const roles of shapes)
			for (const c of CAPABILITY_NAMES) {
				expect(teamReach(roles, c), `${roles} ${c}`).toEqual(can(roles, c) ? 'all' : []);
				if (can(roles, c)) expect(reachesAll([...roles, 'xyz:lead'], c)).toBe(true);
			}
	});

	it('is the team alone for its leader, and nothing without the capability', () => {
		for (const roles of [LEAD, ON_ROTA]) {
			expect(teamReach(roles, 'services.read')).toEqual(['xyz']);
			expect(teamReach(roles, 'content.list')).toEqual(['xyz']);
			expect(teamReach(roles, 'rota.edit')).toEqual([]);
		}
		expect(teamReach(['guest', 'xyz:member'], 'services.read')).toEqual([]);
		expect(teamReach(null, 'services.read')).toEqual([]);
	});
});

describe('every page a hub-added team leader can open', () => {
	it('is one this file opens', () => {
		const open = adminPages.filter((p) => mayOpenPage(p, LEAD)).map((p) => p.href);
		const listed = [...settingsPages(LEAD), ...settingsFinds(LEAD)].map((r) => r.href);
		expect(open.sort()).toEqual(
			[
				'/admin/all',
				// Events and the team's places are on the team's own pages (2026-12-19).
				...Object.keys(routes).filter(
					(r) => !['/admin/setup/jobs', '/admin/setup/places', '/admin/events'].includes(r)
				)
			].sort()
		);
		// Hub settings lists or finds each, with the views a page gained; news and events are at the
		// team's own pages, where its leaders write them.
		expect(listed.sort()).toEqual(
			open
				.filter((h) => h !== '/admin/all')
				.map((h) => (h === '/admin/news' ? '/my/news?manage=1' : h))
				.concat('/admin/people/roles?view=team', '/admin/setup?show=jobs', '/my/events?tab=manage')
				.sort()
		);
		// Rota setup itself stays where it was for the leaders who had it.
		const setup = adminPages.find((p) => p.href === '/admin/setup')!;
		for (const roles of [AV, ADMIN, CREATIVE, ['guest', 'worship:lead'] as AnyRole[]])
			expect(mayOpenPage(setup, roles), String(roles)).toBe(true);
	});

	it.each([
		['off the rota', LEAD],
		['on the rota', ON_ROTA]
	])('holds only their own team: %s', async (_, roles) => {
		// Sent to the Jobs part, and only that part.
		expect(await statusOf(() => load('/admin/setup', roles))).toBe(303);

		const jobs = await load('/admin/setup/jobs', roles);
		expect(jobs.jobs.map((j: { key: string }) => j.key)).toEqual(['xyzDoor']);
		expect(jobs).toEqual({
			view: 'jobs',
			views: ['jobs'],
			only: true,
			added: [{ team: 'xyz', name: 'Welcome', people: ['Pat Example'], unseen: [] }],
			jobs: jobs.jobs,
			marks: {},
			upcoming: {},
			people: [],
			mine: { av: false, creative: false, worship: false }
		});

		const events = await load('/admin/events', roles);
		expect(events.teams).toEqual(['xyz']);
		expect(events.events.map((e: { id: string }) => e.id)).toEqual([ids.xyz]);
		expect(events.specials).toEqual([]);
		expect(events.shoots).toEqual([]);
		expect(Object.keys(events.picks)).toEqual(['xyz']);

		const news = await load('/admin/news', roles);
		expect(news).toEqual({ canStart: true, items: [], archived: [] });

		const content = await load('/admin/content', roles);
		expect(
			content.contentGroups.flatMap((g: { rows: { id: string; by: unknown }[] }) =>
				g.rows.map((r) => [r.id, r.by])
			)
		).toEqual([['news', null]]);

		const team = await load('/admin/people/roles', roles);
		expect(team.teams).toEqual(['xyz']);
		expect(
			team.teamRows.flatMap((r: { teams: { team: string }[] }) => r.teams.map((t) => t.team))
		).toEqual(['xyz']);
	});
});

/**
 * The whole of what the two listings hand a hub-added team's leader, field by field, so that a new
 * field or row has to be looked at here. Both are cut on the server; nothing is hidden by a page.
 */
describe('Rota setup and All content, opened by typing the address', () => {
	type Row = Record<string, unknown>;
	const rowsOf = (c: { contentGroups: { rows: Row[] }[] }) =>
		c.contentGroups.flatMap((g) => g.rows);
	const bare = { by: null, at: null, unpublished: false, rowState: null };

	/** Somebody on another team last changed a list All content shows. */
	beforeEach(async () => {
		await saveShootTemplates(
			env.DB,
			[{ id: 'c1', name: 'Choir night', kind: 'both' }],
			'First list',
			'Jordan Example'
		);
	});

	it.each([
		['off the rota', LEAD],
		['on the rota', ON_ROTA]
	])('Rota setup turns them away; Jobs lists their own jobs only: %s', async (_, roles) => {
		const turned = await Promise.resolve()
			.then(() => load('/admin/setup', roles))
			.catch((e) => e);
		expect(isRedirect(turned) && turned.location).toBe('/admin/setup?show=jobs');
		const { jobs, ...rest } = await load('/admin/setup/jobs', roles);
		expect(rest).toEqual({
			only: true,
			added: [{ team: 'xyz', name: 'Welcome', people: ['Pat Example'], unseen: [] }],
			view: 'jobs',
			views: ['jobs'],
			marks: {},
			upcoming: {},
			people: [],
			mine: { av: false, creative: false, worship: false }
		});
		expect(jobs.map((j: Row) => [j.key, j.team, j.name])).toEqual([['xyzDoor', 'xyz', 'Door']]);
	});

	it.each([
		['off the rota', LEAD],
		['on the rota', ON_ROTA]
	])('All content is the one row they may write: %s', async (_, roles) => {
		const c = await load('/admin/content', roles);
		expect(Object.keys(c).sort()).toEqual(['contentGroups', 'contentTotal']);
		expect(c.contentTotal).toBe(1);
		expect(rowsOf(c)).toEqual([
			{
				id: 'news',
				name: expect.any(String),
				hint: expect.any(String),
				href: '/my/news?manage=1',
				...bare
			}
		]);
	});

	it('with every feature an admin can switch on, All content gains names of shared lists and nobody’s name', async () => {
		const on = TEAM_SWITCHES.map((x) => x.feature).filter((x) => x !== 'seats');
		const done = await switchFeatures(env.DB, 'Pat', ['admin'], 'xyz', ['seats'], ['seats', ...on]);
		expect(done.ok).toBe(true);
		await loadTeamFeatures(env.DB);
		expect(await statusOf(() => load('/admin/setup', LEAD))).toBe(303);
		const c = await load('/admin/content', LEAD);
		const word = expect.any(String);
		for (const r of rowsOf(c))
			expect(r).toEqual({ id: word, name: word, hint: word, href: word, ...bare });
		expect(rowsOf(c).map((r) => r.id)).toEqual([
			'shoot-templates',
			'shoot-reminders',
			'social',
			'brand',
			'news',
			'field-cards'
		]);
		expect(JSON.stringify(c)).not.toContain('Jordan');
		// The same stored document does put a name beside the row for a leader of the built-in teams.
		const creative = await load('/admin/content', CREATIVE);
		expect(rowsOf(creative).find((r) => r.id === 'shoot-templates')?.by).toBe('Jordan Example');
	});
});

describe('a write that names another team', () => {
	it.each(['av', 'creative', 'worship', 'youth'])('is refused on an event of %s', async (t) => {
		const q = `&id=${ids[t]}`;
		const before = await getEvent(env.DB, ids[t]);
		const role = before!.roles[0].id;
		const f = { team: t, title: 'Changed', date: '2027-03-04', start: '10:00' };
		expect(await statusOf(() => post('/admin/events', 'save', LEAD, f, q))).toBe(404);
		expect(
			await statusOf(() => post('/admin/events', 'status', LEAD, {}, `${q}&to=archived`))
		).toBe(404);
		expect(await statusOf(() => post('/admin/events', 'publish', LEAD, {}, q))).toBe(404);
		expect(
			await statusOf(() => post('/admin/events', 'copy', LEAD, { date: '2027-05-05' }, q))
		).toBe(404);
		expect(await statusOf(() => post('/admin/events', 'assign', LEAD, { role }, q))).toBe(404);
		expect(await statusOf(() => post('/admin/events', 'unassign', LEAD, { place: 'x' }, q))).toBe(
			404
		);
		expect(await getEvent(env.DB, ids[t])).toEqual(before);
		expect(mayEditEvent(LEAD, t)).toBe(false);
	});

	it('is refused on every service, place, special and date in Rota setup', async () => {
		// The Jobs actions share this page now; each has its own refusal (the next test).
		const actions = Object.keys(routes['/admin/setup'].actions).filter(
			(a) => a !== 'job' && a !== 'marks'
		);
		expect(actions.length).toBeGreaterThan(8);
		for (const a of actions)
			for (const roles of [LEAD, ON_ROTA])
				expect(await statusOf(() => post('/admin/setup', a, roles, {})), a).toBe(403);
	});

	it('is refused on another team’s job', async () => {
		for (const team of ['av', 'creative', 'worship'])
			for (const a of ['job', 'marks'])
				expect(
					await statusOf(() =>
						post('/admin/setup/jobs', a, LEAD, { team, op: 'retire', key: 'sound', job: 'sound' })
					)
				).toBe(403);
	});

	it('is refused on news: a new post is their team’s, and no other item opens or is saved over', async () => {
		const { results } = await env.DB.prepare(
			`SELECT slug FROM documents WHERE kind = 'announcement'`
		).all<{ slug: string }>();
		expect(results).toHaveLength(2);
		for (const r of results) {
			expect(
				await statusOf(() =>
					newsItem.load({
						params: { slug: r.slug },
						locals: locals(LEAD),
						url: at(`/admin/news/${r.slug}`)
					} as never)
				)
			).toBe(403);
			expect(await saveNews(r.slug, 'team:xyz')).toBe(403);
		}

		expect(await statusOf(() => post('/admin/news', 'start', LEAD, { title: 'Hello' }))).toBe(303);
		const mine = await env.DB.prepare(
			`SELECT slug, json_extract(meta, '$.audience') AS audience FROM documents
			 WHERE kind = 'announcement' AND title = 'Hello'`
		).first<{ slug: string; audience: string }>();
		expect(mine!.audience).toBe('team:xyz');
		expect((await load('/admin/news', LEAD)).items.map((i: { title: string }) => i.title)).toEqual([
			'Hello'
		]);
		for (const a of ['all', 'av', 'creative', 'worship', 'Sound', 'Traditional', 'team:nope'])
			expect(await saveNews(mine!.slug, a), a).toBe(403);
		expect(await saveNews(mine!.slug, 'team:xyz')).toBe(200);
		expect(await statusOf(() => post('/admin/news', 'start', CREATIVE, { title: 'Ours' }))).toBe(
			303
		);
		expect((await load('/admin/news', LEAD)).items).toHaveLength(1);
	});

	it('is refused when adding to another team', async () => {
		for (const team of ['av', 'creative', 'worship', 'youth'])
			expect(
				await statusOf(() =>
					post('/admin/people/roles', 'teamAdd', LEAD, {
						name: 'Jordan',
						email: 'jordan@example.com',
						team,
						level: 'member'
					})
				)
			).toBe(403);
	});

	it('an event of their own is refused in words, never a crash, until the table can hold it', async () => {
		const f = { team: 'xyz', title: 'Tea', date: '2027-03-04', start: '10:00' };
		const n = (await listEvents(env.DB)).length;
		expect(await statusOf(() => post('/admin/events', 'save', LEAD, f))).toBe(400);
		expect((await listEvents(env.DB)).length).toBe(n);
	});
});

describe('everyone else sees what they saw', () => {
	it.each([
		['an AV leader', AV],
		['an admin', ADMIN],
		['the Creative leader', CREATIVE],
		['an AV leader who also leads the hub-added team', [...AV, 'xyz:lead'] as AnyRole[]]
	])('%s', async (_, roles) => {
		const setup = await load('/admin/setup', roles);
		expect(setup.setup).not.toBeNull();
		expect(setup.canShare).toBe(true);

		const jobs = await load('/admin/setup/jobs', roles);
		expect(jobs.only).toBe(false);
		expect(jobs.jobs).toBeNull();
		expect(jobs.people.length).toBeGreaterThan(0);

		const events = await load('/admin/events', roles);
		expect(events.events.map((e: { team: string }) => e.team)).toEqual(
			expect.arrayContaining(['av', 'creative', 'worship'])
		);

		expect((await load('/admin/news', roles)).canStart).toBe(true);
		const rows = (await load('/admin/content', roles)).contentGroups.flatMap(
			(g: { rows: { id: string; by: string | null }[] }) => g.rows
		);
		expect(rows.length).toBeGreaterThan(1);
		expect(rows.find((r: { id: string }) => r.id === 'news').by).toBe('Pat');
	});
});
