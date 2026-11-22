// Shrink a picture in the browser before it is uploaded, so a phone photo of several MB
// becomes a web-sized picture under the server's cap. Pictures that are already small, SVGs
// and GIFs (which may be animated) go up untouched. The server enforces the cap again.

export const MAX_WIDTH = 1600;
/** The default server cap for one picture (a feature with its own cap passes it in). */
export const DEFAULT_MAX_BYTES = 700 * 1024;
/** Room left under the cap for multipart overhead and rounding. */
const HEADROOM_BYTES = 8 * 1024;
/** A picture at or under this size and width is not touched. */
const LEAVE_ALONE_BYTES = 300 * 1024;

/** Dimensions that fit `maxWidth` wide, same shape, never enlarged. */
export function fitWithin(
	width: number,
	height: number,
	maxWidth = MAX_WIDTH
): { width: number; height: number } {
	if (width <= maxWidth) return { width, height };
	return { width: maxWidth, height: Math.max(1, Math.round((height * maxWidth) / width)) };
}

export interface Downsized {
	file: File;
	/** What was done, in words, for the person to see. */
	note: string;
}

const QUALITIES = [0.85, 0.75, 0.65, 0.55, 0.45];

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
	return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`;

/**
 * Re-encode as WebP (or JPEG where the browser cannot make WebP) at up to 1600 px wide,
 * lowering the quality and then the size until it is under the cap. Throws an Error with a
 * plain-words message if it cannot.
 */
export async function downsizeImage(file: File, maxBytes = DEFAULT_MAX_BYTES): Promise<Downsized> {
	const TARGET_BYTES = maxBytes - HEADROOM_BYTES;
	if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
		return { file, note: `${kb(file.size)}, added as it is.` };
	}
	if (!file.type.startsWith('image/')) throw new Error('That file is not a picture.');

	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(file);
	} catch {
		throw new Error('This browser could not open that picture. Try a JPEG or PNG.');
	}
	try {
		if (
			file.size <= LEAVE_ALONE_BYTES &&
			bitmap.width <= MAX_WIDTH &&
			['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
		) {
			return { file, note: `${kb(file.size)}, added as it is.` };
		}

		let { width, height } = fitWithin(bitmap.width, bitmap.height);
		const canvas = document.createElement('canvas');
		for (let round = 0; round < 4; round++) {
			canvas.width = width;
			canvas.height = height;
			const ctx = canvas.getContext('2d');
			if (!ctx) throw new Error('This browser could not shrink that picture.');
			// A white sheet under it, so a transparent PNG does not turn black if it ends up a JPEG.
			ctx.fillStyle = '#fff';
			ctx.fillRect(0, 0, width, height);
			ctx.drawImage(bitmap, 0, 0, width, height);
			for (const q of QUALITIES) {
				let blob = await toBlob(canvas, 'image/webp', q);
				if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', q);
				if (blob && blob.size <= TARGET_BYTES) {
					const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
					const name = file.name.replace(/\.[^.]*$/, '') || 'picture';
					return {
						file: new File([blob], `${name}.${ext}`, { type: blob.type }),
						note: `Shrunk from ${kb(file.size)} to ${kb(blob.size)}.`
					};
				}
			}
			width = Math.max(320, Math.round(width * 0.8));
			height = Math.max(1, Math.round(height * 0.8));
		}
		throw new Error('That picture is still too big after shrinking. Try a smaller one.');
	} finally {
		bitmap.close();
	}
}
