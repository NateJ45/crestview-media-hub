// The events rota (D1: events, event_roles, event_assignments; migration 0128). App-owned:
// nothing goes to the Sheet, the Sunday mirror is untouched and nobody is emailed. Managers
// (`mayManageEvent`, checked by the CALLER on the event's team in every action) add, edit,
// archive and staff events; a team member takes an open place or gives it back. The person
// taking a place is ALWAYS `locals.rota`, never a form field; a manager's pick arrives as an
// opaque key the route resolves (`resolvePersonKey`). Archive, never delete.
//
// Taking a place is one guarded INSERT (event open and not past, role live, fewer live places
// than `needs`), so two people racing for the last place cannot both get it. Audit rows carry
// ids only: never a full name or an email.
import { addDays, audit } from './db.js';
import { youthAccountOn } from './hub-settings.js';
import { can } from '#lib/capabilities.js';
import type {
	EventInput,
	EventJobKey,
	EventPlace,
	EventRole,
	EventStatus,
	HubEvent
} from '#lib/events.js';
import {
	copyInput,
	FIRST_JOBS,
	manageableTeams,
	onTeams,
	placesOpen,
	roleTeam
} from '#lib/events.js';
import { placeName } from '#lib/catalog.js';
import type { AnyRole } from '#lib/capabilities.js';
import type { TeamId } from '#lib/teams.js';
import { guestMayJoin, isGuestKey } from '#lib/worship-access.js';
import { eventLine } from './chat-lines.js';

interface EventRow {
	id: string;
	team: string;
	title: string;
	date: string;
	start: string;
	end_time: string | null;
	place: string;
	place_id: string;
	notes: string;
	status: string;
	draft: number;
	created_by: string;
	created_at: string;
	updated_at: string;
}

interface RoleRow {
	id: string;
	event_id: string;
	name: string;
	needs: number;
	job_key: string | null;
	position: number;
}

interface PlaceRow {
	id: string;
	event_id: string;
	role_id: string;
	person: string;
	source: string;
	at: string;
}

function assemble(events: EventRow[], roles: RoleRow[], places: PlaceRow[]): HubEvent[] {
	const placesBy = new Map<string, EventPlace[]>();
	for (const p of places) {
		const list = placesBy.get(p.role_id) ?? [];
		list.push({ id: p.id, person: p.person, source: p.source as EventPlace['source'], at: p.at });
		placesBy.set(p.role_id, list);
	}
	const rolesBy = new Map<string, EventRole[]>();
	for (const r of roles) {
		const list = rolesBy.get(r.event_id) ?? [];
		list.push({
			id: r.id,
			name: r.name,
			needs: r.needs,
			jobKey: r.job_key ?? null,
			position: r.position,
			places: placesBy.get(r.id) ?? []
		});
		rolesBy.set(r.event_id, list);
	}
	return events.map((e) => ({
		id: e.id,
		team: e.team as TeamId,
		title: e.title,
		date: e.date,
		start: e.start,
		endTime: e.end_time,
		// A saved place is shown under its name today (a rename follows it).
		place: placeName(e.place_id) || e.place,
		placeId: e.place_id,
		notes: e.notes,
		status: e.status as EventStatus,
		draft: !!e.draft,
		createdBy: e.created_by,
		createdAt: e.created_at,
		updatedAt: e.updated_at,
		roles: (rolesBy.get(e.id) ?? []).sort((a, b) => a.position - b.position)
	}));
}

// `job` (0229) holds any catalogue job; `job_key` only ever the six first ones, kept beside it.
const LIVE_ROLES = `SELECT id, event_id, name, needs, COALESCE(job, job_key) AS job_key, position FROM event_roles WHERE archived_at IS NULL`;
const LIVE_PLACES = `SELECT id, event_id, role_id, person, source, at FROM event_assignments WHERE archived_at IS NULL`;

/**
 * Events of these teams (all teams when `teams` is omitted), archived ones and drafts only when asked,
 * each with its live roles and places. Date order.
 */
export async function listEvents(
	db: D1Database,
	opts: {
		teams?: readonly TeamId[];
		includeArchived?: boolean;
		/** Drafts too: only the managers' admin page asks for this. */
		includeDrafts?: boolean;
		from?: string;
	} = {}
): Promise<HubEvent[]> {
	if (opts.teams && !opts.teams.length) return [];
	const where: string[] = [];
	const binds: string[] = [];
	if (!opts.includeArchived) where.push(`status = 'open'`);
	// A draft is never shown unless the caller is the managers' page and says so.
	if (!opts.includeDrafts) where.push(`draft = 0`);
	if (opts.from) {
		where.push('date >= ?');
		binds.push(opts.from);
	}
	const [events, roles, places] = await Promise.all([
		db
			.prepare(
				`SELECT * FROM events ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY date, start`
			)
			.bind(...binds)
			.all<EventRow>(),
		db.prepare(`${LIVE_ROLES} ORDER BY position`).all<RoleRow>(),
		db.prepare(`${LIVE_PLACES} ORDER BY at`).all<PlaceRow>()
	]);
	const all = assemble(events.results, roles.results, places.results);
	// By every team on the event (its own, and those with a job on it), so not in SQL.
	return opts.teams ? all.filter((e) => onTeams(e, opts.teams!)) : all;
}

export async function getEvent(db: D1Database, id: string): Promise<HubEvent | null> {
	const e = await db.prepare(`SELECT * FROM events WHERE id = ?`).bind(id).first<EventRow>();
	if (!e) return null;
	const [roles, places] = await Promise.all([
		db.prepare(`${LIVE_ROLES} AND event_id = ? ORDER BY position`).bind(id).all<RoleRow>(),
		db.prepare(`${LIVE_PLACES} AND event_id = ? ORDER BY at`).bind(id).all<PlaceRow>()
	]);
	return assemble([e], roles.results, places.results)[0];
}

/** The jobs on each event's roles: with its own team, what says which teams an event is shared with. */
export async function eventRoleJobs(
	db: D1Database,
	ids: readonly string[]
): Promise<Map<string, { jobKey: string | null }[]>> {
	const out = new Map<string, { jobKey: string | null }[]>(ids.map((id) => [id, []]));
	if (!ids.length) return out;
	const { results } = await db
		.prepare(
			`SELECT event_id, COALESCE(job, job_key) AS job FROM event_roles
			 WHERE archived_at IS NULL AND event_id IN (SELECT value FROM json_each(?))`
		)
		.bind(JSON.stringify(ids))
		.all<{ event_id: string; job: string | null }>();
	for (const r of results) out.get(r.event_id)?.push({ jobKey: r.job });
	return out;
}

/** The team of an event, for the caller's `mayManageEvent` check (null: no such event). */
export async function eventTeam(db: D1Database, id: string): Promise<TeamId | null> {
	const r = await db
		.prepare(`SELECT team FROM events WHERE id = ?`)
		.bind(id)
		.first<{ team: string }>();
	return (r?.team as TeamId | undefined) ?? null;
}

// ---------- managers (the caller has checked mayManageEvent on the team) ----------

export type EventWrite =
	| { ok: true; event: HubEvent }
	| {
			ok: false;
			problem: 'missing' | 'role-filled' | 'role-over' | 'role-team' | 'team-moved' | 'not-yours';
	  };

export const EVENT_WRITE_WORDS: Record<Exclude<EventWrite, { ok: true }>['problem'], string> = {
	missing: 'That event is not on the list any more.',
	'role-filled':
		'A role you took off still has people on it. Take them off first, or keep the role.',
	'role-over':
		'More people are on a role than that. Take someone off in Crew first, or keep the number.',
	'team-moved': 'An event cannot move to another team once it has people on it.',
	'role-team': 'Only that team’s leaders add or change its jobs.',
	'not-yours': 'Only the team that started this event can move it to another team.'
};

/**
 * Add an event, or save one (`id`). Roles keep their ids: a role in the form with an id is
 * updated, one without is added, and a live role missing from the form is archived (only when
 * nobody holds a place on it, so nobody is dropped by a save).
 */
export async function saveEvent(
	db: D1Database,
	id: string | null,
	input: EventInput,
	by: string,
	now = new Date(),
	/** The teams whose roles this person may change (`mayManageEvent`); every team by default. */
	may: (team: TeamId) => boolean = () => true
): Promise<EventWrite> {
	const at = now.toISOString();
	const stmts: D1PreparedStatement[] = [];
	let eventId = id ?? '';
	if (id) {
		const old = await getEvent(db, id);
		if (!old) return { ok: false, problem: 'missing' };
		if (old.team !== input.team && !may(old.team)) return { ok: false, problem: 'not-yours' };
		// Another team's roles are never this person's to change or take off: they stay as they are,
		// whatever the form held. Publishing is the starting team's too.
		const theirs = new Map(
			old.roles.filter((r) => !may(roleTeam(old.team, r.jobKey))).map((r) => [r.id, r])
		);
		// The form's order, with the others put back where they were.
		const roles: EventInput['roles'] = input.roles.filter((r) => !theirs.has(r.id));
		old.roles.forEach((r, i) => {
			if (theirs.has(r.id)) roles.splice(Math.min(i, roles.length), 0, r);
		});
		input = { ...input, roles, draft: may(old.team) ? input.draft : undefined };
		const wrong = input.roles.some(
			(r) => !theirs.has(r.id) && !may(roleTeam(input.team, r.jobKey))
		);
		if (wrong) return { ok: false, problem: 'role-team' };
		const kept = new Set(input.roles.map((r) => r.id).filter(Boolean));
		const dropped = old.roles.filter((r) => !kept.has(r.id));
		if (dropped.some((r) => r.places.length)) return { ok: false, problem: 'role-filled' };
		// A lower number never drops a person without saying so.
		const over = input.roles.some((r) => {
			const was = old.roles.find((x) => x.id === r.id);
			return !!was && r.needs < was.needs && r.needs < was.places.length;
		});
		if (over) return { ok: false, problem: 'role-over' };
		if (old.team !== input.team && old.roles.some((r) => r.places.length))
			return { ok: false, problem: 'team-moved' };
		stmts.push(
			db
				.prepare(
					`UPDATE events SET team = ?, title = ?, date = ?, start = ?, end_time = ?, place = ?, place_id = ?, notes = ?,
					 draft = COALESCE(?, draft), updated_at = ? WHERE id = ?`
				)
				.bind(
					input.team,
					input.title,
					input.date,
					input.start,
					input.endTime,
					input.place,
					input.placeId ?? '',
					input.notes,
					input.draft === undefined ? null : input.draft ? 1 : 0,
					at,
					id
				)
		);
		for (const r of dropped)
			stmts.push(
				db
					.prepare(`UPDATE event_roles SET archived_at = ? WHERE id = ? AND archived_at IS NULL`)
					.bind(at, r.id)
			);
		const known = new Set(old.roles.map((r) => r.id));
		input.roles.forEach((r, i) => {
			if (r.id && known.has(r.id))
				stmts.push(
					db
						.prepare(
							`UPDATE event_roles SET name = ?, needs = ?, job = ?, job_key = ?, position = ? WHERE id = ? AND event_id = ?`
						)
						.bind(r.name, r.needs, r.jobKey, firstJob(r.jobKey), i, r.id, id)
				);
			else stmts.push(insertRole(db, id, r.name, r.needs, r.jobKey, i));
		});
	} else {
		if (input.roles.some((r) => !may(roleTeam(input.team, r.jobKey))))
			return { ok: false, problem: 'role-team' };
		eventId = crypto.randomUUID();
		stmts.push(
			db
				.prepare(
					`INSERT INTO events (id, team, title, date, start, end_time, place, place_id, notes, status, draft, created_by, created_at, updated_at)
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?)`
				)
				.bind(
					eventId,
					input.team,
					input.title,
					input.date,
					input.start,
					input.endTime,
					input.place,
					input.placeId ?? '',
					input.notes,
					input.draft ? 1 : 0,
					by,
					at,
					at
				)
		);
		input.roles.forEach((r, i) =>
			stmts.push(insertRole(db, eventId, r.name, r.needs, r.jobKey, i))
		);
	}
	await db.batch(stmts);
	await audit(db, by, id ? 'event.update' : 'event.create', { id: eventId, team: input.team });
	return { ok: true, event: (await getEvent(db, eventId))! };
}

const firstJob = (job: string | null) => (job && FIRST_JOBS.includes(job) ? job : null);

function insertRole(
	db: D1Database,
	eventId: string,
	name: string,
	needs: number,
	jobKey: EventJobKey | null,
	position: number
) {
	return db
		.prepare(
			`INSERT INTO event_roles (id, event_id, name, needs, job, job_key, position)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(crypto.randomUUID(), eventId, name, needs, jobKey, firstJob(jobKey), position);
}

/** open or archived. Archive is the only way an event goes away; its places stay as they were. */
export async function setEventStatus(
	db: D1Database,
	id: string,
	status: EventStatus,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(`UPDATE events SET status = ?, updated_at = ? WHERE id = ? AND status != ?`)
		.bind(status, now.toISOString(), id, status)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, status === 'archived' ? 'event.archive' : 'event.restore', { id });
	return true;
}

/** Publish a draft (the caller has checked mayManageEvent). False when it was not a draft. */
export async function publishEvent(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(`UPDATE events SET draft = 0, updated_at = ? WHERE id = ? AND draft = 1`)
		.bind(now.toISOString(), id)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, 'event.publish', { id });
	const ev = await db
		.prepare(`SELECT title, date FROM events WHERE id = ? AND draft = 0`)
		.bind(id)
		.first<{ title: string; date: string }>()
		.catch(() => null);
	if (ev) await eventLine(db, { id, title: ev.title, date: ev.date }, now);
	return true;
}

/**
 * Copy an event onto a new day as a DRAFT: roles and counts kept, nobody on them, D1 only and
 * no email. The caller has checked mayManageEvent on the source's team.
 */
export async function copyEvent(
	db: D1Database,
	id: string,
	date: string,
	by: string
): Promise<EventWrite> {
	const src = await getEvent(db, id);
	if (!src) return { ok: false, problem: 'missing' };
	const r = await saveEvent(db, null, copyInput(src, date), by);
	if (r.ok) await audit(db, by, 'event.copy', { id: r.event.id, from: id });
	return r;
}

// ---------- getting on an event ----------

export type PlaceReason =
	| 'missing'
	| 'closed'
	| 'draft'
	| 'past'
	| 'full'
	| 'already'
	| 'trained'
	| 'role'
	| 'team'
	| 'guest';
export type PlaceOutcome = { ok: true; event: HubEvent } | { ok: false; reason: PlaceReason };

export const PLACE_WORDS: Record<PlaceReason, string> = {
	missing: 'That event is not on the list any more.',
	closed: 'That event is closed.',
	draft: 'That event is not shown to the team yet. Publish it first.',
	past: 'That event has already happened.',
	full: 'Someone just took the last place. Check back, or ask your lead.',
	already: 'That person already has a place on this event.',
	trained:
		'This role is for someone trained in the job. Ask your lead if you would like to learn it.',
	role: 'Pick a role from the event.',
	team: 'That role is for another team.',
	guest: 'Someone off the rota can go on a Worship event only, in a role not tied to a Sunday job.'
};

/**
 * The person's mark for a job ('Trained', 'Training', 'Not trained' or ''): the six first jobs
 * from their Training row, a job added in the hub from `job_marks`.
 */
export async function trainingWord(
	db: D1Database,
	person: string,
	job: EventJobKey
): Promise<string> {
	const name = person.trim().toLowerCase();
	// A first job is one of six fixed column names (FIRST_JOBS), never typed text.
	const query = FIRST_JOBS.includes(job)
		? db.prepare(`SELECT ${job} AS v FROM training WHERE lower(trim(name)) = ?`).bind(name)
		: db
				.prepare(`SELECT value AS v FROM job_marks WHERE job = ? AND lower(trim(name)) = ?`)
				.bind(job, name);
	const r = await query.first<{ v: string | null }>().catch(() => null);
	return (r?.v ?? '').trim();
}

/** The jobs this person is Trained in, from their own marks (nobody else's). */
export async function trainedJobs(db: D1Database, person: string): Promise<EventJobKey[]> {
	const name = person.trim().toLowerCase();
	if (!name) return [];
	const [row, marks] = await Promise.all([
		db
			.prepare(
				`SELECT camera, sound, pro, stream, photo, video FROM training WHERE lower(trim(name)) = ?`
			)
			.bind(name)
			.first<Record<string, string | null>>()
			.catch(() => null),
		db
			.prepare(`SELECT job, value FROM job_marks WHERE lower(trim(name)) = ?`)
			.bind(name)
			.all<{ job: string; value: string }>()
			.then((r) => r.results)
			.catch(() => [] as { job: string; value: string }[])
	]);
	return [
		...Object.entries(row ?? {})
			.filter(([, v]) => (v ?? '').trim() === 'Trained')
			.map(([k]) => k),
		...marks.filter((m) => m.value.trim() === 'Trained').map((m) => m.job)
	];
}

/**
 * One guarded INSERT: a place only while the event is open, not past and the role not full.
 * A place someone takes themselves (`taken`) also needs them to hold no other place on the
 * event, checked in the same statement so two takes at once can never both land.
 */
async function guardedInsert(
	db: D1Database,
	eventId: string,
	roleId: string,
	person: string,
	source: 'taken' | 'assigned',
	by: string,
	today: string,
	now: Date
): Promise<boolean> {
	const r = await db
		.prepare(
			`INSERT INTO event_assignments (id, event_id, role_id, person, source, added_by, at)
			 SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE
			   (SELECT status FROM events WHERE id = ?2) = 'open'
			   AND (SELECT draft FROM events WHERE id = ?2) = 0
			   AND (SELECT date FROM events WHERE id = ?2) >= ?8
			   AND EXISTS (SELECT 1 FROM event_roles WHERE id = ?3 AND event_id = ?2 AND archived_at IS NULL)
			   AND (SELECT COUNT(*) FROM event_assignments WHERE role_id = ?3 AND archived_at IS NULL)
			       < (SELECT needs FROM event_roles WHERE id = ?3)
			   AND (?5 <> 'taken' OR NOT EXISTS (
			     SELECT 1 FROM event_assignments
			     WHERE event_id = ?2 AND person = ?4 AND archived_at IS NULL))`
		)
		.bind(crypto.randomUUID(), eventId, roleId, person, source, by, now.toISOString(), today)
		.run()
		.catch(() => null);
	return !!r && !!r.meta.changes;
}

async function preflight(
	db: D1Database,
	eventId: string,
	roleId: string,
	today: string
): Promise<{ event: HubEvent; role: EventRole } | { reason: PlaceReason }> {
	const event = await getEvent(db, eventId);
	if (!event) return { reason: 'missing' };
	if (event.status !== 'open') return { reason: 'closed' };
	if (event.draft) return { reason: 'draft' };
	if (event.date < today) return { reason: 'past' };
	const role = event.roles.find((r) => r.id === roleId);
	if (!role) return { reason: 'role' };
	return { event, role };
}

/**
 * A team member takes an open place. The caller has checked the person may read this team's
 * events and is on the rota (`team.enter`). One place per person per event; a role tied to a
 * job needs the person Trained in it.
 */
export async function takePlace(
	db: D1Database,
	eventId: string,
	roleId: string,
	person: string,
	today: string,
	now = new Date()
): Promise<PlaceOutcome> {
	if (!person.trim()) return { ok: false, reason: 'missing' };
	// Only people on the rota take a place themselves; a guest key is put on by a manager.
	if (isGuestKey(person)) return { ok: false, reason: 'guest' };
	const pre = await preflight(db, eventId, roleId, today);
	// A draft reads as "not on the list": someone who may not see it is never told it exists.
	if ('reason' in pre)
		return { ok: false, reason: pre.reason === 'draft' ? 'missing' : pre.reason };
	if (pre.event.roles.some((r) => r.places.some((p) => p.person === person)))
		return { ok: false, reason: 'already' };
	if (pre.role.places.length >= pre.role.needs) return { ok: false, reason: 'full' };
	if (pre.role.jobKey && (await trainingWord(db, person, pre.role.jobKey)) !== 'Trained')
		return { ok: false, reason: 'trained' };
	if (!(await guardedInsert(db, eventId, roleId, person, 'taken', person, today, now))) {
		const again = await getEvent(db, eventId);
		const has = again?.roles.some((r) => r.places.some((p) => p.person === person));
		return { ok: false, reason: has ? 'already' : 'full' };
	}
	await audit(db, person, 'event.take', { id: eventId, role: roleId });
	return { ok: true, event: (await getEvent(db, eventId))! };
}

/** "I can't now": the person's own place, before the day. Archived, not deleted. */
export async function giveBack(
	db: D1Database,
	eventId: string,
	person: string,
	today: string,
	now = new Date()
): Promise<boolean> {
	if (!person.trim()) return false;
	const r = await db
		.prepare(
			`UPDATE event_assignments SET archived_at = ?
			 WHERE event_id = ? AND person = ? AND archived_at IS NULL
			   AND (SELECT date FROM events WHERE id = ?) >= ?`
		)
		.bind(now.toISOString(), eventId, person, eventId, today)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, person, 'event.give-back', { id: eventId });
	return true;
}

/**
 * A manager puts someone in. The caller has checked `mayManageEvent` and resolved the person
 * from an opaque key. No Trained rule here: a lead may put in someone still learning (the page
 * shows "Learning" beside them). The same person may hold two roles on one event this way.
 */
export async function assignPlace(
	db: D1Database,
	eventId: string,
	roleId: string,
	person: string,
	by: string,
	today: string,
	now = new Date()
): Promise<PlaceOutcome> {
	const pre = await preflight(db, eventId, roleId, today);
	if ('reason' in pre) return { ok: false, reason: pre.reason };
	// A worship band member off the rota: Worship events only, never a job role (worship-access.ts).
	if (isGuestKey(person) && !guestMayJoin(pre.event.team, pre.role.jobKey))
		return { ok: false, reason: 'guest' };
	if (pre.role.places.some((p) => p.person === person)) return { ok: false, reason: 'already' };
	if (pre.role.places.length >= pre.role.needs) return { ok: false, reason: 'full' };
	if (!(await guardedInsert(db, eventId, roleId, person, 'assigned', by, today, now))) {
		const again = await getEvent(db, eventId);
		const has = again?.roles.find((r) => r.id === roleId)?.places.some((p) => p.person === person);
		return { ok: false, reason: has ? 'already' : 'full' };
	}
	await audit(db, by, 'event.assign', { id: eventId, role: roleId });
	return { ok: true, event: (await getEvent(db, eventId))! };
}

/** A manager takes someone off (the place row is archived, never deleted). */
export async function unassignPlace(
	db: D1Database,
	eventId: string,
	placeId: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE event_assignments SET archived_at = ? WHERE id = ? AND event_id = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), placeId, eventId)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, 'event.unassign', { id: eventId, place: placeId });
	return true;
}

// ---------- readers for the wire-ups ----------

export interface MyEvent {
	event: HubEvent;
	/** The names of the roles the person holds on it. */
	roles: string[];
}

/** The person's places on open events from `from` on (My Sundays, the calendar feed). */
export async function myUpcomingEvents(
	db: D1Database,
	person: string,
	from: string
): Promise<MyEvent[]> {
	if (!person.trim()) return [];
	const { results } = await db
		.prepare(
			`SELECT DISTINCT a.event_id AS id FROM event_assignments a JOIN events e ON e.id = a.event_id
			 WHERE a.person = ? AND a.archived_at IS NULL AND e.status = 'open' AND e.draft = 0 AND e.date >= ?`
		)
		.bind(person, from)
		.all<{ id: string }>();
	const events = await Promise.all(results.map((r) => getEvent(db, r.id)));
	return events
		.filter((e): e is HubEvent => !!e)
		.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
		.map((event) => ({
			event,
			roles: event.roles.filter((r) => r.places.some((p) => p.person === person)).map((r) => r.name)
		}));
}

/** How far ahead "Needs you" and the managers' notice look for events still short of crew. */
export const SHORT_DAYS = 14;

export interface ShortEvent {
	id: string;
	title: string;
	date: string;
	team: TeamId;
	/** The manager's teams with a place still open: which desk the row belongs on. */
	teams: TeamId[];
	/** Places still open. */
	open: number;
}

/**
 * Open events in the next SHORT_DAYS days with places still open, for teams these roles may
 * manage (`manageableTeams`): the "Needs you" row and the managers' For you item. Never throws.
 */
export async function shortEvents(
	db: D1Database,
	roles: readonly AnyRole[],
	youthOn: boolean,
	today: string,
	to: string
): Promise<ShortEvent[]> {
	const teams = manageableTeams(roles, youthOn);
	if (!teams.length) return [];
	const list = await listEvents(db, { teams, from: today }).catch(() => [] as HubEvent[]);
	// Only the places a manager's own teams are to fill.
	return list.flatMap((e) => {
		const short = e.roles.filter(
			(r) => r.places.length < r.needs && teams.includes(roleTeam(e.team, r.jobKey))
		);
		if (e.date > to || !short.length) return [];
		return [
			{
				id: e.id,
				title: e.title,
				date: e.date,
				team: e.team,
				teams: [...new Set(short.map((r) => roleTeam(e.team, r.jobKey)))],
				open: placesOpen({ roles: short })
			}
		];
	});
}

/** Who holds a place on each open event from `from` to `to`: the supervision prompts. */
export async function crewsBetween(
	db: D1Database,
	from: string,
	to: string
): Promise<{ id: string; title: string; date: string; people: string[] }[]> {
	const list = await listEvents(db, { from }).catch(() => [] as HubEvent[]);
	return list
		.filter((e) => e.date <= to)
		.map((e) => ({
			id: e.id,
			title: e.title,
			date: e.date,
			people: [...new Set(e.roles.flatMap((r) => r.places.map((p) => p.person)))]
		}))
		.filter((e) => e.people.length > 0);
}

/**
 * Places a manager gave this person (not ones they took), on open events still to come: the
 * "You're on" notice. `person` is the personKey, so a worship band member off the rota is told too.
 */
export async function placesGivenTo(
	db: D1Database,
	person: string,
	today: string
): Promise<{ placeId: string; at: string; event: HubEvent; role: string }[]> {
	if (!person.trim()) return [];
	const { results } = await db
		.prepare(
			`SELECT a.id AS id, a.event_id AS event_id, a.role_id AS role_id, a.at AS at
			 FROM event_assignments a JOIN events e ON e.id = a.event_id
			 WHERE a.person = ? AND a.archived_at IS NULL AND a.source = 'assigned' AND a.added_by <> ?
			   AND e.status = 'open' AND e.draft = 0 AND e.date >= ? ORDER BY a.at DESC LIMIT 20`
		)
		.bind(person, person, today)
		.all<{ id: string; event_id: string; role_id: string; at: string }>()
		.catch(() => ({
			results: [] as { id: string; event_id: string; role_id: string; at: string }[]
		}));
	const out = [];
	for (const r of results) {
		const event = await getEvent(db, r.event_id);
		const role = event?.roles.find((x) => x.id === r.role_id);
		if (event && role) out.push({ placeId: r.id, at: r.at, event, role: role.name });
	}
	return out;
}

/** The "Needs you" rows' input: events.manage only, the next SHORT_DAYS days. Never throws. */
export async function eventsForQueue(
	db: D1Database,
	roles: readonly AnyRole[],
	today: string
): Promise<
	{ id: string; title: string; date: string; open: number; team: string; teams: string[] }[]
> {
	if (!can(roles, 'events.manage')) return [];
	const youthOn = await youthAccountOn(db).catch(() => false);
	return (await shortEvents(db, roles, youthOn, today, addDays(today, SHORT_DAYS))).map(
		({ id, title, date, open, team, teams }) => ({ id, title, date, open, team, teams })
	);
}
