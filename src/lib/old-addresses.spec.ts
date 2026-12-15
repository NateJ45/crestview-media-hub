// The old Sunday addresses and where they go (docs/SERVICE-PAGE-PLAN.md section 2): one hop, the
// query kept, an undated address never forwarded to a date.
import { describe, expect, it } from 'vitest';
import {
	bandCrewForward,
	bandRotaForward,
	rotaForward,
	rotaMonthForward,
	sundayForward
} from './old-addresses';

describe('the old Sunday addresses', () => {
	it.each([
		['', undefined, '/my/schedule/next'],
		['?day=sunday', undefined, '/my/schedule/next'],
		['?view=booth', undefined, '/my/schedule/next'],
		['?date=2026-12-20', undefined, '/my/schedule/2026-12-20'],
		['', 'order', '/my/schedule/next?tab=order'],
		['?date=2026-12-20', 'order', '/my/schedule/2026-12-20?tab=order'],
		['?date=2026-12-20&back=home', 'order', '/my/schedule/2026-12-20?back=home&tab=order'],
		['?service=Traditional', 'order', '/my/schedule/next?service=Traditional&tab=order'],
		['', 'files', '/my/schedule/next?tab=files'],
		['?date=2026-12-20', 'files', '/my/schedule/2026-12-20?tab=files']
	] as const)('%s with %s goes to %s', (search, tab, to) => {
		expect(sundayForward(search, tab)).toBe(to);
	});

	it('treats a date that is not a date as no date, never as a path', () => {
		expect(sundayForward('?date=2026-13-45')).toBe('/my/schedule/next');
		expect(sundayForward('?date=../../admin')).toBe('/my/schedule/next');
		expect(sundayForward('?date=2026-12-20/live')).toBe('/my/schedule/next');
	});

	it('never lands on the old address again (no chain of two)', () => {
		for (const tab of [undefined, 'order', 'files'] as const)
			expect(sundayForward('?date=2026-12-20&x=1', tab)).not.toContain('this-sunday');
	});
});

describe('the old rota and worship addresses (slice 12)', () => {
	it.each([
		['', '/my/schedule'],
		['?when=past', '/my/schedule?when=past'],
		['?edit=1&who=me', '/my/schedule?edit=1&who=me'],
		['?/slot', '/my/schedule']
	])('the full rota %s goes to %s', (search, to) => {
		expect(rotaForward(search)).toBe(to);
	});

	it('sends the month to the month and keeps its query', () => {
		expect(rotaMonthForward('?month=2026-12')).toBe('/my/schedule/month?month=2026-12');
		expect(rotaMonthForward('')).toBe('/my/schedule/month');
	});

	it('sends the band rota to the Band choice and the crew to the current day', () => {
		expect(bandRotaForward()).toBe('/my/schedule?team=worship');
		expect(bandCrewForward()).toBe('/my/schedule/next');
	});

	it('forwards the worship order and the setlists to the Order tab, keeping a date', () => {
		expect(sundayForward('', 'order')).toBe('/my/schedule/next?tab=order');
		expect(sundayForward('?date=2026-12-20', 'order')).toBe('/my/schedule/2026-12-20?tab=order');
	});
});
