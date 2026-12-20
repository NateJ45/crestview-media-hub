// The one seam between the Sunday recap and Live Sunday mode, behind a presence check. Live
// Sunday is built apart (`live.ts` has `runsOn`, `live-summary.ts` has `summarise`). When both
// files are in the build their runs feed the recap; when they are not, the glob is empty and the
// recap works without a timeline, a show report or "next time" points.
import { runName } from '#lib/run-name.js';
import type { LiveRun } from '#lib/recap.js';
import { CHURCH_TZ } from '#lib/service-status.js';

export type LiveRunSource = (db: D1Database, date: string) => Promise<LiveRun | null>;

/** The parts of Live Sunday's run summary the recap reads. */
export interface RunLike {
	service: string;
	/** A special service's own name. */
	name?: string;
	state: string;
	minutes: number;
	planned: number;
	reached: number;
	rows: { title: string; firstAt: string | null }[];
	report: { good: string; bad: string; fix: string } | null;
}

export interface LiveModules {
	runsOn?: (db: D1Database, date: string) => Promise<unknown[]>;
	summarise?: (db: D1Database, run: never) => Promise<RunLike>;
}

const clock = (iso: string) =>
	new Intl.DateTimeFormat('en-US', {
		timeZone: CHURCH_TZ,
		hour: 'numeric',
		minute: '2-digit'
	}).format(new Date(iso));

const lines = (s: string) =>
	s
		.split(/\n+/)
		.map((l) => l.trim())
		.filter(Boolean);

/** Turns the day's ended runs into the recap's shape. The show report's words are not changed. */
export function fromRuns(runs: readonly RunLike[]): LiveRun | null {
	const done = runs.filter((r) => r.state === 'ended');
	if (!done.length) return null;
	return {
		summary: done
			.map((r) => `${runName(r)}: ${r.minutes} minutes, ${r.reached} of ${r.planned} items.`)
			.join(' '),
		timeline: done.flatMap((r) =>
			r.rows
				.filter((row) => row.firstAt)
				.map((row) => ({
					at: clock(row.firstAt!),
					label: `${runName(r)}: ${row.title}`
				}))
		),
		report: done.flatMap((r) => [
			...lines(r.report?.good ?? '').map((l) => `Went well: ${l}`),
			...lines(r.report?.bad ?? '').map((l) => `Did not: ${l}`)
		]),
		nextTime: done.flatMap((r) => lines(r.report?.fix ?? ''))
	};
}

export function liveSourceFrom(modules: LiveModules): LiveRunSource {
	return async (db, date) => {
		const { runsOn, summarise } = modules;
		if (!runsOn || !summarise) return null;
		const runs = await runsOn(db, date);
		return fromRuns(await Promise.all(runs.map((r) => summarise(db, r as never))));
	};
}

const found = import.meta.glob(['./live.ts', './live-summary.ts'], { eager: true }) as Record<
	string,
	LiveModules
>;

export const liveRunFor: LiveRunSource = liveSourceFrom(Object.assign({}, ...Object.values(found)));
