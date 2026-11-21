import { describe, expect, it } from 'vitest';
import { jobs, navItems, streamedService, thisSunday } from './hub';
import { jobDetails, nextTab, placeholderAlt } from './jobs';
import { sundaySteps } from './sunday';
import { coordinatorList, involvedSteps, joinFormUrl, toggleOpen } from './involved';

// The public places plus the sign-up form (reached from "Try a Sunday", not the nav).
const routes = new Set<string>([...navItems.map((n) => n.href), '/try']);
const allCopy = [
	...jobDetails.flatMap((j) => [j.text, j.when, j.need, j.cta, j.photoLabel]),
	...sundaySteps.flatMap((s) => [s.when, s.title, s.text]),
	...involvedSteps.flatMap((s) => [s.title, s.text, s.meta, s.photoLabel, s.link?.label ?? ''])
];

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

describe('Sunday page', () => {
	it('has six steps, ending on air at the streamed service time', () => {
		expect(sundaySteps).toHaveLength(6);
		const time = streamedService(thisSunday.services)?.time ?? '';
		expect(sundaySteps.at(-1)?.when).toContain(time);
	});

	it('only tags real jobs or the whole team, and badges a tagged crew', () => {
		const keys = new Set<string>([...jobs.map((j) => j.key), 'team']);
		for (const s of sundaySteps) {
			expect(s.tags.length).toBeGreaterThan(0);
			for (const t of s.tags) expect(keys.has(t)).toBe(true);
			expect(s.tags).toContain(s.badge);
		}
	});
});

describe('get involved page', () => {
	it('has five steps, each with a photo label and a link or a person to find', () => {
		expect(involvedSteps).toHaveLength(5);
		for (const s of involvedSteps) expect(s.photoLabel.startsWith('Photo: ')).toBe(true);
	});

	it('links only to hub pages or the join form', () => {
		for (const s of involvedSteps) {
			if (s.link) expect(routes.has(s.link.href) || s.link.href === joinFormUrl).toBe(true);
		}
	});

	it('opens one row at a time and closes the open row on a second tap', () => {
		expect(toggleOpen(0, 2)).toBe(2);
		expect(toggleOpen(2, 2)).toBe(-1);
		expect(toggleOpen(-1, 0)).toBe(0);
	});

	it('lists coordinators in plain English', () => {
		expect(coordinatorList(['Nathan', 'Josh', 'Jess'])).toBe('Nathan, Josh or Jess');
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
