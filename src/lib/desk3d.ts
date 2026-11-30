// The sound desk trainer's 3D view, the pure parts (DESIGN.md "Desk trainer, 3D view"): the
// model's sidecar (each control's node, kind, centre, turn or travel, best view; the camera
// presets), where the files live, the fallback decision, the orbit and camera maths, and which
// trainer control a tap means. three.js never appears here: the scene module
// (components/desk/desk3d-scene.ts) is loaded only when someone presses "Rotate in 3D".
import { VERSION_RE, pickAt, type Box } from '#lib/desk.js';

export type Vec3 = [number, number, number];

export type Desk3dKind = 'knob' | 'encoder' | 'button' | 'fader' | 'display' | 'socket';
const KINDS: readonly Desk3dKind[] = ['knob', 'encoder', 'button', 'fader', 'display', 'socket'];

export interface Desk3dControl {
	/** The glTF node name: the control id (`ch01_fader`, `strip_gain`...). */
	node: string;
	kind: Desk3dKind;
	/** Middle of the control in model space (metres, y up). */
	center: Vec3;
	/** Half the diagonal of its box: how much room it needs on screen. */
	radius: number;
	/** The camera preset that shows it best, or null. */
	view: string | null;
	/** Knobs: the local axis it turns about. Faders: the local axis it slides along. */
	axis?: Vec3;
	/** Knobs: degrees either side of rest. Faders: metres from rest, down then up. */
	range?: [number, number];
	/** Faders: the slot's travel in metres. */
	travel?: number;
	/** Encoders turn for ever; the range is only how far the picture turns. */
	endless?: boolean;
}

export interface Desk3dCamera {
	position: Vec3;
	target: Vec3;
	/** Vertical field of view, degrees. */
	fov: number;
}

export interface Desk3dSet {
	cameras: Record<string, Desk3dCamera>;
	controls: Record<string, Desk3dControl>;
	triangles: number;
}

/** Fixed names inside a version: desk/<version>/3d/model.glb.gz (gzipped glTF) and model.json. */
export const DESK3D_FILES = ['model.glb.gz', 'model.json'] as const;
export type Desk3dFile = (typeof DESK3D_FILES)[number];
export const desk3dKey = (version: string, file: Desk3dFile) => `desk/${version}/3d/${file}`;
export const desk3dUrl = (version: string, file: Desk3dFile) =>
	`/my/learn/desk/3d/${version}/${file}`;
/** The R2 key for a requested file, or null for anything that is not one of the two. */
export function desk3dFileKey(version: string, file: string): string | null {
	if (!VERSION_RE.test(version)) return null;
	const f = DESK3D_FILES.find((x) => x === file);
	return f ? desk3dKey(version, f) : null;
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const vec = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every(num);
const pair = (v: unknown): v is [number, number] =>
	Array.isArray(v) && v.length === 2 && v.every(num) && v[0] <= v[1];
const NODE_RE = /^[a-z0-9_]{1,60}$/;

/**
 * Reads `model.json` (made with the model by `v5_web_export.py`). Wrong shape anywhere gives
 * null, so a bad import keeps the pictures instead of a broken 3D view.
 */
export function parseDesk3d(raw: unknown): Desk3dSet | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as { cameras?: unknown; controls?: unknown; triangles?: unknown };
	if (!r.cameras || typeof r.cameras !== 'object' || !Array.isArray(r.controls)) return null;
	const cameras: Record<string, Desk3dCamera> = {};
	for (const [id, c] of Object.entries(r.cameras as Record<string, unknown>)) {
		const cam = c as Partial<Desk3dCamera> | null;
		if (!/^[a-z0-9-]{1,60}$/.test(id) || !cam) return null;
		if (!vec(cam.position) || !vec(cam.target) || !num(cam.fov)) return null;
		if (cam.fov <= 1 || cam.fov >= 120) return null;
		cameras[id] = { position: cam.position, target: cam.target, fov: cam.fov };
	}
	const controls: Record<string, Desk3dControl> = {};
	for (const c of r.controls) {
		const x = c as Partial<Desk3dControl> | null;
		if (!x || typeof x.node !== 'string' || !NODE_RE.test(x.node)) return null;
		if (!KINDS.includes(x.kind as Desk3dKind) || !vec(x.center) || !num(x.radius)) return null;
		const out: Desk3dControl = {
			node: x.node,
			kind: x.kind as Desk3dKind,
			center: x.center,
			radius: Math.max(0.001, x.radius),
			view: typeof x.view === 'string' && x.view in cameras ? x.view : null
		};
		if (x.kind === 'knob' || x.kind === 'encoder' || x.kind === 'fader') {
			if (!vec(x.axis) || !pair(x.range)) return null;
			out.axis = x.axis;
			out.range = x.range;
			if (x.kind === 'fader') {
				if (!num(x.travel) || x.travel <= 0) return null;
				out.travel = x.travel;
			}
			if (x.endless === true) out.endless = true;
		}
		controls[out.node] = out;
	}
	if (!Object.keys(cameras).length || !Object.keys(controls).length) return null;
	return { cameras, controls, triangles: num(r.triangles) ? r.triangles : 0 };
}

// ---- when to stay on the pictures ----

export type Desk3dFallback =
	'no-webgl' | 'save-data' | 'low-memory' | 'old-browser' | 'no-model' | 'load-failed';

export interface Desk3dEnv {
	webgl: boolean;
	/** navigator.connection.saveData */
	saveData?: boolean;
	/** navigator.deviceMemory in GB, when the browser says. */
	deviceMemory?: number;
	/** DecompressionStream('gzip') exists. */
	gunzip: boolean;
}

/** Why the 3D view cannot open here, or null when it can. Checked before anything downloads. */
export function desk3dFallback(env: Desk3dEnv): Desk3dFallback | null {
	if (!env.webgl) return 'no-webgl';
	if (env.saveData) return 'save-data';
	if (typeof env.deviceMemory === 'number' && env.deviceMemory > 0 && env.deviceMemory < 2)
		return 'low-memory';
	if (!env.gunzip) return 'old-browser';
	return null;
}

/** The plain sentence for each reason, shown above the picture view. */
export const FALLBACK_WORDS: Record<Desk3dFallback, string> = {
	'no-webgl': 'This browser cannot draw 3D, so the pictures stay. They show the same controls.',
	'save-data':
		'Data saver is on, so the 3D model (about 1.4 MB) is not downloaded. The pictures show the same controls.',
	'low-memory':
		'This device is short of memory for the 3D model, so the pictures stay. They show the same controls.',
	'old-browser':
		'This browser is too old for the 3D model, so the pictures stay. They show the same controls.',
	'no-model': 'The 3D model is not here yet, so the pictures stay.',
	'load-failed': 'The 3D model did not load, so the pictures are back. Try again later.'
};

// ---- camera and orbit maths ----

export interface Orbit {
	/** Angle round the desk from the front, radians (0 = the operator's seat). */
	azimuth: number;
	/** Angle down from straight above, radians. */
	polar: number;
	distance: number;
}

/** The orbit limits: never under the desk, never through it, never lost in the distance. */
export const ORBIT_LIMITS = {
	minPolar: 0.02,
	maxPolar: Math.PI / 2,
	minDistance: 0.22,
	maxDistance: 2.4
} as const;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Camera position -> orbit round the target (y up, azimuth 0 looking from +z). */
export function toOrbit(position: Vec3, target: Vec3): Orbit {
	const dx = position[0] - target[0];
	const dy = position[1] - target[1];
	const dz = position[2] - target[2];
	const distance = Math.hypot(dx, dy, dz) || 1e-6;
	return {
		azimuth: Math.atan2(dx, dz),
		polar: Math.acos(clamp(dy / distance, -1, 1)),
		distance
	};
}

/** Orbit round the target -> camera position, with the limits applied. */
export function fromOrbit(o: Orbit, target: Vec3): Vec3 {
	const polar = clamp(o.polar, ORBIT_LIMITS.minPolar, ORBIT_LIMITS.maxPolar);
	const distance = clamp(o.distance, ORBIT_LIMITS.minDistance, ORBIT_LIMITS.maxDistance);
	const s = Math.sin(polar) * distance;
	return [
		target[0] + s * Math.sin(o.azimuth),
		target[1] + Math.cos(polar) * distance,
		target[2] + s * Math.cos(o.azimuth)
	];
}

export type OrbitStep = 'left' | 'right' | 'up' | 'down' | 'in' | 'out';

/** One press of a turn, tilt or zoom button (or an arrow key): 15 degrees, or 20% nearer. */
export function stepOrbit(o: Orbit, step: OrbitStep): Orbit {
	const turn = Math.PI / 12;
	const next = { ...o };
	if (step === 'left') next.azimuth -= turn;
	if (step === 'right') next.azimuth += turn;
	if (step === 'up') next.polar -= turn;
	if (step === 'down') next.polar += turn;
	if (step === 'in') next.distance *= 0.8;
	if (step === 'out') next.distance /= 0.8;
	next.polar = clamp(next.polar, ORBIT_LIMITS.minPolar, ORBIT_LIMITS.maxPolar);
	next.distance = clamp(next.distance, ORBIT_LIMITS.minDistance, ORBIT_LIMITS.maxDistance);
	return next;
}

/** A preset as the camera will really use it: the target kept, the position inside the limits. */
export function presetPose(cam: Desk3dCamera): { position: Vec3; target: Vec3; fov: number } {
	return {
		position: fromOrbit(toOrbit(cam.position, cam.target), cam.target),
		target: cam.target,
		fov: cam.fov
	};
}

/** Eased in and out, 0..1 -> 0..1. */
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
	lerp(a[0], b[0], t),
	lerp(a[1], b[1], t),
	lerp(a[2], b[2], t)
];

/**
 * A point on the way between two camera poses. It travels round the orbit (azimuth, polar and
 * distance) rather than in a straight line, so the move never cuts through the desk.
 */
export function tweenPose(
	from: { position: Vec3; target: Vec3 },
	to: { position: Vec3; target: Vec3 },
	t: number
): { position: Vec3; target: Vec3 } {
	const k = ease(clamp(t, 0, 1));
	const a = toOrbit(from.position, from.target);
	const b = toOrbit(to.position, to.target);
	let dAz = b.azimuth - a.azimuth;
	if (dAz > Math.PI) dAz -= 2 * Math.PI;
	if (dAz < -Math.PI) dAz += 2 * Math.PI;
	const target = lerp3(from.target, to.target, k);
	const o: Orbit = {
		azimuth: a.azimuth + dAz * k,
		polar: lerp(a.polar, b.polar, k),
		distance: Math.exp(lerp(Math.log(a.distance), Math.log(b.distance), k))
	};
	return { position: fromOrbit(o, target), target };
}

/** How long a camera move takes: none under reduced motion, else 450 to 900ms by how far. */
export function moveMs(
	from: { position: Vec3; target: Vec3 },
	to: { position: Vec3; target: Vec3 },
	reduced: boolean
): number {
	if (reduced) return 0;
	const a = toOrbit(from.position, from.target);
	const b = toOrbit(to.position, to.target);
	const turn = Math.abs(
		Math.atan2(Math.sin(b.azimuth - a.azimuth), Math.cos(b.azimuth - a.azimuth))
	);
	const span = turn + Math.abs(b.polar - a.polar) + Math.abs(Math.log(b.distance / a.distance));
	return Math.round(clamp(450 + span * 200, 450, 900));
}

// ---- picking ----

/**
 * Which trainer control a node belongs to: the node itself, or the nearest named parent (a
 * knob's pointer is a child of the knob). `owner` maps control ids to trainer keys.
 */
export function ownerOf(
	chain: readonly string[],
	owner: ReadonlyMap<string, string>
): string | null {
	for (const name of chain) {
		const key = owner.get(name);
		if (key) return key;
	}
	return null;
}

/**
 * The trainer control a tap means. A direct hit on a control's own mesh wins; otherwise the
 * nearest control on screen whose hit area (at least 44px across, like the pictures) covers the
 * tap. `spots` are the controls drawn in this frame and not hidden behind the desk, as boxes in
 * fractions of the canvas.
 */
export function pick3d(
	hit: string | null,
	px: number,
	py: number,
	spots: readonly { key: string; box: Box }[],
	minW: number,
	minH: number
): string | null {
	if (hit) return hit;
	return pickAt(px, py, spots, minW, minH);
}

/** A box round a projected centre and radius (both in fractions of the canvas). */
export const spotBox = (x: number, y: number, rx: number, ry: number): Box => ({
	x: x - rx,
	y: y - ry,
	w: rx * 2,
	h: ry * 2
});

// ---- moving a control (a visual aid only: no sound, nothing stored) ----

/** The value after one press or key: knobs by 10 degrees, faders by a tenth of their travel. */
export function stepValue(c: Desk3dControl, value: number, dir: 1 | -1, big = false): number {
	if (!c.range) return value;
	const size = c.kind === 'fader' ? (c.travel ?? 0.1) / (big ? 4 : 10) : big ? 45 : 10;
	return clampValue(c, value + dir * size);
}

export function clampValue(c: Desk3dControl, value: number): number {
	if (!c.range) return value;
	return clamp(value, c.range[0], c.range[1]);
}

/** The value as a share of its range, 0..1, for a slider's words and a drag. */
export const valueShare = (c: Desk3dControl, value: number) =>
	c.range ? (clampValue(c, value) - c.range[0]) / (c.range[1] - c.range[0] || 1) : 0;

/** Plain words for the value, for screen readers and the readout. */
export function valueWords(c: Desk3dControl, value: number): string {
	if (c.kind === 'fader') return `${Math.round(valueShare(c, value) * 100)}% of the way up`;
	const deg = Math.round(clampValue(c, value));
	if (deg === 0) return 'Pointing straight up';
	return `${Math.abs(deg)} degrees ${deg < 0 ? 'left' : 'right'}`;
}

/** A drag of `dy` pixels (up is negative) over a control `size` pixels tall -> the new value. */
export function dragValue(c: Desk3dControl, start: number, dy: number, size: number): number {
	if (!c.range) return start;
	const span = c.range[1] - c.range[0];
	return clampValue(c, start - (dy / Math.max(size, 40)) * span * (c.kind === 'fader' ? 1 : 0.5));
}
