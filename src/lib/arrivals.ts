// "I'm here": the pure rules of the booth arrival check-in (docs/SWITCH.md "I'm here").
// The window, the switch and the shape the cards read. Server side: src/lib/server/arrivals.ts.
import { LIVE_MINUTES } from './service-status.js';

/** The button appears this long before a person's arrive-by time. */
export const ARRIVALS_OPEN_BEFORE = 60;
/** Undo stays on the card this long after a check-in. */
export const UNDO_MINUTES = 5;
/** A standby has no job, so no arrive-by: they are asked this long before the first service. */
export const STANDBY_ARRIVE_BEFORE = 45;

/** The one switch: on only when the Worker value is exactly "on". Unset means the feature does not exist. */
export function arrivalsOn(env: { ARRIVALS?: string }): boolean {
	return env.ARRIVALS === 'on';
}

export type ArrivalSource = 'button' | 'qr';

export interface ArrivalWindow {
	/** Minutes past midnight, church time. */
	open: number;
	close: number;
}

/**
 * The check-in window for one person on one day, in minutes past midnight (church clock):
 * from ARRIVALS_OPEN_BEFORE minutes before the earliest arrive-by until the last of their
 * services has run its live window. With no timed service (a special row has its time in
 * the note) the whole day counts.
 */
export function arrivalWindow(arrives: number[], starts: number[]): ArrivalWindow {
	if (!starts.length) return { open: 0, close: 1439 };
	const first = arrives.length ? Math.min(...arrives) : Math.min(...starts);
	return {
		open: Math.max(0, first - ARRIVALS_OPEN_BEFORE),
		close: Math.min(1439, Math.max(...starts) + LIVE_MINUTES)
	};
}

export type WindowPhase = 'early' | 'open' | 'closed';

export function windowPhase(minutes: number, w: ArrivalWindow): WindowPhase {
	if (minutes < w.open) return 'early';
	return minutes <= w.close ? 'open' : 'closed';
}

/** "07:30" for minutes past midnight (24-hour, for churchTimeToUtc). */
export function clock24(minutes: number): string {
	const m = Math.max(0, Math.min(1439, Math.round(minutes)));
	return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** What a card or the /my/here page needs: the window as moments, and this person's check-in. */
export interface HereState {
	date: string;
	/** ISO moments the button appears and goes away. */
	opensAt: string;
	closesAt: string;
	/** "7:30 am", for "opens at". */
	opensWords: string;
	/** Their live check-in, or null. */
	checkedInAt: string | null;
	/** Until when Undo is offered, or null. */
	undoUntil: string | null;
}
