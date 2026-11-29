// "Frame it": framing a shot on a drawn scene. The world is 160 by 90; a frame is a 16:9
// rectangle with a tilt in degrees. Pure geometry and scoring.
import { clampScore, passed } from './drills.js';

export const WORLD = { w: 160, h: 90 } as const;

export interface Person {
	/** Head centre. */
	x: number;
	y: number;
	/** Head radius; the body is drawn under it. */
	r: number;
}

export interface Scene {
	id: string;
	title: string;
	/** The scene in words, the text alternative. */
	words: string;
	people: readonly Person[];
	/** -1 looking left, 1 looking right, 0 facing us. */
	facing: -1 | 0 | 1;
	/** Where the frame starts. */
	start: Frame;
	why: string;
}

export interface Frame {
	/** Centre. */
	x: number;
	y: number;
	/** Width; height follows 16:9. */
	w: number;
	/** Degrees. 0 is level. */
	tilt: number;
}

export const frameHeight = (w: number): number => (w * 9) / 16;

export const FRAME_LIMITS = { minW: 24, maxW: 150, maxTilt: 8 } as const;

export function clampFrame(f: Frame): Frame {
	const w = Math.min(FRAME_LIMITS.maxW, Math.max(FRAME_LIMITS.minW, f.w));
	const h = frameHeight(w);
	const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
	return {
		x: clamp(f.x, w / 2, WORLD.w - w / 2),
		y: clamp(f.y, h / 2, WORLD.h - h / 2),
		w,
		tilt: clamp(Math.round(f.tilt), -FRAME_LIMITS.maxTilt, FRAME_LIMITS.maxTilt)
	};
}

export const SCENES: readonly Scene[] = [
	{
		id: 'speaker-right',
		title: 'A speaker looking to the right',
		words:
			'One speaker stands a third of the way across the stage, looking to the right, towards the room.',
		people: [{ x: 58, y: 36, r: 7 }],
		facing: 1,
		start: { x: 80, y: 45, w: 130, tilt: 4 },
		why: 'Leave more room on the side they are looking into, with the eyes about a third down.'
	},
	{
		id: 'speaker-left',
		title: 'A reader looking to the left',
		words: 'One reader stands towards the right of the stage, looking to the left.',
		people: [{ x: 108, y: 40, r: 7 }],
		facing: -1,
		start: { x: 90, y: 50, w: 120, tilt: -5 },
		why: 'The space belongs in front of their eyes, and a straight horizon stops the room leaning.'
	},
	{
		id: 'group',
		title: 'Three singers',
		words: 'Three singers stand side by side near the middle of the stage, facing us.',
		people: [
			{ x: 66, y: 40, r: 5.5 },
			{ x: 82, y: 37, r: 5.5 },
			{ x: 98, y: 40, r: 5.5 }
		],
		facing: 0,
		start: { x: 70, y: 52, w: 140, tilt: 3 },
		why: 'A group facing us sits centred, all heads in, with a little air above the tallest.'
	}
];

export type CheckId = 'size' | 'headroom' | 'eyes' | 'side' | 'level';

export interface Check {
	id: CheckId;
	label: string;
	ok: boolean;
	/** What it looks like now, in words. */
	words: string;
}

/** The tolerance bands, as shares of the frame. */
export const TOLERANCE = {
	/** Head height over frame height. */
	size: { one: [0.2, 0.42], group: [0.14, 0.34] },
	headroom: [0.04, 0.17],
	eyes: [0.24, 0.43],
	side: { right: [0.24, 0.43], left: [0.57, 0.76], centre: [0.42, 0.58] },
	level: 1
} as const;

const inside = (v: number, [lo, hi]: readonly [number, number]) => v >= lo - 1e-9 && v <= hi + 1e-9;

/** The people measured against the frame (tilt is judged on its own, as level). */
export function measureFrame(scene: Scene, frame: Frame) {
	const h = frameHeight(frame.w);
	const left = frame.x - frame.w / 2;
	const top = frame.y - h / 2;
	const headTop = Math.min(...scene.people.map((p) => p.y - p.r));
	const eyes = scene.people.reduce((n, p) => n + p.y - p.r * 0.1, 0) / scene.people.length;
	const mid = scene.people.reduce((n, p) => n + p.x, 0) / scene.people.length;
	const whole = scene.people.every(
		(p) =>
			p.x - p.r >= left && p.x + p.r <= left + frame.w && p.y - p.r >= top && p.y + p.r <= top + h
	);
	return {
		whole,
		size: (2 * scene.people[0].r) / h,
		headroom: (headTop - top) / h,
		eyes: (eyes - top) / h,
		side: (mid - left) / frame.w
	};
}

export function checkFrame(scene: Scene, frame: Frame): Check[] {
	const m = measureFrame(scene, frame);
	const group = scene.people.length > 1;
	const sizeBand = group ? TOLERANCE.size.group : TOLERANCE.size.one;
	const sideBand =
		scene.facing === 1
			? TOLERANCE.side.right
			: scene.facing === -1
				? TOLERANCE.side.left
				: TOLERANCE.side.centre;
	const word = (v: number, band: readonly [number, number], low: string, high: string) =>
		v < band[0] ? low : v > band[1] ? high : 'good';
	const size = !m.whole
		? group
			? 'someone is cut off'
			: 'the head is cut off'
		: word(m.size, sizeBand, 'too wide', 'too tight');
	return [
		{ id: 'size', label: 'Shot size', ok: size === 'good', words: size },
		{
			id: 'headroom',
			label: 'Headroom',
			ok: inside(m.headroom, TOLERANCE.headroom),
			words: word(m.headroom, TOLERANCE.headroom, 'too little', 'too much')
		},
		{
			id: 'eyes',
			label: 'Eye line',
			ok: inside(m.eyes, TOLERANCE.eyes),
			words: word(m.eyes, TOLERANCE.eyes, 'too high', 'too low')
		},
		{
			id: 'side',
			label: scene.facing === 0 ? 'Centring' : 'Lead room',
			ok: inside(m.side, sideBand),
			words: word(
				m.side,
				sideBand,
				scene.facing === 0
					? 'off to the left'
					: scene.facing === 1
						? 'too far left'
						: 'too little in front',
				scene.facing === 0
					? 'off to the right'
					: scene.facing === 1
						? 'too little in front'
						: 'too far right'
			)
		},
		{
			id: 'level',
			label: 'Level',
			ok: Math.abs(frame.tilt) <= TOLERANCE.level,
			words: Math.abs(frame.tilt) <= TOLERANCE.level ? 'good' : 'leaning'
		}
	];
}

export const frameScore = (checks: readonly Check[]): number =>
	clampScore((100 * checks.filter((c) => c.ok).length) / checks.length);

/** A frame that passes every check, worked out from the bands (used to reveal the guide). */
export function idealFrame(scene: Scene): Frame {
	const group = scene.people.length > 1;
	const mid = (b: readonly [number, number]) => (b[0] + b[1]) / 2;
	const sizeBand = group ? TOLERANCE.size.group : TOLERANCE.size.one;
	const side =
		scene.facing === 1
			? mid(TOLERANCE.side.right)
			: scene.facing === -1
				? mid(TOLERANCE.side.left)
				: mid(TOLERANCE.side.centre);
	const headTop = Math.min(...scene.people.map((p) => p.y - p.r));
	const eyes = scene.people.reduce((n, p) => n + p.y - p.r * 0.1, 0) / scene.people.length;
	// Height that puts the head top and the eye line at the middle of their bands.
	let h = (eyes - headTop) / (mid(TOLERANCE.eyes) - mid(TOLERANCE.headroom));
	h = Math.min(
		(2 * scene.people[0].r) / sizeBand[0],
		Math.max((2 * scene.people[0].r) / sizeBand[1], h)
	);
	const w = (h * 16) / 9;
	const cx = scene.people.reduce((n, p) => n + p.x, 0) / scene.people.length;
	const top = eyes - mid(TOLERANCE.eyes) * h;
	return clampFrame({ x: cx - side * w + w / 2, y: top + h / 2, w, tilt: 0 });
}

// ---------- pick the better of two ----------

export interface Pair {
	id: string;
	scene: string;
	question: string;
	frames: readonly [Frame, Frame];
	better: 0 | 1;
	why: string;
}

const scene = (id: string) => SCENES.find((s) => s.id === id)!;
const good = (id: string) => idealFrame(scene(id));

export const PAIRS: readonly Pair[] = [
	{
		id: 'headroom',
		scene: 'speaker-right',
		question: 'Which has better headroom?',
		frames: [good('speaker-right'), { ...good('speaker-right'), y: good('speaker-right').y - 9 }],
		better: 0,
		why: 'The other one leaves a band of empty wall over their head.'
	},
	{
		id: 'lead',
		scene: 'speaker-left',
		question: 'Which gives them room to look into?',
		frames: [
			clampFrame({ ...good('speaker-left'), x: good('speaker-left').x + 16 }),
			good('speaker-left')
		],
		better: 1,
		why: 'Space in front of the eyes feels natural; a face against the edge feels shut in.'
	},
	{
		id: 'level',
		scene: 'group',
		question: 'Which is level?',
		frames: [{ ...good('group'), tilt: 6 }, good('group')],
		better: 1,
		why: 'A tilted stage pulls the eye away from the people.'
	},
	{
		id: 'size',
		scene: 'speaker-right',
		question: 'Which is the better shot size for a speaker?',
		frames: [good('speaker-right'), { x: 80, y: 45, w: 150, tilt: 0 }],
		better: 0,
		why: 'In the very wide one their face is too small to read on a phone.'
	}
];

/** Rounds are the scenes' scores, or 100 and 0 for each pick; the average is the result. */
export function scoreRounds(scores: readonly number[]) {
	const score = scores.length ? clampScore(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
	return {
		score,
		clean: scores.length > 0 && scores.every((s) => s === 100),
		passed: passed(score)
	};
}
