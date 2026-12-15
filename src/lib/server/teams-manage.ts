// Add, rename, retire and bring back a team (docs/TEAMS-AS-DATA-AUDIT.md Part 3, slice 8). The one
// place that writes the `teams` and `team_features` tables, behind the `teams.manage` capability
// (an admin or an AV leader, never a team's own leader). Retire, never delete: a retired team's
// row, members, jobs and past rows all stay, it just leaves the pickers and its roles read as no
// role (`isTeamRole`), so "Bring back" gives everything back. The four built-in teams cannot be
// retired. Nothing here emails anyone or touches the rota.
import { can, type AnyRole } from '#lib/capabilities.js';
import { NEW_TEAM_FEATURES } from '#lib/team-features.js';
import { TEAM_IDS } from '#lib/teams.js';
import { audit } from './db.js';

export type ManageResult =
	| { ok: true; key: string }
	| {
			ok: false;
			reason: 'forbidden' | 'bad-key' | 'bad-name' | 'exists' | 'unknown' | 'built-in';
	  };

/** Lower-case letters, digits and hyphens, starting with a letter: it is in URLs and role names. */
export const TEAM_KEY = /^[a-z][a-z0-9-]{1,23}$/;
const RESERVED = new Set(['team', 'leaders', 'everyone', 'all', 'new', 'admin', 'none']);

const clean = (s: unknown, max: number) =>
	typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const may = (roles: readonly AnyRole[]) => can(roles, 'teams.manage');
const builtIn = (key: string) => (TEAM_IDS as readonly string[]).includes(key);

/** The tables a running Worker keeps copies of: a write that skips `env.DB` must bump them. */
const bump = (db: D1Database, name: string) =>
	db
		.prepare(
			`INSERT INTO data_version (name, v) VALUES (?1, 1) ON CONFLICT (name) DO UPDATE SET v = v + 1`
		)
		.bind(name);

export interface NewTeam {
	key: string;
	name: string;
	/** The switcher's name; empty = use `name`. */
	workspaceName?: string;
	tone?: string;
	icon?: string;
	line?: string;
}

/** A new team starts with `base` and `seats` (a member's usual parts, a leader's own rota). */
export async function createTeam(
	db: D1Database,
	by: string,
	roles: readonly AnyRole[],
	t: NewTeam
): Promise<ManageResult> {
	if (!may(roles)) return { ok: false, reason: 'forbidden' };
	const key = clean(t.key, 24).toLowerCase();
	if (!TEAM_KEY.test(key) || RESERVED.has(key)) return { ok: false, reason: 'bad-key' };
	const name = clean(t.name, 40);
	if (!name) return { ok: false, reason: 'bad-name' };
	if (await db.prepare(`SELECT 1 FROM teams WHERE key = ?`).bind(key).first())
		return { ok: false, reason: 'exists' };
	const at = new Date().toISOString();
	const max = await db.prepare(`SELECT max(sort) AS m FROM teams`).first<{ m: number | null }>();
	await db.batch([
		db
			.prepare(
				`INSERT INTO teams (key, name, workspace_name, line, tone, icon, sort, listed, changed_at, changed_by)
				 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, ?9)`
			)
			.bind(
				key,
				name,
				clean(t.workspaceName, 40),
				clean(t.line, 120),
				clean(t.tone, 20),
				clean(t.icon, 20),
				(max?.m ?? 0) + 10,
				at,
				by
			),
		...NEW_TEAM_FEATURES.map((f) =>
			db.prepare(`INSERT INTO team_features (team, feature) VALUES (?1, ?2)`).bind(key, f)
		),
		bump(db, 'teams'),
		bump(db, 'team_features')
	]);
	await audit(db, by, 'team.create', { team: key });
	return { ok: true, key };
}

/** Change the words of a team. The key never changes. */
export async function renameTeam(
	db: D1Database,
	by: string,
	roles: readonly AnyRole[],
	key: string,
	words: { name: string; workspaceName?: string }
): Promise<ManageResult> {
	if (!may(roles)) return { ok: false, reason: 'forbidden' };
	const name = clean(words.name, 40);
	if (!name) return { ok: false, reason: 'bad-name' };
	const res = await db
		.prepare(
			`UPDATE teams SET name = ?2, workspace_name = ?3, changed_at = ?4, changed_by = ?5 WHERE key = ?1`
		)
		.bind(key, name, clean(words.workspaceName, 40), new Date().toISOString(), by)
		.run();
	if (!res.meta.changes) return { ok: false, reason: 'unknown' };
	await bump(db, 'teams').run();
	await audit(db, by, 'team.rename', { team: key });
	return { ok: true, key };
}

async function setRetired(
	db: D1Database,
	by: string,
	roles: readonly AnyRole[],
	key: string,
	retire: boolean
): Promise<ManageResult> {
	if (!may(roles)) return { ok: false, reason: 'forbidden' };
	if (retire && builtIn(key)) return { ok: false, reason: 'built-in' };
	const at = new Date().toISOString();
	const res = await db
		.prepare(
			retire
				? `UPDATE teams SET retired_at = ?2, retired_by = ?3 WHERE key = ?1 AND retired_at IS NULL`
				: `UPDATE teams SET retired_at = NULL, retired_by = NULL WHERE key = ?1 AND retired_at IS NOT NULL`
		)
		.bind(...(retire ? [key, at, by] : [key]))
		.run();
	if (!res.meta.changes) {
		const exists = await db.prepare(`SELECT 1 FROM teams WHERE key = ?`).bind(key).first();
		return exists ? { ok: true, key } : { ok: false, reason: 'unknown' };
	}
	await bump(db, 'teams').run();
	await audit(db, by, retire ? 'team.retire' : 'team.bring-back', { team: key });
	return { ok: true, key };
}

export const retireTeam = (db: D1Database, by: string, roles: readonly AnyRole[], key: string) =>
	setRetired(db, by, roles, key, true);
export const bringBackTeam = (db: D1Database, by: string, roles: readonly AnyRole[], key: string) =>
	setRetired(db, by, roles, key, false);
