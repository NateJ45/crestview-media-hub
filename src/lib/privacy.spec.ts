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

	it('has a built-in copy that passes its own check, names no one and uses no em-dash', () => {
		expect(validatePrivacy(DEFAULT_PRIVACY).ok).toBe(true);
		const all = DEFAULT_PRIVACY.title + DEFAULT_PRIVACY.body;
		expect(all).not.toContain('—');
		expect(all).not.toMatch(/@|https?:/);
		expect(all).toContain('{coordinators}');
		expect(all).toContain('month they turn 18');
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
