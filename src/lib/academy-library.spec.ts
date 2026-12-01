import { describe, expect, it } from 'vitest';
import {
	filterLibrary,
	guideJobs,
	itemMeta,
	libraryHref,
	libraryItems,
	libraryQuery
} from './academy-library.js';

const input = {
	courses: [
		{
			slug: 'booth-basics',
			title: 'Booth basics',
			summary: 'Start here',
			job: null,
			progress: { state: 'passed', passed: true }
		},
		{
			slug: 'sound-101',
			title: 'Sound 101',
			summary: 'The desk',
			job: 'sound',
			progress: { state: 'started' }
		}
	],
	guides: [
		{ slug: 'sound/gain', title: 'Setting gain', summary: 'Placeholder words' },
		{ slug: 'slides/new-song', title: 'Add a new song', summary: 'Placeholder words' },
		{ slug: 'rooms', title: 'Rooms', summary: '' }
	],
	practice: true
};

describe('the Academy Library', () => {
	it('lists courses, practice, guides and Churchfront in that order', () => {
		const kinds = libraryItems(input).map((i) => i.kind);
		expect(kinds[0]).toBe('course');
		expect(kinds.at(-1)).toBe('churchfront');
		expect(kinds.indexOf('practice')).toBeLessThan(kinds.indexOf('guide'));
	});

	it('leaves practice out for someone who may not play', () => {
		const items = libraryItems({ ...input, practice: false });
		expect(items.some((i) => i.kind === 'practice')).toBe(false);
	});

	it('keeps guides at their permanent /wiki addresses', () => {
		const g = libraryItems(input).find((i) => i.id === 'guide:sound/gain');
		expect(g?.href).toBe('/wiki/sound/gain');
		expect(g?.jobs).toEqual(['sound']);
	});

	it('maps guide sections to jobs, creative to Photo and Video', () => {
		expect(guideJobs({ slug: 'slides/x' })).toEqual(['pro']);
		expect(guideJobs({ slug: 'creative/x' })).toEqual(['photo', 'video']);
		expect(guideJobs({ slug: 'rooms', jobs: ['sound', 'nonsense'] })).toEqual(['sound']);
	});

	it('filters by kind, by job (keeping items for everyone) and by every typed word', () => {
		const items = libraryItems(input);
		const courses = filterLibrary(items, { kind: 'course', job: null, q: '' });
		expect(courses.map((i) => i.title)).toEqual(['Booth basics', 'Sound 101']);
		const sound = filterLibrary(items, { kind: 'all', job: 'sound', q: '' });
		expect(sound.some((i) => i.title === 'Booth basics')).toBe(true);
		expect(sound.some((i) => i.title === 'Add a new song')).toBe(false);
		const typed = filterLibrary(items, { kind: 'all', job: null, q: 'new song' });
		expect(typed.map((i) => i.title)).toEqual(['Add a new song']);
	});

	it('reads the filter from the address and ignores anything unknown', () => {
		expect(libraryQuery(new URLSearchParams('kind=guide&job=pro&q=%20gain%20'))).toEqual({
			kind: 'guide',
			job: 'pro',
			q: 'gain'
		});
		expect(libraryQuery(new URLSearchParams('kind=nope&job=drums'))).toEqual({
			kind: 'all',
			job: null,
			q: ''
		});
		expect(libraryHref({ kind: 'all' })).toBe('/my/learn/library');
		expect(libraryHref({ kind: 'course', job: 'sound' })).toBe(
			'/my/learn/library?kind=course&job=sound'
		);
	});

	it('says the kind, the job and the state in one line', () => {
		const c = libraryItems(input).find((i) => i.id === 'course:sound-101')!;
		expect(itemMeta(c)).toBe('Course · Sound · In progress');
	});
});
