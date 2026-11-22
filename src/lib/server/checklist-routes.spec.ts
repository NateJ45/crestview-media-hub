// The checklist editor routes over the real migrations: who may open and save them, save
// then publish, and restore. Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import type { AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listChecklists, upsertSnapshot } from './db';
import { getBySlug } from './documents';

// The adapter's `cloudflare:workers` reads its env from this global when the module loads,
// so set it before the routes are imported.
const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const list = await import('../../routes/(admin)/admin/checklists/+page.server.js');
const editor = await import('../../routes/(admin)/admin/checklists/[slug]/+page.server.js');

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/admin/checklists');
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) => fn({ url, depends: () => {}, ...ev });

beforeEach(async () => {
	env.DB = memoryD1();
	await upsertSnapshot(env.DB, structuredClone(fixture) as Snapshot);
});

describe('/admin/checklists', () => {
	it('is closed to a volunteer, load and actions alike', async () => {
		for (const fn of [list.load, list.actions.import]) {
			try {
				await call(fn, { locals: locals(['volunteer']), request: form({}) });
				expect.unreachable();
			} catch (e) {
				expect(isHttpError(e) && e.status).toBe(403);
			}
		}
	});
	it('lets an editor bring the Sheet in once, then lists them live', async () => {
		const ed = locals(['volunteer', 'editor']);
		const before = await call(list.load, { locals: ed });
		expect(before.canImport).toBe(true);
		expect(before.slots.every((s: { state: string }) => s.state === 'sheet')).toBe(true);
		const r = await call(list.actions.import, { locals: ed, request: form({}) });
		expect(r.message).toMatch(/Brought in \d+ checklists/);
		const after = await call(list.load, { locals: ed });
		expect(after.canImport).toBe(false);
		const ts = after.slots.find((s: { slug: string }) => s.slug === 'traditional-sound');
		expect(ts).toMatchObject({ state: 'live', editedBy: 'Pat' });
		const again = await call(list.actions.import, { locals: ed, request: form({}) });
		expect(again.status).toBe(400);
	});
});

describe('/admin/checklists/[slug]', () => {
	const params = { slug: 'traditional-sound' };
	it('refuses a volunteer and an unknown slot', async () => {
		try {
			await call(editor.actions.save, {
				params,
				locals: locals(['volunteer']),
				request: form({ body: '1. x\n', note: 'x' })
			});
			expect.unreachable();
		} catch (e) {
			expect(isHttpError(e) && e.status).toBe(403);
		}
		try {
			await call(editor.load, { params: { slug: 'choir-sound' }, locals: locals(['coordinator']) });
			expect.unreachable();
		} catch (e) {
			expect(isHttpError(e) && e.status).toBe(404);
		}
	});

	it('saves a draft readers do not see, then publishes, then restores', async () => {
		const co = locals(['coordinator']);
		await call(list.actions.import, { locals: co, request: form({}) });
		const loaded = await call(editor.load, { params, locals: co });
		const sheetSteps = (await listChecklists(env.DB)).find(
			(c) => c.service === 'Traditional' && c.role === 'Sound'
		)!.steps;

		const noNote = await call(editor.actions.save, {
			params,
			locals: co,
			request: form({ body: '1. Only step\n', baseUpdatedAt: loaded.doc.updatedAt, note: '' })
		});
		expect(noNote.status).toBe(400);

		const draft = await call(editor.actions.save, {
			params,
			locals: co,
			request: form({
				body: '1. Only step\n',
				minutes: '40',
				guide: '',
				baseUpdatedAt: loaded.doc.updatedAt,
				note: 'Shorter'
			})
		});
		expect(draft.message).toMatch(/draft/);
		const live = () =>
			listChecklists(env.DB).then((l) =>
				l.find((c) => c.service === 'Traditional' && c.role === 'Sound')!
			);
		expect((await live()).steps).toEqual(sheetSteps);

		const stale = await call(editor.actions.save, {
			params,
			locals: co,
			request: form({ body: '1. Other\n', baseUpdatedAt: loaded.doc.updatedAt, note: 'x' })
		});
		expect(stale.status).toBe(409);

		await call(editor.actions.publish, { params, locals: co, request: form({}) });
		expect((await live()).steps).toEqual(['Only step']);
		expect((await live()).minutes).toBe(40);

		const doc = (await getBySlug(env.DB, 'checklist', 'traditional-sound'))!;
		const revs = (await call(editor.load, { params, locals: co })).revisions;
		const first = revs[revs.length - 1];
		const back = await call(editor.actions.restore, {
			params,
			locals: co,
			request: form({ revision: String(first.id) })
		});
		expect(back.restored).toBe(true);
		expect((await getBySlug(env.DB, 'checklist', 'traditional-sound'))!.hasChanges).toBe(true);
		expect(doc.id).toBeTruthy();
	});

	it('refuses a bad arrive time and keeps the text', async () => {
		const co = locals(['coordinator']);
		const r = await call(editor.actions.save, {
			params: { slug: 'contemporary-camera' },
			locals: co,
			request: form({ body: '1. Frame the stage\n', minutes: 'soon', note: 'x' })
		});
		expect(r.status).toBe(400);
		expect(r.data.values.body).toBe('1. Frame the stage\n');
	});
});
