// "Needs you" on Home (docs/REFERENCE.md "Home"): the rows of the leaders' queue cut down to what
// the list draws. Pure; the reads are `homeNeeds` (src/lib/server/rail.ts).
import { rowAction, type QueueItem } from '#lib/admin-queue.js';

/** How many rows Home draws before "See all". */
export const HOME_NEEDS = 5;

export interface HomeNeedRow {
	id: string;
	title: string;
	detail: string;
	/** The one word the row asks for: Fill, Answer, Approve or Open. */
	action: string;
	href: string;
}
export interface HomeNeedsData {
	rows: HomeNeedRow[];
	/** Every row waiting, the ones past the first few too. */
	total: number;
	/** The read failed: the list says so instead of "nothing is waiting". */
	failed?: boolean;
}

/**
 * The first few rows. A row settled in place on the queue (`decide`) opens the queue, where its
 * decision is; every other row opens the page that settles it.
 */
export function homeNeedRows(
	items: Pick<QueueItem, 'id' | 'key' | 'decide' | 'title' | 'detail' | 'href'>[],
	queue: string,
	max = HOME_NEEDS
): HomeNeedsData {
	return {
		rows: items.slice(0, max).map((i) => ({
			id: i.id,
			title: i.title,
			detail: i.detail,
			action: rowAction(i),
			href: i.decide ? queue : i.href
		})),
		total: items.length
	};
}
