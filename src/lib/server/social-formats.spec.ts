// The social desk's format library, playbook and look-back over the real migrations
// (node:sqlite): who may do what (403s on every load and action), that "Plan one this week"
// and "Plan it again" make Idea cards, that a shoot ask is made by the person pressing it with
// the brief from the shot list, and above all that the look-back numbers never reach anyone
// without social.manage. Placeholder names and titles throughout.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { listWeek } from './social';
import { repostIdeas } from './social-lookback';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const formatsPage = await import('../../routes/(team)/my/social/formats/+page.server.js');
const playbookPage = await import('../../routes/(team)/my/social/playbook/+page.server.js');
const lookbackPage = await import('../../routes/(team)/my/social/look-back/+page.server.js');
const boardPage = await import('../../routes/(team)/my/social/+page.server.js');

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = env.DB = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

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
		if (isHttpError(e) || isRedirect(e)) return e.status;
		throw e;
	}
}
const ev = (o: Record<string, unknown>) => o as never;

const vol = locals(['volunteer', 'creative:member']);
const lead = locals(['volunteer', 'creativeLead'], 'Pat Placeholder');
const outsiders: AnyRole[][] = [
	['guest', 'viewer'],
	['volunteer', 'av:member'],
	['guest', 'worship'],
	['guest', 'editor']
];
const THIS_WEEK_ANY = /^\d{4}-\d{2}-\d{2}$/;

describe('the format library page', () => {
	it('lets church staff, the worship team and editors off it (403) on the load and both actions', async () => {
		for (const roles of outsiders) {
			const l = locals(roles);
			expect(await status(() => formatsPage.load(ev({ locals: l, url })))).toBe(403);
			expect(
				await status(() =>
					formatsPage.actions.plan(ev({ locals: l, url, request: form({ id: 'fmt-photo-dump' }) }))
				)
			).toBe(403);
			expect(
				await status(() =>
					formatsPage.actions.shoot(ev({ locals: l, url, request: form({ id: 'fmt-photo-dump' }) }))
				)
			).toBe(403);
		}
	});

	it('shows a volunteer the library without the shoot brief', async () => {
		const data = (await formatsPage.load(ev({ locals: vol, url }))) as {
			canManage: boolean;
			week: string;
			formats: { id: string; brief: string; shots: string[] }[];
		};
		expect(data.canManage).toBe(false);
		expect(data.week).toMatch(THIS_WEEK_ANY);
		expect(data.formats).toHaveLength(8);
		expect(data.formats.every((f) => f.brief === '' && f.shots.length > 0)).toBe(true);
		const manager = (await formatsPage.load(ev({ locals: lead, url }))) as typeof data;
		expect(manager.canManage).toBe(true);
		expect(manager.formats[0].brief).toContain('Shots:');
	});

	it('plans one this week as an Idea card with its format_key (any volunteer)', async () => {
		const r = await formatsPage.actions.plan(
			ev({ locals: vol, url, request: form({ id: 'fmt-sermon-clip' }) })
		);
		expect(r).toEqual({ planned: 'Full-frame sermon clip' });
		const row = await db
			.prepare(`SELECT week, format, state, format_key, created_by FROM social_posts`)
			.first<{
				week: string;
				format: string;
				state: string;
				format_key: string;
				created_by: string;
			}>();
		expect(row).toMatchObject({
			format: 'clip',
			state: 'idea',
			format_key: 'fmt-sermon-clip',
			created_by: 'Sam Placeholder'
		});
		expect((await listWeek(db, row!.week)).map((p) => p.formatKey)).toEqual(['fmt-sermon-clip']);
	});

	it('refuses a format id that is not in the library (no title taken from the form)', async () => {
		const r = await formatsPage.actions.plan(
			ev({ locals: vol, url, request: form({ id: 'nope', title: 'Made up' }) })
		);
		expect(r).toMatchObject({ status: 400 });
		expect(
			(await db.prepare(`SELECT count(*) AS n FROM social_posts`).first<{ n: number }>())!.n
		).toBe(0);
	});

	it('lets only social.manage ask for a shoot, made by the person pressing it, brief from the shots', async () => {
		const ask = form({
			id: 'fmt-photo-dump',
			date: '2026-12-20',
			start: '10:00',
			endTime: '11:30',
			place: 'The hall',
			kind: 'photo',
			needs: '2',
			createdBy: 'Somebody Else'
		});
		expect(
			await status(() => formatsPage.actions.shoot(ev({ locals: vol, url, request: ask })))
		).toBe(403);
		const r = await formatsPage.actions.shoot(ev({ locals: lead, url, request: ask }));
		expect(r).toMatchObject({ asked: 'Photo dump' });
		const s = await db
			.prepare(`SELECT title, kind, needs, brief, created_by FROM shoots`)
			.first<{ title: string; kind: string; needs: number; brief: string; created_by: string }>();
		expect(s).toMatchObject({ kind: 'photo', needs: 2, created_by: 'Pat Placeholder' });
		expect(s!.brief).toContain('- A wide of the room before it fills');
		const audited = await db
			.prepare(`SELECT who FROM audit WHERE action = 'social.shoot-ask'`)
			.first<{ who: string }>();
		expect(audited?.who).toBe('Pat Placeholder');
	});

	it('says what is wrong with a shoot form in words and makes nothing', async () => {
		const r = await formatsPage.actions.shoot(
			ev({ locals: lead, url, request: form({ id: 'fmt-photo-dump', date: '', start: '10:00' }) })
		);
		expect(r).toMatchObject({ status: 400, data: { shootMessage: 'Pick the day of the shoot.' } });
		expect((await db.prepare(`SELECT count(*) AS n FROM shoots`).first<{ n: number }>())!.n).toBe(
			0
		);
	});
});

describe('the playbook page', () => {
	it('is for social.read only (403 for everyone else) and carries the playbook lists', async () => {
		for (const roles of outsiders)
			expect(await status(() => playbookPage.load(ev({ locals: locals(roles), url })))).toBe(403);
		const data = (await playbookPage.load(ev({ locals: vol, url }))) as {
			audiences: unknown[];
			voice: unknown[];
			policy: unknown[];
			canManage: boolean;
		};
		expect(data.audiences).toHaveLength(3);
		expect(data.voice).toHaveLength(6);
		expect(data.policy.length).toBeGreaterThan(5);
		expect(data.canManage).toBe(false);
	});
});

describe('the look-back is for social.manage only', () => {
	const post = {
		title: 'Placeholder clip',
		platform: 'instagram',
		postedOn: '2026-11-12',
		views: '4,242',
		note: 'Placeholder note',
		repost: 'on'
	};

	it('refuses the load and EVERY action to a volunteer and to the outsiders (403)', async () => {
		const names = ['month', 'add', 'save', 'repost', 'archive'] as const;
		for (const l of [vol, ...outsiders.map((r) => locals(r))]) {
			expect(await status(() => lookbackPage.load(ev({ locals: l, url, depends() {} })))).toBe(403);
			for (const n of names)
				expect(
					await status(() =>
						lookbackPage.actions[n](
							ev({ locals: l, url, request: form({ id: 'hl-x', month: '2026-11', ...post }) })
						)
					),
					n
				).toBe(403);
		}
	});

	it('lets the poster type a month and a best post, and the numbers come back on their page', async () => {
		const month = await lookbackPage.actions.month(
			ev({
				locals: lead,
				url,
				request: form({ month: '2026-11', viewsPerDay: '1,250', note: 'A calm month' })
			})
		);
		expect(month).toEqual({ saved: 'month' });
		const add = await lookbackPage.actions.add(
			ev({ locals: lead, url, request: form({ month: '2026-11', ...post }) })
		);
		expect(add).toEqual({ saved: 'post' });
		const data = (await lookbackPage.load(
			ev({
				locals: lead,
				url: new URL('https://hub.example/my/social/look-back?month=2026-11'),
				depends() {}
			})
		)) as {
			viewsPerDay: number;
			note: string;
			highlights: { views: number; repost: boolean; title: string }[];
			bars: { data: { value: number }[] };
		};
		expect(data.viewsPerDay).toBe(1250);
		expect(data.note).toBe('A calm month');
		expect(data.highlights).toMatchObject([
			{ title: 'Placeholder clip', views: 4242, repost: true }
		]);
		expect(data.bars.data).toHaveLength(6);
	});

	it('has no likes field anywhere and says problems in plain words', async () => {
		for (const t of ['social_months', 'social_highlights']) {
			const cols = (
				await db.prepare(`PRAGMA table_info(${t})`).all<{ name: string }>()
			).results.map((c) => c.name);
			expect(cols.join(' ')).not.toMatch(/like/i);
		}
		const bad = await lookbackPage.actions.add(
			ev({ locals: lead, url, request: form({ month: '2026-11', ...post, views: 'lots' }) })
		);
		expect(bad).toMatchObject({
			status: 400,
			data: { sheetMessage: 'Views is a whole number, like 1800.' }
		});
	});

	it('archives a best post and keeps the row (never deletes), audited by the person', async () => {
		await lookbackPage.actions.add(
			ev({ locals: lead, url, request: form({ month: '2026-11', ...post }) })
		);
		const id = (await db.prepare(`SELECT id FROM social_highlights`).first<{ id: string }>())!.id;
		await lookbackPage.actions.archive(ev({ locals: lead, url, request: form({ id }) }));
		const row = await db
			.prepare(`SELECT archived_at, archived_by FROM social_highlights WHERE id = ?`)
			.bind(id)
			.first<{ archived_at: string | null; archived_by: string | null }>();
		expect(row?.archived_at).toBeTruthy();
		expect(row?.archived_by).toBe('Pat Placeholder');
		expect(await repostIdeas(db)).toEqual([]);
		const audited = await db
			.prepare(`SELECT detail FROM audit WHERE action LIKE 'social.lookback.%'`)
			.all<{ detail: string }>();
		expect(JSON.stringify(audited.results)).not.toContain('4242');
	});
});

describe('worth reposting reaches the planner as titles only', () => {
	const seed = async () => {
		await lookbackPage.actions.month(
			ev({ locals: lead, url, request: form({ month: '2026-11', viewsPerDay: '9999' }) })
		);
		await lookbackPage.actions.add(
			ev({
				locals: lead,
				url,
				request: form({
					month: '2026-11',
					title: 'Placeholder clip',
					platform: 'both',
					views: '4242',
					note: 'Secret placeholder note',
					repost: 'on'
				})
			})
		);
		await lookbackPage.actions.add(
			ev({
				locals: lead,
				url,
				request: form({
					month: '2026-11',
					title: 'Not for reposting',
					platform: 'both',
					views: '77'
				})
			})
		);
	};

	it('gives a social.read volunteer the title and no number, note or month', async () => {
		await seed();
		const data = await boardPage.load(ev({ locals: vol, url, depends() {} }));
		expect((data as { reposts: unknown[] }).reposts).toEqual([
			{ id: expect.stringMatching(/^hl-/), title: 'Placeholder clip' }
		]);
		const json = JSON.stringify(data);
		expect(json).toContain('Placeholder clip');
		for (const secret of ['4242', '9999', '"77"', 'Secret placeholder note', 'Not for reposting'])
			expect(json, secret).not.toContain(secret);
		expect(json).not.toMatch(/"views"|viewsPerDay|"month"/);
		// The board never carries the numbers for the poster either.
		expect(
			JSON.stringify(await boardPage.load(ev({ locals: lead, url, depends() {} })))
		).not.toContain('4242');
	});

	it('"Plan it again" makes an Idea card from the stored title (any volunteer), never the form', async () => {
		await seed();
		const id = (await repostIdeas(db))[0].id;
		const r = await boardPage.actions.again(
			ev({ locals: vol, url, request: form({ id, week: '2026-11-30', title: 'Made up' }) })
		);
		expect(r).toMatchObject({ added: expect.stringMatching(/^post-/) });
		const posts = await listWeek(db, '2026-11-30');
		expect(posts).toHaveLength(1);
		expect(posts[0]).toMatchObject({
			title: 'Placeholder clip',
			state: 'idea',
			createdBy: 'Sam Placeholder'
		});
	});

	it('refuses an id that is not marked worth reposting, and the outsiders (403)', async () => {
		await seed();
		const other = (await db
			.prepare(`SELECT id FROM social_highlights WHERE repost = 0`)
			.first<{ id: string }>())!.id;
		const r = await boardPage.actions.again(ev({ locals: vol, url, request: form({ id: other }) }));
		expect(r).toMatchObject({ status: 400 });
		for (const roles of outsiders)
			expect(
				await status(() =>
					boardPage.actions.again(ev({ locals: locals(roles), url, request: form({ id: other }) }))
				)
			).toBe(403);
	});
});
