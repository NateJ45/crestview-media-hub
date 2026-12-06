// The panel trainers' 3D view, the pure side (docs/REFERENCE.md "Panel trainers", DESIGN.md
// "Panel trainers"): a panel's data becomes a list of simple parts (boxes and cylinders) and the
// camera maths round it. No three.js and no WebGL here, so the mesh list can be tested;
// `components/panels/panel3d-scene.ts` turns the parts into meshes. One panel unit is a
// millimetre of scene (a 1240-unit panel is 1.24 scene units wide), x right, y up, z toward the
// viewer; the panel lies flat with its top edge away from the viewer.
import type { Panel, PanelControl } from './types.js';

export type Vec3 = [number, number, number];

/** Scene units per panel unit. */
export const UNIT = 0.001;
/** How far the body is under the top face. */
const BODY_DEPTH = 0.04;

export type PartKind = 'body' | 'frame' | 'cap' | 'knob' | 'slot' | 'port' | 'screen';
/** The colour a part takes (the scene reads each from the page's tokens). */
export type PartTone = 'body' | 'line' | 'cap' | 'dark' | 'screen';

export interface Part {
	/** Unique: `body`, `frame:<group>:<side>`, `<control>:<piece>`. */
	id: string;
	/** The control this part belongs to (what a tap picks), or null for the body and frames. */
	control: string | null;
	kind: PartKind;
	geometry: 'box' | 'cylinder';
	/** Box: width, height, depth. Cylinder: radius, height, 0. */
	size: Vec3;
	/** Centre of the part. */
	position: Vec3;
	tone: PartTone;
}

const box = (
	id: string,
	control: string | null,
	kind: PartKind,
	tone: PartTone,
	size: Vec3,
	pos: Vec3
): Part => ({
	id,
	control,
	kind,
	geometry: 'box',
	size,
	position: pos,
	tone
});

const cylinder = (
	id: string,
	control: string,
	kind: PartKind,
	tone: PartTone,
	radius: number,
	height: number,
	pos: Vec3
): Part => ({
	id,
	control,
	kind,
	geometry: 'cylinder',
	size: [radius, height, 0],
	position: pos,
	tone
});

/** Where a panel point lands on the panel's top face. */
const at = (panel: Panel, x: number, y: number): [number, number] => [
	(x - panel.width / 2) * UNIT,
	(y - panel.height / 2) * UNIT
];

/** The parts of one control. */
export function controlParts(panel: Panel, c: PanelControl): Part[] {
	const [cx, cz] = at(panel, c.box.x + c.box.w / 2, c.box.y + c.box.h / 2);
	const m = Math.min(c.box.w, c.box.h) * UNIT;
	switch (c.shape) {
		case 'button':
			return [box(`${c.id}:cap`, c.id, 'cap', 'cap', [m * 0.82, 0.014, m * 0.82], [cx, 0.007, cz])];
		case 'round':
			return [cylinder(`${c.id}:cap`, c.id, 'cap', 'cap', m * 0.4, 0.014, [cx, 0.007, cz])];
		case 'knob':
			return [cylinder(`${c.id}:knob`, c.id, 'knob', 'cap', m * 0.36, 0.03, [cx, 0.015, cz])];
		case 'fader': {
			const slot = c.box.h * UNIT * 0.78;
			// The cap rests about two thirds of the way up the slot (the top of the panel is -z).
			const capZ = cz + slot * (0.5 - 0.66);
			return [
				box(`${c.id}:slot`, c.id, 'slot', 'dark', [0.006, 0.002, slot], [cx, 0.001, cz]),
				box(
					`${c.id}:cap`,
					c.id,
					'cap',
					'cap',
					[c.box.w * UNIT * 0.62, 0.016, 0.03],
					[cx, 0.008, capZ]
				)
			];
		}
		case 'port':
			return [
				box(`${c.id}:port`, c.id, 'port', 'dark', [m * 0.72, 0.006, m * 0.56], [cx, 0.001, cz])
			];
		case 'screen':
			return [
				box(
					`${c.id}:screen`,
					c.id,
					'screen',
					'screen',
					[c.box.w * UNIT * 0.96, 0.006, c.box.h * UNIT * 0.96],
					[cx, 0.003, cz]
				)
			];
	}
}

/** The four thin bars that outline a group. */
function framePart(panel: Panel, g: Panel['groups'][number]): Part[] {
	const t = 0.002;
	const w = g.box.w * UNIT;
	const d = g.box.h * UNIT;
	const [cx, cz] = at(panel, g.box.x + g.box.w / 2, g.box.y + g.box.h / 2);
	return [
		box(`frame:${g.id}:top`, null, 'frame', 'line', [w, 0.002, t], [cx, 0.001, cz - d / 2]),
		box(`frame:${g.id}:bottom`, null, 'frame', 'line', [w, 0.002, t], [cx, 0.001, cz + d / 2]),
		box(`frame:${g.id}:left`, null, 'frame', 'line', [t, 0.002, d], [cx - w / 2, 0.001, cz]),
		box(`frame:${g.id}:right`, null, 'frame', 'line', [t, 0.002, d], [cx + w / 2, 0.001, cz])
	];
}

/** Every part of a panel: the body, a frame round each group, then each control's parts. */
export function buildParts(panel: Panel): Part[] {
	return [
		box(
			'body',
			null,
			'body',
			'body',
			[panel.width * UNIT, BODY_DEPTH, panel.height * UNIT],
			[0, -BODY_DEPTH / 2, 0]
		),
		...panel.groups.flatMap((g) => framePart(panel, g)),
		...panel.controls.flatMap((c) => controlParts(panel, c))
	];
}

/** The control a part belongs to, or null. */
export const controlOfPart = (parts: readonly Part[], partId: string): string | null =>
	parts.find((p) => p.id === partId)?.control ?? null;

/** The ids of every part of a control (to light them together). */
export const partsOfControl = (parts: readonly Part[], controlId: string): string[] =>
	parts.filter((p) => p.control === controlId).map((p) => p.id);

/** Does a part lie inside the body's top face (to the millimetre)? */
export function partInside(panel: Panel, p: Part): boolean {
	const half = (panel.width * UNIT) / 2 + 1e-9;
	const halfD = (panel.height * UNIT) / 2 + 1e-9;
	const w = p.geometry === 'box' ? p.size[0] / 2 : p.size[0];
	const d = p.geometry === 'box' ? p.size[2] / 2 : p.size[0];
	return Math.abs(p.position[0]) + w <= half && Math.abs(p.position[2]) + d <= halfD;
}

// ---- The camera ----------------------------------------------------------------------------

/** Where the camera sits: round the middle of the panel, by turn (az) and tilt from straight above (pol). */
export interface Orbit {
	/** Radians round the panel; 0 is the front, looking at the bottom edge side on. */
	az: number;
	/** Radians from straight above: 0 looks down on the panel, near pi/2 looks along it. */
	pol: number;
	/** Distance from the middle of the panel. */
	dist: number;
}

export const ORBIT_LIMITS = { polMin: 0.12, polMax: 1.4, distMin: 0.5, distMax: 4 } as const;
export const FOV_DEG = 35;

/** The distance at which the panel's width fits the view with a little room. */
export function fitDistance(panel: Panel, aspect: number, fovDeg = FOV_DEG): number {
	const half = (panel.width * UNIT) / 2 + 0.05;
	const v = (fovDeg * Math.PI) / 360;
	const d = half / (Math.tan(v) * Math.max(0.3, aspect));
	return Math.min(ORBIT_LIMITS.distMax, Math.max(ORBIT_LIMITS.distMin, d));
}

export const startOrbit = (panel: Panel, aspect: number): Orbit => ({
	az: 0,
	pol: 0.75,
	dist: fitDistance(panel, aspect)
});

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const wrap = (a: number) => {
	const t = (a + Math.PI) % (2 * Math.PI);
	return (t < 0 ? t + 2 * Math.PI : t) - Math.PI;
};

export type OrbitStep = 'left' | 'right' | 'up' | 'down';
export const STEP_RAD = 0.35;

/** One button's move: turn left or right, tilt up (towards straight above) or down. */
export function stepOrbit(o: Orbit, s: OrbitStep): Orbit {
	switch (s) {
		case 'left':
			return { ...o, az: wrap(o.az - STEP_RAD) };
		case 'right':
			return { ...o, az: wrap(o.az + STEP_RAD) };
		case 'up':
			return { ...o, pol: clamp(o.pol - STEP_RAD / 2, ORBIT_LIMITS.polMin, ORBIT_LIMITS.polMax) };
		case 'down':
			return { ...o, pol: clamp(o.pol + STEP_RAD / 2, ORBIT_LIMITS.polMin, ORBIT_LIMITS.polMax) };
	}
}

/** A pointer drag of (dx, dy) pixels. */
export function dragOrbit(o: Orbit, dx: number, dy: number): Orbit {
	return {
		...o,
		az: wrap(o.az - dx * 0.008),
		pol: clamp(o.pol - dy * 0.008, ORBIT_LIMITS.polMin, ORBIT_LIMITS.polMax)
	};
}

/** A wheel or pinch zoom: factor above 1 moves away. */
export const zoomOrbit = (o: Orbit, factor: number): Orbit => ({
	...o,
	dist: clamp(o.dist * factor, ORBIT_LIMITS.distMin, ORBIT_LIMITS.distMax)
});

/** The camera's place for an orbit. */
export function cameraPosition(o: Orbit): Vec3 {
	return [
		o.dist * Math.sin(o.pol) * Math.sin(o.az),
		o.dist * Math.cos(o.pol),
		o.dist * Math.sin(o.pol) * Math.cos(o.az)
	];
}

/** Halfway between two orbits (az by the short way), for the short turn between views. */
export function lerpOrbit(a: Orbit, b: Orbit, t: number): Orbit {
	let da = b.az - a.az;
	if (da > Math.PI) da -= 2 * Math.PI;
	if (da < -Math.PI) da += 2 * Math.PI;
	return {
		az: wrap(a.az + da * t),
		pol: a.pol + (b.pol - a.pol) * t,
		dist: a.dist + (b.dist - a.dist) * t
	};
}

/** How long a move between views takes; none under reduced motion. */
export const moveMs = (reduced: boolean): number => (reduced ? 0 : 220);

/** A sentence for the text alternative: where the camera looks from. */
export function facingWords(o: Orbit): string {
	const side =
		Math.abs(o.az) < 0.4
			? 'the front'
			: Math.abs(o.az) > 2.7
				? 'the back'
				: o.az > 0
					? 'the right-hand side'
					: 'the left-hand side';
	const tilt = o.pol < 0.5 ? 'almost straight down' : o.pol < 1.0 ? 'from above' : 'from low down';
	return `Looking at the panel from ${side}, ${tilt}.`;
}
