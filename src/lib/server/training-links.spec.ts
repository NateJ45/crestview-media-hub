// Training links over the real migrations: who may edit, Save keeps a draft, Publish goes live,
// restore comes back as a draft, and readers never see a draft. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { defaultItems, DEFAULT_LINKS } from '#lib/training-links.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listRevisions } from './documents';
import { getLinksDoc, getTrainingLinks } from './training-links';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/(admin)/admin/content/links/[list]/+page.server.js');
// The list is a kind of Academy editing now; its load and actions live in academy-editing-route.ts.
const academy = await import('./academy-editing-route.js');
const index = { load: academy.linksLoad };

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const COORD: AnyRole[] = ['volunteer', 'coordinator'];
const url = new URL('https://hub.example/admin/content/links/churchfront');
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return f;
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const act = (name: 'save' | 'publish' | 'restore', roles: AnyRole[], f: FormData): Promise<any> =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(route.actions as any)[name]({
		request: { formData: async () => f },
		locals: locals(roles),
		url,
		params: { list: 'churchfront' }
	});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (roles: AnyRole[], list = 'churchfront'): Promise<any> =>
	(route.load as any)({ locals: locals(roles), url, params: { list } });

const edited = () => {
	const items = defaultItems('churchfront');
	items[0] = { ...items[0], title: 'Sam picked this' };
	return JSON.stringify(items);
};

beforeEach(() => {
	env.DB = memoryD1();
});

describe('training links editor', () => {
	it('is closed to a volunteer, open to a leader and an editor', async () => {
		for (const roles of [['volunteer'], ['guest', 'worshipLead']] as AnyRole[][]) {
			await expect(load(roles)).rejects.toSatisfy((e) => isHttpError(e) && e.status === 403);
			await expect(index.load({ locals: locals(roles), url } as never)).rejects.toSatisfy(
				(e) => isHttpError(e) && e.status === 403
			);
		}
		expect((await load(COORD)).items).toHaveLength(defaultItems('churchfront').length);
		expect((await load(['volunteer', 'editor'])).list.key).toBe('churchfront');
	});

	it('404s a list that does not exist', async () => {
		await expect(load(COORD, 'nope')).rejects.toSatisfy((e) => isHttpError(e) && e.status === 404);
	});

	it('refuses every action for a role without the capability', async () => {
		for (const name of ['save', 'publish', 'restore'] as const)
			await expect(
				act(name, ['volunteer'], form({ items: edited(), note: 'x' }))
			).rejects.toSatisfy((e) => isHttpError(e) && e.status === 403);
	});

	it('Save keeps a draft that readers do not see; Publish makes it live', async () => {
		const r = await act('save', COORD, form({ items: edited(), note: 'Reworded the first pick' }));
		expect(r.message).toMatch(/Saved/);
		expect((await getTrainingLinks(env.DB)).churchfront[0].title).toBe(
			DEFAULT_LINKS.churchfront[0].title
		);
		const doc = await getLinksDoc(env.DB, 'churchfront');
		expect(doc?.status).toBe('draft');
		const p = await act(
			'publish',
			COORD,
			form({ items: edited(), note: 'Live', baseUpdatedAt: doc!.updatedAt })
		);
		expect(p.message).toMatch(/Published/);
		expect((await getTrainingLinks(env.DB)).churchfront[0].title).toBe('Sam picked this');
	});

	it('refuses a bad link with the problem beside the item, and a missing note', async () => {
		const items = defaultItems('churchfront');
		items[1] = { ...items[1], href: 'ftp://nope' };
		const bad = await act('save', COORD, form({ items: JSON.stringify(items), note: 'x' }));
		expect(bad.status).toBe(400);
		expect(bad.data.problems[items[1].id].href).toBeTruthy();
		const noNote = await act('save', COORD, form({ items: edited(), note: '  ' }));
		expect(noNote.status).toBe(400);
		expect(noNote.data.noteProblem).toBe(true);
		const junk = await act('save', COORD, form({ items: 'not json', note: 'x' }));
		expect(junk.status).toBe(400);
		expect(await getLinksDoc(env.DB, 'churchfront')).toBeNull();
	});

	it('keeps an archived item out of readers but in the document', async () => {
		const items = defaultItems('churchfront');
		items[0] = { ...items[0], archived: true };
		await act('publish', COORD, form({ items: JSON.stringify(items), note: 'Archived one' }));
		expect((await getTrainingLinks(env.DB)).churchfront).toHaveLength(items.length - 1);
		const doc = await getLinksDoc(env.DB, 'churchfront');
		expect((doc!.meta.items as unknown[]).length).toBe(items.length);
	});

	it('restores an old version into the draft, live only when published', async () => {
		await act('publish', COORD, form({ items: edited(), note: 'First' }));
		const doc = await getLinksDoc(env.DB, 'churchfront');
		const first = (await listRevisions(env.DB, doc!.id)).find((r) => r.action === 'save')!;
		const second = defaultItems('churchfront');
		second[0] = { ...second[0], title: 'Pat changed it' };
		await act(
			'publish',
			COORD,
			form({ items: JSON.stringify(second), note: 'Second', baseUpdatedAt: doc!.updatedAt })
		);
		const back = await act('restore', COORD, form({ revision: String(first.id) }));
		expect(back.restored).toBe(true);
		expect((await getTrainingLinks(env.DB)).churchfront[0].title).toBe('Pat changed it');
		const after = await getLinksDoc(env.DB, 'churchfront');
		expect(after!.hasChanges).toBe(true);
	});

	it('a conflicting save keeps the editor text and changes nothing', async () => {
		await act('save', COORD, form({ items: edited(), note: 'One' }));
		const r = await act(
			'save',
			COORD,
			form({ items: edited(), note: 'Two', baseUpdatedAt: '2000-01-01T00:00:00.000Z' })
		);
		expect(r.status).toBe(409);
		expect(r.data.stale).toBe(true);
	});

	it('readers never throw: a database error reads the defaults', async () => {
		const broken = {
			prepare: () => ({ bind: () => ({ all: () => Promise.reject(new Error('x')) }) })
		};
		expect(await getTrainingLinks(broken as never)).toEqual(DEFAULT_LINKS);
	});
});
