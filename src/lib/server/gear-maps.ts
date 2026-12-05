// Booth maps (D1 `gear_maps`, `gear_map_boxes`, `gear_map_lines`, migration 0139;
// docs/BOOTH-MAP-PLAN.md). App-owned: nothing goes to the Sheet and nobody is emailed. Routes
// check `gear.read` / `gear.manage` first and pass the rota name as `by`. One live map per
// room. A save is the whole map at once, guarded by the `updated_at` the editor loaded; a box or
// line left out is archived, never deleted. Audit rows hold ids and counts only.
import type { GearJob, GearKind, GearState } from '#lib/gear.js';
import {
	cleanMapInput,
	MAP_ID_RE,
	newPartId,
	type GearMap,
	type LineKind,
	type MapInput,
	type MapProblems,
	type MapSummary,
	type ViewMap
} from '#lib/gear-map.js';
import { audit } from './db.js';

interface MapRow {
	id: string;
	name: string;
	room: string;
	width: number;
	height: number;
	updated_at: string;
	updated_by: string;
}
interface BoxRow {
	id: string;
	gear_id: string;
	label: string;
	x: number;
	y: number;
	w: number;
	h: number;
}
interface LineRow {
	id: string;
	from_box: string;
	to_box: string;
	kind: string;
	label: string;
}

const MAP_COLS = 'id, name, room, width, height, updated_at, updated_by';
const newMapId = () => {
	const alphabet = '23456789abcdefghjkmnpqrstuvwxyz';
	return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => alphabet[b % 31]).join('');
};

/** Live maps, one per room, for the list page; `archived` for the archive view. */
export async function listMaps(
	db: D1Database,
	opts: { archived?: boolean } = {}
): Promise<MapSummary[]> {
	const { results } = await db
		.prepare(
			`SELECT m.id, m.name, m.room, m.updated_at,
			   (SELECT COUNT(*) FROM gear_map_boxes b WHERE b.map_id = m.id AND b.archived_at IS NULL) AS boxes,
			   (SELECT COUNT(*) FROM gear_map_lines l WHERE l.map_id = m.id AND l.archived_at IS NULL) AS lines
			 FROM gear_maps m WHERE m.archived_at IS ${opts.archived ? 'NOT NULL' : 'NULL'} ORDER BY m.room COLLATE NOCASE, m.name COLLATE NOCASE`
		)
		.all<{
			id: string;
			name: string;
			room: string;
			updated_at: string;
			boxes: number;
			lines: number;
		}>();
	return results.map((r) => ({
		id: r.id,
		name: r.name,
		room: r.room,
		boxes: r.boxes,
		lines: r.lines,
		updatedAt: r.updated_at
	}));
}

/** One live map as stored (the editor's copy). */
export async function getMap(db: D1Database, id: string): Promise<GearMap | null> {
	if (!MAP_ID_RE.test(id)) return null;
	const m = await db
		.prepare(`SELECT ${MAP_COLS} FROM gear_maps WHERE id = ? AND archived_at IS NULL`)
		.bind(id)
		.first<MapRow>();
	if (!m) return null;
	const [boxes, lines] = await Promise.all([
		db
			.prepare(
				`SELECT id, gear_id, label, x, y, w, h FROM gear_map_boxes
				 WHERE map_id = ? AND archived_at IS NULL ORDER BY rowid`
			)
			.bind(id)
			.all<BoxRow>(),
		db
			.prepare(
				`SELECT id, from_box, to_box, kind, label FROM gear_map_lines
				 WHERE map_id = ? AND archived_at IS NULL ORDER BY rowid`
			)
			.bind(id)
			.all<LineRow>()
	]);
	return {
		id: m.id,
		name: m.name,
		room: m.room,
		width: m.width,
		height: m.height,
		updatedAt: m.updated_at,
		updatedBy: m.updated_by,
		boxes: boxes.results.map((b) => ({
			id: b.id,
			gearId: b.gear_id,
			label: b.label,
			x: b.x,
			y: b.y,
			w: b.w,
			h: b.h
		})),
		lines: lines.results.map((l) => ({
			id: l.id,
			from: l.from_box,
			to: l.to_box,
			kind: l.kind as LineKind,
			label: l.label
		}))
	};
}

/** The viewer's copy: each gear box carries its item's live name, kind, job, state and photo. */
export async function getViewMap(db: D1Database, id: string): Promise<ViewMap | null> {
	const map = await getMap(db, id);
	if (!map) return null;
	const gearIds = [...new Set(map.boxes.map((b) => b.gearId).filter(Boolean))];
	const facts = new Map<
		string,
		{ name: string; kind: GearKind; job: GearJob | ''; state: GearState; photo: string }
	>();
	if (gearIds.length) {
		const { results } = await db
			.prepare(
				`SELECT id, name, kind, job, state, photo FROM gear
				 WHERE archived_at IS NULL AND id IN (${gearIds.map(() => '?').join(',')})`
			)
			.bind(...gearIds)
			.all<{ id: string; name: string; kind: string; job: string; state: string; photo: string }>();
		for (const g of results)
			facts.set(g.id, {
				name: g.name,
				kind: g.kind as GearKind,
				job: g.job as GearJob | '',
				state: g.state as GearState,
				photo: g.photo
			});
	}
	return {
		...map,
		boxes: map.boxes.map((b) => ({
			...b,
			gear: b.gearId ? (facts.get(b.gearId) ?? null) : null,
			gone: !!b.gearId && !facts.has(b.gearId)
		}))
	};
}

/** The id of the live map that holds this gear item, for "Show on the map". */
export async function mapsForGear(
	db: D1Database,
	gearId: string
): Promise<{ id: string; name: string; boxId: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT m.id, m.name, b.id AS box_id FROM gear_map_boxes b
			 JOIN gear_maps m ON m.id = b.map_id
			 WHERE b.gear_id = ? AND b.archived_at IS NULL AND m.archived_at IS NULL
			 ORDER BY m.name COLLATE NOCASE`
		)
		.bind(gearId)
		.all<{ id: string; name: string; box_id: string }>();
	return results.map((r) => ({ id: r.id, name: r.name, boxId: r.box_id }));
}

export type MapWrite =
	| { ok: true; id: string; updatedAt: string }
	| { ok: false; problems: MapProblems }
	| { ok: false; missing: true }
	/** Someone saved since this copy was loaded. */
	| { ok: false; stale: true };

/**
 * Save a whole map: new when `id` is empty, else the live map `id`, guarded by `expected` (the
 * `updatedAt` the editor loaded). Boxes and lines missing from `input` are archived.
 */
export async function saveMap(
	db: D1Database,
	by: string,
	id: string,
	input: MapInput,
	expected: string,
	now = new Date()
): Promise<MapWrite> {
	const r = cleanMapInput(input);
	if (!r.ok) return { ok: false, problems: r.problems };
	const v = r.value;
	const at = now.toISOString();

	// Gear boxes must name real gear (live or archived: the viewer says "Retired item").
	const gearIds = [...new Set(v.boxes.map((b) => b.gearId).filter(Boolean))];
	if (gearIds.length) {
		const { results } = await db
			.prepare(`SELECT id FROM gear WHERE id IN (${gearIds.map(() => '?').join(',')})`)
			.bind(...gearIds)
			.all<{ id: string }>();
		if (results.length !== gearIds.length)
			return { ok: false, problems: { boxes: 'A box names gear that is not on the list.' } };
	}

	let mapId = id;
	if (id) {
		if (!MAP_ID_RE.test(id)) return { ok: false, missing: true };
		const exists = await db
			.prepare(`SELECT id FROM gear_maps WHERE id = ? AND archived_at IS NULL`)
			.bind(id)
			.first();
		if (!exists) return { ok: false, missing: true };
	}
	// A room has one live map.
	const sameRoom = await db
		.prepare(`SELECT id FROM gear_maps WHERE room = ? AND archived_at IS NULL AND id <> ?`)
		.bind(v.room, id)
		.first();
	if (sameRoom) return { ok: false, problems: { room: 'That room already has a map.' } };

	// Box and line ids belong to one map: never take over another map's.
	const ids = [...v.boxes.map((b) => b.id), ...v.lines.map((l) => l.id)];
	const owned = new Map<string, string>();
	for (const table of ['gear_map_boxes', 'gear_map_lines']) {
		for (let i = 0; i < ids.length; i += 50) {
			const chunk = ids.slice(i, i + 50);
			const { results } = await db
				.prepare(`SELECT id, map_id FROM ${table} WHERE id IN (${chunk.map(() => '?').join(',')})`)
				.bind(...chunk)
				.all<{ id: string; map_id: string }>();
			for (const row of results) owned.set(row.id, row.map_id);
		}
	}
	if (ids.some((x) => owned.has(x) && owned.get(x) !== id))
		return { ok: false, problems: { boxes: 'Reload the page and try again.' } };

	if (id) {
		const done = await db
			.prepare(
				`UPDATE gear_maps SET name = ?, room = ?, width = ?, height = ?, updated_by = ?, updated_at = ?
				 WHERE id = ? AND updated_at = ? AND archived_at IS NULL`
			)
			.bind(v.name, v.room, v.width, v.height, by, at, id, expected)
			.run();
		if (!done.meta?.changes) return { ok: false, stale: true };
	} else {
		mapId = newMapId();
		while (await db.prepare(`SELECT id FROM gear_maps WHERE id = ?`).bind(mapId).first())
			mapId = newMapId();
		try {
			await db
				.prepare(
					`INSERT INTO gear_maps (id, name, room, width, height, created_by, created_at, updated_by, updated_at)
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
				)
				.bind(mapId, v.name, v.room, v.width, v.height, by, at, by, at)
				.run();
		} catch {
			// The unique index on live rooms: someone else added one at the same moment.
			return { ok: false, problems: { room: 'That room already has a map.' } };
		}
	}

	const stmts: D1PreparedStatement[] = [];
	for (const b of v.boxes)
		stmts.push(
			db
				.prepare(
					`INSERT INTO gear_map_boxes (id, map_id, gear_id, label, x, y, w, h) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
					 ON CONFLICT (id) DO UPDATE SET gear_id = excluded.gear_id, label = excluded.label,
					   x = excluded.x, y = excluded.y, w = excluded.w, h = excluded.h, archived_at = NULL
					 WHERE map_id = excluded.map_id`
				)
				.bind(b.id, mapId, b.gearId, b.label, b.x, b.y, b.w, b.h)
		);
	for (const l of v.lines)
		stmts.push(
			db
				.prepare(
					`INSERT INTO gear_map_lines (id, map_id, from_box, to_box, kind, label) VALUES (?, ?, ?, ?, ?, ?)
					 ON CONFLICT (id) DO UPDATE SET from_box = excluded.from_box, to_box = excluded.to_box,
					   kind = excluded.kind, label = excluded.label, archived_at = NULL
					 WHERE map_id = excluded.map_id`
				)
				.bind(l.id, mapId, l.from, l.to, l.kind, l.label)
		);
	for (const [table, keep] of [
		['gear_map_boxes', v.boxes.map((b) => b.id)],
		['gear_map_lines', v.lines.map((l) => l.id)]
	] as const)
		stmts.push(
			db
				.prepare(
					`UPDATE ${table} SET archived_at = ? WHERE map_id = ? AND archived_at IS NULL
					 ${keep.length ? `AND id NOT IN (${keep.map(() => '?').join(',')})` : ''}`
				)
				.bind(at, mapId, ...keep)
		);
	await db.batch(stmts);
	await audit(db, by, id ? 'gear.map.save' : 'gear.map.add', {
		id: mapId,
		boxes: v.boxes.length,
		lines: v.lines.length
	});
	return { ok: true, id: mapId, updatedAt: at };
}

/** Hides a map (its room is free for a new one), or brings it back if the room is still free. */
export async function setMapArchived(
	db: D1Database,
	by: string,
	id: string,
	archived: boolean,
	now = new Date()
): Promise<boolean> {
	try {
		const done = await db
			.prepare(
				`UPDATE gear_maps SET archived_at = ?, archived_by = ?, updated_by = ?, updated_at = ?
				 WHERE id = ? AND archived_at IS ${archived ? 'NULL' : 'NOT NULL'}`
			)
			.bind(archived ? now.toISOString() : null, archived ? by : null, by, now.toISOString(), id)
			.run();
		if (!done.meta?.changes) return false;
	} catch {
		return false;
	}
	await audit(db, by, archived ? 'gear.map.archive' : 'gear.map.unarchive', { id });
	return true;
}

export { newPartId };
