import { describe, expect, it } from 'vitest';
import { clearAllDrafts, draftKey, DRAFT_KEEP_MS, readDraft, writeDraft } from './form-draft';

function memory() {
	const m = new Map<string, string>();
	return {
		getItem: (k: string) => m.get(k) ?? null,
		setItem: (k: string, v: string) => void m.set(k, v),
		removeItem: (k: string) => void m.delete(k),
		key: (i: number) => [...m.keys()][i] ?? null,
		get length() {
			return m.size;
		}
	};
}

describe('form drafts', () => {
	it('keeps words for one person and one form, and drops empty ones', () => {
		const s = memory();
		const key = draftKey('abc', 'problem');
		writeDraft(s, key, { what: 'The mic hums', note: '  ' }, 1000);
		expect(readDraft(s, key, 2000)).toEqual({ what: 'The mic hums' });
		expect(readDraft(s, draftKey('other', 'problem'), 2000)).toBeNull();
		writeDraft(s, key, { what: '' }, 3000);
		expect(s.length).toBe(0);
	});

	it('forgets a draft after a week', () => {
		const s = memory();
		writeDraft(s, 'cv-draft:a:b', { what: 'x' }, 0);
		expect(readDraft(s, 'cv-draft:a:b', DRAFT_KEEP_MS + 1)).toBeNull();
		expect(s.length).toBe(0);
	});

	it('clears every draft and nothing else', () => {
		const s = memory();
		s.setItem('library-recent', '[]');
		writeDraft(s, draftKey('a', 'one'), { x: '1' });
		writeDraft(s, draftKey('b', 'two'), { x: '2' });
		clearAllDrafts(s);
		expect(s.length).toBe(1);
		expect(s.getItem('library-recent')).toBe('[]');
	});
});
