// The state word on each All content row: the editors' own `docState` rules over what is stored.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, publish, saveDraft } from './documents';
import { kindState, loadContentStatus } from './content-status';
import type { ContentItem } from '#lib/content-registry.js';

describe('kindState', () => {
	it('is nothing when nothing is stored', () => {
		expect(kindState(0, 0, false)).toBeNull();
	});
	it('says draft when only drafts exist', () => {
		expect(kindState(0, 2, false)).toBe('draft');
	});
	it('says live when published and untouched', () => {
		expect(kindState(3, 0, false)).toBe('live');
	});
	it('says changes waiting for a changed copy, or a draft beside a published one', () => {
		expect(kindState(1, 0, true)).toBe('live-changes');
		expect(kindState(2, 1, false)).toBe('live-changes');
	});
});

const item = (kind: string): ContentItem => ({
	id: kind,
	name: 'Things',
	hint: '',
	group: 'public',
	href: '/admin/x',
	cap: 'content.list',
	status: { from: 'documents', kind }
});

describe('loadContentStatus', () => {
	let db: ReturnType<typeof memoryD1>;
	beforeEach(() => {
		db = memoryD1();
	});

	it('words draft, then live, then changes not published', async () => {
		const made = await createDocument(
			db,
			{ kind: 'note', slug: 'a-note', title: 'A', body: 'One.', meta: {} },
			'Sam'
		);
		if (!made.ok) throw new Error(made.problem);
		expect((await loadContentStatus(db, [item('note')])).note.state).toBe('draft');
		await publish(db, made.doc.id, 'Sam');
		expect((await loadContentStatus(db, [item('note')])).note.state).toBe('live');
		await saveDraft(db, made.doc.id, { title: 'A', body: 'Two.', meta: {} }, 'Pat');
		const s = (await loadContentStatus(db, [item('note')])).note;
		expect(s.state).toBe('live-changes');
		expect(s.unpublished).toBe(true);
		expect(s.scheduled).toBe(false);
	});

	it('has no state for a kind with nothing stored', async () => {
		expect((await loadContentStatus(db, [item('note')])).note.state).toBeNull();
	});
});
