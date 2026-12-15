// Who may sign in, from the hub (docs/REFERENCE.md "AV rota in the hub" and "Accounts"). Tables:
// migration 0194. The only module that touches `av_leaders` and `av_access`.
//
// Setup C10 (the AV leaders) is a hub list: only admins change it on the Roles screen, audited by
// row id. Sign-in (sign-in-access.ts) reads it and the av_people statuses. Archive, never delete.
// Slice 5 of docs/TEAMS-AS-DATA-AUDIT.md: every change here is also written to `team_members` (team
// 'av', level 'lead') so leading is stored one way. `av_leaders` stays the list sign-in reads;
// `compareAvLeaders` says whether the two still agree. av_leaders is archived only after a clean week.
// `seedLeaders` fills it from a snapshot for the dev and CI seed and tests only.
import { audit } from './db.js';
import { splitCoordinators } from '#lib/coordinators.js';
import type { Person } from '#lib/rota-types.js';

export interface AvLeader {
	id: number;
	rota: string;
}

/** The AV leaders on the hub list, in name order. */
export async function listLeaders(db: D1Database): Promise<AvLeader[]> {
	const { results } = await db
		.prepare(`SELECT id, rota FROM av_leaders WHERE archived_at IS NULL ORDER BY lower(rota)`)
		.all<AvLeader>();
	return results.map((r) => ({ id: Number(r.id), rota: String(r.rota) }));
}

const mirrorAdd = (db: D1Database, rota: string, at: string, by: string) =>
	db
		.prepare(
			`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at)
			 SELECT lower(?1), 'rota', 'av', 'lead', 'grant', ?3, ?2
			 WHERE NOT EXISTS (SELECT 1 FROM team_members WHERE kind = 'rota' AND subject = lower(?1)
			                   AND team = 'av' AND revoked_at IS NULL)`
		)
		.bind(rota, at, by);

const mirrorRemove = (db: D1Database, rota: string, at: string, by: string) =>
	db
		.prepare(
			`UPDATE team_members SET revoked_by = ?3, revoked_at = ?2
			 WHERE kind = 'rota' AND subject = lower(?1) AND team = 'av' AND level = 'lead'
			   AND revoked_at IS NULL`
		)
		.bind(rota, at, by);

/**
 * Do the hub's AV leader list (`av_leaders`) and the stored AV leader rows (`team_members`) name the
 * same people? Lower-case rota names: those on the list with no stored row, and stored rows with no
 * one on the list. Both empty means they agree. Read only.
 */
export async function compareAvLeaders(
	db: D1Database
): Promise<{ missing: string[]; extra: string[] }> {
	const [a, b] = await Promise.all([
		db
			.prepare(`SELECT lower(rota) AS n FROM av_leaders WHERE archived_at IS NULL`)
			.all<{ n: string }>(),
		db
			.prepare(
				`SELECT subject AS n FROM team_members WHERE kind = 'rota' AND team = 'av' AND level = 'lead'
				 AND revoked_at IS NULL`
			)
			.all<{ n: string }>()
	]);
	const have = new Set(b.results.map((r) => String(r.n)));
	const want = new Set(a.results.map((r) => String(r.n)));
	return {
		missing: [...want].filter((n) => !have.has(n)).sort(),
		extra: [...have].filter((n) => !want.has(n)).sort()
	};
}

/** The hub list as Setup C10 text ("Nathan, Josh, Leslie"), for anything that reads C10. */
export const leadersText = (leaders: readonly AvLeader[]) => leaders.map((l) => l.rota).join(', ');

type AvPersonRow = { rota: string; email: string; status: string; guardian: string };

/** The live av_people row for this address, shaped as the sign-in rule reads a Roster row. */
export async function hubPersonByEmail(
	db: D1Database,
	email: string,
	mirror: Person | null
): Promise<AccessPerson | null> {
	const r = await db
		.prepare(
			`SELECT rota, email, status, guardian FROM av_people
			 WHERE lower(email) = lower(?) AND archived_at IS NULL`
		)
		.bind(email.trim())
		.first<AvPersonRow>();
	return r ? asPerson(r, mirror) : creativeOnly(mirror);
}

/** The live av_people row by rota name (a linked child, sign-in-access.ts accessForChild). */
export async function hubPersonByRota(
	db: D1Database,
	rota: string,
	mirror: Person | null
): Promise<AccessPerson | null> {
	const r = await db
		.prepare(
			`SELECT rota, email, status, guardian FROM av_people
			 WHERE lower(rota) = lower(?) AND archived_at IS NULL`
		)
		.bind(rota.trim())
		.first<AvPersonRow>();
	return r ? asPerson(r, mirror) : creativeOnly(mirror);
}

type AccessPerson = Pick<Person, 'rota' | 'email' | 'status'> & {
	creativeRota?: boolean;
	bandRota?: boolean;
	guardian?: string;
};

/**
 * Someone on the Creative rota only (a hub contact record, creative-rota.ts) has no av_people row:
 * their mirror row, which `overlayCreative` writes, is who they are. Never a person on neither rota.
 */
function creativeOnly(mirror: Person | null): AccessPerson | null {
	if (!mirror?.creativeRota && !mirror?.bandRota) return null;
	return {
		rota: mirror.rota,
		email: mirror.email,
		status: mirror.status,
		guardian: '',
		...(mirror.creativeRota ? { creativeRota: true } : {}),
		...(mirror.bandRota ? { bandRota: true } : {})
	};
}

/** Roster S (the Creative rota) is not an AV field: it comes from the mirror row of the same name. */
function asPerson(
	r: AvPersonRow,
	mirror: Pick<Person, 'rota' | 'creativeRota' | 'bandRota'> | null | undefined
) {
	const same = mirror && mirror.rota.trim().toLowerCase() === r.rota.trim().toLowerCase();
	return {
		rota: String(r.rota),
		email: String(r.email ?? ''),
		status: String(r.status ?? ''),
		guardian: String(r.guardian ?? ''),
		creativeRota: same ? !!mirror.creativeRota : false,
		bandRota: same ? !!mirror.bandRota : false
	};
}

/**
 * Copy Setup C10 from the snapshot: a name C10 has and the list lacks gets a live row, a live row
 * C10 no longer names is archived. For the dev and CI seed and tests only.
 */
export async function seedLeaders(db: D1Database, c10: string | null | undefined, now: Date) {
	const want = new Map(splitCoordinators(c10).map((n) => [n.toLowerCase(), n]));
	const have = await listLeaders(db);
	const at = now.toISOString();
	const writes: D1PreparedStatement[] = [];
	for (const l of have) {
		if (!want.has(l.rota.toLowerCase())) {
			writes.push(
				db
					.prepare(
						`UPDATE av_leaders SET archived_at = ?1, changed_at = ?1, changed_by = 'import' WHERE id = ?2`
					)
					.bind(at, l.id),
				mirrorRemove(db, l.rota, at, 'import')
			);
		}
	}
	const live = new Set(have.map((l) => l.rota.toLowerCase()));
	for (const [key, name] of want) {
		if (!live.has(key)) {
			writes.push(
				db
					.prepare(
						`INSERT OR IGNORE INTO av_leaders (rota, changed_at, changed_by) VALUES (?, ?, 'import')`
					)
					.bind(name, at),
				mirrorAdd(db, name, at, 'import')
			);
		}
	}
	if (writes.length) await db.batch(writes);
}

export type LeaderEdit =
	{ ok: true; id: number } | { ok: false; reason: 'not-roster' | 'exists' | 'missing' };

/** Rota names an admin may add: live av_people rows. */
export async function leaderChoices(db: D1Database): Promise<string[]> {
	const { results } = await db
		.prepare(`SELECT rota FROM av_people WHERE archived_at IS NULL ORDER BY lower(rota)`)
		.all<{ rota: string }>();
	return results.map((r) => String(r.rota));
}

/**
 * An admin adds an AV leader (the Roles screen). Only once the hub is the master; the name must be a
 * live Roster row in the hub. One guarded INSERT (the live unique index). Audit: the row id only.
 * The caller has checked `roles.manage`; `by` is `locals.rota`.
 */
export async function addLeader(db: D1Database, name: string, by: string): Promise<LeaderEdit> {
	const row = await db
		.prepare(`SELECT rota FROM av_people WHERE lower(rota) = lower(?) AND archived_at IS NULL`)
		.bind(name.trim())
		.first<{ rota: string }>();
	if (!row) return { ok: false, reason: 'not-roster' };
	const at = new Date().toISOString();
	const r = await db
		.prepare(
			`INSERT OR IGNORE INTO av_leaders (rota, changed_at, changed_by) VALUES (?, ?, 'hub')
			 RETURNING id`
		)
		.bind(row.rota, at)
		.first<{ id: number }>();
	if (!r) return { ok: false, reason: 'exists' };
	await mirrorAdd(db, row.rota, at, by).run();
	await audit(db, by, 'av.leader.add', { id: Number(r.id) });
	return { ok: true, id: Number(r.id) };
}

/** An admin takes an AV leader off the list: archived, never deleted. Audit: the row id only. */
export async function removeLeader(db: D1Database, id: number, by: string): Promise<LeaderEdit> {
	const at = new Date().toISOString();
	const r = await db
		.prepare(
			`UPDATE av_leaders SET archived_at = ?1, changed_at = ?1, changed_by = 'hub'
			 WHERE id = ?2 AND archived_at IS NULL RETURNING id, rota`
		)
		.bind(at, id)
		.first<{ id: number; rota: string }>();
	if (!r) return { ok: false, reason: 'missing' };
	await mirrorRemove(db, String(r.rota), at, by).run();
	await audit(db, by, 'av.leader.remove', { id });
	return { ok: true, id };
}
