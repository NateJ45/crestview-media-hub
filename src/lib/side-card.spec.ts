import { describe, expect, it } from 'vitest';
import { firstRunSteps } from './first-run.js';
import { sideCardFrom, sideCardHidden } from './side-card.js';

const path = { job: 'sound', label: 'Sound', title: 'Read the desk guide', done: 2, total: 6 };

describe('sideCardFrom', () => {
	it('shows Get set up while it still has steps, counting only the steps on offer', () => {
		const card = sideCardFrom({ done: ['tour', 'calendar'], dismissed: false }, false, path);
		expect(card).toEqual({
			kind: 'setup',
			href: '/my',
			done: 1, // the calendar step is not offered while the feed is off
			total: firstRunSteps(false).length
		});
	});

	it('moves to the job path once Get set up is done or put away', () => {
		const all = firstRunSteps(true).map((s) => s.id);
		for (const fr of [
			{ done: all, dismissed: false },
			{ done: [], dismissed: true }
		]) {
			expect(sideCardFrom(fr, true, path)).toEqual({
				kind: 'path',
				href: '/my/learn/paths?job=sound',
				label: 'Sound',
				title: 'Read the desk guide',
				done: 2,
				total: 6
			});
		}
	});

	it('shows nothing when there is nothing of their own to carry on with', () => {
		expect(sideCardFrom({ done: [], dismissed: true }, true, null)).toBeNull();
		expect(sideCardFrom(null, true, { ...path, done: 6 })).toBeNull();
		expect(sideCardFrom(null, true, { ...path, total: 0, done: 0 })).toBeNull();
	});
});

describe('sideCardHidden', () => {
	const setup = { kind: 'setup', href: '/my', done: 1, total: 5 } as const;
	const onPath = sideCardFrom(null, true, path)!;

	it('stays away from the pages that already show the same thing', () => {
		expect(sideCardHidden(setup, '/my')).toBe(true);
		expect(sideCardHidden(onPath, '/my/')).toBe(true);
		expect(sideCardHidden(onPath, '/my/learn/paths')).toBe(true);
	});

	it('shows everywhere else', () => {
		expect(sideCardHidden(setup, '/my/learn/paths')).toBe(false);
		expect(sideCardHidden(setup, '/my/news')).toBe(false);
		expect(sideCardHidden(onPath, '/my/settings')).toBe(false);
	});
});
