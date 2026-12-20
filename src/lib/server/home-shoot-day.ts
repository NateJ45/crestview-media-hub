// What the shoot-day card on home reads (docs/SHOOT-DAY-PLAN.md part 6, docs/REFERENCE.md "Home"): the shoot the person holds a live spot on today (or in the next three days), who else
// is on it, and the crew's shared ticks. Reads only: one query per table, never one per item,
// and nothing is written. First names only. Never throws: a failed read is no card, never a
// failed home.
import { churchClock } from '#lib/service-status.js';
import { cleanSituations } from '#lib/shot-list.js';
import {
	SOON_DAYS,
	arriveByOf,
	hhmm,
	pickShootDay,
	type ShootDayData
} from '#lib/home/shoot-day.js';
import { addDays } from './db.js';
import { guestFirstNames, holderFirst } from './guest-names.js';
import { shootLearning } from './shoot-learning.js';
import { tickView, ticksForShoots } from './shot-ticks.js';

interface Row {
	id: string;
	title: string;
	date: string;
	start: string;
	end_time: string | null;
	place: string;
	brief: string;
	situations: string | null;
	upload_by: string | null;
	job: 'photo' | 'video';
	uploaded_at: string | null;
}

/**
 * The card for this person at `now`, or null. `person` is their `personKey` (a Roster name, or
 * `guest:<sign-in id>` off the Roster, so a typed name never matches a claim).
 */
export async function loadShootDay(
	db: D1Database,
	person: string,
	now: Date
): Promise<ShootDayData | null> {
	if (!person) return null;
	try {
		const clock = churchClock(now);
		const { results } = await db
			.prepare(
				`SELECT s.id, s.title, s.date, s.start, s.end_time, s.place, s.brief, s.situations,
				        s.upload_by, c.job, c.uploaded_at
				 FROM shoots s JOIN shoot_claims c ON c.shoot_id = s.id
				 WHERE c.person = ? AND c.archived_at IS NULL AND s.status != 'archived'
				   AND s.date BETWEEN ? AND ?`
			)
			.bind(person, clock.date, addDays(clock.date, SOON_DAYS))
			.all<Row>();
		const picked = pickShootDay(
			results.map((r) => ({
				id: r.id,
				title: r.title,
				date: r.date,
				start: r.start,
				endTime: r.end_time,
				place: r.place,
				brief: r.brief,
				situations: cleanSituations(r.situations ?? ''),
				uploadBy: r.upload_by,
				job: r.job,
				uploaded: !!r.uploaded_at
			})),
			clock
		);
		if (!picked) return null;
		const [crew, ticks, learning] = await Promise.all([
			db
				.prepare(
					`SELECT person, job FROM shoot_claims
					 WHERE shoot_id = ? AND archived_at IS NULL ORDER BY claimed_at`
				)
				.bind(picked.row.id)
				.all<{ person: string; job: 'photo' | 'video' }>(),
			ticksForShoots(db, [picked.row.id]),
			shootLearning(db, {
				shoot: picked.row.id,
				job: picked.row.job,
				situations: picked.row.situations,
				person
			})
		]);
		const names = await guestFirstNames(db, [
			...crew.results.map((c) => c.person),
			...(ticks.get(picked.row.id) ?? []).map((t) => t.person)
		]);
		return {
			...picked.row,
			state: picked.state,
			arriveBy: arriveByOf(picked.row.start),
			crew: crew.results
				.filter((c) => c.person !== person)
				.map((c) => ({ name: holderFirst(c.person, names), job: c.job })),
			ticks: tickView(ticks.get(picked.row.id), person, names),
			learning,
			at: hhmm(clock.minutes),
			today: clock.date
		};
	} catch {
		return null;
	}
}
