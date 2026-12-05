// Booth map editor: the pure steps the editor takes on a draft (docs/BOOTH-MAP-PLAN.md).
// Every step returns a new draft, so Undo is just the previous one. Nothing here talks to the
// server: Save sends the whole draft once, and the server checks it again.
import {
	BOX_DEFAULT,
	GRID,
	MAP_LIMITS,
	newPartId,
	snap,
	type LineKind,
	type MapBox,
	type MapInput,
	type MapLine,
	type PartStatus
} from './gear-map.js';

export type Draft = MapInput;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

const overlaps = (a: MapBox, b: Pick<MapBox, 'x' | 'y' | 'w' | 'h'>, gap = GRID) =>
	a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

/** The first free grid spot, reading left to right and top to bottom. */
export function freeSpot(d: Draft, w = BOX_DEFAULT.w, h = BOX_DEFAULT.h): { x: number; y: number } {
	for (let y = GRID * 2; y + h <= d.height; y += GRID * 2)
		for (let x = GRID * 2; x + w <= d.width; x += GRID * 2)
			if (!d.boxes.some((b) => overlaps(b, { x, y, w, h }))) return { x, y };
	return { x: GRID, y: GRID };
}

/** A new box for a gear item (`gearId`) or a plain label, put in the first free spot. */
export function addBox(
	d: Draft,
	what: { gearId?: string; label?: string; status?: PartStatus },
	id = newPartId()
): { draft: Draft; id: string } | null {
	if (d.boxes.length >= MAP_LIMITS.boxes) return null;
	const gearId = what.gearId ?? '';
	const label = (what.label ?? '').trim();
	if (!gearId && !label) return null;
	// One box for each gear item: a second would make "Show on the map" ambiguous.
	if (gearId && d.boxes.some((b) => b.gearId === gearId)) return null;
	const spot = freeSpot(d);
	const box: MapBox = {
		id,
		gearId,
		label: gearId ? '' : label,
		...spot,
		...BOX_DEFAULT,
		status: what.status ?? 'installed'
	};
	return { draft: { ...d, boxes: [...d.boxes, box] }, id };
}

/** Moves a box to a spot, snapped to the grid and kept inside the map. */
export function moveBoxTo(d: Draft, id: string, x: number, y: number): Draft {
	return {
		...d,
		boxes: d.boxes.map((b) =>
			b.id === id
				? {
						...b,
						x: clamp(snap(x), 0, Math.max(0, d.width - b.w)),
						y: clamp(snap(y), 0, Math.max(0, d.height - b.h))
					}
				: b
		)
	};
}

/** One grid step (or more) with the arrow keys or the Move buttons. */
export function nudgeBox(d: Draft, id: string, dx: number, dy: number): Draft {
	const b = d.boxes.find((x) => x.id === id);
	return b ? moveBoxTo(d, id, b.x + dx * GRID, b.y + dy * GRID) : d;
}

export function setBoxLabel(d: Draft, id: string, label: string): Draft {
	return {
		...d,
		boxes: d.boxes.map((b) => (b.id === id && !b.gearId ? { ...b, label } : b))
	};
}

/** Installed, planned or retiring. */
export function setBoxStatus(d: Draft, id: string, status: PartStatus): Draft {
	return { ...d, boxes: d.boxes.map((b) => (b.id === id ? { ...b, status } : b)) };
}

/** Which plan a planned or retiring box belongs to ('' for none). */
export function setBoxPlan(d: Draft, id: string, planId: string): Draft {
	return { ...d, boxes: d.boxes.map((b) => (b.id === id ? { ...b, planId } : b)) };
}

/** Wider or narrower by one grid step, within the limits. */
export function resizeBox(d: Draft, id: string, dw: number): Draft {
	return {
		...d,
		boxes: d.boxes.map((b) =>
			b.id === id
				? {
						...b,
						w: clamp(b.w + dw * GRID, MAP_LIMITS.minBox, Math.min(MAP_LIMITS.maxBox, d.width - b.x))
					}
				: b
		)
	};
}

/** Takes a box off the map with the lines that touch it. */
export function removeBox(d: Draft, id: string): Draft {
	return {
		...d,
		boxes: d.boxes.filter((b) => b.id !== id),
		lines: d.lines.filter((l) => l.from !== id && l.to !== id)
	};
}

/** A signal from one box to another. Null for the same box, a missing box, a repeat or too many. */
export function addLine(
	d: Draft,
	from: string,
	to: string,
	kind: LineKind,
	label: string,
	id = newPartId()
): { draft: Draft; id: string } | null {
	const has = (x: string) => d.boxes.some((b) => b.id === x);
	if (from === to || !has(from) || !has(to) || d.lines.length >= MAP_LIMITS.lines) return null;
	if (d.lines.some((l) => l.from === from && l.to === to && l.kind === kind)) return null;
	const line: MapLine = {
		id,
		from,
		to,
		kind,
		label: label.trim(),
		status: 'installed',
		fromPort: '',
		toPort: '',
		tag: ''
	};
	return { draft: { ...d, lines: [...d.lines, line] }, id };
}

export function updateLine(
	d: Draft,
	id: string,
	patch: Partial<
		Pick<MapLine, 'kind' | 'label' | 'status' | 'fromPort' | 'toPort' | 'tag' | 'planId'>
	>
): Draft {
	return { ...d, lines: d.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) };
}

/** Turns a line round (the other way is a different signal). */
export function reverseLine(d: Draft, id: string): Draft {
	return { ...d, lines: d.lines.map((l) => (l.id === id ? { ...l, from: l.to, to: l.from } : l)) };
}

export function removeLine(d: Draft, id: string): Draft {
	return { ...d, lines: d.lines.filter((l) => l.id !== id) };
}

/** The box under a point (for the end of a drag), the topmost first. */
export function boxAt(d: Draft, x: number, y: number): MapBox | null {
	for (let i = d.boxes.length - 1; i >= 0; i--) {
		const b = d.boxes[i];
		if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
	}
	return null;
}

/** An undo history of drafts: `push` after a change, `undo` to step back. */
export interface History {
	past: Draft[];
}
export const HISTORY_LIMIT = 60;
export const emptyHistory = (): History => ({ past: [] });
export const push = (h: History, d: Draft): History => ({
	past: [...h.past.slice(-(HISTORY_LIMIT - 1)), d]
});
export function undo(h: History): { history: History; draft: Draft } | null {
	const draft = h.past.at(-1);
	return draft ? { history: { past: h.past.slice(0, -1) }, draft } : null;
}

/** True when two drafts say the same thing (so Save stays off until something changes). */
export const sameDraft = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);
