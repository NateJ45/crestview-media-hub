// Browser side of adding a picture: make the web sizes before anything is sent, so originals
// never reach the app. Shared by MediaUpload (one item) and BulkUpload (a queue).

export const MEDIA_WIDTHS = [1200, 2400] as const;
export const VIDEO_BYTES = 20_000_000;

export async function shrink(bitmap: ImageBitmap, width: number): Promise<Blob> {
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
		canvas.toBlob((b) => (b ? ok(b) : no(new Error('encode'))), 'image/jpeg', 0.85)
	);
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
	bitmap.close();
	return form;
}
