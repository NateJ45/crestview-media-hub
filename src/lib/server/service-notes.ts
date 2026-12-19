// `service_notes`: a team's words for one service (docs/SERVICE-PAGE-PLAN.md section 3). This module is
// the only one that names the table. It writes the "be there by" time and a team's note; each write
// touches only its own column, so one never undoes the other. One guarded UPDATE on the version the caller saw: a stale
// write changes nothing. The band's call time lives in `band_services`, never here.
import { cleanNote } from '#lib/service-files.js';
import { cleanCallTime } from '#lib/service-times.js';
import { audit } from './db.js';
import { serviceHistoryRow } from './service-history-row.js';

export type NotesTeam = 'av' | 'creative' | 'worship';

export interface ServiceNote {
	note: string;
	callTime: string;
	version: number;
}

/** The rows for some services, as `<service id>|<team>` to the row. One query. */
export async function notesFor(
	db: D1Database,
	serviceIds: readonly string[]
): Promise<Map<string, ServiceNote>> {
	const out = new Map<string, ServiceNote>();
	if (!serviceIds.length) return out;
	const rows = await db
		.prepare(
			`SELECT service_id, team, note, call_time, version FROM service_notes
			 WHERE service_id IN (SELECT value FROM json_each(?1))`
		)
		.bind(JSON.stringify(serviceIds))
		.all<{ service_id: string; team: string; note: string; call_time: string; version: number }>();
	for (const r of rows.results ?? [])
		out.set(`${r.service_id}|${r.team}`, {
			note: r.note,
			callTime: r.call_time,
			version: r.version
		});
	return out;
}

export type CallTimeResult =
	{ ok: true; version: number } | { ok: false; reason: 'stale' | 'invalid' | 'no-service' };

/**
 * Set a team's "be there by" time for a service ('' clears it). `version` is what the caller saw
 * (0 when there was no row): a row that moved since, or one made by someone else meanwhile, makes
 * this a plain `stale` and changes nothing. The audit row carries ids only.
 */
export async function setCallTime(
	db: D1Database,
	i: {
		serviceId: string;
		team: NotesTeam;
		time: string;
		version: number;
		by: string;
		now?: Date;
	}
): Promise<CallTimeResult> {
	const clean = cleanCallTime(i.time);
	if (clean === null) return { ok: false, reason: 'invalid' };
	const exists = await db
		.prepare(`SELECT 1 AS x FROM services WHERE id = ?`)
		.bind(i.serviceId)
		.first();
	if (!exists) return { ok: false, reason: 'no-service' };
	const at = (i.now ?? new Date()).toISOString();
	const before = await db
		.prepare(`SELECT call_time FROM service_notes WHERE service_id = ? AND team = ?`)
		.bind(i.serviceId, i.team)
		.first<{ call_time: string }>();
	const res =
		i.version > 0
			? await db
					.prepare(
						`UPDATE service_notes SET call_time = ?1, version = version + 1, updated_at = ?2, updated_by = ?3
						 WHERE service_id = ?4 AND team = ?5 AND version = ?6`
					)
					.bind(clean, at, i.by, i.serviceId, i.team, i.version)
					.run()
			: await db
					.prepare(
						`INSERT INTO service_notes (service_id, team, call_time, version, updated_at, updated_by)
						 VALUES (?1, ?2, ?3, 1, ?4, ?5) ON CONFLICT (service_id, team) DO NOTHING`
					)
					.bind(i.serviceId, i.team, clean, at, i.by)
					.run();
	if (!(res.meta?.changes ?? 0)) return { ok: false, reason: 'stale' };
	const was = before?.call_time ?? '';
	if (was !== clean)
		await serviceHistoryRow(db, {
			at,
			who: i.by,
			serviceId: i.serviceId,
			team: i.team,
			field: 'callTime',
			was,
			is: clean
		}).run();
	await audit(db, i.by, 'service-call-time', { service: i.serviceId, team: i.team });
	return { ok: true, version: i.version + 1 };
}

export type NoteResult = CallTimeResult;

/**
 * Set a team's note for a service ('' clears it), on the version the caller saw. Touches only the
 * note column, so a call time set meanwhile survives. Audit carries ids only, never the words.
 */
export async function setNote(
	db: D1Database,
	i: { serviceId: string; team: NotesTeam; note: string; version: number; by: string; now?: Date }
): Promise<NoteResult> {
	const clean = cleanNote(i.note);
	if (clean === null) return { ok: false, reason: 'invalid' };
	const exists = await db
		.prepare(`SELECT 1 AS x FROM services WHERE id = ?`)
		.bind(i.serviceId)
		.first();
	if (!exists) return { ok: false, reason: 'no-service' };
	const at = (i.now ?? new Date()).toISOString();
	const res =
		i.version > 0
			? await db
					.prepare(
						`UPDATE service_notes SET note = ?1, version = version + 1, updated_at = ?2, updated_by = ?3
						 WHERE service_id = ?4 AND team = ?5 AND version = ?6`
					)
					.bind(clean, at, i.by, i.serviceId, i.team, i.version)
					.run()
			: await db
					.prepare(
						`INSERT INTO service_notes (service_id, team, note, version, updated_at, updated_by)
						 VALUES (?1, ?2, ?3, 1, ?4, ?5) ON CONFLICT (service_id, team) DO NOTHING`
					)
					.bind(i.serviceId, i.team, clean, at, i.by)
					.run();
	if (!(res.meta?.changes ?? 0)) return { ok: false, reason: 'stale' };
	await audit(db, i.by, 'service-note', { service: i.serviceId, team: i.team });
	return { ok: true, version: i.version + 1 };
}
