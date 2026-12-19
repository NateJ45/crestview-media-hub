// The leaders' part of Gear, on /my/gear and /my/gear/faults (step 11: they were /admin/gear and
// /admin/faults). Each kind of person opens the real load over the real migrations: the leader
// field (private notes, the archived list, ports, guides, the library) is left out of the data for
// everyone but a gear leader, the Faults tab is faults.manage only, every action refuses whoever
// lacks its capability, a Creative-only reader keeps the photo and video kit, and each old address
// forwards with its query and still holds its actions for a tab left open on the old build.
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { faultsForward, gearForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createGear, listGearPrivate } from './gear';
import { reportFault } from './faults';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const gearPage = await import('../../routes/(team)/my/gear/+page.server.js');
const faultsPage = await import('../../routes/(team)/my/gear/faults/+page.server.js');
const oldGear = await import('../../routes/(admin)/admin/gear/+page.server.js');
const oldFaults = await import('../../routes/(admin)/admin/faults/+page.server.js');

const avLead = rolesOf('coordinator');
const admin = rolesOf('admin');
const member = rolesOf('volunteer', [], ['av:member']);
const creativeOnly = rolesOf('volunteer', [], ['creative:member']);
const creativeLead = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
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
const open = (roles: AnyRole[], path: string, load: any): Promise<any> =>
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
	const request = new Request(url('/my/gear'), { method: 'POST', body });
	return actions[name]({ request, locals: locals(roles), url: url('/my/gear') });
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

const NOTE = 'Private note for leaders only.';
let sound = '';
let camera = '';
beforeEach(async () => {
	env.DB = memoryD1();
	const add = async (name: string, kind: string, job: string) => {
		const r = await createGear(env.DB, 'Sam', {
			name,
			kind,
			job,
			room: 'Room A',
			purpose: 'For readers.',
			guides: [],
			state: 'working',
			notes: NOTE
		});
		if (!r.ok) throw new Error('not added');
		return r.id;
	};
	sound = await add('Handheld mic 1', 'mic', 'sound');
	camera = await add('Camera body 1', 'camera', 'photo');
	await reportFault(env.DB, 'Pat', { gearId: sound, what: 'It crackles', stopping: 'no' }, {});
});

describe('what each kind of person is given on /my/gear', () => {
	it('a gear leader and an admin get the leader field; nobody else does, and no notes leak', async () => {
		for (const roles of [avLead, admin]) {
			const d = await open(roles, '/my/gear', gearPage.load);
			expect(d.canManage).toBe(true);
			expect(d.canFaults).toBe(true);
			expect(d.leader).toBeTruthy();
			expect(d.leader.notes[sound]).toBe(NOTE);
			expect(d.leader.archived).toEqual([]);
			expect(Array.isArray(d.leader.guides)).toBe(true);
			expect(Array.isArray(d.leader.library)).toBe(true);
		}
		for (const roles of [member, pastor]) {
			const d = await open(roles, '/my/gear', gearPage.load);
			expect(d.leader, 'leader').toBeUndefined();
			expect(d.canManage).toBe(false);
			expect(d.canFaults).toBe(false);
			expect(d.items).toHaveLength(2);
			expect(JSON.stringify(d), 'notes').not.toContain(NOTE);
		}
	});

	it('the team list a leader sees is the same list the team sees', async () => {
		const lead = await open(avLead, '/my/gear', gearPage.load);
		const team = await open(member, '/my/gear', gearPage.load);
		expect(lead.items).toEqual(team.items);
		expect(lead.faults).toEqual(team.faults);
	});

	it('a Creative-only reader keeps the photo and video kit and gets nothing of the leaders', async () => {
		for (const roles of [creativeOnly, creativeLead]) {
			const d = await open(roles, '/my/gear', gearPage.load);
			expect(d.av).toBe(false);
			expect(d.items.map((i: { id: string }) => i.id)).toEqual([camera]);
			expect(d.leader).toBeUndefined();
			expect(d.canFaults).toBe(false);
			expect(JSON.stringify(d)).not.toContain(NOTE);
		}
	});

	it('a worship lead and church staff are refused, as before', async () => {
		for (const roles of [worshipLead, staff])
			expect(await outcome(() => open(roles, '/my/gear', gearPage.load))).toBe(403);
	});
});

describe('the actions each refuse a person without gear.manage', () => {
	const refused = [member, pastor, creativeLead, worshipLead, staff];
	it('on the new page and on the old address', async () => {
		for (const actions of [gearPage.actions, oldGear.actions]) {
			for (const name of ['save', 'archive', 'unarchive'] as const) {
				for (const roles of refused)
					expect(
						await outcome(() => act(actions, name, roles, { id: sound, name: 'X', kind: 'mic' })),
						name
					).toBe(403);
			}
		}
	});

	it('a gear leader and an admin add, change, archive and bring back', async () => {
		for (const roles of [avLead, admin]) {
			const added = (await act(gearPage.actions, 'save', roles, {
				name: 'Wireless pack 1',
				kind: 'mic',
				job: 'sound',
				room: 'Room B',
				purpose: 'Worn by readers.',
				state: 'working'
			})) as { message?: string };
			expect(added.message).toBe('Added Wireless pack 1.');
		}
		const all = await listGearPrivate(env.DB);
		const made = all.filter((i) => i.name === 'Wireless pack 1');
		expect(made).toHaveLength(2);
		const id = made[0].id;
		const changed = (await act(gearPage.actions, 'save', avLead, {
			id,
			name: 'Wireless pack 1',
			kind: 'mic',
			job: 'sound',
			room: 'Room C',
			purpose: 'Worn by readers.',
			state: 'watch'
		})) as { message?: string };
		expect(changed.message).toBe('Saved Wireless pack 1.');
		await act(gearPage.actions, 'archive', avLead, { id });
		const d = await open(avLead, '/my/gear', gearPage.load);
		expect(d.items.find((i: { id: string }) => i.id === id)).toBeUndefined();
		expect(d.leader.archived.map((i: { id: string }) => i.id)).toEqual([id]);
		expect(d.leader.notes[id]).toBeUndefined();
		// The old address still answers an archive, and the item comes back from either.
		await act(oldGear.actions, 'unarchive', admin, { id });
		const back = await open(avLead, '/my/gear', gearPage.load);
		expect(back.items.find((i: { id: string }) => i.id === id)).toBeTruthy();
	});

	it('saving with a missing item says so', async () => {
		const r = await act(gearPage.actions, 'archive', avLead, { id: 'zzzzzz' });
		expect((r as { status: number }).status).toBe(404);
	});
});

describe('the Faults tab', () => {
	it('opens for a gear leader and an admin only, and refuses everyone else, as /admin/faults did', async () => {
		for (const roles of [avLead, admin]) {
			const d = await open(roles, '/my/gear/faults?item=' + sound, faultsPage.load);
			expect(d.faults).toHaveLength(1);
			expect(d.item).toBe(sound);
			expect(d.gearStates[sound]).toBe('working');
		}
		for (const roles of [member, pastor, creativeLead, worshipLead, staff])
			expect(await outcome(() => open(roles, '/my/gear/faults', faultsPage.load))).toBe(403);
	});

	it('every fault action refuses a person without faults.manage, on both addresses', async () => {
		for (const actions of [faultsPage.actions, oldFaults.actions])
			for (const name of ['state', 'watch', 'archive', 'unarchive'] as const)
				for (const roles of [member, pastor, creativeLead, worshipLead, staff])
					expect(
						await outcome(() => act(actions, name, roles, { id: '1', gear: sound })),
						name
					).toBe(403);
	});

	it('a leader marks the item Watch it and archives the report', async () => {
		const d = await open(avLead, '/my/gear/faults', faultsPage.load);
		const id = String(d.faults[0].id);
		const w = (await act(faultsPage.actions, 'watch', avLead, { gear: sound })) as {
			message?: string;
		};
		expect(w.message).toContain('Watch it');
		const a = (await act(oldFaults.actions, 'archive', admin, { id })) as { message?: string };
		expect(a.message).toBe('Archived.');
		const after = await open(avLead, '/my/gear/faults', faultsPage.load);
		expect(after.archived).toHaveLength(1);
		expect(after.gearStates[sound]).toBe('watch');
	});
});

describe('the old addresses', () => {
	it('forward with the query kept and the action keys dropped', () => {
		expect(gearForward(url('/admin/gear'))).toBe('/my/gear');
		expect(gearForward(url('/admin/gear?q=mic&/save'))).toBe('/my/gear?q=mic');
		expect(faultsForward(url('/admin/faults'))).toBe('/my/gear/faults');
		expect(faultsForward(url('/admin/faults?item=abc234'))).toBe('/my/gear/faults?item=abc234');
	});

	it('answer 308 to a leader, and refuse everyone else first', async () => {
		expect(await outcome(() => open(avLead, '/admin/gear?x=1', oldGear.load))).toBe(
			'308 /my/gear?x=1'
		);
		expect(await outcome(() => open(admin, '/admin/faults?item=abc234', oldFaults.load))).toBe(
			'308 /my/gear/faults?item=abc234'
		);
		for (const roles of [member, pastor, creativeLead, staff]) {
			expect(await outcome(() => open(roles, '/admin/gear', oldGear.load))).toBe(403);
			expect(await outcome(() => open(roles, '/admin/faults', oldFaults.load))).toBe(403);
		}
	});
});
