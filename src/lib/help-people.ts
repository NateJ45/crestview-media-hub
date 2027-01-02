// Who a help card can name today (docs/FEATURE-RULES.md "Gear, faults and panic cards"). The card's
// own "Who to grab" names a role and is never changed; this is the answer of GET /my/help/who, drawn
// beside it. Shared words and shapes only; the reading is `server/help-people.ts`.
import type { GearJob } from './gear.js';
import type { Face } from './profiles.js';
import { readPart } from './time-limit.js';

export interface HelpPerson {
	/** Their first name ("Pat S." only where two on one list share it). */
	name: string;
	/** What they are here as: "On Sound at 9:00 am", "Leader, on Camera at 9:00 am", "Leader". */
	here: string;
	/** Only for somebody the team directory is open to, like the number. */
	face: Face | null;
	phone: string;
	/** An opaque id to write to in Chat; '' where a message would not open. */
	pid: string;
}

/** A card's list: its job, or `any` for a card that is for every job. */
export type HelpListKey = GearJob | 'any';

export interface HelpWho {
	by: Record<HelpListKey, HelpPerson[]>;
	/** "Ask the leaders" (one thread every leader reads) is open to this viewer. */
	ask: boolean;
}

export const helpList = (who: HelpWho | null, job: GearJob | ''): HelpPerson[] =>
	who?.by[job || 'any'] ?? [];

/** The first person here this viewer can reach from the phone in their hand, or null. */
export const firstReachable = (people: readonly HelpPerson[]): HelpPerson | null =>
	people.find((p) => p.phone || p.pid) ?? null;

export const HELP_WHO_URL = '/my/help/who';
/** One answer serves the card, its ending and the guided walk; the rota rarely moves in a minute. */
const KEEP_MS = 60_000;
let kept: { at: number; read: Promise<HelpWho> } | null = null;

/** Asked for from the page, once a minute at most. Rejects when it cannot be read: the card's own
 *  words still say who to grab, so a caller just draws nothing. */
export function readHelpWho(now = Date.now()): Promise<HelpWho> {
	if (!kept || now - kept.at > KEEP_MS) {
		const read = readPart<HelpWho>(HELP_WHO_URL);
		kept = { at: now, read };
		read.catch(() => (kept = null));
	}
	return kept.read;
}
