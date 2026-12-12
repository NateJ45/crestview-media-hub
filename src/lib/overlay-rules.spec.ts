import { describe, expect, it } from 'vitest';
import {
	MOMENT_DELAY_MS,
	MOMENT_FIRST_VISIT_DELAY_MS,
	MOMENT_QUIET_AFTER_DECLINE_MS,
	OVERLAY_PRIORITY,
	momentReady,
	quietAfterDecline,
	pickVisible,
	type OverlayKind
} from './overlay-rules.js';

const every = (...on: OverlayKind[]) => Object.fromEntries(on.map((k) => [k, true]));

describe('one overlay at a time', () => {
	it('shows nothing when nothing asks', () => {
		expect(pickVisible({})).toBeNull();
	});

	it('shows exactly one kind whatever combination asks', () => {
		const kinds = OVERLAY_PRIORITY;
		for (let mask = 1; mask < 1 << kinds.length; mask++) {
			const asking = kinds.filter((_, i) => mask & (1 << i));
			const shown = pickVisible(every(...asking));
			expect(shown).not.toBeNull();
			expect(asking).toContain(shown);
			// Never anything of lower priority than another asker.
			expect(shown).toBe(asking[0]);
		}
	});

	it('lets a moment wait for a tour, an invitation and a toast', () => {
		expect(pickVisible(every('moment', 'tour'))).toBe('tour');
		expect(pickVisible(every('moment', 'invite'))).toBe('invite');
		expect(pickVisible(every('moment', 'toast'))).toBe('toast');
		expect(pickVisible(every('moment'))).toBe('moment');
	});

	it('makes everything wait behind a context menu the person just opened', () => {
		expect(pickVisible(every('menu', 'toast', 'tour', 'invite', 'moment'))).toBe('menu');
		expect(pickVisible(every('menu', 'moment'))).toBe('menu');
	});

	it('puts a toast over a tour step, and a tour over an invitation', () => {
		expect(pickVisible(every('toast', 'tour'))).toBe('toast');
		expect(pickVisible(every('tour', 'invite'))).toBe('tour');
	});
});

describe('a moment is never quick', () => {
	it('waits a few seconds after the app opens', () => {
		expect(momentReady(0, false)).toBe(false);
		expect(momentReady(MOMENT_DELAY_MS - 1, false)).toBe(false);
		expect(momentReady(MOMENT_DELAY_MS, false)).toBe(true);
	});

	it('waits longer on a first-ever visit', () => {
		expect(momentReady(MOMENT_DELAY_MS, true)).toBe(false);
		expect(momentReady(MOMENT_FIRST_VISIT_DELAY_MS - 1, true)).toBe(false);
		expect(momentReady(MOMENT_FIRST_VISIT_DELAY_MS, true)).toBe(true);
	});
});

describe('the leaders note is page content, not an overlay', () => {
	it('has no overlay kind, so it never queues against a moment, a toast or a tour', () => {
		expect(OVERLAY_PRIORITY).not.toContain('note');
		// A moment is the only thing shown when nothing else wants the screen, and it sits in the
		// MomentDock beside the page: the open note card stays where it is.
		expect(pickVisible({ moment: true })).toBe('moment');
	});
});

describe('no celebration straight after a decline', () => {
	it('holds a moment back for the quiet after a no, then lets it through', () => {
		expect(quietAfterDecline(1000, null)).toBe(false);
		expect(quietAfterDecline(1000, 1000)).toBe(true);
		expect(quietAfterDecline(1000 + MOMENT_QUIET_AFTER_DECLINE_MS - 1, 1000)).toBe(true);
		expect(quietAfterDecline(1000 + MOMENT_QUIET_AFTER_DECLINE_MS, 1000)).toBe(false);
	});
});
