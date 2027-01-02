import { describe, expect, it } from 'vitest';
import { DEFAULT_PRIVACY, privacyBlocks, privacyDate, validatePrivacy } from './privacy.js';

describe('privacy words', () => {
	it('reads headings, paragraphs and lists from plain text', () => {
		expect(
			privacyBlocks('One line\nwraps on.\n\n## A heading\n- First\n  carries on\n- Second\n\nLast.')
		).toEqual([
			{ kind: 'para', text: 'One line wraps on.' },
			{ kind: 'heading', text: 'A heading' },
			{ kind: 'list', items: ['First carries on', 'Second'] },
			{ kind: 'para', text: 'Last.' }
		]);
	});

	it('keeps markup as plain text (nothing is drawn as HTML)', () => {
		expect(privacyBlocks('<b>hi</b>')).toEqual([{ kind: 'para', text: '<b>hi</b>' }]);
	});

	it('reads what the formatted editor writes: escapes, marks and links come out as words', () => {
		expect(
			privacyBlocks(
				'Ask \\@ the desk, 5 \\* 2 &lt;ok&gt;.\n\n## A **bold** heading\n\n- [a link](https://example.com) and *this*\n- Two'
			)
		).toEqual([
			{ kind: 'para', text: 'Ask @ the desk, 5 * 2 <ok>.' },
			{ kind: 'heading', text: 'A bold heading' },
			{ kind: 'list', items: ['a link and this', 'Two'] }
		]);
	});

	it('reads the built-in copy as headings, paragraphs and lists', () => {
		const kinds = privacyBlocks(DEFAULT_PRIVACY.body).map((b) => b.kind);
		expect(
			privacyBlocks(DEFAULT_PRIVACY.body).flatMap((b) => (b.kind === 'heading' ? [b.text] : []))
		).toEqual([
			'What we keep',
			'Under 18s',
			'Who can see it',
			'Who helps us run it',
			'How long we keep it',
			'What we never do',
			'How to ask'
		]);
		expect(kinds).toContain('list');
		expect(privacyBlocks(DEFAULT_PRIVACY.body)[0]).toMatchObject({ kind: 'para' });
	});

	it('has a built-in copy that passes its own check, names no one and uses no em-dash', () => {
		expect(validatePrivacy(DEFAULT_PRIVACY).ok).toBe(true);
		const all = DEFAULT_PRIVACY.title + DEFAULT_PRIVACY.body;
		expect(all).not.toContain('—');
		expect(all).not.toMatch(/@|https?:/);
		// Any leader can be asked: the page is public, so it names nobody, by word or by token.
		expect(all).not.toMatch(/\{\w+\}/);
		expect(all).toContain('the month a young person turns 18, never a date of birth');
	});

	it('wants a heading and some words under the headings', () => {
		const r = validatePrivacy({ title: ' ', body: '## Only a heading' });
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.problems.map((p) => p.field)).toEqual(['title', 'body']);
	});

	it('dates in church time', () => {
		expect(privacyDate('2026-12-04T03:00:00Z')).toBe('December 3, 2026');
	});
});
