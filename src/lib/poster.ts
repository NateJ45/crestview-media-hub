// A video's poster is one address (`<video poster>` takes no srcset), so the public pages pick
// the size in the browser (2026-12-11, docs/REFERENCE.md "Media library"): the smallest copy in
// the poster's srcset (`PublicVideo.posterSet`: small WebP copies, then the JPEG) that is at
// least as wide as the clip on this screen, else the widest. Device pixels count up to 2 (`POSTER_DPR`):
// a poster shows for a moment before the clip plays over it, and at 3x a phone would always
// fall back to the full JPEG.

/** The most device pixels per CSS pixel a poster is picked for. */
export const POSTER_DPR = 2;

/** The entries of a `url 480w, url 800w` srcset, narrowest first. */
export function srcsetEntries(srcset: string | null | undefined): { src: string; width: number }[] {
	return (srcset ?? '')
		.split(',')
		.map((part) => part.trim().split(/\s+/))
		.map(([src, w]) => ({ src, width: Number(/^(\d+)w$/.exec(w ?? '')?.[1] ?? NaN) }))
		.filter((e) => e.src && Number.isFinite(e.width))
		.sort((a, b) => a.width - b.width);
}

/** The narrowest entry at least `need` pixels wide, else the widest; undefined with none. */
export function pickFromSrcset(
	srcset: string | null | undefined,
	need: number
): string | undefined {
	const all = srcsetEntries(srcset);
	if (!all.length) return undefined;
	return (all.find((e) => e.width >= need) ?? all[all.length - 1]).src;
}

/** The poster for a clip drawn `cssWidth` wide on this screen (device pixels counted, up to 2). */
export function posterFor(
	srcset: string | null | undefined,
	cssWidth: number,
	fallback?: string | null
): string | undefined {
	const dpr =
		typeof devicePixelRatio === 'number' && devicePixelRatio > 0
			? Math.min(devicePixelRatio, POSTER_DPR)
			: 1;
	return pickFromSrcset(srcset, Math.ceil(cssWidth * dpr)) ?? fallback ?? undefined;
}
