// "Ask in turn": the pure rules of the cover cascade (how long each person gets, when an ask
// may go, the words a coordinator reads). The state and the writes are in
// `server/cover-cascade.ts`. docs/REFERENCE.md "Finding cover".
import { churchTime, isQuiet } from './push-rules.js';

/** Hours each person gets when the hub setting has no valid number. */
export const CASCADE_HOURS_DEFAULT = 24;
export const CASCADE_HOURS_MIN = 1;
export const CASCADE_HOURS_MAX = 48;
/** Under this many days to the Sunday the wait is shortened. */
export const SOON_DAYS = 4;
export const SOON_HOURS = 6;
export const VERY_SOON_DAYS = 2;
export const VERY_SOON_HOURS = 2;

export type CascadeStatus =
	'running' | 'filled' | 'exhausted' | 'taken' | 'stopped' | 'over' | 'stuck';

export const isCascadeHours = (v: unknown): v is number =>
	typeof v === 'number' && Number.isInteger(v) && v >= CASCADE_HOURS_MIN && v <= CASCADE_HOURS_MAX;

/** Whole days from the church's today to `date` (YYYY-MM-DD). */
export function daysUntil(now: Date, date: string): number {
	const today = Date.parse(`${churchTime(now).day}T12:00:00Z`);
	return Math.round((Date.parse(`${date.slice(0, 10)}T12:00:00Z`) - today) / 86_400_000);
}

/** How long one person gets: the setting, shorter when the Sunday is close. */
export function waitHours(setting: number, daysAway: number): number {
	const base = isCascadeHours(setting) ? setting : CASCADE_HOURS_DEFAULT;
	if (daysAway < VERY_SOON_DAYS) return Math.min(base, VERY_SOON_HOURS);
	if (daysAway < SOON_DAYS) return Math.min(base, SOON_HOURS);
	return base;
}

const QUARTER = 15 * 60_000;

/**
 * When an ask sent `now` runs out: after the wait, and never inside quiet hours. A wait that
 * would end at night ends an hour after the morning starts, so nobody loses their turn asleep.
 */
export function askExpiry(now: Date, hours: number): Date {
	let t = now.getTime() + hours * 3_600_000;
	if (!isQuiet(new Date(t))) return new Date(t);
	// Quiet hours are under half a day, so this ends well inside the bound.
	for (let i = 0; i < 96 && isQuiet(new Date(t)); i++) t += QUARTER;
	return new Date(t + 3_600_000);
}

/** May a new ask go now? Not in quiet hours: it goes with the first pull of the morning. */
export const mayAskNow = (now: Date): boolean => !isQuiet(now);

/** One person the cascade has asked, for a coordinator (`rota.read`). */
export interface CascadeStep {
	name: string;
	/** The ask's status: open, answering, yes, no, expired, taken, withdrawn, failed. */
	status: string;
	askedAt: string;
	expiresAt: string;
}

/** A slot's cascade as a coordinator sees it. Never sent to a volunteer. */
export interface CascadeView {
	id: string;
	status: CascadeStatus;
	startedBy: string;
	startedAt: string;
	/** Everyone asked so far, in order; the last one is the open ask while it is running. */
	steps: CascadeStep[];
	/** Running with no open ask: the next person is asked in the morning (quiet hours). */
	waiting: boolean;
	outcome: string;
	/**
	 * The person being asked is under 18 that day (set only for a viewer with `minors.read`):
	 * the usual calm "Check supervision" prompt, never a block.
	 */
	supervise: boolean;
}

/** The ask that is open now, if any. */
export const currentStep = (c: Pick<CascadeView, 'status' | 'steps'>): CascadeStep | null => {
	const last = c.steps.at(-1);
	return c.status === 'running' && last && (last.status === 'open' || last.status === 'answering')
		? last
		: null;
};

const STEP_WORDS: Record<string, string> = {
	no: 'said no',
	expired: 'no answer',
	yes: 'said yes',
	withdrawn: 'taken back',
	taken: 'filled first',
	failed: 'could not be put in',
	open: 'asked',
	answering: 'answering'
};

/** "Pat (said no), Jordan (no answer)": who was asked before the open ask. */
export function askedBefore(c: Pick<CascadeView, 'status' | 'steps'>): string {
	const cur = currentStep(c);
	return c.steps
		.filter((s) => s !== cur)
		.map((s) => `${s.name} (${STEP_WORDS[s.status] ?? s.status})`)
		.join(', ');
}

/** Whole hours left on an ask, never negative. */
export const hoursLeft = (expiresAt: string, now: number): number =>
	Math.max(0, Math.round((Date.parse(expiresAt) - now) / 3_600_000));

/** "5 hours left" ("1 hour left", "under an hour left"). */
export function leftWords(expiresAt: string, now: number): string {
	const h = hoursLeft(expiresAt, now);
	return h < 1 ? 'under an hour left' : `${h} ${h === 1 ? 'hour' : 'hours'} left`;
}

/** A cascade that ended with the job still open and nobody to put in: a "Needs you" row. */
export const ranOut = (c: Pick<CascadeView, 'status'> | null | undefined): boolean =>
	c?.status === 'exhausted' || c?.status === 'stuck';
