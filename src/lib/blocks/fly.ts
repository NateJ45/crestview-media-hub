// Pure maths of the guides block's `fly` variant: the order the cards arrive in, each card's
// path through 3D space and the smoothing of the scroll, so the component only writes styles.
// DESIGN.md "Public pages and blocks".

export const FLY = {
	/** Progress between one card starting and the next. */
	stagger: 0.06,
	/** How much of the progress one card's flight takes. */
	span: 0.3,
	startScale: 0.9,
	depth: -160,
	tilt: 14,
	swing: 16,
	bank: 9,
	blur: 3,
	columns: 3,
	perspective: 1400,
	/** Only above this width, and with at least this many cards, do cards fly. */
	minWidth: 1000,
	minCards: 6
} as const;

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

/** Quartic ease-out. */
export const easeOutQuart = (t: number): number => 1 - (1 - clamp(t)) ** 4;

/** Does the flying version run at this width with this many cards (and no reduced motion)? */
export const canFly = (width: number, cards: number, reduced: boolean): boolean =>
	!reduced && width > FLY.minWidth && cards >= FLY.minCards;

/** Smooth a value toward its target; `dt` is in 60fps frames: blend = 1 - 0.82^dt. */
export const smoothTo = (current: number, target: number, dt: number): number =>
	current + (target - current) * (1 - 0.82 ** Math.max(dt, 0));

/**
 * The order cards arrive in for a grid of `columns`: the centre top first, then its
 * neighbours (left, right, below), and outward by distance, ties left to right and top
 * down. `rank[i]` is card i's place in the order (0 first).
 */
export function flyRanks(count: number, columns: number = FLY.columns): number[] {
	const mid = (columns - 1) / 2;
	const cells = Array.from({ length: count }, (_, i) => {
		const row = Math.floor(i / columns);
		const col = i % columns;
		return { i, row, col, d: row * row + (col - mid) ** 2 };
	});
	const order = [...cells].sort((a, b) => a.d - b.d || a.row - b.row || a.col - b.col);
	const rank = new Array<number>(count);
	order.forEach((c, r) => (rank[c.i] = r));
	return rank;
}

/**
 * The timeline runs in "units": the statement goes in the first STATEMENT units, card k
 * (by rank) starts at FIRST + k * 0.06 and takes `span`, and when the last card has landed
 * the whole grid drifts up over DRIFT more. `total` turns scroll progress (0 to 1) into units.
 */
export const STATEMENT = 0.2;
export const FIRST = 0.08;
export const DRIFT = 0.18;

/** Progress units at which a card of this rank starts to fly. */
export const flyStart = (rank: number): number => FIRST + rank * FLY.stagger;

/** Units when the last card has landed, and the end of the drift. */
export const landedAt = (count: number): number => flyStart(Math.max(count - 1, 0)) + FLY.span;
export const totalUnits = (count: number): number => landedAt(count) + DRIFT;

/** Scroll progress (0 to 1) to timeline units. */
export const unitsAt = (p: number, count: number): number => clamp(p) * totalUnits(count);

export type CardFrame = {
	/** 0 to 1 flight, eased. */
	t: number;
	x: number;
	y: number;
	z: number;
	rotateX: number;
	rotateY: number;
	rotateZ: number;
	scale: number;
	blur: number;
	opacity: number;
};

/**
 * One card at timeline `u` units. It starts off its place (above for the top row, below for
 * the others, and out to the side for the outer columns), small, far away, tilted and blurred,
 * and arrives along a slightly curved path (a sideways bow that peaks mid flight) as t eases
 * out quartically. `w` and `h` are the stage's size in px.
 */
export function cardFrame(
	u: number,
	index: number,
	rank: number[],
	w: number,
	h: number,
	columns: number = FLY.columns
): CardFrame {
	const t = easeOutQuart((u - flyStart(rank[index])) / FLY.span);
	const left = 1 - t;
	const row = Math.floor(index / columns);
	const col = index % columns;
	const side = col - (columns - 1) / 2; // -1, 0, 1 for three columns
	const above = row === 0 ? -1 : 1;
	// The centre column alternates its swing so neighbours do not lean the same way.
	const lean = side === 0 ? (row % 2 ? 1 : -1) : Math.sign(side);
	return {
		t,
		x: side * w * 0.55 * left + Math.sin(Math.PI * t) * lean * w * 0.05,
		y: above * h * (row === 0 ? 0.9 : 0.8) * left,
		z: FLY.depth * left,
		rotateX: -above * FLY.tilt * left,
		rotateY: lean * FLY.swing * left,
		rotateZ: lean * FLY.bank * left,
		scale: FLY.startScale + (1 - FLY.startScale) * t,
		blur: FLY.blur * left,
		opacity: clamp(t * 4)
	};
}

export type StatementFrame = { blur: number; opacity: number; scale: number };

/** The centred statement: it holds, then blurs (to 6px), fades and shrinks to 0.82 as the cards begin. */
export function statementFrame(u: number): StatementFrame {
	const t = clamp((u - STATEMENT * 0.3) / (STATEMENT * 0.7));
	return { blur: 6 * t, opacity: 1 - t, scale: 1 - 0.18 * t };
}

/** How far up the grid has drifted, 0 to 1, once the last card has landed. */
export const driftAt = (u: number, count: number): number => clamp((u - landedAt(count)) / DRIFT);
