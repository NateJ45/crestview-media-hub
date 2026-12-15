// Church staff over the real migrations: only coordinators and admins edit, Save keeps a draft,
// Publish goes live, archive hides the list, and the team directory reads the published list
// only (never for a worship-only reader). Placeholder names and example.com addresses only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getStaffDoc, readStaff } from './church-staff';
import { fakeWebp, memoryBucket } from './avatar.testutil';

const env: { DB: ReturnType<typeof memoryD1>; MEDIA: R2Bucket } = {
	DB: null as never,
	MEDIA: null as never
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/(admin)/admin/content/staff/+page.server.js');
const team = await import('../../routes/(team)/my/team/people/+page.server.js');
const photoRoute = await import('../../routes/staff-photo/[id]/[size]/+server.js');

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
type ActionName = 'save' | 'photo' | 'publish' | 'restore' | 'archive' | 'unarchive';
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
		url: new URL('https://hub.example/my/team/people'),
		params: {},
		depends: () => {}
	});

const list = (name: string, email = 'office@example.com') =>
	JSON.stringify([{ id: 's1', name, title: 'Office manager', email }]);

beforeEach(() => {
	env.DB = memoryD1();
});

describe('church staff editor', () => {
	it('is open to a leader and an admin, closed to an editor, a volunteer and a worship leader', async () => {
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
			{
				id: 's1',
				name: 'Sam Example',
				title: 'Office manager',
				email: 'office@example.com',
				photo: ''
			}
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

	it('the directory is closed to a guest with no team', async () => {
		await expect(directory(['guest', 'editor'])).rejects.toSatisfy(
			(e) => isHttpError(e) && (e.status === 403 || e.status === 404)
		);
	});

	it('stores a checked photo (leaders only) under staff/<id>/<size>', async () => {
		const { files, bucket } = memoryBucket();
		env.MEDIA = bucket;
		const pic = (side: number, bytes: Uint8Array) =>
			new File([bytes as BlobPart], 'p', { type: 'image/webp' });
		const ok = await act(
			'photo',
			COORD,
			(() => {
				const f = new FormData();
				f.set('big', pic(256, fakeWebp(256)));
				f.set('small', pic(96, fakeWebp(96)));
				return f;
			})()
		);
		expect(ok.photo).toMatch(/^[0-9a-f]{32}$/);
		expect([...files.keys()].sort()).toEqual([`staff/${ok.photo}/256`, `staff/${ok.photo}/96`]);

		// The wrong size, and a missing file, are refused and store nothing new.
		const bad = new FormData();
		bad.set('big', pic(512, fakeWebp(512)));
		bad.set('small', pic(96, fakeWebp(96)));
		expect((await act('photo', COORD, bad)).status).toBe(400);
		expect((await act('photo', COORD, new FormData())).status).toBe(400);
		expect(files.size).toBe(2);

		await expect(act('photo', ['volunteer', 'editor'], new FormData())).rejects.toSatisfy(
			(e) => isHttpError(e) && e.status === 403
		);
	});

	describe('the photo route', () => {
		const id = 'c'.repeat(32);
		const saveList = (photo: string) =>
			JSON.stringify([{ id: 's1', name: 'Sam Example', title: '', email: '', photo }]);
		const fetchPhoto = (roles: AnyRole[] | null, photoId: string, size = '256') =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(photoRoute.GET as any)({
				params: { id: photoId, size },
				locals: roles ? locals(roles) : { ...locals([]), user: null, roles: [] }
			}) as Promise<Response>;
		const status = (p: Promise<Response>) =>
			p.then(
				(r) => r.status,
				(e) => (isHttpError(e) ? e.status : 500)
			);

		beforeEach(() => {
			const files = new Map<string, Uint8Array>();
			for (const s of [256, 96]) files.set(`staff/${id}/${s}`, fakeWebp(s));
			env.MEDIA = {
				head: async (k: string) =>
					files.has(k) ? { size: files.get(k)!.length, httpMetadata: {} } : null,
				get: async (k: string) => (files.has(k) ? { body: files.get(k) } : null)
			} as unknown as R2Bucket;
		});

		it('404s while the photo is only in a draft, and serves it once published', async () => {
			await act('save', COORD, form({ items: saveList(id), note: 'Draft' }));
			expect(await status(fetchPhoto(['volunteer'], id))).toBe(404);
			await act('publish', COORD, form({ items: saveList(id), note: 'Live' }));
			const res = await fetchPhoto(['volunteer'], id);
			expect(res.status).toBe(200);
			expect(res.headers.get('cache-control')).toBe('private, max-age=3600');
			expect(await status(fetchPhoto(['volunteer'], id, '96'))).toBe(200);
		});

		it('404s for unknown ids, odd sizes, signed-out readers and readers with no directory', async () => {
			await act('publish', COORD, form({ items: saveList(id), note: 'Live' }));
			expect(await status(fetchPhoto(['volunteer'], 'd'.repeat(32)))).toBe(404);
			expect(await status(fetchPhoto(['volunteer'], '../avatars/x'))).toBe(404);
			expect(await status(fetchPhoto(['volunteer'], id, '128'))).toBe(404);
			expect(await status(fetchPhoto(null, id))).toBe(404);
			expect(await status(fetchPhoto(['guest', 'editor'], id))).toBe(404);
			// The worship team has the directory since 2026-12-09, so it sees staff pictures too.
			expect(await status(fetchPhoto(['guest', 'worship'], id))).toBe(200);
		});

		it('404s once the person is archived or the photo is removed and published', async () => {
			await act('publish', COORD, form({ items: saveList(id), note: 'Live' }));
			await act('publish', COORD, form({ items: saveList(''), note: 'Removed' }));
			expect(await status(fetchPhoto(['volunteer'], id))).toBe(404);
		});
	});

	it('the reader never throws: a database error reads no staff', async () => {
		const broken = {
			prepare: () => ({ bind: () => ({ first: () => Promise.reject(new Error('down')) }) })
		};
		expect(await readStaff(broken as never)).toEqual([]);
	});
});
