// Which tours a page has, the one that starts by itself and where the popover goes.
import { describe, expect, it } from 'vitest';
import { overlaps, placeBeside, placeSheet, scrollNeeded, type Screen } from './place.js';
import { autoWelcome, matchRoute, stepsFor, toursFor, withMark } from './rules.js';
import { tourById } from './registry.js';
import type { TourState } from './types.js';

const fresh: TourState = { off: false, seen: {}, live: false, fresh: true };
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

describe('nothing unasked', () => {
	it('starts the welcome tour once, on the workspace home only', () => {
		expect(autoWelcome('/my', 'team', ['volunteer'], fresh)?.id).toBe('welcome-team');
		expect(autoWelcome('/my/team', 'team', ['volunteer'], fresh)).toBeNull();
		expect(autoWelcome('/admin', 'admin', ['coordinator'], fresh)?.id).toBe('welcome-admin');
		expect(autoWelcome('/worship-team', 'worship', ['guest', 'worship'], fresh)?.id).toBe(
			'welcome-worship'
		);
	});

	it('starts it only for a brand-new person with nothing recorded', () => {
		expect(autoWelcome('/my', 'team', ['volunteer'], { ...fresh, fresh: false })).toBeNull();
		expect(autoWelcome('/my', 'team', ['volunteer'], { ...fresh, fresh: undefined })).toBeNull();
		// Any tour met before, the welcome one or another, in any workspace.
		for (const key of ['tour:welcome-team', 'tour:my-sundays', 'tour:welcome-admin']) {
			expect(autoWelcome('/my', 'team', ['volunteer'], { ...seen(key) })).toBeNull();
		}
	});

	it('starts nothing when switched off or while a service is called', () => {
		expect(autoWelcome('/my', 'team', ['volunteer'], { ...fresh, off: true })).toBeNull();
		expect(autoWelcome('/my', 'team', ['volunteer'], { ...fresh, live: true })).toBeNull();
	});

	it('records marks without losing earlier ones', () => {
		const a = withMark({}, 'tour:progress', 1, 'shown');
		const b = withMark(a, 'tour:progress', 1, 'finished');
		expect(b['tour:progress']).toEqual({ version: 1, outcomes: ['shown', 'finished'] });
	});

	it('uses the narrow words below 1024px', () => {
		const t = tourById('welcome-team')!;
		expect(stepsFor(t, false).at(-1)?.target).toBe('profile-menu');
		// The phone bar holds the same places as the top bar, so a step keeps its target and only
		// moves its popover to the other side.
		expect(stepsFor(t, true)[0]?.target).toBe('nav-my');
		expect(stepsFor(t, true)[0]?.place).toBe('top');
		expect(stepsFor(t, false)[0]?.place).toBe('bottom');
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

describe('the Sign-ups tour', () => {
	const ids = (...roles: NonNullable<Parameters<typeof toursFor>[1]>[number][]) =>
		toursFor('/admin/enquiries', roles).map((t) => t.id);

	it('is for AV and Creative leaders, and a Creative leader gets only that one', () => {
		expect(ids('volunteer', 'av:lead').sort()).toEqual(['enquiries', 'new-people']);
		expect(ids('volunteer', 'creative:lead')).toEqual(['enquiries']);
		expect(ids('guest', 'worship:lead')).not.toContain('enquiries');
		expect(ids('volunteer')).toEqual([]);
	});

	it('never names a part a Creative leader cannot see', () => {
		const words = tourById('enquiries')!.steps.map((s) => `${s.title} ${s.body}`);
		expect(words.join(' ')).not.toMatch(/band|choir|eight weeks|new people/i);
	});
});
