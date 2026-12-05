// The booth map: shapes, words and checks shared by the server and the pages. Pure, no bindings.
// docs/BOOTH-MAP-PLAN.md. A box is a gear item or a plain label; a line is a signal between two
// boxes. There are on purpose no fields for serial numbers, passwords, IP addresses or prices.
import { GEAR_ID_RE, type GearJob, type GearKind, type GearState } from './gear.js';

/** Snap grid, in map units. Everything the editor places is a multiple of this. */
export const GRID = 20;
export const BOX_DEFAULT = { w: 160, h: 60 } as const;

export const MAP_LIMITS = {
	name: 60,
	room: 40,
	label: 40,
	lineLabel: 30,
	boxes: 80,
	lines: 200,
	minSize: 600,
	maxSize: 3000,
	minBox: GRID * 4,
	maxBox: GRID * 16
};
export const MAP_DEFAULT_SIZE = { width: 1200, height: 800 } as const;

export const LINE_KINDS = ['audio', 'video', 'network', 'power', 'other'] as const;
export type LineKind = (typeof LINE_KINDS)[number];

/** Told apart by word and dash pattern, never by colour alone. `dash` is an SVG dasharray. */
export const LINE_KIND_INFO: Record<LineKind, { word: string; dash: string; sample: string }> = {
	audio: { word: 'Audio', dash: '', sample: 'solid' },
	video: { word: 'Video', dash: '12 6', sample: 'long dashes' },
	network: { word: 'Network', dash: '2 6', sample: 'dots' },
	power: { word: 'Power', dash: '14 5 2 5', sample: 'dash and dot' },
	other: { word: 'Other', dash: '5 5', sample: 'short dashes' }
};

export interface MapBox {
	id: string;
	/** A gear item's id, or empty for a plain label. */
	gearId: string;
	label: string;
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface MapLine {
	id: string;
	from: string;
	to: string;
	kind: LineKind;
	label: string;
}

/** What a gear box shows: read live from the gear list, never copied onto the map. */
export interface BoxGear {
	name: string;
	kind: GearKind;
	job: GearJob | '';
	state: GearState;
	/** `media:<id>` or empty. */
	photo: string;
}

export interface MapSummary {
	id: string;
	name: string;
	room: string;
	boxes: number;
	lines: number;
	updatedAt: string;
}

export interface GearMap {
	id: string;
	name: string;
	room: string;
	width: number;
	height: number;
	updatedAt: string;
	updatedBy: string;
	boxes: MapBox[];
	lines: MapLine[];
}

/** A map as the viewer draws it: boxes carry their gear item's live facts. */
export interface ViewBox extends MapBox {
	gear: BoxGear | null;
	/** The box names a gear item that is archived or gone. */
	gone: boolean;
}
export interface ViewMap extends Omit<GearMap, 'boxes'> {
	boxes: ViewBox[];
}

export interface MapInput {
	name: string;
	room: string;
	width: number;
	height: number;
	boxes: MapBox[];
	lines: MapLine[];
}

export type MapProblems = { [K in 'name' | 'room' | 'size' | 'boxes' | 'lines']?: string };

const ID_RE = /^[a-z0-9]{6,16}$/;
export const isMapPartId = (id: string) => ID_RE.test(id);
export const MAP_ID_RE = /^[23456789abcdefghjkmnpqrstuvwxyz]{6}$/;

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function newPartId(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(8));
	return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
export const snap = (n: number) => Math.round(n / GRID) * GRID;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Checks and tidies a whole map. Boxes are put on the grid and kept inside the map. */
export function cleanMapInput(
	input: MapInput
): { ok: true; value: MapInput } | { ok: false; problems: MapProblems } {
	const problems: MapProblems = {};
	const name = oneLine(input.name);
	const room = oneLine(input.room);
	if (!name) problems.name = 'Give the map a name.';
	else if (name.length > MAP_LIMITS.name) problems.name = 'Use a shorter name.';
	if (!room) problems.room = 'Say which room it is.';
	else if (room.length > MAP_LIMITS.room) problems.room = 'Use a shorter room name.';

	const width = snap(Number(input.width));
	const height = snap(Number(input.height));
	if (
		![width, height].every(
			(n) => Number.isFinite(n) && n >= MAP_LIMITS.minSize && n <= MAP_LIMITS.maxSize
		)
	)
		problems.size = `The map must be ${MAP_LIMITS.minSize} to ${MAP_LIMITS.maxSize} wide and high.`;

	const boxes: MapBox[] = [];
	const ids = new Set<string>();
	if (input.boxes.length > MAP_LIMITS.boxes) problems.boxes = `Up to ${MAP_LIMITS.boxes} boxes.`;
	for (const b of input.boxes.slice(0, MAP_LIMITS.boxes)) {
		const label = oneLine(b.label ?? '');
		const gearId = b.gearId ?? '';
		if (
			!ID_RE.test(b.id) ||
			ids.has(b.id) ||
			(gearId && !GEAR_ID_RE.test(gearId)) ||
			(!gearId && !label) ||
			label.length > MAP_LIMITS.label ||
			![b.x, b.y, b.w, b.h].every(Number.isFinite)
		) {
			problems.boxes ??= 'One of the boxes is not valid. Reload and try again.';
			continue;
		}
		ids.add(b.id);
		const w = clamp(snap(b.w), MAP_LIMITS.minBox, MAP_LIMITS.maxBox);
		const h = clamp(snap(b.h), MAP_LIMITS.minBox, MAP_LIMITS.maxBox);
		boxes.push({
			id: b.id,
			gearId,
			label: gearId ? '' : label,
			w,
			h,
			x: clamp(snap(b.x), 0, Math.max(0, width - w)),
			y: clamp(snap(b.y), 0, Math.max(0, height - h))
		});
	}

	const lines: MapLine[] = [];
	const lineIds = new Set<string>();
	const pairs = new Set<string>();
	if (input.lines.length > MAP_LIMITS.lines) problems.lines = `Up to ${MAP_LIMITS.lines} lines.`;
	for (const l of input.lines.slice(0, MAP_LIMITS.lines)) {
		const label = oneLine(l.label ?? '');
		const pair = `${l.from}>${l.to}>${l.kind}`;
		if (
			!ID_RE.test(l.id) ||
			lineIds.has(l.id) ||
			!ids.has(l.from) ||
			!ids.has(l.to) ||
			l.from === l.to ||
			!LINE_KINDS.includes(l.kind) ||
			label.length > MAP_LIMITS.lineLabel ||
			pairs.has(pair)
		) {
			problems.lines ??= 'One of the lines is not valid. Reload and try again.';
			continue;
		}
		lineIds.add(l.id);
		pairs.add(pair);
		lines.push({ id: l.id, from: l.from, to: l.to, kind: l.kind, label });
	}

	if (Object.keys(problems).length) return { ok: false, problems };
	return { ok: true, value: { name, room, width, height, boxes, lines } };
}

/** Reads a map the editor sent as JSON. Null when it is not the right shape at all; the finer checks are cleanMapInput's. */
export function parseMapJson(text: string): MapInput | null {
	let v: unknown;
	try {
		v = JSON.parse(text);
	} catch {
		return null;
	}
	if (!v || typeof v !== 'object') return null;
	const o = v as Record<string, unknown>;
	const str = (x: unknown) => (typeof x === 'string' ? x : null);
	const num = (x: unknown) => (typeof x === 'number' ? x : null);
	if (str(o.name) === null || str(o.room) === null) return null;
	if (num(o.width) === null || num(o.height) === null) return null;
	if (!Array.isArray(o.boxes) || !Array.isArray(o.lines)) return null;
	const boxes: MapBox[] = [];
	for (const b of o.boxes as Record<string, unknown>[]) {
		if (!b || typeof b !== 'object') return null;
		const [id, gearId, label] = [str(b.id), str(b.gearId), str(b.label)];
		const [x, y, w, h] = [num(b.x), num(b.y), num(b.w), num(b.h)];
		if (id === null || gearId === null || label === null) return null;
		if (x === null || y === null || w === null || h === null) return null;
		boxes.push({ id, gearId, label, x, y, w, h });
	}
	const lines: MapLine[] = [];
	for (const l of o.lines as Record<string, unknown>[]) {
		if (!l || typeof l !== 'object') return null;
		const [id, from, to, kind, label] = [
			str(l.id),
			str(l.from),
			str(l.to),
			str(l.kind),
			str(l.label)
		];
		if (id === null || from === null || to === null || kind === null || label === null) return null;
		lines.push({ id, from, to, kind: kind as LineKind, label });
	}
	return {
		name: o.name as string,
		room: o.room as string,
		width: o.width as number,
		height: o.height as number,
		boxes,
		lines
	};
}

export interface Point {
	x: number;
	y: number;
}

/** The middle of the side of `b` facing `side`. */
function anchor(b: MapBox, side: 'l' | 'r' | 't' | 'b'): Point {
	if (side === 'l') return { x: b.x, y: b.y + b.h / 2 };
	if (side === 'r') return { x: b.x + b.w, y: b.y + b.h / 2 };
	if (side === 't') return { x: b.x + b.w / 2, y: b.y };
	return { x: b.x + b.w / 2, y: b.y + b.h };
}

/**
 * A simple orthogonal path from one box to another, edge middle to edge middle: sideways first
 * when the boxes are further apart across than down, else downwards first. Returns the SVG path,
 * the points and where the label sits.
 */
export function linePath(a: MapBox, b: MapBox): { d: string; points: Point[]; mid: Point } {
	const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
	const bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
	const dx = bc.x - ac.x;
	const dy = bc.y - ac.y;
	let points: Point[];
	if (Math.abs(dx) >= Math.abs(dy)) {
		const p = anchor(a, dx >= 0 ? 'r' : 'l');
		const q = anchor(b, dx >= 0 ? 'l' : 'r');
		const mx = Math.round((p.x + q.x) / 2);
		points = p.y === q.y ? [p, q] : [p, { x: mx, y: p.y }, { x: mx, y: q.y }, q];
	} else {
		const p = anchor(a, dy >= 0 ? 'b' : 't');
		const q = anchor(b, dy >= 0 ? 't' : 'b');
		const my = Math.round((p.y + q.y) / 2);
		points = p.x === q.x ? [p, q] : [p, { x: p.x, y: my }, { x: q.x, y: my }, q];
	}
	const d = points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');
	const m = points.length === 4 ? 1 : 0;
	const mid = {
		x: Math.round((points[m].x + points[m + 1].x) / 2),
		y: Math.round((points[m].y + points[m + 1].y) / 2)
	};
	return { d, points, mid };
}

export const boxName = (b: ViewBox | MapBox): string =>
	'gear' in b && b.gear ? b.gear.name : b.label || ('gone' in b && b.gone ? 'Retired item' : 'Box');

export interface Neighbour {
	lineId: string;
	boxId: string;
	name: string;
	kind: LineKind;
	label: string;
}

/** The text version: for each box, what feeds it and what it feeds. Same order as the boxes. */
export function textVersion(
	map: Pick<ViewMap, 'boxes' | 'lines'>
): { box: ViewBox; from: Neighbour[]; to: Neighbour[] }[] {
	const byId = new Map(map.boxes.map((b) => [b.id, b]));
	const nb = (l: MapLine, other: string): Neighbour[] => {
		const o = byId.get(other);
		return o ? [{ lineId: l.id, boxId: o.id, name: boxName(o), kind: l.kind, label: l.label }] : [];
	};
	return map.boxes.map((box) => ({
		box,
		from: map.lines.filter((l) => l.to === box.id).flatMap((l) => nb(l, l.from)),
		to: map.lines.filter((l) => l.from === box.id).flatMap((l) => nb(l, l.to))
	}));
}

/** "Audio, Ch 1-16" */
export const lineWords = (kind: LineKind, label: string) =>
	label ? `${LINE_KIND_INFO[kind].word}, ${label}` : LINE_KIND_INFO[kind].word;

export const mapHref = (id: string) => `/my/gear/map/${id}`;
export const mapEditHref = (id: string) => `/admin/gear/map/${id}`;
