// The stream report, pure parts (docs/REFERENCE.md "Stream report"): the platforms, how a row reads, the
// sentences and the weekly trend. Counts and words only. Never a viewer name or comment text.

import { serviceName } from './catalog.js';
export const PLATFORMS = ['youtube', 'subsplash', 'facebook', 'other'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_WORDS: Record<Platform, string> = {
	youtube: 'YouTube',
	subsplash: 'Subsplash',
	facebook: 'Facebook',
	other: 'Other'
};

export const isPlatform = (v: string): v is Platform =>
	(PLATFORMS as readonly string[]).includes(v);

export interface StreamRow {
	date: string;
	service: string;
	platform: Platform;
	peak: number | null;
	views24h: number | null;
	views7d: number | null;
	avgWatchSeconds: number | null;
	/** 'manual' or an adapter id. */
	source: string;
	updatedAt: string;
}

export interface StreamHealthLine {
	date: string;
	at: string;
	kind: string;
	line: string;
}

const INT = /^\d{1,7}$/;

/** A typed count: '' is empty (null), digits only otherwise. */
export function parseCount(typed: string): { ok: true; value: number | null } | { ok: false } {
	const t = typed.trim().replace(/,/g, '');
	if (!t) return { ok: true, value: null };
	return INT.test(t) ? { ok: true, value: Number(t) } : { ok: false };
}

/** Average watch time typed as minutes ("12", "12.5") or "m:ss"; stored as seconds. */
export function parseWatch(typed: string): { ok: true; value: number | null } | { ok: false } {
	const t = typed.trim();
	if (!t) return { ok: true, value: null };
	const clock = /^(\d{1,3}):([0-5]\d)$/.exec(t);
	if (clock) return { ok: true, value: Number(clock[1]) * 60 + Number(clock[2]) };
	if (/^\d{1,3}(\.\d)?$/.test(t)) return { ok: true, value: Math.round(Number(t) * 60) };
	return { ok: false };
}

export function watchWords(seconds: number | null): string {
	if (seconds === null) return '';
	const m = Math.floor(seconds / 60);
	const s = seconds % 60;
	return s ? `${m} min ${s} sec` : `${m} min`;
}

/**
 * Merges a sample from a source into a stored row. A source only fills an empty field and only
 * raises the peak, so a person's typed number is never overwritten. The 24 hour and 7 day counts
 * are taken once, in their windows after the service day ends (`hoursAfter` since its end).
 */
export function mergeSample(
	row: Pick<StreamRow, 'peak' | 'views24h' | 'views7d'> | null,
	sample: { concurrent: number | null; totalViews: number | null },
	hoursAfter: number
): { peak: number | null; views24h: number | null; views7d: number | null } {
	let peak = row?.peak ?? null;
	let v24 = row?.views24h ?? null;
	let v7 = row?.views7d ?? null;
	if (sample.concurrent !== null && (peak === null || sample.concurrent > peak))
		peak = sample.concurrent;
	if (sample.totalViews !== null) {
		if (v24 === null && hoursAfter >= 24 && hoursAfter < 72) v24 = sample.totalViews;
		if (v7 === null && hoursAfter >= 168 && hoursAfter < 240) v7 = sample.totalViews;
	}
	return { peak, views24h: v24, views7d: v7 };
}

/** One day's line for the recap and the card, '' when nothing is known. */
export function streamSentence(rows: readonly StreamRow[]): string {
	const parts: string[] = [];
	for (const r of rows) {
		const bits: string[] = [];
		if (r.peak !== null) bits.push(`${r.peak} watching at the busiest moment`);
		if (r.views24h !== null) bits.push(`${r.views24h} views after a day`);
		if (r.views7d !== null) bits.push(`${r.views7d} after a week`);
		if (r.avgWatchSeconds !== null) bits.push(`${watchWords(r.avgWatchSeconds)} average watch`);
		if (!bits.length) continue;
		const who = [serviceName(r.service), PLATFORM_WORDS[r.platform]].filter(Boolean).join(', ');
		parts.push(`${who}: ${bits.join(', ')}.`);
	}
	return parts.join(' ');
}

export interface WeekPoint {
	/** The service day, YYYY-MM-DD. */
	date: string;
	peak: number;
	views: number;
}

/**
 * One point per service day: the highest peak across services and platforms (the same people
 * can be on two platforms, so peaks are never added), and views as the best known count
 * (7 day, else 24 hour) summed over the day's rows. Oldest first, last `weeks` days.
 */
export function weeklyTrend(rows: readonly StreamRow[], weeks = 12): WeekPoint[] {
	const by = new Map<string, WeekPoint>();
	for (const r of rows) {
		const p = by.get(r.date) ?? { date: r.date, peak: 0, views: 0 };
		p.peak = Math.max(p.peak, r.peak ?? 0);
		p.views += r.views7d ?? r.views24h ?? 0;
		by.set(r.date, p);
	}
	return [...by.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-weeks);
}

/** A calm change line against the earlier points, '' with fewer than two. */
export function trendWords(points: readonly WeekPoint[]): string {
	if (points.length < 2) return '';
	const last = points.at(-1)!.peak;
	const before = points.slice(0, -1).map((p) => p.peak);
	const avg = Math.round(before.reduce((a, b) => a + b, 0) / before.length);
	if (!avg) return '';
	const pct = Math.round(((last - avg) / avg) * 100);
	if (Math.abs(pct) < 5) return `The latest peak is about the same as the weeks before (${avg}).`;
	return `The latest peak is ${Math.abs(pct)}% ${pct > 0 ? 'above' : 'below'} the weeks before (${avg}).`;
}
