// "Remind me later" on a Needs you row (docs/CALMER-HUB-TAKE.md decision 6): three fixed choices,
// and the day a row comes back. Pure: the server stores the date (server/queue-snooze.ts), the
// page offers the choices. A row is never put off past the date it is about.
import { addDays } from '#lib/church-year.js';

export type SnoozeChoice = 'tomorrow' | 'three-days' | 'next-week';

export const SNOOZE_CHOICES: { choice: SnoozeChoice; label: string; days: number }[] = [
	{ choice: 'tomorrow', label: 'Tomorrow', days: 1 },
	{ choice: 'three-days', label: 'In three days', days: 3 },
	{ choice: 'next-week', label: 'Next week', days: 7 }
];

export const isSnoozeChoice = (v: unknown): v is SnoozeChoice =>
	SNOOZE_CHOICES.some((c) => c.choice === v);

/**
 * The day a snoozed row comes back: today plus the choice, but never later than `rowDate`, the day
 * the row is about (it comes back that day, while there is still time to act). Null when the row is
 * about today or a day gone, so there is nothing to put off to.
 */
export function snoozeUntil(choice: SnoozeChoice, today: string, rowDate?: string): string | null {
	const days = SNOOZE_CHOICES.find((c) => c.choice === choice)?.days;
	if (!days) return null;
	const day = rowDate?.slice(0, 10);
	const asked = addDays(today, days);
	if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return asked;
	if (day <= today) return null;
	return asked > day ? day : asked;
}

/** The choices that mean something for this row: a capped choice that lands where the one before it did is left out. */
export function snoozeOptions(
	today: string,
	rowDate?: string
): { choice: SnoozeChoice; label: string; until: string }[] {
	const out: { choice: SnoozeChoice; label: string; until: string }[] = [];
	for (const c of SNOOZE_CHOICES) {
		const until = snoozeUntil(c.choice, today, rowDate);
		if (until && !out.some((o) => o.until === until)) out.push({ ...c, until });
	}
	return out;
}

/**
 * Is this row out of sight for the person who put it off? Hidden while today is before the day it
 * comes back, and never on or after the day the row is about (the cap holds when it is read, too).
 */
export function hiddenNow(
	row: { date?: string },
	until: string | undefined,
	today: string
): boolean {
	if (!until || today >= until) return false;
	const day = row.date?.slice(0, 10);
	return !(day && day <= today);
}
