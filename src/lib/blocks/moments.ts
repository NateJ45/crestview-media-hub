// Pure pieces of the moments showcase, so the component stays thin and the tests can pin the
// behaviour down: which items count (only public-ready ones, dropped when they do not resolve),
// the arrival grid, the thumbnail strip, the counter and the easing. DESIGN.md "Public pages
// and blocks".
import { photoSrc, photoSrcset, type Photo } from '#lib/content/photos.js';
import { resolvePhoto, type LibraryPhotos } from './photos';
import type { MomentItem } from './types';
import { pickVideo, type LibraryVideos } from './videos';

/** Below this many resolved items the stage is not worth building: a plain grid shows. */
export const MIN_STAGE = 5;
export const DEFAULT_FEATURED = 8;
export const MAX_ITEMS = 40;
export const GRID_COLUMNS = 5;

/** One item that resolved, ready to draw. */
export type Moment = {
	id: string;
	kind: 'photo' | 'video';
	/** The title: the caption, or the media's own description when the caption is empty. */
	caption: string;
	/** Alt text for the picture; always the caption (or the media's alt). */
	alt: string;
	/** The still: the photo, or a video's poster. null = a drawn navy panel. */
	still: { src: string; srcset?: string; position: string } | null;
	video?: { src: string; poster: string | null; posterSet?: string | null; position: string };
};

const fromPhoto = (p: Photo) => ({
	src: photoSrc(p),
	srcset: photoSrcset(p),
	position: p.position ?? '50% 50%'
});

/**
 * The items that resolve: a `media:<id>` with a public-ready photo or video behind it. The
 * server already left unready pictures out of the library maps, so anything missing from both
 * maps (and not one of the hub's own six) is dropped here. Order is kept.
 */
export function resolveMoments(
	items: readonly MomentItem[],
	photos?: LibraryPhotos | null,
	videos?: LibraryVideos | null
): Moment[] {
	const out: Moment[] = [];
	for (const item of items.slice(0, MAX_ITEMS)) {
		const caption = item.caption.trim();
		const video = pickVideo(item.media, videos);
		if (video) {
			const text = caption || video.alt;
			out.push({
				id: item.media,
				kind: 'video',
				caption: text,
				alt: text,
				still: video.poster ? { src: video.poster, position: video.objectPosition } : null,
				video: {
					src: video.src,
					poster: video.poster,
					posterSet: video.posterSet,
					position: video.objectPosition
				}
			});
			continue;
		}
		const photo = resolvePhoto(item.media, photos);
		if (!photo) continue;
		const text = caption || photo.alt;
		out.push({ id: item.media, kind: 'photo', caption: text, alt: text, still: fromPhoto(photo) });
	}
	return out;
}

/** The hub's approved photos as moments, for dev and for a library that is not ready yet. */
export function fallbackMoments(list: readonly Photo[]): Moment[] {
	return list.map((p) => ({
		id: `media:${p.stem}`,
		kind: 'photo' as const,
		caption: p.alt,
		alt: p.alt,
		still: fromPhoto(p)
	}));
}

export type MomentsPlan =
	| { mode: 'stage'; moments: Moment[] }
	| { mode: 'grid'; moments: Moment[] }
	| { mode: 'none'; moments: [] };

/**
 * What to draw. Fewer than MIN_STAGE resolved items are topped up with the approved photos
 * (`fallback`, never repeating one already shown), so dev and a still-empty library show
 * something. If that still leaves fewer than MIN_STAGE, a simple grid of what there is; with
 * nothing at all, nothing.
 */
export function planMoments(resolved: Moment[], fallback: Moment[] = []): MomentsPlan {
	let moments = resolved;
	if (moments.length < MIN_STAGE) {
		const have = new Set(moments.map((m) => m.id));
		moments = [...moments, ...fallback.filter((m) => !have.has(m.id))].slice(0, MAX_ITEMS);
	}
	if (moments.length === 0) return { mode: 'none', moments: [] };
	return moments.length >= MIN_STAGE ? { mode: 'stage', moments } : { mode: 'grid', moments };
}

/** How many items are featured: the field (1 to 12), else 8, never more than there are. */
export function featuredCount(featured: number | undefined, total: number): number {
	const n = Number.isInteger(featured) ? (featured as number) : DEFAULT_FEATURED;
	return Math.max(1, Math.min(n, 12, total));
}

/** Rows per column of the arrival grid: 7, so the columns run past the top and bottom of the screen and always hold 35 tiles (items repeat). */
export const rowsFor = (): number => 7;

/**
 * The arrival grid: [column][row] of item indexes, GRID_COLUMNS by rowsFor(). The centre
 * tile (middle column, middle row) is item 0, the first featured moment, so the tile that grows
 * to fill the screen already shows it. The rest take the other items in turn and repeat when
 * there are fewer items than tiles.
 */
export function arrangeTiles(count: number): {
	grid: number[][];
	centre: { col: number; row: number };
} {
	const rows = rowsFor();
	const centre = { col: Math.floor(GRID_COLUMNS / 2), row: Math.floor(rows / 2) };
	let k = 0;
	const grid: number[][] = [];
	for (let c = 0; c < GRID_COLUMNS; c++) {
		const col: number[] = [];
		for (let r = 0; r < rows; r++) {
			if (c === centre.col && r === centre.row) col.push(0);
			else col.push(count > 1 ? 1 + (k++ % (count - 1)) : 0);
		}
		grid.push(col);
	}
	return { grid, centre };
}

/** The column's start offset: alternate columns come from above and below. */
export const columnDirection = (col: number): 1 | -1 => (col % 2 === 0 ? -1 : 1);

/** Next and previous index in a ring of `total`. */
export const stepIndex = (i: number, by: 1 | -1, total: number): number =>
	total <= 0 ? 0 : (((i + by) % total) + total) % total;

/** The counter's two numbers, "1" and "8", for item `i` (0-based) of `total`. */
export const counterOf = (i: number, total: number): { now: number; total: number } => ({
	now: Math.min(Math.max(i, 0), Math.max(total - 1, 0)) + 1,
	total
});

/**
 * A CSS cubic-bezier(x1, y1, x2, y2) as an easing function (progress 0..1 to 0..1), so GSAP can
 * use the exact curve without a plugin. Newton steps with a bisection fallback.
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
	const cx = 3 * x1;
	const bx = 3 * (x2 - x1) - cx;
	const ax = 1 - cx - bx;
	const cy = 3 * y1;
	const by = 3 * (y2 - y1) - cy;
	const ay = 1 - cy - by;
	const sx = (s: number) => ((ax * s + bx) * s + cx) * s;
	const sy = (s: number) => ((ay * s + by) * s + cy) * s;
	const dx = (s: number) => (3 * ax * s + 2 * bx) * s + cx;
	return (x: number) => {
		if (x <= 0) return 0;
		if (x >= 1) return 1;
		let s = x;
		for (let i = 0; i < 8; i++) {
			const err = sx(s) - x;
			if (Math.abs(err) < 1e-6) return sy(s);
			const d = dx(s);
			if (Math.abs(d) < 1e-6) break;
			s -= err / d;
		}
		let lo = 0;
		let hi = 1;
		s = x;
		while (lo < hi) {
			const v = sx(s);
			if (Math.abs(v - x) < 1e-6) break;
			if (x > v) lo = s;
			else hi = s;
			s = (hi - lo) / 2 + lo;
			if (hi - lo < 1e-7) break;
		}
		return sy(s);
	};
}

/** The arrival's column curve, cubic-bezier(0.8, 0, 0.1, 1). */
export const ARRIVE_EASE = cubicBezier(0.8, 0, 0.1, 1);

/** The strip layout shows at most this many tiles. */
export const STRIP_MAX = 24;
/** The strip's sideways drift with the page scroll never exceeds this share of the row's overflow. */
export const STRIP_DRIFT = 0.12;

/** The strip's tiles: every moment that has a still or a clip, in order, up to STRIP_MAX. */
export const stripMoments = (moments: readonly Moment[]): Moment[] =>
	moments.filter((m) => m.still || m.video).slice(0, STRIP_MAX);

/** The drift in pixels for a row that overflows by `overflow` px (never negative). */
export const stripDrift = (overflow: number): number => Math.max(0, overflow) * STRIP_DRIFT;

/** Fixed small tilts in degrees, repeated by index (never random): between -1.5 and 1.5. */
export const STRIP_TILTS = [-1.5, 1.1, -0.8, 1.5, -1.2, 0.8] as const;
export const stripTilt = (i: number): number =>
	STRIP_TILTS[Math.abs(Math.trunc(i)) % STRIP_TILTS.length];

/**
 * How centred a tile is: 1 when its centre is at `mid`, easing to 0 one tile-width and a half
 * away. Drives the straightening (rotation) and the fade (opacity) of the strip.
 */
export function stripFocus(centre: number, mid: number, width: number): number {
	if (!(width > 0)) return 1;
	const d = Math.min(1, Math.abs(centre - mid) / (width * 1.5));
	return 1 - d * d * (3 - 2 * d);
}

/** The index of the tile whose centre is nearest `at` (the row's centre); 0 when there are none. */
export function litTile(centres: readonly number[], at: number): number {
	let best = 0;
	for (let i = 1; i < centres.length; i++)
		if (Math.abs(centres[i] - at) < Math.abs(centres[best] - at)) best = i;
	return best;
}

/** The gallery layout shows at most this many tiles (three rows of ten; 18 until 2026-12-03). */
export const GALLERY_MAX = 30;
/** The gallery's rows. */
export const GALLERY_ROWS = 3;
/** Tile shapes (width / height), fixed by index so nothing is random. */
export const GALLERY_SHAPES = [0.8, 1.5, 1, 1.25, 0.75, 1.6, 1.1, 0.8, 1.33] as const;

/** The gallery's tiles: every moment with a still (a clip shows its poster), up to GALLERY_MAX. */
export const galleryMoments = (moments: readonly Moment[]): Moment[] =>
	moments.filter((m) => m.still).slice(0, GALLERY_MAX);

/** The shape of tile `i`, width over height. */
export const galleryShape = (i: number): number =>
	GALLERY_SHAPES[Math.abs(Math.trunc(i)) % GALLERY_SHAPES.length];

/** Tile indices per row, dealt in turn (0, 3, 6... in the first row), so each row mixes the set. */
export function galleryRows(count: number, rows = GALLERY_ROWS): number[][] {
	const out: number[][] = Array.from({ length: Math.max(1, rows) }, () => []);
	for (let i = 0; i < count; i++) out[i % out.length].push(i);
	return out.filter((r) => r.length);
}

/**
 * How far row `r` is moved sideways at progress `p` (0..1 through the track), in pixels, for a
 * row that overflows the screen by `overflow`. Rows alternate direction: even rows travel left
 * from 0, odd rows start shifted left and travel right, and the middle row goes a little slower.
 */
export function galleryPan(p: number, overflow: number, r: number): number {
	const o = Math.max(0, overflow);
	const t = p < 0 ? 0 : p > 1 ? 1 : Number.isFinite(p) ? p : 0;
	const speed = r % 2 === 1 ? 0.8 : 1;
	return Math.round(r % 2 === 1 ? -o * speed * (1 - t) : -o * speed * t) || 0;
}

/** The opening move as the gallery arrives: the rows start 1.3 times larger and settle to 1
 * over the first quarter of the track. */
export function galleryZoom(p: number): number {
	const t = Math.min(1, Math.max(0, Number.isFinite(p) ? p / 0.25 : 1));
	const e = 1 - (1 - t) ** 3;
	return Math.round((1.3 - 0.3 * e) * 1000) / 1000;
}

/**
 * Decorative repeats for row `r` on the wide stage: tile indexes to add after the row's own so it
 * holds at least `min` pictures and so overflows the screen and has room to slide. Repeats cycle
 * through every tile, starting at a different place per row so neighbours rarely match. They are
 * drawn aria-hidden and inert; the row's own tiles stay the only buttons. Empty when there is
 * nothing to repeat or the row is already long enough.
 */
export function galleryEcho(rowLength: number, count: number, r: number, min = 8): number[] {
	if (count < 1 || rowLength >= min) return [];
	const out: number[] = [];
	for (let k = 0; out.length < min - rowLength; k++) out.push((r * 2 + 1 + k) % count);
	return out;
}

/**
 * The year's events for home's numbered index (2026-12-12): every `life-<event>-NN` picture
 * belongs to one event, named here in plain words. `when` is a season or a point in the church
 * year, never a date or a person; left off where it is not certain. Events with no pictures in the
 * wall do not show, and an id that is not `life-<event>-NN` (a clip, `moment-04`) belongs to none.
 */
export const EVENT_INFO: Record<string, { name: string; when?: string }> = {
	ash: { name: 'Ash Wednesday', when: 'Lent' },
	souper: { name: 'Souper supper' },
	maundy: { name: 'Maundy Thursday', when: 'Holy Week' },
	easter: { name: 'Easter morning', when: 'Spring' },
	fair: { name: 'The craft fair' },
	vbs: { name: 'Vacation Bible School', when: 'Summer' },
	sunday: { name: 'An ordinary Sunday', when: 'All year' },
	shoebox: { name: 'Shoebox gifts', when: 'Autumn' }
};

/** The order the index reads in: the church year, Lent first, then the rest. */
const EVENT_ORDER = ['ash', 'souper', 'maundy', 'easter', 'fair', 'vbs', 'shoebox', 'sunday'];

export type YearEvent = {
	key: string;
	name: string;
	when?: string;
	/** Indexes into the wall's tiles, in tile order; the first is the row's thumbnail. */
	tiles: number[];
};

/** The event a moment id belongs to (`media:life-easter-04` gives `easter`), or null. */
export const eventKey = (id: string): string | null =>
	/^media:life-([a-z]+)-\d+$/.exec(id)?.[1] ?? null;

/** The index's rows from the wall's tiles: only known events with at least one picture. */
export function yearEvents(tiles: readonly Moment[]): YearEvent[] {
	const by = new Map<string, number[]>();
	tiles.forEach((m, i) => {
		const k = eventKey(m.id);
		if (k && EVENT_INFO[k]) by.set(k, [...(by.get(k) ?? []), i]);
	});
	const rank = (k: string) => {
		const r = EVENT_ORDER.indexOf(k);
		return r < 0 ? EVENT_ORDER.length : r;
	};
	return [...by.keys()]
		.sort((a, b) => rank(a) - rank(b))
		.map((key) => ({ key, ...EVENT_INFO[key], tiles: by.get(key)! }));
}
