// Who is offered what, the never-nag rules and where the popover goes.
import { describe, expect, it } from 'vitest';
import {
	overlaps,
	placeBeside,
	placeClear,
	placeSheet,
	scrollNeeded,
	type Screen
} from './place.js';
import {
	autoWelcome,
	matchRoute,
	offerFor,
	promptAllowed,
	tipAllowed,
	stepsFor,
	tipsFor,
	toursFor,
	withMark,
	PROMPT_GAP_MS
} from './rules.js';
import { tourById } from './registry.js';
import type { TourState } from './types.js';

const fresh: TourState = { off: false, seen: {}, live: false };
const seen = (...keys: string[]): TourState => ({
	...fresh,
	seen: Object.fromEntries(keys.map((k) => [k, { version: 1, outcomes: ['shown' as const] }]))
});

describe('routes', () => {
	it('matches whole addresses, with [param] for one part', () => {
		expect(matchRoute('/my', '/my/')).toBe(true);
		expect(matchRoute('/my', '/my/team')).toBe(false);
		expect(matchRoute('/admin/people/[name]', '/admin/people/Jordan')).toBe(true);
		expect(matchRoute('/admin/people/[name]', '/admin/people/roles')).toBe(false);
		expect(matchRoute('/admin/wiki/[id]', '/admin/wiki/library')).toBe(false);
		expect(matchRoute('/admin/emails/[kind]', '/admin/emails/history')).toBe(false);
	});

	it('gives nothing on one-tap, sign-in, sign-out and checklist pages', () => {
		for (const p of ['/go/confirm/abc', '/sign-in', '/sign-out', '/my/checklist']) {
			expect(toursFor(p, ['admin'])).toEqual([]);
			expect(tipsFor(p, ['admin'], fresh, true)).toEqual([]);
		}
	});

	it('goes by capability, not by role name', () => {
		expect(toursFor('/admin', ['viewer'])).toEqual([]);
		expect(toursFor('/admin', ['coordinator']).map((t) => t.id)).toEqual(['admin-today']);
		// Roles are for admins: the capability decides, as on the page itself.
		expect(toursFor('/admin/people/roles', ['coordinator'])).toEqual([]);
		// The worship team reads the library too (2026-12-09), so its tour is theirs as well.
		expect(toursFor('/wiki/library', ['worship']).map((t) => t.id)).toEqual(['library']);
		expect(toursFor('/wiki/library', ['editor'])).toEqual([]);
	});
});

describe('never nag', () => {
	it('starts the welcome tour once, on the workspace home only', () => {
		expect(autoWelcome('/my', 'team', ['volunteer'], fresh)?.id).toBe('welcome-team');
		expect(autoWelcome('/my/team', 'team', ['volunteer'], fresh)).toBeNull();
		expect(autoWelcome('/my', 'team', ['volunteer'], seen('tour:welcome-team'))).toBeNull();
		expect(autoWelcome('/admin', 'admin', ['coordinator'], fresh)?.id).toBe('welcome-admin');
		expect(autoWelcome('/worship-team', 'worship', ['guest', 'worship'], fresh)?.id).toBe(
			'welcome-worship'
		);
	});

	it('shows nothing when switched off or while a service is called', () => {
		for (const s of [
			{ ...fresh, off: true },
			{ ...fresh, live: true }
		]) {
			expect(autoWelcome('/my', 'team', ['volunteer'], s)).toBeNull();
			expect(offerFor('/my/team', 'team', ['volunteer'], s)).toBeNull();
			expect(tipsFor('/my/team', ['volunteer'], s, true)).toEqual([]);
		}
	});

	it('leaves the view to the welcome tour, then offers the page card until answered', () => {
		expect(offerFor('/my', 'team', ['volunteer'], fresh)).toBeNull();
		const after = seen('tour:welcome-team');
		expect(offerFor('/my', 'team', ['volunteer'], after)?.tour.id).toBe('my-sundays');
		const answered = seen('tour:welcome-team', 'tour:my-sundays');
		expect(offerFor('/my', 'team', ['volunteer'], answered)).toBeNull();
	});

	it('invites on the area home only, once, and never again after it is answered', () => {
		const after = seen('tour:welcome-team');
		// Home: offered while never met.
		expect(offerFor('/my', 'team', ['volunteer'], after)?.tour.id).toBe('my-sundays');
		// Any other page: no invitation, even for a tour never met (the "?" button is its way in).
		for (const p of ['/my/team', '/my/learn/progress', '/my/this-sunday', '/my/gear']) {
			expect(offerFor(p, 'team', ['volunteer'], after)).toBeNull();
		}
		expect(
			offerFor('/admin/people', 'admin', ['coordinator'], seen('tour:welcome-admin'))
		).toBeNull();
		// Taken or dismissed once, then a newer version: still no card.
		const old: TourState = {
			...fresh,
			seen: {
				'tour:welcome-team': { version: 1, outcomes: ['finished'] },
				'tour:my-sundays': { version: 0, outcomes: ['dismissed'] }
			}
		};
		expect(offerFor('/my', 'team', ['volunteer'], old)).toBeNull();
		// While a live run is on, nothing at all.
		expect(offerFor('/my', 'team', ['volunteer'], { ...after, live: true })).toBeNull();
	});

	it('never invites to the caller\'s tour: the "?" button is its only way in', () => {
		const s = seen('tour:welcome-team');
		const roles = ['coordinator' as const];
		expect(offerFor('/my/this-sunday', 'team', roles, s)).toBeNull();
		expect(offerFor('/my/this-sunday', 'team', roles, s, () => true)).toBeNull();
		// The tours stay listed for the help button.
		expect(toursFor('/my/this-sunday', roles).length).toBeGreaterThan(0);
	});

	it('keeps one prompt a view and a few seconds between prompts', () => {
		const last = { path: '/my', at: 1000 };
		expect(promptAllowed(1000 + PROMPT_GAP_MS * 3, '/my', last)).toBe(false);
		expect(promptAllowed(2000, '/my/team', last)).toBe(false);
		expect(promptAllowed(1000 + PROMPT_GAP_MS, '/my/team', last)).toBe(true);
		expect(promptAllowed(0, '/my', { path: '', at: 0 })).toBe(true);
	});

	it('shows each tip once, at its width', () => {
		const ids = (s: TourState, wide: boolean) =>
			tipsFor('/my/for-you', ['volunteer'], s, wide).map((t) => t.id);
		expect(ids(fresh, true)).toContain('search-keys');
		expect(ids(fresh, false)).not.toContain('chip-swipe');
		expect(ids(seen('tip:search-keys'), true)).not.toContain('search-keys');
	});

	it('records marks without losing earlier ones', () => {
		const a = withMark({}, 'tour:progress', 1, 'shown');
		const b = withMark(a, 'tour:progress', 1, 'finished');
		expect(b['tour:progress']).toEqual({ version: 1, outcomes: ['shown', 'finished'] });
	});

	it('uses the narrow words below 1024px', () => {
		const t = tourById('welcome-team')!;
		expect(stepsFor(t, false).at(-1)?.target).toBe('profile-menu');
		expect(stepsFor(t, true).at(-1)?.target).toBe('nav-more');
	});
});

describe('placing the popover', () => {
	const desk: Screen = { w: 1440, h: 900, top: 64, bottom: 0 };
	const phone: Screen = { w: 375, h: 812, top: 0, bottom: 64 };
	const pop = { w: 352, h: 200 };
	const popRect = (p: { x: number; y: number }) => ({ ...p, ...pop });

	it('never covers the target when there is room on any side', () => {
		const targets = [
			{ x: 0, y: 100, w: 240, h: 36 },
			{ x: 1200, y: 8, w: 100, h: 40 },
			{ x: 400, y: 820, w: 300, h: 60 },
			{ x: 260, y: 90, w: 700, h: 780 }
		];
		for (const t of targets) {
			const p = placeBeside(t, pop, desk, 'right');
			expect(overlaps(popRect(p), t), JSON.stringify(t)).toBe(false);
			expect(p.x).toBeGreaterThanOrEqual(0);
			expect(p.y + pop.h).toBeLessThanOrEqual(desk.h);
		}
	});

	it('cuts the light short rather than cover a target that fills the screen', () => {
		const huge = { x: 8, y: 70, w: 1424, h: 820 };
		const p = placeBeside(huge, pop, desk);
		expect(overlaps(popRect(p), p.spot!)).toBe(false);
		expect(p.spot!.h).toBeGreaterThan(200);
	});

	it('uses a sheet above the tab bar on phones, at the top when the target is low', () => {
		const wide = { w: 359, h: 200 };
		const high = placeSheet({ x: 8, y: 100, w: 300, h: 80 }, wide, phone);
		expect(high.side).toBe('sheet-bottom');
		expect(high.y + wide.h).toBeLessThanOrEqual(phone.h - phone.bottom);
		const low = placeSheet({ x: 8, y: 560, w: 300, h: 80 }, wide, phone);
		expect(low.side).toBe('sheet-top');
		const bar = placeSheet({ x: 100, y: 755, w: 80, h: 52 }, wide, phone);
		expect(bar.side).toBe('sheet-bottom');
		expect(bar.y + wide.h).toBeLessThanOrEqual(755);
		// A tab item with its ring pokes a few pixels above the bar: the sheet stays low.
		const tab = placeSheet({ x: 2, y: 746, w: 94, h: 62 }, wide, phone);
		expect(tab.side).toBe('sheet-bottom');
		expect(tab.y + wide.h).toBeLessThanOrEqual(746);
	});

	it('scrolls only when the target is out of the clear', () => {
		expect(scrollNeeded({ x: 0, y: 200, w: 100, h: 40 }, pop, desk, false)).toBe(0);
		expect(scrollNeeded({ x: 0, y: 1500, w: 100, h: 40 }, pop, desk, false)).toBeGreaterThan(0);
		expect(scrollNeeded({ x: 0, y: -300, w: 100, h: 40 }, pop, desk, false)).toBeLessThan(0);
	});
});

describe('one tip a view, kept off content', () => {
	it('allows a tip only once a view and never while a tour offer shows', () => {
		const last = { path: '/my', at: 1000 };
		const later = 1000 + PROMPT_GAP_MS * 3;
		expect(tipAllowed(later, '/my/team', last, false)).toBe(true);
		expect(tipAllowed(later, '/my/team', last, true)).toBe(false);
		expect(tipAllowed(later, '/my', last, false)).toBe(false);
		expect(tipAllowed(0, '/my', { path: '', at: 0 }, false)).toBe(true);
	});

	it('never lists the dropped chip-swipe tip', () => {
		for (const wide of [true, false]) {
			expect(tipsFor('/my/for-you', ['volunteer'], fresh, wide).map((t) => t.id)).not.toContain(
				'chip-swipe'
			);
		}
	});

	it('picks a side that covers no header or control, or none', () => {
		const screen: Screen = { w: 1440, h: 900, top: 64, bottom: 0 };
		const pop = { w: 288, h: 80 };
		const target = { x: 600, y: 200, w: 200, h: 40 };
		const below = { x: 560, y: 254, w: 300, h: 60 };
		const p = placeClear(target, pop, screen, 'bottom', [below])!;
		expect(p.side).not.toBe('bottom');
		expect(overlaps({ x: p.x, y: p.y, ...pop }, below)).toBe(false);
		const everywhere = [{ x: 0, y: 64, w: 1440, h: 836 }];
		expect(placeClear(target, pop, screen, 'bottom', everywhere)).toBeNull();
	});
});
