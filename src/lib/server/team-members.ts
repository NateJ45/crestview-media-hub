// Stored team membership (table team_members, migrations/0119; docs/TEAMS-PLAN.md). Shaped
// like role_grants: archive style (revoking keeps the row), audited, and off the Roster a row
// matches by email only, so a name never borrows a Roster person's team. AV and Creative
// membership is also derived (src/lib/teams.ts `teamsFor`); a stored row only adds to it.
// Everything that runs on every request (teamInputsFor) never throws.
import type { Person, Service, Slots } from '#lib/rota-types.js';
import { partSeats } from '#lib/slots.js';
import { seatWhere } from './av-seats-sql.js';
import { SLOT_COLUMNS, SLOT_KEYS } from '#lib/rota-types.js';
import {
	isTeamId,
	isTeamLevel,
	isValidMembership,
	derivedSince,
	type StoredTeam,
	type TeamId,
	type TeamLevel,
	type TeamsInput
} from '#lib/teams.js';
import { trainingRow } from '#lib/training-row.js';
import { audit } from './db.js';
import { ensureWorshipAccount } from './worship-accounts.js';

export type TeamKind = 'rota' | 'email';
export type TeamSource = 'grant' | 'seed' | 'migrated';

export interface TeamMember {
	id: number;
	subject: string;
	kind: TeamKind;
	team: TeamId;
	level: TeamLevel;
	source: TeamSource;
	grantedBy: string;
	grantedAt: string;
	revokedBy: string | null;
	revokedAt: string | null;
	/** Name typed for someone off the Roster (kind 'email'); null otherwise. */
	name: string | null;
}

interface Row {
	id: number;
	subject: string;
	kind: TeamKind;
	team: TeamId;
	level: TeamLevel;
	source: TeamSource;
	granted_by: string;
	granted_at: string;
	revoked_by: string | null;
	revoked_at: string | null;
	name: string | null;
}

const toMember = (r: Row): TeamMember => ({
	id: r.id,
	subject: r.subject,
	kind: r.kind,
	team: r.team,
	level: r.level,
	source: r.source,
	grantedBy: r.granted_by,
	grantedAt: r.granted_at,
	revokedBy: r.revoked_by,
	revokedAt: r.revoked_at,
	name: r.name ?? null
});

const norm = (s: string) => s.trim().toLowerCase();

/** Live stored rows for one person, matched by rota name or email (email only off the Roster). */
export async function teamRowsFor(
	db: D1Database,
	person: Pick<Person, 'rota' | 'email'>
): Promise<StoredTeam[]> {
	const { results } = await db
		.prepare(
			`SELECT team, level FROM team_members WHERE revoked_at IS NULL
			 AND ((kind = 'rota' AND subject = ?) OR (kind = 'email' AND subject = ?))`
		)
		.bind(norm(person.rota), norm(person.email))
		.all<{ team: string; level: string }>();
	return results.flatMap((r) =>
		isTeamId(r.team) && isTeamLevel(r.level) && isValidMembership(r.team, r.level)
			? [{ team: r.team, level: r.level }]
			: []
	);
}

/** The name given to someone off the Roster, from their newest live email row. */
export async function teamNameFor(db: D1Database, email: string): Promise<string | null> {
	const r = await db
		.prepare(
			`SELECT name FROM team_members WHERE kind = 'email' AND subject = ? AND revoked_at IS NULL
			 AND name IS NOT NULL ORDER BY granted_at DESC, id DESC LIMIT 1`
		)
		.bind(norm(email))
		.first<{ name: string | null }>();
	return r?.name ?? null;
}

/** Live rows for a team (or every team), leads first then newest first. */
export async function listTeamMembers(db: D1Database, team?: TeamId): Promise<TeamMember[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM team_members WHERE revoked_at IS NULL AND NOT (team = 'av' AND level = 'lead')
			 ${team ? 'AND team = ?' : ''}
			 ORDER BY team, (level != 'lead'), granted_at DESC, id DESC`
		)
		.bind(...(team ? [team] : []))
		.all<Row>();
	return results.map(toMember);
}

/** One live row by id, or null (archived rows are history, not members). */
export async function getTeamMember(db: D1Database, id: number): Promise<TeamMember | null> {
	const r = await db
		// The AV leader rows (slice 5) are changed on the Roles screen's leaders list, never here.
		.prepare(
			`SELECT * FROM team_members WHERE id = ? AND revoked_at IS NULL AND NOT (team = 'av' AND level = 'lead')`
		)
		.bind(id)
		.first<Row>();
	return r ? toMember(r) : null;
}

export type TeamOutcome =
	| { ok: true; member: TeamMember }
	| { ok: false; reason: 'bad-team' | 'bad-level' | 'bad-subject' | 'exists' | 'not-found' };

function refusal(team: unknown, level: unknown): 'bad-team' | 'bad-level' | null {
	if (!isTeamId(team)) return 'bad-team';
	// AV has no lead level: the coordinators are AV's leads.
	if (!isTeamLevel(level) || !isValidMembership(team, level)) return 'bad-level';
	return null;
}

export async function addTeamMember(
	db: D1Database,
	input: {
		subject: string;
		kind: TeamKind;
		team: unknown;
		level: unknown;
		name?: string | null;
		source?: TeamSource;
	},
	by: string,
	now = new Date()
): Promise<TeamOutcome> {
	const bad = refusal(input.team, input.level);
	if (bad) return { ok: false, reason: bad };
	const subject = norm(input.subject);
	if (!subject || subject.length > 254 || (input.kind !== 'rota' && input.kind !== 'email')) {
		return { ok: false, reason: 'bad-subject' };
	}
	const name = input.kind === 'email' ? input.name?.trim().slice(0, 80) || null : null;
	const live = await db
		.prepare(
			`SELECT id FROM team_members WHERE kind = ? AND subject = ? AND team = ? AND revoked_at IS NULL`
		)
		.bind(input.kind, subject, input.team)
		.first();
	if (live) return { ok: false, reason: 'exists' };
	const row = await db
		.prepare(
			`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at, name)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
		)
		.bind(
			subject,
			input.kind,
			input.team,
			input.level,
			input.source ?? 'grant',
			by,
			now.toISOString(),
			name
		)
		.first<Row>();
	// An email row's subject is a real address: the audit keeps the name and team only.
	await audit(db, by, 'team.add', {
		subject: input.kind === 'email' ? (name ?? 'someone off the rota') : subject,
		kind: input.kind,
		team: input.team,
		level: input.level
	});
	// Someone off the Roster on the Worship team gets their account now, so a leader can give them a
	// band seat or choir place before they first sign in (worship-accounts.ts).
	if (input.kind === 'email' && input.team === 'worship')
		await ensureWorshipAccount(db, subject, name, now);
	return { ok: true, member: toMember(row!) };
}

/** Moves a live row between member and lead. The row keeps its id and history. */
export async function changeTeamLevel(
	db: D1Database,
	id: number,
	level: unknown,
	by: string
): Promise<TeamOutcome> {
	const row = await db
		.prepare(`SELECT * FROM team_members WHERE id = ? AND revoked_at IS NULL`)
		.bind(id)
		.first<Row>();
	if (!row) return { ok: false, reason: 'not-found' };
	const bad = refusal(row.team, level);
	if (bad) return { ok: false, reason: bad };
	await db.prepare(`UPDATE team_members SET level = ? WHERE id = ?`).bind(level, id).run();
	await audit(db, by, 'team.level', { id, team: row.team, from: row.level, to: level });
	return { ok: true, member: toMember({ ...row, level: level as TeamLevel }) };
}

/** Ends a live row. The row stays, marked with who ended it and when. Never a DELETE. */
export async function archiveTeamMember(
	db: D1Database,
	id: number,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE team_members SET revoked_by = ?, revoked_at = ? WHERE id = ? AND revoked_at IS NULL`
		)
		.bind(by, now.toISOString(), id)
		.run();
	const changed = (r.meta?.changes ?? 0) > 0;
	if (changed) await audit(db, by, 'team.archive', { id });
	return changed;
}

// ---------- the per-request inputs ----------

type TeamInputs = Pick<TeamsInput, 'stored' | 'training' | 'services'> & {
	creativeRota: boolean;
	bandRota: boolean;
};

const slotMatch = () =>
	[
		...SLOT_KEYS.map((k) => `lower(trim(${SLOT_COLUMNS[k]})) = ?1`),
		seatWhere('lower(trim(value)) = ?1')
	].join(' OR ');

/**
 * What `teamsFor` needs for one person: their stored rows, their Training row and the
 * schedule rows (last 26 weeks onward) where they hold a job. Three small queries; the
 * schedule one scans `services` (a few hundred rows) by date. Never throws: on any error the
 * person simply has no team roles from this part.
 */
export async function teamInputsFor(
	db: D1Database,
	person: Pick<Person, 'rota' | 'email'>,
	today: string
): Promise<TeamInputs> {
	const none: TeamInputs = {
		stored: [],
		training: null,
		services: [],
		creativeRota: false,
		bandRota: false
	};
	try {
		const rota = norm(person.rota);
		// Async functions, so a throw while preparing a query rejects instead of escaping.
		// The Training row by the one rule (`#lib/training-row.ts`): the Roster's full name first,
		// then the rota name. Only the rows that could match are read.
		const getTraining = async () => {
			if (!rota) return null;
			const { results } = await db
				.prepare(
					`SELECT t.name, t.sound, t.pro, t.stream, t.camera, t.photo, t.video,
					        (SELECT p.full FROM people p WHERE lower(trim(p.rota)) = ?1) AS full
					 FROM training t
					 WHERE lower(trim(t.name)) = ?1
					    OR lower(trim(t.name)) =
					       (SELECT lower(trim(p.full)) FROM people p WHERE lower(trim(p.rota)) = ?1)`
				)
				.bind(rota)
				.all<NonNullable<TeamsInput['training']> & { name: string; full: string | null }>();
			const rows = results ?? [];
			const hit = trainingRow(rows, { rota, full: rows[0]?.full });
			if (!hit) return null;
			const { sound, pro, stream, camera, photo, video } = hit;
			return { sound, pro, stream, camera, photo, video };
		};
		const getServices = async () =>
			rota && /^\d{4}-\d{2}-\d{2}/.test(today)
				? db
						.prepare(
							`SELECT date, ${SLOT_KEYS.map((k) => SLOT_COLUMNS[k]).join(', ')}, seats FROM services
							 WHERE date >= ?2 AND (${slotMatch()})`
						)
						.bind(rota, derivedSince(today))
						.all<Record<string, string | null>>()
				: null;
		// Roster S "Creative rota" (contract 1.10), read from the mirror.
		const getCreativeRota = async () =>
			rota
				? db
						.prepare(`SELECT creative_rota, band_rota FROM people WHERE lower(trim(rota)) = ?`)
						.bind(rota)
						.first<{ creative_rota: number; band_rota: number }>()
				: null;
		const [stored, training, services, roster] = await Promise.all([
			(async () => teamRowsFor(db, person))(),
			getTraining(),
			getServices(),
			getCreativeRota()
		]);
		return {
			stored,
			creativeRota: !!roster?.creative_rota,
			bandRota: !!roster?.band_rota,
			training: training ?? null,
			services: (services?.results ?? []).map((r) => ({
				date: String(r.date),
				slots: {
					...partSeats(Object.entries(JSON.parse(r.seats || '{}') as Record<string, string>)).slots,
					...Object.fromEntries(SLOT_KEYS.map((k) => [k, r[SLOT_COLUMNS[k]] ?? '']))
				} as Slots
			})) satisfies Pick<Service, 'date' | 'slots'>[]
		};
	} catch {
		return none;
	}
}
