// The "This week" strip at the top of the leaders' recap: three report numbers with their change
// in words, and the first three "Worth a look" items, each a link to its page. Counts only: no
// person's name ever reaches the strip (a heavy month is "someone", the health page names them).
import type { Headline } from './report.js';
import type { HeavyMonth, SoloJob } from './rota-health.js';
import { TRAINING_INFO } from './admin-info.js';
import { SOLO_MIN } from './rota-health.js';

export interface WeekNumber {
	key: string;
	label: string;
	value: string;
	/** The change in words, or '' when there is no history to compare. */
	change: string;
}

export interface WatchItem {
	title: string;
	meta: string;
	href: string;
}

export interface WeekStrip {
	numbers: WeekNumber[];
	items: WatchItem[];
	/** How many things are worth a look in all (the strip shows at most three). */
	total: number;
}

const NUMBERS: Headline['key'][] = ['rate', 'open', 'trained'];
export const STRIP_ITEMS = 3;

const monthName = (m: string) =>
	new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });

/** Heavy months, never a name: people with the same month, count and reason share one row
 *  ("2 people are down for 3 in December"), so the card never repeats a line word for word. */
function heavyRows(heavy: HeavyMonth[]): WatchItem[] {
	const rows = new Map<string, { h: HeavyMonth; n: number }>();
	for (const h of heavy) {
		const key = `${h.month}:${h.count}:${h.beyondAsked}`;
		const row = rows.get(key);
		if (row) row.n += 1;
		else rows.set(key, { h, n: 1 });
	}
	return [...rows.values()].map(({ h, n }) => ({
		title: `${n === 1 ? 'Someone is' : `${n} people are`} down for ${h.count} in ${monthName(h.month)}`,
		meta: h.beyondAsked ? 'More than they asked for' : 'More than two in a month',
		href: '/admin/report?show=health'
	}));
}

export function weekStrip(
	heads: Headline[],
	watch: {
		solo: SoloJob[];
		heavy: HeavyMonth[];
		unfilled: { date: string; job: string; service: string; why: string }[];
	}
): WeekStrip {
	const numbers = NUMBERS.flatMap((k) => {
		const h = heads.find((x) => x.key === k);
		return h ? [{ key: h.key, label: h.label, value: h.value, change: h.change }] : [];
	});
	const all: WatchItem[] = [
		...watch.solo
			.filter((s) => s.under)
			.map((s) => ({
				title: `${TRAINING_INFO[s.job].job}: ${s.solo} can do it alone`,
				meta: `Under ${SOLO_MIN}`,
				href: '/admin/report?show=health'
			})),
		...heavyRows(watch.heavy),
		...(watch.unfilled.length
			? [
					{
						title: `${watch.unfilled.length} open ${watch.unfilled.length === 1 ? 'job' : 'jobs'} nobody fits`,
						meta: 'Next eight weeks',
						href: '/my/schedule?view=weeks&suggest=1&weeks=8'
					}
				]
			: [])
	];
	return { numbers, items: all.slice(0, STRIP_ITEMS), total: all.length };
}
