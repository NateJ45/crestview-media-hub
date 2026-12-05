// The live booth maps, cut down for "Trace the signal" (src/lib/practice/trace-the-signal.ts):
// today's installed boxes by name and today's lines by kind word and label. Names of equipment
// only. Read only; the caller has already checked `practice.play` and `gear.read`.
import { boxName, LINE_KIND_INFO, viewAs } from '#lib/gear-map.js';
import type { TraceMap } from '#lib/practice/trace-the-signal.js';
import { getViewMap, listMaps } from '#lib/server/gear-maps.js';

export async function traceMaps(db: D1Database): Promise<TraceMap[]> {
	const maps = await listMaps(db, { kind: 'signal' });
	const out: TraceMap[] = [];
	for (const m of maps) {
		const view = await getViewMap(db, m.id);
		if (!view) continue;
		const today = viewAs(view, 'today');
		out.push({
			id: m.id,
			room: m.room,
			boxes: today.boxes.map((b) => ({ id: b.id, name: boxName(b) })),
			lines: today.lines.map((l) => ({
				from: l.from,
				to: l.to,
				kind: LINE_KIND_INFO[l.kind]?.word ?? 'Signal',
				label: l.label
			}))
		});
	}
	return out;
}
