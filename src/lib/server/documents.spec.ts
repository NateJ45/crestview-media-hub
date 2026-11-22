// The generic editable-content store over the real migrations (node:sqlite): draft, publish,
// conflicts, revisions with restore, archive and back. Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	archive,
	createDocument,
	getBySlug,
	getPublished,
	isSlug,
	listDocuments,
	listRevisions,
	publish,
	restore,
	saveDraft,
	unarchive,
	type Doc
} from './documents';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});
const t = (min: number) => new Date(Date.UTC(2026, 10, 22, 12, min));

async function make(slug = 'welcome', kind = 'page'): Promise<Doc> {
	const r = await createDocument(
		db,
		{ kind, slug, title: 'Welcome', body: 'First words.', meta: { hero: 'a' } },
		'Sam',
		t(0)
	);
	if (!r.ok) throw new Error(r.problem);
	return r.doc;
}

describe('isSlug', () => {
	it('takes small words, hyphens and sections', () => {
		expect(isSlug('welcome')).toBe(true);
		expect(isSlug('rooms/main-sanctuary')).toBe(true);
		for (const bad of ['', 'Welcome', 'a b', '-a', 'a-', 'a//b', '/a', 'a/', 'a_b'])
			expect(isSlug(bad), bad).toBe(false);
	});
});

describe('documents', () => {
	it('starts as a draft that readers cannot see, with who and when', async () => {
		const d = await make();
		expect(d).toMatchObject({
			status: 'draft',
			title: 'Welcome',
			meta: { hero: 'a' },
			published: null,
			hasChanges: false,
			createdBy: 'Sam',
			updatedBy: 'Sam',
			updatedAt: t(0).toISOString()
		});
		expect(await getPublished(db, 'page', 'welcome')).toBeNull();
	});

	it('refuses bad input and a taken slug within the same kind only', async () => {
		await make();
		const again = await createDocument(db, { kind: 'page', slug: 'welcome', title: 'X' }, 'Sam');
		expect(again).toEqual({ ok: false, problem: 'slug-taken' });
		expect(
			(await createDocument(db, { kind: 'checklist', slug: 'welcome', title: 'X' }, 'Sam')).ok
		).toBe(true);
		expect(await createDocument(db, { kind: 'page', slug: 'Bad Slug', title: 'X' }, 'Sam')).toEqual(
			{ ok: false, problem: 'bad-slug' }
		);
		expect(await createDocument(db, { kind: 'Page!', slug: 'x', title: 'X' }, 'Sam')).toEqual({
			ok: false,
			problem: 'bad-kind'
		});
		expect(await createDocument(db, { kind: 'page', slug: 'x', title: '  ' }, 'Sam')).toEqual({
			ok: false,
			problem: 'no-title'
		});
		expect(
			await createDocument(
				db,
				{ kind: 'page', slug: 'x', title: 'X', body: 'a'.repeat(200_001) },
				'Sam'
			)
		).toEqual({ ok: false, problem: 'too-long' });
	});

	it('publish shows readers the working copy; later saves wait for the next publish', async () => {
		const d = await make();
		const p = await publish(db, d.id, 'Pat', 'Ready', t(1));
		expect(p.ok && p.doc).toMatchObject({ status: 'published', hasChanges: false });
		expect(await getPublished(db, 'page', 'welcome')).toEqual({
			title: 'Welcome',
			body: 'First words.',
			meta: { hero: 'a' },
			at: t(1).toISOString(),
			by: 'Pat'
		});

		const s = await saveDraft(
			db,
			d.id,
			{ title: 'Welcome in', body: 'New words.', meta: { hero: 'b' }, note: 'Warmer' },
			'Jordan',
			t(2)
		);
		expect(s.ok && s.doc).toMatchObject({
			hasChanges: true,
			updatedBy: 'Jordan',
			body: 'New words.'
		});
		expect((await getPublished(db, 'page', 'welcome'))?.body).toBe('First words.');

		await publish(db, d.id, 'Jordan', '', t(3));
		expect((await getPublished(db, 'page', 'welcome'))?.body).toBe('New words.');
		expect((await getBySlug(db, 'page', 'welcome'))?.hasChanges).toBe(false);
	});

	it('refuses a save over someone else’s newer save, and writes nothing', async () => {
		const d = await make();
		const opened = d.updatedAt;
		await saveDraft(
			db,
			d.id,
			{ title: 'Welcome', body: 'Pat was here.', expectedUpdatedAt: opened },
			'Pat',
			t(1)
		);
		const late = await saveDraft(
			db,
			d.id,
			{ title: 'Welcome', body: 'Sam too.', expectedUpdatedAt: opened },
			'Sam',
			t(2)
		);
		expect(late).toEqual({ ok: false, problem: 'conflict' });
		expect((await getBySlug(db, 'page', 'welcome'))?.body).toBe('Pat was here.');
		expect(await listRevisions(db, d.id)).toHaveLength(2);
	});

	it('keeps every revision and restores an old one as a new revision', async () => {
		const d = await make();
		await saveDraft(db, d.id, { title: 'Welcome', body: 'Second.', note: 'More' }, 'Pat', t(1));
		await publish(db, d.id, 'Pat', '', t(2));
		const revs = await listRevisions(db, d.id);
		expect(revs.map((r) => r.action)).toEqual(['publish', 'save', 'create']);
		expect(revs[1]).toMatchObject({ note: 'More', editedBy: 'Pat', body: 'Second.' });

		const first = revs[2];
		const r = await restore(db, d.id, first.id, 'Jordan', t(3));
		expect(r.ok && r.doc).toMatchObject({
			body: 'First words.',
			hasChanges: true,
			updatedBy: 'Jordan'
		});
		const after = await listRevisions(db, d.id);
		expect(after).toHaveLength(4);
		expect(after[0]).toMatchObject({ action: 'restore', body: 'First words.' });
		expect((await getPublished(db, 'page', 'welcome'))?.body).toBe('Second.');
		expect(await restore(db, d.id, 9999, 'Jordan')).toEqual({ ok: false, problem: 'not-found' });
	});

	it('archives instead of deleting, and brings it back as it was', async () => {
		const live = await make('live');
		await publish(db, live.id, 'Pat');
		const draft = await make('draft');
		await archive(db, live.id, 'Sam', t(5));
		await archive(db, draft.id, 'Sam', t(5));
		expect(await getPublished(db, 'page', 'live')).toBeNull();
		expect(await listDocuments(db, 'page')).toEqual([]);
		expect(await listDocuments(db, 'page', { includeArchived: true })).toHaveLength(2);
		expect(await saveDraft(db, live.id, { title: 'X' }, 'Sam')).toEqual({
			ok: false,
			problem: 'archived'
		});
		expect(await publish(db, live.id, 'Sam')).toEqual({ ok: false, problem: 'archived' });

		expect((await unarchive(db, live.id, 'Pat')).ok).toBe(true);
		expect((await unarchive(db, draft.id, 'Pat')).ok).toBe(true);
		expect((await getBySlug(db, 'page', 'live'))?.status).toBe('published');
		expect((await getBySlug(db, 'page', 'draft'))?.status).toBe('draft');
		expect((await getPublished(db, 'page', 'live'))?.body).toBe('First words.');
		const n = db.raw.prepare(`SELECT COUNT(*) AS n FROM documents`).get() as { n: number };
		expect(n.n).toBe(2);
	});

	it('lists one kind, newest change first', async () => {
		const a = await make('a');
		await make('b');
		await make('c', 'checklist');
		await saveDraft(db, a.id, { title: 'A again' }, 'Pat', t(9));
		expect((await listDocuments(db, 'page')).map((d) => d.slug)).toEqual(['a', 'b']);
	});
});
