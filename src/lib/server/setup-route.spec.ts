// Rota setup is one page with two parts (step 11 part 5): the services, times and places, and each
// team's Jobs (`?show=jobs`, was /admin/setup/jobs). Each part opens for the people who could open its
// old page; a leader of a team added in the hub only (who used to be sent from Setup to Jobs) lands on
// Jobs and gets nothing of the services or places in the data. The old address forwards with the query
// kept and still takes its old posts. Placeholder names only.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { jobHues, setCatalog } from '#lib/catalog.js';
import { setupJobsForward } from '#lib/leader-forwards.js';
import { setTeamFeatures } from '#lib/team-features.js';
import { setTeamNames } from '#lib/team-names.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { createTeam } from './teams-manage';
import { loadTeamFeatures, loadTeamNames } from './teams-db';
import { loadCatalog } from './catalog';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const page = await import('../../routes/(admin)/admin/setup/+page.server.js');
const oldJobs = await import('../../routes/(admin)/admin/setup/jobs/+page.server.js');

const AV: AnyRole[] = ['volunteer', 'coordinator', 'av:member'];
const ADMIN: AnyRole[] = ['volunteer', 'admin'];
const CREATIVE: AnyRole[] = ['volunteer', 'creative:lead'];
const WORSHIP: AnyRole[] = ['guest', 'worship:lead'];
const PASTOR: AnyRole[] = ['guest', 'pastor'];
const STAFF: AnyRole[] = ['guest', 'viewer'];
const MEMBER: AnyRole[] = ['volunteer', 'av:member'];
// A leader of a team made in the hub, and nothing else.
const HUB_LEAD: AnyRole[] = ['guest', 'xyz:lead'];

const locals = (roles: AnyRole[]) =>
	({
		user: { id: 'u1', email: 'sam@example.com', name: 'Sam' },
		rota: 'Sam',
		role: roles[0],
		roles,
		shared: false,
		onRota: roles[0] !== 'guest'
	}) as unknown as App.Locals;
const at = (path: string) => new URL(`https://hub.example${path}`);
const event = (roles: AnyRole[], path: string, body?: Record<string, string>) => ({
	locals: locals(roles),
	url: at(path),
	params: {},
	depends: () => {},
	parent: async () => ({}),
	request: new Request(at(path), { method: 'POST', body: new URLSearchParams(body ?? {}) })
});
/** What a call gave: the status of a refusal or redirect (thrown or failed), else 200. */
async function statusOf(run: () => unknown): Promise<number> {
	try {
		const r = (await run()) as { status?: number } | undefined;
		return r?.status ?? 200;
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return e.status;
		throw e;
	}
}
/** Where a redirect went, and how. */
async function redirected(run: () => unknown): Promise<{ status: number; to: string } | null> {
	try {
		await run();
		return null;
	} catch (e) {
		if (isRedirect(e)) return { status: e.status, to: e.location };
		throw e;
	}
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (roles: AnyRole[], path = '/admin/setup') => (page.load as any)(event(roles, path));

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

describe('who gets which part', () => {
	it.each([
		['an AV leader', AV],
		['an admin', ADMIN],
		['a Creative leader', CREATIVE],
		['a worship leader', WORSHIP],
		['the pastor', PASTOR]
	])('%s: both parts, services first', async (_, roles) => {
		const got = await load(roles);
		expect(got.view).toBe('services');
		expect(got.views).toEqual(['services', 'jobs']);
		expect(got.setup).not.toBeUndefined();
		// Read only for the pastor, as on the old page.
		expect(got.canShare).toBe(
			roles === AV || roles === ADMIN || roles === CREATIVE || roles === WORSHIP
		);
		const jobs = await load(roles, '/admin/setup?show=jobs');
		expect(jobs.view).toBe('jobs');
		expect(jobs.only).toBe(false);
		expect(jobs.jobs).toBeNull();
	});

	it.each([
		['a volunteer', MEMBER],
		['church staff', STAFF]
	])('refuses %s on both parts, as the old pages did', async (_, roles) => {
		expect(await statusOf(() => load(roles))).toBe(403);
		expect(await statusOf(() => load(roles, '/admin/setup?show=jobs'))).toBe(403);
	});

	it('the services part is the same data the old page gave', async () => {
		const got = await load(AV);
		expect(Object.keys(got).sort()).toEqual(
			[
				'add',
				'bandWords',
				'canEdit',
				'canShare',
				'coming',
				'mine',
				'repeats',
				'setup',
				'syncedAt',
				'view',
				'views'
			].sort()
		);
		expect(got.canEdit).toBe(true);
		expect(got.mine).toEqual({ av: true, creative: false, worship: false });
	});

	it('the jobs part is the same data the old page gave, and no services', async () => {
		const got = await load(AV, '/admin/setup?show=jobs');
		expect(Object.keys(got).sort()).toEqual(
			['added', 'jobs', 'marks', 'mine', 'only', 'people', 'upcoming', 'view', 'views'].sort()
		);
		expect(got.people.length).toBeGreaterThan(0);
		expect(got.added.map((t: { team: string }) => t.team)).toEqual([]);
	});

	it('still forwards the old "add a special service" link from the services part', async () => {
		expect(await redirected(() => load(AV, '/admin/setup?add=special'))).toEqual({
			status: 307,
			to: '/my/schedule?add=1'
		});
		// Not from the jobs part.
		expect((await load(AV, '/admin/setup?show=jobs&add=special')).view).toBe('jobs');
	});
});

describe('a leader of a team made in the hub', () => {
	it('lands on Jobs, from Setup', async () => {
		expect(await redirected(() => load(HUB_LEAD))).toEqual({
			status: 303,
			to: '/admin/setup?show=jobs'
		});
		// Whatever part they ask for, the one part is Jobs.
		expect(await redirected(() => load(HUB_LEAD, '/admin/setup?show=services'))).toEqual({
			status: 303,
			to: '/admin/setup?show=jobs'
		});
		expect(await redirected(() => load(HUB_LEAD, '/admin/setup?add=special'))).toEqual({
			status: 303,
			to: '/admin/setup?show=jobs'
		});
	});

	it('gets only their own team’s jobs and nothing of the services or places', async () => {
		const got = await load(HUB_LEAD, '/admin/setup?show=jobs');
		expect(got.view).toBe('jobs');
		// No menu: Jobs is their one part.
		expect(got.views).toEqual(['jobs']);
		expect(got.only).toBe(true);
		expect(got.added.map((t: { team: string }) => t.team)).toEqual(['xyz']);
		expect(got.mine).toEqual({ av: false, creative: false, worship: false });
		expect(got.people).toEqual([]);
		for (const left of [
			'setup',
			'repeats',
			'bandWords',
			'coming',
			'canEdit',
			'canShare',
			'syncedAt'
		])
			expect(got, left).not.toHaveProperty(left);
		// Only that team's jobs are in the list.
		expect(got.jobs.every((j: { team: string }) => j.team === 'xyz')).toBe(true);
	});

	it('is refused on every services and places action, and on another team’s job', async () => {
		const actions = page.actions as Record<string, (e: unknown) => unknown>;
		const services = Object.keys(actions).filter((a) => a !== 'job' && a !== 'marks');
		expect(services.length).toBeGreaterThan(8);
		for (const a of services)
			expect(await statusOf(() => actions[a](event(HUB_LEAD, `/admin/setup?/${a}`))), a).toBe(403);
		for (const team of ['av', 'creative', 'worship'])
			for (const a of ['job', 'marks'])
				expect(
					await statusOf(() =>
						actions[a](
							event(HUB_LEAD, `/admin/setup?/${a}`, {
								team,
								op: 'retire',
								key: 'sound',
								job: 'sound'
							})
						)
					),
					`${team} ${a}`
				).toBe(403);
	});
});

describe('the old address', () => {
	it('/admin/setup/jobs forwards, with the query kept', async () => {
		for (const roles of [AV, ADMIN, CREATIVE, WORSHIP, PASTOR, HUB_LEAD])
			expect(
				await redirected(() =>
					// eslint-disable-next-line @typescript-eslint/no-explicit-any
					(oldJobs.load as any)(event(roles, '/admin/setup/jobs?x=1'))
				),
				roles.join()
			).toEqual({ status: 308, to: '/admin/setup?show=jobs&x=1' });
		for (const roles of [MEMBER, STAFF])
			expect(
				await statusOf(() =>
					// eslint-disable-next-line @typescript-eslint/no-explicit-any
					(oldJobs.load as any)(event(roles, '/admin/setup/jobs'))
				),
				roles.join()
			).toBe(403);
	});

	it('a tab left open on the old build still posts its job changes there', async () => {
		const body = {
			team: 'creative',
			hue: jobHues('creative')[0],
			icon: 'sliders',
			arrive: '30',
			op: 'add',
			name: 'Door'
		};
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const post = (roles: AnyRole[]) =>
			statusOf(() =>
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				(oldJobs.actions as any).job(event(roles, '/admin/setup/jobs?/job', body))
			);
		expect(await post(MEMBER)).toBe(403);
		expect(await post(PASTOR)).toBe(403);
		expect(await post(HUB_LEAD)).toBe(403);
		expect(await post(CREATIVE)).toBe(200);
		// The same action on the new page.
		expect(
			await statusOf(() =>
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				(page.actions as any).job(
					event(CREATIVE, '/admin/setup?show=jobs&/job', { ...body, name: 'Gate' })
				)
			)
		).toBe(200);
	});

	it('the forward keeps every key but the part, and drops the framework’s own', () => {
		expect(setupJobsForward(at('/a?x=1&show=services&y=2&/job='))).toBe(
			'/admin/setup?show=jobs&x=1&y=2'
		);
		expect(setupJobsForward(at('/a'))).toBe('/admin/setup?show=jobs');
	});
});
