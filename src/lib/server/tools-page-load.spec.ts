// The load of Tools and settings over the real migrations: the counts are the right ones, a person
// only gets the numbers for places they may open, and the old Team address is forwarded. Placeholder
// names only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { addEnquiry } from './enquiries';
import { reportFault, setFaultState } from './faults';
import { createShoot } from './shoots';
import { createTodo, setDone } from './todos';
import { addGear } from './search/seed.testutil';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/(team)/my/tools/+page.server.js');
const old = await import('../../routes/(team)/my/team/+server.js');

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (roles: AnyRole[], search = ''): Promise<any> =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(route.load as any)({
		locals: locals(roles),
		url: new URL(`https://hub.example/my/tools${search}`),
		params: {},
		parent: async () => ({ chatOn: true, youthOn: false, bandOn: true })
	});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rowsOf = (data: any, team: string) =>
	Object.fromEntries(
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		data.views.find((v: any) => v.team === team).rows.map((r: any) => [r.id, r])
	);

beforeEach(async () => {
	env.DB = memoryD1();
	await upsertSnapshot(env.DB, structuredClone(fixture) as Snapshot);
	await addGear(env.DB, 'cam2', 'Camera 2', 'The side camera');
});

describe('Tools page load', () => {
	it('counts open faults, open to-dos and coming shoots', async () => {
		const open = await reportFault(env.DB, 'Sam', {
			gearId: 'cam2',
			what: 'No picture',
			stopping: 'yes',
			service: ''
		});
		const fixed = await reportFault(env.DB, 'Sam', {
			gearId: 'cam2',
			what: 'Hum on the desk',
			stopping: 'no',
			service: ''
		});
		if (!open.ok || !fixed.ok) throw new Error('report refused');
		await setFaultState(env.DB, 'Pat', fixed.id, 'fixed');
		await createTodo(
			env.DB,
			{ title: 'Relabel the rack', note: '', kind: 'gear', due: '' },
			null,
			'Pat'
		);
		const done = await createTodo(
			env.DB,
			{ title: 'Tidy cables', note: '', kind: 'gear', due: '' },
			null,
			'Pat'
		);
		if (!done.ok) throw new Error('todo refused');
		await setDone(env.DB, done.todo.id, 'Pat', true, true);
		const rows = rowsOf(await load(['volunteer', 'admin']), 'av');
		expect(rows.gear.value).toBe('1 open fault');
		expect(rows.todos.value).toBe('1 open');

		await createShoot(
			env.DB,
			{
				title: 'Advent concert',
				date: '2099-12-06',
				start: '16:30',
				endTime: '18:00',
				place: 'Sanctuary',
				kind: 'both',
				needs: 2,
				brief: '',
				albumUrl: ''
			},
			'Jordan'
		);
		const creative = rowsOf(await load(['volunteer', 'admin']), 'creative');
		expect(creative.shoots.value).toBe('1 shoot coming up');
	});

	it('counts new enquiries and learners for a leader only', async () => {
		await addEnquiry(env.DB, { name: 'Sam', contact: 'sam@example.com', job: 'sound' }, 'h1');
		const leader = await load(['volunteer', 'admin']);
		const lead = leader.views.find((v: { team: string }) => v.team === 'av').lead;
		expect(lead.find((r: { id: string }) => r.id === 'people').value).toBe('1 new enquiry');
		const plain = await load(['volunteer', 'av:member']);
		expect(plain.views[0].lead).toBeNull();
	});

	it('sends no number for a place the person may not open', async () => {
		await reportFault(env.DB, 'Sam', {
			gearId: 'cam2',
			what: 'No picture',
			stopping: 'yes',
			service: ''
		});
		const data = await load(['volunteer', 'creative:member']);
		expect(Object.keys(rowsOf(data, 'creative'))).not.toContain('gear');
		expect(JSON.stringify(data)).not.toContain('open fault');
	});

	it('the old Team address forwards: a person to People, everything else here', () => {
		const go = (search: string) => {
			try {
				old.GET({ url: new URL(`https://hub.example/my/team${search}`) } as never);
			} catch (e) {
				return e as { status: number; location: string };
			}
		};
		expect(go('?who=Pat')).toMatchObject({ status: 307, location: '/my/team/people?who=Pat' });
		expect(go('')).toMatchObject({ status: 307, location: '/my/tools' });
		expect(go('?team=creative')).toMatchObject({
			status: 307,
			location: '/my/tools?team=creative'
		});
	});
});
