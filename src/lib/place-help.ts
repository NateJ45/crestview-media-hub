// What a place on the schedule says to somebody who may not fill it: the shared, pure side of
// `server/place-help.ts` (docs/REFERENCE.md "Who to ask about a place"). First names only.
import type { OpenJob } from '#lib/server/slot-offers.js';
import { firstNames } from '#lib/open-jobs.js';

export interface PlaceHelp {
	/** The team's leaders by first name, never the person asking. */
	leaders: string[];
	/** Somebody leads the team, whether or not the hub can name them. */
	led: boolean;
	/** What is open in this team that day and theirs to take: trained for it, and free. */
	take: OpenJob[];
	/** "Ask the leaders" in Chat is open to them. */
	ask: boolean;
	/** Somebody who leads another team writes to one person instead. */
	direct: { pid: string; name: string }[];
	/** The page in People of whoever holds the place that was pressed, when they may open it. */
	profile: string;
}

/** "the AV Team", "the band", "the Creative team" */
export const teamWords = (label: string): string =>
	label === 'Band' ? 'the band' : /\bteam$/i.test(label) ? `the ${label}` : `the ${label} team`;

/** "Only the AV Team's leaders can change who is on: Pat and Lee." */
export function whoWords(label: string, h: Pick<PlaceHelp, 'leaders' | 'led'>): string {
	const team = teamWords(label);
	if (!h.led) return `Nobody is set as ${team}'s leader yet, so only an admin can change who is on.`;
	if (!h.leaders.length) return `Only ${team}'s leaders can change who is on.`;
	return h.leaders.length === 1
		? `Only ${team}'s leader can change who is on: ${h.leaders[0]}.`
		: `Only ${team}'s leaders can change who is on: ${firstNames(h.leaders)}.`;
}

/** What goes to "Ask the leaders": what it is about on its own line, then their words. */
export const askBody = (about: string, words: string): string => `${about}\n${words.trim()}`;
