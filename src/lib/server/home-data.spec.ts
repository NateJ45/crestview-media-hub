// What home reads, over the real migrations (node:sqlite) and the fixture rota (placeholder
// names): the privacy rules applied before any module sees a row, and `home_marks` moving
// forward only. Also that the page only builds home while the hub setting teamFocus is on.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { modulesFor } from '#lib/home/index.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { homeNext, loadHomeData, sinceFor, type HomeCtx } from './home-data';
import { getMark, lastVisit, markVisit, moveMarkForward } from './home-marks';
import { getHubSettings, teamFocusOnFor } from './hub-settings';
import { createMedia } from './media';
import { setHidden } from './profiles';
import { addPost, savePost } from './social';

const NOW = new Date('2026-12-02T12:00:00Z');
const TODAY = '2026-12-02';
const WEEK = '2026-11-30';

function memoryR2() {
	const store = new Map<string, unknown>();
	return {
		async put(key: string, bytes: unknown) {
			store.set(key, bytes);
			return {};
		},
		async get(key: string) {
			return store.get(key) ?? null;
		},
		async delete(keys: string | string[]) {
			for (const k of [keys].flat()) store.delete(k);
		}
	} as unknown as R2Bucket;
}

function png(): Uint8Array {
	const b = new Uint8Array(33);
	b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
	const v = new DataView(b.buffer);
	v.setUint32(16, 1200);
	v.setUint32(20, 800);
	return b;
}

let db: ReturnType<typeof memoryD1>;
let bucket: R2Bucket;
beforeEach(async () => {
	db = memoryD1();
	bucket = memoryR2();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

const picture = async (fields: Record<string, unknown> = {}) => {
	const r = await createMedia(
		db,
		bucket,
		{
			name: 'placeholder.png',
			files: [{ width: 1200, bytes: png(), mime: 'image/png' }],
			fields: { alt: 'A placeholder picture', releaseOnFile: true, releaseBy: 'Pat', ...fields }
		},
		'Pat',
		NOW
	);
	if (!r.ok) throw new Error(r.problem);
	return r.media;
};

const ctx = (over: Partial<HomeCtx> = {}): HomeCtx => ({
	rota: 'Sam',
	key: 'Sam',
	roles: ['volunteer', 'creative:member'],
	teams: [{ team: 'creative', level: 'member', derived: true }],
	today: TODAY,
	now: NOW,
	live: false,
	next: null,
	welcome: false,
	setUp: null,
	...over
});

const posted = async (title: string, mediaId?: string) => {
	const r = await addPost(db, WEEK, { title, format: 'quote' }, 'Maker Placeholder', NOW);
	if (!r.ok) throw new Error(r.problem);
	if (mediaId)
		await savePost(db, r.post.id, { ...r.post, media: [mediaId] }, 'Pat', r.post.updatedAt, NOW);
	await db
		.prepare(
			`UPDATE social_posts SET state = 'posted', posted_at = ?, posted_by = 'Pat' WHERE id = ?`
		)
		.bind('2026-12-01T10:00:00.000Z', r.post.id)
		.run();
	return r.post.id;
};

describe('new people are welcomed only when the directory shows them', () => {
	it('leaves out hidden profiles, people off the directory and the viewer', async () => {
		const seen = new Date(NOW.getTime() - 86_400_000).toISOString();
		for (const who of ['Jordan', 'Morgan', 'Lee', 'Drew', 'Ghost', 'Sam'])
			await db
				.prepare(`INSERT INTO newcomer_welcome (person, first_seen) VALUES (?, ?)`)
				.bind(who, seen)
				.run();
		for (const who of ['Morgan', 'Lee'])
			await db
				.prepare(`INSERT INTO profiles (person, updated_at) VALUES (?, ?)`)
				.bind(who, seen)
				.run();
		await setHidden(db, 'Pat', 'Morgan', 'text', true);
		await setHidden(db, 'Pat', 'Lee', 'picture', true);
		const d = await loadHomeData(db, ctx());
		// Jordan only: Morgan and Lee are hidden, Drew is Paused, Ghost is not on the Roster,
		// Sam is the viewer.
		expect(d.welcomed.map((w) => w.name)).toEqual(['Jordan']);
	});

	it('shows only first names, and nothing at all without the directory capability', async () => {
		await db
			.prepare(`INSERT INTO newcomer_welcome (person, first_seen) VALUES ('Jordan', ?)`)
			.bind(new Date(NOW.getTime() - 3_600_000).toISOString())
			.run();
		expect(JSON.stringify((await loadHomeData(db, ctx())).welcomed)).not.toMatch(/@|\d{3}-\d{4}/);
		expect((await loadHomeData(db, ctx({ roles: ['guest'] }))).welcomed).toEqual([]);
	});

	it('does not welcome people first seen long ago', async () => {
		await db
			.prepare(`INSERT INTO newcomer_welcome (person, first_seen) VALUES ('Jordan', ?)`)
			.bind('2026-10-01T00:00:00.000Z')
			.run();
		expect((await loadHomeData(db, ctx())).welcomed).toEqual([]);
	});
});

describe('posts and pictures', () => {
	it('shows a cleared picture and drops one that is not ready, with no maker either way', async () => {
		const ready = await picture();
		const notReady = await picture({ releaseOnFile: false });
		await posted('Advent quote', ready.id);
		await posted('Choir clip', notReady.id);
		const d = await loadHomeData(db, ctx());
		const byTitle = Object.fromEntries(d.posts.map((p) => [p.title, p]));
		expect(byTitle['Advent quote'].picture).toMatchObject({
			id: ready.id,
			alt: 'A placeholder picture'
		});
		expect(byTitle['Choir clip'].picture).toBeNull();
		expect(JSON.stringify(d.posts)).not.toMatch(/Maker|Placeholder|maker|postedBy/);
		expect(Object.keys(d.posts[0]).sort()).toEqual(['id', 'picture', 'postedAt', 'title']);
	});

	it('lists only pictures that are ready for public use as cleared photos', async () => {
		const ready = await picture();
		await picture({ releaseOnFile: false });
		const d = await loadHomeData(db, ctx());
		expect(d.photos.map((p) => p.id)).toEqual([ready.id]);
		// AV-only people have no Creative blocks: no photos read.
		const av = await loadHomeData(
			db,
			ctx({ teams: [{ team: 'av', level: 'member', derived: true }] })
		);
		expect(av.photos).toEqual([]);
	});

	it('counts the desk for someone who may read it, and nothing for someone who may not', async () => {
		await posted('One');
		expect((await loadHomeData(db, ctx())).deskPosts).toBe(1);
		expect((await loadHomeData(db, ctx({ roles: ['guest'] }))).deskPosts).toBe(0);
		// An AV-only volunteer (step 7): no social.read, so no desk count and no posts.
		const av = await loadHomeData(db, ctx({ roles: ['volunteer', 'av:member'] }));
		expect(av.deskPosts).toBe(0);
		expect(av.posts).toEqual([]);
	});
});

describe('the team month is counts only', () => {
	it('counts Sundays, posts, lessons and shoots, never who', async () => {
		await posted('Out');
		await db
			.prepare(
				`INSERT INTO course_progress (id, person, course, lesson_id, done_at) VALUES ('c1', 'Sam', 'x', 'l1', ?), ('c2', 'Pat', 'x', 'l1', ?)`
			)
			.bind('2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')
			.run();
		const d = await loadHomeData(db, ctx());
		expect(d.together.posts).toBe(1);
		expect(d.together.lessons).toBe(2);
		expect(Object.keys(d.together).sort()).toEqual(['lessons', 'posts', 'shoots', 'sundays']);
	});
});

describe('home_marks', () => {
	it('moves forward only, per person, and never backwards', async () => {
		const t1 = new Date('2026-12-01T10:00:00Z');
		const t2 = new Date('2026-12-02T10:00:00Z');
		expect(await markVisit(db, 'Sam', false, t2)).toBe(true);
		// A late or repeated request cannot take it back.
		expect(await markVisit(db, 'Sam', true, t1)).toBe(false);
		expect(await markVisit(db, 'Sam', true, t2)).toBe(false);
		expect(await lastVisit(db, 'Sam')).toEqual({ at: t2.toISOString(), quiet: false });
		// Moving on does replace the value.
		expect(await markVisit(db, 'Sam', true, new Date('2026-12-03T10:00:00Z'))).toBe(true);
		expect((await lastVisit(db, 'Sam')).quiet).toBe(true);
		// Another person is untouched.
		expect(await lastVisit(db, 'Pat')).toEqual({ at: null, quiet: false });
	});

	it('refuses an unknown key and an empty person, and reads never throw', async () => {
		expect(await moveMarkForward(db, '', 'visit', '', NOW)).toBe(false);
		expect(await moveMarkForward(db, 'Sam', 'nope' as never, '', NOW)).toBe(false);
		expect(await getMark(db, 'Sam', 'visit')).toBeNull();
		const broken = {
			prepare: () => {
				throw new Error('down');
			}
		} as unknown as D1Database;
		expect(await getMark(broken, 'Sam', 'visit')).toBeNull();
	});

	it('cuts New since at the last visit, never older than 30 days', () => {
		expect(sinceFor('2026-12-01T00:00:00.000Z', NOW)).toBe('2026-12-01T00:00:00.000Z');
		expect(sinceFor('2026-01-01T00:00:00.000Z', NOW)).toBe('2026-11-02T12:00:00.000Z');
		expect(sinceFor(null, NOW)).toBe('2026-11-25T12:00:00.000Z');
	});

	it('shows nothing new after a visit, and "All caught up" once', async () => {
		await db
			.prepare(`INSERT INTO newcomer_welcome (person, first_seen) VALUES ('Jordan', ?)`)
			.bind('2026-12-01T00:00:00.000Z')
			.run();
		const ids = async () =>
			modulesFor({
				person: { rota: 'Sam', roles: ['volunteer'], teams: ctx().teams },
				now: NOW,
				data: await loadHomeData(db, ctx())
			}).map((m) => m.view);
		const before = await ids();
		expect(before.find((v) => v.kind === 'new-since')).toMatchObject({ caughtUp: false });
		// She leaves after the welcome, so the next visit has nothing new (the first quiet one).
		await markVisit(db, 'Sam', false, NOW);
		const quiet1 = (await ids()).find((v) => v.kind === 'new-since');
		expect(quiet1).toMatchObject({ caughtUp: true });
		await markVisit(db, 'Sam', true, new Date(NOW.getTime() + 60_000));
		expect((await ids()).find((v) => v.kind === 'new-since')).toBeUndefined();
	});
});

describe('the next Sunday as home says it', () => {
	const sundays = (date: string | null) => ({
		next: date
			? ({
					date,
					jobs: [{ role: 'Sound', time: '9:30' }]
				} as never)
			: null
	});
	it('prefers the rota Sunday, and a planned first Sunday only when it comes first', () => {
		expect(homeNext(sundays('2026-12-06'), null, TODAY)).toMatchObject({
			date: '2026-12-06',
			roles: ['Sound'],
			shadow: false
		});
		const plan = { date: '2026-12-13', jobLabel: 'Camera' };
		expect(homeNext(sundays('2026-12-06'), plan, TODAY)?.shadow).toBe(false);
		expect(homeNext(sundays(null), plan, TODAY)).toMatchObject({ shadow: true, roles: ['Camera'] });
		expect(homeNext(sundays(null), { ...plan, date: '2026-11-01' }, TODAY)).toBeNull();
	});
});

describe('teamFocus gate', () => {
	it('is off by default, so /my builds no home', async () => {
		expect((await getHubSettings(db)).teamFocus).toBe(false);
		expect(await teamFocusOnFor(db)).toBe(false);
	});

	it("/my builds the home only behind teamFocusOnFor, and keeps today's page as the else", () => {
		const server = readFileSync('src/routes/(team)/my/+page.server.ts', 'utf8');
		expect(server).toMatch(/const focusP = teamFocusOnFor\(env\.DB\);/);
		expect(server).toMatch(/\[\s*focus,/);
		expect(server).toMatch(/const home = focus\s*\?\s*await homeFor/);
		expect(server).toMatch(/:\s*null;/);
		const page = readFileSync('src/routes/(team)/my/+page.svelte', 'utf8');
		expect(page).toContain('{#if data.home}');
		expect(page).toContain('{:else}');
		expect(page).toContain('class="b-lead"');
	});
});
