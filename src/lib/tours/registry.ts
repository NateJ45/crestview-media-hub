// The one list of tours. Adding a tour is data only (DESIGN.md "How to add a tour").
import { isWeekMark } from '#lib/coordinator-week.js';
import { adminTours } from './data/admin.js';
import { bandTours } from './data/band.js';
import { teamTours } from './data/team.js';
import { welcomeTours } from './data/welcome.js';
import type { Tour } from './types.js';

export const tours: readonly Tour[] = [...welcomeTours, ...teamTours, ...adminTours, ...bandTours];

export const tourById = (id: string): Tour | undefined => tours.find((t) => t.id === id);

export const tourKey = (id: string) => `tour:${id}`;

/** The newest version of "tour:x" or "week:x", or null when it is not on the list. */
export function versionOf(item: string): number | null {
	if (isWeekMark(item)) return 1;
	const [kind, id] = item.split(':');
	if (kind === 'tour') return tourById(id)?.version ?? null;
	return null;
}
