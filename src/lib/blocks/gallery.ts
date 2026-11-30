// Pure helpers for the `gallery` block (components/blocks/GalleryBlock.svelte), so the tiles,
// the lightbox order and the arrow keys are tested without a browser. DESIGN.md "Gallery block".
import type { Photo } from '#lib/content/photos.js';
import { resolvePhoto, type LibraryPhotos } from './photos';
import type { GalleryItem } from './types';

export const GALLERY_MAX = 9;

export type Tile = {
	/** Place in the block's list. */
	index: number;
	caption: string;
	size: GalleryItem['size'];
	/** The picture, or undefined: a drawn panel (missing, unreleased, not a picture). */
	photo: Photo | undefined;
	/** Place among the tiles that have a picture (what the lightbox opens), or -1 for a panel. */
	shown: number;
};

/** The tiles in order, at most GALLERY_MAX; each knows whether it has a picture to open. */
export function galleryTiles(
	items: readonly GalleryItem[],
	library?: LibraryPhotos | null
): Tile[] {
	let shown = 0;
	return items.slice(0, GALLERY_MAX).map((item, index) => {
		const photo = resolvePhoto(item.photo, library);
		return {
			index,
			caption: item.caption,
			size: item.size,
			photo,
			shown: photo ? shown++ : -1
		};
	});
}

/** The tiles the lightbox can step through. */
export const openable = (tiles: readonly Tile[]) => tiles.filter((t) => t.photo);

/** The next place in a ring of `n` (-1 = previous). */
export const stepIndex = (i: number, by: -1 | 1, n: number) => (n <= 0 ? 0 : (i + by + n) % n);

/** The key presses the lightbox answers: arrows and Home and End. Escape is the dialog's own. */
export function keyStep(key: string, i: number, n: number): number | null {
	if (n <= 0) return null;
	if (key === 'ArrowRight' || key === 'ArrowDown') return stepIndex(i, 1, n);
	if (key === 'ArrowLeft' || key === 'ArrowUp') return stepIndex(i, -1, n);
	if (key === 'Home') return 0;
	if (key === 'End') return n - 1;
	return null;
}

/** The row's nearest tile to its left edge, from each tile's offset (the phone count "3 / 7"). */
export function nearestTile(offsets: readonly number[], scrollLeft: number): number {
	let best = 0;
	for (let i = 1; i < offsets.length; i++)
		if (Math.abs(offsets[i] - scrollLeft) < Math.abs(offsets[best] - scrollLeft)) best = i;
	return best;
}

/** Swipe in the lightbox: a horizontal drag of at least 48px, mostly sideways. */
export function swipeStep(dx: number, dy: number): -1 | 1 | null {
	if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
	return dx < 0 ? 1 : -1;
}

/** Delay (ms) before tile `i` rises in as the grid enters: 70ms apart, never more than 560. */
export const riseDelay = (i: number) => Math.min(Math.max(0, Math.floor(i)), 8) * 70;
