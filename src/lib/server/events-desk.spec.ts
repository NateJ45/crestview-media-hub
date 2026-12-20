// The leaders' Events and Meetings screens are views of /my/events now (step 11): what a plain member,
// a lead of another team, the right lead, an admin, a pastor and church staff each get from the real
// load and actions, that the old addresses forward (query kept) and still export their actions, and
// that a worship lead off the rota (events.manage without events.read) may open the page.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { eventsForward, meetingsForward } from '#lib/leader-forwards.js';
import { guestMayOpen } from './guest-pages';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { createMeeting } from './meetings';
import { saveEvent } from './events';
import { loadCatalog } from './catalog';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const page = await import('../../routes/(team)/my/events/+page.server.js');
const oldEvents = await import('../../routes/(admin)/admin/events/+page.server.js');
const oldMeetings = await import('../../routes/(admin)/admin/meetings/+page.server.js');

const MEMBER = ['volunteer'] as AnyRole[];
const AV_COORD = ['volunteer', 'coordinator'] as AnyRole[];
const ADMIN = ['volunteer', 'admin'] as AnyRole[];
const CREATIVE_LEAD = ['volunteer', 'creative:lead'] as AnyRole[];
const WORSHIP_LEAD = ['volunteer', 'worship:lead'] as AnyRole[];
const WORSHIP_LEAD_GUEST = ['guest', 'worship:lead'] as AnyRole[];
const PASTOR = ['guest', 'pastor'] as AnyRole[];
const STAFF = ['guest', 'viewer'] as AnyRole[];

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
const event = (team: string, title: string) => ({
	team,
	title,
	date: '2099-03-03',
	start: '19:00',
	endTime: null,
	place: '',
	notes: '',
	roles: [{ id: '', name: 'Door', needs: 1, jobKey: null }]
});
const load = (roles: AnyRole[]) =>
	page.load({
		locals: locals(roles),
		url: at('/my/events'),
		depends: () => {},
		params: {}
	} as never) as Promise<Record<string, any>>; // eslint-disable-line @typescript-eslint/no-explicit-any
const post = (action: string, roles: AnyRole[], body: Record<string, string>, q = '') =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(page.actions as any)[action]({
		locals: locals(roles),
		url: at(`/my/events?/${action}${q}`),
		params: {},
		request: new Request(at('/my/events'), { method: 'POST', body: new URLSearchParams(body) })
	});
async function statusOf(run: () => unknown): Promise<number> {
	try {
		const r = (await run()) as { status?: number } | undefined;
		return r?.status ?? 200;
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return e.status;
		throw e;
	}
}

let eventId: string;
let creativeId: string;
beforeEach(async () => {
	env.DB = memoryD1();
	await seedRota(env.DB);
	await loadCatalog(env.DB);
	const av = await saveEvent(env.DB, null, event('av', 'Open evening'), 'Pat');
	const cr = await saveEvent(env.DB, null, event('creative', 'Shoot day'), 'Pat');
	if (!av.ok || !cr.ok) throw new Error('seed');
	eventId = av.event.id;
	creativeId = cr.event.id;
	await createMeeting(env.DB, 'Camera practice', 'Pat');
});

describe('the page data, per kind of person', () => {
	it('a plain member gets their lists and none of the leaders data', async () => {
		const d = await load(MEMBER);
		expect(d.canRead).toBe(true);
		expect(d.desk).toBeNull();
		expect(d.meetings).toBeNull();
		expect(d.canManage).toBe(false);
		expect(Object.keys(d)).toEqual(
			expect.arrayContaining(['today', 'upcoming', 'mine', 'past', 'trained', 'canTake', 'chat'])
		);
	});

	it('a Creative lead gets the events desk (their team and the shared ones) and no meetings', async () => {
		const d = await load(CREATIVE_LEAD);
		expect(d.canManage).toBe(true);
		expect(d.desk.teams).toEqual(['creative']);
		expect(d.desk.events.map((e: { id: string }) => e.id)).toContain(creativeId);
		expect(d.desk.supervision).toEqual([]);
		expect(d.meetings).toBeNull();
	});

	it('a coordinator and an admin get both screens, every team, and the meeting', async () => {
		for (const roles of [AV_COORD, ADMIN]) {
			const d = await load(roles);
			expect(d.desk.teams).toEqual(expect.arrayContaining(['av', 'creative', 'worship']));
			expect(d.desk.events.map((e: { id: string }) => e.id).sort()).toEqual(
				[eventId, creativeId].sort()
			);
			expect(d.meetings.upcoming.length + d.meetings.past.length).toBe(1);
		}
	});

	it('a worship lead on the roster has the team lists and the desk', async () => {
		const d = await load(WORSHIP_LEAD);
		expect(d.canRead).toBe(true);
		expect(d.desk.teams).toEqual(['worship']);
		expect(d.meetings).toBeNull();
	});

	it('a worship lead off the roster opens the page: the desk, and none of the team lists', async () => {
		const d = await load(WORSHIP_LEAD_GUEST);
		expect(d.canRead).toBe(false);
		expect(d.desk.teams).toEqual(['worship']);
		expect(d.upcoming).toEqual([]);
		expect(d.mine).toEqual([]);
		expect(d.past).toEqual([]);
		expect(d.canTake).toBe(false);
		expect(d.chat).toBe(false);
		// What /admin/events showed them: the same events through the same filter.
		const asOnRoster = await load(WORSHIP_LEAD);
		expect(d.desk.events).toEqual(asOnRoster.desk.events);
	});

	it('a pastor reads the team lists with no desk; church staff are refused as before', async () => {
		const d = await load(PASTOR);
		expect(d.canRead).toBe(true);
		expect(d.desk).toBeNull();
		expect(d.meetings).toBeNull();
		expect(await statusOf(() => load(STAFF))).toBe(403);
	});
});

describe('the leader actions refuse whoever lacks the capability', () => {
	const q = () => `&id=${eventId}`;
	it.each([
		['a plain member', MEMBER],
		['a pastor', PASTOR],
		['church staff', STAFF]
	])('%s', async (_who, roles) => {
		const f = { title: 'x', date: '2099-04-04', start: '10:00', team: 'av' };
		for (const [action, body] of [
			['save', f],
			['status', {}],
			['publish', {}],
			['copy', { date: '2099-05-05' }],
			['assign', { role: 'x', person: 'y' }],
			['unassign', { place: 'x' }]
		] as const)
			expect(
				await statusOf(() => post(action, roles, { ...body }, `${q()}&to=archived`)),
				action
			).toBe(403);
		expect(await statusOf(() => post('startMeeting', roles, { title: 'Hello' }))).toBe(403);
	});

	it("a Creative lead may not archive, publish, copy or crew another team's event, or start a meeting", async () => {
		// The shared parts of an event are any leader's; the starting team's own steps are not.
		expect(await statusOf(() => post('status', CREATIVE_LEAD, {}, `${q()}&to=archived`))).toBe(404);
		expect(await statusOf(() => post('publish', CREATIVE_LEAD, {}, q()))).toBe(404);
		expect(await statusOf(() => post('copy', CREATIVE_LEAD, { date: '2099-05-05' }, q()))).toBe(
			404
		);
		expect(await statusOf(() => post('startMeeting', CREATIVE_LEAD, { title: 'Hello' }))).toBe(403);
	});

	it('a coordinator saves an event and starts a meeting (the editor opens)', async () => {
		const saved = await post(
			'save',
			AV_COORD,
			{ title: 'Carols', date: '2099-12-20', start: '18:00', team: 'av', intent: 'publish' },
			''
		);
		expect(saved.saved).toBeTruthy();
		const err = await post('startMeeting', AV_COORD, { title: 'Rehearsal' }).catch(
			(e: unknown) => e
		);
		expect(isRedirect(err)).toBe(true);
		expect((err as { location: string }).location).toMatch(/^\/admin\/meetings\//);
		expect(await statusOf(() => post('startMeeting', AV_COORD, { title: '  ' }))).toBe(400);
	});
});

describe('the old addresses', () => {
	const ask = (mod: { load: unknown }, roles: AnyRole[], path: string) =>
		statusOf(() =>
			(mod.load as (e: never) => unknown)({
				locals: locals(roles),
				url: at(path),
				params: {},
				depends: () => {}
			} as never)
		);
	const where = async (mod: { load: unknown }, roles: AnyRole[], path: string) => {
		try {
			await (mod.load as (e: never) => unknown)({
				locals: locals(roles),
				url: at(path),
				params: {},
				depends: () => {}
			} as never);
		} catch (e) {
			return isRedirect(e) ? e.location : null;
		}
		return null;
	};

	it('/admin/events forwards with its query, to the Manage view', async () => {
		expect(await ask(oldEvents, CREATIVE_LEAD, '/admin/events')).toBe(308);
		expect(await where(oldEvents, AV_COORD, '/admin/events?crew=abc')).toBe(
			'/my/events?crew=abc&tab=manage'
		);
		expect(eventsForward(at('/admin/events?new=1&/save=1'))).toBe('/my/events?new=1&tab=manage');
		expect(eventsForward(at('/admin/events?tab=past'))).toBe('/my/events?tab=past');
		expect(eventsForward(at('/admin/events'))).toBe('/my/events?tab=manage');
	});

	it('/admin/meetings forwards to the Meetings view', async () => {
		expect(await where(oldMeetings, AV_COORD, '/admin/meetings')).toBe('/my/events?tab=meetings');
		expect(meetingsForward(at('/admin/meetings?x=1'))).toBe('/my/events?x=1&tab=meetings');
	});

	it('each keeps the refusal it had, and still exports its actions', async () => {
		expect(await ask(oldEvents, MEMBER, '/admin/events')).toBe(403);
		expect(await ask(oldEvents, PASTOR, '/admin/events')).toBe(403);
		expect(await ask(oldMeetings, CREATIVE_LEAD, '/admin/meetings')).toBe(403);
		expect(Object.keys(oldEvents.actions).sort()).toEqual(
			['assign', 'copy', 'publish', 'save', 'status', 'unassign'].sort()
		);
		expect(Object.keys(oldMeetings.actions)).toEqual(['start']);
		// A tab left open on the old build posts here and is guarded the same.
		expect(
			await statusOf(() =>
				oldEvents.actions.status({
					locals: locals(MEMBER),
					url: at(`/admin/events?/status&id=${eventId}&to=archived`),
					params: {},
					request: new Request(at('/admin/events'), { method: 'POST', body: new FormData() })
				} as never)
			)
		).toBe(403);
	});
});

describe('who may open the page off the rota', () => {
	it('only a guest holding events.manage, and only /my/events itself', () => {
		expect(guestMayOpen('/my/events', WORSHIP_LEAD_GUEST, false)).toBe(true);
		expect(guestMayOpen('/my/events', ['guest', 'creative:lead'], false)).toBe(true);
		expect(guestMayOpen('/my/events/other', WORSHIP_LEAD_GUEST, false)).toBe(false);
		expect(guestMayOpen('/my/events', STAFF, false)).toBe(false);
		expect(guestMayOpen('/my/events', ['guest', 'worship:member'], false)).toBe(false);
	});
});
