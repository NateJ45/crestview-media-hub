// The All content list over the real migrations: who may open it, which rows each role gets
// and the status line. Placeholder names only (Pat, Sam).
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, publish, saveDraft } from './documents';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const list = await import('../../routes/(admin)/admin/content/+layout.server.js');

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/admin/content');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (roles: AnyRole[]): Promise<any> =>
	(list.load as any)({ url, depends: () => {}, locals: locals(roles) });
const ids = (d: { contentGroups: { rows: { id: string }[] }[] }) =>
	d.contentGroups.flatMap((g) => g.rows.map((r) => r.id));

beforeEach(() => {
	env.DB = memoryD1();
});

describe('/admin/content', () => {
	it('is closed to a volunteer', async () => {
		try {
			await load(['volunteer']);
			expect.unreachable();
		} catch (e) {
			expect(isHttpError(e) && e.status).toBe(403);
		}
	});

	it('gives a worship leader only the usual order, team news and guides', async () => {
		expect(ids(await load(['guest', 'worshipLead'])).sort()).toEqual(['guides', 'news', 'order']);
	});

	it('gives an editor what they may edit, never email words or help cards', async () => {
		const got = ids(await load(['volunteer', 'editor']));
		expect(got).toEqual(expect.arrayContaining(['pages', 'media', 'checklists', 'settings']));
		expect(got).not.toContain('emails');
		expect(got).not.toContain('panic');
		expect(got).not.toContain('gear');
	});

	it('shows who last edited and flags unpublished changes', async () => {
		const made = await createDocument(
			env.DB,
			{ kind: 'page', slug: 'welcome', title: 'Welcome', body: 'One' },
			'Sam'
		);
		if (!made.ok) throw new Error('create failed');
		await publish(env.DB, made.doc.id, 'Sam');
		let pages = (await load(['volunteer', 'coordinator'])).contentGroups
			.flatMap((g: { rows: { id: string }[] }) => g.rows)
			.find((r: { id: string }) => r.id === 'pages');
		expect(pages).toMatchObject({ by: 'Sam', unpublished: false });
		await saveDraft(
			env.DB,
			made.doc.id,
			{ title: 'Welcome', body: 'Two' },
			'Pat',
			new Date(Date.now() + 60_000)
		);
		pages = (await load(['volunteer', 'coordinator'])).contentGroups
			.flatMap((g: { rows: { id: string }[] }) => g.rows)
			.find((r: { id: string }) => r.id === 'pages');
		expect(pages).toMatchObject({ by: 'Pat', unpublished: true });
	});
});
