import { describe, expect, it } from 'vitest';
import {
	addItem,
	archiveItem,
	assignIds,
	canMove,
	checkField,
	isSafeLink,
	mergeProblems,
	moveItem,
	moveWords,
	restoreItem,
	setField,
	validateItems,
	type ListField,
	type ListItem
} from './list-editor.js';

const mk = (...ids: string[]): ListItem[] => ids.map((id) => ({ id, title: id }));
const order = (l: ListItem[]) => l.map((i) => i.id).join(',');

describe('moving', () => {
	it('moves down and up', () => {
		expect(order(moveItem(mk('a', 'b', 'c'), 'a', 1))).toBe('b,a,c');
		expect(order(moveItem(mk('a', 'b', 'c'), 'c', -1))).toBe('a,c,b');
	});
	it('does nothing at the ends or for an unknown id', () => {
		const l = mk('a', 'b');
		expect(moveItem(l, 'a', -1)).toBe(l);
		expect(moveItem(l, 'b', 1)).toBe(l);
		expect(moveItem(l, 'zz', 1)).toBe(l);
		expect(canMove(l, 'a', -1)).toBe(false);
		expect(canMove(l, 'a', 1)).toBe(true);
	});
	it('steps over archived items', () => {
		const l = archiveItem(mk('a', 'b', 'c'), 'b');
		expect(order(moveItem(l, 'a', 1))).toBe('c,b,a');
		expect(canMove(l, 'c', 1)).toBe(false);
	});
	it('does not change the input', () => {
		const l = mk('a', 'b');
		moveItem(l, 'a', 1);
		expect(order(l)).toBe('a,b');
	});
	it('says where it went', () => {
		expect(moveWords('Intro', mk('b', 'a'), 'a')).toBe('Intro, moved to place 2 of 2.');
	});
});

describe('archive and restore', () => {
	it('archives without deleting', () => {
		const l = archiveItem(mk('a', 'b'), 'a');
		expect(l).toHaveLength(2);
		expect(l[0].archived).toBe(true);
		expect(l[1].archived).toBeUndefined();
	});
	it('restores to the end of the live items', () => {
		const l = restoreItem(archiveItem(mk('a', 'b', 'c'), 'a'), 'a');
		expect(order(l)).toBe('b,c,a');
		expect(l.every((i) => !i.archived)).toBe(true);
	});
	it('restores into an otherwise empty list', () => {
		expect(order(restoreItem(archiveItem(mk('a'), 'a'), 'a'))).toBe('a');
	});
});

describe('adding and ids', () => {
	it('adds at the end', () => {
		expect(order(addItem(mk('a'), { id: 'n', title: '' }))).toBe('a,n');
	});
	it('gives a fresh id when the factory id is missing or taken', () => {
		expect(order(addItem(mk('a'), { id: 'a', title: 'x' }, () => 'fresh'))).toBe('a,fresh');
		expect(order(addItem(mk('a'), { id: '' }, () => 'f2'))).toBe('a,f2');
	});
	it('assignIds keeps existing ids and fills the rest', () => {
		let n = 0;
		const out = assignIds([{ id: 'x' }, {}, { id: '' }], () => `g${++n}`);
		expect(out.map((i) => i.id)).toEqual(['x', 'g1', 'g2']);
	});
	it('uses real uuids by default', () => {
		const [a] = assignIds([{}]);
		expect(a.id).toMatch(/^[0-9a-f-]{36}$/);
	});
	it('setField changes one item only', () => {
		const l = setField(mk('a', 'b'), 'b', 'title', 'New');
		expect(l[0].title).toBe('a');
		expect(l[1].title).toBe('New');
	});
});

describe('checks', () => {
	const url: ListField = { key: 'link', label: 'Link', type: 'url', required: true };
	it('accepts the allowed link forms', () => {
		for (const ok of ['/my/learn', '#top', 'https://a.org/x', 'http://a.org', 'mailto:a@b.org']) {
			expect(isSafeLink(ok)).toBe(true);
		}
	});
	it('refuses everything else', () => {
		const bad = [
			'//evil.org',
			'javascript:alert(1)',
			'data:text/html,x',
			'ftp://a',
			'a b',
			'a.org',
			''
		];
		for (const b of bad) expect(isSafeLink(b)).toBe(false);
	});
	it('required, max, url and select', () => {
		expect(checkField(url, '')).toMatch(/needed/);
		expect(checkField(url, 'javascript:x')).toMatch(/should start/);
		expect(checkField(url, '/ok')).toBe('');
		expect(checkField({ key: 't', label: 'Title', type: 'text', max: 3 }, 'abcd')).toMatch(
			/up to 3/
		);
		expect(checkField({ key: 't', label: 'Note', type: 'textarea' }, '')).toBe('');
		const sel: ListField = {
			key: 'job',
			label: 'Job',
			type: 'select',
			options: [{ value: 'a', label: 'A' }]
		};
		expect(checkField(sel, 'b')).toMatch(/Pick one/);
		expect(checkField(sel, 'a')).toBe('');
		expect(checkField({ key: 'x', label: 'X', type: 'checkbox', required: true }, false)).toBe('');
	});
	it('validates live items only', () => {
		const items = archiveItem(
			[
				{ id: 'a', link: '' },
				{ id: 'b', link: 'nope' },
				{ id: 'c', link: '/ok' }
			],
			'a'
		);
		expect(validateItems(items, [url])).toEqual({
			b: { link: expect.stringMatching(/should start/) }
		});
	});
	it('merges local over server problems', () => {
		const m = mergeProblems({ a: { t: 'local' } }, { a: { t: 'server', u: 'srv' }, b: { t: 'x' } });
		expect(m).toEqual({ a: { t: 'local', u: 'srv' }, b: { t: 'x' } });
	});
});
