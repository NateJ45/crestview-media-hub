// The wiki's picture upload, handed to BlockEditor's `upload` hook: POST the (already
// shrunk) file to /admin/wiki/upload and say where it now lives. Errors carry plain words.
import type { UploadedPicture } from '#lib/editor/registry.js';

export async function uploadWikiPicture(file: File): Promise<UploadedPicture> {
	const body = new FormData();
	body.set('file', file);
	let json: { ok?: boolean; url?: string; message?: string } | null = null;
	try {
		const res = await fetch('/admin/wiki/upload', { method: 'POST', body });
		json = await res.json();
	} catch {
		throw new Error('The picture did not upload. Check the connection and try again.');
	}
	if (!json?.ok || !json.url)
		throw new Error(json?.message ?? 'The picture did not upload. Try again.');
	return { src: json.url };
}
