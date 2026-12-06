import { describe, expect, it } from 'vitest';
import {
	ACADEMY_PLACES,
	WARM_FOR_MS,
	mayFetchAhead,
	nextLessonHref,
	placeDataUrl,
	placesToWarm
} from './learn-preload.js';
import { dataKey, dataPagePath, isInstantMemory } from './instant.js';

describe('placeDataUrl', () => {
	it("is the page-only data request a tap makes, the address the tab's store keys on", () => {
		const url = new URL(placeDataUrl('/my/learn/library'), 'https://hub.example');
		expect(dataPagePath(url.pathname)).toBe('/my/learn/library');
		expect(dataKey(url)).toBe('/my/learn/library/__data.json?x-sveltekit-invalidated=001');
	});
});

const base = '/my/learn/c/course-a';

describe('nextLessonHref', () => {
	it('is the next lesson once this one is done', () => {
		expect(nextLessonHref({ base, next: { id: 'two' }, done: true, hasCheck: false, n: 1 })).toBe(
			`${base}/two`
		);
	});
	it('carries "Lesson n done" after a check, as the lead button does', () => {
		expect(nextLessonHref({ base, next: { id: 'two' }, done: true, hasCheck: true, n: 1 })).toBe(
			`${base}/two?done=1`
		);
	});
	it('is nothing while the lesson is not done: the mark comes first', () => {
		expect(
			nextLessonHref({ base, next: { id: 'two' }, done: false, hasCheck: false, n: 1 })
		).toBeNull();
	});
	it('is never the exam, whose load opens a draw', () => {
		const href = nextLessonHref({ base, next: null, done: true, hasCheck: true, n: 3 });
		expect(href).toBeNull();
	});
});

describe('placesToWarm', () => {
	it('names only places the tab may keep a copy of, never a quiz, lesson or form page', () => {
		for (const p of ACADEMY_PLACES) expect(isInstantMemory(p)).toBe(true);
		expect(ACADEMY_PLACES.some((p) => /quiz|paths|\/c\//.test(p))).toBe(false);
	});
	it('leaves out the place on screen', () => {
		expect(placesToWarm('/my/learn', new Map(), 0)).toEqual([
			'/my/learn/library',
			'/my/learn/progress'
		]);
	});
	it('does not fetch a place again while its copy is still good', () => {
		const warmed = new Map([['/my/learn/library', 1000]]);
		expect(placesToWarm('/my/learn', warmed, 1000 + WARM_FOR_MS - 1)).toEqual([
			'/my/learn/progress'
		]);
		expect(placesToWarm('/my/learn', warmed, 1000 + WARM_FOR_MS)).toContain('/my/learn/library');
	});
});

describe('mayFetchAhead', () => {
	it('holds back on Save-Data and 2g', () => {
		expect(mayFetchAhead(undefined)).toBe(true);
		expect(mayFetchAhead({ effectiveType: '4g' })).toBe(true);
		expect(mayFetchAhead({ saveData: true })).toBe(false);
		expect(mayFetchAhead({ effectiveType: '2g' })).toBe(false);
		expect(mayFetchAhead({ effectiveType: 'slow-2g' })).toBe(false);
	});
});
