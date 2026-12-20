// Live Sunday mode: the state machine (docs/REFERENCE.md "Live Sunday mode", migration 0050). D1 is the
// truth; the realtime sidecar only says "something changed". Every change is one guarded batch,
// so a double tap, a retry or a second coordinator cannot skip an item. The person is always the
// caller's `locals.rota`; routes check `live.call` / `live.follow` before calling in here.
// App-owned tables only: nothing here touches the rota, confirmations, training or the Sheet.
import { LIVE_MINUTES, serviceMinutes } from '#lib/service-status.js';
import { PACK_MINUTES, churchSecondsOfDay } from '#lib/console.js';
import {
	CALLER_AWAY_MS,
	REPORT_MAX,
	RESUME_WINDOW_MS,
	runItems,
	type EndReason
} from '#lib/live-run.js';
import type { ServiceOrder } from '#lib/content/order.js';
import { SPECIAL_SERVICE } from '#lib/catalog.js';
import { runWords } from '#lib/run-name.js';
import type { ServiceName } from '#lib/team.js';
import { editorKey } from '#lib/service-order-edit.js';
import { audit, todayIso } from './db.js';
import { liveLine } from './chat-lines.js';

export interface Takeover {
	at: string;
	from: string;
	to: string;
}

export interface Run {
	id: string;
	date: string;
	/** A service's id, or `special` (`serviceId` says which). */
	service: ServiceName;
	serviceId: string;
	/** A special service's own name, kept as it was when the run started; '' = the service's. */
	name: string;
	state: 'live' | 'ended';
	order: ServiceOrder;
	current: number;
	standby: number | null;
	rev: number;
	startedBy: string;
	startedAt: string;
	caller: string;
	callerSeenAt: string;
	endsAt: string;
	endedAt: string | null;
	endedBy: string | null;
	endReason: EndReason | null;
	takeovers: Takeover[];
	report: ShowReport | null;
}

export interface ShowReport {
	good: string;
	bad: string;
	fix: string;
	by: string;
	at: string;
}

export interface Visit {
	seq: number;
	item: number;
	startedAt: string;
	leftAt: string | null;
}

interface RunRow {
	id: string;
	date: string;
	service: string;
	service_id: string;
	state: string;
	order_json: string;
	current: number;
	standby: number | null;
	rev: number;
	started_by: string;
	started_at: string;
	caller: string;
	caller_seen_at: string;
	ends_at: string;
	ended_at: string | null;
	ended_by: string | null;
	end_reason: string | null;
	takeovers: string;
	report_good: string;
	report_bad: string;
	report_fix: string;
	report_by: string | null;
	report_at: string | null;
	title: string;
}

const toRun = (r: RunRow): Run => ({
	id: r.id,
	date: r.date,
	service: r.service as ServiceName,
	serviceId: r.service_id,
	name: r.title,
	state: r.state as Run['state'],
	order: JSON.parse(r.order_json) as ServiceOrder,
	current: r.current,
	standby: r.standby,
	rev: r.rev,
	startedBy: r.started_by,
	startedAt: r.started_at,
	caller: r.caller,
	callerSeenAt: r.caller_seen_at,
	endsAt: r.ends_at,
	endedAt: r.ended_at,
	endedBy: r.ended_by,
	endReason: r.end_reason as EndReason | null,
	takeovers: JSON.parse(r.takeovers) as Takeover[],
	report: r.report_at
		? {
				good: r.report_good,
				bad: r.report_bad,
				fix: r.report_fix,
				by: r.report_by ?? '',
				at: r.report_at
			}
		: null
});

export type LiveResult =
	| { ok: true; run: Run }
	| { ok: false; reason: 'gone' | 'moved' | 'not-caller' | 'busy' | 'invalid'; message: string };

const no = (reason: Exclude<LiveResult, { ok: true }>['reason'], message: string): LiveResult => ({
	ok: false,
	reason,
	message
});

const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const MESSAGES = {
	gone: 'That run has finished.',
	moved: 'It had already moved. This screen has caught up.',
	notCaller: 'Someone else is calling this service now.'
};

/**
 * When a forgotten run ends itself: the service's pack-down time on its day, and never sooner
 * than a whole service and pack down after Start (a late start still gets its run).
 */
export function endsAt(startedAt: Date, date: string, time: string | null): string {
	const span = (LIVE_MINUTES + PACK_MINUTES) * 60_000;
	let at = startedAt.getTime() + span;
	const c = churchSecondsOfDay(startedAt);
	if (time && c.date === date) {
		const left = (serviceMinutes(time) + LIVE_MINUTES + PACK_MINUTES) * 60 - c.seconds;
		at = Math.max(at, startedAt.getTime() + left * 1000);
	}
	return new Date(at).toISOString();
}

async function rowById(db: D1Database, id: string): Promise<Run | null> {
	const r = await db.prepare(`SELECT * FROM live_runs WHERE id = ?`).bind(id).first<RunRow>();
	return r ? toRun(r) : null;
}

/** Ends any live run whose pack-down time has passed. Called by every read. */
export async function endStale(db: D1Database, now = new Date()): Promise<boolean> {
	const iso = now.toISOString();
	const stale = await db
		.prepare(`SELECT id FROM live_runs WHERE state = 'live' AND ends_at <= ?`)
		.bind(iso)
		.first<{ id: string }>();
	if (!stale) return false;
	await db.batch([
		db
			.prepare(
				`UPDATE live_runs SET state = 'ended', ended_at = ends_at, ended_by = '',
				 end_reason = 'stale', standby = NULL, rev = rev + 1
				 WHERE id = ? AND state = 'live'`
			)
			.bind(stale.id),
		db
			.prepare(
				`UPDATE live_visits SET left_at = (SELECT ended_at FROM live_runs WHERE id = ?1)
				 WHERE run_id = ?1 AND left_at IS NULL`
			)
			.bind(stale.id)
	]);
	await audit(db, 'hub', 'live.end', { run: stale.id, reason: 'stale' });
	return true;
}

export async function getRun(db: D1Database, id: string, now = new Date()): Promise<Run | null> {
	await endStale(db, now);
	return rowById(db, id);
}

/** The run that matters right now: the live one, else the last one started today. */
export async function currentRun(db: D1Database, now = new Date()): Promise<Run | null> {
	const read = () =>
		db
			.prepare(
				`SELECT * FROM live_runs WHERE state = 'live' OR date = ?
				 ORDER BY state = 'live' DESC, started_at DESC LIMIT 1`
			)
			.bind(todayIso(now))
			.first<RunRow>();
	// One read on every team page: there is only ever one live run, and the read puts it first, so
	// a stale one is seen here. Only then is it ended and the read made again, so the answer never
	// shows it live.
	const first = await read();
	const stale = first?.state === 'live' && first.ends_at <= now.toISOString();
	const r = stale && (await endStale(db, now)) ? await read() : first;
	return r ? toRun(r) : null;
}

/** Every run on a day, oldest first. */
export async function runsOn(db: D1Database, date: string, now = new Date()): Promise<Run[]> {
	await endStale(db, now);
	const { results } = await db
		.prepare(`SELECT * FROM live_runs WHERE date = ? ORDER BY started_at`)
		.bind(date)
		.all<RunRow>();
	return results.map(toRun);
}

export async function listRuns(db: D1Database, limit = 30, now = new Date()): Promise<Run[]> {
	await endStale(db, now);
	const { results } = await db
		.prepare(`SELECT * FROM live_runs ORDER BY started_at DESC LIMIT ?`)
		.bind(limit)
		.all<RunRow>();
	return results.map(toRun);
}

export async function visitsOf(db: D1Database, runId: string): Promise<Visit[]> {
	const { results } = await db
		.prepare(`SELECT seq, item, started_at, left_at FROM live_visits WHERE run_id = ? ORDER BY seq`)
		.bind(runId)
		.all<{ seq: number; item: number; started_at: string; left_at: string | null }>();
	return results.map((v) => ({
		seq: v.seq,
		item: v.item,
		startedAt: v.started_at,
		leftAt: v.left_at
	}));
}

export const callerAway = (run: Run, now = new Date()): boolean =>
	run.state === 'live' && now.getTime() - Date.parse(run.callerSeenAt) > CALLER_AWAY_MS;

export async function startRun(
	db: D1Database,
	caller: string,
	input: {
		date: string;
		service: ServiceName;
		serviceId: string;
		/** A special service's own name; leave it out for the others. */
		name?: string;
		order: ServiceOrder;
		time: string | null;
	},
	now = new Date()
): Promise<LiveResult> {
	if (!caller) return no('invalid', 'Sign in again to call a service.');
	if (input.date !== todayIso(now))
		return no('invalid', 'A service can only be called on its own day.');
	if (!runItems(input.order).length) return no('invalid', 'There is no order to call.');
	await endStale(db, now);
	const id = crypto.randomUUID();
	const iso = now.toISOString();
	const done = await db.batch([
		db
			.prepare(
				`INSERT INTO live_runs (id, date, service, service_id, state, order_json, current,
				 started_by, started_at, caller, caller_seen_at, ends_at, title)
				 SELECT ?1, ?2, ?3, ?4, 'live', ?5, 0, ?6, ?7, ?6, ?7, ?8, ?9
				 WHERE NOT EXISTS (SELECT 1 FROM live_runs WHERE state = 'live')`
			)
			.bind(
				id,
				input.date,
				input.service,
				input.serviceId,
				JSON.stringify(input.order),
				caller,
				iso,
				endsAt(now, input.date, input.time),
				input.name ?? ''
			),
		db
			.prepare(
				`INSERT INTO live_visits (run_id, seq, item, started_at)
				 SELECT ?1, 1, 0, ?2 WHERE EXISTS (SELECT 1 FROM live_runs WHERE id = ?1)`
			)
			.bind(id, iso)
	]);
	if (!done[0].meta.changes) {
		const live = await currentRun(db, now);
		return no(
			'busy',
			live
				? `${upperFirst(runWords(live))} is being called. End it first.`
				: 'Another service is being called.'
		);
	}
	await audit(db, caller, 'live.start', {
		run: id,
		date: input.date,
		service: input.service,
		...(input.name ? { serviceId: input.serviceId } : {})
	});
	await liveLine(db, { id, date: input.date, service: input.service, what: 'start' }, now);
	return { ok: true, run: (await rowById(db, id))! };
}

/** The checks every caller action shares. */
async function forCaller(
	db: D1Database,
	caller: string,
	runId: string,
	from: number,
	now: Date
): Promise<{ run: Run; count: number } | Exclude<LiveResult, { ok: true }>> {
	const run = await getRun(db, runId, now);
	const fail = (reason: 'gone' | 'moved' | 'not-caller', message: string) =>
		({ ok: false, reason, message }) as const;
	if (!run || run.state !== 'live') return fail('gone', MESSAGES.gone);
	if (run.caller !== caller) return fail('not-caller', MESSAGES.notCaller);
	if (run.current !== from) return fail('moved', MESSAGES.moved);
	return { run, count: runItems(run.order).length };
}

const inRange = (n: number | null, count: number) =>
	n === null || (Number.isInteger(n) && n >= 0 && n <= count);

/** Puts an item (or the end, `count`) on standby, or clears it with null. */
export async function setStandby(
	db: D1Database,
	caller: string,
	runId: string,
	from: number,
	target: number | null,
	now = new Date()
): Promise<LiveResult> {
	const c = await forCaller(db, caller, runId, from, now);
	if ('ok' in c) return c;
	if (!inRange(target, c.count) || target === from) return no('invalid', 'Pick another item.');
	const r = await db
		.prepare(
			`UPDATE live_runs SET standby = ?4, rev = rev + 1, caller_seen_at = ?5
			 WHERE id = ?1 AND state = 'live' AND caller = ?2 AND current = ?3`
		)
		.bind(runId, caller, from, target, now.toISOString())
		.run();
	if (!r.meta.changes) return no('moved', MESSAGES.moved);
	return { ok: true, run: (await rowById(db, runId))! };
}

/**
 * Go: from the item the screen believes is on (`from`) to `to`. Idempotent: a second tap or a
 * retry still says `from` and finds the run already moved. `to` one past the last item ends it.
 */
export async function go(
	db: D1Database,
	caller: string,
	runId: string,
	from: number,
	to: number,
	now = new Date()
): Promise<LiveResult> {
	const c = await forCaller(db, caller, runId, from, now);
	if ('ok' in c) return c;
	if (!inRange(to, c.count) || to === from) return no('invalid', 'Pick another item.');
	if (to === c.count) return finish(db, runId, caller, 'last', now, { caller, from });
	const iso = now.toISOString();
	const token = crypto.randomUUID();
	const mine = `EXISTS (SELECT 1 FROM live_runs WHERE id = ?1 AND move_token = ?2)`;
	const done = await db.batch([
		db
			.prepare(
				`UPDATE live_runs SET current = ?4, standby = NULL, rev = rev + 1, move_token = ?5,
				 caller_seen_at = ?6 WHERE id = ?1 AND state = 'live' AND caller = ?2 AND current = ?3`
			)
			.bind(runId, caller, from, to, token, iso),
		db
			.prepare(
				`UPDATE live_visits SET left_at = ?3 WHERE run_id = ?1 AND left_at IS NULL AND ${mine}`
			)
			.bind(runId, token, iso),
		db
			.prepare(
				`INSERT INTO live_visits (run_id, seq, item, started_at)
				 SELECT ?1, COALESCE((SELECT MAX(seq) FROM live_visits WHERE run_id = ?1), 0) + 1, ?3, ?4
				 WHERE ${mine}`
			)
			.bind(runId, token, to, iso)
	]);
	if (!done[0].meta.changes) return no('moved', MESSAGES.moved);
	return { ok: true, run: (await rowById(db, runId))! };
}

/** One item back. */
export async function back(
	db: D1Database,
	caller: string,
	runId: string,
	from: number,
	now = new Date()
): Promise<LiveResult> {
	if (from <= 0) return no('invalid', 'This is the first item.');
	return go(db, caller, runId, from, from - 1, now);
}

async function finish(
	db: D1Database,
	runId: string,
	by: string,
	reason: EndReason,
	now: Date,
	guard?: { caller: string; from: number }
): Promise<LiveResult> {
	const iso = now.toISOString();
	const token = crypto.randomUUID();
	const done = await db.batch([
		db
			.prepare(
				`UPDATE live_runs SET state = 'ended', standby = NULL, ended_at = ?2, ended_by = ?3,
				 end_reason = ?4, rev = rev + 1, move_token = ?5
				 WHERE id = ?1 AND state = 'live' AND (?6 IS NULL OR (caller = ?6 AND current = ?7))`
			)
			.bind(runId, iso, by, reason, token, guard?.caller ?? null, guard?.from ?? null),
		db
			.prepare(
				`UPDATE live_visits SET left_at = ?3 WHERE run_id = ?1 AND left_at IS NULL
				 AND EXISTS (SELECT 1 FROM live_runs WHERE id = ?1 AND move_token = ?2)`
			)
			.bind(runId, token, iso),
		db
			.prepare(
				`UPDATE live_flags SET cleared_at = ?3, cleared_by = '' WHERE run_id = ?1
				 AND cleared_at IS NULL
				 AND EXISTS (SELECT 1 FROM live_runs WHERE id = ?1 AND move_token = ?2)`
			)
			.bind(runId, token, iso)
	]);
	if (!done[0].meta.changes)
		return no(guard ? 'moved' : 'gone', guard ? MESSAGES.moved : MESSAGES.gone);
	await audit(db, by, 'live.end', { run: runId, reason });
	const ended = (await rowById(db, runId))!;
	await liveLine(db, { id: runId, date: ended.date, service: ended.service, what: 'end' }, now);
	return { ok: true, run: ended };
}

/** Ends the run. Any coordinator may, calling or not. */
export async function endRun(
	db: D1Database,
	by: string,
	runId: string,
	now = new Date()
): Promise<LiveResult> {
	await endStale(db, now);
	return finish(db, runId, by, 'ended', now);
}

/** How long after End a coordinator can take it back (a mis-tap, or the last Go pressed early). */
export const RESUME_MS = RESUME_WINDOW_MS;

/**
 * Takes an End back: the run goes live again on the item it was on, with the person who took it
 * back calling. Only a run ended by hand or by the last Go, only within two minutes, and only
 * while nothing else is live. Flags cleared by the End stay cleared.
 */
export async function resumeRun(
	db: D1Database,
	by: string,
	runId: string,
	now = new Date()
): Promise<LiveResult> {
	await endStale(db, now);
	const run = await rowById(db, runId);
	if (!run || run.state !== 'ended' || !run.endedAt || run.endReason === 'stale')
		return no('gone', 'That service is not ended.');
	if (now.getTime() - Date.parse(run.endedAt) > RESUME_MS)
		return no('invalid', 'It is too late to take that back. Call the service again.');
	const iso = now.toISOString();
	const token = crypto.randomUUID();
	const done = await db.batch([
		db
			.prepare(
				`UPDATE live_runs SET state = 'live', ended_at = NULL, ended_by = NULL, end_reason = NULL,
				 standby = NULL, caller = ?3, caller_seen_at = ?4, rev = rev + 1, move_token = ?5
				 WHERE id = ?1 AND state = 'ended' AND ended_at = ?2
				 AND NOT EXISTS (SELECT 1 FROM live_runs WHERE state = 'live')`
			)
			.bind(runId, run.endedAt, by, iso, token),
		db
			.prepare(
				`UPDATE live_visits SET left_at = NULL WHERE run_id = ?1 AND left_at = ?3
				 AND seq = (SELECT MAX(seq) FROM live_visits WHERE run_id = ?1)
				 AND EXISTS (SELECT 1 FROM live_runs WHERE id = ?1 AND move_token = ?2)`
			)
			.bind(runId, token, run.endedAt)
	]);
	if (!done[0].meta.changes) return no('busy', 'Another service is being called.');
	await audit(db, by, 'live.resume', { run: runId });
	return { ok: true, run: (await rowById(db, runId))! };
}

/**
 * Takes the call over. `expected` is the caller the screen showed when the person confirmed, so
 * two takeovers cannot cross. Recorded on the run and in the audit log.
 */
export async function takeOver(
	db: D1Database,
	by: string,
	runId: string,
	expected: string,
	now = new Date()
): Promise<LiveResult> {
	const run = await getRun(db, runId, now);
	if (!run || run.state !== 'live') return no('gone', MESSAGES.gone);
	if (run.caller === by) return { ok: true, run };
	// Screens only know first names.
	if (run.caller.split(/\s+/)[0] !== expected.split(/\s+/)[0])
		return no('moved', 'The call changed hands while you were deciding.');
	const iso = now.toISOString();
	const takeovers = [...run.takeovers, { at: iso, from: run.caller, to: by }];
	const r = await db
		.prepare(
			`UPDATE live_runs SET caller = ?3, caller_seen_at = ?4, standby = NULL, takeovers = ?5,
			 rev = rev + 1 WHERE id = ?1 AND state = 'live' AND caller = ?2`
		)
		.bind(runId, run.caller, by, iso, JSON.stringify(takeovers))
		.run();
	if (!r.meta.changes) return no('moved', 'The call changed hands while you were deciding.');
	await audit(db, by, 'live.takeover', { run: runId, from: run.caller });
	return { ok: true, run: (await rowById(db, runId))! };
}

/** A follower's screen counts as "following" for this long after it last asked for the state. */
export const FOLLOWING_MS = 30_000;
/** Seen-at is written at most this often per person, so a poll is not a write every time. */
const PRESENCE_WRITE_MS = 5_000;

/** Notes that this person has a screen open on the run (only for people with a job on it). */
export async function touchPresence(
	db: D1Database,
	runId: string,
	person: string,
	now = new Date()
): Promise<void> {
	if (!person) return;
	await db
		.prepare(
			`INSERT INTO live_presence (run_id, person, seen_at) VALUES (?1, ?2, ?3)
			 ON CONFLICT (run_id, person) DO UPDATE SET seen_at = excluded.seen_at
			 WHERE live_presence.seen_at <= ?4`
		)
		.bind(
			runId,
			person,
			now.toISOString(),
			new Date(now.getTime() - PRESENCE_WRITE_MS).toISOString()
		)
		.run();
}

/** People whose screen asked for the state within the last half minute. */
export async function followingNow(
	db: D1Database,
	runId: string,
	now = new Date()
): Promise<Set<string>> {
	const { results } = await db
		.prepare(`SELECT person FROM live_presence WHERE run_id = ? AND seen_at >= ?`)
		.bind(runId, new Date(now.getTime() - FOLLOWING_MS).toISOString())
		.all<{ person: string }>();
	return new Set(results.map((r) => r.person));
}

/** The caller's screen saying it is still there. Returns whether followers had lost it. */
export async function heartbeat(
	db: D1Database,
	caller: string,
	runId: string,
	now = new Date()
): Promise<{ ok: boolean; wasAway: boolean }> {
	const run = await getRun(db, runId, now);
	if (!run || run.state !== 'live' || run.caller !== caller) return { ok: false, wasAway: false };
	await db
		.prepare(`UPDATE live_runs SET caller_seen_at = ? WHERE id = ? AND caller = ?`)
		.bind(now.toISOString(), runId, caller)
		.run();
	return { ok: true, wasAway: callerAway(run, now) };
}

/** The two-minute show report. Every box is optional; saving again replaces it. */
export async function saveReport(
	db: D1Database,
	by: string,
	runId: string,
	input: { good?: unknown; bad?: unknown; fix?: unknown },
	now = new Date()
): Promise<LiveResult> {
	const run = await getRun(db, runId, now);
	if (!run) return no('gone', 'That run is not there.');
	if (run.state !== 'ended') return no('invalid', 'The report comes after the service ends.');
	const text = (v: unknown) =>
		typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, REPORT_MAX) : '';
	await db
		.prepare(
			`UPDATE live_runs SET report_good = ?, report_bad = ?, report_fix = ?, report_by = ?,
			 report_at = ? WHERE id = ?`
		)
		.bind(text(input.good), text(input.bad), text(input.fix), by, now.toISOString(), runId)
		.run();
	await audit(db, by, 'live.report', { run: runId });
	return { ok: true, run: (await rowById(db, runId))! };
}

// ---------- "I have a problem" ----------

export interface Flag {
	id: string;
	person: string;
	job: string;
	item: number;
	at: string;
}

export async function openFlags(db: D1Database, runId: string): Promise<Flag[]> {
	const { results } = await db
		.prepare(
			`SELECT id, person, job, item, at FROM live_flags
			 WHERE run_id = ? AND cleared_at IS NULL ORDER BY at`
		)
		.bind(runId)
		.all<Flag>();
	return results;
}

export async function raiseFlag(
	db: D1Database,
	person: string,
	job: string,
	now = new Date()
): Promise<{ ok: boolean }> {
	const run = await currentRun(db, now);
	if (!run || run.state !== 'live' || !person) return { ok: false };
	await db
		.prepare(
			`INSERT INTO live_flags (id, run_id, person, job, item, at) VALUES (?, ?, ?, ?, ?, ?)
			 ON CONFLICT DO NOTHING`
		)
		.bind(crypto.randomUUID(), run.id, person, job, run.current, now.toISOString())
		.run();
	return { ok: true };
}

/** Clears one flag: the caller clears any, a person only their own (`own`). */
export async function clearFlag(
	db: D1Database,
	by: string,
	flagId: string,
	own: boolean,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE live_flags SET cleared_at = ?, cleared_by = ? WHERE id = ? AND cleared_at IS NULL
			 AND (? = 0 OR person = ?)`
		)
		.bind(now.toISOString(), by, flagId, own ? 1 : 0, by)
		.run();
	return !!r.meta.changes;
}

// ---------- pre-flight ----------

export interface Preflight {
	person: string;
	/** Which service the mark is for (`markKey`). */
	service: string;
	hereAt: string;
	readyAt: string | null;
}

export async function preflightOn(db: D1Database, date: string): Promise<Preflight[]> {
	const { results } = await db
		.prepare(`SELECT person, service, here_at, ready_at FROM live_preflight WHERE date = ?`)
		.bind(date)
		.all<{ person: string; service: string; here_at: string; ready_at: string | null }>();
	return results.map((r) => ({
		person: r.person,
		service: r.service,
		hereAt: r.here_at,
		readyAt: r.ready_at
	}));
}

/**
 * The word a pre-flight mark is kept under, beside its date: the service's id on an ordinary row (one
 * row holds both services), and a special service's own key, so two on one date never share a mark.
 */
export const markKey = (row: { id: string; special: boolean }, service: ServiceName): string =>
	row.special ? editorKey(row.id, SPECIAL_SERVICE) : service;

export type PreflightStep = 'here' | 'ready' | 'not-ready';

/** "I'm here", "Station ready" (which also says here), or taking ready back. */
export async function setPreflight(
	db: D1Database,
	person: string,
	date: string,
	/** `markKey`. */
	service: string,
	step: PreflightStep,
	now = new Date()
): Promise<void> {
	const iso = now.toISOString();
	await db
		.prepare(
			`INSERT INTO live_preflight (date, service, person, here_at, ready_at)
			 VALUES (?1, ?2, ?3, ?4, ?5)
			 ON CONFLICT (date, service, person) DO UPDATE SET ready_at = ${
					step === 'ready' ? 'COALESCE(ready_at, ?4)' : step === 'not-ready' ? 'NULL' : 'ready_at'
				}`
		)
		.bind(date, service, person, iso, step === 'ready' ? iso : null)
		.run();
}
