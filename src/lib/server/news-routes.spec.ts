// The Team news and email-words routes over the real migrations: who may open and use them,
// start, save, publish, archive and bring back an item, the team's /my/news (only items for
// them, clears "New"), the email words editor and the send history. Placeholder content only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import type { AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { getBySlug } from './documents';
import { lastSeen } from './announcements';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const list = await import('../../routes/(admin)/admin/news/+page.server.js');
const editor = await import('../../routes/(admin)/admin/news/[slug]/+page.server.js');
const mine = await import('../../routes/(team)/my/news/+page.server.js');
const worshipMine = await import('../../routes/worship-team/news/+page.server.js');
const post = await import('../../routes/(team)/my/news/[slug]/+page.server.js');
const words = await import('../../routes/(admin)/admin/emails/[kind]/+page.server.js');
const history = await import('../../routes/(admin)/admin/emails/history/+page.server.js');

const locals = (roles: AnyRole[], rota = 'Pat'): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: rota },
	rota,
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/admin/news');
const myUrl = new URL('https://hub.example/my/news');
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) => fn({ url, depends: () => {}, ...ev });

/** The leaders' list, as /my/news now sends it (the old address only forwards). */
const manageOf = async (roles: AnyRole[]) =>
	(await call(mine.load, { locals: locals(roles), url: myUrl })).manage;

async function expectStatus(p: Promise<unknown>, status: number) {
	try {
		await p;
		expect.unreachable();
	} catch (e) {
		expect(isHttpError(e) && e.status).toBe(status);
	}
}

/** Starts an item through the action and returns its slug. */
async function start(roles: AnyRole[], title = 'New cables') {
	try {
		await call(list.actions.start, { locals: locals(roles), request: form({ title }) });
	} catch (e) {
		if (isRedirect(e)) return e.location.split('/').pop()!;
		throw e;
	}
	throw new Error('no redirect');
}

// The email preview reads "this week" from the clock, and the fixture rota runs from late
// November 2026: fix the clock to a fixture Wednesday so the test never depends on the day it runs.
beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date('2026-11-25T12:00:00Z'));
	env.DB = memoryD1();
	await upsertSnapshot(env.DB, structuredClone(fixture) as Snapshot);
});
afterEach(() => vi.useRealTimers());

describe('/admin/news', () => {
	it('is closed to a volunteer and church staff, load and actions alike', async () => {
		for (const roles of [['volunteer'], ['volunteer', 'viewer']] as AnyRole[][]) {
			// The old address only forwards now, after the same check.
			await expectStatus((async () => call(list.load, { locals: locals(roles) }))(), 403);
			expect('manage' in (await call(mine.load, { locals: locals(roles), url: myUrl }))).toBe(
				false
			);
			await expectStatus(
				call(list.actions.start, { locals: locals(roles), request: form({ title: 'x' }) }),
				403
			);
			await expectStatus(
				call(editor.actions.save, {
					locals: locals(roles),
					params: { slug: 'abc' },
					request: form({})
				}),
				403
			);
		}
	});

	it('lets an editor start, save, publish, archive and bring back an item', async () => {
		const ed = ['volunteer', 'editor'] as AnyRole[];
		const slug = await start(ed);
		const loaded = await call(editor.load, { locals: locals(ed), params: { slug } });
		expect(loaded.doc).toMatchObject({ status: 'draft', title: 'New cables', audience: 'all' });

		const noNote = await call(editor.actions.save, {
			locals: locals(ed),
			params: { slug },
			request: form({ title: 'New cables', body: 'Words', audience: 'Sound', publish: '1' })
		});
		expect(noNote.status).toBe(400);

		const ok = await call(editor.actions.save, {
			locals: locals(ed),
			params: { slug },
			request: form({
				title: 'New cables',
				body: 'They are in the cupboard.',
				audience: 'Sound',
				pinUntil: '2099-01-01',
				note: 'First go',
				publish: '1',
				baseUpdatedAt: loaded.doc.updatedAt
			})
		});
		expect(ok.message).toMatch(/Published/);
		const doc = await getBySlug(env.DB as unknown as D1Database, 'announcement', slug);
		expect(doc?.published?.meta).toEqual({ audience: 'Sound', pinUntil: '2099-01-01' });

		const rows = await manageOf(ed);
		expect(rows.items[0]).toMatchObject({
			slug,
			state: 'live',
			pinned: true,
			audience: 'For Sound'
		});

		await call(editor.actions.archive, { locals: locals(ed), params: { slug } });
		expect((await manageOf(ed)).archived).toHaveLength(1);
		await call(editor.actions.unarchive, { locals: locals(ed), params: { slug } });
		expect((await manageOf(ed)).items).toHaveLength(1);
	});

	it('refuses an empty title, a past pin date and an unknown audience', async () => {
		const co = ['coordinator'] as AnyRole[];
		const empty = await call(list.actions.start, {
			locals: locals(co),
			request: form({ title: ' ' })
		});
		expect(empty.status).toBe(400);
		const slug = await start(co);
		for (const bad of <Record<string, string>[]>[
			{ pinUntil: '2020-01-01' },
			{ audience: 'Everyone else' },
			{ title: '' }
		]) {
			const r = await call(editor.actions.save, {
				locals: locals(co),
				params: { slug },
				request: form({ title: 'T', body: 'B', audience: 'all', note: 'n', ...bad })
			});
			expect(r.status).toBe(400);
		}
		await expectStatus(call(editor.load, { locals: locals(co), params: { slug: 'nothere' } }), 404);
	});
});

describe('/my/news', () => {
	it("shows a volunteer only what is for them, then clears their 'New'", async () => {
		const co = ['coordinator'] as AnyRole[];
		for (const [title, audience] of [
			['For all', 'all'],
			['For contemporary', 'Contemporary']
		]) {
			const slug = await start(co, title);
			await call(editor.actions.save, {
				locals: locals(co),
				params: { slug },
				request: form({ title, body: 'Words', audience, note: 'n', publish: '1' })
			});
		}
		// Drew (paused, Traditional only) sees just the item for everyone.
		const drew = locals(['volunteer'], 'Drew');
		expect(await lastSeen(env.DB as unknown as D1Database, 'Drew')).toBeNull();
		const page = await call(mine.load, { locals: drew });
		expect(page.items.map((i: { title: string }) => i.title)).toEqual(['For all']);
		expect(page.items[0].unread).toBe(true);
		expect(page.canEdit).toBe(false);
		expect(await lastSeen(env.DB as unknown as D1Database, 'Drew')).not.toBeNull();
		expect((await call(mine.load, { locals: drew })).items[0].unread).toBe(false);
	});
});

describe('/my/news/<slug>', () => {
	it('opens a post the reader may see, and 404s one they may not or one that is not there', async () => {
		const co = ['coordinator'] as AnyRole[];
		const slugs: Record<string, string> = {};
		for (const [title, audience] of [
			['For all', 'all'],
			['For contemporary', 'Contemporary']
		]) {
			const slug = await start(co, title);
			slugs[title] = slug;
			await call(editor.actions.save, {
				locals: locals(co),
				params: { slug },
				request: form({ title, body: 'Words here', audience, note: 'n', publish: '1' })
			});
		}
		// Drew (Traditional only) reads the post for everyone, and it clears their "New".
		const drew = locals(['volunteer'], 'Drew');
		expect(await lastSeen(env.DB as unknown as D1Database, 'Drew')).toBeNull();
		const open = await call(post.load, { locals: drew, params: { slug: slugs['For all'] } });
		expect(open.post.title).toBe('For all');
		expect(open.post.unread).toBe(true);
		expect(await lastSeen(env.DB as unknown as D1Database, 'Drew')).not.toBeNull();
		// The Contemporary post is hidden from Drew: the same 404 as a slug that never existed.
		await expectStatus(
			call(post.load, { locals: drew, params: { slug: slugs['For contemporary'] } }),
			404
		);
		await expectStatus(call(post.load, { locals: drew, params: { slug: 'nope0000' } }), 404);
		// A leader sees both, with the other one as a neighbour.
		const lead = await call(post.load, { locals: locals(co), params: { slug: slugs['For all'] } });
		expect(lead.canEdit).toBe(true);
		expect([lead.newer?.title, lead.older?.title].filter(Boolean)).toEqual(['For contemporary']);
	});
});

describe('/admin/emails words and history', () => {
	it('is closed to editors, who may not see rota data', async () => {
		const ed = locals(['volunteer', 'editor']);
		await expectStatus(call(words.load, { locals: ed, params: { kind: 'wednesday' } }), 403);
		await expectStatus(
			call(words.actions.save, { locals: ed, params: { kind: 'wednesday' }, request: form({}) }),
			403
		);
		await expectStatus(call(history.load, { locals: ed }), 403);
	});

	it('previews unsaved words, saves a draft, then publishes', async () => {
		const co = locals(['coordinator']);
		const params = { kind: 'friday' };
		const first = await call(words.load, { locals: co, params });
		expect(first.doc).toBeNull();
		expect(first.copy.subject).toBe('Your jobs this Sunday, {date}');

		const pv = await call(words.actions.preview, {
			locals: co,
			params,
			request: form({ subject: 'Ready, {firstName}?', intro: '', closing: '', person: 'Jordan' })
		});
		expect(pv.preview.subject).toBe('Ready, Jordan?');
		const badPv = await call(words.actions.preview, {
			locals: co,
			params,
			request: form({ subject: 'Hi {month}', intro: '', closing: '', person: 'Jordan' })
		});
		expect(badPv.problem.field).toBe('subject');

		const draft = await call(words.actions.save, {
			locals: co,
			params,
			request: form({
				subject: 'Ready, {firstName}?',
				intro: 'See you',
				closing: '',
				note: 'Shorter'
			})
		});
		expect(draft.message).toMatch(/draft/);
		const pub = await call(words.actions.publish, { locals: co, params });
		expect(pub.message).toMatch(/Published/);
		const after = await call(words.load, { locals: co, params });
		expect(after.doc).toMatchObject({ status: 'published', hasChanges: false, updatedBy: 'Pat' });
		expect(after.copy).toEqual({
			subject: 'Ready, {firstName}?',
			intro: 'See you',
			closing: '',
			hero: ''
		});
		await expectStatus(call(words.load, { locals: co, params: { kind: 'weekly' } }), 404);
	});

	it('refuses every control action without emails.manage', async () => {
		const ed = locals(['volunteer', 'editor']);
		for (const action of [
			'save',
			'publish',
			'restore',
			'preview',
			'sending',
			'test',
			'sendNow'
		] as const)
			await expectStatus(
				call(words.actions[action], {
					locals: ed,
					params: { kind: 'wednesday' },
					request: form({})
				}),
				403
			);
	});

	it('shows an empty send history until the emails are switched on', async () => {
		const h = await call(history.load, { locals: locals(['coordinator']) });
		expect(h).toEqual({ rows: [], sent: 0 });
	});
});
