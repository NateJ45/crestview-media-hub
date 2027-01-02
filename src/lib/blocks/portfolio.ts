// Pure pieces of the Creative page's portfolio blocks (public lift step 10): which pictures of
// "Selected work" resolve and how they sit on the uneven grid, and which clips of the contact
// sheet resolve. No DOM here, so the layout and the numbering can be tested.
import type { Photo } from '#lib/content/photos.js';
import { resolvePhoto, type LibraryPhotos } from './photos';
import type { FrameItem, WorkItem } from './types';
import { pickVideo, type LibraryVideos } from './videos';

export const WORK_MAX = 24;
export const FRAMES_MAX = 12;
/** Below this many resolved pictures the library is topped up with the hub's approved photos (dev and a library not ready yet). */
export const WORK_MIN = 4;

/** One picture of the grid, ready to draw. */
export type Work = {
	/** Place on the grid, from 0. */
	index: number;
	/** "01", "02"...: the small figure number. */
	figure: string;
	photo: Photo;
	caption: string;
	when: string;
	/** big: the wide cell of its row; small: the narrow one. */
	cell: 'big' | 'small';
	/** The picture's frame shape: landscape or portrait (the aspect ratio is fixed, so nothing moves as it loads). */
	shape: 'landscape' | 'portrait';
	/** Where the narrow cell of a row sits: top or bottom of the row's height. */
	rest: 'start' | 'end';
	/** On a phone: the whole width, or half of it beside the next narrow one. */
	phone: 'wide' | 'half';
};

export const figureOf = (i: number) => String(i + 1).padStart(2, '0');

/**
 * The grid's rhythm. Two to a row; the wide cell swaps sides every row (7 columns of 12, then 5),
 * the narrow one rests against the top or the bottom of the row in turn, so the white space falls
 * in different places and the grid reads as placed, not flowed. A lone last picture takes the wide
 * cell, so the page never ends on a hole.
 */
export function cellAt(
	i: number
): Omit<Work, 'index' | 'figure' | 'photo' | 'caption' | 'when' | 'phone'> {
	const row = Math.floor(i / 2);
	const side = i % 2;
	const big = (row + side) % 2 === 0;
	return {
		cell: big ? 'big' : 'small',
		shape: big ? 'landscape' : 'portrait',
		rest: row % 2 === 0 ? 'start' : 'end'
	};
}

/**
 * The pictures that resolve, in order (library pictures only ever appear when public ready: the
 * server leaves the others out of the map). Fewer than WORK_MIN are topped up from `fallback`.
 */
export function resolveWork(
	items: readonly WorkItem[],
	library?: LibraryPhotos | null,
	fallback: readonly Photo[] = []
): Work[] {
	const found: { photo: Photo; caption: string; when: string }[] = [];
	const seen = new Set<string>();
	for (const item of items.slice(0, WORK_MAX)) {
		const photo = resolvePhoto(item.photo, library);
		if (!photo || seen.has(photo.stem)) continue;
		seen.add(photo.stem);
		found.push({
			photo,
			caption: item.caption.trim() || photo.alt,
			when: (item.when ?? '').trim()
		});
	}
	if (found.length < WORK_MIN) {
		for (const photo of fallback) {
			if (found.length >= WORK_MIN) break;
			if (seen.has(photo.stem)) continue;
			seen.add(photo.stem);
			found.push({ photo, caption: photo.alt, when: '' });
		}
	}
	let out = found.map((f, index) => ({
		...f,
		index,
		figure: figureOf(index),
		...cellAt(index)
	}));
	// A lone last picture takes the wide cell and the landscape frame.
	if (out.length % 2 === 1) {
		const last = out[out.length - 1];
		out = [...out.slice(0, -1), { ...last, cell: 'big', shape: 'landscape' }];
	}
	return pairOnPhones(out);
}

/**
 * A phone has one column. The wide cell swaps sides every row, so two narrow pictures often follow
 * each other in the reading order: those two stand side by side, and every other picture keeps the
 * whole width. The order never changes, and no picture is left alone beside a hole.
 */
export function pairOnPhones(list: readonly Omit<Work, 'phone'>[]): Work[] {
	const out: Work[] = list.map((w) => ({ ...w, phone: 'wide' }));
	for (let i = 0; i < out.length - 1; i++) {
		if (out[i].cell !== 'small' || out[i + 1].cell !== 'small') continue;
		out[i].phone = 'half';
		out[++i].phone = 'half';
	}
	return out;
}

/** One clip of the contact sheet, ready to draw. */
export type Frame = {
	index: number;
	figure: string;
	id: string;
	caption: string;
	src: string;
	poster: string | null;
	posterSet: string | null;
	position: string;
};

/** The clips that resolve (a media ref with a public-ready video behind it), in order, at most FRAMES_MAX. */
export function resolveFrames(items: readonly FrameItem[], videos?: LibraryVideos | null): Frame[] {
	const out: Frame[] = [];
	for (const item of items.slice(0, FRAMES_MAX)) {
		const v = pickVideo(item.media, videos);
		if (!v) continue;
		const index = out.length;
		out.push({
			index,
			figure: figureOf(index),
			id: item.media,
			caption: item.caption.trim() || v.alt,
			src: v.src,
			poster: v.poster ?? null,
			posterSet: v.posterSet ?? null,
			position: v.objectPosition
		});
	}
	return out;
}

/** The next frame in a ring (-1 = previous). */
export const stepFrame = (i: number, by: -1 | 1, n: number) => (n <= 0 ? 0 : (i + by + n) % n);
