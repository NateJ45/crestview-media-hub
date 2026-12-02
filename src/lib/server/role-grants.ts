// Roles an admin grants in the app (table role_grants, migrations/0012). They add to the
// Sheet's roles and never remove one. Revoking keeps the row, so the history stays.
// Managed on /admin/people/roles; read on every request by viewer.ts (sign-in-access.ts).
// A live grant also lets its holder sign in when they are not on the rota (migrations/0017
// keeps the name typed for someone off the Roster): taking the last one away ends access.
import type { Person } from '#lib/rota-types.js';
import { isGrantRole, type GrantRole } from './access.js';
import { isYouthGrantRole } from '#lib/capabilities.js';
import { audit } from './db.js';
import { youthAccountOn } from './hub-settings.js';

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
	/** Name typed for someone off the Roster (kind 'email'); null otherwise. */
	name: string | null;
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
	name: string | null;
}

const toGrant = (r: GrantRow): Grant => ({
	id: r.id,
	subject: r.subject,
	kind: r.kind,
	role: r.role,
	grantedBy: r.granted_by,
	grantedAt: r.granted_at,
	revokedBy: r.revoked_by,
	revokedAt: r.revoked_at,
	name: r.name ?? null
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

/** The name given to someone off the Roster, from their newest live email grant. */
export async function grantNameFor(db: D1Database, email: string): Promise<string | null> {
	const r = await db
		.prepare(
			`SELECT name FROM role_grants WHERE kind = 'email' AND subject = ? AND revoked_at IS NULL
			 AND name IS NOT NULL ORDER BY granted_at DESC, id DESC LIMIT 1`
		)
		.bind(norm(email))
		.first<{ name: string | null }>();
	return r?.name ?? null;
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
	| { ok: true; grant: Grant }
	| { ok: false; reason: 'bad-role' | 'bad-subject' | 'exists' | 'youth-off' };

export async function grantRole(
	db: D1Database,
	input: { subject: string; kind: GrantKind; role: unknown; name?: string | null },
	by: string,
	now = new Date()
): Promise<GrantOutcome> {
	if (!isGrantRole(input.role)) return { ok: false, reason: 'bad-role' };
	// The youth roles exist only while the hub setting "Youth account" is on.
	if (isYouthGrantRole(input.role) && !(await youthAccountOn(db)))
		return { ok: false, reason: 'youth-off' };
	const subject = norm(input.subject);
	if (!subject || subject.length > 254 || (input.kind !== 'rota' && input.kind !== 'email')) {
		return { ok: false, reason: 'bad-subject' };
	}
	const name = input.kind === 'email' ? input.name?.trim().slice(0, 80) || null : null;
	const live = await db
		.prepare(
			`SELECT id FROM role_grants WHERE kind = ? AND subject = ? AND role = ? AND revoked_at IS NULL`
		)
		.bind(input.kind, subject, input.role)
		.first();
	if (live) return { ok: false, reason: 'exists' };
	const row = await db
		.prepare(
			`INSERT INTO role_grants (subject, kind, role, granted_by, granted_at, name)
			 VALUES (?, ?, ?, ?, ?, ?) RETURNING *`
		)
		.bind(subject, input.kind, input.role, by, now.toISOString(), name)
		.first<GrantRow>();
	// An email grant's subject is a real address: the audit keeps the name and role only.
	await audit(db, by, 'role.grant', {
		subject: input.kind === 'email' ? (name ?? 'someone off the rota') : subject,
		kind: input.kind,
		role: input.role
	});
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
