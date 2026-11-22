// "Did this guide help?" answers, summed for /admin/report. Pure (the report's period switch
// runs it in the browser). Counts only: the stored rows never say who answered.
import { periodStart } from '#lib/report.js';

export const HELPFUL_ANSWERS = ['yes', 'no'] as const;
export type HelpfulAnswer = (typeof HELPFUL_ANSWERS)[number];

/** One stored row: a guide's answers on one day (yyyy-MM-dd, church time). */
export interface HelpfulDay {
	day: string;
	pageId: string;
	yes: number;
	no: number;
}

export interface GuideRef {
	id: string;
	title: string;
	slug: string;
}

export interface HelpfulGuide extends GuideRef {
	yes: number;
	no: number;
}

export interface HelpfulSummary {
	yes: number;
	no: number;
	/** Guides with at least one Yes, most Yes first (fewest No breaks a tie), at most `top`. */
	helpful: HelpfulGuide[];
	/** Every guide with at least one No, most No first: the ones to improve. */
	improve: HelpfulGuide[];
}

/** Answers across the report period ending today (same start as the other figures). */
export function helpfulSummary(
	rows: HelpfulDay[],
	guides: GuideRef[],
	today: string,
	periodDays: number,
	top = 5
): HelpfulSummary {
	const start = periodStart(today, periodDays);
	const byId = new Map(guides.map((g) => [g.id, g]));
	const sums = new Map<string, HelpfulGuide>();
	let yes = 0;
	let no = 0;
	for (const r of rows) {
		if (r.day <= start || r.day > today) continue;
		const g = byId.get(r.pageId);
		if (!g) continue; // an archived guide drops out of the lists
		const s = sums.get(g.id) ?? { ...g, yes: 0, no: 0 };
		s.yes += r.yes;
		s.no += r.no;
		sums.set(g.id, s);
		yes += r.yes;
		no += r.no;
	}
	const list = [...sums.values()];
	const byTitle = (a: HelpfulGuide, b: HelpfulGuide) => a.title.localeCompare(b.title);
	return {
		yes,
		no,
		helpful: list
			.filter((g) => g.yes > 0)
			.sort((a, b) => b.yes - a.yes || a.no - b.no || byTitle(a, b))
			.slice(0, top),
		improve: list
			.filter((g) => g.no > 0)
			.sort((a, b) => b.no - a.no || a.yes - b.yes || byTitle(a, b))
	};
}
