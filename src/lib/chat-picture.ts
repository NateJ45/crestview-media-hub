// Getting a picture ready in the browser before it goes into a chat room (team chat step 5,
// docs/REFERENCE.md "Team chat"). No dependency: the browser's own decoder and a canvas. A big photo is
// shrunk to PICTURE_EDGE on its longest side and saved as a JPEG (which also turns it the right
// way up and drops its camera details on the way); a small PNG or WebP goes as it is. The server
// never trusts any of this: it reads the real type from the bytes, checks the size and strips
// location again (strip-location.ts) before anything reaches R2.
import { MAX_PICTURE_BYTES, PICTURE_EDGE, PICTURE_MIMES, type PictureProblem } from '#lib/chat.js';

/** Below this a PNG or WebP that already fits is sent untouched. */
const KEEP_BYTES = 1_500_000;
const JPEG_QUALITY = 0.85;

export type Prepared =
	{ ok: true; blob: Blob; name: string } | { ok: false; problem: PictureProblem };

const isPictureType = (t: string) => (PICTURE_MIMES as readonly string[]).includes(t);

/** The longest-side scale that brings (w, h) within `edge`, never upwards. */
export const fitScale = (w: number, h: number, edge = PICTURE_EDGE): number =>
	w > 0 && h > 0 ? Math.min(1, edge / Math.max(w, h)) : 1;

function encode(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
	return new Promise((done) => canvas.toBlob((b) => done(b), type, quality));
}

/** Make one picked or pasted file ready to send, or say calmly why it cannot go. */
export async function preparePicture(file: File | Blob): Promise<Prepared> {
	const type = file.type.toLowerCase();
	if (!isPictureType(type)) return { ok: false, problem: 'type' };
	const name = 'name' in file && typeof file.name === 'string' ? file.name : 'picture';
	let bitmap: ImageBitmap | null = null;
	try {
		bitmap = await createImageBitmap(file);
	} catch {
		return { ok: false, problem: 'unread' };
	}
	const scale = fitScale(bitmap.width, bitmap.height);
	// Small enough already: send it as it is (the server strips its location either way).
	if (scale === 1 && file.size <= KEEP_BYTES) {
		bitmap.close();
		return { ok: true, blob: file, name };
	}
	try {
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.round(bitmap.width * scale));
		canvas.height = Math.max(1, Math.round(bitmap.height * scale));
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('no canvas');
		ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
		const blob = await encode(canvas, 'image/jpeg', JPEG_QUALITY);
		if (blob && blob.size <= MAX_PICTURE_BYTES)
			return { ok: true, blob, name: name.replace(/\.[a-z0-9]+$/i, '') + '.jpg' };
	} catch {
		// Fall back to the file as picked.
	} finally {
		bitmap.close();
	}
	return file.size <= MAX_PICTURE_BYTES
		? { ok: true, blob: file, name }
		: { ok: false, problem: 'big' };
}
