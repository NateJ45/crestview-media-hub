// Who may sign in, from the hub: AV rota step A4 (docs/ROTA-MASTER-PLAN.md section 3a,
// docs/REFERENCE.md "AV rota in the hub" and "Accounts"). Tables: migration 0194. The only module
// that touches `av_leaders` and `av_access`.
//
// Setup C10 (the AV leaders) is a hub list. While the Worker secret AV_IN_HUB is off (and the hub
// has never been the master, av_overlap.hub_since) each pull copies it from the snapshot; once on,
// only admins change it on the Roles screen, audited by row id. `hub_on` records what the last pull
// saw, so sign-in (sign-in-access.ts) needs no env: on, `accessFor` reads the hub list and the
// av_people statuses; off, the Sheet mirror and Setup C10 as before. Deleting the secret puts
// sign-in back on the Sheet at the next pull.
//
// Sign-in is the one place a mistake locks people out, so every pull also compares: for every
// Roster row and every C10 name, the answer from D1 equals the answer from the snapshot. Counts
// only, never a name or an email. Archive, never delete.
import { accessFor, parseCoordinators, type Access } from './access.js';
import { audit } from './db.js';
import { splitCoordinators } from '#lib/coordinators.js';
import type { Person, Snapshot } from '#lib/rota-types.js';

export interface AvLeader {
	id: number;
	rota: string;
}

export interface AvAccessState {
	hubOn: boolean;
	checkedAt: string;
	checked: number;
	differ: number;
	cleanSince: string | null;
}

/** The AV leaders on the hub list, in name order. */
export async function listLeaders(db: D1Database): Promise<AvLeader[]> {
	const { results } = await db
		.prepare(`SELECT id, rota FROM av_leaders WHERE archived_at IS NULL ORDER BY lower(rota)`)
		.all<AvLeader>();
	return results.map((r) => ({ id: Number(r.id), rota: String(r.rota) }));
}

/** The hub list as Setup C10 text ("Nathan, Josh, Leslie"), for anything that reads C10. */
export const leadersText = (leaders: readonly AvLeader[]) => leaders.map((l) => l.rota).join(', ');

export async function readAvAccess(db: D1Database): Promise<AvAccessState | null> {
	const r = await db
		.prepare(`SELECT hub_on, checked_at, checked, differ, clean_since FROM av_access WHERE id = 1`)
		.first<Record<string, unknown>>();
	if (!r) return null;
	return {
		hubOn: Number(r.hub_on) === 1,
		checkedAt: String(r.checked_at ?? ''),
		checked: Number(r.checked),
		differ: Number(r.differ),
		cleanSince: (r.clean_since as string | null) ?? null
	};
}

/** True once the last pull saw AV_IN_HUB on: sign-in reads the hub. */
export async function hubSignIn(db: D1Database): Promise<boolean> {
	const r = await db
		.prepare(`SELECT hub_on FROM av_access WHERE id = 1`)
		.first<{ hub_on: number }>();
	return Number(r?.hub_on) === 1;
}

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
	guardian?: string;
};

/**
 * Someone on the Creative rota only (a hub contact record, creative-rota.ts) has no av_people row:
 * their mirror row, which `overlayCreative` writes, is who they are. Never a person on neither rota.
 */
function creativeOnly(mirror: Person | null): AccessPerson | null {
	if (!mirror?.creativeRota) return null;
	return {
		rota: mirror.rota,
		email: mirror.email,
		status: mirror.status,
		guardian: '',
		creativeRota: true
	};
}

/** Roster S (the Creative rota) is not an AV field: it comes from the mirror row of the same name. */
function asPerson(
	r: AvPersonRow,
	mirror: Pick<Person, 'rota' | 'creativeRota'> | null | undefined
) {
	const same = mirror && mirror.rota.trim().toLowerCase() === r.rota.trim().toLowerCase();
	return {
		rota: String(r.rota),
		email: String(r.email ?? ''),
		status: String(r.status ?? ''),
		guardian: String(r.guardian ?? ''),
		creativeRota: same ? !!mirror.creativeRota : false
	};
}

/**
 * Copy Setup C10 from the snapshot: a name C10 has and the list lacks gets a live row, a live row
 * C10 no longer names is archived. Only from the pull, only while the hub is not the master.
 */
export async function importLeaders(db: D1Database, c10: string | null | undefined, now: Date) {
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
					.bind(at, l.id)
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
					.bind(name, at)
			);
		}
	}
	if (writes.length) await db.batch(writes);
}

export type LeaderEdit =
	{ ok: true; id: number } | { ok: false; reason: 'off' | 'not-roster' | 'exists' | 'missing' };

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
	if (!(await hubSignIn(db))) return { ok: false, reason: 'off' };
	const row = await db
		.prepare(`SELECT rota FROM av_people WHERE lower(rota) = lower(?) AND archived_at IS NULL`)
		.bind(name.trim())
		.first<{ rota: string }>();
	if (!row) return { ok: false, reason: 'not-roster' };
	const r = await db
		.prepare(
			`INSERT OR IGNORE INTO av_leaders (rota, changed_at, changed_by) VALUES (?, ?, 'hub')
			 RETURNING id`
		)
		.bind(row.rota, new Date().toISOString())
		.first<{ id: number }>();
	if (!r) return { ok: false, reason: 'exists' };
	await audit(db, by, 'av.leader.add', { id: Number(r.id) });
	return { ok: true, id: Number(r.id) };
}

/** An admin takes an AV leader off the list: archived, never deleted. Audit: the row id only. */
export async function removeLeader(db: D1Database, id: number, by: string): Promise<LeaderEdit> {
	if (!(await hubSignIn(db))) return { ok: false, reason: 'off' };
	const r = await db
		.prepare(
			`UPDATE av_leaders SET archived_at = ?1, changed_at = ?1, changed_by = 'hub'
			 WHERE id = ?2 AND archived_at IS NULL RETURNING id`
		)
		.bind(new Date().toISOString(), id)
		.first<{ id: number }>();
	if (!r) return { ok: false, reason: 'missing' };
	await audit(db, by, 'av.leader.remove', { id });
	return { ok: true, id };
}

/** One answer as a comparable string: who matches the address, and what they get. */
function answerKey(a: Access | null, email: string): string {
	if (!a) return 'none';
	return [email.trim().toLowerCase(), a.role, a.onRota, a.name, [...a.roles].sort().join(',')].join(
		'|'
	);
}

function answer(person: AccessPerson | null | undefined, c10: string): string {
	if (!person || !person.email.trim()) {
		// No address of their own: the sign-in rule never matches them. A guardian signs in as
		// themselves, so the row only counts by its status and C10 standing.
		return person
			? ['no-email', person.status.trim().toLowerCase(), isLeader(person.rota, c10)].join('|')
			: 'none';
	}
	const a = accessFor({
		email: person.email,
		person,
		coordinatorsText: c10,
		adminEmailsText: '',
		grants: []
	});
	return answerKey(a, person.email);
}

const isLeader = (rota: string, c10: string) =>
	parseCoordinators(c10).includes(rota.trim().toLowerCase());

/**
 * For every Roster row and every C10 name (from the Sheet and from the hub), does the sign-in rule
 * answer the same from D1 (av_people, av_leaders) as from the snapshot? Grants, teams, guardians and
 * ADMIN_EMAILS are the same on both sides, so they are left out. Returns counts only.
 */
export async function compareAccess(
	db: D1Database,
	snap: Snapshot
): Promise<{ checked: number; differ: number }> {
	const [leaders, { results }] = await Promise.all([
		listLeaders(db),
		db
			.prepare(`SELECT rota, email, status, guardian FROM av_people WHERE archived_at IS NULL`)
			.all<AvPersonRow>()
	]);
	const hubC10 = leadersText(leaders);
	const sheetC10 = snap.setup?.coordinators ?? '';
	const sheet = new Map(snap.people.map((p) => [p.rota.trim().toLowerCase(), p]));
	const hub = new Map(results.map((r) => [String(r.rota).trim().toLowerCase(), r]));
	const names = new Set<string>([
		...sheet.keys(),
		...parseCoordinators(sheetC10),
		...leaders.map((l) => l.rota.trim().toLowerCase())
	]);
	let differ = 0;
	for (const n of names) {
		const s = sheet.get(n) ?? null;
		const h = hub.get(n);
		const fromSheet = answer(s, sheetC10);
		const fromHub = answer(h ? asPerson(h, s) : null, hubC10);
		if (fromSheet !== fromHub) differ++;
	}
	return { checked: names.size, differ };
}

/**
 * The sign-in part of every pull, after avCheck. Never throws. Records whether the hub is the
 * master for sign-in, copies C10 while it is not (and never was), then compares.
 */
export async function avAccessCheck(
	db: D1Database,
	snap: Snapshot,
	on: boolean,
	now = new Date()
): Promise<void> {
	try {
		const since = await db
			.prepare(`SELECT hub_since FROM av_overlap WHERE id = 1`)
			.first<{ hub_since: string | null }>();
		if (!on && !since?.hub_since) await importLeaders(db, snap.setup?.coordinators, now);
		const { checked, differ } = await compareAccess(db, snap);
		const at = now.toISOString();
		await db
			.prepare(
				`INSERT INTO av_access (id, hub_on, checked_at, checked, differ, clean_since)
				 VALUES (1, ?1, ?2, ?3, ?4, CASE WHEN ?4 = 0 THEN ?2 END)
				 ON CONFLICT (id) DO UPDATE SET hub_on = ?1, checked_at = ?2, checked = ?3, differ = ?4,
				   clean_since = CASE WHEN ?4 = 0 THEN coalesce(av_access.clean_since, ?2) END`
			)
			.bind(on ? 1 : 0, at, checked, differ)
			.run();
	} catch (e) {
		console.error('[av] sign-in check failed', (e as Error).message);
	}
}
