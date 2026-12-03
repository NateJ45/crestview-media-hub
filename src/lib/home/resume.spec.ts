// Module 3, the pure half: the mark's value both ways, the offers' order and trim, and when
// the card is drawn at all. Placeholder names and content only.
import { describe, expect, it } from 'vitest';
import { cellsFor } from './layout.js';
import { formatResume, parseResume, pickNexts, resume, type ResumeRef } from './resume.js';
import type { HomeData, HomeInput, NextOffer, ResumeItem } from './types.js';

const REFS: ResumeRef[] = [
	{ kind: 'lesson', course: 'sound-basics', lesson: 'mic-check' },
	{ kind: 'exam', course: 'sound-basics' },
	{ kind: 'drill', drill: 'on-cue' },
	{ kind: 'trainer', trainer: 'desk' }
];

const item = (over: Partial<ResumeItem> = {}): ResumeItem => ({
	kind: 'lesson',
	title: 'Mic check',
	where: 'Sound basics',
	href: '/my/learn/c/sound-basics/mic-check',
	progress: { done: 1, total: 4 },
	...over
});

const offer = (kind: NextOffer['kind'], href: string): NextOffer => ({
	kind,
	text: `Offer ${kind}`,
	href
});

const input = (data: Partial<HomeData>): HomeInput =>
	({
		person: { rota: 'Sam', roles: ['volunteer'], teams: [] },
		now: new Date('2026-12-02T12:00:00Z'),
		data: { live: false, resume: null, nexts: [], ...data } as HomeData
	}) as HomeInput;

describe('the resume mark value', () => {
	it('round-trips every kind', () => {
		for (const ref of REFS) expect(parseResume(formatResume(ref))).toEqual(ref);
	});

	it('reads junk as nothing, never throwing', () => {
		for (const bad of [
			null,
			undefined,
			42,
			'',
			'lesson',
			'lesson:',
			'lesson:a',
			'lesson:a/b/c',
			'lesson:../x/y',
			'exam:',
			'exam:a b',
			'drill:',
			'drill:<script>',
			'trainer:piano',
			'other:thing'
		])
			expect(parseResume(bad)).toBeNull();
	});
});

describe('pickNexts', () => {
	it('orders path, lesson, exam, drill, interest and keeps two', () => {
		const all = [
			offer('drill', '/d'),
			offer('interest', '/i'),
			offer('lesson', '/l'),
			offer('path', '/p'),
			offer('exam', '/e')
		];
		expect(pickNexts(all, null).map((o) => o.kind)).toEqual(['path', 'lesson']);
		expect(pickNexts(all, null, 4).map((o) => o.kind)).toEqual(['path', 'lesson', 'exam', 'drill']);
	});

	it('never repeats the thing already offered as Resume, or a link twice', () => {
		const r = item({ href: '/l' });
		const got = pickNexts([offer('lesson', '/l'), offer('path', '/p'), offer('drill', '/p')], r);
		expect(got.map((o) => o.href)).toEqual(['/p']);
	});

	it('takes one of each kind at most', () => {
		const got = pickNexts([offer('lesson', '/a'), offer('lesson', '/b')], null);
		expect(got).toHaveLength(1);
	});
});

describe('the resume module', () => {
	const build = (data: Partial<HomeData>) => resume.build(input(data), 'av');

	it('draws nothing when there is nothing to say', () => {
		expect(build({})).toBeNull();
	});

	it('draws the unfinished thing alone', () => {
		expect(build({ resume: item() })).toEqual({ kind: 'resume', resume: item(), nexts: [] });
	});

	it('draws offers alone when nothing is unfinished', () => {
		const v = build({ nexts: [offer('path', '/p')] });
		expect(v).toEqual({ kind: 'resume', resume: null, nexts: [offer('path', '/p')] });
	});

	it('is hidden during a live run', () => {
		expect(build({ live: true, resume: item(), nexts: [offer('path', '/p')] })).toBeNull();
	});

	it('has a cell beside New since', () => {
		const cells = cellsFor(
			[{ id: 'resume', view: { kind: 'resume', resume: item(), nexts: [] } }],
			{ hasLater: false, hasNeeds: false }
		);
		expect(cells.map((c) => c.key)).toEqual(['resume']);
	});
});
