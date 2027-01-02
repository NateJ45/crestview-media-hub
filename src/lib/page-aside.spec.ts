import { describe, expect, it } from 'vitest';
import type { DocHeading } from '#lib/editor/types.js';
import { leaderWords, type PathStep } from '#lib/training-paths.js';
import {
	checklistRing,
	contentsOf,
	lessonAside,
	pathNeeds,
	stepsLeftWords,
	worthContents
} from './page-aside.js';

const h = (id: string, text: string, level: DocHeading['level'] = 2): DocHeading => ({
	id,
	text,
	level
});

describe('contentsOf', () => {
	it('keeps h2 and h3 with text, in order, once each', () => {
		const out = contentsOf([
			h('a', 'First'),
			h('b', 'Detail', 3),
			h('c', 'Deep', 4),
			h('d', '   '),
			h('a', 'First again')
		]);
		expect(out.map((x) => x.id)).toEqual(['a', 'b']);
	});
	it('is worth drawing from two headings', () => {
		expect(worthContents([h('a', 'Only')])).toBe(false);
		expect(worthContents([h('a', 'One'), h('b', 'Two')])).toBe(true);
	});
});

describe('pathNeeds', () => {
	const steps: (PathStep & { mark?: unknown })[] = [
		{ id: 's1', kind: 'video', title: 'Watch', ref: 'https://example.com', mark: {} },
		{ id: 's2', kind: 'course', title: 'Course', ref: 'sound-101' },
		{ id: 's3', kind: 'guide', title: 'Guide', ref: 'sound' },
		{ id: 's4', kind: 'shadow', title: 'Shadow', ref: '' },
		{ id: 's5', kind: 'alone', title: 'Alone', ref: '' }
	];
	const n = pathNeeds(steps);
	it('counts done, left and who finishes the rest', () => {
		expect(n).toMatchObject({ done: 1, left: 4, total: 5, self: 1, auto: 1, coordinator: 2 });
		expect(n.next?.id).toBe('s2');
	});
	it('lists the linked courses once and says who signs off', () => {
		expect(n.courses).toEqual(['sound-101']);
		expect(n.signOff).toBe('A leader signs off the 2 Sunday steps once you have done each one.');
	});
	it('says nothing about sign-off when no Sunday step is left', () => {
		expect(pathNeeds([{ id: 'a', kind: 'guide', title: 'G', ref: 'x', mark: {} }]).signOff).toBe(
			''
		);
		expect(pathNeeds([{ id: 'a', kind: 'shadow', title: 'S', ref: '' }]).signOff).toBe(
			'A leader signs off the Sunday step once you have done it.'
		);
	});
	it('puts the leaders first names in the sign-off sentence', () => {
		const shadow: PathStep[] = [{ id: 'a', kind: 'shadow', title: 'S', ref: '' }];
		expect(pathNeeds(shadow, leaderWords(['Sam', 'Pat'])).signOff).toBe(
			'Sam or Pat signs off the Sunday step once you have done it.'
		);
		expect(pathNeeds(shadow, leaderWords(['Sam'])).signOff).toBe(
			'Sam signs off the Sunday step once you have done it.'
		);
	});
	it('words the steps left', () => {
		expect(stepsLeftWords(0)).toBe('All done');
		expect(stepsLeftWords(1)).toBe('1 step left');
		expect(stepsLeftWords(3)).toBe('3 steps left');
	});
});

describe('checklistRing', () => {
	it('is null without steps and never passes the total', () => {
		expect(checklistRing(null)).toBeNull();
		expect(checklistRing({ checklistDone: 0, checklistSteps: 0 })).toBeNull();
		expect(checklistRing({ checklistDone: 9, checklistSteps: 4 })).toEqual({ value: 4, max: 4 });
		expect(checklistRing({ checklistDone: 1, checklistSteps: 4 })).toEqual({ value: 1, max: 4 });
	});
});

describe('lessonAside', () => {
	it('points to the next lesson, then the quiz', () => {
		expect(lessonAside({ n: 1, of: 3, done: 1, hasNext: true })).toMatchObject({
			value: 1,
			max: 3,
			where: 'Lesson 1 of 3',
			next: 'lesson'
		});
		expect(lessonAside({ n: 3, of: 3, done: 2, hasNext: false }).next).toBe('quiz');
	});
});
