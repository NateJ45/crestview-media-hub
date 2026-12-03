// The daily verses over the real migrations: who may edit, Save keeps a draft, Publish goes
// live, archive goes back to the built-in verses, and readers never see a draft or an error.
// Placeholder text only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { DEFAULT_VERSES, NIV_CREDIT, defaultVerseItems } from '#lib/daily-verse.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getVerses, getVersesDoc } from './daily-verse';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/(admin)/admin/content/verses/+page.server.js');

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const COORD: AnyRole[] = ['volunteer', 'coordinator'];
const url = new URL('https://hub.example/admin/content/verses');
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

const withVerse = (ref: string, text = 'A placeholder line about serving.') =>
	JSON.stringify([...defaultVerseItems(), { id: 'new', ref, text }]);

beforeEach(() => {
	env.DB = memoryD1();
});

describe('daily verse editor', () => {
	it('is closed to a volunteer and a worship leader, open to a coordinator and an editor', async () => {
		for (const roles of [['volunteer'], ['guest', 'worshipLead']] as AnyRole[][])
			await expect(load(roles)).rejects.toSatisfy((e) => isHttpError(e) && e.status === 403);
		expect((await load(COORD)).items).toHaveLength(defaultVerseItems().length);
		expect((await load(['volunteer', 'editor'])).doc).toBeNull();
	});

	it('refuses every action for a role without the capability', async () => {
		for (const name of ['save', 'publish', 'restore', 'archive', 'unarchive'] as const)
			await expect(
				act(name, ['volunteer'], form({ items: withVerse('Placeholder 1:1'), note: 'x' }))
			).rejects.toSatisfy((e) => isHttpError(e) && e.status === 403);
	});

	it('Save keeps a draft that readers do not see; Publish makes it live', async () => {
		const r = await act('save', COORD, form({ items: withVerse('Placeholder 1:1'), note: 'One' }));
		expect(r.message).toMatch(/Saved/);
		expect((await getVerses(env.DB)).some((v) => v.ref === 'Placeholder 1:1')).toBe(false);

		await act('publish', COORD, form({ items: withVerse('Placeholder 1:1'), note: 'Live' }));
		const live = await getVerses(env.DB);
		expect(live.at(-1)).toMatchObject({ ref: 'Placeholder 1:1' });
	});

	it('keeps the translation and credit with the list, and refuses the NIV without its credit', async () => {
		const items = withVerse('Placeholder 1:1');
		const bare = await act(
			'publish',
			COORD,
			form({ items, version: 'NIV', credit: '', note: 'Switched' })
		);
		expect(bare.status).toBe(400);
		expect(bare.data.settingsProblem.field).toBe('credit');
		expect(await getVersesDoc(env.DB)).toBeNull();

		await act('publish', COORD, form({ items, version: 'NIV', credit: NIV_CREDIT, note: 'NIV' }));
		const live = await getVerses(env.DB);
		expect(live[0]).toMatchObject({ version: 'NIV', credit: NIV_CREDIT });
		expect((await load(COORD)).settings).toEqual({ version: 'NIV', credit: NIV_CREDIT });
	});

	it('refuses a verse with no words, and a missing note', async () => {
		const empty = await act(
			'save',
			COORD,
			form({ items: withVerse('Placeholder 1:1', ''), note: 'x' })
		);
		expect(empty.status).toBe(400);
		expect(empty.data.problems.new.text).toBeTruthy();
		const noNote = await act(
			'save',
			COORD,
			form({ items: withVerse('Placeholder 1:1'), note: ' ' })
		);
		expect(noNote.data.noteProblem).toBe(true);
		expect(await getVersesDoc(env.DB)).toBeNull();
	});

	it('archive goes back to the built-in verses and keeps the document', async () => {
		await act('publish', COORD, form({ items: withVerse('Placeholder 1:1'), note: 'Live' }));
		await act('archive', COORD);
		expect(await getVerses(env.DB)).toEqual(DEFAULT_VERSES);
		expect((await getVersesDoc(env.DB))?.status).toBe('archived');
		await act('unarchive', COORD);
		expect((await getVerses(env.DB)).some((v) => v.ref === 'Placeholder 1:1')).toBe(true);
	});

	it('readers never throw: a database error reads the defaults', async () => {
		const broken = {
			prepare: () => ({ bind: () => ({ first: () => Promise.reject(new Error('down')) }) })
		};
		expect(await getVerses(broken as never)).toEqual(DEFAULT_VERSES);
	});
});
