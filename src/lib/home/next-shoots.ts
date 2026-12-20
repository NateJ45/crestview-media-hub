// "Next shoots" on My Schedule (docs/REFERENCE.md "Home"): the next three shoots still to come for
// someone on the Creative team, one quiet block with a line each (day, title, place, spots open),
// each going to its service date's Shoots section. A shoot the person already holds a spot on stays
// in the list and says which job is theirs ("You're on Video") instead of the spots open: it used to
// be left out, so someone whose only shoot was their own read "No shoot is set yet" (2026-12-20). A
// leader who may post shoots for Creative also gets "Post a shoot". Pure: the read is
// src/lib/server/home-next-shoots.ts.
import { isClosed, spotsWords, type Shoot } from '#lib/shoots.js';

export const NEXT_SHOOTS = 3;

export interface NextShoot {
	id: string;
	date: string;
	title: string;
	place: string;
	/** "2 spots left" or "Full"; on the person's own shoot, "You're on Video". */
	spots: string;
	/** The person holds a spot on it. */
	mine: boolean;
}

export interface NextShoots {
	items: NextShoot[];
	/** May post a shoot for Creative (`shoots.manage`, a Creative leader): the block's one button. */
	canPost: boolean;
}

/** The next shoots to come, soonest first, the person's own included. */
export function pickNextShoots(
	shoots: readonly Shoot[],
	person: string,
	today: string,
	max = NEXT_SHOOTS
): NextShoot[] {
	return shoots
		.filter((s) => !isClosed(s, today))
		.toSorted((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))
		.slice(0, max)
		.map((s) => {
			const jobs = [
				...new Set(s.claims.filter((c) => !!person && c.person === person).map((c) => c.job))
			];
			return {
				id: s.id,
				date: s.date,
				title: s.title,
				place: s.place,
				spots: jobs.length
					? `You're on ${jobs.map((j) => (j === 'video' ? 'Video' : 'Photo')).join(' and ')}`
					: spotsWords(s),
				mine: jobs.length > 0
			};
		});
}
