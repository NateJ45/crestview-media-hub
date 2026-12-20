// Step 11, worship files, prep and clips: the leader pages moved onto the page they are about.
// Over the real migrations (node:sqlite): the old addresses forward with their query, each person
// gets the leader data they got on the old page, and every action refuses someone without its
// capability. Placeholder names and files only.
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { servicePath } from '#lib/service-page.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { servicesInRange } from './db';
import { saveNeed } from './prep';
import { seedRota } from './rota-seed.testutil';
import { filesPart } from './service-page/files';
import type { ServiceDay } from './service-page/context';
import { getWorshipDoc, uploadWorshipDoc } from './worship-docs';

const env: { DB: ReturnType<typeof memoryD1>; MEDIA: R2Bucket } = {
	DB: null as never,
	MEDIA: null as never
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const store = new Map<string, Uint8Array>();
env.MEDIA = {
	async put(key: string, bytes: Uint8Array) {
		store.set(key, bytes);
		return {};
	},
	async get(key: string) {
		const v = store.get(key);
		return v ? { arrayBuffer: async () => v.slice().buffer, body: v } : null;
	},
	async delete(key: string) {
		store.delete(key);
	}
} as unknown as R2Bucket;

const worshipRoute = await import('../../routes/(admin)/admin/worship/+page.server.js');
const prepRoute = await import('../../routes/(admin)/admin/prep/+page.server.js');
const switchesRoute = await import('../../routes/(admin)/admin/switches/+page.server.js');
const staffRoute = await import('../../routes/(admin)/admin/staff/+page.server.js');
const serviceRoute = await import('../../routes/(team)/my/schedule/[date]/+page.server.js');

const SUNDAY = '2026-12-06';
const OTHER = '2026-12-13';
const PDF = new TextEncoder().encode('%PDF-1.4 placeholder');

const locals = (roles: AnyRole[], rota = 'Lee Placeholder'): App.Locals => ({
	user: { id: 'u1', email: 'lee@example.com', name: rota },
	rota,
	role: roles[0] as App.Locals['role'],
	roles,
	shared: false,
	onRota: roles[0] === 'volunteer'
});
const at = (path: string) => new URL(`https://hub.example${path}`);
const post = (fields: Record<string, string> = {}, path = '/') => {
	const f = new FormData();
	for (const [k, v] of Object.entries(fields)) f.set(k, v);
	return new Request(`https://hub.example${path}`, { method: 'POST', body: f });
};
const ev = (o: Record<string, unknown>) => o as never;

/** What a call answers: the redirect's status and address, an error's status, or its data. */
async function outcome(run: () => unknown): Promise<unknown> {
	try {
		return await run();
	} catch (e) {
		if (isRedirect(e)) return `${e.status} ${e.location}`;
		if (isHttpError(e)) return e.status;
		throw e;
	}
}

const COORDINATOR: AnyRole[] = ['volunteer', 'coordinator'];
const ADMIN: AnyRole[] = ['volunteer', 'admin'];
const WORSHIP_LEAD: AnyRole[] = ['guest', 'worship:lead'];
const STAFF: AnyRole[] = ['guest', 'viewer'];
const PASTOR: AnyRole[] = ['guest', 'pastor'];
const EDITOR: AnyRole[] = ['guest', 'editor'];
const MEMBER: AnyRole[] = ['volunteer'];

async function ready() {
	env.DB = memoryD1();
	store.clear();
	await seedRota(env.DB, structuredClone(fixture) as Snapshot);
	const r = await uploadWorshipDoc(
		env.DB,
		env.MEDIA,
		{
			fileName: 'Placeholder-order.pdf',
			bytes: PDF,
			sunday: SUNDAY,
			service: 'Contemporary',
			kind: 'order'
		},
		'Pat'
	);
	if (!r.ok) throw new Error('upload failed');
	const id = (await env.DB.prepare(`SELECT id FROM worship_docs`).first<{ id: string }>())!.id;
	return id;
}

describe('/admin/worship forwards', () => {
	it('sends a manager to the service page Files, for the date or file the link names', async () => {
		const id = await ready();
		const load = (roles: AnyRole[], path: string) =>
			outcome(() => worshipRoute.load(ev({ locals: locals(roles), url: at(path) })));
		for (const roles of [COORDINATOR, ADMIN, WORSHIP_LEAD]) {
			expect(await load(roles, '/admin/worship')).toBe('308 /my/schedule/next?tab=files');
			expect(await load(roles, `/admin/worship?date=${OTHER}`)).toBe(
				`308 ${servicePath(OTHER, 'files')}`
			);
			expect(await load(roles, `/admin/worship?doc=${id}&x=1`)).toBe(
				`308 /my/schedule/${SUNDAY}?x=1&tab=files`
			);
			// A form action name in the address is never carried over.
			expect(await load(roles, '/admin/worship?/archive')).toBe('308 /my/schedule/next?tab=files');
		}
	});

	it('sends readers to Church overview, and an editor sees the list read only', async () => {
		await ready();
		const load = (roles: AnyRole[]) =>
			outcome(() => worshipRoute.load(ev({ locals: locals(roles), url: at('/admin/worship') })));
		expect(await load(STAFF)).toBe('308 /admin/staff#files');
		expect(await load(PASTOR)).toBe('308 /admin/staff#files');
		const seen = (await load(EDITOR)) as { files: { fileName: string }[] };
		expect(seen.files.map((f) => f.fileName)).toEqual(['Placeholder-order.pdf']);
	});

	it('keeps /admin/prep and its query on the date it names', async () => {
		await ready();
		const load = (roles: AnyRole[], path: string) =>
			outcome(() => prepRoute.load(ev({ locals: locals(roles), url: at(path) })));
		expect(await load(COORDINATOR, '/admin/prep')).toBe('308 /my/schedule/next?tab=files');
		expect(await load(COORDINATOR, `/admin/prep?sunday=${SUNDAY}`)).toBe(
			`308 ${servicePath(SUNDAY, 'files')}`
		);
		expect(await load(MEMBER, '/admin/prep')).toBe(403);
		expect(await load(PASTOR, '/admin/prep')).toBe(403);
	});
});

describe('the actions refuse a person without the capability', () => {
	const file = ['archive', 'unarchive', 'move', 'reread', 'checked', 'upload'];
	const newFile = ['fileArchive', 'fileUnarchive', 'fileMove', 'fileReread', 'fileChecked'];
	const prep = ['prepSave', 'prepStatus', 'prepArchive', 'prepRestore', 'prepUsual'];
	const run = (
		actions: Record<string, unknown>,
		name: string,
		roles: AnyRole[],
		id = 'x'
	): Promise<unknown> =>
		outcome(() =>
			(actions[name] as (e: unknown) => unknown)(
				ev({
					locals: locals(roles),
					url: at(`/x?id=${id}`),
					params: { date: SUNDAY },
					request: post({ id, sunday: SUNDAY })
				})
			)
		);

	it('worship files: worship.manage only, on the old address, Switches and the service page', async () => {
		await ready();
		for (const roles of [MEMBER, STAFF, PASTOR, EDITOR, ['guest', 'creative:lead'] as AnyRole[]]) {
			for (const n of file) expect(await run(worshipRoute.actions, n, roles), n).toBe(403);
			for (const n of newFile) {
				expect(await run(switchesRoute.actions, n, roles), n).toBe(403);
				expect(await run(serviceRoute.actions, n, roles), n).toBe(403);
			}
			expect(await run(serviceRoute.actions, 'addFile', roles)).toBe(403);
		}
		for (const roles of [COORDINATOR, ADMIN, WORSHIP_LEAD])
			expect(await run(serviceRoute.actions, 'fileArchive', roles, 'nope')).not.toBe(403);
	});

	it('the worship switches: worship.ai and worship.planning are admins only, read-again is worship.manage', async () => {
		await ready();
		for (const roles of [MEMBER, COORDINATOR, WORSHIP_LEAD, STAFF, PASTOR]) {
			for (const n of ['worshipAi', 'pco', 'pcoTypes'])
				expect(await run(switchesRoute.actions, n, roles), n).toBe(403);
			for (const n of ['ai', 'pco', 'pcoTypes'])
				expect(await run(worshipRoute.actions, n, roles), n).toBe(403);
		}
		for (const roles of [MEMBER, STAFF, PASTOR, EDITOR]) {
			expect(await run(switchesRoute.actions, 'rereadAll', roles)).toBe(403);
			expect(await run(worshipRoute.actions, 'rereadAll', roles)).toBe(403);
		}
		expect(typeof (await run(switchesRoute.actions, 'rereadAll', WORSHIP_LEAD))).not.toBe('number');
		expect(await run(switchesRoute.actions, 'worshipAi', ADMIN)).toMatchObject({
			done: 'The AI reader is switched off.'
		});
	});

	it('prep: prep.manage only, on the old address and the service page', async () => {
		await ready();
		for (const roles of [MEMBER, STAFF, PASTOR, WORSHIP_LEAD]) {
			for (const n of ['save', 'status', 'archive', 'restore', 'usual'])
				expect(await run(prepRoute.actions, n, roles), n).toBe(403);
			for (const n of prep) expect(await run(serviceRoute.actions, n, roles), n).toBe(403);
		}
	});
});

describe('the leader data a person gets', () => {
	const day = async (): Promise<ServiceDay> => ({
		date: SUNDAY,
		today: '2026-11-30',
		rows: await servicesInRange(env.DB, SUNDAY, SUNDAY),
		team: 'av'
	});
	const part = async (roles: AnyRole[]) =>
		filesPart(env.DB, { roles, rota: 'Lee', person: 'Lee', acting: false }, await day());

	it('gives a manager every file of the date, archived too, and nobody else', async () => {
		const id = await ready();
		await env.DB.prepare(`UPDATE worship_docs SET status = 'archived' WHERE id = ?`).bind(id).run();
		const m = (await part(COORDINATOR)).manage;
		expect(m?.files).toMatchObject([{ id, status: 'archived', sunday: SUNDAY }]);
		expect(m?.targets).toBeInstanceOf(Array);
		for (const roles of [MEMBER, PASTOR, STAFF, ['guest', 'creative:lead'] as AnyRole[]]) {
			const p = await part(roles);
			expect(p.manage, roles.join()).toBeNull();
			expect(JSON.stringify(p)).not.toContain(id);
		}
		// What readers saw before is unchanged: the active files, and none when it is archived.
		expect((await part(MEMBER)).docs?.latest ?? null).toBeNull();
	});

	it('gives the prep list only to prep.manage, with its edit form fields', async () => {
		await ready();
		const n = await saveNeed(
			env.DB,
			'',
			{ sunday: SUNDAY, what: 'Slides', from: 'Preacher' },
			'Pat'
		);
		if (!n.ok) throw new Error('need failed');
		const lead = await part(['guest', 'creative:lead']);
		expect(lead.prepEdit).toBe(true);
		expect(lead.prep).toMatchObject([
			{ what: 'Slides', dueAt: expect.stringContaining(SUNDAY.slice(0, 4)) }
		]);
		expect(lead.links).toEqual({ usualOrder: false, loop: true });
		for (const roles of [MEMBER, PASTOR, WORSHIP_LEAD]) {
			const p = await part(roles);
			expect(p.prep, roles.join()).toBeNull();
			expect(p.prepEdit).toBe(false);
			expect(p.prepServices).toEqual([]);
		}
	});

	it('Church overview: the files list for readers only, the clips for clips.approve', async () => {
		await ready();
		const load = (roles: AnyRole[]) =>
			staffRoute.load(
				ev({ locals: locals(roles), url: at('/admin/staff'), depends() {} })
			) as Promise<{
				worshipFiles: { fileName: string }[] | null;
				clips: unknown;
			}>;
		for (const roles of [STAFF, PASTOR]) {
			const d = await load(roles);
			expect(
				d.worshipFiles?.map((f) => f.fileName),
				roles.join()
			).toEqual(['Placeholder-order.pdf']);
			expect(d.clips).toEqual({ waiting: [], given: [] });
		}
		for (const roles of [COORDINATOR, ADMIN]) {
			const d = await load(roles);
			expect(d.worshipFiles).toBeNull();
		}
		expect(await outcome(() => load(MEMBER))).toBe(403);
	});

	it('Switches: a worship leader gets the worship rows and nothing else, the rest are refused', async () => {
		await ready();
		const load = (roles: AnyRole[]) =>
			outcome(() => switchesRoute.load(ev({ locals: locals(roles), url: at('/admin/switches') })));
		const lead = (await load(WORSHIP_LEAD)) as Record<string, unknown>;
		// Only the worship rows (and which parts of the page there are): nothing of the other switches.
		expect(Object.keys(lead).sort()).toEqual(['view', 'views', 'worship']);
		expect(lead).toMatchObject({ view: 'switches', views: ['switches'] });
		expect(lead.worship).toMatchObject({
			ai: null,
			pco: null,
			manage: { noService: expect.any(Array) }
		});
		for (const roles of [MEMBER, STAFF, PASTOR]) expect(await load(roles), roles.join()).toBe(403);
		// An editor opens the page now, and sees only Links and checks (switches-route.spec.ts).
		expect(await load(EDITOR)).toMatchObject({ view: 'links', views: ['links'] });
	});

	it('Switches lists a file on a date with no service for a manager to move', async () => {
		const id = await ready();
		await env.DB.prepare(`UPDATE worship_docs SET sunday = '2026-12-01' WHERE id = ?`)
			.bind(id)
			.run();
		const lead = (await switchesRoute.load(
			ev({ locals: locals(WORSHIP_LEAD), url: at('/admin/switches') })
		)) as { worship: { manage: { noService: { id: string }[] } } };
		expect(lead.worship.manage.noService.map((f) => f.id)).toEqual([id]);
		// And moving it back works through the Switches action.
		const moved = await switchesRoute.actions.fileMove(
			ev({
				locals: locals(WORSHIP_LEAD),
				url: at('/admin/switches'),
				request: post({ id, sunday: SUNDAY, service: 'Contemporary', kind: 'order' })
			})
		);
		expect(moved).toMatchObject({ done: 'Moved.' });
		expect((await getWorshipDoc(env.DB, id))?.sunday).toBe(SUNDAY);
	});
});

describe('the worship file actions on the service page', () => {
	it('archive, bring back and "Looks right" change the file by its id', async () => {
		const id = await ready();
		const call = (name: string) =>
			(serviceRoute.actions[name] as (e: unknown) => Promise<unknown>)(
				ev({
					locals: locals(COORDINATOR),
					url: at(`/my/schedule/${SUNDAY}`),
					params: { date: SUNDAY },
					request: post({ id })
				})
			);
		expect(await call('fileArchive')).toMatchObject({ done: expect.stringContaining('Archived') });
		expect((await getWorshipDoc(env.DB, id))?.status).toBe('archived');
		expect(await call('fileUnarchive')).toMatchObject({ done: 'Back on the service page.' });
		expect((await getWorshipDoc(env.DB, id))?.status).toBe('active');
		expect(await call('fileChecked')).toMatchObject({ done: expect.stringContaining('looked at') });
		expect((await getWorshipDoc(env.DB, id))?.checkedBy).toBe('Lee Placeholder');
	});

	it('a prep need is added, moved to In and removed from the service page', async () => {
		await ready();
		const call = (name: string, path: string, fields: Record<string, string>) =>
			(serviceRoute.actions[name] as (e: unknown) => Promise<unknown>)(
				ev({
					locals: locals(COORDINATOR),
					url: at(path),
					params: { date: SUNDAY },
					request: post(fields)
				})
			);
		const saved = (await call('prepSave', '/x', {
			sunday: SUNDAY,
			what: 'Placeholder slides',
			from: 'Preacher',
			dueAt: `${SUNDAY}T17:00`
		})) as { saved: string };
		expect(saved.saved).toBeTruthy();
		expect(await call('prepStatus', `/x?id=${saved.saved}&to=in`, {})).toEqual({ changed: 'in' });
		expect(await call('prepArchive', `/x?id=${saved.saved}`, {})).toEqual({ archived: true });
		expect(await call('prepRestore', `/x?id=${saved.saved}`, {})).toEqual({ restored: true });
		expect(await call('prepUsual', '/x', { sunday: '2099-01-03' })).toMatchObject({
			added: expect.any(Number)
		});
	});
});
