// The leaders' booth maps, plans and help cards moved onto the pages the team reads (step 11, part 3):
// `/my/gear/map?view=manage` (it was /admin/gear/map and /admin/gear/plans) and `/my/help?view=manage`
// (it was /admin/panic). Over the real migrations: each kind of person gets exactly the leaders' data
// they got on the old pages (nothing without the capability), every action refuses whoever lacks its
// capability, and the old addresses forward with their query and keep their actions for a tab left
// open on the old build. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import type { MapInput } from '#lib/gear-map.js';
import { PANIC_DRAFTS } from '#lib/panic.js';
import { boothMapsForward, boothPlansForward, helpCardsForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listMaps, saveMap } from './gear-maps';
import { listPlans, savePlan } from './gear-plans';
import { listPanicRecords, savePanicCard } from './panic-cards';
import { seedRota } from './rota-seed.testutil';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const team = await import('../../routes/(team)/my/gear/map/+page.server.js');
const help = await import('../../routes/(team)/my/help/+page.server.js');
const oldMaps = await import('../../routes/(admin)/admin/gear/map/+page.server.js');
const oldPlans = await import('../../routes/(admin)/admin/gear/plans/+page.server.js');
const oldPanic = await import('../../routes/(admin)/admin/panic/+page.server.js');

const lead = rolesOf('coordinator');
const admin = rolesOf('admin');
const member = rolesOf('volunteer', [], ['av:member']);
const worshipLead = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
const pastor: AnyRole[] = ['guest', 'pastor'];
const staff: AnyRole[] = ['guest', 'viewer'];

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
const open = (load: any, roles: AnyRole[], path: string): Promise<any> =>
	load({ url: url(path), locals: locals(roles), depends: () => {}, params: {} });
const act = (
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	action: any,
	roles: AnyRole[],
	path: string,
	o: Record<string, string> = {}
) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(o)) body.set(k, v);
	const u = url(path);
	return action({
		request: new Request(u, { method: 'POST', body }),
		locals: locals(roles),
		url: u
	});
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

// A box id belongs to one map for good, so each map gets its own.
let boxes = 0;
const mapInput = (room: string, name: string): MapInput => ({
	name,
	room,
	width: 1200,
	height: 800,
	boxes: [
		{
			id: `box${String.fromCharCode(97 + boxes++)}aa`,
			gearId: '',
			label: 'Desk',
			x: 40,
			y: 40,
			w: 160,
			h: 60,
			status: 'installed'
		}
	],
	lines: []
});
async function addMap(room: string, name = 'Main room') {
	const r = await saveMap(env.DB, 'Pat', '', mapInput(room, name), '');
	if (!r.ok) throw new Error('map not saved: ' + JSON.stringify(r));
	return r.id;
}
async function addPlan(mapId: string, name = 'Add a stream PC') {
	const r = await savePlan(env.DB, 'Pat', {
		id: '',
		mapId,
		input: { name, stage: 'idea', notes: '', sheetUrl: '' },
		expected: ''
	});
	if (!r.ok) throw new Error('plan not saved');
	return r.id;
}

beforeEach(async () => {
	env.DB = memoryD1();
	await seedRota(env.DB);
});

describe('the forwards', () => {
	it('keep every other query word, drop "/" keys and always set the view', () => {
		expect(boothMapsForward(url('/admin/gear/map'))).toBe('/my/gear/map?view=manage');
		expect(boothMapsForward(url('/admin/gear/map?x=1&/archive&view=old'))).toBe(
			'/my/gear/map?view=manage&x=1'
		);
		expect(boothPlansForward(url('/admin/gear/plans?map=abc234&name=Replace%20a%20mic'))).toBe(
			'/my/gear/map?view=manage&map=abc234&name=Replace+a+mic#plans'
		);
		expect(helpCardsForward(url('/admin/panic?x=1'))).toBe('/my/help?view=manage&x=1');
	});

	it('the old addresses forward after the same check as before, with the query', async () => {
		expect(await outcome(() => open(oldMaps.load, lead, '/admin/gear/map?x=1'))).toBe(
			'308 /my/gear/map?view=manage&x=1'
		);
		expect(await outcome(() => open(oldPlans.load, admin, '/admin/gear/plans?map=abc234'))).toBe(
			'308 /my/gear/map?view=manage&map=abc234#plans'
		);
		expect(await outcome(() => open(oldPanic.load, lead, '/admin/panic'))).toBe(
			'308 /my/help?view=manage'
		);
		// Nobody gets through who was refused before: a member, a pastor, staff.
		for (const roles of [member, pastor, staff, worshipLead]) {
			expect(await outcome(() => open(oldMaps.load, roles, '/admin/gear/map'))).toBe(403);
			expect(await outcome(() => open(oldPlans.load, roles, '/admin/gear/plans'))).toBe(403);
			expect(await outcome(() => open(oldPanic.load, roles, '/admin/panic'))).toBe(403);
		}
	});
});

describe('the leaders list on the Booth map page', () => {
	it('with one map it still goes straight to it, for everyone, unless a leader asks for the list', async () => {
		const id = await addMap('Main Sanctuary');
		const to = `303 /my/gear/map/${id}`;
		for (const roles of [member, pastor, lead, admin])
			expect(await outcome(() => open(team.load, roles, '/my/gear/map'))).toBe(to);
		// `?view=manage` means nothing to someone without gear.manage: today's page, today's redirect.
		for (const roles of [member, pastor])
			expect(await outcome(() => open(team.load, roles, '/my/gear/map?view=manage'))).toBe(to);
		for (const roles of [lead, admin]) {
			const d = await open(team.load, roles, '/my/gear/map?view=manage');
			expect(d.manage.maps.map((m: { id: string }) => m.id)).toEqual([id]);
		}
	});

	it('gives the leaders data to gear.manage only, and a reader the page as it was', async () => {
		await addMap('Main Sanctuary');
		await addMap('Chapel', 'Chapel stream');
		for (const roles of [member, pastor]) {
			const d = await open(team.load, roles, '/my/gear/map?view=manage');
			expect('manage' in d, 'manage').toBe(false);
			expect(d.canEdit).toBe(false);
			expect(d.maps).toHaveLength(2);
		}
		// A lead of another team and church staff cannot open Gear at all (as before).
		for (const roles of [worshipLead, staff])
			expect(await outcome(() => open(team.load, roles, '/my/gear/map?view=manage'))).toBe(403);
		// Without the view the leader's page is the team's page too.
		const plain = await open(team.load, lead, '/my/gear/map');
		expect('manage' in plain).toBe(false);
		expect(plain.canEdit).toBe(true);
		const d = await open(team.load, lead, '/my/gear/map?view=manage');
		expect(d.manage.maps).toHaveLength(2);
		expect(d.manage.rooms).toEqual(expect.arrayContaining(['Main Sanctuary']));
		expect(d.manage.planMaps).toHaveLength(2);
	});

	it('lists the archived maps and the plans, and "Start a plan" presets the sheet', async () => {
		const live = await addMap('Main Sanctuary');
		const old = await addMap('Chapel', 'Chapel stream');
		await addPlan(live);
		await act(team.actions.archiveMap, lead, '/my/gear/map?view=manage', { id: old });
		const d = (
			await open(team.load, admin, `/my/gear/map?view=manage&map=${live}&name=Replace%20a%20mic`)
		).manage;
		expect(d.maps.map((m: { id: string }) => m.id)).toEqual([live]);
		expect(d.archived.map((m: { id: string }) => m.id)).toEqual([old]);
		expect(d.plans).toMatchObject([{ name: 'Add a stream PC', room: 'Main Sanctuary' }]);
		expect(d.preset).toEqual({ map: live, name: 'Replace a mic' });
		// A map that is not there starts nothing.
		const none = (await open(team.load, admin, '/my/gear/map?view=manage&map=nope12')).manage;
		expect(none.preset.map).toBe('');
	});

	it('every action refuses a person without gear.manage, old names and new', async () => {
		const id = await addMap('Main Sanctuary');
		for (const roles of [member, pastor, worshipLead, staff]) {
			for (const [name, fn] of [
				...Object.entries(team.actions),
				...Object.entries(oldMaps.actions),
				...Object.entries(oldPlans.actions)
			]) {
				const out = await outcome(() =>
					act(fn, roles, '/my/gear/map?view=manage', { id, mapId: id, name: 'Sneaky plan' })
				);
				expect(out, name).toBe(403);
			}
		}
		expect(await listMaps(env.DB)).toHaveLength(1);
		expect(await listPlans(env.DB)).toHaveLength(0);
	});

	it('archives and brings back a map, starts a plan and archives it, by either set of names', async () => {
		const id = await addMap('Main Sanctuary');
		const here = '/my/gear/map?view=manage';
		expect(await act(team.actions.archiveMap, lead, here, { id })).toMatchObject({
			message: expect.stringContaining('Archived')
		});
		expect(await listMaps(env.DB)).toHaveLength(0);
		expect(await act(team.actions.unarchiveMap, lead, here, { id })).toMatchObject({
			message: 'Back on the list.'
		});
		// The old names do the same work.
		await act(oldMaps.actions.archive, admin, '/admin/gear/map', { id });
		expect(await listMaps(env.DB)).toHaveLength(0);
		await act(oldMaps.actions.unarchive, admin, '/admin/gear/map', { id });
		expect(await listMaps(env.DB)).toHaveLength(1);

		// A plan: started on the new page (it opens in its editor), never archived while open.
		const added = await outcome(() =>
			act(team.actions.addPlan, lead, here, { mapId: id, name: 'Try a switcher' })
		);
		expect(added).toMatch(/^303 \/admin\/gear\/plans\/[a-z0-9]+$/);
		const [plan] = await listPlans(env.DB);
		expect(plan.name).toBe('Try a switcher');
		expect(await act(team.actions.archivePlan, lead, here, { id: plan.id })).toMatchObject({
			status: 409
		});
		const old = await outcome(() =>
			act(oldPlans.actions.add, lead, '/admin/gear/plans', { mapId: id, name: 'Second plan' })
		);
		expect(old).toMatch(/^303 \/admin\/gear\/plans\//);
		expect(await listPlans(env.DB)).toHaveLength(2);
		expect(
			await act(team.actions.addPlan, lead, here, { mapId: 'nope12', name: 'x' })
		).toMatchObject({
			status: 404
		});
	});
});

describe('the help cards list on the help page', () => {
	const card = PANIC_DRAFTS.find((d) => d.slug === 'camera-black')!;

	it("gives the cards to panic.edit only and shows today's page to anyone else", async () => {
		await savePanicCard(env.DB, 'Sam', card.slug, card);
		for (const roles of [lead, admin]) {
			const d = await open(help.load, roles, '/my/help?view=manage');
			expect(d.canEditCards).toBe(true);
			expect(d.manage.cards.some((c: { slug: string }) => c.slug === card.slug)).toBe(true);
			expect(d.manage.cards[0]).toHaveProperty('steps');
		}
		for (const roles of [member, pastor]) {
			const d = await open(help.load, roles, '/my/help?view=manage');
			expect('manage' in d, 'manage').toBe(false);
			expect(d.canEditCards).toBe(false);
			expect(d.deck).toBeTruthy();
		}
		// The help page keeps what it always held for a leader without the view.
		const plain = await open(help.load, lead, '/my/help?card=camera-black');
		expect('manage' in plain).toBe(false);
		expect(plain.canEditCards).toBe(true);
		expect(plain.start).toBe('camera-black');
		expect(await outcome(() => open(help.load, staff, '/my/help?view=manage'))).toBe(403);
	});

	it('archives and brings back a card, and refuses everyone without panic.edit', async () => {
		await savePanicCard(env.DB, 'Sam', card.slug, card);
		const live = async () =>
			(await listPanicRecords(env.DB)).find((c) => c.slug === card.slug)!.archived;
		for (const roles of [member, pastor, worshipLead, staff])
			for (const fn of [help.actions.archive, help.actions.unarchive, oldPanic.actions.archive])
				expect(
					await outcome(() => act(fn, roles, '/my/help?view=manage', { slug: card.slug }))
				).toBe(403);
		expect(await live()).toBe(false);
		await act(help.actions.archive, lead, '/my/help?view=manage', { slug: card.slug });
		expect(await live()).toBe(true);
		await act(help.actions.unarchive, admin, '/my/help?view=manage', { slug: card.slug });
		expect(await live()).toBe(false);
		// The old address's actions are the same two.
		await act(oldPanic.actions.archive, lead, '/admin/panic', { slug: card.slug });
		expect(await live()).toBe(true);
		expect(
			await act(oldPanic.actions.unarchive, lead, '/admin/panic', { slug: 'nope' })
		).toMatchObject({
			status: 404
		});
	});
});
