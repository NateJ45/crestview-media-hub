// The sound desk trainer's maths (DESIGN.md "Sound desk trainer"): the render set's control map
// (each control's box in each view, as fractions of the picture, origin top-left), and the pure
// functions that turn a box into a ring, a hit area and a choice of view. Nothing here knows
// the words (src/lib/content/desk-controls.ts) or where the pictures live (server/desk-set.ts).

/** A box as fractions of the picture's width and height, origin top-left. */
export interface Box {
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface ViewBox extends Box {
	/** False when the control is off-frame, facing away or hidden in that view. */
	visible: boolean;
}

/** Control id (the model's name, like `ch01_fader`) -> view id -> its box there. */
export type ControlMap = Record<string, Record<string, ViewBox>>;

/** One imported render set: a version, the views it has pictures for, and their control map. */
export interface DeskSet {
	version: string;
	views: string[];
	/** Views that also have a light-backdrop picture (shown in the light theme). */
	light: string[];
	/** Views that also have a "booth" picture (dim room, the desk's own lights on). */
	booth: string[];
	boxes: ControlMap;
}

/** A picture of a view: the dark studio one, or its light or booth twin (same camera, same boxes). */
export type DeskVariant = 'dark' | 'light' | 'booth';

/** Where a set lives in R2 `MEDIA`: desk/current.json names the version in use. */
export const DESK_PREFIX = 'desk/';
export const VERSION_RE = /^v\d{1,3}$/;
export const VIEW_RE = /^[a-z0-9-]{1,60}$/;
export const deskKey = (version: string, file: string) => `${DESK_PREFIX}${version}/${file}`;
/** The picture's address in the hub (the image route re-checks who may see it). */
export const deskImageUrl = (version: string, view: string, variant: DeskVariant = 'dark') =>
	`/my/learn/desk/img/${version}/${view}${variant === 'dark' ? '' : `-${variant}`}.webp`;

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Reads a `controls.json` (`{ controls: [{ id, views: { <view>: { x, y, w, h, visible } } }] }`)
 * into a map, keeping only the ids in `keep` when given. Returns null when the shape is wrong,
 * so a bad import shows the drawing instead of a broken page.
 */
export function parseControlMap(raw: unknown, keep?: ReadonlySet<string>): ControlMap | null {
	if (!raw || typeof raw !== 'object') return null;
	const list = (raw as { controls?: unknown }).controls;
	if (!Array.isArray(list)) return null;
	const out: ControlMap = {};
	for (const c of list) {
		if (!c || typeof c !== 'object') return null;
		const { id, views } = c as { id?: unknown; views?: unknown };
		if (typeof id !== 'string' || !views || typeof views !== 'object') return null;
		if (keep && !keep.has(id)) continue;
		const boxes: Record<string, ViewBox> = {};
		for (const [view, b] of Object.entries(views as Record<string, unknown>)) {
			const v = b as Partial<ViewBox> | null;
			if (!VIEW_RE.test(view) || !v || ![v.x, v.y, v.w, v.h].every(num)) return null;
			boxes[view] = { x: v.x!, y: v.y!, w: v.w!, h: v.h!, visible: v.visible === true };
		}
		out[id] = boxes;
	}
	return out;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** The smallest box around all of `boxes`, clipped to the picture; null for none. */
export function unionBox(boxes: readonly Box[]): Box | null {
	if (!boxes.length) return null;
	const x0 = clamp01(Math.min(...boxes.map((b) => b.x)));
	const y0 = clamp01(Math.min(...boxes.map((b) => b.y)));
	const x1 = clamp01(Math.max(...boxes.map((b) => b.x + b.w)));
	const y1 = clamp01(Math.max(...boxes.map((b) => b.y + b.h)));
	if (x1 <= x0 || y1 <= y0) return null;
	return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Where a control (one id or a group) sits in a view: the union of its visible boxes. */
export function controlBox(ids: readonly string[], map: ControlMap, view: string): Box | null {
	const boxes = ids.map((id) => map[id]?.[view]).filter((b): b is ViewBox => !!b?.visible);
	return unionBox(boxes);
}

/** Can the reader see this control in this view? */
export const visibleIn = (ids: readonly string[], map: ControlMap, view: string) =>
	controlBox(ids, map, view) !== null;

/**
 * Which view to show for a control: stay on the current one when it shows the control, else
 * its best view, else the first view that shows it; null when no picture shows it.
 */
export function viewFor(
	ids: readonly string[],
	map: ControlMap,
	views: readonly string[],
	current: string,
	best: string
): string | null {
	for (const v of [current, best, ...views]) {
		if (views.includes(v) && visibleIn(ids, map, v)) return v;
	}
	return null;
}

/** The ring around a box, as percentages of the picture: its centre and its size. */
export function ringPlace(box: Box, pad = 0.006) {
	const pct = (n: number) => Math.round(n * 100_000) / 1000;
	return {
		cx: pct(box.x + box.w / 2),
		cy: pct(box.y + box.h / 2),
		w: pct(box.w + pad * 2),
		h: pct(box.h + pad * 2)
	};
}

/**
 * Which control a tap at (px, py) (fractions of the picture) means. Every control's hit area
 * is at least `minW` x `minH` (44px in fractions of the picture's drawn size) around its
 * centre, even where the real control is smaller; where hit areas overlap, the nearest
 * centre wins. Null when the tap is on none.
 */
export function pickAt(
	px: number,
	py: number,
	spots: readonly { key: string; box: Box }[],
	minW: number,
	minH: number
): string | null {
	let best: { key: string; d: number } | null = null;
	for (const { key, box } of spots) {
		const cx = box.x + box.w / 2;
		const cy = box.y + box.h / 2;
		const hw = Math.max(box.w, minW) / 2;
		const hh = Math.max(box.h, minH) / 2;
		if (Math.abs(px - cx) > hw || Math.abs(py - cy) > hh) continue;
		const d = ((px - cx) / hw) ** 2 + ((py - cy) / hh) ** 2;
		if (!best || d < best.d) best = { key, d };
	}
	return best?.key ?? null;
}

/** The ids `a` to `b` of a numbered run: range('rear_in_', 1, 32, 2) -> rear_in_01...rear_in_32. */
export const idRange = (prefix: string, from: number, to: number, pad = 0, suffix = '') =>
	Array.from(
		{ length: to - from + 1 },
		(_, i) => `${prefix}${String(from + i).padStart(pad, '0')}${suffix}`
	);
