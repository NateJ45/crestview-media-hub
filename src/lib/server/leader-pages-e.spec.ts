// Requests, Team news and Sermon series moved onto the pages the team reads (step 11): who gets
// the leaders' data, who may post to each action, and where each old address now goes. Real
// migrations (node:sqlite), placeholder people only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { newsListForward, requestsForward, seriesForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';

const env: { DB: ReturnType<typeof memoryD1>; MEDIA: unknown; BETTER_AUTH_SECRET: string } = {
	DB: null as never,
	MEDIA: {},
	BETTER_AUTH_SECRET: 'test-secret'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const myRequests = await import('../../routes/(team)/my/requests/+page.server.js');
const oldRequests = await import('../../routes/(admin)/admin/requests/+page.server.js');
const myNews = await import('../../routes/(team)/my/news/+page.server.js');
const worshipNews = await import('../../routes/worship-team/news/+page.server.js');
const oldNews = await import('../../routes/(admin)/admin/news/+page.server.js');
const mySeries = await import('../../routes/(team)/my/series/+page.server.js');
const oldSeries = await import('../../routes/(admin)/admin/prep/series/+page.server.js');
const oldOrder = await import('../../routes/(admin)/admin/content/order/+page.server.js');

const locals = (roles: AnyRole[], rota = 'Pat'): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: rota },
	rota,
	role: roles[0] === 'guest' ? 'guest' : roles.includes('admin') ? 'admin' : 'volunteer',
	roles,
	shared: false,
	onRota: roles[0] !== 'guest'
});
const at = (path: string) => new URL(`https://hub.example${path}`);
const form = (o: Record<string, string> = {}) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const run = async (fn: any, roles: AnyRole[], path = '/x', extra: Record<string, unknown> = {}) =>
	fn({
		locals: locals(roles),
		url: at(path),
		request: form(),
		depends: () => {},
		setHeaders: () => {},
		params: {},
		...extra
	});
async function statusOf(p: Promise<unknown>): Promise<number | 'ok'> {
	try {
		const r = (await p) as { status?: number; data?: unknown } | undefined;
		if (r && typeof r === 'object' && typeof r.status === 'number' && 'data' in r) return r.status;
		return 'ok';
	} catch (e) {
		if (isHttpError(e)) return e.status;
		if (isRedirect(e)) return e.status;
		throw e;
	}
}
async function redirectTo(p: Promise<unknown>) {
	try {
		await p;
	} catch (e) {
		if (isRedirect(e)) return { status: e.status, to: e.location };
		throw e;
	}
	throw new Error('no redirect');
}

const VOLUNTEER = ['volunteer'] as AnyRole[];
const POSITIVE_STAFF = ['guest', 'viewer'] as AnyRole[];
const COORDINATOR = ['volunteer', 'coordinator'] as AnyRole[];
const ADMIN = ['volunteer', 'admin'] as AnyRole[];
const CREATIVE_LEAD = ['guest', 'creative:lead'] as AnyRole[];
const WORSHIP_LEAD = ['guest', 'worship:lead'] as AnyRole[];
const PASTOR = ['guest', 'pastor'] as AnyRole[];

beforeEach(() => {
	env.DB = memoryD1();
});

describe('the forwards', () => {
	it('/admin/requests: no view and any view but mine ask for the board, mine is the default, other keys stay', () => {
		expect(requestsForward(at('/admin/requests'))).toBe('/my/requests?view=board');
		expect(requestsForward(at('/admin/requests?view=mine'))).toBe('/my/requests');
		expect(requestsForward(at('/admin/requests?view=board&id=r1'))).toBe(
			'/my/requests?id=r1&view=board'
		);
		expect(requestsForward(at('/admin/requests?id=r1&view=mine'))).toBe('/my/requests?id=r1');
		// A form action name never travels.
		expect(requestsForward(at('/admin/requests?/move'))).toBe('/my/requests?view=board');
	});
	it('/admin/news and /admin/prep/series go to the leaders view of the team page', () => {
		expect(newsListForward(at('/admin/news'))).toBe('/my/news?manage=1');
		expect(newsListForward(at('/admin/news'), true)).toBe('/worship-team/news?manage=1');
		expect(seriesForward(at('/admin/prep/series'))).toBe('/my/series?view=manage');
		expect(seriesForward(at('/admin/prep/series?x=1&/save'))).toBe('/my/series?x=1&view=manage');
	});
	it('the old addresses answer 308 to them, after the same capability check as before', async () => {
		expect(
			await redirectTo(run(oldRequests.load, COORDINATOR, '/admin/requests?view=mine'))
		).toEqual({ status: 308, to: '/my/requests' });
		expect(await redirectTo(run(oldRequests.load, COORDINATOR, '/admin/requests'))).toEqual({
			status: 308,
			to: '/my/requests?view=board'
		});
		expect(await redirectTo(run(oldNews.load, COORDINATOR, '/admin/news'))).toEqual({
			status: 308,
			to: '/my/news?manage=1'
		});
		// The worship leader's news lives on the worship page.
		expect(await redirectTo(run(oldNews.load, WORSHIP_LEAD, '/admin/news'))).toEqual({
			status: 308,
			to: '/worship-team/news?manage=1'
		});
		expect(await redirectTo(run(oldSeries.load, COORDINATOR, '/admin/prep/series'))).toEqual({
			status: 308,
			to: '/my/series?view=manage'
		});
		expect(await redirectTo(run(oldOrder.load, COORDINATOR, '/admin/content/order'))).toEqual({
			status: 308,
			to: '/admin/content/order/traditional'
		});
		// Closed to the same people as before.
		expect(await statusOf(run(oldNews.load, VOLUNTEER, '/admin/news'))).toBe(403);
		expect(await statusOf(run(oldSeries.load, VOLUNTEER, '/admin/prep/series'))).toBe(403);
		expect(await statusOf(run(oldOrder.load, VOLUNTEER, '/admin/content/order'))).toBe(403);
	});
});

describe('/my/requests', () => {
	it('sends the board only to people who run it; church staff and members get their own list', async () => {
		for (const roles of [COORDINATOR, ADMIN, CREATIVE_LEAD]) {
			const d = await run(myRequests.load, roles, '/my/requests?view=board');
			expect(d.board, roles.join()).toBeDefined();
			expect(d.board.cards).toEqual([]);
			expect(d.mine).toEqual([]);
		}
		for (const roles of [VOLUNTEER, POSITIVE_STAFF, WORSHIP_LEAD]) {
			const d = await run(myRequests.load, roles, '/my/requests?view=board');
			expect('board' in d, roles.join()).toBe(false);
			expect('canMakeEvent' in d).toBe(false);
			expect('canMakeShoot' in d).toBe(false);
			expect(d.mine).toEqual([]);
		}
	});
	it('refuses the board actions to anyone who may not run it, on the new page and the old address', async () => {
		for (const actions of [myRequests.actions, oldRequests.actions])
			for (const act of ['move', 'update', 'makeEvent', 'makeShoot', 'archive'] as const)
				for (const roles of [VOLUNTEER, POSITIVE_STAFF, WORSHIP_LEAD, PASTOR])
					expect(await statusOf(run(actions[act], roles)), `${act} ${roles.join()}`).toBe(403);
	});
	it('lets church staff ask and take back, and refuses a person who may not ask', async () => {
		expect(await statusOf(run(myRequests.actions.withdraw, POSITIVE_STAFF))).toBe(400);
		expect(await statusOf(run(myRequests.actions.send, POSITIVE_STAFF))).toBe(400);
		for (const act of ['send', 'withdraw'] as const)
			expect(await statusOf(run(myRequests.actions[act], PASTOR)), act).toBe(403);
	});
});

describe('/my/news and /worship-team/news', () => {
	const start = (roles: AnyRole[], title: string) =>
		run(myNews.actions.start, roles, '/my/news', { request: form({ title }) });

	it('sends the list only to people who may write news, and each leader only their own items', async () => {
		for (const roles of [VOLUNTEER, PASTOR]) {
			expect('manage' in (await run(myNews.load, roles, '/my/news')), roles.join()).toBe(false);
		}
		expect(await statusOf(start(COORDINATOR, 'For all'))).toBe(303);
		expect(await statusOf(start(WORSHIP_LEAD, 'Choir night'))).toBe(303);
		const all = (await run(myNews.load, COORDINATOR, '/my/news')).manage;
		expect(all.canStart).toBe(true);
		expect(all.items.map((i: { title: string }) => i.title).sort()).toEqual([
			'Choir night',
			'For all'
		]);
		const worship = (await run(worshipNews.load, WORSHIP_LEAD, '/worship-team/news')).manage;
		expect(worship.items.map((i: { title: string }) => i.title)).toEqual(['Choir night']);
		// The same list as the old address gave: the worship leader's items only, both places.
		const mine = (await run(myNews.load, WORSHIP_LEAD, '/my/news')).manage;
		expect(mine.items.map((i: { title: string }) => i.title)).toEqual(['Choir night']);
	});
	it("keeps drafts and the archive out of a reader's data", async () => {
		expect(await statusOf(start(COORDINATOR, 'Still a draft'))).toBe(303);
		const reader = await run(myNews.load, VOLUNTEER, '/my/news');
		expect(reader.items).toEqual([]);
		expect(JSON.stringify(reader)).not.toContain('Still a draft');
		const band = await run(worshipNews.load, ['guest', 'worship:member'], '/worship-team/news');
		expect(JSON.stringify(band)).not.toContain('Still a draft');
		expect('manage' in band).toBe(false);
	});
	it('refuses Write news to anyone who may not write news, on all three addresses', async () => {
		for (const actions of [myNews.actions, worshipNews.actions, oldNews.actions])
			for (const roles of [VOLUNTEER, POSITIVE_STAFF, PASTOR])
				expect(
					await statusOf(run(actions.start, roles, '/x', { request: form({ title: 'x' }) })),
					roles.join()
				).toBe(403);
	});
});

describe('/my/series', () => {
	it('sends the editor data only to people who manage series, archived series included', async () => {
		for (const roles of [VOLUNTEER, PASTOR])
			expect('manage' in (await run(mySeries.load, roles, '/my/series')), roles.join()).toBe(false);
		const save = (roles: AnyRole[], id = '', title = 'Advent') =>
			run(mySeries.actions.save, roles, `/my/series?/save${id ? `&id=${id}` : ''}`, {
				request: form({
					title,
					firstSunday: '2099-01-03',
					lastSunday: '2099-01-24',
					preachers: 'Sam'
				})
			});
		expect(await statusOf(save(COORDINATOR))).toBe('ok');
		const first = (await run(mySeries.load, CREATIVE_LEAD, '/my/series')).manage;
		expect(first.series).toHaveLength(1);
		expect(first.choices).toEqual([]);
		const id = first.series[0].id;
		const url = `/my/series?/archive&id=${id}`;
		expect(await statusOf(run(mySeries.actions.archive, ADMIN, url))).toBe('ok');
		const after = await run(mySeries.load, ADMIN, '/my/series');
		expect(after.series).toEqual([]);
		expect(after.manage.series[0].archivedAt).toBeTruthy();
		expect(
			await statusOf(run(mySeries.actions.restore, ADMIN, `/my/series?/restore&id=${id}`))
		).toBe('ok');
		expect((await run(mySeries.load, ADMIN, '/my/series')).series).toHaveLength(1);
	});
	it('refuses save, archive and bring back to anyone who may not manage series, new page and old address', async () => {
		for (const actions of [mySeries.actions, oldSeries.actions])
			for (const act of ['save', 'archive', 'restore'] as const)
				for (const roles of [VOLUNTEER, POSITIVE_STAFF, PASTOR])
					expect(await statusOf(run(actions[act], roles)), `${act} ${roles.join()}`).toBe(403);
	});
});
