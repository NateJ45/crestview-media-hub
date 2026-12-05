// The browser side of chat files (build A2, docs/REFERENCE.md "Team chat" "Files"): get a picked file
// ready and send it to /my/chat/attach with progress. No dependency. Big pictures are shrunk to a
// JPEG (`preparePicture`), and a phone's HEIC picture is turned into a JPEG by the browser's own
// decoder where it can (Safari can; where it cannot, the person is told calmly to share it as a
// JPEG). The server trusts none of this: it checks the name and the bytes again and strips
// location from pictures and video.
import { preparePicture } from '#lib/chat-picture.js';
import { FILE_WORDS, MAX_FILE_BYTES, extOf, isHeicName } from '#lib/chat-attach.js';

export type Ready = { ok: true; blob: Blob; name: string } | { ok: false; message: string };

const HEIC_WORDS = 'This phone picture could not be turned into a JPEG here. Share it as a JPEG.';

/** HEIC to JPEG with the browser's own decoder, or null. */
async function heicToJpeg(file: File): Promise<Blob | null> {
	try {
		const bitmap = await createImageBitmap(file);
		const canvas = document.createElement('canvas');
		canvas.width = bitmap.width;
		canvas.height = bitmap.height;
		canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
		bitmap.close();
		return await new Promise((done) => canvas.toBlob((b) => done(b), 'image/jpeg', 0.88));
	} catch {
		return null;
	}
}

/** Make one picked, dropped or pasted file ready to upload, or say calmly why it cannot go. */
export async function prepareFile(file: File): Promise<Ready> {
	const name = file.name || 'file';
	if (isHeicName(name) || /image\/hei[cf]/i.test(file.type)) {
		const jpeg = await heicToJpeg(file);
		if (!jpeg) return { ok: false, message: HEIC_WORDS };
		const r = await preparePicture(new File([jpeg], 'p.jpg', { type: 'image/jpeg' }));
		return r.ok
			? { ok: true, blob: r.blob, name: name.replace(/\.[a-z0-9]+$/i, '') + '.jpg' }
			: { ok: false, message: HEIC_WORDS };
	}
	if (['jpg', 'jpeg', 'png', 'webp'].includes(extOf(name))) {
		const r = await preparePicture(file);
		if (r.ok) {
			const keepName = r.name.endsWith('.jpg') && !/\.jpe?g$/i.test(name);
			return {
				ok: true,
				blob: r.blob,
				name: keepName ? name.replace(/\.[a-z0-9]+$/i, '.jpg') : name
			};
		}
	}
	if (file.size > MAX_FILE_BYTES) return { ok: false, message: FILE_WORDS.big };
	if (!file.size) return { ok: false, message: FILE_WORDS.empty };
	return { ok: true, blob: file, name };
}

export type Uploaded =
	| { ok: true; id: string; kind: string; name: string; bytes: number }
	| { ok: false; message: string };

/** Send one file for a message about to go to `room`. `onprogress` gets 0 to 1. */
export function uploadFile(
	room: string,
	blob: Blob,
	name: string,
	opts: { voice?: boolean; durationMs?: number } = {},
	onprogress?: (share: number) => void
): Promise<Uploaded> {
	return new Promise((done) => {
		const x = new XMLHttpRequest();
		x.open('POST', '/my/chat/attach');
		x.setRequestHeader('content-type', 'application/octet-stream');
		x.setRequestHeader('x-chat-room', room);
		x.setRequestHeader('x-file-name', encodeURIComponent(name));
		if (opts.voice) {
			x.setRequestHeader('x-voice', '1');
			x.setRequestHeader('x-duration-ms', String(Math.round(opts.durationMs ?? 0)));
		}
		x.upload.onprogress = (e) => e.lengthComputable && onprogress?.(e.loaded / e.total);
		x.onload = () => {
			let body: Record<string, unknown> | null = null;
			try {
				body = JSON.parse(x.responseText);
			} catch {
				body = null;
			}
			if (x.status >= 200 && x.status < 300 && body && typeof body.id === 'string')
				done(body as Uploaded);
			else
				done({
					ok: false,
					message:
						typeof body?.message === 'string'
							? body.message
							: 'That file did not upload. Try again.'
				});
		};
		x.onerror = () =>
			done({
				ok: false,
				message: 'That file did not upload. Check your connection and try again.'
			});
		x.send(blob);
	});
}

/** A recorder's own format, as a file name the server takes for a voice message. */
export function voiceName(mime: string): string {
	if (mime.includes('webm')) return 'voice.webm';
	if (mime.includes('ogg')) return 'voice.ogg';
	return 'voice.m4a';
}
