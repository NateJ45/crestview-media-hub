// The overlay queue's rules (docs/DESIGN.md "One overlay at a time"). Five kinds of thing can
// sit over a signed-in page: a context menu the person has just opened, a toast, a running tour step, a tour invitation (the page's
// "New here?" card or a tip pointer) and a moment (level, badge, thanks). Only ONE is visible
// at a time; the rest wait their turn. Pure data in and out, so it is tested without a browser.

export type OverlayKind = 'menu' | 'toast' | 'tour' | 'invite' | 'moment';

/** Highest first. A context menu ("Context menus") is open only because the person asked for
 *  it this second, so an invitation and a moment wait behind it. A toast answers something the person just did; a tour is something they
 *  asked for; an invitation is the hub asking; a moment is only good news and can wait. */
export const OVERLAY_PRIORITY: readonly OverlayKind[] = [
	'menu',
	'toast',
	'tour',
	'invite',
	'moment'
];

/** A moment never shows in the first seconds after the app opens... */
export const MOMENT_DELAY_MS = 3000;
/** ...and on a first-ever visit (no tour or tip recorded yet) it waits longer still. */
export const MOMENT_FIRST_VISIT_DELAY_MS = 12000;

/**
 * After the person says no to something (a cover ask, a swap), a moment waits this long: a
 * "Level up" straight after declining reads as being rewarded for it (flow audit 2026-12-11).
 * The moment is not lost: it shows once the quiet has passed, or on a later page.
 */
export const MOMENT_QUIET_AFTER_DECLINE_MS = 60000;

/** Is a moment still held back by a recent "no"? `declinedAt` is when it was said, or null. */
export function quietAfterDecline(nowMs: number, declinedAt: number | null): boolean {
	return declinedAt !== null && nowMs - declinedAt < MOMENT_QUIET_AFTER_DECLINE_MS;
}

export const momentDelay = (firstEver: boolean) =>
	firstEver ? MOMENT_FIRST_VISIT_DELAY_MS : MOMENT_DELAY_MS;

/** What is asking to be shown right now (a moment only counts once its delay has passed). */
export type Wanted = Partial<Record<OverlayKind, boolean>>;

/** The one kind that may be visible, or null. */
export function pickVisible(wanted: Wanted): OverlayKind | null {
	return OVERLAY_PRIORITY.find((k) => wanted[k]) ?? null;
}

/** Has a moment waited long enough since the app opened? */
export function momentReady(sinceOpenMs: number, firstEver: boolean): boolean {
	return sinceOpenMs >= momentDelay(firstEver);
}
