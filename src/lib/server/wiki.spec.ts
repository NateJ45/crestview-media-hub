// The wiki's storage over the real migrations (node:sqlite). Invented guide text only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { WIKI_LIMITS } from '#lib/wiki/types.js';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	archivePage,
	buildTree,
	createPage,
	getAsset,
	getPageById,
	getPageBySlug,
	getRevision,
	listPages,
	listRevisions,
	movePage,
	putAsset,
	restorePage,
	restoreRevision,
	publishPage,
	saveDraft,
	searchEntriesFor,
	validatePageInput,
	type PageResult
} from './wiki';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const T0 = new Date('2026-11-21T10:00:00Z');
const T1 = new Date('2026-11-21T11:00:00Z');
const T2 = new Date('2026-11-21T12:00:00Z');

async function make(title: string, extra: Record<string, unknown> = {}, now = T0) {
	const r = await createPage(db, { title, body: `About ${title}.`, ...extra }, 'Sam', now);
	if (!r.ok) throw new Error(JSON.stringify(r));
	return r.page;
}
const ok = (r: PageResult) => {
	if (!r.ok) throw new Error(JSON.stringify(r));
	return r.page;
};
const count = (t: string) =>
	(db.raw.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;

describe('validatePageInput', () => {
	it('trims and limits the fields', () => {
		const v = validatePageInput({
			title: '  Desk   basics ',
			area: 'sound',
			jobs: ['sound', 'sound', 'bogus'],
			symptoms: [' hum ', '', 'no sound']
		});
		expect(v).toEqual({
			ok: true,
			value: {
				title: 'Desk basics',
				summary: '',
				area: 'sound',
				jobs: ['sound'],
				symptoms: ['hum', 'no sound'],
				ask: '',
				body: ''
			}
		});
		const bad = validatePageInput({
			title: ' ',
			summary: 'x'.repeat(WIKI_LIMITS.summary + 1),
			area: 'nope',
			body: 'x'.repeat(WIKI_LIMITS.body + 1)
		});
		expect(bad.ok).toBe(false);
		if (!bad.ok)
			expect(Object.keys(bad.errors).sort()).toEqual(['area', 'body', 'summary', 'title']);
		const long = validatePageInput({ title: 'x'.repeat(121) });
		expect(long.ok).toBe(false);
	});
});

describe('createPage', () => {
	it('makes a slug from the parent and the title and appends in order', async () => {
		const sound = await make('Sound', { area: 'sound' });
		const desk = await make('Desk Basics!', { parentId: sound.id });
		const mics = await make('Mics', { parentId: sound.id });
		expect(sound.slug).toBe('sound');
		expect(desk.slug).toBe('sound/desk-basics');
		expect([desk.position, mics.position]).toEqual([0, 1]);
		const again = await make('Mics', { parentId: sound.id });
		expect(again.slug).toBe('sound/mics-2');
		expect(sound.updatedBy).toBe('Sam');
		expect(await listRevisions(db, sound.id)).toHaveLength(1);
	});

	it('refuses a bad or taken slug and a missing parent', async () => {
		await make('Sound', { slug: 'sound' });
		const taken = await createPage(db, { title: 'Other', slug: 'sound' }, 'Sam');
		expect(taken).toMatchObject({ ok: false, reason: 'invalid' });
		const shape = await createPage(db, { title: 'Other', slug: 'Bad Slug/x' }, 'Sam');
		expect(shape.ok === false && shape.reason === 'invalid' && !!shape.errors.slug).toBe(true);
		const orphan = await createPage(db, { title: 'Other', parentId: 'nope' }, 'Sam');
		expect(orphan.ok === false && orphan.reason === 'invalid' && !!orphan.errors.parentId).toBe(
			true
		);
		expect(count('wiki_pages')).toBe(1);
	});
});

describe('publishPage', () => {
	it('saves, writes a revision of the new state and keeps the slug', async () => {
		const p = await make('Desk');
		const saved = ok(
			await publishPage(
				db,
				p.id,
				{ title: 'Desk basics', body: 'New words.' },
				'Pat',
				p.updatedAt,
				{
					now: T1
				}
			)
		);
		expect(saved.title).toBe('Desk basics');
		expect(saved.slug).toBe(p.slug);
		expect(saved.updatedBy).toBe('Pat');
		expect(saved.updatedAt).not.toBe(p.updatedAt);
		const revs = await listRevisions(db, p.id);
		expect(revs.map((r) => r.editedBy)).toEqual(['Pat', 'Sam']);
		const top = await getRevision(db, p.id, revs[0].id);
		expect(top?.body).toBe('New words.');
		expect(top?.title).toBe('Desk basics');
	});

	it('refuses a stale save and writes nothing', async () => {
		const p = await make('Desk');
		ok(await publishPage(db, p.id, { title: 'First' }, 'Sam', p.updatedAt, { now: T1 }));
		const stale = await publishPage(db, p.id, { title: 'Second' }, 'Pat', p.updatedAt, { now: T2 });
		expect(stale).toEqual({ ok: false, reason: 'stale' });
		expect((await getPageById(db, p.id))?.title).toBe('First');
		expect(await listRevisions(db, p.id)).toHaveLength(2);
	});

	it('moves the timestamp forward even if the clock has not', async () => {
		const p = await make('Desk');
		const a = ok(await publishPage(db, p.id, { title: 'A' }, 'Sam', p.updatedAt, { now: T0 }));
		expect(Date.parse(a.updatedAt)).toBeGreaterThan(Date.parse(p.updatedAt));
	});

	it('reports invalid input and a missing page', async () => {
		const p = await make('Desk');
		expect(await publishPage(db, p.id, { title: '' }, 'Sam', p.updatedAt)).toMatchObject({
			ok: false,
			reason: 'invalid'
		});
		expect(await publishPage(db, 'nope', { title: 'x' }, 'Sam', p.updatedAt)).toEqual({
			ok: false,
			reason: 'not-found'
		});
	});
});

describe('tree', () => {
	async function three() {
		const a = await make('A');
		const b = await make('B');
		const c = await make('C', { parentId: a.id });
		return { a, b, c };
	}
	const order = async (parent: string | null) =>
		(await listPages(db)).filter((p) => p.parentId === parent).map((p) => p.title);

	it('builds a tree by position', async () => {
		const { a } = await three();
		const tree = buildTree(await listPages(db));
		expect(tree.map((n) => n.title)).toEqual(['A', 'B']);
		expect(tree[0].children.map((n) => n.title)).toEqual(['C']);
		expect(tree[0].id).toBe(a.id);
	});

	it('moves a page and renumbers siblings on both sides', async () => {
		const { a, b, c } = await three();
		const d = await make('D', { parentId: a.id });
		expect(await movePage(db, c.id, null, 0, 'Sam')).toEqual({ ok: true });
		expect(await order(null)).toEqual(['C', 'A', 'B']);
		const tops = (await listPages(db)).filter((p) => p.parentId === null);
		expect(tops.map((p) => p.position)).toEqual([0, 1, 2]);
		const rest = (await listPages(db)).filter((p) => p.parentId === a.id);
		expect(rest.map((p) => [p.title, p.position])).toEqual([['D', 0]]);
		// slugs and updatedAt are untouched by a move
		const moved = await getPageById(db, c.id);
		expect(moved?.slug).toBe(c.slug);
		expect(moved?.updatedAt).toBe(c.updatedAt);
		// a position past the end goes last
		await movePage(db, c.id, a.id, 99, 'Sam');
		expect(await order(a.id)).toEqual(['D', 'C']);
		await movePage(db, b.id, a.id, 1, 'Sam');
		expect(await order(a.id)).toEqual(['D', 'B', 'C']);
		expect(d.id).toBeTruthy();
	});

	it('refuses a move under itself or its own descendant', async () => {
		const { a, c } = await three();
		expect(await movePage(db, a.id, a.id, 0, 'Sam')).toEqual({ ok: false, reason: 'cycle' });
		expect(await movePage(db, a.id, c.id, 0, 'Sam')).toEqual({ ok: false, reason: 'cycle' });
		expect(await movePage(db, a.id, 'nope', 0, 'Sam')).toEqual({ ok: false, reason: 'no-parent' });
		expect(await movePage(db, 'nope', null, 0, 'Sam')).toEqual({ ok: false, reason: 'not-found' });
		expect((await getPageById(db, a.id))?.parentId).toBeNull();
	});
});

describe('archive', () => {
	it('hides a page and its children from the default list, and restore brings them back', async () => {
		const a = await make('A');
		const c = await make('C', { parentId: a.id });
		const b = await make('B');
		expect(await archivePage(db, a.id, 'Sam', T1)).toBe(true);
		expect((await listPages(db)).map((p) => p.title)).toEqual(['B']);
		expect((await listPages(db, { archived: true })).map((p) => p.title).sort()).toEqual([
			'A',
			'C'
		]);
		expect(await getPageBySlug(db, a.slug)).toBeNull();
		expect((await getPageBySlug(db, a.slug, { includeArchived: true }))?.id).toBe(a.id);
		expect((await searchEntriesFor(db)).every((e) => e.slug === b.slug)).toBe(true);
		expect(count('wiki_pages')).toBe(3);

		expect(await restorePage(db, a.id, 'Sam')).toBe(true);
		expect((await listPages(db)).map((p) => p.title).sort()).toEqual(['A', 'B', 'C']);
		expect((await getPageById(db, c.id))?.parentId).toBe(a.id);
	});

	it('restores a child whose parent is still archived to the top level', async () => {
		const a = await make('A');
		const c = await make('C', { parentId: a.id });
		await archivePage(db, c.id, 'Sam', T1);
		await archivePage(db, a.id, 'Sam', T2);
		expect(await restorePage(db, c.id, 'Sam')).toBe(true);
		const back = await getPageById(db, c.id);
		expect(back?.archivedAt).toBeNull();
		expect(back?.parentId).toBeNull();
		expect((await listPages(db)).map((p) => p.title)).toEqual(['C']);
	});
});

describe('revisions', () => {
	it('restores an old revision as a new one', async () => {
		const p = await make('Desk', { area: 'sound', symptoms: ['hum'] });
		const v2 = ok(
			await publishPage(
				db,
				p.id,
				{ title: 'Desk v2', body: 'Second.', area: 'stream', symptoms: [] },
				'Pat',
				p.updatedAt,
				{ now: T1 }
			)
		);
		const first = (await listRevisions(db, p.id)).at(-1);
		const restored = ok(await restoreRevision(db, p.id, first!.id, 'Jordan', T2));
		expect(restored.title).toBe('Desk');
		expect(restored.body).toBe('About Desk.');
		expect(restored.area).toBe('sound');
		expect(restored.symptoms).toEqual(['hum']);
		expect(restored.updatedBy).toBe('Jordan');
		expect(Date.parse(restored.updatedAt)).toBeGreaterThan(Date.parse(v2.updatedAt));
		const revs = await listRevisions(db, p.id);
		expect(revs).toHaveLength(3);
		expect(revs[0].note).toBe('Brought back the version from 21 Nov, 5:00 am');
		expect(await restoreRevision(db, p.id, 9999, 'Jordan')).toEqual({
			ok: false,
			reason: 'not-found'
		});
	});
});

describe('assets', () => {
	const png = (extra = 0) =>
		new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, ...new Array(extra).fill(7)]);

	it('stores an image once and reads the same bytes back', async () => {
		const a = await putAsset(db, { name: 'desk.png', mime: 'image/png', bytes: png() }, 'Sam', T0);
		expect(a.ok).toBe(true);
		if (!a.ok) return;
		expect(a.url).toBe(`/wiki/asset/${a.id}`);
		expect(a.id).toMatch(/^[0-9a-f]{24}$/);
		const again = await putAsset(
			db,
			{ name: 'copy.png', mime: 'image/png', bytes: png().buffer },
			'Pat'
		);
		expect(again).toMatchObject({ ok: true, id: a.id });
		expect(count('wiki_assets')).toBe(1);
		const got = await getAsset(db, a.id);
		expect(got?.mime).toBe('image/png');
		expect([...got!.bytes]).toEqual([...png()]);
		expect(await getAsset(db, 'nope')).toBeNull();
		expect(await getAsset(db, "x'; drop")).toBeNull();
	});

	it('enforces the size cap and the type allowlist', async () => {
		const edge = WIKI_LIMITS.assetBytes;
		const atCap = png(edge - 7);
		expect(atCap.length).toBe(edge);
		expect((await putAsset(db, { name: 'a.png', mime: 'image/png', bytes: atCap }, 'Sam')).ok).toBe(
			true
		);
		const over = await putAsset(db, { name: 'b.png', mime: 'image/png', bytes: png(edge) }, 'Sam');
		expect(over).toEqual({ ok: false, reason: 'too-big' });
		expect(
			await putAsset(db, { name: 'x.pdf', mime: 'application/pdf', bytes: png() }, 'Sam')
		).toEqual({ ok: false, reason: 'type' });
		expect(await putAsset(db, { name: 'x.html', mime: 'text/html', bytes: png() }, 'Sam')).toEqual({
			ok: false,
			reason: 'type'
		});
		expect(
			await putAsset(db, { name: 'e.png', mime: 'image/png', bytes: new Uint8Array() }, 'Sam')
		).toEqual({
			ok: false,
			reason: 'empty'
		});
		// a script sent as image/png is refused, not stored
		const script = new TextEncoder().encode('<script>alert(1)</script>');
		expect(await putAsset(db, { name: 's.png', mime: 'image/png', bytes: script }, 'Sam')).toEqual({
			ok: false,
			reason: 'mismatch'
		});
		const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
		expect(
			(await putAsset(db, { name: 'v.svg', mime: 'image/svg+xml', bytes: svg }, 'Sam')).ok
		).toBe(true);
	});
});

describe('the rota sync', () => {
	it('leaves wiki rows alone', async () => {
		const p = await make('Desk');
		await publishPage(db, p.id, { title: 'Desk 2' }, 'Pat', p.updatedAt, { now: T1 });
		await putAsset(
			db,
			{ name: 'd.png', mime: 'image/png', bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]) },
			'Sam'
		);
		const before = [count('wiki_pages'), count('wiki_revisions'), count('wiki_assets')];
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		expect([count('wiki_pages'), count('wiki_revisions'), count('wiki_assets')]).toEqual(before);
		expect((await getPageById(db, p.id))?.title).toBe('Desk 2');
	});
});

// ---- Save draft and Publish ----

const SEARCH_DB_ROW = `SELECT count(*) AS n FROM wiki_pages WHERE unpublished = 0`;

describe('drafts', () => {
	it('keeps every existing guide live after the migration, and seed-style inserts too', async () => {
		db.raw
			.prepare(
				`INSERT INTO wiki_pages (id, slug, title, body, created_at, updated_at, updated_by) VALUES ('old', 'old', 'Old', 'Words.', 'x', 'x', 'Import')`
			)
			.run();
		expect((await listPages(db)).map((p) => p.slug)).toEqual(['old']);
		expect((await getPageBySlug(db, 'old'))?.neverPublished).toBe(false);
		expect((db.raw.prepare(SEARCH_DB_ROW).get() as { n: number }).n).toBe(1);
	});

	it('a new guide made as a draft is hidden from every reader read until published', async () => {
		const r = ok(
			await createPage(db, { title: 'Soon', body: 'Secret.' }, 'Sam', T0, { draft: true })
		);
		expect(r.neverPublished).toBe(true);
		expect(await listPages(db)).toEqual([]);
		expect((await listPages(db, { includeUnpublished: true })).map((p) => p.slug)).toEqual([
			'soon'
		]);
		expect(await getPageBySlug(db, 'soon')).toBeNull();
		expect(await searchEntriesFor(db)).toEqual([]);
		// Saving again before the first publish updates it in place, still hidden.
		const again = ok(
			await saveDraft(db, r.id, { title: 'Soon 2', body: 'More.' }, 'Pat', r.updatedAt, { now: T1 })
		);
		expect(again.title).toBe('Soon 2');
		expect(await getPageBySlug(db, 'soon')).toBeNull();
		const pub = ok(
			await publishPage(db, r.id, { title: 'Soon 2', body: 'More.' }, 'Pat', again.updatedAt, {
				note: 'First',
				now: T2
			})
		);
		expect(pub.neverPublished).toBe(false);
		expect((await getPageBySlug(db, 'soon'))?.body).toBe('More.');
		expect((await searchEntriesFor(db)).length).toBeGreaterThan(0);
	});

	it('a draft of a published guide never reaches readers; Publish replaces the live copy', async () => {
		const p = await make('Desk');
		const d = ok(
			await saveDraft(db, p.id, { title: 'Desk draft', body: 'Draft words.' }, 'Pat', p.updatedAt, {
				now: T1
			})
		);
		expect(d.hasDraft).toBe(true);
		expect(d.title).toBe('Desk draft');
		expect(d.liveUpdatedAt).toBe(p.updatedAt);
		// The editing view has the draft; every reader read still has the live words.
		expect((await getPageById(db, p.id))?.body).toBe('Draft words.');
		expect((await getPageById(db, p.id, { live: true }))?.body).toBe('About Desk.');
		expect((await getPageBySlug(db, p.slug))?.title).toBe('Desk');
		expect((await listPages(db))[0].title).toBe('Desk');
		const entries = JSON.stringify(await searchEntriesFor(db));
		expect(entries).not.toContain('Draft words');
		// A draft is not a version.
		expect(await listRevisions(db, p.id)).toHaveLength(1);
		const live = ok(
			await publishPage(
				db,
				p.id,
				{ title: 'Desk draft', body: 'Draft words.' },
				'Pat',
				d.updatedAt,
				{ note: 'Reworded', now: T2 }
			)
		);
		expect(live.hasDraft).toBe(false);
		expect((await getPageBySlug(db, p.slug))?.body).toBe('Draft words.');
		const revs = await listRevisions(db, p.id);
		expect(revs).toHaveLength(2);
		expect(revs[0].note).toBe('Reworded');
	});

	it('refuses a stale draft or publish and writes nothing', async () => {
		const p = await make('Desk');
		const d = ok(await saveDraft(db, p.id, { title: 'A' }, 'Sam', p.updatedAt, { now: T1 }));
		expect(await saveDraft(db, p.id, { title: 'B' }, 'Pat', p.updatedAt, { now: T2 })).toEqual({
			ok: false,
			reason: 'stale'
		});
		expect(await publishPage(db, p.id, { title: 'B' }, 'Pat', p.updatedAt, { note: 'x' })).toEqual({
			ok: false,
			reason: 'stale'
		});
		expect((await getPageById(db, p.id))?.title).toBe('A');
		expect(Date.parse(d.updatedAt)).toBeGreaterThan(Date.parse(p.updatedAt));
	});

	it('restoring a version goes live and drops a pending draft', async () => {
		const p = await make('Desk');
		const v2 = ok(
			await publishPage(db, p.id, { title: 'Desk v2', body: 'Two.' }, 'Pat', p.updatedAt, {
				now: T1
			})
		);
		ok(await saveDraft(db, p.id, { title: 'Pending' }, 'Pat', v2.updatedAt, { now: T2 }));
		const first = (await listRevisions(db, p.id)).at(-1)!;
		const r = ok(
			await restoreRevision(db, p.id, first.id, 'Jordan', new Date('2026-11-21T13:00:00Z'))
		);
		expect(r.title).toBe('Desk');
		expect(r.hasDraft).toBe(false);
		expect((await getPageBySlug(db, p.slug))?.title).toBe('Desk');
	});

	it('leaves moving, archiving and the other readers on the live copy', async () => {
		const p = await make('Desk');
		ok(await saveDraft(db, p.id, { title: 'Draft only' }, 'Pat', p.updatedAt, { now: T1 }));
		expect(await archivePage(db, p.id, 'Sam')).toBe(true);
		expect((await listPages(db, { archived: true }))[0].title).toBe('Desk');
	});
});
