import { describe, expect, it } from 'vitest';
import {
	breadcrumb,
	descendantCount,
	editedLine,
	findNode,
	flattenTree,
	markSegments,
	openIds,
	prevNext,
	recentlyUpdated,
	relativeDate
} from './reader.js';
import type { WikiTreeNode } from './types.js';

function node(id: string, children: WikiTreeNode[] = [], updatedAt = '2026-03-01T12:00:00Z') {
	return {
		id,
		slug: id,
		parentId: null,
		position: 0,
		title: `Guide ${id}`,
		summary: '',
		area: '',
		jobs: [],
		symptoms: [],
		ask: '',
		archivedAt: null,
		createdAt: updatedAt,
		updatedAt,
		updatedBy: 'Sam',
		children
	} satisfies WikiTreeNode;
}

//  a
//  |- a1
//  |  |- a1x
//  |- a2
//  b
const tree = [node('a', [node('a1', [node('a1x')]), node('a2')]), node('b')];

describe('tree order', () => {
	it('flattens depth first, parent before children', () => {
		expect(flattenTree(tree).map((n) => n.id)).toEqual(['a', 'a1', 'a1x', 'a2', 'b']);
	});

	it('finds a node and counts what sits under it', () => {
		expect(findNode(tree, 'a1')?.title).toBe('Guide a1');
		expect(findNode(tree, 'zzz')).toBeNull();
		expect(descendantCount(tree[0])).toBe(3);
		expect(descendantCount(tree[1])).toBe(0);
	});
});

describe('breadcrumb', () => {
	it('lists ancestors from the top, without the page itself', () => {
		expect(breadcrumb(tree, 'a1x').map((p) => p.id)).toEqual(['a', 'a1']);
		expect(breadcrumb(tree, 'a').map((p) => p.id)).toEqual([]);
		expect(breadcrumb(tree, 'nope')).toEqual([]);
	});

	it('hands back plain summaries, not nodes with children', () => {
		expect('children' in breadcrumb(tree, 'a1x')[0]).toBe(false);
	});

	it('knows which branches start open', () => {
		expect([...openIds(tree, 'a1x')].sort()).toEqual(['a', 'a1', 'a1x']);
	});
});

describe('previous and next', () => {
	it('follows reading order across levels', () => {
		expect(prevNext(tree, 'a1x')).toMatchObject({ prev: { id: 'a1' }, next: { id: 'a2' } });
		expect(prevNext(tree, 'a2')).toMatchObject({ prev: { id: 'a1x' }, next: { id: 'b' } });
	});

	it('has nothing before the first or after the last', () => {
		expect(prevNext(tree, 'a').prev).toBeNull();
		expect(prevNext(tree, 'b').next).toBeNull();
	});

	it('copes with an unknown page', () => {
		expect(prevNext(tree, 'nope')).toEqual({ prev: null, next: null });
	});
});

describe('recently updated', () => {
	it('is newest first and capped', () => {
		const pages = [
			node('old', [], '2026-01-01T00:00:00Z'),
			node('new', [], '2026-03-01T00:00:00Z'),
			node('mid', [], '2026-02-01T00:00:00Z')
		];
		expect(recentlyUpdated(pages, 2).map((p) => p.id)).toEqual(['new', 'mid']);
	});
});

describe('highlighting', () => {
	it('cuts a snippet around its marks', () => {
		expect(markSegments('no sound at all', [[3, 8]])).toEqual([
			{ text: 'no ', mark: false },
			{ text: 'sound', mark: true },
			{ text: ' at all', mark: false }
		]);
	});

	it('copes with no marks, overlaps and marks past the end', () => {
		expect(markSegments('plain', [])).toEqual([{ text: 'plain', mark: false }]);
		expect(
			markSegments('abcdef', [
				[1, 4],
				[3, 6]
			]).map((s) => s.text)
		).toEqual(['a', 'bcd', 'ef']);
		expect(markSegments('abc', [[2, 99]])).toEqual([
			{ text: 'ab', mark: false },
			{ text: 'c', mark: true }
		]);
	});
});

describe('relative dates', () => {
	const now = new Date('2026-03-20T12:00:00Z');
	const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
	const MIN = 60_000;
	const HOUR = 60 * MIN;
	const DAY = 24 * HOUR;

	it('says just now, minutes and hours', () => {
		expect(relativeDate(ago(20_000), now)).toBe('just now');
		expect(relativeDate(ago(MIN), now)).toBe('1 minute ago');
		expect(relativeDate(ago(12 * MIN), now)).toBe('12 minutes ago');
		expect(relativeDate(ago(HOUR), now)).toBe('1 hour ago');
		expect(relativeDate(ago(5 * HOUR), now)).toBe('5 hours ago');
	});

	it('says yesterday and days', () => {
		expect(relativeDate(ago(30 * HOUR), now)).toBe('yesterday');
		expect(relativeDate(ago(4 * DAY), now)).toBe('4 days ago');
	});

	it('falls back to a date, with the year only when it is not this year', () => {
		expect(relativeDate(ago(10 * DAY), now)).toBe('March 10');
		expect(relativeDate('2025-11-02T15:00:00Z', now)).toBe('November 2, 2025');
	});

	it('gives nothing for a date it cannot read', () => {
		expect(relativeDate('not a date', now)).toBe('');
	});

	it('builds the "last edited" line', () => {
		expect(editedLine(ago(2 * HOUR), 'Pat', now)).toBe('Last edited 2 hours ago by Pat');
		expect(editedLine(ago(10 * DAY), 'Pat', now)).toBe('Last edited on March 10 by Pat');
		expect(editedLine(ago(2 * HOUR), 'Import', now)).toBe('Last edited 2 hours ago');
		expect(editedLine('bad', 'Pat', now)).toBe('');
	});
});
