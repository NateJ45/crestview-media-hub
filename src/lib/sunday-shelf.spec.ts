// What the Sunday shelf hides (src/lib/sunday-shelf.ts): the live run, the problem report and
// the recap keep their code and their own specs (run with the shelf lifted); this one checks the
// entry points that are gone while they are on the list. Placeholder names only.
import { describe, expect, it } from 'vitest';
import type { ControlRoomBlock } from '#lib/blocks/types.js';
import type { AnyRole } from './capabilities';
import { adminGroupsFor, adminPagesFor, adminViews, settingsFinds } from './admin-nav';
import { SHELVED_ADMIN, SHELVED_SUNDAY, sundayShelved } from './sunday-shelf';
import { shouldPollLive } from './top-rail';
import {
	JOB_FIELD_INFO,
	applyJobWording,
	defaultJobWording,
	tipsOf,
	TIPS_MAX
} from './job-wording';
import { JOB_KEYS_ALL } from './job-wording';
import { defaultPage } from './content/pages/index.js';

const leader: AnyRole[] = ['volunteer', 'coordinator'];

describe('the Sunday shelf', () => {
	it('holds the live run, the problem report and the recap', () => {
		expect([...SHELVED_SUNDAY].sort()).toEqual(['live-run', 'problem-report', 'recap']);
		expect(sundayShelved('live-run')).toBe(true);
		expect(SHELVED_ADMIN).toEqual([
			'/admin/live',
			'/admin/recap',
			// Put away because they are empty (Nathan, 2026-12-19).
			'/admin/stream',
			'/admin/licences'
		]);
	});

	it('gives the shelved leader pages no tab, and keeps them openable with a way back', () => {
		const tabs = adminGroupsFor(leader).flatMap((g) =>
			[...g.tabs, ...g.overflow].map((t) => t.href)
		);
		for (const href of SHELVED_ADMIN) {
			expect(tabs).not.toContain(href);
			// Still a page a leader may open (by address or search), but no place in Hub settings
			// while shelved (flow audit, 2026-12-11).
			expect(adminPagesFor(leader).map((p) => p.href)).toContain(href);
			expect(settingsFinds(leader).map((r) => r.href)).not.toContain(href);
			const v = adminViews(leader, href);
			expect(v.tabs).toEqual([]);
			expect(v.back).toEqual(
				{
					'/admin/stream': { href: '/admin/report', label: 'Reports' },
					'/admin/licences': { href: '/admin/all', label: 'Hub settings' }
				}[href] ?? { href: '/admin', label: 'Overview' }
			);
		}
		// Today still opens on the overview and no other tab.
		const today = adminGroupsFor(leader).find((g) => g.key === 'today')!;
		expect(today.href).toBe('/admin');
		expect(today.tabs.map((t) => t.href)).toEqual(['/admin']);
	});

	it('stops the rail asking about a run that cannot start, and still follows one that is on', () => {
		expect(shouldPollLive('wait', null, '/my')).toBe(false);
		expect(shouldPollLive('live', null, '/admin')).toBe(false);
		expect(shouldPollLive('live', { service: 'Traditional', item: 1, count: 17 }, '/my')).toBe(
			true
		);
	});
});

describe('tips for a job (This Sunday)', () => {
	it('has starting tips for every job, one a line, five at most', () => {
		for (const key of JOB_KEYS_ALL) {
			const tips = tipsOf(defaultJobWording(key));
			expect(tips.length, key).toBeGreaterThanOrEqual(2);
			expect(tips.length, key).toBeLessThanOrEqual(TIPS_MAX);
			for (const t of tips) expect(t).not.toMatch(/—/);
		}
		expect(tipsOf({ tips: ' One. \n\n  Two.  \nThree.\n4\n5\n6' })).toEqual([
			'One.',
			'Two.',
			'Three.',
			'4',
			'5'
		]);
		expect(JOB_FIELD_INFO.find((i) => i.key === 'tips')?.group).toBe('hub');
	});

	it('never lays the tips over a public job card', () => {
		const page = defaultPage('av');
		const out = applyJobWording(page, { sound: { text: 'Changed words.', tips: 'A tip.' } });
		const cards = out.blocks.filter((b): b is ControlRoomBlock => b.type === 'controlRoom');
		for (const b of cards) {
			const sound = b.jobs.find((j) => j.key === 'sound')!;
			expect(sound.text).toBe('Changed words.');
			expect('tips' in sound).toBe(false);
		}
	});
});
