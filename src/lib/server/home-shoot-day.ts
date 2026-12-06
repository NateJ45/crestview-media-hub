// What the shoot-day card on home reads (docs/SHOOT-DAY-PLAN.md part 6, docs/REFERENCE.md "Home
// base"): the shoot the person holds a live spot on today (or tomorrow, once it is 5pm), who else
// is on it, and the crew's shared ticks. Reads only: one query per table, never one per item,
// and nothing is written. First names only. Never throws: a failed read is no card, never a
// failed home.
import { churchClock } from '#lib/service-status.js';
import { cleanSituations } from '#lib/shot-list.js';
import { arriveByOf, hhmm, pickShootDay, type ShootDayData } from '#lib/home/shoot-day.js';
import { addDays } from './db.js';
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

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/**
 * The card for this person at `now`, or null. `rota` is the person's Roster name; pass '' for
 * anyone off the Roster (a guest's typed name must never match a claim).
 */
export async function loadShootDay(
	db: D1Database,
	rota: string,
	now: Date
): Promise<ShootDayData | null> {
	if (!rota) return null;
	try {
		const clock = churchClock(now);
		const { results } = await db
			.prepare(
				`SELECT s.id, s.title, s.date, s.start, s.end_time, s.place, s.brief, s.situations,
				        s.upload_by, c.job, c.uploaded_at
				 FROM shoots s JOIN shoot_claims c ON c.shoot_id = s.id
				 WHERE c.person = ? AND c.archived_at IS NULL AND s.status != 'archived'
				   AND s.date IN (?, ?)`
			)
			.bind(rota, clock.date, addDays(clock.date, 1))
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
		const [crew, ticks] = await Promise.all([
			db
				.prepare(
					`SELECT person, job FROM shoot_claims
					 WHERE shoot_id = ? AND archived_at IS NULL ORDER BY claimed_at`
				)
				.bind(picked.row.id)
				.all<{ person: string; job: 'photo' | 'video' }>(),
			ticksForShoots(db, [picked.row.id])
		]);
		return {
			...picked.row,
			state: picked.state,
			arriveBy: arriveByOf(picked.row.start),
			crew: crew.results
				.filter((c) => c.person !== rota)
				.map((c) => ({ name: first(c.person), job: c.job })),
			ticks: tickView(ticks.get(picked.row.id), rota),
			at: hhmm(clock.minutes),
			today: clock.date
		};
	} catch {
		return null;
	}
}
