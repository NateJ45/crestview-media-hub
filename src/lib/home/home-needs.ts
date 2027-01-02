// "Needs you" on Home (docs/REFERENCE.md "Home"): the rows of the leaders' queue cut down to what
// the list draws. Pure; the reads are `homeNeeds` (src/lib/server/rail.ts).
import { rowAction, type QueueItem, type QueueKey } from '#lib/admin-queue.js';
import { fmtDay } from '#lib/admin-format.js';
import { serviceWords, SLOT_INFO } from '#lib/admin-info.js';
import type { SlotKey } from '#lib/rota-types.js';
import { MANY_WEEKS_HREF } from '#lib/service-page.js';

/** How many rows Home draws before "See all". */
export const HOME_NEEDS = 5;

export interface HomeNeedRow {
	id: string;
	title: string;
	detail: string;
	/** The one word the row asks for: Fill, Answer, Approve or Open. */
	action: string;
	href: string;
	/** The open job a row is about, for a leader who may fill it: settled beside the row, on Home. */
	fill?: HomeFillJob;
}
export interface HomeFillJob {
	date: string;
	rowId: string;
	slot: string;
	job: string;
	/** "Sun, Jan 3" */
	day: string;
	/** "Contemporary" */
	at: string;
}
export interface HomeNeedsData {
	rows: HomeNeedRow[];
	/** Every row waiting, the ones past the first few too. */
	total: number;
	/** The read failed: the list says so instead of "nothing is waiting". */
	failed?: boolean;
}

type Row = Pick<QueueItem, 'id' | 'key' | 'decide' | 'title' | 'detail' | 'href' | 'gap' | 'date'>;

/** The rows that only ask for a person: nobody's offer or running ask is waiting inside them. */
const ONLY_A_GAP: readonly QueueKey[] = ['open', 'cant', 'inturn-out'];

function fillOf(i: Row, mayFill: (slot: string) => boolean): HomeFillJob | undefined {
	if (!i.gap || !i.date || !ONLY_A_GAP.includes(i.key)) return undefined;
	// A row id never holds a colon; a seat of an added service can.
	const at = i.gap.indexOf(':');
	const slot = i.gap.slice(at + 1);
	const about = SLOT_INFO[slot as SlotKey];
	if (at < 1 || !about || !mayFill(slot)) return undefined;
	return {
		date: i.date,
		rowId: i.gap.slice(0, at),
		slot,
		job: about.job,
		day: fmtDay(i.date),
		at: serviceWords(about.service)
	};
}

/**
 * The first few rows. An open job this leader may fill (`mayFill`) is settled beside the row; a new
 * sign-up opens that person on Sign-ups, where Reply is; any other row settled in place on the queue
 * (`decide`) opens the queue, where its decision is; every other row opens the page that settles it. The one row for every later Sunday opens the Services
 * list, where each open job is on its own date.
 */
export function homeNeedRows(
	items: Row[],
	queue: string,
	mayFill: (slot: string) => boolean = () => false,
	max = HOME_NEEDS
): HomeNeedsData {
	return {
		rows: items.slice(0, max).map((i) => {
			const later = i.id === 'open:later';
			const fill = fillOf(i, mayFill);
			const onQueue = i.decide && i.decide !== 'enquiry';
			return {
				id: i.id,
				title: i.title,
				detail: later ? 'Each one is on its own date in Services.' : i.detail,
				action: rowAction(i),
				href: later ? MANY_WEEKS_HREF : onQueue ? queue : i.href,
				...(fill ? { fill } : {})
			};
		}),
		total: items.length
	};
}
