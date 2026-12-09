// The worship band rota in the hub (foundations). Tables: migration 0200. This is the ONLY module
// that touches `band_*` tables (a spec scans src for it). Dark behind the hub setting `bandRota`:
// off, `overlayBand` sets no flag, so nobody is on the band rota and nothing else changes.
// - Members: Roster people with a band flag, mastered in `band_members` (like `creative_members`)
//   and laid onto the mirror's people by the pull (`overlayBand`, called beside `overlayCreative`).
// - Positions and templates: code defaults (src/lib/band.ts) until a leader's rows replace them.
// - Writes are one guarded statement naming what they leave (`expected`), archive never delete, and
//   an audit row of ids only, never a name or an email. Never a phone or any contact here.
import {
	DEFAULT_POSITIONS,
	DEFAULT_TEMPLATES,
	isPositionKind,
	isServiceKind,
	type BandPosition,
	type ServiceKind,
	type TemplateRow
} from '#lib/band.js';
import type { HubSettings } from '#lib/hub-settings.js';
import type { Person, Snapshot } from '#lib/rota-types.js';
import { audit } from './db.js';

/** Is the band rota switched on? Off is the default. */
export const bandOn = (s: Pick<HubSettings, 'bandRota'> | null | undefined): boolean =>
	s?.bandRota === true;

// ---------- members ----------

export interface BandMember {
	rota: string;
	since: string;
	maxPerMonth: string;
	services: string;
	note: string;
}

export interface BandState {
	/** Live members by rota name. */
	members: Set<string>;
	/** Every member row, archived included (rota name to archived_at). */
	memberRows: Map<string, string | null>;
}

export async function readBand(db: D1Database): Promise<BandState> {
	const r = await db
		.prepare(`SELECT rota, archived_at FROM band_members`)
		.all<{ rota: string; archived_at: string | null }>();
	const memberRows = new Map<string, string | null>();
	const members = new Set<string>();
	for (const m of r.results ?? []) {
		memberRows.set(m.rota, m.archived_at);
		if (!m.archived_at) members.add(m.rota);
	}
	return { members, memberRows };
}

/** Live members, oldest first. */
export async function listBandMembers(db: D1Database): Promise<BandMember[]> {
	const r = await db
		.prepare(
			`SELECT rota, since, max_per_month, services, note FROM band_members
			 WHERE archived_at IS NULL ORDER BY since, rota`
		)
		.all<{ rota: string; since: string; max_per_month: string; services: string; note: string }>();
	return (r.results ?? []).map((m) => ({
		rota: m.rota,
		since: m.since,
		maxPerMonth: m.max_per_month,
		services: m.services,
		note: m.note
	}));
}

export type MemberResult =
	{ ok: true; changed: boolean } | { ok: false; reason: 'not-roster' | 'stale'; now?: boolean };

/**
 * Put someone on the band rota or take them off. `expected` is what the caller saw (on or off):
 * a stale answer changes nothing and says what is held now. Only a person the Roster holds can be
 * added. Taking off archives the row; adding again revives it. The audit row carries the rota name
 * as an id would, never an email.
 */
export async function setBandMember(
	db: D1Database,
	i: { rota: string; on: boolean; expected: boolean; by: string; now?: Date }
): Promise<MemberResult> {
	const rota = i.rota.trim();
	const at = (i.now ?? new Date()).toISOString();
	const state = await readBand(db);
	const current = state.members.has(rota);
	if (current !== i.expected) return { ok: false, reason: 'stale', now: current };
	if (current === i.on) return { ok: true, changed: false };
	if (i.on) {
		const known = await db
			.prepare(`SELECT 1 AS x FROM people WHERE lower(trim(rota)) = ?`)
			.bind(rota.toLowerCase())
			.first();
		if (!known) return { ok: false, reason: 'not-roster' };
		const had = state.memberRows.has(rota);
		const res = had
			? await db
					.prepare(
						`UPDATE band_members SET archived_at = NULL, updated_at = ?1, updated_by = ?2
						 WHERE rota = ?3 AND archived_at IS NOT NULL`
					)
					.bind(at, i.by, rota)
					.run()
			: await db
					.prepare(
						`INSERT OR IGNORE INTO band_members (rota, since, updated_at, updated_by)
						 VALUES (?1, ?2, ?2, ?3)`
					)
					.bind(rota, at.slice(0, 10), i.by)
					.run();
		if (!(res.meta?.changes ?? 0)) {
			return { ok: false, reason: 'stale', now: (await readBand(db)).members.has(rota) };
		}
	} else {
		const res = await db
			.prepare(
				`UPDATE band_members SET archived_at = ?1, updated_at = ?1, updated_by = ?2
				 WHERE rota = ?3 AND archived_at IS NULL`
			)
			.bind(at, i.by, rota)
			.run();
		if (!(res.meta?.changes ?? 0)) {
			return { ok: false, reason: 'stale', now: (await readBand(db)).members.has(rota) };
		}
	}
	await audit(db, i.by, i.on ? 'band-member-add' : 'band-member-archive', { rota });
	return { ok: true, changed: true };
}

// ---------- positions and templates ----------

interface PositionRow {
	id: string;
	name: string;
	kind: string;
	sort: number;
	archived_at: string | null;
}

/**
 * The positions in use: the code defaults, each replaced by a stored row of the same id (renamed,
 * reordered or archived), plus any added by a leader. Archived ones are left out. Order by `sort`.
 */
export async function listPositions(db: D1Database): Promise<BandPosition[]> {
	const r = await db
		.prepare(`SELECT id, name, kind, sort, archived_at FROM band_positions`)
		.all<PositionRow>();
	const stored = new Map((r.results ?? []).map((p) => [p.id, p]));
	const out: BandPosition[] = [];
	for (const d of DEFAULT_POSITIONS) {
		const s = stored.get(d.id);
		if (!s) out.push(d);
		else if (!s.archived_at && isPositionKind(s.kind))
			out.push({ id: s.id, name: s.name, kind: s.kind, sort: s.sort });
		stored.delete(d.id);
	}
	for (const s of stored.values()) {
		if (!s.archived_at && isPositionKind(s.kind))
			out.push({ id: s.id, name: s.name, kind: s.kind, sort: s.sort });
	}
	return out.sort((a, b) => a.sort - b.sort);
}

/**
 * The usual band for a kind of service: the live rows when the table holds any for that kind,
 * else the code default (Traditional and special start with none).
 */
export async function listTemplate(db: D1Database, kind: ServiceKind): Promise<TemplateRow[]> {
	if (!isServiceKind(kind)) return [];
	const r = await db
		.prepare(
			`SELECT position_id, needed, optional FROM band_templates
			 WHERE kind = ? AND archived_at IS NULL ORDER BY position_id`
		)
		.bind(kind)
		.all<{ position_id: string; needed: number; optional: number }>();
	const rows = r.results ?? [];
	if (!rows.length) return [...DEFAULT_TEMPLATES[kind]];
	return rows.map((t) => ({
		positionId: t.position_id,
		needed: t.needed,
		optional: !!t.optional
	}));
}

// ---------- the overlay ----------

/** A stamp of the tables and the switch: the pull rewrites the mirror when it moves. */
export async function bandStamp(db: D1Database, on: boolean): Promise<string> {
	if (!on) return '';
	const r = await db
		.prepare(`SELECT count(*) || ':' || ifnull(max(updated_at), '') AS stamp FROM band_members`)
		.first<{ stamp: string }>();
	return `band:${r?.stamp ?? ''}`;
}

/**
 * Lay the band membership over a snapshot's people (in place), beside `overlayCreative`: a live
 * member gets `bandRota`, everyone else has it removed. With the switch off nobody has it.
 */
export function overlayBand(snap: Snapshot, state: BandState, on: boolean): Snapshot {
	for (const p of snap.people as Person[]) {
		if (on && state.members.has(p.rota)) p.bandRota = true;
		else delete p.bandRota;
	}
	return snap;
}
