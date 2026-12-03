// Glossary terms over the real migrations: who may edit, Save keeps a draft, Publish goes
// live, archive goes back to the built-in terms, and readers never see a draft or an error.
// Placeholder words only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { DEFAULT_TERMS, defaultTermItems } from '#lib/glossary.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getGlossary, getGlossaryDoc } from './glossary';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/(admin)/admin/content/terms/+page.server.js');

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const COORD: AnyRole[] = ['volunteer', 'coordinator'];
const url = new URL('https://hub.example/admin/content/terms');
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

const withTerm = (term: string, short = 'A placeholder meaning.') =>
	JSON.stringify([...defaultTermItems(), { id: 'new', term, aliases: '', short }]);

beforeEach(() => {
	env.DB = memoryD1();
});

describe('glossary editor', () => {
	it('is closed to a volunteer and a worship leader, open to a leader and an editor', async () => {
		for (const roles of [['volunteer'], ['guest', 'worshipLead']] as AnyRole[][])
			await expect(load(roles)).rejects.toSatisfy((e) => isHttpError(e) && e.status === 403);
		expect((await load(COORD)).items).toHaveLength(defaultTermItems().length);
		expect((await load(['volunteer', 'editor'])).doc).toBeNull();
	});

	it('refuses every action for a role without the capability', async () => {
		for (const name of ['save', 'publish', 'restore', 'archive', 'unarchive'] as const)
			await expect(
				act(name, ['volunteer'], form({ items: withTerm('Fader zone'), note: 'x' }))
			).rejects.toSatisfy((e) => isHttpError(e) && e.status === 403);
	});

	it('Save keeps a draft that readers do not see; Publish makes it live', async () => {
		const r = await act(
			'save',
			COORD,
			form({ items: withTerm('Practice word'), note: 'Added one' })
		);
		expect(r.message).toMatch(/Saved/);
		expect((await getGlossary(env.DB)).some((t) => t.term === 'Practice word')).toBe(false);

		const p = await act('publish', COORD, form({ items: withTerm('Practice word'), note: 'Live' }));
		expect(p.message).toMatch(/Published/);
		const live = await getGlossary(env.DB);
		expect(live.find((t) => t.term === 'Practice word')?.short).toBe('A placeholder meaning.');
	});

	it('refuses a word two terms share, and a missing note', async () => {
		const dup = await act('save', COORD, form({ items: withTerm('gain'), note: 'x' }));
		expect(dup.status).toBe(400);
		expect(dup.data.problems.new.aliases).toMatch(/already used/);
		const noNote = await act('save', COORD, form({ items: withTerm('Practice word'), note: ' ' }));
		expect(noNote.data.noteProblem).toBe(true);
		expect(await getGlossaryDoc(env.DB)).toBeNull();
	});

	it('archive goes back to the built-in terms and keeps the document', async () => {
		await act('publish', COORD, form({ items: withTerm('Practice word'), note: 'Live' }));
		await act('archive', COORD);
		expect(await getGlossary(env.DB)).toEqual(DEFAULT_TERMS);
		expect((await getGlossaryDoc(env.DB))?.status).toBe('archived');
		await act('unarchive', COORD);
		expect((await getGlossary(env.DB)).some((t) => t.term === 'Practice word')).toBe(true);
	});

	it('readers never throw: a database error reads the defaults', async () => {
		const broken = {
			prepare: () => ({ bind: () => ({ first: () => Promise.reject(new Error('down')) }) })
		};
		expect(await getGlossary(broken as never)).toEqual(DEFAULT_TERMS);
	});
});
