// The choir's answers for one date (docs/REFERENCE.md "Choir", "Service page"): who can sing,
// who can't, who has not said, and each member's answer for a leader to write one down for them
// (the same write the choir list's `record` was: `recorded-answers.ts`). Only for `choir.manage`
// (a worship leader, an admin), only on a Sunday that has not passed, and never for a guardian; for
// anyone else the part is null, so none of it is in their data. People are first name and last
// initial behind opaque keys; no address is read.
import { can, type AnyRole } from '#lib/capabilities.js';
import type { ChoirPart } from '#lib/service-page.js';
import { choirSundays } from '../choir.js';
import type { ServiceViewer } from './context.js';

export async function choirPart(
	db: D1Database,
	viewer: ServiceViewer,
	date: string,
	today: string,
	salt: string
): Promise<ChoirPart | null> {
	if (viewer.acting || date < today || !can(viewer.roles as AnyRole[], 'choir.manage')) return null;
	// The choir sings on Sundays only (the choir list asked for Sundays too).
	if (new Date(`${date}T12:00:00Z`).getUTCDay() !== 0) return null;
	const [day] = await choirSundays(db, [date], salt, viewer.person);
	// A choir with nobody on it has nothing to answer: the card is not drawn.
	return day?.people.length ? day : null;
}
