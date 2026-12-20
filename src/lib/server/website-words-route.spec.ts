// Website and words (/admin/content) over the real migrations: each part is in the page data only
// with the capability of the old page it came from, for every kind of person; the old addresses
// forward with their query; the old `seed` action stays; the page editor offers and runs "Copy
// today's words in" for its own page. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { JOB_KEYS_ALL } from '#lib/job-wording.js';
import { websiteWordsForward } from '#lib/leader-forwards.js';
import { defaultPage } from '#lib/content/pages/index.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, getBySlug, publish, saveDraft } from './documents';
import { saveHubSettings } from './hub-settings';
import { PAGE_KIND, seedPages } from './public-pages';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const words = await import('../../routes/(admin)/admin/content/+page.server.js');
const layout = await import('../../routes/(admin)/admin/content/+layout.server.js');
const old = {
	pages: await import('../../routes/(admin)/admin/pages/+page.server.js'),
	jobs: await import('../../routes/(admin)/admin/content/jobs/+page.server.js'),
	social: await import('../../routes/(admin)/admin/content/social/+page.server.js')
};
const editor = await import('../../routes/(admin)/admin/pages/[slug]/+page.server.js');

const as = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('admin')
		? 'admin'
		: roles.includes('coordinator')
			? 'coordinator'
			: 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const people = {
	volunteer: as(['volunteer']),
	pastor: as(['guest', 'pastor']),
	viewer: as(['guest', 'viewer']),
	worshipLead: as(['guest', 'worship:lead']),
	editor: as(['volunteer', 'editor']),
	creativeLead: as(['volunteer', 'creative:lead']),
	youthLead: as(['guest', 'youth:lead']),
	youthMember: as(['guest', 'youth:member']),
	coordinator: as(['volunteer', 'coordinator']),
	admin: as(['volunteer', 'admin'])
};
const urlOf = (p = '/admin/content') => new URL(`https://hub.example${p}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) =>
	fn({ url: urlOf(), depends: () => {}, setHeaders: () => {}, ...ev });
const status = async (fn: () => unknown) => {
	try {
		await fn();
		return 200;
	} catch (e) {
		return isHttpError(e) ? e.status : isRedirect(e) ? e.status : 0;
	}
};
const redirectOf = async (fn: () => unknown) => {
	try {
		await fn();
	} catch (e) {
		if (isRedirect(e)) return e.location;
		throw e;
	}
	return null;
};
const switchOn = () =>
	saveHubSettings(
		env.DB,
		{ ...HUB_SETTINGS_DEFAULTS, youthAccount: true },
		'On for the test',
		'Pat'
	);
const kinds = (d: { wordRows: { kind: string }[] }) => [...new Set(d.wordRows.map((r) => r.kind))];
const count = (d: { wordRows: { kind: string }[] }, k: string) =>
	d.wordRows.filter((r) => r.kind === k).length;

beforeEach(() => {
	env.DB = memoryD1();
});

describe('who gets which part', () => {
	it('closes the page to a volunteer, a pastor, church staff and a youth member', async () => {
		for (const k of ['volunteer', 'pastor', 'viewer', 'youthMember'] as const)
			expect(await status(() => call(words.load, { locals: people[k] })), k).toBe(403);
	});

	it('gives a worship leader the list with none of the four parts', async () => {
		const d = await call(words.load, { locals: people.worshipLead });
		expect(d.wordRows).toEqual([]);
		expect(d.pageOutlines).toBeNull();
	});

	it('gives an editor the pages and the jobs, nothing of social or brand', async () => {
		const d = await call(words.load, { locals: people.editor });
		expect(kinds(d)).toEqual(['pages', 'jobs']);
		expect(count(d, 'pages')).toBe(7);
		expect(count(d, 'jobs')).toBe(JOB_KEYS_ALL.length);
		expect(Object.keys(d.pageOutlines)).toHaveLength(7);
	});

	it('gives a Creative leader the pages, jobs, social lists and brand kit', async () => {
		await switchOn();
		const d = await call(words.load, { locals: people.creativeLead });
		expect(kinds(d)).toEqual(['pages', 'jobs', 'social', 'brand']);
		expect(count(d, 'social')).toBe(11); // never the youth lists
		expect(count(d, 'brand')).toBe(6);
	});

	it('gives a leader (coordinator) all four, and the youth lists only to an admin with the switch on', async () => {
		expect(kinds(await call(words.load, { locals: people.coordinator }))).toEqual([
			'pages',
			'jobs',
			'social',
			'brand'
		]);
		expect(count(await call(words.load, { locals: people.admin }), 'social')).toBe(11);
		await switchOn();
		expect(count(await call(words.load, { locals: people.admin }), 'social')).toBe(14);
		expect(count(await call(words.load, { locals: people.coordinator }), 'social')).toBe(11);
	});

	it('stays closed to a youth approver, who has the youth lists and nothing else', async () => {
		for (const on of [false, true]) {
			if (on) await switchOn();
			expect(await status(() => call(words.load, { locals: people.youthLead })), String(on)).toBe(
				403
			);
			for (const p of ['/admin/content', '/admin/content/settings'])
				expect(
					await status(() => call(layout.load, { locals: people.youthLead, url: urlOf(p) })),
					p
				).toBe(403);
		}
	});

	it('shows who last changed a list and a live state', async () => {
		const made = await createDocument(
			env.DB,
			{
				kind: 'brand-list',
				slug: 'brand-colours',
				title: 'Colours',
				body: '',
				meta: { items: [] }
			},
			'Sam'
		);
		if (!made.ok) throw new Error('create failed');
		await publish(env.DB, made.doc.id, 'Sam');
		const row = (await call(words.load, { locals: people.coordinator })).wordRows.find(
			(r: { id: string }) => r.id === 'brand-colours'
		);
		expect(row).toMatchObject({ by: 'Sam', rowState: 'live', chip: { label: 'Live' } });
	});
});

describe('the old addresses', () => {
	it('forward with the query kept, as a 308, after the old guard', async () => {
		const u = (p: string) => urlOf(`${p}?a=1&b=2`);
		expect(websiteWordsForward(u('/admin/pages'), 'pages')).toBe(
			'/admin/content?show=pages&a=1&b=2'
		);
		expect(
			await redirectOf(() =>
				call(old.pages.load, { locals: people.editor, url: u('/admin/pages') })
			)
		).toBe('/admin/content?show=pages&a=1&b=2');
		expect(
			await redirectOf(() =>
				call(old.jobs.load, { locals: people.coordinator, url: u('/admin/content/jobs') })
			)
		).toBe('/admin/content?show=jobs&a=1&b=2');
		expect(
			await redirectOf(() =>
				call(old.social.load, { locals: people.creativeLead, url: u('/admin/content/social') })
			)
		).toBe('/admin/content?show=social&a=1&b=2');
		await switchOn();
		// Someone with the youth lists alone goes to the first of them, never to Website and words.
		expect(
			await status(() =>
				call(old.social.load, { locals: people.youthLead, url: u('/admin/content/social') })
			)
		).toBe(307);
	});

	it('keep their old guards', async () => {
		for (const k of ['volunteer', 'pastor', 'viewer', 'worshipLead'] as const) {
			expect(await status(() => call(old.pages.load, { locals: people[k] })), k).toBe(403);
			expect(await status(() => call(old.jobs.load, { locals: people[k] })), k).toBe(403);
		}
		expect(await status(() => call(old.social.load, { locals: people.editor }))).toBe(403);
		// A youth approver with the switch off gets the old 404.
		expect(await status(() => call(old.social.load, { locals: people.youthLead }))).toBe(404);
	});

	it("still copy today's words in through the old seed action (refused without pages.publish)", async () => {
		for (const k of ['volunteer', 'pastor', 'viewer', 'worshipLead'] as const)
			expect(await status(() => call(old.pages.actions.seed, { locals: people[k] })), k).toBe(403);
		const r = await call(old.pages.actions.seed, { locals: people.editor });
		expect(r.message).toMatch(/Copied in 6 pages/);
	});
});

describe("Copy today's words in, in the page editor", () => {
	const ev = (slug: string, locals: App.Locals) => ({ params: { slug }, locals });

	it('offers it to the same people, for a missing page only', async () => {
		const learn = await call(editor.load, ev('learn', people.editor));
		expect(learn.seed).toEqual({ missing: true });
		// Home needs an admin as before.
		expect((await call(editor.load, ev('home', people.editor))).seed).toBeNull();
		expect((await call(editor.load, ev('home', people.admin))).seed).toEqual({ missing: true });
	});

	it('copies that one page, word for word, and then stops offering it', async () => {
		const r = await call(editor.actions.seed, ev('learn', people.editor));
		expect(r.message).toMatch(/Copied in 1 page,/);
		expect((await getBySlug(env.DB, PAGE_KIND, 'learn'))?.status).toBe('published');
		// Only that page: the others are still missing.
		expect(await getBySlug(env.DB, PAGE_KIND, 'watch')).toBeNull();
		expect((await call(editor.load, ev('learn', people.editor))).seed).toBeNull();
		expect((await call(editor.actions.seed, ev('learn', people.editor))).status).toBe(400);
		const audit = await env.DB.prepare(
			"SELECT action FROM audit WHERE action = 'pages.seed'"
		).all();
		expect(audit.results).toHaveLength(2); // the second, refused call is audited as before
	});

	it('refuses home to an editor and every page to those without pages.publish', async () => {
		const h = await call(editor.actions.seed, ev('home', people.editor));
		expect(h.status).toBe(400);
		expect(h.data.message).toMatch(/admin/);
		expect(await getBySlug(env.DB, PAGE_KIND, 'home')).toBeNull();
		for (const k of ['volunteer', 'pastor', 'viewer', 'worshipLead'] as const) {
			expect(await status(() => call(editor.actions.seed, ev('learn', people[k]))), k).toBe(403);
			expect(await status(() => call(editor.load, ev('learn', people[k]))), k).toBe(403);
		}
	});

	it('offers a refresh for an untouched older copy, never for a page a person worked on', async () => {
		await seedPages(env.DB, () => true);
		const older = JSON.stringify({
			...defaultPage('learn'),
			seo: { ...defaultPage('learn').seo, title: 'Old' }
		});
		await env.DB.prepare(
			"UPDATE documents SET meta = ?, published_meta = ? WHERE kind = 'page' AND slug = 'learn'"
		)
			.bind(older, older)
			.run();
		expect((await call(editor.load, ev('learn', people.editor))).seed).toEqual({ missing: false });
		const r = await call(editor.actions.seed, ev('learn', people.editor));
		expect(r.message).toMatch(/Brought 1 page up to today's words/);
		// A person saves it: no longer offered.
		const doc = (await getBySlug(env.DB, PAGE_KIND, 'learn'))!;
		await saveDraft(
			env.DB,
			doc.id,
			{ title: doc.title, body: '', meta: doc.meta, note: 'Mine' },
			'Pat',
			new Date(Date.now() + 60_000)
		);
		expect((await call(editor.load, ev('learn', people.editor))).seed).toBeNull();
	});
});
