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
	port: 24,
	tag: 30,
	boxes: 80,
	lines: 200,
	minSize: 600,
	maxSize: 3000,
	minBox: GRID * 4,
	maxBox: GRID * 16
};
export const MAP_DEFAULT_SIZE = { width: 1200, height: 800 } as const;

/** A map's kind: the booth's signal path, or (a later session) the Creative team's shot spots. */
export const MAP_KINDS = ['signal', 'shots'] as const;
export type MapKind = (typeof MAP_KINDS)[number];

/** Today's gear, gear coming (planned), gear going (retiring). Never colour alone: a word and a pattern. */
export const PART_STATUSES = ['installed', 'planned', 'retiring'] as const;
export type PartStatus = (typeof PART_STATUSES)[number];
export const STATUS_WORD: Record<PartStatus, string> = {
	installed: '',
	planned: 'Planned',
	retiring: 'Retiring'
};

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
	status: PartStatus;
	/** The plan a planned or retiring box belongs to ('' for none). */
	planId?: string;
}

export interface MapLine {
	id: string;
	from: string;
	to: string;
	kind: LineKind;
	label: string;
	status: PartStatus;
	planId?: string;
	/** Where it leaves the first box ("Out 2, program") and where it plugs into the second ("In 3"). */
	fromPort: string;
	toPort: string;
	/** What the cable is tagged ("white tag"). */
	tag: string;
	/** 'jump' draws two short stubs ending in tags instead of one long run. Absent means 'line'. */
	display?: LineDisplay;
	/** More than 1 is a bundle ("16 ch"). Absent means 1. */
	channels?: number;
}

export const LINE_DISPLAYS = ['line', 'jump'] as const;
export type LineDisplay = (typeof LINE_DISPLAYS)[number];
/** A bundle (a snake, a multicore) carries up to this many channels. */
export const MAX_CHANNELS = 128;

/** What a gear box shows: read live from the gear list, never copied onto the map. */
export interface BoxGear {
	name: string;
	kind: GearKind;
	job: GearJob | '';
	state: GearState;
	/** `media:<id>` or empty. */
	photo: string;
	/** What it is for, in a leader's words ("Walk the signal" reads it). */
	purpose?: string;
	/** The first manual link (https), when the item has one ("Manual" in the picked-box sheet). */
	manual?: string;
}

/** A socket on a gear item: a name, which way the signal goes and what kind it is (Phase 3). */
export interface GearPort {
	id: string;
	name: string;
	dir: 'in' | 'out' | 'both';
	kind: LineKind;
}

export const PLAN_ID_RE = /^[a-z0-9]{4,12}$/;

export interface MapSummary {
	id: string;
	name: string;
	room: string;
	kind: MapKind;
	boxes: number;
	lines: number;
	updatedAt: string;
}

export interface GearMap {
	id: string;
	name: string;
	room: string;
	kind: MapKind;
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
	/** Open faults on its gear item (a count, never who reported them). */
	faults?: number;
}
export interface ViewMap extends Omit<GearMap, 'boxes'> {
	boxes: ViewBox[];
}

export interface MapInput {
	name: string;
	room: string;
	/** Absent means 'signal'. */
	kind?: MapKind;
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
			![b.x, b.y, b.w, b.h].every(Number.isFinite) ||
			!PART_STATUSES.includes(b.status ?? 'installed') ||
			(!!b.planId && !PLAN_ID_RE.test(b.planId))
		) {
			problems.boxes ??= 'One of the boxes is not valid. Reload and try again.';
			continue;
		}
		ids.add(b.id);
		const w = clamp(snap(b.w), MAP_LIMITS.minBox, MAP_LIMITS.maxBox);
		const h = clamp(snap(b.h), MAP_LIMITS.minBox, MAP_LIMITS.maxBox);
		boxes.push({
			id: b.id,
			status: b.status ?? 'installed',
			planId: b.planId ?? '',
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
		const fromPort = oneLine(l.fromPort ?? '');
		const toPort = oneLine(l.toPort ?? '');
		const tag = oneLine(l.tag ?? '');
		const display: LineDisplay = l.display ?? 'line';
		const channels = l.channels ?? 1;
		const pair = `${l.from}>${l.to}>${l.kind}`;
		if (
			!ID_RE.test(l.id) ||
			lineIds.has(l.id) ||
			!ids.has(l.from) ||
			!ids.has(l.to) ||
			l.from === l.to ||
			!LINE_KINDS.includes(l.kind) ||
			label.length > MAP_LIMITS.lineLabel ||
			fromPort.length > MAP_LIMITS.port ||
			toPort.length > MAP_LIMITS.port ||
			tag.length > MAP_LIMITS.tag ||
			!LINE_DISPLAYS.includes(display) ||
			!Number.isInteger(channels) ||
			channels < 1 ||
			channels > MAX_CHANNELS ||
			!PART_STATUSES.includes(l.status ?? 'installed') ||
			(!!l.planId && !PLAN_ID_RE.test(l.planId)) ||
			pairs.has(pair)
		) {
			problems.lines ??= 'One of the lines is not valid. Reload and try again.';
			continue;
		}
		lineIds.add(l.id);
		pairs.add(pair);
		lines.push({
			id: l.id,
			from: l.from,
			to: l.to,
			kind: l.kind,
			label,
			status: l.status ?? 'installed',
			planId: l.planId ?? '',
			fromPort,
			toPort,
			tag,
			display,
			channels
		});
	}

	if (Object.keys(problems).length) return { ok: false, problems };
	if (input.kind !== undefined && !MAP_KINDS.includes(input.kind))
		return { ok: false, problems: { room: 'That kind of map is not known.' } };
	return {
		ok: true,
		value: { name, room, kind: input.kind ?? 'signal', width, height, boxes, lines }
	};
}

/** Reads a map the editor sent as JSON. Null when it is not the right shape at all; the finer checks are cleanMapInput's. */
const status = (x: unknown): PartStatus =>
	PART_STATUSES.includes(x as PartStatus) ? (x as PartStatus) : 'installed';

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
		boxes.push({
			id,
			gearId,
			label,
			x,
			y,
			w,
			h,
			status: status(b.status),
			planId: str(b.planId) ?? ''
		});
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
		lines.push({
			id,
			from,
			to,
			kind: kind as LineKind,
			label,
			status: status(l.status),
			planId: str(l.planId) ?? '',
			fromPort: str(l.fromPort) ?? '',
			toPort: str(l.toPort) ?? '',
			tag: str(l.tag) ?? '',
			display: l.display === 'jump' ? 'jump' : 'line',
			channels: typeof l.channels === 'number' ? l.channels : 1
		});
	}
	return {
		name: o.name as string,
		room: o.room as string,
		kind: MAP_KINDS.includes(o.kind as MapKind) ? (o.kind as MapKind) : 'signal',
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

type Side = 'l' | 'r' | 't' | 'b';

/** A port name as matched against a line's port words: case and spacing never matter. */
export const portKey = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** The port a line's port words name on a device: the one going the right way when names repeat. */
export function portNamed(
	ports: GearPort[] | undefined,
	name: string,
	end: 'from' | 'to'
): GearPort | undefined {
	if (!name || !ports?.length) return undefined;
	const k = portKey(name);
	const same = ports.filter((p) => portKey(p.name) === k);
	return same.find((p) => (end === 'from' ? p.dir !== 'in' : p.dir !== 'out')) ?? same[0];
}

/**
 * The line type after a port is picked: the port's own kind, but only while the type is still the
 * default or the other end's port agrees. A type a person set by hand (`touched`) never changes.
 */
export function kindAfterPortPick(
	current: LineKind,
	touched: boolean,
	picked: GearPort | undefined,
	other: GearPort | undefined
): LineKind {
	if (touched || !picked || picked.kind === current) return current;
	if (current === 'audio' || (other && other.kind === picked.kind)) return picked.kind;
	return current;
}

/** A box that shows its ports keeps its name in the head, then one row per socket (ConnectCAD style). */
export const PORT_HEAD = 60;
export const PORT_ROW = GRID;

/** One row on a box edge: inputs on the left, outputs on the right. */
export interface Socket {
	port: GearPort;
	side: 'l' | 'r';
	/** The middle of the row, from the top of the box. */
	y: number;
}

/** Where a device's ports sit: "in" and "in and out" ports down the left, "out" down the right. */
export function socketsOf(ports: GearPort[]): Socket[] {
	const at = (i: number) => PORT_HEAD + i * PORT_ROW + PORT_ROW / 2;
	return [
		...ports
			.filter((p) => p.dir !== 'out')
			.map((port, i) => ({ port, side: 'l' as const, y: at(i) })),
		...ports
			.filter((p) => p.dir === 'out')
			.map((port, i) => ({ port, side: 'r' as const, y: at(i) }))
	];
}

/** A box tall enough for its sockets, on the grid; never shorter than the height it was given. */
export function heightWithSockets(h: number, sockets: Socket[]): number {
	if (!sockets.length) return h;
	const rows = Math.max(
		sockets.filter((s) => s.side === 'l').length,
		sockets.filter((s) => s.side === 'r').length
	);
	const need = Math.ceil((PORT_HEAD + rows * PORT_ROW + PORT_ROW / 2) / GRID) * GRID;
	return Math.max(h, need);
}

export type PortedBox<T> = T & {
	/** Height of the part that holds the name (the whole box when it has no sockets). */
	head: number;
	sockets: Socket[];
};

/** Boxes grown to show their gear's ports. A box without ports is returned as it was. */
export function withPorts<T extends MapBox>(
	boxes: T[],
	portsOf: (b: T) => GearPort[] | undefined
): PortedBox<T>[] {
	return boxes.map((b) => {
		const sockets = socketsOf(portsOf(b) ?? []);
		return sockets.length
			? { ...b, h: heightWithSockets(b.h, sockets), head: PORT_HEAD, sockets }
			: { ...b, head: b.h, sockets };
	});
}

/** The socket a line's port words name on a box: the one going the right way when two share a name. */
export function socketFor(
	sockets: Socket[] | undefined,
	name: string,
	end: 'from' | 'to'
): Socket | undefined {
	if (!name || !sockets?.length) return undefined;
	const k = portKey(name);
	const same = sockets.filter((s) => portKey(s.port.name) === k);
	const way = (s: Socket) => (end === 'from' ? s.port.dir !== 'in' : s.port.dir !== 'out');
	return same.find(way) ?? same[0];
}

/** Where a line meets a socket: the left or right edge of the box, at the socket's row. */
export function socketEnd(b: MapBox, s: Socket): PortEnd {
	return { side: s.side, point: { x: s.side === 'l' ? b.x : b.x + b.w, y: b.y + s.y } };
}

/** A line end fixed to a socket: which edge and the exact point. */
export interface PortEnd {
	side: 'l' | 'r';
	point: Point;
}

const STUB = 20;
const unit = (s: Side) => ({
	x: s === 'r' ? 1 : s === 'l' ? -1 : 0,
	y: s === 'b' ? 1 : s === 't' ? -1 : 0
});

/** Drops repeated points and the middle of three in a row going the same way. */
function tidy(pts: Point[]): Point[] {
	const out: Point[] = [];
	for (const p of pts) {
		const last = out[out.length - 1];
		if (last && last.x === p.x && last.y === p.y) continue;
		out.push(p);
		while (out.length >= 3) {
			const [a, b, c] = out.slice(-3);
			const straight =
				((a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)) &&
				(b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) > 0;
			if (!straight) break;
			out.splice(out.length - 2, 1);
		}
	}
	return out;
}

/** Where along a side an attach point sits: the middle for one line, evenly spaced for several. */
export interface AnchorSlot {
	index: number;
	count: number;
}

/** The attach point on the side of `b` facing `side`, slot `slot` of `count` along it. */
function anchor(b: MapBox, side: Side, slot?: AnchorSlot): Point {
	const f = slot && slot.count > 1 ? (slot.index + 1) / (slot.count + 1) : 0.5;
	if (side === 'l') return { x: b.x, y: Math.round(b.y + b.h * f) };
	if (side === 'r') return { x: b.x + b.w, y: Math.round(b.y + b.h * f) };
	if (side === 't') return { x: Math.round(b.x + b.w * f), y: b.y };
	return { x: Math.round(b.x + b.w * f), y: b.y + b.h };
}

/** The sides a line between two boxes leaves and enters: sideways when further apart across. */
export function sidesFor(a: MapBox, b: MapBox): { from: Side; to: Side; sideways: boolean } {
	const dx = b.x + b.w / 2 - (a.x + a.w / 2);
	const dy = b.y + b.h / 2 - (a.y + a.h / 2);
	if (Math.abs(dx) >= Math.abs(dy))
		return { from: dx >= 0 ? 'r' : 'l', to: dx >= 0 ? 'l' : 'r', sideways: true };
	return { from: dy >= 0 ? 'b' : 't', to: dy >= 0 ? 't' : 'b', sideways: false };
}

/** An SVG path through orthogonal points with each corner rounded by up to `r`. */
export function roundedPath(points: Point[], r: number): string {
	if (points.length < 3) return points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');
	let d = `M${points[0].x} ${points[0].y}`;
	for (let i = 1; i < points.length - 1; i++) {
		const a = points[i - 1];
		const b = points[i];
		const c = points[i + 1];
		const k = Math.min(
			r,
			Math.hypot(b.x - a.x, b.y - a.y) / 2,
			Math.hypot(c.x - b.x, c.y - b.y) / 2
		);
		const ux = Math.sign(b.x - a.x);
		const uy = Math.sign(b.y - a.y);
		const vx = Math.sign(c.x - b.x);
		const vy = Math.sign(c.y - b.y);
		d += ` L${b.x - ux * k} ${b.y - uy * k} Q${b.x} ${b.y} ${b.x + vx * k} ${b.y + vy * k}`;
	}
	const z = points[points.length - 1];
	return `${d} L${z.x} ${z.y}`;
}

/** The gap between parallel middle runs, so two cables never sit on one another. */
export const LANE_STEP = 10;

export interface PathOptions {
	/** Slots on the sides of the first and second box (a port order can feed these later). */
	from?: AnchorSlot;
	to?: AnchorSlot;
	/** Sideways offset of the middle run, in lane steps from the centre. */
	lane?: number;
	/** An end fixed to a socket row (Phase 3): the line leaves the box straight out of it. */
	fromEnd?: PortEnd;
	toEnd?: PortEnd;
}

/** How far a detour keeps from the boxes it goes around. */
const AROUND = 24;

/** True when an axis-aligned segment passes through the inside of a rectangle grown by `pad`. */
function segmentCuts(s: Point, t: Point, b: MapBox, pad: number): boolean {
	const x0 = b.x - pad;
	const x1 = b.x + b.w + pad;
	const y0 = b.y - pad;
	const y1 = b.y + b.h + pad;
	const sx0 = Math.min(s.x, t.x);
	const sx1 = Math.max(s.x, t.x);
	const sy0 = Math.min(s.y, t.y);
	const sy1 = Math.max(s.y, t.y);
	return sx0 < x1 && sx1 > x0 && sy0 < y1 && sy1 > y0;
}

/**
 * True when no run of the path goes through a box. The two stubs are only held off the OTHER
 * box (they start on their own box's edge); the runs between the stubs keep clear of both.
 */
function clearOfBoxes(points: Point[], a: MapBox, b: MapBox): boolean {
	const last = points.length - 2;
	for (let i = 0; i <= last; i++) {
		const s = points[i];
		const t = points[i + 1];
		if (i === 0) {
			if (segmentCuts(s, t, b, 0)) return false;
		} else if (i === last) {
			if (segmentCuts(s, t, a, 0)) return false;
		} else if (segmentCuts(s, t, a, 6) || segmentCuts(s, t, b, 6)) return false;
		// A run that doubles back over the stub it just left.
		if (i > 0 && i < points.length - 1) {
			const u = points[i - 1];
			const v = points[i + 1];
			const along =
				(s.x === u.x && s.x === v.x && (s.y - u.y) * (v.y - s.y) < 0) ||
				(s.y === u.y && s.y === v.y && (s.x - u.x) * (v.x - s.x) < 0);
			if (along) return false;
		}
	}
	return true;
}

/** The shortest path from the left stub end to the right one that goes around both boxes. */
function detour(p: Point, ps: Point, qs: Point, q: Point, a: MapBox, b: MapBox): Point[] | null {
	const left = Math.min(a.x, b.x) - AROUND;
	const right = Math.max(a.x + a.w, b.x + b.w) + AROUND;
	const top = Math.min(a.y, b.y) - AROUND;
	const bottom = Math.max(a.y + a.h, b.y + b.h) + AROUND;
	const xs = [ps.x, qs.x, left, right];
	const ys = [ps.y, qs.y, top, bottom];
	// The gap between the boxes, when there is one, is a free corridor.
	const gapX0 = Math.min(a.x + a.w, b.x + b.w);
	const gapX1 = Math.max(a.x, b.x);
	if (gapX1 > gapX0) xs.push(Math.round((gapX0 + gapX1) / 2));
	const gapY0 = Math.min(a.y + a.h, b.y + b.h);
	const gapY1 = Math.max(a.y, b.y);
	if (gapY1 > gapY0) ys.push(Math.round((gapY0 + gapY1) / 2));
	const cands: Point[][] = [];
	for (const x of xs)
		cands.push([
			{ x, y: ps.y },
			{ x, y: qs.y }
		]);
	for (const y of ys)
		cands.push([
			{ x: ps.x, y },
			{ x: qs.x, y }
		]);
	cands.push([{ x: qs.x, y: ps.y }], [{ x: ps.x, y: qs.y }], []);
	let best: Point[] | null = null;
	let bestCost = Infinity;
	for (const between of cands) {
		const pts = tidy([p, ps, ...between, qs, q]);
		if (!clearOfBoxes(pts, a, b)) continue;
		let cost = 0;
		for (let i = 0; i < pts.length - 1; i++)
			cost += Math.abs(pts[i + 1].x - pts[i].x) + Math.abs(pts[i + 1].y - pts[i].y);
		cost += 12 * pts.length;
		if (cost < bestCost) {
			bestCost = cost;
			best = pts;
		}
	}
	return best;
}

/** A path with at least one end on a socket: a short stub straight out, then a plain Z or L. */
function portPath(
	a: MapBox,
	b: MapBox,
	opt: PathOptions
): { d: string; points: Point[]; mid: Point } {
	const sd = sidesFor(a, b);
	const fs: Side = opt.fromEnd?.side ?? sd.from;
	const ts: Side = opt.toEnd?.side ?? sd.to;
	const p = opt.fromEnd?.point ?? anchor(a, fs, opt.from);
	const q = opt.toEnd?.point ?? anchor(b, ts, opt.to);
	const ua = unit(fs);
	const ub = unit(ts);
	const ps = { x: p.x + ua.x * STUB, y: p.y + ua.y * STUB };
	const qs = { x: q.x + ub.x * STUB, y: q.y + ub.y * STUB };
	const hor = (s: Side) => s === 'l' || s === 'r';
	let between: Point[];
	if (hor(fs) && hor(ts)) {
		const mx = Math.round((ps.x + qs.x) / 2);
		between = [
			{ x: mx, y: ps.y },
			{ x: mx, y: qs.y }
		];
	} else if (!hor(fs) && !hor(ts)) {
		const my = Math.round((ps.y + qs.y) / 2);
		between = [
			{ x: ps.x, y: my },
			{ x: qs.x, y: my }
		];
	} else if (hor(fs)) between = [{ x: qs.x, y: ps.y }];
	else between = [{ x: ps.x, y: qs.y }];
	let points = tidy([p, ps, ...between, qs, q]);
	if (!clearOfBoxes(points, a, b)) {
		points = detour(p, ps, qs, q, a, b) ?? points;
	}
	let best = 0;
	let len = -1;
	for (let i = 0; i < points.length - 1; i++) {
		const l = Math.abs(points[i + 1].x - points[i].x) + Math.abs(points[i + 1].y - points[i].y);
		if (l > len) {
			len = l;
			best = i;
		}
	}
	const mid = {
		x: Math.round((points[best].x + points[best + 1].x) / 2),
		y: Math.round((points[best].y + points[best + 1].y) / 2)
	};
	return { d: roundedPath(points, 10), points, mid };
}

/**
 * An orthogonal path from one box to another: sideways first when the boxes are further apart
 * across than down, else downwards first. Ends are the side's middle, or an evenly spaced slot
 * when several lines share a side. Returns the SVG path, the points and where a label sits.
 */
export function linePath(
	a: MapBox,
	b: MapBox,
	opt: PathOptions = {}
): { d: string; points: Point[]; mid: Point } {
	if (opt.fromEnd || opt.toEnd) return portPath(a, b, opt);
	const sd = sidesFor(a, b);
	const p = anchor(a, sd.from, opt.from);
	const q = anchor(b, sd.to, opt.to);
	const off = (opt.lane ?? 0) * LANE_STEP;
	let points: Point[];
	if (sd.sideways) {
		const mx = Math.round((p.x + q.x) / 2 + off);
		points = p.y === q.y ? [p, q] : [p, { x: mx, y: p.y }, { x: mx, y: q.y }, q];
	} else {
		const my = Math.round((p.y + q.y) / 2 + off);
		points = p.x === q.x ? [p, q] : [p, { x: p.x, y: my }, { x: q.x, y: my }, q];
	}
	const d = roundedPath(points, 10);
	const m = points.length === 4 ? 1 : 0;
	const mid = {
		x: Math.round((points[m].x + points[m + 1].x) / 2),
		y: Math.round((points[m].y + points[m + 1].y) / 2)
	};
	return { d, points, mid };
}

export interface PlacedText {
	x: number;
	y: number;
	anchor: 'start' | 'middle' | 'end';
	text: string;
	/** True when the words were cut short: the full words are in the line's sheet. */
	cut: boolean;
}

export interface Route {
	d: string;
	points: Point[];
	/** Where the line meets the first and the second box. */
	ends: { from: Point; to: Point };
	label: PlacedText | null;
	/** For a jump line: the two tags at the end of the stubs. */
	jump: { from: PlacedText; to: PlacedText } | null;
	/** Stroke width: thicker for a bundle. */
	width: number;
}

export const LABEL_CHAR_W = 7.4;
export const LABEL_H = 14;
export const JUMP_STUB = 28;

/** The words on a line's label: status, the label, and the bundle size. */
export function lineLabelText(l: Pick<MapLine, 'status' | 'label' | 'channels'>): string {
	return [STATUS_WORD[l.status], l.label, (l.channels ?? 1) > 1 ? `${l.channels} ch` : '']
		.filter(Boolean)
		.join(' \u00b7 ');
}

/** The stroke for a bundle: thicker as the channels grow, up to a clear limit. */
export const strokeFor = (channels = 1) =>
	channels > 1 ? Math.min(6, 3.5 + Math.log2(channels) * 0.4) : 2.5;

interface Rect {
	x0: number;
	y0: number;
	x1: number;
	y1: number;
}
const hits = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const ellipsize = (s: string, n: number) =>
	s.length > n ? `${s.slice(0, Math.max(1, n - 1))}\u2026` : s;

/** The rectangle a placed text takes up. */
export function textRect(t: PlacedText): Rect {
	const w = t.text.length * LABEL_CHAR_W + 8;
	const x0 = t.anchor === 'start' ? t.x - 4 : t.anchor === 'end' ? t.x - w + 4 : t.x - w / 2;
	return { x0, y0: t.y - LABEL_H + 3, x1: x0 + w, y1: t.y + 4 };
}
export const rectsHit = hits;

/**
 * Routes every line: spread attach points (ordered by where the far box is, so lines do not
 * cross), lanes for parallel middle runs, jump stubs, and label places that hit no box and no
 * other label (longest horizontal run first, just above the line). Pure and deterministic.
 */
export function routeLines(
	boxes: (MapBox & { gear?: unknown; gone?: boolean; sockets?: Socket[] })[],
	lines: MapLine[]
): Map<string, Route> {
	const byId = new Map(boxes.map((b) => [b.id, b]));
	const live = lines.filter((l) => byId.has(l.from) && byId.has(l.to));

	// 0. Ends on a socket: a line whose port words name a port the box shows attaches at that row.
	const fixed = new Map<string, PortEnd>();
	for (const l of live) {
		for (const end of ['from', 'to'] as const) {
			const b = byId.get(end === 'from' ? l.from : l.to)!;
			const s = socketFor(b.sockets, end === 'from' ? l.fromPort : l.toPort, end);
			if (s) fixed.set(`${l.id}:${end}`, socketEnd(b, s));
		}
	}
	const pathOpts = (
		l: MapLine,
		slotA?: AnchorSlot,
		slotB?: AnchorSlot,
		lane?: number
	): PathOptions => ({
		from: slotA,
		to: slotB,
		lane,
		fromEnd: fixed.get(`${l.id}:from`),
		toEnd: fixed.get(`${l.id}:to`)
	});

	// 1. Spread: group line ends by box and side, order by the far box's position.
	const groups = new Map<string, { id: string; end: 'from' | 'to'; key: number }[]>();
	for (const l of live) {
		const a = byId.get(l.from)!;
		const b = byId.get(l.to)!;
		const sd = sidesFor(a, b);
		for (const end of ['from', 'to'] as const) {
			if (fixed.has(`${l.id}:${end}`)) continue;
			const own = end === 'from' ? a : b;
			const far = end === 'from' ? b : a;
			const side = end === 'from' ? sd.from : sd.to;
			const key = side === 'l' || side === 'r' ? far.y + far.h / 2 : far.x + far.w / 2;
			const g = `${own.id}:${side}`;
			(groups.get(g) ?? groups.set(g, []).get(g)!).push({ id: l.id, end, key });
		}
	}
	const slots = new Map<string, AnchorSlot>();
	for (const [, g] of groups) {
		g.sort((x, y) => x.key - y.key || (x.id < y.id ? -1 : 1));
		g.forEach((e, index) => slots.set(`${e.id}:${e.end}`, { index, count: g.length }));
	}

	// 2. Lanes: middle runs on nearly the same line that overlap each other get stepped apart.
	interface Run {
		id: string;
		horizontal: boolean;
		c: number;
		lo: number;
		hi: number;
	}
	const runs: Run[] = [];
	for (const l of live) {
		if (l.display === 'jump' || fixed.has(`${l.id}:from`) || fixed.has(`${l.id}:to`)) continue;
		const pts = linePath(byId.get(l.from)!, byId.get(l.to)!, {
			from: slots.get(`${l.id}:from`),
			to: slots.get(`${l.id}:to`)
		}).points;
		if (pts.length !== 4) continue;
		const horizontal = pts[1].y === pts[2].y;
		runs.push(
			horizontal
				? {
						id: l.id,
						horizontal,
						c: pts[1].y,
						lo: Math.min(pts[1].x, pts[2].x),
						hi: Math.max(pts[1].x, pts[2].x)
					}
				: {
						id: l.id,
						horizontal,
						c: pts[1].x,
						lo: Math.min(pts[1].y, pts[2].y),
						hi: Math.max(pts[1].y, pts[2].y)
					}
		);
	}
	const lane = new Map<string, number>();
	for (const r of runs) {
		if (lane.has(r.id)) continue;
		const mates = runs.filter(
			(o) =>
				o.horizontal === r.horizontal &&
				Math.abs(o.c - r.c) < LANE_STEP &&
				o.lo < r.hi &&
				o.hi > r.lo
		);
		if (mates.length < 2) continue;
		mates.sort((x, y) => x.c - y.c || (x.id < y.id ? -1 : 1));
		mates.forEach((m, i) => lane.set(m.id, i - (mates.length - 1) / 2));
	}

	// 3. Paths, jump stubs, then labels.
	const rects: Rect[] = boxes.map((b) => ({
		x0: b.x - 2,
		y0: b.y - 2,
		x1: b.x + b.w + 2,
		y1: b.y + b.h + 2
	}));
	const taken: Rect[] = [];
	const out = new Map<string, Route>();
	const nameOf = (b: MapBox) => boxName(b as ViewBox);
	const dir = (s: Side) => ({
		x: s === 'r' ? 1 : s === 'l' ? -1 : 0,
		y: s === 'b' ? 1 : s === 't' ? -1 : 0
	});
	const tagAt = (p: Point, side: Side, text: string): PlacedText => {
		const t = ellipsize(text, 22);
		const cut = t !== text;
		if (side === 'r') return { x: p.x + 8, y: p.y + 4, anchor: 'start', text: t, cut };
		if (side === 'l') return { x: p.x - 8, y: p.y + 4, anchor: 'end', text: t, cut };
		return { x: p.x, y: p.y + (side === 'b' ? 18 : -10), anchor: 'middle', text: t, cut };
	};

	for (const l of live) {
		const a = byId.get(l.from)!;
		const b = byId.get(l.to)!;
		const sd = sidesFor(a, b);
		const slotA = slots.get(`${l.id}:from`);
		const slotB = slots.get(`${l.id}:to`);
		const width = strokeFor(l.channels);
		if (l.display === 'jump') {
			const fa = fixed.get(`${l.id}:from`);
			const fb = fixed.get(`${l.id}:to`);
			const sideA: Side = fa?.side ?? sd.from;
			const sideB: Side = fb?.side ?? sd.to;
			const p = fa?.point ?? anchor(a, sideA, slotA);
			const q = fb?.point ?? anchor(b, sideB, slotB);
			const da = dir(sideA);
			const db = dir(sideB);
			const pe = { x: p.x + da.x * JUMP_STUB, y: p.y + da.y * JUMP_STUB };
			const qs = { x: q.x + db.x * JUMP_STUB, y: q.y + db.y * JUMP_STUB };
			const jump = {
				from: tagAt(pe, sideA, `to ${nameOf(b)}`),
				to: tagAt(qs, sideB, `from ${nameOf(a)}`)
			};
			taken.push(textRect(jump.from), textRect(jump.to));
			out.set(l.id, {
				d: `M${p.x} ${p.y} L${pe.x} ${pe.y} M${qs.x} ${qs.y} L${q.x} ${q.y}`,
				points: [p, pe, qs, q],
				ends: { from: p, to: q },
				label: null,
				jump,
				width
			});
			continue;
		}
		const path = linePath(a, b, pathOpts(l, slotA, slotB, lane.get(l.id)));
		const pts = path.points;
		const full = lineLabelText(l);
		let label: PlacedText | null = null;
		if (full) {
			const segs = pts
				.slice(1)
				.map((q, i) => ({ a: pts[i], b: q }))
				.map((s) => ({
					...s,
					horizontal: s.a.y === s.b.y,
					len: Math.abs(s.b.x - s.a.x) + Math.abs(s.b.y - s.a.y)
				}))
				.sort((x, y) => Number(y.horizontal) - Number(x.horizontal) || y.len - x.len);
			search: for (const text of [full, ellipsize(full, 16), ellipsize(full, 9)]) {
				for (const s of segs) {
					if (s.len < 24) continue;
					for (const f of [0.5, 0.3, 0.7]) {
						const cx = Math.round(s.a.x + (s.b.x - s.a.x) * f);
						const cy = Math.round(s.a.y + (s.b.y - s.a.y) * f);
						const t: PlacedText = s.horizontal
							? { x: cx, y: cy - 6, anchor: 'middle', text, cut: text !== full }
							: { x: cx + 8, y: cy + 4, anchor: 'start', text, cut: text !== full };
						const r = textRect(t);
						if (rects.some((o) => hits(o, r)) || taken.some((o) => hits(o, r))) continue;
						label = t;
						taken.push(r);
						break search;
					}
				}
			}
		}
		out.set(l.id, {
			d: path.d,
			points: pts,
			ends: { from: pts[0], to: pts[pts.length - 1] },
			label,
			jump: null,
			width
		});
	}
	return out;
}

export const boxName = (b: ViewBox | MapBox): string =>
	'gear' in b && b.gear ? b.gear.name : b.label || ('gone' in b && b.gone ? 'Retired item' : 'Box');

export interface Neighbour {
	lineId: string;
	boxId: string;
	name: string;
	kind: LineKind;
	label: string;
	/** The plug on this box's side, the plug on the other box's side, and the cable tag. */
	port: string;
	otherPort: string;
	tag: string;
	status: PartStatus;
	channels: number;
	display: LineDisplay;
}

/** The text version: for each box, what feeds it and what it feeds. Same order as the boxes. */
export function textVersion(
	map: Pick<ViewMap, 'boxes' | 'lines'>
): { box: ViewBox; from: Neighbour[]; to: Neighbour[] }[] {
	const byId = new Map(map.boxes.map((b) => [b.id, b]));
	const nb = (l: MapLine, other: string): Neighbour[] => {
		const o = byId.get(other);
		return o
			? [
					{
						lineId: l.id,
						boxId: o.id,
						name: boxName(o),
						kind: l.kind,
						label: l.label,
						port: other === l.from ? l.toPort : l.fromPort,
						otherPort: other === l.from ? l.fromPort : l.toPort,
						tag: l.tag,
						status: l.status,
						channels: l.channels ?? 1,
						display: l.display ?? 'line'
					}
				]
			: [];
	};
	return map.boxes.map((box) => ({
		box,
		from: map.lines.filter((l) => l.to === box.id).flatMap((l) => nb(l, l.from)),
		to: map.lines.filter((l) => l.from === box.id).flatMap((l) => nb(l, l.to))
	}));
}

/** "Desk Out 2, program to Stagebox In 3, white tag": one cable told as a sentence. */
export function cableWords(
	l: Pick<MapLine, 'fromPort' | 'toPort' | 'tag'>,
	fromName: string,
	toName: string
): string {
	const end = (name: string, port: string) => (port ? `${name} ${port}` : name);
	return `${end(fromName, l.fromPort)} to ${end(toName, l.toPort)}${l.tag ? `, ${l.tag}` : ''}`;
}

export interface Trace {
	/** Every box on the path, the picked one included. */
	boxes: Set<string>;
	lines: Set<string>;
	upstream: Set<string>;
	downstream: Set<string>;
}

function reach(
	lines: Pick<MapLine, 'id' | 'from' | 'to'>[],
	start: string,
	forward: boolean
): { boxes: Set<string>; lines: Set<string> } {
	const seen = new Set<string>([start]);
	const used = new Set<string>();
	const queue = [start];
	while (queue.length) {
		const at = queue.shift()!;
		for (const l of lines) {
			const near = forward ? l.from : l.to;
			const far = forward ? l.to : l.from;
			if (near !== at) continue;
			used.add(l.id);
			if (!seen.has(far)) {
				seen.add(far);
				queue.push(far);
			}
		}
	}
	seen.delete(start);
	return { boxes: seen, lines: used };
}

/** Everything upstream and downstream of a box. Safe on loops (a signal that comes back round). */
export function traceOf(map: Pick<ViewMap, 'lines'>, boxId: string): Trace {
	const up = reach(map.lines, boxId, false);
	const down = reach(map.lines, boxId, true);
	return {
		boxes: new Set([boxId, ...up.boxes, ...down.boxes]),
		lines: new Set([...up.lines, ...down.lines]),
		upstream: up.boxes,
		downstream: down.boxes
	};
}

/** The boxes that lose signal if this one is out. Cycle-safe; never includes the box itself. */
export function downstreamOf(map: Pick<ViewMap, 'lines'>, boxId: string): string[] {
	const r = reach(map.lines, boxId, true).boxes;
	r.delete(boxId);
	return [...r];
}

/** One step of "Walk the signal": a cable and the box it reaches. */
export interface WalkHop {
	lineId: string;
	from: string;
	to: string;
	/** True when the box this hop leaves feeds more than one cable ("This splits here"). */
	splits: boolean;
	/** How many cables leave that box. */
	branches: number;
}

/**
 * The hops downstream of a box, nearest first (breadth-first, so a split lists each branch in
 * turn). Only installed parts count (planned boxes and the lines that touch them are left out),
 * every cable is walked once, and a loop that comes back round ends there instead of repeating.
 */
export function walkFrom(
	map: { boxes: Pick<MapBox, 'id' | 'status'>[]; lines: MapLine[] },
	boxId: string
): WalkHop[] {
	const live = new Set(map.boxes.filter((b) => b.status !== 'planned').map((b) => b.id));
	if (!live.has(boxId)) return [];
	const lines = map.lines.filter(
		(l) => l.status !== 'planned' && live.has(l.from) && live.has(l.to) && l.from !== l.to
	);
	const hops: WalkHop[] = [];
	const expanded = new Set<string>([boxId]);
	const queue = [boxId];
	while (queue.length) {
		const at = queue.shift()!;
		const out = lines.filter((l) => l.from === at);
		for (const l of out) {
			hops.push({ lineId: l.id, from: at, to: l.to, splits: out.length > 1, branches: out.length });
			if (!expanded.has(l.to)) {
				expanded.add(l.to);
				queue.push(l.to);
			}
		}
	}
	return hops;
}

/**
 * "Today" shows what is installed: planned boxes and lines (and any line that touches one) are
 * left out and retiring ones read as normal. "With plans" shows everything as it is; give it a
 * `planId` to show just that plan: its planned and retiring parts stay, other plans' planned
 * parts go and their retiring parts read as normal.
 */
export function viewAs<T extends { boxes: MapBox[]; lines: MapLine[] }>(
	map: T,
	mode: 'today' | 'plans',
	planId = ''
): T {
	if (mode === 'plans' && !planId) return map;
	const mine = (p?: string) => !planId || (p ?? '') === planId;
	const boxes = map.boxes
		.filter((b) =>
			mode === 'plans' ? b.status !== 'planned' || mine(b.planId) : b.status !== 'planned'
		)
		.map((b) =>
			b.status === 'retiring' && (mode === 'today' || !mine(b.planId))
				? { ...b, status: 'installed' as const }
				: b
		);
	const keep = new Set(boxes.map((b) => b.id));
	const lines = map.lines
		.filter(
			(l) =>
				keep.has(l.from) &&
				keep.has(l.to) &&
				(mode === 'plans' ? l.status !== 'planned' || mine(l.planId) : l.status !== 'planned')
		)
		.map((l) =>
			l.status === 'retiring' && (mode === 'today' || !mine(l.planId))
				? { ...l, status: 'installed' as const }
				: l
		);
	return { ...map, boxes, lines };
}

export interface FaultHop {
	/** 1 is the box that has no signal; each next number is one cable further back. */
	step: number;
	boxId: string;
	name: string;
	gearId: string;
	/** The gear item's own state word ("Working", "Watch it", "Out of action"); none for a label. */
	state: GearState | null;
	faults: number;
	/** A help card that names this gear item. */
	card: { slug: string; title: string } | null;
	/** The cable between this box and the one a step nearer the problem; null for step 1. */
	cable: {
		lineId: string;
		kind: LineKind;
		label: string;
		channels: number;
		/** The plug on this box, the plug on the box it feeds, and the tag. */
		port: string;
		otherPort: string;
		tag: string;
		feeds: string;
	} | null;
}

export interface FaultChecklist {
	hops: FaultHop[];
	/** Boxes the walk ended at: nothing on the map feeds them. */
	sources: string[];
}

/**
 * "Find the fault": from the box that should have signal and has none, every installed box
 * upstream in order, nearest first, each with the cable that joins it to the box after it.
 * A splitting path is walked breadth first, each box once, so a loop (a signal that comes back
 * round) ends. Planned parts are left out and retiring ones read as installed (the map as it is
 * today). Pure; words, never a verdict.
 */
export function faultChecklist(
	map: Pick<ViewMap, 'boxes' | 'lines'>,
	boxId: string,
	cards: Record<string, { slug: string; title: string }> = {}
): FaultChecklist {
	const today = viewAs(map, 'today');
	const byId = new Map(today.boxes.map((b) => [b.id, b as ViewBox]));
	if (!byId.has(boxId)) return { hops: [], sources: [] };
	const hops: FaultHop[] = [];
	const sources: string[] = [];
	const seen = new Set<string>([boxId]);
	const queue: { id: string; via: MapLine | null }[] = [{ id: boxId, via: null }];
	while (queue.length) {
		const { id, via } = queue.shift()!;
		const b = byId.get(id)!;
		const feeds = via ? byId.get(via.to) : null;
		hops.push({
			step: hops.length + 1,
			boxId: id,
			name: boxName(b),
			gearId: b.gearId,
			state: b.gear?.state ?? null,
			faults: b.faults ?? 0,
			card: b.gearId ? (cards[b.gearId] ?? null) : null,
			cable: via
				? {
						lineId: via.id,
						kind: via.kind,
						label: via.label,
						channels: via.channels ?? 1,
						port: via.fromPort,
						otherPort: via.toPort,
						tag: via.tag,
						feeds: feeds ? boxName(feeds) : 'a box'
					}
				: null
		});
		const into = today.lines.filter((l) => l.to === id && l.from !== id);
		let any = false;
		for (const l of into) {
			if (!byId.has(l.from)) continue;
			any = true;
			if (seen.has(l.from)) continue;
			seen.add(l.from);
			queue.push({ id: l.from, via: l });
		}
		if (!any) sources.push(id);
	}
	return { hops, sources };
}

export interface MapCheck {
	/** Which rule found it, for the specs and the row key. */
	rule: 'kind' | 'shared-input' | 'unknown-port' | 'lonely' | 'no-plan' | 'untagged';
	/** Plain words for a leader: never red, never a block. */
	text: string;
	/** What "Show it" picks: a box or a line of this map. */
	box?: string;
	line?: string;
}

/**
 * Things worth a second look on a map, in plain words. Pure. `ports` are the devices' ports by
 * gear id: a rule about ports only speaks for a device that has ports listed (free-text port
 * words on an older map stay quiet). Never blocks a save.
 */
export function mapChecks(
	draft: {
		boxes: (MapBox & { gear?: { name: string } | null; gone?: boolean })[];
		lines: MapLine[];
	},
	ports: Record<string, GearPort[]> = {}
): MapCheck[] {
	const out: MapCheck[] = [];
	const byId = new Map(draft.boxes.map((b) => [b.id, b]));
	const name = (id: string) => (byId.has(id) ? boxName(byId.get(id)!) : 'a box');
	const live = draft.lines.filter((l) => byId.has(l.from) && byId.has(l.to));
	const portsOf = (id: string) => {
		const g = byId.get(id)?.gearId;
		return g ? (ports[g] ?? []) : [];
	};
	const kindWord = (k: LineKind) => LINE_KIND_INFO[k].word;

	for (const l of live) {
		for (const end of ['from', 'to'] as const) {
			const boxId = end === 'from' ? l.from : l.to;
			const words = end === 'from' ? l.fromPort : l.toPort;
			if (!words.trim()) continue;
			const list = portsOf(boxId);
			if (!list.length) continue;
			const s = socketFor(socketsOf(list), words, end);
			if (!s) {
				out.push({
					rule: 'unknown-port',
					text: `${name(boxId)} has no port called "${words.trim()}" (line to ${name(end === 'from' ? l.to : l.from)}).`,
					line: l.id
				});
			} else if (s.port.kind !== l.kind) {
				out.push({
					rule: 'kind',
					text: `${name(boxId)} ${s.port.name} is a ${kindWord(s.port.kind)} port but the line is ${kindWord(l.kind)}.`,
					line: l.id
				});
			}
		}
	}

	// Two lines into one input: the same box and the same port words.
	const into = new Map<string, MapLine[]>();
	for (const l of live) {
		if (!l.toPort.trim()) continue;
		const k = `${l.to}|${portKey(l.toPort)}`;
		(into.get(k) ?? into.set(k, []).get(k)!).push(l);
	}
	for (const group of into.values()) {
		if (group.length < 2) continue;
		out.push({
			rule: 'shared-input',
			text: `${group.length} lines go into ${name(group[0].to)} ${group[0].toPort.trim()}. An input takes one.`,
			line: group[1].id
		});
	}

	const touched = new Set(live.flatMap((l) => [l.from, l.to]));
	for (const b of draft.boxes) {
		if (!touched.has(b.id))
			out.push({ rule: 'lonely', text: `${boxName(b)} has nothing going in or out.`, box: b.id });
		if (b.status !== 'installed' && !b.planId)
			out.push({
				rule: 'no-plan',
				text: `${boxName(b)} is ${STATUS_WORD[b.status].toLowerCase()} but belongs to no plan.`,
				box: b.id
			});
	}
	for (const l of live)
		if (l.status !== 'installed' && !l.planId)
			out.push({
				rule: 'no-plan',
				text: `The line from ${name(l.from)} to ${name(l.to)} is ${STATUS_WORD[l.status].toLowerCase()} but belongs to no plan.`,
				line: l.id
			});

	// A tag is missing where the other cables of its kind have one.
	const tagged = new Set(draft.lines.filter((l) => l.tag.trim()).map((l) => l.kind));
	for (const l of live)
		if (!l.tag.trim() && tagged.has(l.kind))
			out.push({
				rule: 'untagged',
				text: `The ${kindWord(l.kind).toLowerCase()} line from ${name(l.from)} to ${name(l.to)} has no tag.`,
				line: l.id
			});
	return out;
}

/** "Audio, Ch 1-16" */
export const lineWords = (kind: LineKind, label: string, channels = 1) =>
	[LINE_KIND_INFO[kind].word, label, channels > 1 ? `${channels} channels` : '']
		.filter(Boolean)
		.join(', ');

export const mapHref = (id: string) => `/my/gear/map/${id}`;
/** The viewer with the path through a box lit (a panic card, the gear page, a guide). */
export const walkHref = (id: string, boxId: string) => `/my/gear/map/${id}?walk=${boxId}`;
export const traceHref = (id: string, boxId: string) => `/my/gear/map/${id}?trace=${boxId}`;
export const mapEditHref = (id: string) => `/admin/gear/map/${id}`;
/** One map's cable schedule (the Cables view beside Map). */
export const cablesHref = (id: string) => `/my/gear/map/${id}/cables`;
export const cablesCsvHref = (id: string, kind = '') =>
	`/my/gear/map/${id}/cables/csv${kind ? `?kind=${kind}` : ''}`;
