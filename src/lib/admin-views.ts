// Views of one leaders page that only re-slice what the page already holds (docs/PERFORMANCE.md
// "Leaders area, 2026-12-05"). The page reads them from the address in the browser, so the load
// does not depend on the query and a switch never goes to the server. Pure, so the address
// and the screen cannot disagree: a value the page does not know falls back to the first view.
import { TRAINING_JOBS, type TrainingJob } from './admin-info.js';

/** The address query: all a view needs is to read it (the page's own is read only). */
type Query = Pick<URLSearchParams, 'get'>;

export type TrainingView = 'table' | 'board' | 'courses';

export const MEDIA_SHOWS = ['all', 'ready', 'needs-release', 'needs-details', 'archived'] as const;
export type MediaShow = (typeof MEDIA_SHOWS)[number];
export type MediaPick = { filter: MediaShow; q: string; batch: boolean };

/** `/admin/media`: `?show=ready&q=font&batch=today`. */
export function mediaPick(q: Query): MediaPick {
	const show = q.get('show') ?? '';
	return {
		filter: (MEDIA_SHOWS as readonly string[]).includes(show) ? (show as MediaShow) : 'all',
		q: (q.get('q') ?? '').slice(0, 80),
		batch: q.get('batch') === 'today'
	};
}

/** What the library load says about each item so the browser can filter (never more than a tile). */
export type MediaFacts = {
	archived: boolean;
	ready: boolean;
	noRelease: boolean;
	noAlt: boolean;
	inBatch: boolean;
	/** Description, caption, file name, credit and id, lower case: what the search reads. */
	hay: string;
};

/**
 * The tiles one pick shows, in the order given. The same rules the server's `listMedia` filters
 * had: Archived shows only archived items and every other filter only active ones; the search
 * reads description, caption, name, credit and id, ignoring case and the wildcards % and _.
 */
export function mediaShown<T extends MediaFacts>(items: T[], pick: MediaPick): T[] {
	const q = pick.q.trim().toLowerCase().slice(0, 80).replace(/[%_]/g, '');
	return items.filter((m) => {
		if (m.archived !== (pick.filter === 'archived')) return false;
		if (pick.filter === 'ready' && !m.ready) return false;
		if (pick.filter === 'needs-release' && !m.noRelease) return false;
		if (pick.filter === 'needs-details' && !(m.noAlt || m.noRelease)) return false;
		if (pick.batch && !m.inBatch) return false;
		return !q || m.hay.includes(q);
	});
}

/** `/admin/training`: `?view=board&job=sound`, `?view=courses`, else the table. */
export function trainingView(q: Query): { view: TrainingView; job: TrainingJob } {
	const v = q.get('view');
	const asked = q.get('job') ?? '';
	return {
		view: v === 'board' || v === 'courses' ? v : 'table',
		job: (TRAINING_JOBS as readonly string[]).includes(asked)
			? (asked as TrainingJob)
			: TRAINING_JOBS[0]
	};
}
