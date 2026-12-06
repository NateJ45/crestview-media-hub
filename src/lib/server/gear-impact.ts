// Booth map slice 7, reads only: "If this is out" for a gear item or a fault, and the "Worth
// replacing?" list on the map editor. Nothing here writes, and nothing names a person.
import {
	impactOf,
	rankReplacing,
	type Impact,
	type ReplaceFacts,
	type ReplaceRow
} from '#lib/gear-impact.js';
import { viewAs, type ViewMap } from '#lib/gear-map.js';
import { getViewMap, mapLinksFor, mapsForGear } from '#lib/server/gear-maps.js';

const DAY_MS = 86_400_000;

/** One line per live map that holds this item (usually one). */
export async function impactForGear(
	db: D1Database,
	gearId: string
): Promise<(Impact & { mapId: string; mapName: string })[]> {
	const maps = await mapsForGear(db, gearId);
	const out: (Impact & { mapId: string; mapName: string })[] = [];
	for (const m of maps) {
		const view = await getViewMap(db, m.id);
		if (view) out.push({ ...impactOf(view, m.boxId), mapId: m.id, mapName: m.name });
	}
	return out;
}

/** The line for each gear id that is on a live signal map (each map is read once). */
export async function impactLinesFor(
	db: D1Database,
	gearIds: string[]
): Promise<Record<string, string>> {
	const links = await mapLinksFor(db, gearIds);
	const byMap = new Map<string, string[]>();
	for (const [gear, l] of Object.entries(links))
		byMap.set(l.map, [...(byMap.get(l.map) ?? []), gear]);
	const out: Record<string, string> = {};
	// The maps are read together, not one after another.
	const views = await Promise.all(
		[...byMap].map(async ([mapId, gears]) => ({ gears, view: await getViewMap(db, mapId) }))
	);
	for (const { gears, view } of views) {
		if (!view) continue;
		for (const g of gears) out[g] = impactOf(view, links[g].box).line;
	}
	return out;
}

/** The "Worth replacing?" rows for one map: today's boxes with fault or age facts. */
export async function replacementRows(
	db: D1Database,
	map: ViewMap,
	now = new Date()
): Promise<ReplaceRow[]> {
	const today = viewAs(map, 'today');
	const boxes = today.boxes.filter((b) => b.gearId && b.gear);
	const ids = [...new Set(boxes.map((b) => b.gearId))];
	if (!ids.length) return [];
	const marks = ids.map(() => '?').join(',');
	const since = new Date(now.getTime() - 365 * DAY_MS).toISOString();
	const [faults, years] = await Promise.all([
		db
			.prepare(
				`SELECT gear_id AS id,
				        SUM(CASE WHEN state != 'fixed' THEN 1 ELSE 0 END) AS open_n,
				        SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS recent_n
				 FROM faults WHERE archived_at IS NULL AND gear_id IN (${marks}) GROUP BY gear_id`
			)
			.bind(since, ...ids)
			.all<{ id: string; open_n: number; recent_n: number }>(),
		db
			.prepare(`SELECT id, installed_year FROM gear WHERE id IN (${marks})`)
			.bind(...ids)
			.all<{ id: string; installed_year: number | null }>()
	]);
	const f = new Map(faults.results.map((r) => [r.id, r]));
	const y = new Map(years.results.map((r) => [r.id, r.installed_year]));
	const facts: ReplaceFacts[] = boxes.map((b) => ({
		boxId: b.id,
		gearId: b.gearId,
		name: b.gear?.name ?? b.label,
		openFaults: f.get(b.gearId)?.open_n ?? 0,
		recentFaults: f.get(b.gearId)?.recent_n ?? 0,
		installedYear: y.get(b.gearId) ?? null,
		downstream: impactOf(map, b.id).names.length
	}));
	return rankReplacing(facts, now.getUTCFullYear());
}
