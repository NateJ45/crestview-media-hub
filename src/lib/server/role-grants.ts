// Roles an admin grants in the app (table role_grants, migrations/0012). They add to the
// Sheet's roles and never remove one. Revoking keeps the row, so the history stays.
// Managed on /admin/people/roles; read on every request by viewer.ts.
import type { Person } from '#lib/rota-types.js';
import { isGrantRole, type GrantRole } from './access.js';
import { audit } from './db.js';

export type GrantKind = 'rota' | 'email';

export interface Grant {
	id: number;
	subject: string;
	kind: GrantKind;
	role: GrantRole;
	grantedBy: string;
	grantedAt: string;
	revokedBy: string | null;
	revokedAt: string | null;
}

interface GrantRow {
	id: number;
	subject: string;
	kind: GrantKind;
	role: GrantRole;
	granted_by: string;
	granted_at: string;
	revoked_by: string | null;
	revoked_at: string | null;
}

const toGrant = (r: GrantRow): Grant => ({
	id: r.id,
	subject: r.subject,
	kind: r.kind,
	role: r.role,
	grantedBy: r.granted_by,
	grantedAt: r.granted_at,
	revokedBy: r.revoked_by,
	revokedAt: r.revoked_at
});

const norm = (s: string) => s.trim().toLowerCase();

/** Live grants for one person, matched by rota name or email. */
export async function grantsFor(
	db: D1Database,
	person: Pick<Person, 'rota' | 'email'>
): Promise<GrantRole[]> {
	const { results } = await db
		.prepare(
			`SELECT DISTINCT role FROM role_grants WHERE revoked_at IS NULL
			 AND ((kind = 'rota' AND subject = ?) OR (kind = 'email' AND subject = ?))`
		)
		.bind(norm(person.rota), norm(person.email))
		.all<{ role: string }>();
	return results.map((r) => r.role).filter(isGrantRole);
}

/** Every grant, live first, newest first: the roles screen and its history. */
export async function listGrants(db: D1Database): Promise<Grant[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM role_grants ORDER BY (revoked_at IS NOT NULL), granted_at DESC, id DESC`
		)
		.all<GrantRow>();
	return results.map(toGrant);
}

export type GrantOutcome =
	{ ok: true; grant: Grant } | { ok: false; reason: 'bad-role' | 'bad-subject' | 'exists' };

export async function grantRole(
	db: D1Database,
	input: { subject: string; kind: GrantKind; role: unknown },
	by: string,
	now = new Date()
): Promise<GrantOutcome> {
	if (!isGrantRole(input.role)) return { ok: false, reason: 'bad-role' };
	const subject = norm(input.subject);
	if (!subject || subject.length > 254 || (input.kind !== 'rota' && input.kind !== 'email')) {
		return { ok: false, reason: 'bad-subject' };
	}
	const live = await db
		.prepare(
			`SELECT id FROM role_grants WHERE kind = ? AND subject = ? AND role = ? AND revoked_at IS NULL`
		)
		.bind(input.kind, subject, input.role)
		.first();
	if (live) return { ok: false, reason: 'exists' };
	const row = await db
		.prepare(
			`INSERT INTO role_grants (subject, kind, role, granted_by, granted_at)
			 VALUES (?, ?, ?, ?, ?) RETURNING *`
		)
		.bind(subject, input.kind, input.role, by, now.toISOString())
		.first<GrantRow>();
	await audit(db, by, 'role.grant', { subject, kind: input.kind, role: input.role });
	return { ok: true, grant: toGrant(row!) };
}

/** Ends a live grant. The row stays, marked with who ended it and when. */
export async function revokeGrant(
	db: D1Database,
	id: number,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE role_grants SET revoked_by = ?, revoked_at = ? WHERE id = ? AND revoked_at IS NULL`
		)
		.bind(by, now.toISOString(), id)
		.run();
	const changed = (r.meta?.changes ?? 0) > 0;
	if (changed) await audit(db, by, 'role.revoke', { id });
	return changed;
}
