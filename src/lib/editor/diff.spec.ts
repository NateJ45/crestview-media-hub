// Line diff for the history page. Placeholder text only.
import { describe, expect, it } from 'vitest';
import { collapseDiff, diffLines, diffStats } from './diff';

describe('diffLines', () => {
	it('marks lines only in the old text as del and only in the new as add', () => {
		const d = diffLines('a\nb\nc', 'a\nB\nc\nd');
		expect(d).toEqual([
			{ kind: 'same', text: 'a' },
			{ kind: 'del', text: 'b' },
			{ kind: 'add', text: 'B' },
			{ kind: 'same', text: 'c' },
			{ kind: 'add', text: 'd' }
		]);
		expect(diffStats(d)).toEqual({ added: 2, removed: 1 });
	});
	it('is all same for equal text and handles empty sides', () => {
		expect(diffLines('x\ny', 'x\ny').every((l) => l.kind === 'same')).toBe(true);
		expect(diffLines('', 'a').map((l) => l.kind)).toEqual(['add']);
		expect(diffLines('a', '').map((l) => l.kind)).toEqual(['del']);
		expect(diffLines('', '')).toEqual([]);
	});
	it('treats Windows line endings as the same', () => {
		expect(diffStats(diffLines('a\r\nb', 'a\nb'))).toEqual({ added: 0, removed: 0 });
	});
	it('collapses long unchanged stretches', () => {
		const old = Array.from({ length: 20 }, (_, i) => `line ${i}`);
		const next = [...old];
		next[10] = 'changed';
		const items = collapseDiff(diffLines(old.join('\n'), next.join('\n')), 2);
		expect(items[0]).toEqual({ kind: 'skip', count: 8 });
		expect(items.at(-1)).toEqual({ kind: 'skip', count: 7 });
		expect(items.filter((i) => i.kind === 'del' || i.kind === 'add')).toHaveLength(2);
	});
});
