// "Next shoots" on My Schedule (docs/REFERENCE.md "Home"): the next three shoots still to come for
// someone on the Creative team, one quiet block with a line each (day, title, place, spots open),
// each going to its service date's Shoots section. A shoot the person already holds a spot on is
// left out (it is in Confirmed). A leader who may post shoots for Creative also gets "Post a
// shoot". Pure: the read is src/lib/server/home-next-shoots.ts.
import { isClosed, spotsWords, type Shoot } from '#lib/shoots.js';

export const NEXT_SHOOTS = 3;

export interface NextShoot {
	id: string;
	date: string;
	title: string;
	place: string;
	/** "2 spots left" or "Full". */
	spots: string;
}

export interface NextShoots {
	items: NextShoot[];
	/** May post a shoot for Creative (`shoots.manage`, a Creative leader): the block's one button. */
	canPost: boolean;
}

/** The next shoots to come, soonest first, not counting any the person already holds a spot on. */
export function pickNextShoots(
	shoots: readonly Shoot[],
	person: string,
	today: string,
	max = NEXT_SHOOTS
): NextShoot[] {
	return shoots
		.filter((s) => !isClosed(s, today) && !s.claims.some((c) => c.person === person && !!person))
		.toSorted((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))
		.slice(0, max)
		.map((s) => ({
			id: s.id,
			date: s.date,
			title: s.title,
			place: s.place,
			spots: spotsWords(s)
		}));
}
