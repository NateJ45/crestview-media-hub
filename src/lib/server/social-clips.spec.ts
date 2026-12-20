// The sermon clip picker over the real migrations (node:sqlite): the week's sermon, clip marks,
// the preacher's OK and the guard it puts on Ready, one post per mark, the shoot draft, and who
// may do what (403s). Placeholder names, links and lines throughout.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { shotListFor } from '#lib/social.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getShoot, listShoots } from './shoots';
import {
	addClip,
	archiveClip,
	clipToPost,
	countClipsWaiting,
	getClip,
	getSermon,
	giveOk,
	listClips,
	listClipsOkd,
	listClipsWaiting,
	okByClip,
	setSermon,
	takeBackOk
} from './social-clips';
import { addPost, archivePost, draftShoot, getPost, movePost } from './social';

const env: { DB: ReturnType<typeof memoryD1>; MEDIA: R2Bucket; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	MEDIA: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const boardPage = await import('../../routes/(team)/my/social/+page.server.js');
const postPage = await import('../../routes/(team)/my/social/[id]/+page.server.js');
const clipsPage = await import('../../routes/(admin)/admin/clips/+page.server.js');

// The loads return data or (for a redirect) nothing: read them as data.
type Loaded<F extends (...a: never[]) => unknown> = Exclude<Awaited<ReturnType<F>>, void>;
const loadBoard = async (e: unknown) =>
	(await boardPage.load(e as never)) as Loaded<typeof boardPage.load>;
const loadPost = async (e: unknown) =>
	(await postPage.load(e as never)) as Loaded<typeof postPage.load>;
const staffPage = await import('../../routes/(admin)/admin/staff/+page.server.js');
const { loadClipsOk } = await import('./clips-ok-route.js');
// The clips list the staff page and the old /admin/clips address share (the old address now forwards).
const loadClips = async (_e: unknown) => loadClipsOk(env.DB as never);
/** Where the old address sends a person, or the status it refuses with. */
const forwardOf = async (roles: AnyRole[], path = '/admin/clips') => {
	try {
		await clipsPage.load({
			locals: locals(roles),
			url: new URL(`https://hub.example${path}`)
		} as never);
		return 'no redirect';
	} catch (e) {
		if (isRedirect(e)) return `${e.status} ${e.location}`;
		if (isHttpError(e)) return e.status;
		throw e;
	}
};

const NOW = new Date('2026-12-02T12:00:00Z');
const WEEK = '2026-11-30';
const LINK = 'https://www.youtube.com/watch?v=placeholder0';
const MARK = { start: '12:34', end: '13:10', hook: 'A line that hooks', note: '' };

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	db = env.DB = memoryD1();
});
afterEach(() => vi.useRealTimers());

const mark = async (by = 'Sam Placeholder', raw: Record<string, unknown> = MARK) => {
	const r = await addClip(db, WEEK, raw, by, NOW);
	if (!r.ok) throw new Error(r.problem);
	return r.clip;
};
const auditActions = async () =>
	(await db.prepare(`SELECT action FROM audit ORDER BY id`).all<{ action: string }>()).results.map(
		(r) => r.action
	);

describe('the week sermon', () => {
	it('sets, changes and reads back one link per week', async () => {
		expect(await getSermon(db, WEEK)).toBeNull();
		const r = await setSermon(db, WEEK, { link: LINK, title: 'Placeholder sermon' }, 'Sam', NOW);
		expect(r.ok).toBe(true);
		await setSermon(db, WEEK, { link: 'https://stream.example/live/2', title: '' }, 'Pat', NOW);
		expect(await getSermon(db, WEEK)).toMatchObject({
			link: 'https://stream.example/live/2',
			title: '',
			setBy: 'Pat'
		});
		expect(await getSermon(db, '2026-12-07')).toBeNull();
		expect(await auditActions()).toEqual(['social.sermon', 'social.sermon']);
	});
	it('refuses a link that is not https and stores nothing', async () => {
		expect(await setSermon(db, WEEK, { link: 'http://stream.example/1' }, 'Sam')).toEqual({
			ok: false,
			problem: 'link'
		});
		expect(await getSermon(db, WEEK)).toBeNull();
	});
});

describe('clip marks', () => {
	it('adds, orders by start time and refuses a bad mark', async () => {
		await mark('Sam Placeholder', { ...MARK, start: '20:00', end: '20:30', hook: 'Later' });
		await mark('Pat', { ...MARK, start: '5:00', end: '5:30', hook: 'Earlier' });
		expect((await listClips(db, WEEK)).map((c) => c.hook)).toEqual(['Earlier', 'Later']);
		expect(await addClip(db, WEEK, { ...MARK, end: '12:00' }, 'Sam')).toEqual({
			ok: false,
			problem: 'order'
		});
		expect(await listClips(db, '2026-12-07')).toEqual([]);
	});
	it('lets a person remove their own mark, and social.manage anyone, and keeps the row', async () => {
		const c = await mark('Sam Placeholder');
		expect(await archiveClip(db, c.id, 'Pat', false)).toBe(false);
		expect(await archiveClip(db, c.id, 'Sam Placeholder', false)).toBe(true);
		expect(await listClips(db, WEEK)).toEqual([]);
		const row = await db
			.prepare(`SELECT archived_by FROM social_clips WHERE id = ?`)
			.bind(c.id)
			.first<{ archived_by: string }>();
		expect(row?.archived_by).toBe('Sam Placeholder');
		const d = await mark('Sam Placeholder');
		expect(await archiveClip(db, d.id, 'Pat', true)).toBe(true);
	});
});

describe("the preacher's OK", () => {
	it('is given once and taken back, audited', async () => {
		const c = await mark();
		expect(await giveOk(db, c.id, 'Pastor Placeholder', NOW)).toBe(true);
		expect(await giveOk(db, c.id, 'Pat', NOW)).toBe(false);
		expect((await getClip(db, c.id))!).toMatchObject({ okBy: 'Pastor Placeholder' });
		expect(await takeBackOk(db, c.id, 'Pat', NOW)).toBe(true);
		expect(await takeBackOk(db, c.id, 'Pat', NOW)).toBe(false);
		expect((await getClip(db, c.id))!.okAt).toBeNull();
		expect(await auditActions()).toEqual(['social.clip', 'social.clip-ok', 'social.clip-ok-back']);
	});
	it('lists marks waiting, the ones OKd and counts them', async () => {
		const a = await mark('Sam', { ...MARK, hook: 'One' });
		const b = await mark('Sam', { ...MARK, hook: 'Two', start: '1:00', end: '1:30' });
		await setSermon(db, WEEK, { link: LINK, title: 'Placeholder sermon' }, 'Sam');
		await giveOk(db, a.id, 'Pastor');
		expect(await countClipsWaiting(db)).toBe(1);
		const waiting = await listClipsWaiting(db);
		expect(waiting).toMatchObject([{ id: b.id, link: LINK, sermonTitle: 'Placeholder sermon' }]);
		const given = await listClipsOkd(db);
		expect(given).toMatchObject([{ id: a.id, okBy: 'Pastor' }]);
		expect(await okByClip(db, [a.id, b.id, 'clip-gone'])).toEqual(
			new Map([
				[a.id, true],
				[b.id, false]
			])
		);
	});
});

describe('a mark becomes a post', () => {
	it('makes a Vertical clip idea with the hook as title and caption', async () => {
		const c = await mark('Sam Placeholder', { ...MARK, hook: 'x'.repeat(150) });
		const r = await clipToPost(db, c.id, 'Pat', NOW);
		if (!r.ok) throw new Error(r.problem);
		const p = (await getPost(db, r.postId))!;
		expect(p).toMatchObject({
			week: WEEK,
			format: 'clip',
			state: 'idea',
			clipId: c.id,
			createdBy: 'Pat',
			caption: 'x'.repeat(150),
			maker: null
		});
		expect(p.title.length).toBeLessThanOrEqual(120);
		const listed = (await listClips(db, WEEK))[0];
		expect(listed.post).toEqual({ id: r.postId, state: 'idea', title: p.title });
		expect(await auditActions()).toContain('social.clip-post');
	});
	it('makes at most one post however many people press it', async () => {
		const c = await mark();
		const results = await Promise.all([
			clipToPost(db, c.id, 'Sam', NOW),
			clipToPost(db, c.id, 'Pat', NOW),
			clipToPost(db, c.id, 'Jordan', NOW)
		]);
		expect(results.filter((r) => r.ok)).toHaveLength(1);
		expect(results.filter((r) => !r.ok)).toEqual([
			{ ok: false, problem: 'already' },
			{ ok: false, problem: 'already' }
		]);
		const n = await db
			.prepare(`SELECT COUNT(*) AS n FROM social_posts WHERE clip_id = ?`)
			.bind(c.id)
			.first<{ n: number }>();
		expect(n?.n).toBe(1);
		expect(await clipToPost(db, 'clip-gone', 'Sam')).toEqual({ ok: false, problem: 'missing' });
	});
	it('lets a mark make a new post once its post has been taken off the board', async () => {
		const c = await mark();
		const r = await clipToPost(db, c.id, 'Sam');
		if (!r.ok) throw new Error(r.problem);
		expect(await archivePost(db, r.postId, 'Pat')).toBe(true);
		expect((await listClips(db, WEEK))[0].post).toBeNull();
		expect((await clipToPost(db, c.id, 'Sam')).ok).toBe(true);
	});
});

describe("the preacher's OK guard on the post", () => {
	const clipPost = async () => {
		const c = await mark();
		const r = await clipToPost(db, c.id, 'Sam');
		if (!r.ok) throw new Error(r.problem);
		await movePost(db, r.postId, 'making', 'Sam', false);
		return { clip: c, id: r.postId };
	};

	it('cannot reach Ready or Posted until the OK is given', async () => {
		const { clip, id } = await clipPost();
		expect(await movePost(db, id, 'ready', 'Sam', true)).toEqual({
			ok: false,
			problem: 'needs-ok'
		});
		expect((await getPost(db, id))!.state).toBe('making');
		await giveOk(db, clip.id, 'Pastor');
		expect(await movePost(db, id, 'ready', 'Sam', true)).toMatchObject({ ok: true });
		expect(await movePost(db, id, 'posted', 'Pat', true)).toMatchObject({ ok: true });
	});

	it('drops Ready back to Being made when the OK is taken back, and leaves Posted alone', async () => {
		const first = await clipPost();
		await giveOk(db, first.clip.id, 'Pastor');
		await movePost(db, first.id, 'ready', 'Sam', true);
		await takeBackOk(db, first.clip.id, 'Pastor');
		expect((await getPost(db, first.id))!.state).toBe('making');

		const second = await clipPost();
		await giveOk(db, second.clip.id, 'Pastor');
		await movePost(db, second.id, 'ready', 'Sam', true);
		await movePost(db, second.id, 'posted', 'Pat', true);
		await takeBackOk(db, second.clip.id, 'Pastor');
		expect((await getPost(db, second.id))!.state).toBe('posted');
	});

	it('does not touch posts that are not clips', async () => {
		const r = await addPost(db, WEEK, { title: 'Photos', format: 'photo-dump' }, 'Sam', NOW);
		if (!r.ok) throw new Error(r.problem);
		await movePost(db, r.post.id, 'making', 'Sam', false);
		expect(await movePost(db, r.post.id, 'ready', 'Sam', false)).toMatchObject({ ok: true });
	});
});

describe('asking for a shoot', () => {
	const post = async (format = 'clip') => {
		const r = await addPost(
			db,
			WEEK,
			{ title: 'Sermon clip', format, day: '2026-12-03' },
			'Sam',
			NOW
		);
		if (!r.ok) throw new Error(r.problem);
		return r.post;
	};
	const form = (brief: string) => ({
		title: 'For the post: Sermon clip',
		date: '2026-12-10',
		start: '10:00',
		endTime: '11:00',
		place: 'The hall',
		kind: 'video',
		needs: '1',
		brief
	});

	it('puts a shoot on the shoot board made by the caller, with the shot list as its brief', async () => {
		const p = await post();
		const brief = shotListFor('clip')
			.map((l) => `- ${l}`)
			.join('\n');
		const r = await draftShoot(db, p.id, form(brief), 'Pat', NOW);
		if (!r.ok) throw new Error(r.problem);
		expect(r.shoot).toMatchObject({ createdBy: 'Pat', kind: 'video', needs: 1, status: 'open' });
		for (const line of shotListFor('clip')) expect(r.shoot.brief).toContain(line);
		expect((await getShoot(db, r.shoot.id))!.title).toBe('For the post: Sermon clip');
		expect((await getPost(db, p.id))!.shootId).toBe(r.shoot.id);
		expect(await auditActions()).toContain('social.shoot');
	});

	it('refuses a second draft on the same card, and leaves one shoot', async () => {
		const p = await post();
		expect((await draftShoot(db, p.id, form('One'), 'Pat', NOW)).ok).toBe(true);
		expect(await draftShoot(db, p.id, form('Two'), 'Pat', NOW)).toEqual({
			ok: false,
			problem: 'already'
		});
		expect(await listShoots(db)).toHaveLength(1);
	});

	it('uses the shoot board rules: a bad form makes no shoot and links nothing', async () => {
		const p = await post();
		expect(await draftShoot(db, p.id, { ...form(''), date: '' }, 'Pat')).toEqual({
			ok: false,
			problem: 'date'
		});
		expect(await draftShoot(db, p.id, { ...form(''), needs: '0' }, 'Pat')).toEqual({
			ok: false,
			problem: 'needs'
		});
		expect(await listShoots(db)).toEqual([]);
		expect((await getPost(db, p.id))!.shootId).toBeNull();
		expect(await draftShoot(db, 'post-gone', form(''), 'Pat')).toEqual({
			ok: false,
			problem: 'missing'
		});
	});
});

// ---------- routes: capabilities, 403s, first names ----------

const locals = (roles: AnyRole[], rota = 'Sam Placeholder'): App.Locals => ({
	user: { id: 'u1', email: 'sam@example.com', name: rota },
	rota,
	role: roles[0] as App.Locals['role'],
	roles,
	shared: false,
	onRota: roles[0] === 'volunteer'
});
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/my/social', { method: 'POST', body: f });
};
const url = new URL('https://hub.example/my/social');
async function status(run: () => unknown): Promise<number | 'ok'> {
	try {
		await run();
		return 'ok';
	} catch (e) {
		if (isHttpError(e)) return e.status;
		if (isRedirect(e)) return e.status;
		throw e;
	}
}
const ev = (o: Record<string, unknown>) => o as never;

const NOT_ON_THE_DESK: AnyRole[][] = [
	['guest', 'viewer'],
	['guest', 'worship'],
	['guest', 'editor']
];

describe('who may do what with clips', () => {
	it('keeps church staff, the worship team and editors off the sermon panel (403)', async () => {
		const c = await mark();
		for (const roles of NOT_ON_THE_DESK) {
			const l = locals(roles);
			for (const [name, fields] of [
				['setSermon', { link: LINK, week: WEEK }],
				['addClip', { ...MARK, week: WEEK }],
				['clipToPost', { id: c.id }],
				['removeClip', { id: c.id }]
			] as const) {
				expect(
					await status(() =>
						(boardPage.actions as Record<string, (e: never) => unknown>)[name](
							ev({ locals: l, url, request: form(fields) })
						)
					),
					`${name} as ${roles.join()}`
				).toBe(403);
			}
		}
	});

	it('lets a volunteer set the sermon, mark a clip, make a post and remove their own mark only', async () => {
		const vol = locals(['volunteer', 'creative:member'], 'Jordan Placeholder');
		expect(
			await boardPage.actions.setSermon(
				ev({ locals: vol, url, request: form({ link: LINK, week: WEEK }) })
			)
		).toEqual({ sermonSaved: true });
		expect(
			await boardPage.actions.setSermon(
				ev({ locals: vol, url, request: form({ link: 'http://x.example', week: WEEK }) })
			)
		).toMatchObject({ status: 400 });
		const added = await boardPage.actions.addClip(
			ev({ locals: vol, url, request: form({ ...MARK, week: WEEK }) })
		);
		const id = (added as { clipAdded: string }).clipAdded;
		expect(id).toBeTruthy();
		expect(
			await boardPage.actions.addClip(
				ev({ locals: vol, url, request: form({ ...MARK, end: '', week: WEEK }) })
			)
		).toMatchObject({ status: 400 });
		const made = await boardPage.actions.clipToPost(
			ev({ locals: vol, url, request: form({ id }) })
		);
		expect(made).toHaveProperty('clipPost');
		expect(
			await boardPage.actions.clipToPost(ev({ locals: vol, url, request: form({ id }) }))
		).toMatchObject({ status: 400 });
		// Someone else's mark: not theirs to remove, but a coordinator may.
		const other = await mark('Pat');
		expect(
			await boardPage.actions.removeClip(ev({ locals: vol, url, request: form({ id: other.id }) }))
		).toMatchObject({ status: 400 });
		expect(
			await boardPage.actions.removeClip(
				ev({ locals: locals(['volunteer', 'coordinator']), url, request: form({ id: other.id }) })
			)
		).toEqual({ ok: true });
		expect(
			await boardPage.actions.removeClip(ev({ locals: vol, url, request: form({ id }) }))
		).toEqual({ ok: true });
	});

	it('gives the OK only to clips.approve (staff, leaders, the Creative leader), not to a volunteer', async () => {
		const c = await mark();
		expect(
			await status(() =>
				boardPage.actions.giveOk(
					ev({ locals: locals(['volunteer', 'creative:member']), url, request: form({ id: c.id }) })
				)
			)
		).toBe(403);
		expect(
			await status(() =>
				boardPage.actions.takeBackOk(
					ev({ locals: locals(['volunteer', 'creative:member']), url, request: form({ id: c.id }) })
				)
			)
		).toBe(403);
		for (const roles of [
			['guest', 'viewer'],
			['volunteer', 'coordinator'],
			['volunteer', 'creativeLead']
		] as AnyRole[][]) {
			const r = await boardPage.actions.giveOk(
				ev({ locals: locals(roles, 'Pastor Placeholder'), url, request: form({ id: c.id }) })
			);
			expect(r, roles.join()).toEqual({ ok: true });
			await takeBackOk(db, c.id, 'Pastor');
		}
	});

	it('shows first names only on the panel', async () => {
		await mark('Sam Placeholder');
		await setSermon(db, WEEK, { link: LINK }, 'Pat Placeholder');
		const data = await loadBoard(
			ev({
				locals: locals(['volunteer', 'creative:member'], 'Jordan Placeholder'),
				url: new URL(`https://hub.example/my/social?week=${WEEK}`),
				depends() {}
			})
		);
		const json = JSON.stringify(data);
		expect(json).toContain('"by":"Sam"');
		expect(json).not.toContain('Placeholder');
		expect(data.clips).toHaveLength(1);
		expect(data.canApprove).toBe(false);
	});

	it('marks a clip post that waits for the OK on the board, and clears it once given', async () => {
		const c = await mark();
		await clipToPost(db, c.id, 'Sam');
		const week = new URL(`https://hub.example/my/social?week=${WEEK}`);
		const before = await loadBoard(
			ev({ locals: locals(['volunteer', 'creative:member']), url: week, depends() {} })
		);
		expect(before.posts[0].clipWaiting).toBe(true);
		await giveOk(db, c.id, 'Pastor');
		const after = await loadBoard(
			ev({ locals: locals(['volunteer', 'creative:member']), url: week, depends() {} })
		);
		expect(after.posts[0].clipWaiting).toBe(false);
	});

	it('refuses the post card shoot draft without social.manage (403) and allows the lead', async () => {
		const r = await addPost(db, WEEK, { title: 'Photos', format: 'photo-dump' }, 'Sam', NOW);
		if (!r.ok) throw new Error(r.problem);
		const fields = {
			title: 'For the post: Photos',
			date: '2026-12-10',
			start: '10:00',
			endTime: '',
			place: '',
			kind: 'photo',
			needs: '1',
			brief: 'Brief'
		};
		for (const roles of [['volunteer', 'creative:member'], ...NOT_ON_THE_DESK] as AnyRole[][]) {
			expect(
				await status(() =>
					postPage.actions.shoot(
						ev({ locals: locals(roles), url, params: { id: r.post.id }, request: form(fields) })
					)
				),
				roles.join()
			).toBe(403);
		}
		expect(await listShoots(db)).toEqual([]);
		const lead = locals(['volunteer', 'creativeLead'], 'Pat');
		const made = await postPage.actions.shoot(
			ev({ locals: lead, url, params: { id: r.post.id }, request: form(fields) })
		);
		expect(made).toHaveProperty('shootDrafted');
		expect((await listShoots(db))[0].createdBy).toBe('Pat');
		expect(
			await postPage.actions.shoot(
				ev({ locals: lead, url, params: { id: r.post.id }, request: form(fields) })
			)
		).toMatchObject({ status: 400 });
	});

	it('shows a clip post card its clip, the OK and the shoot, with first names only', async () => {
		const c = await mark('Sam Placeholder');
		await setSermon(db, WEEK, { link: LINK }, 'Sam');
		const made = await clipToPost(db, c.id, 'Sam');
		if (!made.ok) throw new Error(made.problem);
		const card = await loadPost(
			ev({
				locals: locals(['volunteer', 'creative:member'], 'Jordan Placeholder'),
				url,
				params: { id: made.postId },
				depends() {}
			})
		);
		expect(card.clip).toMatchObject({ start: 754, ok: false, by: 'Sam', link: LINK });
		expect(card.canApprove).toBe(false);
		expect(card.shoot).toBeNull();
		expect(card.shootDraft.brief).toContain('For the post: ');
		expect(JSON.stringify(card)).not.toContain('Placeholder');
		const lead = await loadPost(
			ev({
				locals: locals(['volunteer', 'creativeLead']),
				url,
				params: { id: made.postId },
				depends() {}
			})
		);
		expect(lead.canApprove).toBe(true);
	});

	it('gives the OK from the post card to clips.approve only', async () => {
		const c = await mark();
		const made = await clipToPost(db, c.id, 'Sam');
		if (!made.ok) throw new Error(made.problem);
		const args = (l: App.Locals) =>
			ev({ locals: l, url, params: { id: made.postId }, request: form({}) });
		expect(
			await status(() => postPage.actions.giveOk(args(locals(['volunteer', 'creative:member']))))
		).toBe(403);
		expect(
			await status(() =>
				postPage.actions.takeBackOk(args(locals(['volunteer', 'creative:member'])))
			)
		).toBe(403);
		expect(await postPage.actions.giveOk(args(locals(['volunteer', 'creativeLead'])))).toEqual({
			okGiven: true
		});
		expect(await postPage.actions.takeBackOk(args(locals(['volunteer', 'creativeLead'])))).toEqual({
			okTaken: true
		});
	});
});

describe('Clips to OK (was /admin/clips, now Church overview)', () => {
	it('forwards the old address: Church overview for whoever may open it, the Social desk for the Creative leader, 403 for the rest', async () => {
		expect(await forwardOf(['guest', 'viewer'])).toBe('308 /admin/staff#clips');
		expect(await forwardOf(['volunteer', 'coordinator'])).toBe('308 /admin/staff#clips');
		expect(await forwardOf(['guest', 'pastor'])).toBe('308 /admin/staff#clips');
		expect(await forwardOf(['volunteer', 'creativeLead'])).toBe('307 /my/social');
		expect(await forwardOf(['volunteer', 'coordinator'], '/admin/clips?week=2026-11-30')).toBe(
			'308 /admin/staff?week=2026-11-30#clips'
		);
		for (const roles of [
			['volunteer', 'creative:member'],
			['guest', 'worship'],
			['guest', 'editor']
		] as AnyRole[][])
			expect(await forwardOf(roles), roles.join()).toBe(403);
	});

	it('the staff page holds the same two actions and gives them to clips.approve and no one else (403)', async () => {
		expect(Object.keys(staffPage.actions).sort()).toEqual(['giveOk', 'takeBackOk']);
		for (const roles of [
			['volunteer', 'creative:member'],
			['guest', 'worship'],
			['guest', 'editor']
		] as AnyRole[][]) {
			for (const page of [staffPage, clipsPage]) {
				expect(
					await status(() =>
						page.actions.giveOk(ev({ locals: locals(roles), url, request: form({ id: 'x' }) }))
					)
				).toBe(403);
				expect(
					await status(() =>
						page.actions.takeBackOk(ev({ locals: locals(roles), url, request: form({ id: 'x' }) }))
					)
				).toBe(403);
			}
		}
	});

	it('lets church staff give and take back the OK, with the sermon link at the start time', async () => {
		const c = await mark('Sam Placeholder');
		await setSermon(db, WEEK, { link: LINK, title: 'Placeholder sermon' }, 'Sam');
		const staff = locals(['guest', 'viewer'], 'Pastor Placeholder');
		const before = await loadClips(null);
		expect(before.waiting[0].link).toBe(`${LINK}&t=754`);
		expect(JSON.stringify(before)).not.toContain('Placeholder"');
		expect(
			await staffPage.actions.giveOk(ev({ locals: staff, url, request: form({ id: c.id }) }))
		).toEqual({ ok: true });
		const after = await loadClips(null);
		expect(after.waiting).toEqual([]);
		expect(after.given).toMatchObject([{ id: c.id, okBy: 'Pastor' }]);
		expect(
			await staffPage.actions.takeBackOk(ev({ locals: staff, url, request: form({ id: c.id }) }))
		).toEqual({ ok: true });
		expect(
			await staffPage.actions.takeBackOk(ev({ locals: staff, url, request: form({ id: c.id }) }))
		).toMatchObject({ status: 400 });
		// A tab left open on the old build still posts to the old address.
		expect(
			await clipsPage.actions.giveOk(ev({ locals: staff, url, request: form({ id: c.id }) }))
		).toEqual({ ok: true });
	});

	it("the pastor's hook lets /admin/staff through, and only that path beside /admin/clips", async () => {
		const { pastorMayWrite } = await import('../capabilities.js');
		expect(pastorMayWrite('/admin/staff')).toBe(true);
		expect(pastorMayWrite('/admin/staffing')).toBe(false);
		expect(pastorMayWrite('/admin/switches')).toBe(false);
	});
});
