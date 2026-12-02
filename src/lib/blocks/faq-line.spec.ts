import { describe, expect, it } from 'vitest';
import { defaultPage } from '#lib/content/pages/index.js';
import { faqLines } from './faq-line';
import { validatePageMeta } from './validate';
import type { Block } from './types';

const home = () => defaultPage('home').blocks;

describe('roles line under the questions', () => {
	it('pairs home questions with the roles line that follows them', () => {
		const pairs = faqLines(home());
		expect(pairs.get('questions')?.id).toBe('roles');
	});

	it('skips a hidden block between them, and drops a hidden line', () => {
		const blocks = home();
		const qi = blocks.findIndex((b) => b.id === 'questions');
		const hiddenText: Block = { id: 'x', type: 'text', variant: 'tint', text: 'x', hidden: true };
		const withGap = [...blocks.slice(0, qi + 1), hiddenText, ...blocks.slice(qi + 1)];
		expect(faqLines(withGap).get('questions')?.id).toBe('roles');
		const hiddenLine = blocks.map((b) => (b.id === 'roles' ? { ...b, hidden: true } : b));
		expect(faqLines(hiddenLine).size).toBe(0);
	});

	it('leaves the line on its own when the questions are hidden', () => {
		const blocks = home().map((b) => (b.id === 'questions' ? { ...b, hidden: true } : b));
		expect(faqLines(blocks).size).toBe(0);
	});

	it('leaves a line that does not follow questions alone', () => {
		const blocks = home().filter((b) => b.id !== 'questions');
		expect(faqLines(blocks).size).toBe(0);
	});

	it('home questions carry a valid photo ref, and a page without one still validates', () => {
		const meta = defaultPage('home');
		const q = meta.blocks.find((b) => b.id === 'questions');
		expect(q && 'photo' in q && q.photo).toMatch(/^media:/);
		expect(validatePageMeta(meta).ok).toBe(true);
		const bare = {
			...meta,
			blocks: meta.blocks.map((b) => (b.id === 'questions' ? { ...b, photo: undefined } : b))
		};
		expect(validatePageMeta(JSON.parse(JSON.stringify(bare))).ok).toBe(true);
		const bad = {
			...meta,
			blocks: meta.blocks.map((b) => (b.id === 'questions' ? { ...b, photo: 'nope' } : b))
		};
		const r = validatePageMeta(bad);
		expect(r.ok).toBe(false);
		expect(r.ok ? '' : r.problems.join(' ')).toMatch(/photo/);
	});
});
