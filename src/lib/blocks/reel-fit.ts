// Pure helpers for the reel hero (parts/HeroReel.svelte): how many lines the giant knockout
// words take, how each line is scaled to fill the stage, and the scroll phases. No DOM here, so
// they are unit tested (reel-fit.spec.ts).

/** Cap height of Figtree as a share of the font size (uppercase letters only are drawn). */
export const CAP = 0.7;
/** Average uppercase advance of Figtree 800, used before the real text has been measured. */
export const GUESS_EM = 0.68;

/** Lines for the knockout words: the words themselves when there are 2 or 3, else balanced. */
export function knockoutLineCount(text: string, portrait: boolean): number {
	const words = text.trim().split(/\s+/).filter(Boolean);
	if (words.length <= 1) return 1;
	if (words.length <= 3) return words.length;
	const letters = words.join('').length;
	const per = portrait ? 8 : 11;
	const n = Math.ceil(letters / per);
	return Math.max(2, Math.min(portrait ? 4 : 3, n, words.length));
}

/** A rough width of a line at font-size 100, for the server render and the first paint. */
export function guessWidth(line: string): number {
	return Math.max(1, line.length) * GUESS_EM * 100;
}

/** Height from the stage bottom taken by the Scroll pill and the Dock (portrait fit stops above it). */
export const PILL_ZONE = 150;

export type FitOptions = {
	/**
	 * Portrait: when the stack is shorter than `fill` of the stage, stretch every line
	 * vertically by one factor (capped at `maxScale`) and centre it between `top` and `bottom`.
	 */
	stretch?: { top: number; bottom: number; fill?: number; maxScale?: number };
	/** Each line spans this share of the stage width. */
	span?: number;
	/** The whole block may take at most this share of the stage height. */
	maxHeight?: number;
	/** Gap between lines as a share of the stage height. */
	gap?: number;
};

export type FittedLine = { size: number; baseline: number; scaleY: number };

/**
 * Scale each line on its own to `span` of the width (`widths` are natural widths at font-size
 * 100), stack them with a tight gap, centre the block vertically, and scale all lines down
 * together when the stack would be taller than `maxHeight` of the stage.
 */
export function fitLines(
	widths: number[],
	W: number,
	H: number,
	{ span = 0.94, maxHeight = 0.92, gap = 0.02, stretch }: FitOptions = {}
): FittedLine[] {
	if (!widths.length) return [];
	let sizes = widths.map((w) => (100 * W * span) / Math.max(1, w));
	const gaps = gap * H * (widths.length - 1);
	const caps = sizes.reduce((a, s) => a + s * CAP, 0);
	const room = maxHeight * H;
	if (caps + gaps > room) {
		const k = Math.max(0, room - gaps) / caps;
		sizes = sizes.map((s) => s * k);
	}
	const capSum = sizes.reduce((a, s) => a + s * CAP, 0);
	let scaleY = 1;
	let area = [0, H];
	if (stretch) {
		const free = Math.max(1, stretch.bottom - stretch.top);
		const target = Math.min((stretch.fill ?? 0.84) * H, free);
		if (capSum + gaps < target) {
			scaleY = Math.min(stretch.maxScale ?? 2.8, (target - gaps) / capSum);
			area = [stretch.top, stretch.top + free];
		}
	}
	const total = capSum * scaleY + gaps;
	let top = area[0] + (area[1] - area[0] - total) / 2;
	return sizes.map((size) => {
		const baseline = top + size * CAP * scaleY;
		top = baseline + gap * H;
		return { size, baseline, scaleY };
	});
}

export type Phases = {
	/** Progress where the letters start to zoom (before it: a still hold). */
	zoomStart: number;
	/** Progress where the zoom is done and the footage is full bleed. */
	zoomEnd: number;
	/** Progress where the content starts to rise in. */
	contentStart: number;
	/** Progress where the content is fully in; it holds to 1. */
	contentEnd: number;
	/** Resting points the scroll snaps to. */
	snap: number[];
};

export const DESKTOP_PHASES: Phases = {
	zoomStart: 0.12,
	zoomEnd: 0.62,
	contentStart: 0.8,
	contentEnd: 0.92,
	snap: [0, 0.7, 1]
};
export const PHONE_PHASES: Phases = {
	zoomStart: 0.1,
	zoomEnd: 0.55,
	contentStart: 0.72,
	contentEnd: 0.85,
	snap: [0, 0.635, 1]
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

/** What the hero shows at scroll progress `p` (0 to 1). */
export function phaseAt(p: number, ph: Phases) {
	return {
		zoom: seg(p, ph.zoomStart, ph.zoomEnd),
		content: seg(p, ph.contentStart, ph.contentEnd),
		cue: p <= 0.03
	};
}

/** The next resting point below `p` going down (or the last one), used by the Scroll button. */
export function nextRest(p: number, snap: number[]): number {
	return snap.find((s) => s > p + 0.02) ?? snap[snap.length - 1];
}

/**
 * A hero with no knockout letters AND no words over the footage is a broken state (the knockout
 * element is hidden and the content has not risen). Opacities are the live computed ones.
 * Full bleed footage with nothing over it is fine: the knockout element stays at 1 there.
 */
export function isBlankHero(knock: number, lede: number): boolean {
	return knock < 0.05 && lede < 0.05;
}
