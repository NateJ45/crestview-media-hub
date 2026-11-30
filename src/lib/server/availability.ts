// "When I can't serve" (README "Availability"): the next twelve Sundays and special services as
// tiles, and what saving them sends. The Sheet owns away dates and wishes: nothing is stored
// here. Saving goes through the same check-in action as /my/check-in (behind FORMS_IN_APP), and
// "never on the Nth Sunday" through setMyWishes only when it changed.
import type { Person, Service, Setup } from '#lib/rota-types.js';
import { finishedToday } from '#lib/service-day.js';
import { jobWords, jobsOf } from '#lib/team.js';
import {
	checkInDates,
	checkInPayload,
	sendForm,
	type CheckInContext,
	type FormDeps,
	type FormResult
} from './forms.js';
import { NEVER_WEEKS, parseNever, saveWishes, wishesOf, type Deps } from './team-actions.js';

export const AVAILABILITY_SUNDAYS = 12;

export type TileState =
	/** Can be marked "Can't do". */
	| 'free'
	/** Already marked away in the Sheet. */
	| 'away'
	/** Holds a job that day: "I can't make it" is the way, so the coordinators find cover. */
	| 'on';

export interface DayTile {
	date: string;
	/** The special service's note, '' for an ordinary Sunday. */
	note: string;
	state: TileState;
	/** Their jobs that day, in words. */
	jobs: string;
	/** The row to open "I can't make it" for. */
	rowId: string;
	/** Which Sunday of the month ("1st"), '' on a weekday. */
	week: string;
}

const isSunday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay() === 0;

/** "1st" for the first Sunday of its month, and so on; '' when the date is not a Sunday. */
export function weekOfMonth(iso: string): string {
	if (!isSunday(iso)) return '';
	return NEVER_WEEKS[Math.ceil(Number(iso.slice(8, 10)) / 7) - 1] ?? '';
}

/**
 * The next twelve Sundays, plus any special service on another day among them, from the same
 * list of dates the check-in accepts. A day whose services are over today is left out.
 */
export function availabilityTiles(
	rows: Service[],
	rota: string,
	setup: Setup | null,
	today: string,
	now = new Date()
): DayTile[] {
	const out: DayTile[] = [];
	let sundays = 0;
	for (const { date } of checkInDates(rows, today)) {
		if (sundays >= AVAILABILITY_SUNDAYS) break;
		if (isSunday(date)) sundays++;
		const day = rows.filter((r) => r.date === date);
		if (day.length && day.every((r) => finishedToday(now, r, setup, rota))) continue;
		const mine = day.flatMap((r) => jobsOf(r, rota));
		const on = day.find((r) => jobsOf(r, rota).length);
		out.push({
			date,
			note: day.find((r) => r.special)?.note ?? '',
			state: mine.length ? 'on' : day.some((r) => r.away.includes(rota)) ? 'away' : 'free',
			jobs: jobWords(mine),
			rowId: on?.id ?? day[0]?.id ?? '',
			week: weekOfMonth(date)
		});
	}
	return out;
}

export interface AvailabilityInput {
	/** Dates newly marked "Can't do". */
	away: string[];
	often: string;
	services: string;
	contact: string;
	/** "1st" .. "5th" */
	never: string[];
}

export interface AvailabilityDeps extends FormDeps {
	team: Deps;
}

const sameWeeks = (a: string[], b: string[]) =>
	NEVER_WEEKS.every((w) => a.includes(w) === b.includes(w));

export type AvailabilityResult = FormResult | { state: 'ok'; wishes: 'saved' | 'not-saved' };

/**
 * Send the picker to the Sheet. Only dates still free for this person are sent (never one they
 * hold a job on, so a save cannot quietly leave a job without cover), as one check-in with no
 * note, which the Sheet's script answers without emailing anyone. Callers check FORMS_IN_APP.
 */
export async function saveAvailability(
	d: AvailabilityDeps,
	rota: string,
	input: AvailabilityInput,
	ctx: { tiles: DayTile[]; check: CheckInContext; me: Person | undefined }
): Promise<AvailabilityResult> {
	const free = new Set(ctx.tiles.filter((t) => t.state === 'free').map((t) => t.date));
	const away = [...new Set(input.away)];
	if (away.some((a) => !free.has(a)))
		return {
			state: 'invalid',
			message: 'One of those days has changed on the rota. Look again and send it once more.'
		};
	const built = checkInPayload(
		rota,
		{
			services: input.services,
			often: input.often,
			contact: input.contact,
			away,
			later: '',
			phone: '',
			note: ''
		},
		ctx.check
	);
	const result = await sendForm(d, rota, built);
	if (result.state !== 'ok' || !ctx.me) return result;
	const never = NEVER_WEEKS.filter((w) => input.never.includes(w));
	if (sameWeeks(never, parseNever(ctx.me.prefs.never))) return result;
	// The other wishes go back exactly as they are, with what was just checked in.
	const wishes = await saveWishes(d.team, rota, {
		...wishesOf(ctx.me),
		services: input.services,
		maxPerMonth: String(input.often),
		best: input.contact,
		never: [...never]
	});
	return { state: 'ok', wishes: wishes.ok ? 'saved' : 'not-saved' };
}
