// Pure pieces of the job card fan (home) and the reel hero, so the components stay thin and
// the tests can pin the behaviour down. DESIGN.md "Public pages and blocks".
import type { JobItem, PanelItem } from './types';

/** The fixed tilt of each card in degrees, never random, so the server and browser agree. */
export const FAN_TILTS = [-4, 3, -2, 4, -3, 2, -4] as const;
export const tiltFor = (i: number): number => FAN_TILTS[i % FAN_TILTS.length];

/** What the fan shows when a page has no `panels` of its own. */
export const DEFAULT_PANELS: PanelItem[] = [
	{ big: '4', text: 'jobs' },
	{ big: '0', text: 'experience needed' },
	{ big: '1', text: 'Sunday at a time' }
];

export type FanCard =
	| { kind: 'job'; job: JobItem; tilt: number }
	| { kind: 'panel'; panel: PanelItem; tilt: number; tone: JobItem['key'] };

/**
 * The row: a job photo card, then a solid panel, then the next job, and so on. Panels run out
 * quietly (fewer panels than gaps just means two photo cards side by side). A panel takes the
 * colour of the job before it.
 */
export function fanCards(jobs: JobItem[], panels: PanelItem[]): FanCard[] {
	const out: FanCard[] = [];
	jobs.forEach((job, i) => {
		out.push({ kind: 'job', job, tilt: tiltFor(out.length) });
		const panel = panels[i];
		if (panel && i < jobs.length - 1)
			out.push({ kind: 'panel', panel, tilt: tiltFor(out.length), tone: job.key });
	});
	return out;
}

/** Which of `n` equal slices of a row the pointer is over (null outside the row). */
export function portionIndex(x: number, left: number, width: number, n: number): number | null {
	if (n <= 0 || width <= 0 || x < left || x > left + width) return null;
	return Math.min(n - 1, Math.floor(((x - left) / width) * n));
}

/** How far (in % of its own width) card `i` moves aside while card `active` is raised. */
export function aside(i: number, active: number | null, step = 7): number {
	if (active === null || i === active) return 0;
	return i < active ? -step : step;
}

/**
 * Split the giant words over `lines` lines, keeping them balanced by letters (words are never
 * cut). Fewer words than lines gives fewer lines.
 */
export function splitKnockout(text: string, lines: number): string[] {
	const words = text.trim().split(/\s+/).filter(Boolean);
	const n = Math.max(1, Math.min(lines, words.length));
	if (n === 1) return [words.join(' ')];
	// Try every way to cut the words into n runs; keep the one with the shortest longest line.
	let best: string[] = [words.join(' ')];
	let bestMax = Infinity;
	const walk = (from: number, left: number, acc: string[]) => {
		if (left === 1) {
			const all = [...acc, words.slice(from).join(' ')];
			const max = Math.max(...all.map((l) => l.length));
			if (max < bestMax) {
				bestMax = max;
				best = all;
			}
			return;
		}
		for (let end = from + 1; end <= words.length - (left - 1); end++)
			walk(end, left - 1, [...acc, words.slice(from, end).join(' ')]);
	};
	walk(0, n, []);
	return best;
}
