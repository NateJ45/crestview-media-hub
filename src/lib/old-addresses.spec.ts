// The old Sunday addresses and where they go (docs/SERVICE-PAGE-PLAN.md section 2): one hop, the
// query kept, an undated address never forwarded to a date.
import { describe, expect, it } from 'vitest';
import { sundayForward } from './old-addresses';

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
