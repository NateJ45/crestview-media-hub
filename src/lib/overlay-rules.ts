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
