// What Sunday mode reads (docs/TEAMS-PLAN.md "Sunday mode"): which phase the home is in and the
// plain `SundayData` its blocks need. Existing reads only (the rota mirror, the order of
// worship, shoots, the social desk, thanks, recaps, arrivals); nothing here writes. First names
// and counts only: a volunteer never gets another person's contact details or away dates, and
// the coordinator's arrivals are counts (names stay in /admin). Every read is its own try:
// Sunday mode draws with whatever it could read, never fails the home.
import { can, type AnyRole } from '#lib/capabilities.js';
import { homePhase, servicesOn, type HomeDays, type HomePhase } from '#lib/service-day.js';
import { churchClock, inWords, serviceMinutes, serviceStatus } from '#lib/service-status.js';
import { shotListFor, stateWords, weekOf } from '#lib/social.js';
import type { SundayData, SundayJob, SundayService } from '#lib/home/sunday/types.js';
import { addDays, getMeta, servicesInRange } from './db.js';
import { arrivalBoard } from './arrivals.js';
import { orderArrived } from './my-dashboard.js';
import { listShoots } from './shoots.js';
import { listWeek } from './social.js';
import { listClips } from './social-clips.js';
import { myRecaps } from './recap.js';
import { sundayShelved } from '#lib/sunday-shelf.js';
import { thanksFor } from './thanks.js';
import type { MySundaysData, ThisSundayData } from './team-sundays.js';
import { loadThisSunday } from './team-sundays.js';

async function safe<T>(fallback: T, run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} catch {
		return fallback;
	}
}

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/**
 * The days around `now` as `homePhase` wants them: today's services as this person lives them
 * (their own, else all), and whether tomorrow is a service day. Never throws.
 */
export async function homeDays(db: D1Database, rota: string, now: Date): Promise<HomeDays> {
	try {
		const today = churchClock(now).date;
		const tomorrow = addDays(today, 1);
		const [meta, rows] = await Promise.all([getMeta(db), servicesInRange(db, today, tomorrow)]);
		const setup = meta?.setup ?? null;
		if (!rows.some((r) => r.date.slice(0, 10) === today))
			return { today: null, tomorrow: rows.some((r) => r.date.slice(0, 10) === tomorrow) };
		const own = rota ? servicesOn(rows, setup, today, rota) : [];
		return { today: own.length ? own : servicesOn(rows, setup, today), tomorrow: false };
	} catch {
		return { today: null, tomorrow: false };
	}
}

/** The phase for this person at `now`. A live run counts as `during`. */
export async function homePhaseFor(
	db: D1Database,
	rota: string,
	now: Date,
	run: { state: string } | null
): Promise<HomePhase> {
	return homePhase(now, await homeDays(db, rota, now), run);
}

export interface SundayCtx {
	rota: string;
	roles: readonly AnyRole[];
	/** The phase (never 'none': the caller skips Sunday mode on an ordinary day). */
	phase: Exclude<HomePhase, 'none'>;
	now: Date;
	/** The church's today. */
	today: string;
	/** The page's own reads, so nothing loads twice. */
	sundays: Pick<MySundaysData, 'next' | 'ready' | 'servedToday'>;
	team: ThisSundayData;
	run: { service: string } | null;
	/** `arrivalsOn(env)`. */
	arrivals: boolean;
}

const byTime = (a: SundayJob, b: SundayJob) =>
	(a.time ? serviceMinutes(a.time) : 9999) - (b.time ? serviceMinutes(b.time) : 9999);

export async function loadSundayData(db: D1Database, c: SundayCtx): Promise<SundayData> {
	const { rota, roles, phase, now, today } = c;
	const date = phase === 'eve' ? addDays(today, 1) : today;

	// The viewer's own jobs that day (the page's `next` when it is that day), earliest first.
	const next = c.sundays.next && c.sundays.next.date.slice(0, 10) === date ? c.sundays.next : null;
	const jobs: SundayJob[] = (next?.jobs ?? [])
		.map((j) => ({
			role: j.role,
			tone: j.tone,
			service: j.service === 'Both services' ? 'Both services' : j.service,
			time: j.time,
			arrive: j.arrive,
			room: j.room
		}))
		.sort(byTime);

	// The day's team, from the page's own read when it is the same day.
	const team =
		c.team.date === date
			? c.team
			: phase === 'after'
				? null
				: await safe<ThisSundayData | null>(null, () => loadThisSunday(db, rota, date));
	const services: SundayService[] = (team?.date === date ? team.rows : [])
		.flatMap((r) => r.groups)
		.map((g) => ({
			name: g.title,
			time: g.time,
			room: g.room,
			people: g.members
				.filter((m) => !m.needed && m.name)
				.map((m) => ({ name: first(m.name), role: m.role, tone: m.tone, you: m.you })),
			open: g.members.filter((m) => m.needed).length,
			confirmed: g.members.filter((m) => !m.needed && m.confirmed).length
		}));

	const creativeJob = jobs.some((j) => j.tone === 'photo' || j.tone === 'video');
	const coordinator = can(roles, 'rota.read');
	const wantDesk = can(roles, 'social.read');

	const [orderIn, shoots, desk, clips, thanks, recap, arrivals] = await Promise.all([
		safe(false, () => orderArrived(db, date)),
		// The shoot board's shoot for the day: one the viewer is on, else (a Creative job) any.
		creativeJob || can(roles, 'shoots.read')
			? safe<SundayData['shoot']>(null, async () => {
					const todays = (await listShoots(db)).filter((s) => s.date === date);
					const pick =
						todays.find((s) => s.claims.some((x) => x.person === rota)) ??
						(creativeJob ? todays[0] : undefined);
					return pick
						? { id: pick.id, title: pick.title, start: pick.start, place: pick.place }
						: null;
				})
			: Promise.resolve(null),
		wantDesk && phase === 'arrive'
			? safe<SundayData['desk']>([], async () =>
					(await listWeek(db, weekOf(date)))
						.filter((p) => p.day === date)
						.map((p) => ({ id: p.id, title: p.title, state: stateWords(p.state) }))
				)
			: Promise.resolve([]),
		wantDesk && phase === 'arrive'
			? safe(0, async () => (await listClips(db, weekOf(date))).filter((k) => !k.post).length)
			: Promise.resolve(0),
		phase === 'after' && can(roles, 'thanks.receive') && rota
			? safe(0, async () => (await thanksFor(db, rota)).filter((t) => !t.seenAt).length)
			: Promise.resolve(0),
		phase === 'after' && !sundayShelved('recap') && can(roles, 'recap.own') && rota
			? safe<string | null>(null, async () => {
					const mine = (await myRecaps(db, rota, 1))[0];
					return mine && mine.row.date === date ? mine.row.date : null;
				})
			: Promise.resolve(null),
		c.arrivals && coordinator && phase !== 'eve'
			? safe<SundayData['arrivals']>(null, async () => {
					const b = await arrivalBoard(db, date);
					return b ? { here: b.checkedIn, expected: b.expected } : null;
				})
			: Promise.resolve(null)
	]);

	// The stream lamp comes from service-status.ts alone (never set "live" from anything else).
	const status = serviceStatus(now, {
		isoDate: date,
		services: services.flatMap((s) => (s.time ? [{ name: s.name, time: s.time }] : []))
	});
	const stream: SundayData['stream'] =
		date !== today
			? null
			: status.state === 'live'
				? { state: 'live', label: 'On air now' }
				: status.state === 'next' && status.service
					? { state: 'next', label: `Starts in ${inWords(status.minutes)}` }
					: null;

	const tones = new Set(jobs.map((j) => j.tone));
	return {
		date,
		jobs,
		services,
		confirmed: !!next?.confirmed,
		checklist:
			jobs.length && c.sundays.ready && c.sundays.ready.checklistSteps > 0
				? { steps: c.sundays.ready.checklistSteps, done: c.sundays.ready.checklistDone }
				: null,
		orderIn,
		stream,
		run: c.run,
		arrivals,
		shoot: shoots,
		shots: creativeJob && !shoots ? shotListFor(tones.has('photo') ? 'photo-dump' : 'event') : [],
		desk,
		clips,
		thanks,
		recap,
		served: c.sundays.servedToday
	};
}
