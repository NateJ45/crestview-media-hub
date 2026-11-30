// "Coming up" on For you: the person's own Sundays, the meetings meant for them and the shoots
// they hold a spot on, in one list by day (grouped under day headings, src/lib/day-groups.ts).
// Pure. Each kind knows where it opens; a meeting opens in the inbox pane, so it has no href.
import type { RsvpAnswer } from './meetings.js';

export type ComingKind = 'sunday' | 'meeting' | 'shoot';

export interface ComingItem {
	kind: ComingKind;
	key: string;
	date: string;
	title: string;
	/** The line under the title: the time, the place, your jobs. */
	meta: string;
	/** Meetings only: the slug, and what the person answered. */
	slug?: string;
	answer?: RsvpAnswer | null;
	/** Sundays and shoots: where the row goes. */
	href?: string;
}

const ORDER: Record<ComingKind, number> = { sunday: 0, meeting: 1, shoot: 2 };
export const COMING_LIMIT = 6;

/** By day, then Sundays before meetings before shoots; the first few only. */
export function mergeComing(items: ComingItem[], limit = COMING_LIMIT): ComingItem[] {
	return [...items]
		.sort((a, b) => a.date.localeCompare(b.date) || ORDER[a.kind] - ORDER[b.kind])
		.slice(0, limit);
}
