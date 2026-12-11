// Browser side of adding a picture: make the web sizes before anything is sent, so originals
// never reach the app. Shared by MediaUpload (one item) and BulkUpload (a queue).

export const MEDIA_WIDTHS = [1200, 2400] as const;
/** The small WebP copies for phones and tiles (MEDIA_LIMITS.small), only below the first JPEG. */
export const SMALL_WIDTHS = [480, 800] as const;
export const VIDEO_BYTES = 20_000_000;

export async function shrink(
	bitmap: ImageBitmap,
	width: number,
	type: 'image/jpeg' | 'image/webp' = 'image/jpeg'
): Promise<Blob> {
	const w = Math.min(width, bitmap.width);
	const h = Math.round((bitmap.height * w) / bitmap.width);
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('canvas');
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(bitmap, 0, 0, w, h);
	return new Promise((ok, no) =>
		canvas.toBlob(
			(b) => (b ? ok(b) : no(new Error('encode'))),
			type,
			type === 'image/webp' ? 0.8 : 0.85
		)
	);
}

/**
 * Small WebP copies of a video's poster JPEG (2026-12-11), as `[width, blob]`: only below the
 * still's own width, and none from a browser that cannot write WebP. Sent as `poster-small-<w>`.
 */
export async function posterSmall(still: Blob): Promise<[number, Blob][]> {
	try {
		const bitmap = await createImageBitmap(still);
		const out: [number, Blob][] = [];
		for (const w of SMALL_WIDTHS) {
			if (w >= bitmap.width) continue;
			const b = await shrink(bitmap, w, 'image/webp');
			if (b.type !== 'image/webp') break;
			out.push([w, b]);
		}
		bitmap.close();
		return out;
	} catch {
		return [];
	}
}

/** The form fields for a picture: one JPEG per width it can fill (a small one gets its own width). */
export async function pictureForm(f: File): Promise<FormData> {
	const bitmap = await createImageBitmap(f);
	const form = new FormData();
	const widths = MEDIA_WIDTHS.filter((w, i) => i === 0 || bitmap.width >= w);
	for (const w of widths) {
		form.append(`file-${w}`, await shrink(bitmap, w), `${w}.jpg`);
		form.append(`width-${w}`, String(Math.min(w, bitmap.width)));
	}
	// Small WebP copies for phones and tiles. A browser that cannot write WebP hands back a PNG:
	// then none is sent, and the picture still works from its JPEGs.
	const first = Math.min(MEDIA_WIDTHS[0], bitmap.width);
	for (const w of SMALL_WIDTHS) {
		if (w >= first) continue;
		const b = await shrink(bitmap, w, 'image/webp');
		if (b.type !== 'image/webp') break;
		form.append(`small-${w}`, b, `${w}.webp`);
	}
	bitmap.close();
	return form;
}
