// Shot spots in D1 (docs/CREATIVE-TOOLS-PLAN.md part 1, docs/REFERENCE.md "Shot spots"). A shots map is a
// booth map of kind 'shots', saved whole through saveMap; the spot details are `shot_spots`
// (migration 0149), keyed by box id, and a shoot's chosen spots are `shoot_spots` (archive,
// never delete). Routes check `shoots.read` / `shoots.manage` first and pass the rota name as
// `by`. Nothing goes to the Sheet, nobody is emailed, audit rows hold ids and counts only.
// Sample pictures are library ids; only public-ready ones (release, approver, no under-18 hold)
// are ever drawn, checked again on every read.
import type { MapInput, MapProblems, MapSummary } from '#lib/gear-map.js';
import {
	cleanSpots,
	defaultSpot,
	SPOT_TAGS,
	type SpotDetails,
	type SpotJob,
	type SpotProblems,
	type SpotTag,
	type SpotType
} from '#lib/shot-spots.js';
import { audit } from './db.js';
import { getMap, listMaps, saveMap } from './gear-maps.js';
import type { GearPhoto } from './gear.js';
import { getMediaMany, isPublicReady, listMedia, mediaImage } from './media.js';

export interface ShotMap {
	id: string;
	name: string;
	room: string;
	width: number;
	height: number;
	updatedAt: string;
	boxes: { id: string; label: string; x: number; y: number; w: number; h: number }[];
	spots: Record<string, SpotDetails>;
}

export interface SamplePhoto extends GearPhoto {
	id: string;
}

interface SpotRow {
	box_id: string;
	type: string;
	job: string;
	lens: string;
	light: string;
	note: string;
	samples: string;
	tags: string;
}

const toSpot = (r: SpotRow): SpotDetails => {
	let samples: string[] = [];
	try {
		const v = JSON.parse(r.samples);
		if (Array.isArray(v)) samples = v.map(String).slice(0, 3);
	} catch {
		samples = [];
	}
	return {
		type: r.type as SpotType,
		job: r.job as SpotJob,
		lens: r.lens,
		light: r.light,
		note: r.note,
		samples,
		tags: r.tags.split(',').filter((t): t is SpotTag => SPOT_TAGS.includes(t as SpotTag))
	};
};

/** Every live shots map, by room. */
export function listShotMaps(db: D1Database): Promise<MapSummary[]> {
	return listMaps(db, { kind: 'shots' });
}

/** One live shots map with each box's details (a box with none is a plain spot). */
export async function getShotMap(db: D1Database, id: string): Promise<ShotMap | null> {
	const map = await getMap(db, id);
	if (!map || map.kind !== 'shots') return null;
	const { results } = await db
		.prepare(
			`SELECT box_id, type, job, lens, light, note, samples, tags FROM shot_spots WHERE map_id = ?`
		)
		.bind(id)
		.all<SpotRow>();
	const rows = new Map(results.map((r) => [r.box_id, r]));
	const spots: Record<string, SpotDetails> = {};
	for (const b of map.boxes) {
		const r = rows.get(b.id);
		spots[b.id] = r ? toSpot(r) : defaultSpot();
	}
	return {
		id: map.id,
		name: map.name,
		room: map.room,
		width: map.width,
		height: map.height,
		updatedAt: map.updatedAt,
		boxes: map.boxes.map(({ id, label, x, y, w, h }) => ({ id, label, x, y, w, h })),
		spots
	};
}

/** The public-ready pictures among `ids`, keyed by library id. Anything else is simply left out. */
export async function samplePhotos(
	db: D1Database,
	ids: Iterable<string>
): Promise<Record<string, SamplePhoto>> {
	const out: Record<string, SamplePhoto> = {};
	for (const [id, m] of await getMediaMany(db, ids))
		if (m.kind === 'image' && isPublicReady(m)) out[id] = { id, ...mediaImage(m) };
	return out;
}

/** Pictures a leader may pick as samples: public-ready library photos, newest first. */
export async function samplePicker(db: D1Database, limit = 48): Promise<SamplePhoto[]> {
	const ready = (await listMedia(db, { filter: 'ready', kind: 'image' })).filter(isPublicReady);
	return ready.slice(0, limit).map((m) => ({ id: m.id, ...mediaImage(m) }));
}

export type ShotMapWrite =
	| { ok: true; id: string; updatedAt: string }
	| { ok: false; problems: MapProblems; spotProblems?: SpotProblems }
	| { ok: false; missing: true }
	| { ok: false; stale: true };

/**
 * Save a whole shots map and its spot details: new when `id` is empty, else the live shots map
 * `id`, guarded by `expected`. Walk lines are not built yet, so a shots map carries no lines.
 * Sample pictures must be public-ready at the moment of saving.
 */
export async function saveShotMap(
	db: D1Database,
	by: string,
	id: string,
	input: MapInput,
	rawSpots: unknown,
	expected: string,
	now = new Date()
): Promise<ShotMapWrite> {
	if (id) {
		const existing = await getMap(db, id);
		if (!existing || existing.kind !== 'shots') return { ok: false, missing: true };
	}
	const spots = cleanSpots(
		input.boxes.map((b) => b.id),
		rawSpots
	);
	if (!spots.ok)
		return {
			ok: false,
			problems: { boxes: 'One of the spots needs a change.' },
			spotProblems: spots.problems
		};
	const wanted = [...new Set(Object.values(spots.spots).flatMap((s) => s.samples))];
	if (wanted.length) {
		const ready = await samplePhotos(db, wanted);
		const bad = Object.entries(spots.spots).filter(([, s]) => s.samples.some((x) => !ready[x]));
		if (bad.length)
			return {
				ok: false,
				problems: { boxes: 'A sample picture is not cleared for showing.' },
				spotProblems: Object.fromEntries(
					bad.map(([box]) => [box, 'Pick sample pictures that are cleared for showing.'])
				)
			};
	}
	const saved = await saveMap(db, by, id, { ...input, kind: 'shots', lines: [] }, expected, now);
	if (!saved.ok) return saved;
	const at = now.toISOString();
	const stmts = Object.entries(spots.spots).map(([box, s]) =>
		db
			.prepare(
				`INSERT INTO shot_spots (box_id, map_id, type, job, lens, light, note, samples, tags, updated_by, updated_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				 ON CONFLICT (box_id) DO UPDATE SET type = excluded.type, job = excluded.job, lens = excluded.lens,
				   light = excluded.light, note = excluded.note, samples = excluded.samples, tags = excluded.tags,
				   updated_by = excluded.updated_by, updated_at = excluded.updated_at
				 WHERE map_id = excluded.map_id`
			)
			.bind(
				box,
				saved.id,
				s.type,
				s.job,
				s.lens,
				s.light,
				s.note,
				JSON.stringify(s.samples),
				s.tags.join(','),
				by,
				at
			)
	);
	if (stmts.length) await db.batch(stmts);
	await audit(db, by, 'shots.map.spots', {
		id: saved.id,
		spots: Object.values(spots.spots).filter((s) => s.type === 'spot').length,
		keepClear: Object.values(spots.spots).filter((s) => s.type === 'keep-clear').length
	});
	return saved;
}

export interface ShootSpots {
	mapId: string;
	mapName: string;
	room: string;
	spots: { id: string; name: string; job: SpotJob }[];
}

/** The chosen spots for each of `shootIds` that has any (live spots on live shots maps only). */
export async function spotsForShoots(
	db: D1Database,
	shootIds: string[]
): Promise<Record<string, ShootSpots>> {
	const out: Record<string, ShootSpots> = {};
	const ids = [...new Set(shootIds)].filter(Boolean);
	for (let i = 0; i < ids.length; i += 50) {
		const chunk = ids.slice(i, i + 50);
		const { results } = await db
			.prepare(
				`SELECT ss.shoot_id, b.id AS box_id, b.label, m.id AS map_id, m.name, m.room,
				   COALESCE(sp.job, 'both') AS job, COALESCE(sp.type, 'spot') AS type
				 FROM shoot_spots ss
				 JOIN gear_map_boxes b ON b.id = ss.box_id AND b.archived_at IS NULL
				 JOIN gear_maps m ON m.id = b.map_id AND m.archived_at IS NULL AND m.kind = 'shots'
				 LEFT JOIN shot_spots sp ON sp.box_id = b.id
				 WHERE ss.archived_at IS NULL AND ss.shoot_id IN (${chunk.map(() => '?').join(',')})
				 ORDER BY ss.added_at, b.rowid`
			)
			.bind(...chunk)
			.all<{
				shoot_id: string;
				box_id: string;
				label: string;
				map_id: string;
				name: string;
				room: string;
				job: string;
				type: string;
			}>();
		for (const r of results) {
			if (r.type !== 'spot') continue;
			// One map per shoot: the first map's spots win (a shoot is in one room).
			const cur = (out[r.shoot_id] ??= {
				mapId: r.map_id,
				mapName: r.name,
				room: r.room,
				spots: []
			});
			if (cur.mapId === r.map_id)
				cur.spots.push({ id: r.box_id, name: r.label, job: r.job as SpotJob });
		}
	}
	return out;
}

/** The spot ids chosen for one shoot on one map. */
export async function chosenSpots(
	db: D1Database,
	shootId: string,
	mapId: string
): Promise<string[]> {
	const { results } = await db
		.prepare(
			`SELECT ss.box_id FROM shoot_spots ss JOIN gear_map_boxes b ON b.id = ss.box_id
			 WHERE ss.shoot_id = ? AND ss.archived_at IS NULL AND b.map_id = ? AND b.archived_at IS NULL`
		)
		.bind(shootId, mapId)
		.all<{ box_id: string }>();
	return results.map((r) => r.box_id);
}

export type SetSpotsOutcome =
	{ ok: true; count: number } | { ok: false; reason: 'shoot' | 'map' | 'spot' };
export const SET_SPOTS_WORDS: Record<Exclude<SetSpotsOutcome, { ok: true }>['reason'], string> = {
	shoot: 'That shoot is not open any more.',
	map: 'That spot map is not here any more.',
	spot: 'Pick spots from this map (keep-clear areas cannot be picked).'
};

/**
 * Sets the spots for a shoot on one map: those not picked are archived, new ones added. Spots the
 * shoot has on another map are archived too, since a shoot stands in one room.
 */
export async function setShootSpots(
	db: D1Database,
	by: string,
	shootId: string,
	mapId: string,
	boxIds: string[],
	now = new Date()
): Promise<SetSpotsOutcome> {
	const shoot = await db
		.prepare(`SELECT id FROM shoots WHERE id = ? AND status = 'open'`)
		.bind(shootId)
		.first();
	if (!shoot) return { ok: false, reason: 'shoot' };
	const map = await getShotMap(db, mapId);
	if (!map) return { ok: false, reason: 'map' };
	const want = [...new Set(boxIds)];
	const onMap = new Set(map.boxes.map((b) => b.id));
	if (want.some((b) => !onMap.has(b) || map.spots[b]?.type !== 'spot'))
		return { ok: false, reason: 'spot' };
	const at = now.toISOString();
	const stmts: D1PreparedStatement[] = [
		db
			.prepare(
				`UPDATE shoot_spots SET archived_at = ?, archived_by = ? WHERE shoot_id = ? AND archived_at IS NULL
				 ${want.length ? `AND box_id NOT IN (${want.map(() => '?').join(',')})` : ''}`
			)
			.bind(at, by, shootId, ...want)
	];
	for (const box of want)
		stmts.push(
			db
				.prepare(
					`INSERT INTO shoot_spots (id, shoot_id, box_id, added_by, added_at) VALUES (?, ?, ?, ?, ?)
					 ON CONFLICT DO NOTHING`
				)
				.bind(crypto.randomUUID(), shootId, box, by, at)
		);
	await db.batch(stmts);
	await audit(db, by, 'shoot.spots', { id: shootId, map: mapId, spots: want.length });
	return { ok: true, count: want.length };
}
