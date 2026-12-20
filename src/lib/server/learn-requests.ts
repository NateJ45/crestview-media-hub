// "Learn a job on a Sunday" (docs/REFERENCE.md "Asking to learn a job"). A person picks a job they
// are not Trained on and an upcoming Sunday that has no learner; a leader of that job's team
// approves it (setLearning, expected '', so a learner added meanwhile is never overwritten) or says
// not this time. The rota has one learner seat a date, so the job itself lives only here
// (learn_requests, migration 0224). Nobody is emailed by any of this.
import { isDesk } from '#lib/team-pick.js';
import { catalog, jobName } from '#lib/catalog.js';
import { onTeamRota, jobTeam } from '#lib/rota-teams.js';
import { slotsHeld } from '#lib/slots.js';
import { isLeaderTeam, type LeaderTeam } from '#lib/capabilities.js';
import { longDate } from '#lib/team.js';
import { addDays, audit, getService, listPeople, listTraining, servicesInRange } from './db.js';
import { callAction } from './sheet.js';
import { trainingRow } from './training-paths.js';
import { refusalWords, type Deps } from './team-actions.js';

export const LEARN_WEEKS = 8;

export type LearnStatus = 'open' | 'approved' | 'declined' | 'withdrawn';

export interface LearnAsk {
	id: string;
	serviceId: string;
	date: string;
	job: string;
	jobName: string;
	person: string;
	createdAt: string;
	status: LearnStatus;
}

export interface LearnOptions {
	jobs: { key: string; name: string }[];
	/** Upcoming Sundays with the learner seat free, on which this person is free. */
	sundays: { id: string; date: string }[];
	/** Their own asks for dates still ahead, soonest first (taken-back ones left out). */
	mine: LearnAsk[];
}

export type LearnOutcome = { ok: true; message: string } | { ok: false; message: string };

interface Row {
	id: string;
	service_id: string;
	job: string;
	person: string;
	created_at: string;
	status: string;
}

const toAsk = (r: Row): LearnAsk => ({
	id: r.id,
	serviceId: r.service_id,
	date: r.service_id.slice(0, 10),
	job: r.job,
	jobName: jobName(r.job),
	person: r.person,
	createdAt: r.created_at,
	status: r.status as LearnStatus
});

/**
 * What this person can ask for, or null when they are on neither rota (the learner seat only
 * takes someone on the AV or Creative rota).
 */
export async function learnOptions(
	db: D1Database,
	rota: string,
	today: string
): Promise<LearnOptions | null> {
	if (!rota) return null;
	const [services, people, training, { results }] = await Promise.all([
		servicesInRange(db, today, addDays(today, LEARN_WEEKS * 7 - 1)),
		listPeople(db),
		listTraining(db),
		db
			.prepare(
				`SELECT * FROM learn_requests WHERE person = ? AND status != 'withdrawn' AND service_id >= ?
				 ORDER BY service_id, created_at`
			)
			.bind(rota, today)
			.all<Row>()
	]);
	const me = people.find((p) => p.rota === rota);
	if (!me || !(onTeamRota(me, 'av') || onTeamRota(me, 'creative'))) return null;
	const row = trainingRow(training, me) as Record<string, unknown> | undefined;
	const trained = (job: string) =>
		String(row?.[job] ?? '')
			.trim()
			.toLowerCase() === 'trained';
	const mine = results.map(toAsk);
	const asked = new Set(mine.filter((a) => a.status === 'open').map((a) => a.serviceId));
	return {
		jobs: catalog()
			// Only a job with a desk to answer the ask: a team added in the hub has none yet.
			.jobs.filter((j) => !j.retired && isLeaderTeam(j.team) && !trained(j.key))
			.map((j) => ({ key: j.key, name: j.name })),
		sundays: services
			.filter(
				(s) =>
					!s.special &&
					s.learning === '' &&
					!s.away.includes(rota) &&
					!slotsHeld(s.slots, rota).length &&
					!asked.has(s.id)
			)
			.map((s) => ({ id: s.id, date: s.date })),
		mine
	};
}

export async function askToLearn(
	db: D1Database,
	rota: string,
	input: { serviceId: string; job: string },
	today: string,
	now = new Date().toISOString()
): Promise<LearnOutcome> {
	const options = await learnOptions(db, rota, today);
	if (!options) return { ok: false, message: 'Only people on a rota can ask for this.' };
	if (!options.jobs.some((j) => j.key === input.job))
		return { ok: false, message: 'Pick a job you are not already trained on.' };
	if (!options.sundays.some((s) => s.id === input.serviceId))
		return { ok: false, message: 'That Sunday is not free to ask for any more.' };
	const id = crypto.randomUUID();
	try {
		await db
			.prepare(
				`INSERT INTO learn_requests (id, service_id, job, person, created_at) VALUES (?, ?, ?, ?, ?)`
			)
			.bind(id, input.serviceId, input.job, rota, now)
			.run();
	} catch (e) {
		// A double tap: the unique index lets only the first in.
		const again = await db
			.prepare(
				`SELECT id FROM learn_requests WHERE person = ? AND service_id = ? AND status = 'open'`
			)
			.bind(rota, input.serviceId)
			.first();
		if (!again) throw e;
		return { ok: true, message: 'You have already asked.' };
	}
	await audit(db, rota, 'askLearn', { id, serviceId: input.serviceId, job: input.job });
	return { ok: true, message: 'Asked. A leader will answer.' };
}

/** Close an open ask; false when it was already closed. */
async function close(db: D1Database, id: string, status: LearnStatus, by: string, now: string) {
	const r = await db
		.prepare(
			`UPDATE learn_requests SET status = ?, decided_at = ?, decided_by = ?
			 WHERE id = ? AND status = 'open'`
		)
		.bind(status, now, by, id)
		.run();
	return (r.meta?.changes ?? 0) > 0;
}

const get = async (db: D1Database, id: string) => {
	const r = await db.prepare(`SELECT * FROM learn_requests WHERE id = ?`).bind(id).first<Row>();
	return r ? toAsk(r) : null;
};

const GONE = 'That ask is not there any more.';
const CLOSED = 'That ask has already been answered or taken back.';

/** "Take back" your own open ask. */
export async function withdrawLearn(
	db: D1Database,
	rota: string,
	id: string,
	now = new Date().toISOString()
): Promise<LearnOutcome> {
	const a = await get(db, id);
	if (!a || a.person !== rota) return { ok: false, message: GONE };
	if (!(await close(db, id, 'withdrawn', rota, now))) return { ok: false, message: CLOSED };
	await audit(db, rota, 'withdrawLearn', { id });
	return { ok: true, message: 'Taken back.' };
}

export interface AdminLearn extends LearnAsk {
	/** Who is down as learning that date now ('' = nobody). */
	learner: string;
}

/** Open asks for dates from today, soonest first. The queue cuts them to a desk's jobs. */
export async function learnForAdmin(db: D1Database, today: string): Promise<AdminLearn[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM learn_requests WHERE status = 'open' AND service_id >= ?
			 ORDER BY service_id, created_at LIMIT 100`
		)
		.bind(today)
		.all<Row>();
	if (!results.length) return [];
	const services = await servicesInRange(db, today, addDays(today, 366));
	const byId = new Map(services.map((s) => [s.id, s]));
	return results.flatMap((r) => {
		const s = byId.get(r.service_id);
		return s ? [{ ...toAsk(r), learner: s.learning }] : [];
	});
}

/** The team whose leaders answer this ask (null when there is no such ask). */
export async function learnTeam(db: D1Database, id: string): Promise<LeaderTeam | null> {
	const a = await get(db, id);
	const team = a && jobTeam(a.job);
	return isDesk(team) ? team : null;
}

export type ApproveOutcome =
	{ ok: true; message: string } | { ok: false; status: number; message: string };

/**
 * "Approve": the person goes in that date's learner seat. The caller has checked `by` leads the
 * job's team. Anything that stops the write leaves the ask open, except a date gone by.
 */
export async function approveLearn(
	d: Deps,
	by: string,
	id: string,
	today: string,
	now = new Date().toISOString()
): Promise<ApproveOutcome> {
	const no = (message: string, status = 409) => ({ ok: false as const, status, message });
	const a = await get(d.db, id);
	if (!a) return no(GONE, 404);
	if (a.status !== 'open') return no(CLOSED);
	const s = await getService(d.db, a.serviceId);
	if (!s || s.date < today) return no('That service is no longer ahead.');
	const day = longDate(s.date);
	const taken = (who: string) =>
		no(`${who} is already learning on ${day}, so this ask stays open.`);
	if (s.learning !== a.person) {
		if (s.learning) return taken(s.learning);
		if (s.away.includes(a.person)) return no(`${a.person} is away on ${day} now.`);
		if (slotsHeld(s.slots, a.person).length) return no(`${a.person} has a job on ${day} now.`);
		const res = await callAction(d.sheet, {
			action: 'setLearning',
			by,
			id: a.serviceId,
			value: a.person,
			expected: ''
		});
		if (!res.ok) {
			if (res.reason !== 'stale') return no(refusalWords(res));
			if (res.current !== a.person) return taken(String(res.current || 'Someone'));
		}
	}
	await close(d.db, id, 'approved', by, now);
	await audit(d.db, by, 'approveLearn', { id, serviceId: a.serviceId, job: a.job });
	try {
		await d.refresh?.();
	} catch (e) {
		console.error('[learn] refresh failed', (e as Error).message);
	}
	return { ok: true, message: `${a.person} is down to learn ${a.jobName} on ${day}.` };
}

/** "Not this time". Nothing changes on the rota and nobody is emailed. */
export async function declineLearn(
	db: D1Database,
	by: string,
	id: string,
	now = new Date().toISOString()
): Promise<LearnOutcome> {
	if (!(await close(db, id, 'declined', by, now))) return { ok: false, message: CLOSED };
	await audit(db, by, 'declineLearn', { id });
	return { ok: true, message: 'Answered: not this time. Their Academy page says so.' };
}
