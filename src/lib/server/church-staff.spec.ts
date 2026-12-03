// Church staff over the real migrations: only coordinators and admins edit, Save keeps a draft,
// Publish goes live, archive hides the list, and the team directory reads the published list
// only (never for a worship-only reader). Placeholder names and example.com addresses only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getStaffDoc, readStaff } from './church-staff';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/(admin)/admin/content/staff/+page.server.js');
const team = await import('../../routes/(team)/my/team/+page.server.js');

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const COORD: AnyRole[] = ['volunteer', 'coordinator'];
const url = new URL('https://hub.example/admin/content/staff');
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return f;
};
type ActionName = 'save' | 'publish' | 'restore' | 'archive' | 'unarchive';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const act = (name: ActionName, roles: AnyRole[], f = new FormData()): Promise<any> =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(route.actions as any)[name]({
		request: { formData: async () => f },
		locals: locals(roles),
		url,
		params: {}
	});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (roles: AnyRole[]): Promise<any> =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(route.load as any)({ locals: locals(roles), url, params: {} });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const directory = (roles: AnyRole[]): Promise<any> =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(team.load as any)({
		locals: locals(roles),
		url: new URL('https://hub.example/my/team'),
		params: {},
		depends: () => {}
	});

const list = (name: string, email = 'office@example.com') =>
	JSON.stringify([{ id: 's1', name, title: 'Office manager', email }]);

beforeEach(() => {
	env.DB = memoryD1();
});

describe('church staff editor', () => {
	it('is open to a coordinator and an admin, closed to an editor, a volunteer and a worship leader', async () => {
		for (const roles of [
			['volunteer'],
			['volunteer', 'editor'],
			['guest', 'worshipLead']
		] as AnyRole[][])
			await expect(load(roles)).rejects.toSatisfy((e) => isHttpError(e) && e.status === 403);
		expect((await load(COORD)).items).toEqual([]);
		expect((await load(['volunteer', 'admin'])).doc).toBeNull();
	});

	it('refuses every action for a role without the capability', async () => {
		for (const name of ['save', 'publish', 'restore', 'archive', 'unarchive'] as const)
			await expect(
				act(name, ['volunteer', 'editor'], form({ items: list('Sam Example'), note: 'x' }))
			).rejects.toSatisfy((e) => isHttpError(e) && e.status === 403);
	});

	it('Save keeps a draft the directory does not show; Publish makes it live', async () => {
		const r = await act('save', COORD, form({ items: list('Sam Example'), note: 'Added Sam' }));
		expect(r.message).toMatch(/Saved/);
		expect(await readStaff(env.DB)).toEqual([]);
		expect((await directory(['volunteer'])).staff).toEqual([]);

		await act('publish', COORD, form({ items: list('Sam Example'), note: 'Live' }));
		expect((await directory(['volunteer'])).staff).toEqual([
			{ id: 's1', name: 'Sam Example', title: 'Office manager', email: 'office@example.com' }
		]);

		// A later draft does not leak into the directory before it is published.
		await act('save', COORD, form({ items: list('Jordan Example'), note: 'Draft' }));
		expect((await readStaff(env.DB)).map((s) => s.name)).toEqual(['Sam Example']);
	});

	it('refuses a bad email beside the field, and a missing note', async () => {
		const bad = await act('save', COORD, form({ items: list('Sam Example', 'nope'), note: 'x' }));
		expect(bad.status).toBe(400);
		expect(bad.data.problems.s1.email).toMatch(/email/);
		const noNote = await act('save', COORD, form({ items: list('Sam Example'), note: ' ' }));
		expect(noNote.data.noteProblem).toBe(true);
		expect(await getStaffDoc(env.DB)).toBeNull();
	});

	it('archive hides the list and keeps the document; unarchive brings it back', async () => {
		await act('publish', COORD, form({ items: list('Sam Example'), note: 'Live' }));
		await act('archive', COORD);
		expect(await readStaff(env.DB)).toEqual([]);
		expect((await getStaffDoc(env.DB))?.status).toBe('archived');
		await act('unarchive', COORD);
		expect((await readStaff(env.DB)).map((s) => s.name)).toEqual(['Sam Example']);
	});

	it('the directory is closed to a worship-only reader', async () => {
		await expect(directory(['guest', 'worship'])).rejects.toSatisfy(
			(e) => isHttpError(e) && (e.status === 403 || e.status === 404)
		);
	});

	it('the reader never throws: a database error reads no staff', async () => {
		const broken = {
			prepare: () => ({ bind: () => ({ first: () => Promise.reject(new Error('down')) }) })
		};
		expect(await readStaff(broken as never)).toEqual([]);
	});
});
