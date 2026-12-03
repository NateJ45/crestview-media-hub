// The privacy page over the real migrations: /privacy is a 404 (and the links hidden) until a
// person publishes; an Import copy never counts; taking it down hides it again; only admins may
// publish. Placeholder names only (Pat, Sam).
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { DEFAULT_PRIVACY, PRIVACY_KIND, PRIVACY_SLUG } from '#lib/privacy.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, publish } from './documents';
import {
	livePrivacy,
	privacyIsLive,
	publishPrivacy,
	savePrivacy,
	takePrivacyDown
} from './privacy';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const publicLayout = await import('../../routes/(public)/+layout.server.js');
const publicPage = await import('../../routes/(public)/privacy/+page.server.js');
const editor = await import('../../routes/(admin)/admin/content/privacy/+page.server.js');

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/admin/content/privacy');
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) => fn({ url, depends: () => {}, ...ev });
const coord = locals(['volunteer', 'coordinator']);
const admin = locals(['volunteer', 'admin']);
const mine = {
	title: 'Privacy',
	body: 'Sam keeps the hub tidy.\n\n## Asking\n\nAsk {coordinators}.'
};

async function status(p: Promise<unknown>) {
	try {
		await p;
		return 200;
	} catch (e) {
		return isHttpError(e) ? e.status : 500;
	}
}
const linkShown = async () =>
	((await call(publicLayout.load, {})) as { privacyLive: boolean }).privacyLive;

beforeEach(() => {
	env.DB = memoryD1();
});

describe('the public privacy page', () => {
	it('is a 404 with no links while nobody has saved anything', async () => {
		expect(await livePrivacy(env.DB)).toBeNull();
		expect(await status(call(publicPage.load, {}))).toBe(404);
		expect(await linkShown()).toBe(false);
	});

	it('stays a 404 while the words are only a draft', async () => {
		const r = await savePrivacy(env.DB, mine, 'First go', 'Pat');
		expect(r.ok).toBe(true);
		expect(await status(call(publicPage.load, {}))).toBe(404);
		expect(await linkShown()).toBe(false);
	});

	it('renders the published words, with the links, once a person publishes', async () => {
		await savePrivacy(env.DB, mine, 'First go', 'Pat');
		const p = await publishPrivacy(env.DB, 'Pat', 'Church said yes');
		expect(p.ok).toBe(true);
		const data = await call(publicPage.load, {});
		expect(data.privacy).toMatchObject(mine);
		expect(data.privacy.updatedAt).toMatch(/^\d{4}-/);
		expect(await linkShown()).toBe(true);
	});

	it('never counts a copy no person has published (Import, or straight into the database)', async () => {
		const made = await createDocument(
			env.DB,
			{ kind: PRIVACY_KIND, slug: PRIVACY_SLUG, ...DEFAULT_PRIVACY },
			'Import'
		);
		if (!made.ok) throw new Error(made.problem);
		await publish(env.DB, made.doc.id, 'Import');
		expect(await privacyIsLive(env.DB)).toBe(false);
		expect(await status(call(publicPage.load, {}))).toBe(404);
	});

	it('goes away again when it is taken down, and the words are kept', async () => {
		await savePrivacy(env.DB, mine, 'First go', 'Pat');
		await publishPrivacy(env.DB, 'Pat');
		const down = await takePrivacyDown(env.DB, 'Pat');
		expect(down.ok && down.doc.body).toBe(mine.body);
		expect(await linkShown()).toBe(false);
		expect(await status(call(publicPage.load, {}))).toBe(404);
	});

	it('never throws when D1 fails: no page and no links', async () => {
		const broken = {
			prepare: () => {
				throw new Error('down');
			}
		} as unknown as D1Database;
		expect(await livePrivacy(broken)).toBeNull();
		expect(await privacyIsLive(broken)).toBe(false);
	});
});

describe('/admin/content/privacy', () => {
	it('is closed to a role without pages.edit, in the load and every action', async () => {
		const vol = locals(['volunteer']);
		expect(await status(call(editor.load, { locals: vol }))).toBe(403);
		for (const name of ['save', 'publish', 'restore', 'archive', 'unarchive'] as const)
			expect(
				await status(
					call(editor.actions[name], { locals: vol, request: form({ ...mine, note: 'x' }) })
				),
				name
			).toBe(403);
	});

	it('opens with the built-in words and says it is not public', async () => {
		const d = await call(editor.load, { locals: coord });
		expect(d.words).toEqual(DEFAULT_PRIVACY);
		expect(d.live).toBeNull();
		expect(d.canPublish).toBe(false);
	});

	it('lets a coordinator save a draft but not publish, take down or bring back', async () => {
		const draft = await call(editor.actions.save, {
			locals: coord,
			request: form({ ...mine, note: 'First go' })
		});
		expect(draft.message).toMatch(/draft/);
		expect(
			await status(
				call(editor.actions.save, {
					locals: coord,
					request: form({ ...mine, note: 'Go', publish: '1', baseUpdatedAt: draft.updatedAt })
				})
			)
		).toBe(403);
		for (const name of ['publish', 'archive', 'unarchive'] as const)
			expect(await status(call(editor.actions[name], { locals: coord })), name).toBe(403);
		expect(await privacyIsLive(env.DB)).toBe(false);
	});

	it('lets an admin publish, and the page appears', async () => {
		const r = await call(editor.actions.save, {
			locals: admin,
			request: form({ ...mine, note: 'Church said yes', publish: '1' })
		});
		expect(r.message).toMatch(/Published/);
		expect((await livePrivacy(env.DB))?.body).toBe(mine.body);
		expect((await call(editor.load, { locals: admin })).live).toMatchObject(mine);
	});

	it('refuses empty words and a missing note', async () => {
		const empty = await call(editor.actions.save, {
			locals: coord,
			request: form({ title: '', body: '', note: 'x' })
		});
		expect(empty.status).toBe(400);
		expect(empty.data.problems.map((p: { field: string }) => p.field)).toEqual(['title', 'body']);
		const noNote = await call(editor.actions.save, {
			locals: coord,
			request: form({ ...mine, note: '' })
		});
		expect(noNote.status).toBe(400);
	});
});
