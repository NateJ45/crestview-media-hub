import { describe, expect, it } from 'vitest';
import { jobs, streamedService, thisSunday } from './hub';
import { jobDetails, jobLearn, jobWhy, nextTab, placeholderAlt } from './jobs';
import { storyJobItems } from './pages/shared';
import { coordinatorList, toggleOpen } from './involved';

const allCopy = jobDetails.flatMap((j) => [j.text, j.when, j.need, j.cta, j.photoLabel]);

describe('jobs page', () => {
	it('has one entry per job, in the hub order, with the same names', () => {
		expect(jobDetails.map((j) => [j.key, j.name])).toEqual(jobs.map((j) => [j.key, j.name]));
	});

	it('names the streamed service time wherever Stream and Camera mention it', () => {
		const time = streamedService(thisSunday.services)?.time;
		for (const key of ['stream', 'cam']) {
			expect(jobDetails.find((j) => j.key === key)?.when).toContain(time);
		}
	});

	it('moves between tabs with arrows, Home and End, wrapping at the ends', () => {
		expect(nextTab(0, 'ArrowRight', 4)).toBe(1);
		expect(nextTab(3, 'ArrowRight', 4)).toBe(0);
		expect(nextTab(0, 'ArrowLeft', 4)).toBe(3);
		expect(nextTab(2, 'Home', 4)).toBe(0);
		expect(nextTab(1, 'End', 4)).toBe(3);
		expect(nextTab(1, 'Enter', 4)).toBeNull();
	});

	it('turns a photo label into placeholder alt text', () => {
		expect(placeholderAlt('Photo: the sound desk')).toBe('Photo placeholder: the sound desk');
	});
});

describe('joining', () => {
	it('opens one row at a time and closes the open row on a second tap', () => {
		expect(toggleOpen(0, 2)).toBe(2);
		expect(toggleOpen(2, 2)).toBe(-1);
		expect(toggleOpen(-1, 0)).toBe(0);
	});

	it('lists coordinators in plain English', () => {
		expect(coordinatorList(['Nathan', 'Josh', 'Leslie'])).toBe('Nathan, Josh or Leslie');
		expect(coordinatorList(['Nathan'])).toBe('Nathan');
	});
});

describe('page copy', () => {
	it('has no em-dashes and no unfilled [placeholders]', () => {
		for (const text of allCopy) {
			expect(text).not.toContain('—');
			expect(text).not.toMatch(/\[[^\]]*\]/);
		}
	});
});

describe('story jobs', () => {
	it('lists all six jobs, AV then Creative, each with why and learn words and no em-dashes', () => {
		const items = storyJobItems();
		expect(items.map((j) => j.key)).toEqual(['sound', 'pp', 'stream', 'cam', 'photo', 'video']);
		for (const j of items) {
			expect(j.why).toBe(jobWhy[j.key]);
			expect(j.learn).toBe(jobLearn[j.key]);
			expect(`${j.why}${j.learn}`).not.toContain('—');
		}
	});
});
