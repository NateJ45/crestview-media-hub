// The worship team in the hub over the real migrations (node:sqlite) and the fixture rota
// (placeholder names only): the two grant roles, where they land, the /worship-team workspace and
// what it may never show, worship news and the audience limit, the Band and booth guides and
// the one area the worship leader may edit, worship courses, search and For you.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { CAPABILITY_NAMES, can, rolesOf, type AnyRole, type Role } from '#lib/capabilities.js';
import { fitsReader } from '#lib/announcements.js';
import { courseTeam, groupByTeam } from '#lib/courses.js';
import { academyTabs } from '#lib/team.js';
import {
	canEditGuideIn,
	canEditNewsFor,
	canTouchSubtree,
	guidesLimitedToWorship,
	newsLimitedToTeams,
	subtreeOf
} from '#lib/worship-access.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { accessFor, landingFor } from './access';
import { accessByEmail } from './sign-in-access';
import { grantRole } from './role-grants';
import { requireRole } from './guards';
import { createDocument, getBySlug, publish, saveDraft } from './documents';
import { newsFor, readerFor } from './announcements';
import { attempts, courseVisibleTo, liveCourse, liveCourseFor } from './courses';
import { personKey } from './person-key';
import { firstName, loadWorshipOrder } from './worship-view';
import { forYou } from './for-you';
import { buildSearchIndex } from './search-sources';
import { createPage, getPageById, getPageBySlug } from './wiki';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const worshipLayout = await import('../../routes/worship-team/+layout.server.js');
const worshipHome = await import('../../routes/worship-team/+page.server.js');
const worshipNews = await import('../../routes/worship-team/news/+page.server.js');
const teamLayout = await import('../../routes/(team)/+layout.server.js');
const adminHome = await import('../../routes/(admin)/admin/+page.server.js');
const newsList = await import('../../routes/(admin)/admin/news/+page.server.js');
const newsEditor = await import('../../routes/(admin)/admin/news/[slug]/+page.server.js');
// The list is a kind of Academy editing now; its load and actions live in academy-editing-route.ts.
const academy = await import('./academy-editing-route.js');
const guideList = { load: academy.guidesLoad, actions: academy.guideActions };
const guideEditor = await import('../../routes/(admin)/admin/wiki/[id]/+page.server.js');
const guideHistory = await import('../../routes/(admin)/admin/wiki/[id]/history/+page.server.js');
const guideRead = await import('../../routes/(team)/wiki/[...slug]/+page.server.js');
const learnHome = await import('../../routes/(team)/my/learn/+page.server.js');
const coursesPage = await import('../../routes/(team)/my/learn/library/+page.server.js');
const coursePage = await import('../../routes/(team)/my/learn/c/[course]/+page.server.js');
const quizPage = await import('../../routes/(team)/my/learn/c/[course]/quiz/+page.server.js');
const search = await import('../../routes/search.json/+server.js');

const TODAY = '2026-11-23';

const as = (
	base: Role,
	grants: ('editor' | 'viewer' | 'worship' | 'worshipLead')[],
	o: { rota?: string; id?: string; onRota?: boolean } = {}
): App.Locals => {
	const rota = o.rota ?? (base === 'guest' ? 'Wendy Singer' : 'Pat');
	return {
		user: { id: o.id ?? 'u-1', email: 'someone@example.org', name: rota },
		rota,
		role: base,
		roles: rolesOf(base, grants),
		shared: false,
		onRota: o.onRota ?? base !== 'guest'
	};
};
/** The worship team off the rota, the worship leader off the rota, an AV volunteer, a coordinator. */
const band = () => as('guest', ['worship']);
const lead = () => as('guest', ['worshipLead'], { rota: 'Wendy Singer', id: 'u-lead' });
const volunteer = () => as('volunteer', []);
const coordinator = () => as('coordinator', [], { rota: 'Sam' });

const url = (path = '/worship-team') => new URL(`https://hub.example${path}`);
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) =>
	fn({ url: url(), depends: () => {}, setHeaders: () => {}, ...ev });

async function status(p: Promise<unknown>): Promise<number | 'redirect' | 'ok'> {
	try {
		const r = (await p) as { status?: number; data?: unknown } | undefined;
		// A form `fail(...)` returns instead of throwing: report its status.
		if (r && typeof r === 'object' && typeof r.status === 'number' && 'data' in r) return r.status;
		return 'ok';
	} catch (e) {
		if (isRedirect(e)) return 'redirect';
		if (isHttpError(e)) return e.status;
		throw e;
	}
}
async function redirectOf(p: Promise<unknown>): Promise<string> {
	try {
		await p;
	} catch (e) {
		if (isRedirect(e)) return e.location;
		throw e;
	}
	throw new Error('no redirect');
}

beforeEach(async () => {
	// The clock stands still on the Monday before the fixture's 2026-11-29 service day.
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date('2026-11-23T15:00:00Z'));
	env.DB = memoryD1();
	const s = structuredClone(fixture) as Snapshot;
	// A surname on a slot, to prove only the first name travels.
	s.services[1].slots.tradSound = 'Pat Example';
	await upsertSnapshot(env.DB, s);
});
afterEach(() => vi.useRealTimers());

/** Starts an item as someone and returns its slug. */
async function startNews(locals: App.Locals, title = 'Rehearsal moved') {
	const to = await redirectOf(call(newsList.actions.start, { locals, request: form({ title }) }));
	return to.split('/').pop()!;
}
async function saveNews(
	locals: App.Locals,
	slug: string,
	o: { audience: string; body?: string; publish?: boolean; title?: string }
) {
	return call(newsEditor.actions.save, {
		locals,
		params: { slug },
		request: form({
			title: o.title ?? 'Rehearsal moved',
			body: o.body ?? 'Thursday at 7.',
			audience: o.audience,
			pinUntil: '',
			note: 'Wrote it',
			baseUpdatedAt: '',
			...(o.publish ? { publish: '1' } : {})
		})
	});
}
/** A published item for an audience, written by a coordinator. */
async function postNews(audience: string, title: string) {
	const slug = await startNews(coordinator(), title);
	await saveNews(coordinator(), slug, { audience, publish: true, title });
	return slug;
}

describe('the two roles', () => {
	it('are grant roles with plain labels and the capabilities the plan names', () => {
		expect(can(['guest', 'worship'], 'worship.enter')).toBe(true);
		expect(can(['guest', 'worship'], 'team.news', 'worship')).toBe(false);
		expect(can(['guest', 'worship'], 'worship.guides')).toBe(false);
		expect(can(['guest', 'worshipLead'], 'team.news', 'worship')).toBe(true);
		expect(can(['guest', 'worshipLead'], 'worship.guides')).toBe(true);
		// Neither may touch the rota, people, enquiries, health or the wider editors.
		for (const r of ['worship', 'worshipLead'] as AnyRole[])
			for (const cap of [
				'team.enter',
				'rota.read',
				'rota.edit',
				'roster.edit',
				'setup.edit',
				'enquiries.read',
				'health.read',
				'staff.overview',
				'report.read',
				'news.edit',
				'guides.edit',
				'pages.edit',
				'media.upload',
				'roles.manage'
			] as const)
				expect(can(['guest', r], cap), `${r} ${cap}`).toBe(false);
		expect(CAPABILITY_NAMES).toContain('worship.enter');
	});

	it('grant on the real table (the rebuilt CHECK), and sign in off the Roster as a guest', async () => {
		const r = await grantRole(
			env.DB,
			{ subject: 'wendy@example.org', kind: 'email', role: 'worshipLead', name: 'Wendy Singer' },
			'Sam'
		);
		expect(r.ok).toBe(true);
		const a = await accessByEmail(env.DB, 'wendy@example.org', undefined);
		expect(a?.role).toBe('guest');
		expect(a?.roles).toEqual(['guest', 'worship:lead', 'worship:member']);
		expect(landingFor(a!)).toBe('/worship-team');
		const bad = await grantRole(
			env.DB,
			{ subject: 'x@example.org', kind: 'email', role: 'boss', name: 'X' },
			'Sam'
		);
		expect(bad).toEqual({ ok: false, reason: 'bad-role' });
	});

	it('a worship team guest lands on /worship-team, not /admin/staff, and (team) pages send them there', async () => {
		const a = accessFor({
			email: 'band@example.org',
			person: null,
			coordinatorsText: '',
			adminEmailsText: '',
			grants: ['worship'],
			grantName: 'Quinn Singer'
		});
		expect(a?.role).toBe('guest');
		expect(landingFor(a!)).toBe('/worship-team');
		// Church staff and editors keep theirs.
		expect(landingFor({ role: 'guest', roles: ['guest', 'viewer'] })).toBe('/admin/staff');
		expect(landingFor({ role: 'guest', roles: ['guest', 'editor'] })).toBe('/admin/content');
		expect(
			await redirectOf(Promise.resolve().then(() => requireRole(band(), 'volunteer', url('/my'))))
		).toBe('/worship-team');
		expect(
			await redirectOf(call(teamLayout.load, { locals: band(), url: url('/my/checklist') }))
			// With the one line saying why (flow audit 2026-12-11): never a silent bounce.
		).toBe('/worship-team?shut=rota');
		// /admin itself: the worship leader has no rota overview.
		expect(await redirectOf(call(adminHome.load, { locals: lead() }))).toBe('/worship-team');
	});

	it('a volunteer or leader with a worship grant gets the workspace too', () => {
		const v = as('volunteer', ['worship']);
		expect(can(v.roles, 'worship.enter')).toBe(true);
		expect(can(v.roles, 'team.enter')).toBe(true);
		expect(landingFor({ role: 'volunteer', roles: v.roles })).toBe('/my');
		expect(can(as('coordinator', []).roles, 'worship.enter')).toBe(true);
		expect(can(volunteer().roles, 'worship.enter')).toBe(false);
	});

	it('the worship leader may open the news and guide editors; the band may not', () => {
		expect(can(lead().roles, 'admin.enter')).toBe(true);
		expect(can(band().roles, 'admin.enter')).toBe(false);
	});
});

describe('/worship-team', () => {
	it('is closed to an AV volunteer without a grant and to church staff; signed out goes to sign in', async () => {
		expect(await status(call(worshipLayout.load, { locals: volunteer() }))).toBe(403);
		expect(await status(call(worshipLayout.load, { locals: as('guest', ['viewer']) }))).toBe(403);
		expect(await status(call(worshipLayout.load, { locals: as('guest', ['editor']) }))).toBe(403);
		const signedOut = { ...band(), user: null, rota: null, role: null, roles: [] } as App.Locals;
		expect(await status(call(worshipLayout.load, { locals: signedOut }))).toBe('redirect');
		for (const l of [band(), lead(), coordinator(), as('volunteer', ['worship'])])
			expect(await status(call(worshipLayout.load, { locals: l }))).toBe('ok');
	});

	it("the home reads the person's own dates and never contact, away or Roster data", async () => {
		const data = await call(worshipHome.load, { locals: band() });
		expect(data.week.date).toBeTruthy();
		expect(data.orderHref).toBe('/my/schedule/next?tab=order');
		expect(Array.isArray(data.more)).toBe(true);
		const everything = JSON.stringify(data);
		for (const leak of ['example.com', 'Example', 'Riley', '@', 'Text message', 'maxPerMonth'])
			expect(everything, leak).not.toContain(leak);
	});

	it('the order page cuts every name to a first name and marks nothing as yours', async () => {
		const data = await loadWorshipOrder(env.DB, '2026-11-29');
		expect(data.mine).toEqual([]);
		expect(data.served).toEqual([]);
		const team = [...(data.teams.Traditional ?? []), ...(data.teams.Contemporary ?? [])];
		expect(team.length).toBeGreaterThan(0);
		expect(team.every((m: { you: boolean }) => !m.you)).toBe(true);
		expect(team.map((m: { name: string }) => m.name)).toContain('Pat');
		expect(JSON.stringify(data)).not.toContain('Example');
	});

	it('firstName keeps the first word only', () => {
		expect(firstName('Sam K')).toBe('Sam');
		expect(firstName('  Pat  Example ')).toBe('Pat');
		expect(firstName('')).toBe('');
	});
});

describe('worship news', () => {
	it('fitsReader: worship readers and leaders see worship items, AV volunteers do not', async () => {
		const slug = await postNews('worship', 'Choir night');
		const all = await postNews('all', 'Everyone');
		const sound = await postNews('Sound', 'Sound only');
		const seen = async (l: App.Locals) => {
			const reader = await readerFor(env.DB, l.rota, l.roles, TODAY);
			return (await newsFor(env.DB, reader, personKey(l), TODAY)).map((n) => n.slug);
		};
		expect(await seen(band())).toEqual(expect.arrayContaining([slug, all]));
		expect(await seen(band())).not.toContain(sound);
		expect(await seen(lead())).toContain(slug);
		expect(await seen(coordinator())).toEqual(expect.arrayContaining([slug, all, sound]));
		expect(await seen(as('volunteer', ['worship']))).toContain(slug);
		const av = await seen(volunteer());
		expect(av).toContain(all);
		expect(av).not.toContain(slug);
		// A guest named like a Roster person borrows none of that person's jobs.
		const impostor = as('guest', ['worship'], { rota: 'Pat' });
		const reader = await readerFor(env.DB, impostor.rota, impostor.roles, TODAY);
		expect([...reader.jobs, ...reader.services]).toEqual([]);
		expect(fitsReader('Sound', reader)).toBe(false);
	});

	it('/worship-team/news lists them and keeps the New marker per person, not per name', async () => {
		const slug = await postNews('worship', 'Choir night');
		const first = await call(worshipNews.load, { locals: band() });
		expect(first.items.map((i: { slug: string }) => i.slug)).toContain(slug);
		expect(first.items.find((i: { slug: string }) => i.slug === slug).unread).toBe(true);
		const again = await call(worshipNews.load, { locals: band() });
		expect(again.items.find((i: { slug: string }) => i.slug === slug).unread).toBe(false);
		// Another guest with the same typed name still has it unread: keyed by sign-in id.
		const twin = as('guest', ['worship'], { id: 'u-2' });
		const other = await call(worshipNews.load, { locals: twin });
		expect(other.items.find((i: { slug: string }) => i.slug === slug).unread).toBe(true);
	});

	it('the news editors are closed to the band and open to the worship leader', async () => {
		expect(await status((async () => call(newsList.load, { locals: band() }))())).toBe(403);
		// The old address only forwards now (after the same check): the list is on the worship page.
		expect(await status((async () => call(newsList.load, { locals: lead() }))())).toBe('redirect');
		const worshipLead = await call(worshipNews.load, { locals: lead() });
		expect(worshipLead.manage).toBeDefined();
		// The band and everyone who may not write news get no list in their data at all.
		expect('manage' in (await call(worshipNews.load, { locals: band() }))).toBe(false);
		expect(
			await status(call(newsList.actions.start, { locals: band(), request: form({ title: 'x' }) }))
		).toBe(403);
	});

	it('the worship leader posts for the Worship team only, and is refused everywhere else', async () => {
		expect(newsLimitedToTeams(lead().roles)).toBe(true);
		expect(newsLimitedToTeams(coordinator().roles)).toBe(false);
		// A new item starts for the worship audience.
		const mine = await startNews(lead(), 'Choir night');
		const doc = await getBySlug(env.DB, 'announcement', mine);
		expect((doc!.meta as { audience: string }).audience).toBe('worship');
		// Save and publish for the worship audience.
		await saveNews(lead(), mine, { audience: 'worship', publish: true });
		expect((await getBySlug(env.DB, 'announcement', mine))!.status).toBe('published');
		// The audience cannot be changed to anyone else.
		for (const audience of ['all', 'Sound', 'Traditional'])
			expect(await status(saveNews(lead(), mine, { audience }))).toBe(403);
		// An item for another audience cannot be opened, saved, published, archived or restored.
		const other = await postNews('all', 'For everyone');
		expect(await status(call(newsEditor.load, { locals: lead(), params: { slug: other } }))).toBe(
			403
		);
		expect(await status(saveNews(lead(), other, { audience: 'worship' }))).toBe(403);
		for (const action of ['publish', 'archive', 'unarchive'] as const)
			expect(
				await status(call(newsEditor.actions[action], { locals: lead(), params: { slug: other } }))
			).toBe(403);
		expect(
			await status(
				call(newsEditor.actions.restore, {
					locals: lead(),
					params: { slug: other },
					request: form({ revision: '1' })
				})
			)
		).toBe(403);
		const untouched = await getBySlug(env.DB, 'announcement', other);
		expect((untouched!.meta as { audience: string }).audience).toBe('all');
		expect(untouched!.status).toBe('published');
		// The list shows only worship items.
		const list = (await call(worshipNews.load, { locals: lead() })).manage;
		const slugs = list.items.map((i: { slug: string }) => i.slug);
		expect(slugs).toContain(mine);
		expect(slugs).not.toContain(other);
		// The editor offers only the worship audience.
		const open = await call(newsEditor.load, { locals: lead(), params: { slug: mine } });
		expect(open.audiences.map((a: { value: string }) => a.value)).toEqual(['worship']);
	});

	it('an old version for another audience cannot be brought back by the worship leader', async () => {
		const slug = await startNews(lead(), 'Choir night');
		const doc = (await getBySlug(env.DB, 'announcement', slug))!;
		// A coordinator once had it for everyone, then it moved to the worship audience.
		await saveDraft(
			env.DB,
			doc.id,
			{ title: 'Choir night', body: 'x', meta: { audience: 'all', pinUntil: null }, note: 'a' },
			'Sam'
		);
		await saveDraft(
			env.DB,
			doc.id,
			{
				title: 'Choir night',
				body: 'y',
				meta: { audience: 'worship', pinUntil: null },
				note: 'b'
			},
			'Sam'
		);
		const revs = await env.DB.prepare(
			`SELECT id, meta FROM document_revisions WHERE document_id = ? ORDER BY id`
		)
			.bind(doc.id)
			.all<{ id: number; meta: string }>();
		const allRev = revs.results.find((r) => JSON.parse(r.meta).audience === 'all')!;
		expect(
			await status(
				call(newsEditor.actions.restore, {
					locals: lead(),
					params: { slug },
					request: form({ revision: String(allRev.id) })
				})
			)
		).toBe(403);
	});

	it('a leader is unchanged: any audience, any item', async () => {
		const slug = await startNews(coordinator(), 'Anything');
		expect(await status(saveNews(coordinator(), slug, { audience: 'Sound' }))).toBe('ok');
		expect(await status(saveNews(coordinator(), slug, { audience: 'worship' }))).toBe('ok');
		expect(canEditNewsFor(coordinator().roles, 'all')).toBe(true);
		expect(canEditNewsFor(lead().roles, 'worship')).toBe(true);
		expect(canEditNewsFor(lead().roles, 'all')).toBe(false);
		expect(canEditNewsFor(band().roles, 'worship')).toBe(false);
	});
});

describe('Band and booth guides', () => {
	let sound: { id: string; slug: string };
	let band1: { id: string; slug: string };
	let soundChild: { id: string; slug: string };

	beforeEach(async () => {
		const mk = async (title: string, area: string, parentId: string | null = null) => {
			const r = await createPage(env.DB, { title, area, body: 'Text.', parentId }, 'Sam');
			if (!r.ok) throw new Error('page');
			return { id: r.page.id, slug: r.page.slug };
		};
		sound = await mk('Sound desk', 'sound');
		soundChild = await mk('Desk basics', 'sound', sound.id);
		band1 = await mk('Soundcheck', 'worship');
	});

	const guideForm = (o: Record<string, string>) =>
		form({ title: 'Mic technique', summary: '', area: 'worship', note: 'Wrote it', ...o });
	/** A save of an existing guide, opened at its current version (the editor's stale check). */
	const saveForm = async (id: string, o: Record<string, string>) =>
		guideForm({ baseUpdatedAt: (await getPageById(env.DB, id))!.updatedAt, ...o });

	it('worship roles read every guide; guide editing needs worship.guides', async () => {
		expect(can(band().roles, 'guides.read')).toBe(true);
		const page = await call(guideRead.load, {
			locals: band(),
			params: { slug: band1.slug },
			parent: async () => ({ tree: [] })
		});
		expect(page.canEdit).toBe(false);
		const leadPage = await call(guideRead.load, {
			locals: lead(),
			params: { slug: band1.slug },
			parent: async () => ({ tree: [] })
		});
		expect(leadPage.canEdit).toBe(true);
		const soundPage = await call(guideRead.load, {
			locals: lead(),
			params: { slug: sound.slug },
			parent: async () => ({ tree: [] })
		});
		expect(soundPage.canEdit).toBe(false);
		expect(await status(call(guideEditor.load, { locals: band(), params: { id: band1.id } }))).toBe(
			403
		);
		expect(await status(call(guideList.load, { locals: band() }))).toBe(403);
	});

	it('pure rules: area, subtree and limits', () => {
		const pages = [
			{ id: 'a', parentId: null, area: 'worship' },
			{ id: 'b', parentId: 'a', area: 'worship' },
			{ id: 'c', parentId: 'a', area: 'sound' }
		];
		expect(subtreeOf(pages, 'a').map((p) => p.id)).toEqual(['a', 'b', 'c']);
		expect(canTouchSubtree(lead().roles, pages, 'b')).toBe(true);
		expect(canTouchSubtree(lead().roles, pages, 'a')).toBe(false);
		expect(canTouchSubtree(lead().roles, pages, 'zzz')).toBe(false);
		expect(canTouchSubtree(coordinator().roles, pages, 'a')).toBe(true);
		expect(canEditGuideIn(lead().roles, 'worship')).toBe(true);
		expect(canEditGuideIn(lead().roles, 'sound')).toBe(false);
		expect(canEditGuideIn(lead().roles, '')).toBe(false);
		expect(guidesLimitedToWorship(lead().roles)).toBe(true);
		expect(guidesLimitedToWorship(coordinator().roles)).toBe(false);
	});

	it('the worship leader edits a worship guide and creates one, and nothing else', async () => {
		// Open and save a worship guide.
		const open = await call(guideEditor.load, { locals: lead(), params: { id: band1.id } });
		expect(open.limited).toBe(true);
		expect(
			await status(
				call(guideEditor.actions.save, {
					locals: lead(),
					params: { id: band1.id },
					request: await saveForm(band1.id, { title: 'Soundcheck and line check' })
				})
			)
		).toBe('ok');
		expect((await getPageById(env.DB, band1.id))!.title).toBe('Soundcheck and line check');
		// Create a new worship guide.
		const to = await redirectOf(
			call(guideEditor.actions.create, {
				locals: lead(),
				request: guideForm({ title: 'Monitors' })
			})
		);
		const made = await getPageById(env.DB, to.split('/').pop()!);
		expect(made!.area).toBe('worship');
		// Refused: another area on create, on save (moving it out), on a guide outside the area.
		expect(
			await status(
				call(guideEditor.actions.create, {
					locals: lead(),
					request: guideForm({ title: 'Sneaky', area: 'sound' })
				})
			)
		).toBe(403);
		expect(
			await status(
				call(guideEditor.actions.create, {
					locals: lead(),
					request: guideForm({ title: 'Sneaky', area: '' })
				})
			)
		).toBe(403);
		expect(
			await status(
				call(guideEditor.actions.save, {
					locals: lead(),
					params: { id: band1.id },
					request: await saveForm(band1.id, { area: 'sound' })
				})
			)
		).toBe(403);
		expect((await getPageById(env.DB, band1.id))!.area).toBe('worship');
		expect(await status(call(guideEditor.load, { locals: lead(), params: { id: sound.id } }))).toBe(
			403
		);
		expect(
			await status(
				call(guideEditor.actions.save, {
					locals: lead(),
					params: { id: sound.id },
					request: await saveForm(sound.id, { area: 'worship', title: 'Taken over' })
				})
			)
		).toBe(403);
		expect((await getPageById(env.DB, sound.id))!.title).toBe('Sound desk');
		// A new worship guide may not go under another team's guide.
		expect(
			await status(
				call(guideEditor.actions.create, {
					locals: lead(),
					request: guideForm({ title: 'Under sound', parentId: sound.id })
				})
			)
		).toBe(403);
		// The editor for a new guide offers only worship pages as parents and only that area.
		const fresh = await call(guideEditor.load, { locals: lead(), params: { id: 'new' } });
		expect(fresh.choices.map((c: { id: string }) => c.id)).not.toContain(sound.id);
		expect(fresh.limited).toBe(true);
	});

	it('the list, move, archive and restore stay inside the worship area', async () => {
		const list = await call(guideList.load, { locals: lead() });
		const ids = list.rows.map((r: { page: { id: string } }) => r.page.id);
		expect(ids).toContain(band1.id);
		expect(ids).not.toContain(sound.id);
		// Archive and move: another team's guide, or a worship guide with theirs below it, is refused.
		for (const id of [sound.id, soundChild.id])
			expect(
				await status(call(guideList.actions.archive, { locals: lead(), request: form({ id }) }))
			).toBe(403);
		expect(
			await status(
				call(guideList.actions.move, {
					locals: lead(),
					request: form({ id: band1.id, parent: sound.id, place: 'end' })
				})
			)
		).toBe(403);
		expect(
			await status(
				call(guideList.actions.move, {
					locals: lead(),
					request: form({ id: sound.id, parent: '', place: 'end' })
				})
			)
		).toBe(403);
		expect((await getPageById(env.DB, band1.id))!.parentId).toBeNull();
		// A worship guide archives and comes back.
		expect(
			await status(
				call(guideList.actions.archive, { locals: lead(), request: form({ id: band1.id }) })
			)
		).toBe('ok');
		expect((await getPageById(env.DB, band1.id))!.archivedAt).not.toBeNull();
		expect(
			await status(
				call(guideList.actions.restore, { locals: lead(), request: form({ id: band1.id }) })
			)
		).toBe('ok');
		// A coordinator archives anything.
		expect(
			await status(
				call(guideList.actions.archive, { locals: coordinator(), request: form({ id: sound.id }) })
			)
		).toBe('ok');
	});

	it('history: only worship guides, and no version from another area comes back', async () => {
		expect(
			await status(call(guideHistory.load, { locals: lead(), params: { id: sound.id } }))
		).toBe(403);
		expect(
			await status(call(guideHistory.load, { locals: lead(), params: { id: band1.id } }))
		).toBe('ok');
		// Versions are what was published, so the area change goes live through Publish.
		// The worship guide was once in the sound area: that version stays out of reach.
		await call(guideEditor.actions.publish, {
			locals: coordinator(),
			params: { id: band1.id },
			request: await saveForm(band1.id, { area: 'sound', title: 'Old life' })
		});
		await call(guideEditor.actions.publish, {
			locals: coordinator(),
			params: { id: band1.id },
			request: await saveForm(band1.id, { area: 'worship', title: 'Soundcheck' })
		});
		const revs = await env.DB.prepare(
			`SELECT id, meta FROM wiki_revisions WHERE page_id = ? ORDER BY id`
		)
			.bind(band1.id)
			.all<{ id: number; meta: string }>();
		const soundRev = revs.results.find((r) => JSON.parse(r.meta).area === 'sound')!;
		expect(
			await status(
				call(guideHistory.actions.restore, {
					locals: lead(),
					params: { id: band1.id },
					request: form({ rev: String(soundRev.id) })
				})
			)
		).toBe(403);
		expect((await getPageById(env.DB, band1.id))!.area).toBe('worship');
	});

	it('the worship team reading the guides sees the area like any other', async () => {
		const page = await getPageBySlug(env.DB, band1.slug);
		expect(page!.area).toBe('worship');
	});
});

describe('worship courses', () => {
	const course = (slug: string, team?: 'worship') => ({
		kind: 'course',
		slug,
		title: slug === 'band-and-booth' ? 'Band and booth' : 'Booth basics',
		body: '',
		meta: {
			summary: 'A short course.',
			job: null,
			...(team ? { team } : {}),
			level: 'Beginner',
			order: 0,
			lessons: [{ id: 'one', guide: `learn/${slug}/one`, minutes: 5, links: [] }],
			quiz: {
				passMark: 50,
				questions: [
					{ id: 'q1', prompt: 'Which?', choices: ['This', 'That'], answer: 0, why: 'Yes.' }
				]
			}
		}
	});
	beforeEach(async () => {
		for (const c of [course('band-and-booth', 'worship'), course('booth-basics')]) {
			const made = await createDocument(env.DB, c, 'Sam');
			if (!made.ok) throw new Error('course');
			await publish(env.DB, made.doc.id, 'Sam');
		}
	});

	it('team: worship groups under Worship team', async () => {
		expect(courseTeam('band-and-booth', null, 'worship')).toBe('worship');
		expect(courseTeam('booth-basics', null)).toBe('tech');
		const groups = groupByTeam([
			{ team: 'tech' as const },
			{ team: 'worship' as const },
			{ team: 'creative' as const }
		]);
		expect(groups.map((g) => g.label)).toEqual(['Sunday tech', 'Creative team', 'Worship team']);
		const live = await liveCourse(env.DB, 'band-and-booth');
		expect(live!.meta.team).toBe('worship');
	});

	it('worship-only readers see the worship course and no other; the team sees all', async () => {
		const slugs = (r: { items: { kind: string; id: string }[] }) =>
			r.items.filter((i) => i.kind === 'course').map((i) => i.id.slice(7));
		const home = await call(coursesPage.load, { locals: band() });
		expect(slugs(home)).toEqual(['band-and-booth']);
		expect(home.items.some((i: { kind: string }) => i.kind === 'practice')).toBe(false);
		expect(academyTabs(band().roles).map((t) => t.href)).not.toContain('/my/learn/paths');
		const team = await call(coursesPage.load, { locals: volunteer() });
		expect(slugs(team).sort()).toEqual(['band-and-booth', 'booth-basics']);
		expect(academyTabs(volunteer().roles).map((t) => t.href)).toContain('/my/learn/paths');
		// The Academy home gives a worship-only reader their course and nothing from the rota.
		const guestHome = await call(learnHome.load, { locals: band(), url: url('/my/learn') });
		expect(guestHome.jobs).toEqual([]);
		expect(guestHome.step).toBeNull();
		expect(guestHome.start?.slug).toBe('band-and-booth');
		const mine = await call(learnHome.load, { locals: volunteer(), url: url('/my/learn') });
		expect(mine.start).not.toBeNull();
		expect(mine.jobs.length).toBeGreaterThan(0);
		expect(courseVisibleTo(band().roles, (await liveCourse(env.DB, 'booth-basics'))!)).toBe(false);
		expect(await liveCourseFor(env.DB, band().roles, 'booth-basics')).toBeNull();
		expect(
			await status(call(coursePage.load, { locals: band(), params: { course: 'booth-basics' } }))
		).toBe(404);
		expect(
			await status(call(coursePage.load, { locals: band(), params: { course: 'band-and-booth' } }))
		).toBe('ok');
		expect(
			await status(
				call(quizPage.actions.default, {
					locals: band(),
					params: { course: 'booth-basics' },
					request: form({ 'q:q1': '0' })
				})
			)
		).toBe(404);
	});

	it('the courses open to the worship roles through the team layout; the rest of /my does not', async () => {
		for (const p of [
			'/my/learn',
			'/my/learn/library',
			'/my/learn/c/band-and-booth',
			'/wiki',
			// Their own notifications.
			'/my/for-you'
		])
			expect(await status(call(teamLayout.load, { locals: band(), url: url(p) })), p).toBe('ok');
		// Team news opens for them since the flow audit (2026-12-11, news.read); the rest stays shut.
		for (const p of ['/my/learn/paths', '/my/learn/c', '/my'])
			expect(await status(call(teamLayout.load, { locals: band(), url: url(p) })), p).toBe(
				'redirect'
			);
		// Church staff have no courses.
		expect(
			await status(
				call(teamLayout.load, { locals: as('guest', ['viewer']), url: url('/my/learn') })
			)
		).toBe('redirect');
	});

	it('progress is the guest own, keyed by sign-in id, never by the name they were given', async () => {
		// A guest typed in as "Pat" (a name on the Roster) records a quiz pass.
		const guest = as('guest', ['worship'], { rota: 'Pat', id: 'u-guest' });
		expect(personKey(guest)).toBe('guest:u-guest');
		expect(personKey(volunteer())).toBe('Pat');
		// Opening the exam makes the guest's own draw; the submit marks that draw.
		const opened = await call(quizPage.load, {
			locals: guest,
			params: { course: 'band-and-booth' }
		});
		const out = await call(quizPage.actions.default, {
			locals: guest,
			params: { course: 'band-and-booth' },
			request: form({ draw: opened.drawId, 'q:q1': '0' })
		});
		expect(out.marked.passed).toBe(true);
		expect(await attempts(env.DB, 'guest:u-guest')).toHaveLength(1);
		expect(await attempts(env.DB, 'Pat')).toHaveLength(0);
		// And the quiz page shows only their own result.
		const mineView = await call(quizPage.load, {
			locals: guest,
			params: { course: 'band-and-booth' }
		});
		expect(mineView.passed).toBe(true);
		const patView = await call(quizPage.load, {
			locals: volunteer(),
			params: { course: 'band-and-booth' }
		});
		expect(patView.passed).toBe(false);
	});
});

describe('search and For you for the worship team', () => {
	it('search.json gives a worship guest worship things and nothing from the rota, people or enquiries', async () => {
		await postNews('worship', 'Choir night');
		await postNews('Sound', 'Sound only secret');
		await createPage(env.DB, { title: 'Soundcheck', area: 'worship', body: 'Line check.' }, 'Sam');
		const res = await search.GET({ locals: band(), url: url('/search.json') } as never);
		const index = (await res.json()) as { items: { kind: string; href: string }[] };
		const text = JSON.stringify(index);
		const kinds = new Set(index.items.map((i: { kind: string }) => i.kind));
		// People are in the directory the worship team now has (names only: the leak list below holds).
		expect(kinds.has('sunday')).toBe(false);
		expect(kinds.has('shoot')).toBe(false);
		for (const leak of [
			'example.com',
			// (A Roster first name may appear: the worship team has the directory since 2026-12-09.)
			'Sound only secret',
			'/admin/schedule',
			'/admin/people',
			'/admin/enquiries',
			'/admin/health',
			'/admin/roster'
		])
			expect(text, leak).not.toContain(leak);
		const hrefs = index.items.map((i: { href: string }) => i.href);
		expect(hrefs).toEqual(expect.arrayContaining(['/worship-team', '/worship-team/news']));
		expect(text).toContain('Choir night');
		expect(text).toContain('/worship-team/news#');
		expect(text).toContain('Soundcheck');
		expect(hrefs).not.toContain('/my/checklist');
		// No "Write worship news" for the band; the worship leader gets it.
		expect(hrefs).not.toContain('/admin/news');
		const leadIndex = (await (
			await search.GET({ locals: lead(), url: url('/search.json') } as never)
		).json()) as { items: { href: string }[] };
		expect(JSON.stringify(leadIndex)).toContain('Write worship news');
		expect(leadIndex.items.map((i: { href: string }) => i.href)).not.toContain('/admin/schedule');
	});

	it('an AV volunteer does not find worship news; a volunteer with the grant does', async () => {
		await postNews('worship', 'Choir night');
		const find = async (l: App.Locals) =>
			JSON.stringify(
				await buildSearchIndex(env.DB, {
					roles: l.roles,
					rota: l.onRota ? l.rota : null,
					today: TODAY
				})
			);
		expect(await find(volunteer())).not.toContain('Choir night');
		expect(await find(as('volunteer', ['worship']))).toContain('Choir night');
		expect(await find(as('volunteer', ['worship']))).toContain('/worship-team');
		expect(await find(volunteer())).not.toContain('"/worship-team"');
	});

	it('For you gives a worship guest worship news only, and so a volunteer who has the grant', async () => {
		await postNews('worship', 'Choir night');
		const v = (rota: string, roles: AnyRole[]) => ({
			rota,
			roles,
			today: TODAY,
			now: '2099-01-01T00:00:00.000Z'
		});
		for (const roles of [
			['guest', 'worship'],
			['guest', 'worshipLead']
		] as AnyRole[][]) {
			const guest = await forYou(env.DB, { ...v('Wendy Singer', roles), key: 'guest:u1' });
			expect(guest.items.map((i) => i.kind)).toEqual(['news']);
		}
		const staff = await forYou(env.DB, v('Wendy Singer', ['guest', 'viewer']));
		expect(staff.items).toEqual([]);
		const withGrant = await forYou(env.DB, v('Pat', ['volunteer', 'worship']));
		expect(withGrant.items.map((i) => i.title)).toContain('Choir night');
		const plain = await forYou(env.DB, v('Pat', ['volunteer']));
		expect(plain.items.map((i) => i.title)).not.toContain('Choir night');
	});
});
