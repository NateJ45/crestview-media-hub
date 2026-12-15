import { can, type AnyRole } from '#lib/capabilities.js';
// Where the Schedule desk lives (docs/LEADER-PAGES-PLAN.md step 2, 2026-12-11): the full rota's
// Edit switch, one page for both desks (the team workspace picks AV or Creative). The leaders' old
// Schedule pages (/admin/schedule, /admin/creative/schedule) answer 308 here, so every link the hub
// draws points here directly. Pure: no bindings.

/** The Schedule desk: the full rota in edit mode. */
export const SCHEDULE_DESK = '/my/schedule?edit=1';

/** The Schedule desk at one Sunday's week (the desk scrolls to `#week-<date>`). */
export const scheduleWeek = (date: string): string => `${SCHEDULE_DESK}#week-${date}`;

/** The Schedule desk's address with an old address's query kept (`?week=` and the like). */
export function scheduleDeskFrom(search: string): string {
	const q = new URLSearchParams(search);
	q.set('edit', '1');
	return `/my/schedule?${q}`;
}

/**
 * May this person open the full rota's Edit switch? The same test `/my/schedule` makes since the flow
 * audit's package 1 (2026-12-11): the team area, or a Creative leader who may change the rota from
 * off the Roster. The old Schedule pages answer 308 to the rota for them, and keep drawing the
 * desk only for someone the rota would turn away (a pastor who may read the rota).
 */
export function opensScheduleDesk(roles: readonly AnyRole[]): boolean {
	return can(roles, 'team.enter') || can(roles, 'rota.edit', 'creative');
}
