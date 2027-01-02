import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { counts, NOT_YET_MS, SAME_SPOT_PX, sameSpot } from './press-through.js';

const press = { clicks: 1, again: false, inFrame: false, since: 300 };

describe('a press while the page is changing', () => {
	it('counts once the new page shows, on the page and on the frame alike', () => {
		expect(counts(press)).toBe(true);
		expect(counts({ ...press, since: NOT_YET_MS })).toBe(true);
		expect(counts({ ...press, inFrame: true })).toBe(true);
	});
	it('counts on the frame at any moment: it is on both pages', () => {
		expect(counts({ ...press, inFrame: true, since: 0 })).toBe(true);
		expect(counts({ ...press, inFrame: true, since: -Infinity })).toBe(true);
	});
	it('does not count on the page before the new one shows: it was meant for the old one', () => {
		expect(counts({ ...press, since: NOT_YET_MS - 1 })).toBe(false);
		expect(counts({ ...press, since: -Infinity })).toBe(false);
	});
	it('counts at once in a change that stays on its page (a sheet, the theme)', () => {
		expect(counts({ ...press, since: Infinity })).toBe(true);
	});
	it('never counts the second half of a double-click, quick or slow', () => {
		for (const inFrame of [true, false]) {
			expect(counts({ ...press, inFrame, clicks: 2 })).toBe(false);
			expect(counts({ ...press, inFrame, again: true })).toBe(false);
		}
	});
	it('calls two presses one spot when a hand could not have moved between them', () => {
		const a = { x: 100, y: 200 };
		expect(sameSpot(a, { x: 100 + SAME_SPOT_PX, y: 200 })).toBe(true);
		expect(sameSpot(a, { x: 100 + SAME_SPOT_PX + 1, y: 200 })).toBe(false);
		expect(sameSpot(a, { x: 110, y: 210 })).toBe(false);
		expect(sameSpot(null, a)).toBe(false);
	});
	it('keeps "not yet" as long as the old page takes to leave (app.css)', () => {
		expect(readFileSync('src/app.css', 'utf8')).toContain(`\t--dur-page-out: ${NOT_YET_MS}ms;`);
	});
});

describe('every change of page tells the press helper', () => {
	it('at each place that starts one', () => {
		const files = import.meta.glob(['/src/**/*.{ts,svelte}', '!/src/**/*.spec.ts'], {
			query: '?raw',
			import: 'default',
			eager: true
		}) as Record<string, string>;
		const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;
		const starts = Object.entries(files)
			.map(([file, text]) => ({
				file,
				starts: count(text, /\.startViewTransition\(/g),
				told: count(text, /\bwatchChange\((?!vt: )/g)
			}))
			.filter((f) => f.starts);
		expect(starts.map((f) => f.file).sort()).toEqual([
			'/src/lib/motion.ts',
			'/src/routes/+layout.svelte'
		]);
		for (const f of starts) expect(f.told, f.file).toBe(f.starts);
	});
});
