import { describe, expect, it } from 'vitest';
import {
	filterLibrary,
	guideJobs,
	itemMeta,
	libraryHref,
	libraryItems,
	libraryQuery,
	libraryShelves,
	libraryView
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

	it('says "Passed" on the drills this person has passed, and nothing on the rest', () => {
		const drills = (passed?: ReadonlySet<string>) =>
			libraryItems({ ...input, passed }).filter((i) => i.id.startsWith('drill:'));
		const [first] = drills();
		const id = first.id.slice('drill:'.length);
		expect(drills().every((i) => i.state === '')).toBe(true);
		const after = drills(new Set([id]));
		expect(after.filter((i) => i.state === 'Passed').map((i) => i.id)).toEqual([first.id]);
		expect(after.every((i) => i.summary)).toBe(true);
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
		expect(guideJobs({ slug: 'rooms', jobs: ['pp', 'cam'] })).toEqual(['pro', 'camera']);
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

describe('the Library shelves', () => {
	const shelfInput = {
		courses: [
			{
				slug: 's-201',
				title: 'Sound 201',
				summary: '',
				job: 'sound',
				level: 'Intermediate',
				progress: { state: 'not-started' }
			},
			{
				slug: 's-101',
				title: 'Sound 101',
				summary: '',
				job: 'sound',
				level: 'Beginner',
				progress: { state: 'not-started' }
			},
			{
				slug: 'team-101',
				title: 'Team 101',
				summary: '',
				job: null,
				level: 'Beginner',
				progress: { state: 'not-started' }
			}
		],
		guides: [
			{ slug: 'sound/gain', title: 'Setting gain', summary: '' },
			{ slug: 'troubleshooting/no-sound', title: 'No sound', summary: '', jobs: ['sound'] },
			{ slug: 'start', title: 'Start here', summary: '', jobs: ['sound', 'stream', 'camera'] }
		],
		practice: false
	};
	const items = libraryItems(shelfInput);

	it('puts one or two jobs on those shelves, and none or three-plus on "For everyone"', () => {
		const shelves = libraryShelves(items);
		const everyone = shelves.find((s) => s.id === 'everyone')!;
		expect(everyone.courses.map((i) => i.title)).toEqual(['Team 101']);
		expect(everyone.learn.map((i) => i.title)).toEqual(['Start here', 'Churchfront']);
		const sound = shelves.find((s) => s.id === 'sound')!;
		expect(sound.learn.map((i) => i.title)).toEqual(['Setting gain']);
		expect(sound.count).toBe(4);
	});

	it('orders courses easiest first and splits fixes from guides to learn from', () => {
		const sound = libraryShelves(items).find((s) => s.id === 'sound')!;
		expect(sound.courses.map((i) => i.title)).toEqual(['Sound 101', 'Sound 201']);
		expect(sound.fix.map((i) => i.title)).toEqual(['No sound']);
	});

	it('leads with your own jobs, then everyone, and leaves empty shelves out', () => {
		expect(libraryShelves(items).map((s) => s.id)).toEqual(['everyone', 'sound']);
		const mine = libraryShelves(items, ['sound']);
		expect(mine.map((s) => s.id)).toEqual(['sound', 'everyone']);
		expect(mine[0].mine).toBe(true);
	});

	it('browses as shelves and turns into a table once you search or pick guides or practice', () => {
		expect(libraryView({ kind: 'all', q: '' })).toBe('shelves');
		expect(libraryView({ kind: 'course', q: '' })).toBe('shelves');
		expect(libraryView({ kind: 'all', q: 'gain' })).toBe('table');
		expect(libraryView({ kind: 'guide', q: '' })).toBe('table');
		expect(libraryView({ kind: 'churchfront', q: '' })).toBe('churchfront');
	});
});
