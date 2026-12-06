// Booth map editor: the pure steps the editor takes on a draft (docs/BOOTH-MAP-PLAN.md).
// Every step returns a new draft, so Undo is just the previous one. Nothing here talks to the
// server: Save sends the whole draft once, and the server checks it again.
import {
	BOX_DEFAULT,
	GRID,
	LINE_KIND_INFO,
	LINE_KINDS,
	MAP_LIMITS,
	heightWithSockets,
	newPartId,
	snap,
	socketsOf,
	type GearPort,
	type LineKind,
	type MapBox,
	type MapInput,
	type MapLine,
	type PartStatus,
	type Point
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

// ---------------------------------------------------------------------------------------------
// Tidy (Phase 4): lay the wired boxes out by signal depth, sources left and outputs right.

/** Lines that join two different boxes the draft holds, nothing else. */
const wiredLines = (d: Draft) => {
	const ids = new Set(d.boxes.map((b) => b.id));
	return d.lines.filter((l) => l.from !== l.to && ids.has(l.from) && ids.has(l.to));
};

const segsCross = (p1: Point, p2: Point, p3: Point, p4: Point): boolean => {
	const o = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
	return o(p3, p4, p1) * o(p3, p4, p2) < 0 && o(p1, p2, p3) * o(p1, p2, p4) < 0;
};

/**
 * How many pairs of lines cross when each is drawn straight between its two box centres. Lines
 * that share a box never count. A rough measure, used to check that Tidy does not make a map worse.
 */
export function crossingCount(d: Draft): number {
	const mid = new Map(d.boxes.map((b) => [b.id, { x: b.x + b.w / 2, y: b.y + b.h / 2 }]));
	const ls = wiredLines(d);
	let n = 0;
	for (let i = 0; i < ls.length; i++)
		for (let j = i + 1; j < ls.length; j++) {
			const a = ls[i];
			const b = ls[j];
			if (a.from === b.from || a.from === b.to || a.to === b.from || a.to === b.to) continue;
			if (segsCross(mid.get(a.from)!, mid.get(a.to)!, mid.get(b.from)!, mid.get(b.to)!)) n++;
		}
	return n;
}

const TIDY_COL_GAP = GRID * 6;
const TIDY_ROW_GAP = GRID * 2;

/**
 * "Tidy": columns by signal depth (a box with nothing feeding it sits furthest left, an output
 * furthest right), rows ordered by a barycentre pass so lines cross less. A loop (a signal that
 * comes back round) is cut at the line that closes it, so this always ends. A box with no line
 * keeps its place, and the rest steer round it. Everything lands on the grid inside the map (the
 * map grows, within its limits, when the layout needs more room). `ports` makes boxes that show
 * sockets count as their taller height. Pure: returns a new draft.
 */
export function tidyLayout(d: Draft, ports: Record<string, GearPort[]> = {}): Draft {
	const ls = wiredLines(d);
	const wiredIds = new Set(ls.flatMap((l) => [l.from, l.to]));
	const fixed = d.boxes.filter((b) => !wiredIds.has(b.id));
	const wired = d.boxes.filter((b) => wiredIds.has(b.id));
	if (!wired.length) return d;
	const heightOf = (b: MapBox) =>
		b.gearId && ports[b.gearId] ? heightWithSockets(b.h, socketsOf(ports[b.gearId])) : b.h;
	const byId = new Map(d.boxes.map((b) => [b.id, b]));

	// 1. Cut loops: a depth-first walk ignores any line that points back at a box on the walk.
	const out = new Map<string, string[]>();
	for (const b of wired) out.set(b.id, []);
	for (const l of ls) out.get(l.from)!.push(l.to);
	const state = new Map<string, 1 | 2>();
	const forward: { from: string; to: string }[] = [];
	const walk = (id: string) => {
		state.set(id, 1);
		for (const to of out.get(id)!) {
			const s = state.get(to);
			if (s === 1) continue;
			forward.push({ from: id, to });
			if (!s) walk(to);
		}
		state.set(id, 2);
	};
	// Start from the boxes nothing feeds, left to right, then any box a loop left unvisited.
	const fed = new Set(ls.map((l) => l.to));
	const byPlace = [...wired].sort((a, b) => a.x - b.x || a.y - b.y);
	for (const b of byPlace) if (!fed.has(b.id) && !state.has(b.id)) walk(b.id);
	for (const b of byPlace) if (!state.has(b.id)) walk(b.id);

	// 2. Depth: the longest run of kept lines that reaches a box (they make a DAG).
	const depth = new Map<string, number>(wired.map((b) => [b.id, 0]));
	for (let pass = 0; pass <= wired.length; pass++) {
		let changed = false;
		for (const e of forward) {
			const want = depth.get(e.from)! + 1;
			if (want > depth.get(e.to)!) {
				depth.set(e.to, want);
				changed = true;
			}
		}
		if (!changed) break;
	}
	const cols: string[][] = [];
	for (const b of byPlace) (cols[depth.get(b.id)!] ??= []).push(b.id);
	const layers = cols.filter(Boolean);

	// 3. Rows: start from the current top-to-bottom order, then sweep by the mean row of the
	// neighbours in the layer before (down) and after (up).
	for (const layer of layers) layer.sort((a, b) => byId.get(a)!.y - byId.get(b)!.y);
	const rowOf = new Map<string, number>();
	for (const layer of layers) layer.forEach((id, i) => rowOf.set(id, i));
	const sweep = (layer: string[], useNext: boolean) => {
		const score = new Map(
			layer.map((id) => {
				const ns = forward
					.filter((e) => (useNext ? e.from === id : e.to === id))
					.map((e) => (useNext ? e.to : e.from));
				const mean = ns.length
					? ns.reduce((s, n) => s + rowOf.get(n)!, 0) / ns.length
					: rowOf.get(id)!;
				return [id, mean] as const;
			})
		);
		layer.sort((a, b) => score.get(a)! - score.get(b)! || rowOf.get(a)! - rowOf.get(b)!);
		layer.forEach((id, i) => rowOf.set(id, i));
	};
	for (let round = 0; round < 4; round++) {
		for (let i = 1; i < layers.length; i++) sweep(layers[i], false);
		for (let i = layers.length - 2; i >= 0; i--) sweep(layers[i], true);
	}

	// 4. Place: a column each, boxes stacked down it, steering round boxes that keep their place.
	const placed = new Map<string, { x: number; y: number }>();
	let x = GRID * 2;
	let maxX = 0;
	let maxY = 0;
	for (const layer of layers) {
		const colW = Math.max(...layer.map((id) => byId.get(id)!.w));
		let y = GRID * 2;
		for (const id of layer) {
			const b = byId.get(id)!;
			const h = heightOf(b);
			for (let guard = 0; guard <= fixed.length; guard++) {
				const hit = fixed.find(
					(f) =>
						x < f.x + f.w + GRID &&
						f.x < x + b.w + GRID &&
						y < f.y + heightOf(f) + GRID &&
						f.y < y + h + GRID
				);
				if (!hit) break;
				y = hit.y + heightOf(hit) + TIDY_ROW_GAP;
			}
			placed.set(id, { x, y });
			y += h + TIDY_ROW_GAP;
			maxY = Math.max(maxY, y);
		}
		maxX = Math.max(maxX, x + colW + GRID * 2);
		x += colW + TIDY_COL_GAP;
	}
	const width = clamp(Math.max(d.width, snap(maxX)), MAP_LIMITS.minSize, MAP_LIMITS.maxSize);
	const height = clamp(Math.max(d.height, snap(maxY)), MAP_LIMITS.minSize, MAP_LIMITS.maxSize);
	return {
		...d,
		width,
		height,
		boxes: d.boxes.map((b) => {
			const p = placed.get(b.id);
			if (!p) return b;
			return {
				...b,
				x: clamp(snap(p.x), 0, Math.max(0, width - b.w)),
				y: clamp(snap(p.y), 0, Math.max(0, height - heightOf(b)))
			};
		})
	};
}

// ---------------------------------------------------------------------------------------------
// New maps (Phase 4): where a new map starts.

export const MAP_STARTERS = ['blank', 'small-room', 'stream-rack'] as const;
export type MapStarter = (typeof MAP_STARTERS)[number];

const labelBox = (id: string, label: string, x: number, y: number): MapBox => ({
	id,
	gearId: '',
	label,
	x,
	y,
	...BOX_DEFAULT,
	status: 'installed'
});
const wire = (id: string, from: string, to: string, kind: LineKind, label = ''): MapLine => ({
	id,
	from,
	to,
	kind,
	label,
	status: 'installed',
	fromPort: '',
	toPort: '',
	tag: ''
});

/** The two starter layouts: label boxes with placeholder words and a few lines, no gear. */
const STARTER_PARTS: Record<
	Exclude<MapStarter, 'blank'>,
	{ boxes: [string, number, number][]; lines: [number, number, LineKind, string][] }
> = {
	'small-room': {
		boxes: [
			['Desk', 40, 120],
			['Stagebox', 40, 300],
			['Projector', 400, 120]
		],
		lines: [
			[1, 0, 'audio', 'Stage inputs'],
			[0, 2, 'video', '']
		]
	},
	'stream-rack': {
		boxes: [
			['Desk', 40, 120],
			['Switcher', 320, 120],
			['Stream PC', 600, 120]
		],
		lines: [
			[0, 2, 'audio', 'Mix'],
			[1, 2, 'video', 'Program']
		]
	}
};

/**
 * The two starter layouts: label boxes with placeholder words and a few lines, no gear. Ids are
 * fresh each time (a box id is unique across every map).
 */
export function starterLayout(
	which: MapStarter,
	newId: () => string = newPartId
): Pick<Draft, 'boxes' | 'lines'> {
	if (which === 'blank') return { boxes: [], lines: [] };
	const parts = STARTER_PARTS[which];
	const boxes = parts.boxes.map(([label, x, y]) => labelBox(newId(), label, x, y));
	const lines = parts.lines.map(([from, to, kind, label]) =>
		wire(newId(), boxes[from].id, boxes[to].id, kind, label)
	);
	return { boxes, lines };
}

/**
 * "Copy another map's layout": the boxes and lines of a map as a new draft with fresh ids. A box
 * for gear that is not in this room (`inRoom` says which gear ids are) becomes a label box named
 * for the gear, so the new map never points at kit that sits elsewhere. The name and room are the
 * new map's own: this returns only the layout.
 */
export function copyLayout(
	source: Pick<Draft, 'boxes' | 'lines'>,
	inRoom: (gearId: string) => boolean,
	gearName: (gearId: string) => string,
	newId: () => string = newPartId
): Pick<Draft, 'boxes' | 'lines'> {
	const ids = new Map<string, string>();
	const boxes = source.boxes.map((b) => {
		const id = newId();
		ids.set(b.id, id);
		const away = !!b.gearId && !inRoom(b.gearId);
		return {
			...b,
			id,
			gearId: away ? '' : b.gearId,
			label: away ? (gearName(b.gearId) || 'Box').slice(0, MAP_LIMITS.label) : b.label
		};
	});
	const lines = source.lines
		.filter((l) => ids.has(l.from) && ids.has(l.to))
		.map((l) => ({ ...l, id: newId(), from: ids.get(l.from)!, to: ids.get(l.to)! }));
	return { boxes, lines };
}
