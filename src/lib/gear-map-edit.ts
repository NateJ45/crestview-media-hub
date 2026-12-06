// Booth map editor: the pure steps the editor takes on a draft (docs/BOOTH-MAP-PLAN.md).
// Every step returns a new draft, so Undo is just the previous one. Nothing here talks to the
// server: Save sends the whole draft once, and the server checks it again.
import {
	BOX_DEFAULT,
	GRID,
	LINE_KIND_INFO,
	LINE_KINDS,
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

/**
 * Moves a group by (dx, dy) map units. The whole group stays inside the map together, so its
 * shape never squashes against an edge. `snapped` (the default) puts the result on the grid; a
 * drag in progress passes false so the boxes follow the pointer, and snaps on drop.
 */
export function moveBoxesBy(
	d: Draft,
	ids: string[],
	dx: number,
	dy: number,
	snapped = true
): Draft {
	const set = new Set(ids);
	const group = d.boxes.filter((b) => set.has(b.id));
	if (!group.length) return d;
	const lo = { x: Math.min(...group.map((b) => b.x)), y: Math.min(...group.map((b) => b.y)) };
	const hi = {
		x: Math.max(...group.map((b) => b.x + b.w)),
		y: Math.max(...group.map((b) => b.y + b.h))
	};
	const fix = (n: number) => (snapped ? snap(n) : n);
	const mx = clamp(fix(dx), -lo.x, Math.max(-lo.x, d.width - hi.x));
	const my = clamp(fix(dy), -lo.y, Math.max(-lo.y, d.height - hi.y));
	return {
		...d,
		boxes: d.boxes.map((b) => (set.has(b.id) ? { ...b, x: b.x + mx, y: b.y + my } : b))
	};
}

/** One step (or more) for a whole group, with the arrow keys or the Move buttons. */
export const nudgeBoxes = (d: Draft, ids: string[], dx: number, dy: number): Draft =>
	moveBoxesBy(d, ids, dx * GRID, dy * GRID);

export type AlignEdge = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

const keepIn = (d: Draft, b: MapBox, x: number, y: number) => ({
	...b,
	x: clamp(snap(x), 0, Math.max(0, d.width - b.w)),
	y: clamp(snap(y), 0, Math.max(0, d.height - b.h))
});

/** Lines 2 or more boxes up on one edge or centre of the group, snapped and kept inside. */
export function alignBoxes(d: Draft, ids: string[], edge: AlignEdge): Draft {
	const set = new Set(ids);
	const g = d.boxes.filter((b) => set.has(b.id));
	if (g.length < 2) return d;
	const left = Math.min(...g.map((b) => b.x));
	const right = Math.max(...g.map((b) => b.x + b.w));
	const top = Math.min(...g.map((b) => b.y));
	const bottom = Math.max(...g.map((b) => b.y + b.h));
	return {
		...d,
		boxes: d.boxes.map((b) => {
			if (!set.has(b.id)) return b;
			switch (edge) {
				case 'left':
					return keepIn(d, b, left, b.y);
				case 'right':
					return keepIn(d, b, right - b.w, b.y);
				case 'center':
					return keepIn(d, b, (left + right) / 2 - b.w / 2, b.y);
				case 'top':
					return keepIn(d, b, b.x, top);
				case 'bottom':
					return keepIn(d, b, b.x, bottom - b.h);
				default:
					return keepIn(d, b, b.x, (top + bottom) / 2 - b.h / 2);
			}
		})
	};
}

/** Spaces 3 or more boxes evenly across (x) or down (y): the two outer ones stay, the gaps match. */
export function distributeBoxes(d: Draft, ids: string[], axis: 'x' | 'y'): Draft {
	const set = new Set(ids);
	const g = d.boxes.filter((b) => set.has(b.id));
	if (g.length < 3) return d;
	const pos = (b: MapBox) => (axis === 'x' ? b.x : b.y);
	const len = (b: MapBox) => (axis === 'x' ? b.w : b.h);
	const sorted = [...g].sort((a, b) => pos(a) - pos(b));
	const first = pos(sorted[0]);
	const last = pos(sorted[sorted.length - 1]) + len(sorted[sorted.length - 1]);
	const gap = (last - first - sorted.reduce((n, b) => n + len(b), 0)) / (sorted.length - 1);
	const at = new Map<string, number>();
	let cursor = first;
	for (const b of sorted) {
		at.set(b.id, cursor);
		cursor += len(b) + gap;
	}
	return {
		...d,
		boxes: d.boxes.map((b) => {
			const p = at.get(b.id);
			if (p === undefined) return b;
			return axis === 'x' ? keepIn(d, b, p, b.y) : keepIn(d, b, b.x, p);
		})
	};
}

/** Takes several boxes off the map with the lines that touch them. */
export function removeBoxes(d: Draft, ids: string[]): Draft {
	const set = new Set(ids);
	return {
		...d,
		boxes: d.boxes.filter((b) => !set.has(b.id)),
		lines: d.lines.filter((l) => !set.has(l.from) && !set.has(l.to))
	};
}

/** The boxes a rectangle (map units) touches. */
export function boxesIn(d: Draft, r: { x: number; y: number; w: number; h: number }): string[] {
	return d.boxes
		.filter((b) => b.x < r.x + r.w && r.x < b.x + b.w && b.y < r.y + r.h && r.y < b.y + b.h)
		.map((b) => b.id);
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
		tag: '',
		display: 'line',
		channels: 1
	};
	return { draft: { ...d, lines: [...d.lines, line] }, id };
}

export function updateLine(
	d: Draft,
	id: string,
	patch: Partial<
		Pick<
			MapLine,
			| 'kind'
			| 'label'
			| 'status'
			| 'fromPort'
			| 'toPort'
			| 'tag'
			| 'planId'
			| 'from'
			| 'to'
			| 'display'
			| 'channels'
		>
	>
): Draft {
	return { ...d, lines: d.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) };
}

/**
 * "Number the cables": fills every empty cable tag with "Audio 1", "Video 3" and so on, counting
 * per kind and carrying on after the highest number already used for that kind. Tags a person
 * wrote are never touched. One step, so one Undo.
 */
export function numberCables(d: Draft): { draft: Draft; count: number } {
	const next = new Map<LineKind, number>();
	for (const k of LINE_KINDS) {
		const re = new RegExp(`^${LINE_KIND_INFO[k].word} (\\d+)$`, 'i');
		let top = 0;
		for (const l of d.lines)
			if (l.kind === k) top = Math.max(top, Number(re.exec(l.tag.trim())?.[1] ?? 0));
		next.set(k, top + 1);
	}
	let count = 0;
	const lines = d.lines.map((l) => {
		if (l.tag.trim()) return l;
		const n = next.get(l.kind)!;
		next.set(l.kind, n + 1);
		count++;
		return { ...l, tag: `${LINE_KIND_INFO[l.kind].word} ${n}` };
	});
	return count ? { draft: { ...d, lines }, count } : { draft: d, count: 0 };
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

/** An undo history of drafts: `push` after a change, `undo` to step back, `redo` to step on. */
export interface History {
	past: Draft[];
	future: Draft[];
}
export const HISTORY_LIMIT = 60;
export const emptyHistory = (): History => ({ past: [], future: [] });
/** A new change: it goes on the past and clears whatever Redo held. */
export const push = (h: History, d: Draft): History => ({
	past: [...h.past.slice(-(HISTORY_LIMIT - 1)), d],
	future: []
});
/** Steps back. Pass the draft on screen so Redo can come back to it. */
export function undo(h: History, current?: Draft): { history: History; draft: Draft } | null {
	const draft = h.past.at(-1);
	if (!draft) return null;
	return {
		history: { past: h.past.slice(0, -1), future: current ? [...h.future, current] : h.future },
		draft
	};
}
export function redo(h: History, current: Draft): { history: History; draft: Draft } | null {
	const draft = h.future.at(-1);
	if (!draft) return null;
	return {
		history: {
			past: [...h.past.slice(-(HISTORY_LIMIT - 1)), current],
			future: h.future.slice(0, -1)
		},
		draft
	};
}

/**
 * Moves one end of a line onto another box. Null for the line's own other end, a missing box,
 * no change, or a line that is already there.
 */
export function reconnectLine(
	d: Draft,
	lineId: string,
	end: 'from' | 'to',
	boxId: string
): Draft | null {
	const l = d.lines.find((x) => x.id === lineId);
	if (!l || !d.boxes.some((b) => b.id === boxId)) return null;
	const next = { from: l.from, to: l.to, [end]: boxId };
	if (next.from === next.to || next[end] === l[end]) return null;
	const repeat = d.lines.some(
		(x) => x.id !== l.id && x.from === next.from && x.to === next.to && x.kind === l.kind
	);
	return repeat ? null : updateLine(d, lineId, next);
}

/** True when two drafts say the same thing (so Save stays off until something changes). */
export const sameDraft = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);
