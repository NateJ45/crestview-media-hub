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
				href: '/admin/health'
			})),
		...watch.heavy.map((h) => ({
			title: `Someone is down for ${h.count} in ${monthName(h.month)}`,
			meta: h.beyondAsked ? 'More than they asked for' : 'More than two in a month',
			href: '/admin/health'
		})),
		...(watch.unfilled.length
			? [
					{
						title: `${watch.unfilled.length} open ${watch.unfilled.length === 1 ? 'job' : 'jobs'} nobody fits`,
						meta: 'Next eight weeks',
						href: '/admin/draft?weeks=8'
					}
				]
			: [])
	];
	return { numbers, items: all.slice(0, STRIP_ITEMS), total: all.length };
}
