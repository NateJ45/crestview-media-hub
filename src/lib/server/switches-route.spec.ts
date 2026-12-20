// Switches is one page with three parts (step 11 part 5): the hub's switches, Links and checks
// (was /admin/content/settings) and Booth links (was /admin/setup/integrations). Each part opens for
// exactly the people who could open its old page, and nobody gets more: an editor sees only Links and
// checks, a worship leader only the worship rows. The old addresses answer the same refusals, then
// forward with the query kept, and still take their old posts. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { can, type AnyRole } from '#lib/capabilities.js';
import { switchesPartForward } from '#lib/leader-forwards.js';
import { SWITCH_VIEWS } from '#lib/switches-views.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getHubSettings } from './hub-settings';
import { listIntegrations } from './booth';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/(admin)/admin/switches/+page.server.js');
const oldLinks = await import('../../routes/(admin)/admin/content/settings/+page.server.js');
const oldBooth = await import('../../routes/(admin)/admin/setup/integrations/+page.server.js');
const contentLayout = await import('../../routes/(admin)/admin/content/+layout.server.js');
const { switchesViewsFor } = await import('./switches-route.js');

const ADMIN: AnyRole[] = ['volunteer', 'admin'];
const AV_LEADER: AnyRole[] = ['volunteer', 'coordinator', 'av:member'];
const EDITOR: AnyRole[] = ['guest', 'editor'];
const WORSHIP_LEAD: AnyRole[] = ['guest', 'worship:lead'];
const CREATIVE_LEAD: AnyRole[] = ['volunteer', 'creative:lead'];
const STAFF: AnyRole[] = ['guest', 'viewer'];
const PASTOR: AnyRole[] = ['guest', 'pastor'];
const YOUTH: AnyRole[] = ['volunteer', 'youth:lead'];
const MEMBER: AnyRole[] = ['volunteer', 'av:member'];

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
/** The status of a refusal or redirect, thrown or returned (fail); 200 when it worked. */
async function statusOf(run: () => unknown): Promise<number> {
	try {
		const r = (await run()) as { status?: number } | undefined;
		return r?.status ?? 200;
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return e.status;
		throw e;
	}
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (roles: AnyRole[], path = '/admin/switches') =>
	(route.load as any)(event(roles, path));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const act = (name: string, roles: AnyRole[], path: string, body?: Record<string, string>) =>
	statusOf(() => (route.actions as any)[name](event(roles, path, body)));

beforeEach(() => {
	env.DB = memoryD1();
});

describe('who gets which part', () => {
	it.each([
		['an admin', ADMIN, ['switches', 'links', 'booth']],
		['an AV leader', AV_LEADER, ['switches', 'links']],
		['an editor', EDITOR, ['links']],
		['a worship leader', WORSHIP_LEAD, ['switches']]
	])('%s', async (_, roles, views) => {
		const got = await load(roles);
		expect(got.views).toEqual(views);
		// It opens on the first part this person may open.
		expect(got.view).toBe(views[0]);
	});

	it.each([
		['a volunteer', MEMBER],
		['church staff', STAFF],
		['the pastor', PASTOR],
		['a Creative leader', CREATIVE_LEAD],
		['a youth approver', YOUTH]
	])('refuses %s, as the old pages did', async (_, roles) => {
		expect(await statusOf(() => load(roles))).toBe(403);
		for (const show of ['links', 'booth', 'switches'])
			expect(await statusOf(() => load(roles, `/admin/switches?show=${show}`)), show).toBe(403);
	});

	it('asks exactly what the old pages asked, for every kind of person', () => {
		const sets = [
			ADMIN,
			AV_LEADER,
			EDITOR,
			WORSHIP_LEAD,
			CREATIVE_LEAD,
			STAFF,
			PASTOR,
			YOUTH,
			MEMBER,
			['guest', 'editor', 'worship:lead'],
			['volunteer', 'coordinator', 'editor'],
			['guest', 'viewer', 'editor'],
			['volunteer', 'creative:lead', 'worship:lead']
		] as AnyRole[][];
		for (const roles of sets) {
			const { may } = switchesViewsFor(locals(roles), at('/admin/switches'));
			const worshipRows =
				can(roles, 'worship.manage') || can(roles, 'worship.ai') || can(roles, 'worship.planning');
			// The old Switches page, the old Hub settings page and the old Booth links page.
			expect(may.switches, roles.join()).toBe(
				can(roles, 'search.manage') || (worshipRows && can(roles, 'admin.enter'))
			);
			expect(may.links, roles.join()).toBe(can(roles, 'settings.edit'));
			expect(may.booth, roles.join()).toBe(can(roles, 'integrations.manage'));
			// The Website and words layout above the old Hub settings page asked `content.list`: it
			// never kept out anyone who may edit settings, so the part opens for the same people.
			if (can(roles, 'settings.edit')) expect(can(roles, 'content.list'), roles.join()).toBe(true);
		}
		expect(SWITCH_VIEWS).toEqual(['switches', 'links', 'booth']);
	});

	it('lets everyone who may edit settings through the Website and words layout', async () => {
		for (const roles of [EDITOR, AV_LEADER, ADMIN])
			expect(
				await statusOf(() => contentLayout.load(event(roles, '/admin/content/settings') as never))
			).toBe(200);
	});
});

describe('each part leaves the others out of the data', () => {
	it('an editor has Links and checks and nothing else', async () => {
		const got = await load(EDITOR);
		expect(got.view).toBe('links');
		expect(Object.keys(got).sort()).toEqual(
			[
				'builtIn',
				'canCascade',
				'canSafeguard',
				'doc',
				'leaderNames',
				'photos',
				'revisions',
				'settings',
				'subsplash',
				'view',
				'views'
			].sort()
		);
		expect(got.canSafeguard).toBe(false);
		expect(got.canCascade).toBe(false);
	});

	it('a worship leader has the worship rows and nothing of the other switches', async () => {
		const got = await load(WORSHIP_LEAD);
		expect(Object.keys(got).sort()).toEqual(['view', 'views', 'worship']);
	});

	it('an admin has one part per address, never the others at the same time', async () => {
		const base = await load(ADMIN);
		expect(base.view).toBe('switches');
		expect(base).toHaveProperty('push');
		expect(base).not.toHaveProperty('settings');
		expect(base).not.toHaveProperty('lamps');
		const links = await load(ADMIN, '/admin/switches?show=links');
		expect(links.view).toBe('links');
		expect(links).toHaveProperty('settings');
		expect(links).not.toHaveProperty('push');
		const booth = await load(ADMIN, '/admin/switches?show=booth');
		expect(booth.view).toBe('booth');
		expect(booth).toHaveProperty('lamps');
		expect(booth).not.toHaveProperty('settings');
		expect(booth).not.toHaveProperty('push');
	});

	it('an AV leader has the switches and Links and checks, not Booth links', async () => {
		expect((await load(AV_LEADER)).view).toBe('switches');
		expect((await load(AV_LEADER, '/admin/switches?show=links')).view).toBe('links');
		expect(await statusOf(() => load(AV_LEADER, '/admin/switches?show=booth'))).toBe(403);
	});

	it('refuses a part someone may not open, as that part’s old page did', async () => {
		expect(await statusOf(() => load(EDITOR, '/admin/switches?show=booth'))).toBe(403);
		expect(await statusOf(() => load(EDITOR, '/admin/switches?show=switches'))).toBe(403);
		expect(await statusOf(() => load(WORSHIP_LEAD, '/admin/switches?show=links'))).toBe(403);
		expect(await statusOf(() => load(WORSHIP_LEAD, '/admin/switches?show=booth'))).toBe(403);
	});

	it('an unknown part is the default part', async () => {
		expect((await load(EDITOR, '/admin/switches?show=nothing')).view).toBe('links');
		expect((await load(ADMIN, '/admin/switches?show=nothing')).view).toBe('switches');
	});
});

describe('every action keeps its own capability', () => {
	it('Links and checks: settings.edit, and the leaders’ switches stay with leaders', async () => {
		const body = { key: 'checked.desk', value: '1' };
		for (const roles of [MEMBER, STAFF, PASTOR, CREATIVE_LEAD, WORSHIP_LEAD]) {
			expect(await act('set', roles, '/admin/switches?/set', body), roles.join()).toBe(403);
			expect(await act('restore', roles, '/admin/switches?/restore', { revision: '1' })).toBe(403);
		}
		expect(await act('set', EDITOR, '/admin/switches?/set', body)).toBe(200);
		expect((await getHubSettings(env.DB)).checked.desk).toBe(true);
		// The Youth account switch is a leader's, not an editor's.
		expect(
			await act('set', EDITOR, '/admin/switches?/set', { key: 'youthAccount', value: '1' })
		).toBe(403);
	});

	it('Booth links: admins only, for both switches', async () => {
		for (const roles of [AV_LEADER, EDITOR, WORSHIP_LEAD, MEMBER, PASTOR]) {
			expect(
				await act('switch', roles, '/admin/switches?/switch', { product: 'obs', on: 'yes' }),
				roles.join()
			).toBe(403);
			expect(
				await act('service', roles, '/admin/switches?/service', { key: 'ppChecks', on: 'no' })
			).toBe(403);
		}
		expect(
			await act('switch', ADMIN, '/admin/switches?/switch', { product: 'obs', on: 'yes' })
		).toBe(200);
		expect((await listIntegrations(env.DB)).find((r) => r.product === 'obs')?.enabled).toBe(true);
	});

	it('the hub’s switches still ask their own capability', async () => {
		for (const name of [
			'reindex',
			'ai',
			'voice',
			'setupAway',
			'pushMode',
			'pushTest',
			'pushSamples'
		])
			for (const roles of [MEMBER, EDITOR, PASTOR, STAFF])
				expect(await act(name, roles, `/admin/switches?/${name}`, {}), name).toBe(403);
		for (const name of ['ai', 'voice', 'pushMode'])
			expect(await act(name, AV_LEADER, `/admin/switches?/${name}`, {}), name).toBe(403);
	});
});

describe('the old addresses', () => {
	it('/admin/content/settings forwards, with the query kept', async () => {
		const to = (roles: AnyRole[], path: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			Promise.resolve().then(() => (oldLinks.load as any)(event(roles, path)));
		for (const roles of [EDITOR, AV_LEADER, ADMIN]) {
			try {
				await to(roles, '/admin/content/settings?x=1');
				expect.unreachable();
			} catch (e) {
				expect(isRedirect(e) && e.status).toBe(308);
				expect(isRedirect(e) && e.location).toBe('/admin/switches?show=links&x=1');
			}
		}
		for (const roles of [MEMBER, STAFF, PASTOR, CREATIVE_LEAD, WORSHIP_LEAD])
			expect(await statusOf(() => to(roles, '/admin/content/settings')), roles.join()).toBe(403);
	});

	it('/admin/setup/integrations forwards for admins and refuses everyone else', async () => {
		try {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(oldBooth.load as any)(event(ADMIN, '/admin/setup/integrations?x=1'));
			expect.unreachable();
		} catch (e) {
			expect(isRedirect(e) && e.status).toBe(308);
			expect(isRedirect(e) && e.location).toBe('/admin/switches?show=booth&x=1');
		}
		for (const roles of [AV_LEADER, EDITOR, WORSHIP_LEAD, MEMBER, PASTOR])
			expect(
				await statusOf(() =>
					// eslint-disable-next-line @typescript-eslint/no-explicit-any
					(oldBooth.load as any)(event(roles, '/admin/setup/integrations'))
				),
				roles.join()
			).toBe(403);
	});

	it('a tab left open on the old build still posts to the old addresses', async () => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const post = (
			a: any,
			name: string,
			roles: AnyRole[],
			path: string,
			body: Record<string, string>
		) => statusOf(() => a[name](event(roles, path, body)));
		expect(
			await post(oldLinks.actions, 'set', EDITOR, '/admin/content/settings?/set', {
				key: 'checked.order',
				value: '1'
			})
		).toBe(200);
		expect((await getHubSettings(env.DB)).checked.order).toBe(true);
		expect(
			await post(oldLinks.actions, 'set', MEMBER, '/admin/content/settings?/set', {
				key: 'checked.order',
				value: '0'
			})
		).toBe(403);
		expect(
			await post(oldBooth.actions, 'switch', ADMIN, '/admin/setup/integrations?/switch', {
				product: 'x32',
				on: 'yes'
			})
		).toBe(200);
		expect(
			await post(oldBooth.actions, 'switch', EDITOR, '/admin/setup/integrations?/switch', {
				product: 'x32',
				on: 'no'
			})
		).toBe(403);
	});

	it('the forward keeps every key but the part, and drops the framework’s own', () => {
		expect(switchesPartForward(at('/a?x=1&show=booth&y=2&/set='), 'links')).toBe(
			'/admin/switches?show=links&x=1&y=2'
		);
		expect(switchesPartForward(at('/a'), 'booth')).toBe('/admin/switches?show=booth');
	});
});
