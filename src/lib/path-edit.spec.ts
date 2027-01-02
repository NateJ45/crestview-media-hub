import { describe, expect, it } from 'vitest';
import {
	courseStepFor,
	guideStepFor,
	pathBlocked,
	stepGap,
	stepOpens,
	sundaySteps,
	videoStepFor
} from './path-edit.js';
import type { PathStep } from './training-paths.js';

const guides = [
	{ slug: 'cameras', title: 'Camera basics', stand: 'live' as const },
	{ slug: 'cameras/tripod', title: 'The tripod', stand: 'changes' as const },
	{ slug: 'cameras/zoom', title: 'Zooming', stand: 'draft' as const },
	{ slug: 'cameras/focus', title: 'Focus', stand: 'empty' as const }
];
const courses = [
	{ slug: 'first-sunday', title: 'Your first Sunday', live: true },
	{ slug: 'later', title: 'Later on', live: false }
];
const step = (s: Partial<PathStep>): PathStep => ({
	id: 'a',
	kind: 'guide',
	title: 'Read it',
	ref: '',
	...s
});

describe('a new step has words of its own ready', () => {
	it('names the guide, the course or the video it opens', () => {
		expect(guideStepFor(guides[0])).toEqual({
			kind: 'guide',
			title: 'Read "Camera basics"',
			ref: 'cameras'
		});
		expect(courseStepFor(courses[0]).title).toBe('Pass the course "Your first Sunday"');
		expect(videoStepFor({ href: 'https://youtu.be/a', title: 'Start here' }).title).toBe(
			'Watch "Start here"'
		);
		expect(videoStepFor({ href: 'https://youtu.be/a', title: '' }).title).toBe('Watch the video');
	});

	it('offers the three Sunday steps in the words of the job, with the level each one makes', () => {
		for (const job of ['camera', 'sound', 'pro', 'stream', 'photo', 'video'] as const) {
			const list = sundaySteps(job);
			expect(list.map((s) => s.kind)).toEqual(['shadow', 'beside', 'alone']);
			expect(list.map((s) => s.level)).toEqual(['Learning', 'Learning', 'Trained']);
			expect(list.every((s) => s.title.length > 8 && s.ref === '')).toBe(true);
		}
		expect(sundaySteps('sound')[2].title).toBe('Run the sound desk on your own');
	});
});

describe('what a step opens', () => {
	it('gives the name only when the step does not say it already', () => {
		expect(stepOpens(step({ ref: 'cameras' }), guides, courses)).toBe('Guide: Camera basics');
		expect(stepOpens(step({ ref: 'cameras', title: 'Read camera basics' }), guides, courses)).toBe(
			'Guide'
		);
		expect(stepOpens(step({ kind: 'course', ref: 'later' }), guides, courses)).toBe(
			'Course: Later on'
		);
		expect(stepOpens(step({ kind: 'video', ref: 'https://youtu.be/a' }), guides, courses)).toBe(
			'Video on YouTube'
		);
		expect(stepOpens(step({ kind: 'alone' }), guides, courses)).toBe('A leader signs it off');
	});

	it('says when nobody could open it', () => {
		expect(stepGap(step({ ref: 'cameras' }), guides, courses)).toBeNull();
		expect(stepGap(step({ ref: 'cameras/tripod' }), guides, courses)).toBeNull();
		expect(stepGap(step({ ref: 'cameras/zoom' }), guides, courses)).toBe('draft');
		expect(stepGap(step({ ref: 'cameras/focus' }), guides, courses)).toBe('draft');
		expect(stepGap(step({ ref: 'cameras/old' }), guides, courses)).toBe('gone');
		expect(stepGap(step({}), guides, courses)).toBe('none');
		expect(stepGap(step({ kind: 'course', ref: 'later' }), guides, courses)).toBe('draft');
		expect(stepGap(step({ kind: 'video', ref: 'https://x.test' }), guides, courses)).toBeNull();
		expect(stepGap(step({ kind: 'shadow' }), guides, courses)).toBeNull();
	});
});

describe('a path that would lead to a missing page cannot go live', () => {
	it('names the step and what to do', () => {
		const ok = [step({ ref: 'cameras' }), step({ id: 'b', kind: 'alone' })];
		expect(pathBlocked(ok, guides, courses)).toBe('');
		expect(pathBlocked([...ok, step({ id: 'c', ref: 'cameras/zoom' })], guides, courses)).toBe(
			'Step 3 opens "Zooming", which is not published yet. Publish that guide first, or pick another one.'
		);
		expect(pathBlocked([step({ kind: 'course', ref: 'gone' })], guides, courses)).toBe(
			'Step 1 opens a course that is not there any more. Pick another one.'
		);
	});

	it('lets a step that names nothing through: it opens the guides of the job', () => {
		expect(pathBlocked([step({})], guides, courses)).toBe('');
	});
});
