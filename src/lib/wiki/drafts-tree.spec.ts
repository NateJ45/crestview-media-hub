// Draft and guide-tree helpers for the wiki editor. Placeholder text only.
import { describe, expect, it } from 'vitest';
import {
	draftIsFresh,
	draftKey,
	latestDraft,
	parseDraft,
	pruneDrafts,
	readDraft,
	sameContent,
	writeDraft,
	type DraftFields,
	type DraftStore
} from './drafts';
import { flattenTree, parentChoices, placeToPosition, suggestSlug } from './tree-edit';
import type { WikiPageSummary, WikiTreeNode } from './types';

const fields = (over: Partial<DraftFields> = {}): DraftFields => ({
	title: 'Desk basics',
	summary: '',
	area: 'sound',
	jobs: ['sound'],
	symptoms: 'no sound',
	ask: '',
	body: 'Hello',
	slug: '',
	parentId: '',
	note: '',
	...over
});

const memory = (): DraftStore & { data: Map<string, string> } => {
	const data = new Map<string, string>();
	return {
		data,
		getItem: (k) => data.get(k) ?? null,
		setItem: (k, v) => void data.set(k, v),
		removeItem: (k) => void data.delete(k),
		get length() {
			return data.size;
		},
		key: (i) => [...data.keys()][i] ?? null
	};
};

describe('drafts', () => {
	it('keys a draft by page and base version', () => {
		expect(draftKey('p1', '2026-01-01T00:00:00.000Z')).not.toBe(draftKey('p1', 'later'));
	});
	it('round-trips through storage', () => {
		const s = memory();
		const k = draftKey('p1', 'v1');
		expect(writeDraft(s, k, fields({ body: 'New' }), 1234)).toBe(true);
		expect(readDraft(s, k)).toMatchObject({ body: 'New', savedAt: 1234, jobs: ['sound'] });
	});
	it('rejects junk', () => {
		expect(parseDraft('not json')).toBeNull();
		expect(parseDraft('{"title":"x"}')).toBeNull();
		expect(parseDraft(null)).toBeNull();
	});
	it('offers a draft only when it differs from what is saved', () => {
		const saved = fields();
		const same = { ...fields({ body: 'Hello\n' }), savedAt: 1 };
		const edited = { ...fields({ body: 'Hello there' }), savedAt: 2 };
		expect(sameContent(same, saved)).toBe(true);
		expect(draftIsFresh(same, saved)).toBe(false);
		expect(draftIsFresh(edited, saved)).toBe(true);
		expect(draftIsFresh(null, saved)).toBe(false);
	});
	it('ignores job order and the change note', () => {
		expect(
			sameContent(fields({ jobs: ['sound', 'pp'], note: 'x' }), fields({ jobs: ['pp', 'sound'] }))
		).toBe(true);
	});
	it('finds the newest draft of a page and says when it is from an older version', () => {
		const s = memory();
		writeDraft(s, draftKey('p1', 'old'), fields({ body: 'Older' }), 100);
		writeDraft(s, draftKey('p1', 'now'), fields({ body: 'Newer' }), 200);
		writeDraft(s, draftKey('p2', 'x'), fields({ body: 'Other page' }), 300);
		expect(latestDraft(s, 'p1', draftKey('p1', 'now'))).toMatchObject({
			draft: { body: 'Newer' },
			olderVersion: false
		});
		expect(latestDraft(s, 'p1', draftKey('p1', 'newest'))?.olderVersion).toBe(true);
		expect(latestDraft(s, 'p3', 'k')).toBeNull();
	});
	it('prunes the other drafts of one page only', () => {
		const s = memory();
		writeDraft(s, draftKey('p1', 'old'), fields());
		writeDraft(s, draftKey('p1', 'now'), fields());
		writeDraft(s, draftKey('p2', 'old'), fields());
		pruneDrafts(s, 'p1', draftKey('p1', 'now'));
		expect([...s.data.keys()].sort()).toEqual(
			[draftKey('p1', 'now'), draftKey('p2', 'old')].sort()
		);
		pruneDrafts(s, 'p1');
		expect(s.data.has(draftKey('p1', 'now'))).toBe(false);
	});
});

const page = (
	id: string,
	title: string,
	parentId: string | null,
	position = 0
): WikiPageSummary => ({
	id,
	slug: title.toLowerCase(),
	parentId,
	position,
	title,
	summary: '',
	area: '',
	jobs: [],
	symptoms: [],
	ask: '',
	archivedAt: null,
	createdAt: '',
	updatedAt: '',
	updatedBy: 'Sam'
});

describe('tree helpers', () => {
	const a = page('a', 'Sound', null, 0);
	const b = page('b', 'Desk', 'a', 0);
	const c = page('c', 'Mics', 'a', 1);
	const d = page('d', 'Slides', null, 1);
	const tree: WikiTreeNode[] = [
		{
			...a,
			children: [
				{ ...b, children: [] },
				{ ...c, children: [] }
			]
		},
		{ ...d, children: [] }
	];

	it('flattens in reading order with depth and counts', () => {
		const rows = flattenTree(tree);
		expect(rows.map((r) => [r.page.id, r.depth, r.below])).toEqual([
			['a', 0, 2],
			['b', 1, 0],
			['c', 1, 0],
			['d', 0, 0]
		]);
	});
	it('does not offer a page or its descendants as a parent', () => {
		expect(parentChoices(flattenTree(tree), 'a').map((p) => p.id)).toEqual(['d']);
		expect(parentChoices(flattenTree(tree), 'b').map((p) => p.id)).toEqual(['a', 'c', 'd']);
		expect(parentChoices(flattenTree(tree)).map((p) => p.id)).toEqual(['a', 'b', 'c', 'd']);
	});
	it('turns a Place choice into a position', () => {
		const all = [a, b, c, d];
		expect(placeToPosition(all, 'd', 'a', 'first')).toBe(0);
		expect(placeToPosition(all, 'd', 'a', 'after:b')).toBe(1);
		expect(placeToPosition(all, 'd', 'a', 'after:c')).toBe(2);
		expect(placeToPosition(all, 'd', 'a', 'last')).toBe(2);
		expect(placeToPosition(all, 'b', 'a', 'after:c')).toBe(1);
		expect(placeToPosition(all, 'b', null, 'after:gone')).toBe(2);
	});
	it('suggests a web address from the title', () => {
		expect(suggestSlug('sound', 'Desk Basics!')).toBe('sound/desk-basics');
		expect(suggestSlug('', 'Café tips')).toBe('cafe-tips');
		expect(suggestSlug('sound', '  ')).toBe('');
	});
});
