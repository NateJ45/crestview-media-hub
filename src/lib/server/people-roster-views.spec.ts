// The Roster and the Creative rota are leaders' views of /my/team/people (step 11; they were
// /admin/people and /admin/creative/people). Each kind of person opens the page over the real
// migrations: the AV half is absent from the data of anyone without rota.read, the Creative half of
// anyone who does not lead Creative (an admin and the pastor read it), every action refuses
// whoever lacks its capability, and each old address forwards with its query and still holds its
// actions for a tab left open on the old build. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { creativeRosterForward, rosterForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const page = await import('../../routes/(team)/my/team/people/+page.server.js');
const oldRoster = await import('../../routes/(admin)/admin/people/+page.server.js');
const oldCreative = await import('../../routes/(admin)/admin/creative/people/+page.server.js');

const avLead = rolesOf('coordinator');
const creativeLead = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const worshipLead = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
const admin = rolesOf('admin');
const member = rolesOf('volunteer', [], ['av:member']);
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
const PEOPLE = '/my/team/people?team=av&view=roster';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const open = (roles: AnyRole[], path = PEOPLE, load: any = page.load): Promise<any> =>
	load({ url: url(path), locals: locals(roles), depends: () => {}, params: {} });
const act = (
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	actions: any,
	name: string,
	roles: AnyRole[],
	o: Record<string, string> = {}
) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(o)) body.set(k, v);
	const request = new Request(url('/my/team/people'), { method: 'POST', body });
	return actions[name]({ request, locals: locals(roles), url: url('/my/team/people') });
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

beforeEach(async () => {
	env.DB = memoryD1();
	await seedRota(env.DB);
});

describe('what each kind of person is given', () => {
	it('a plain member, a worship lead and church staff get the directory and no leaders view', async () => {
		for (const roles of [member, worshipLead]) {
			const d = await open(roles);
			expect(d.directory).toBe(true);
			expect('roster' in d, 'roster').toBe(false);
			expect('creative' in d, 'creative').toBe(false);
			// Whoever is not on the schedule is never sent to somebody who does not read that list.
			expect(d.people.some((p: { off?: true }) => p.off)).toBe(false);
		}
		// Church staff and an editor have no directory and no leaders view: the old refusal.
		for (const roles of [staff, editor]) expect(await outcome(() => open(roles))).toBe(403);
	});

	it('an AV lead has the Roster and not the Creative rota', async () => {
		const d = await open(avLead);
		expect('roster' in d).toBe(true);
		expect('creative' in d).toBe(false);
		expect(d.people.some((p: { off?: true }) => p.off)).toBe(true);
		const roster = await d.roster;
		expect(roster.people.length).toBeGreaterThan(0);
		expect(roster.canEdit).toBe(true);
		expect(d.peopleLink).toBe(true);
	});

	it('a Creative lead has the Creative rota and not the Roster', async () => {
		const d = await open(creativeLead);
		expect('creative' in d).toBe(true);
		expect('roster' in d).toBe(false);
		const c = await d.creative;
		expect(c.canRoster).toBe(true);
		expect(c.canEdit).toBe(true);
		expect(Array.isArray(c.people)).toBe(true);
	});

	it('an admin has both, writing both', async () => {
		const d = await open(admin);
		expect((await d.roster).canEdit).toBe(true);
		expect((await d.creative).canEdit).toBe(true);
	});

	it('the pastor reads both and writes neither (the hook refuses the writes)', async () => {
		const d = await open(pastor);
		const roster = await d.roster;
		const creative = await d.creative;
		expect(roster.people.length).toBeGreaterThan(0);
		expect(roster.canEdit).toBe(false);
		expect(creative.canEdit).toBe(false);
		expect(creative.canRoster).toBe(false);
	});

	it('an enquiry prefill reaches only someone who may add people and read enquiries', async () => {
		await env.DB.prepare(
			`INSERT INTO enquiries (created_at, name, contact, job, jobs, ip_hash) VALUES (?, 'Sound Sam', 'sam@example.org', 'sound', ?, 'h')`
		)
			.bind(new Date().toISOString(), JSON.stringify(['sound']))
			.run();
		const asked = `${PEOPLE}&from=1`;
		expect((await (await open(avLead, asked)).roster).prefill).toMatchObject({
			name: 'Sound Sam',
			jobKeys: ['sound'],
			creative: false
		});
		expect((await (await open(pastor, asked)).roster).prefill).toBeNull();
		expect((await (await open(avLead, PEOPLE)).roster).prefill).toBeNull();
	});
});

describe('every action re-checks its own capability', () => {
	const avActions = ['rosterPerson', 'rosterAdd'];
	const creativeActions = [
		'creativeSeen',
		'creativeRota',
		'creativeContact',
		'creativeWishes',
		'creativeMark',
		'creativeSignOff'
	];

	it('refuses a plain member, a worship lead and church staff on every one', async () => {
		for (const roles of [member, worshipLead, staff]) {
			for (const name of [...avActions, ...creativeActions]) {
				const o = await outcome(() => act(page.actions, name, roles));
				expect(o, name).toSatisfy(
					(v: unknown) => v === 403 || v === 404 || (typeof v === 'string' && v.startsWith('303'))
				);
			}
		}
	});

	it('refuses the pastor every write; "Seen" asks only the read capability, as it did, and the hook refuses its write', async () => {
		for (const name of [...avActions, ...creativeActions.filter((n) => n !== 'creativeSeen')]) {
			const o = await outcome(() => act(page.actions, name, pastor));
			expect(o, name).toSatisfy((v: unknown) => v === 403 || v === 404);
		}
	});

	it('a Creative lead is refused the Roster writes, an AV lead the Creative ones', async () => {
		for (const name of avActions)
			expect(await outcome(() => act(page.actions, name, creativeLead)), name).toBe(403);
		for (const name of creativeActions)
			expect(await outcome(() => act(page.actions, name, avLead)), name).toBe(404);
	});

	it('the right lead gets past the guard (a bad form is the action own answer)', async () => {
		const r = await outcome(() => act(page.actions, 'rosterAdd', avLead, { name: '' }));
		expect(r).not.toBe(403);
		expect(r).not.toBe(404);
		const c = await outcome(() => act(page.actions, 'creativeContact', creativeLead, { full: '' }));
		expect(c).toBe(400);
		const s = await outcome(() => act(page.actions, 'creativeSeen', creativeLead, { id: 'x' }));
		expect(s).toBe(400);
	});

	it('the old routes still hold their old action names and refuse alike', async () => {
		expect(Object.keys(oldRoster.actions).sort()).toEqual(['add', 'person']);
		expect(Object.keys(oldCreative.actions).sort()).toEqual([
			'answerSeen',
			'contact',
			'mark',
			'rota',
			'signOff',
			'wishes'
		]);
		for (const name of Object.keys(oldRoster.actions))
			expect(await outcome(() => act(oldRoster.actions, name, member)), name).toBe(403);
		for (const name of Object.keys(oldCreative.actions)) {
			expect(await outcome(() => act(oldCreative.actions, name, member)), name).toBe(404);
			expect(await outcome(() => act(oldCreative.actions, name, avLead)), name).toBe(404);
		}
	});

	it('no action name on the page meets another', () => {
		const names = Object.keys(page.actions);
		expect(new Set(names).size).toBe(names.length);
		for (const n of [
			...avActions,
			...creativeActions,
			'teamAdd',
			'teamRemove',
			'eachService',
			'hide'
		])
			expect(names).toContain(n);
	});
});

describe('the old addresses', () => {
	it('forward with the query kept, after the same guard', async () => {
		const to = (path: string, roles: AnyRole[], load: unknown) =>
			outcome(() => open(roles, path, load));
		expect(await to('/admin/people?add=1', avLead, oldRoster.load)).toBe(
			'308 /my/team/people?team=av&view=roster&add=1'
		);
		expect(await to('/admin/people?from=7', admin, oldRoster.load)).toBe(
			'308 /my/team/people?team=av&view=roster&from=7'
		);
		expect(await to('/admin/people?add=1', pastor, oldRoster.load)).toBe(
			'308 /my/team/people?team=av&view=roster&add=1'
		);
		expect(await to('/admin/people', member, oldRoster.load)).toBe(403);
		expect(await to('/admin/creative/people?add=1', creativeLead, oldCreative.load)).toBe(
			'308 /my/team/people?team=creative&view=roster&add=1'
		);
		expect(await to('/admin/creative/people', admin, oldCreative.load)).toBe(
			'308 /my/team/people?team=creative&view=roster'
		);
		expect(await to('/admin/creative/people', pastor, oldCreative.load)).toBe(
			'308 /my/team/people?team=creative&view=roster'
		);
		expect(await to('/admin/creative/people', avLead, oldCreative.load)).toBe(404);
		expect(await to('/admin/creative/people', member, oldCreative.load)).toBe(404);
	});

	it('the address functions replace team and view and drop action keys', () => {
		expect(rosterForward(url('/admin/people?team=creative&view=x&q=a&/person='))).toBe(
			'/my/team/people?team=av&view=roster&q=a'
		);
		expect(creativeRosterForward(url('/admin/creative/people?/rota='))).toBe(
			'/my/team/people?team=creative&view=roster'
		);
	});
});
