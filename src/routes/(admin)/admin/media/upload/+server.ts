// Add a picture or a video to the media library. For a picture the browser has already made
// the web sizes (MediaUpload.svelte); createMedia checks each file's type, size and bytes. A
// video comes as sent (`video`, up to 20 MB) with an optional poster (`poster` JPEG, usually a
// frame the browser grabbed, or `posterId`, a library picture); createVideo reads its size,
// length and codec from the file. Re-checks the
// capability: the admin layout does not cover endpoints.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { can } from '#lib/server/access.js';
import {
	createMedia,
	createVideo,
	posterSmallFrom,
	MEDIA_LIMITS,
	MEDIA_PROBLEM_WORDS,
	type PosterInput,
	type UploadFile
} from '#lib/server/media.js';
import { videoOverWords } from '#lib/media-over.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user || !can(locals.roles, 'media.upload'))
		return json({ ok: false, message: 'You cannot add pictures.' }, { status: 403 });
	let form: FormData;
	try {
		form = await request.formData();
	} catch {
		return json({ ok: false, message: MEDIA_PROBLEM_WORDS['no-file'] }, { status: 400 });
	}
	const text = (k: string) => String(form.get(k) ?? '');
	const fields = () => ({
		alt: text('alt'),
		caption: text('caption'),
		credit: text('credit'),
		releaseOnFile: form.get('release') === 'on',
		releaseBy: text('releaseBy')
	});
	const by = locals.rota ?? locals.user.name;
	const minorsRead = can(locals.roles, 'minors.read');
	// Bulk queue (BulkUpload.svelte): details come later, so a blank description is allowed.
	// The release stays unticked, so nothing is public until a coordinator fills it in.
	const draft = form.get('draft') === 'on';
	// "From which shoot?" (the shoot pipeline): linked only to a shoot that exists, not archived.
	const shootId = text('shootId').trim().slice(0, 64) || null;

	// A video: the MP4 as picked (never re-encoded in the browser) and an optional poster.
	const video = form.get('video');
	if (video instanceof File) {
		if (video.size > MEDIA_LIMITS.videoBytes)
			return json(
				{ ok: false, message: videoOverWords(video.size, MEDIA_LIMITS.videoBytes) },
				{ status: 413 }
			);
		const still = form.get('poster');
		const posterId = text('posterId').trim();
		const poster: PosterInput =
			still instanceof File && still.size > 0
				? { bytes: new Uint8Array(await still.arrayBuffer()), mime: still.type }
				: posterId
					? { id: posterId }
					: null;
		const r = await createVideo(
			env.DB,
			env.MEDIA,
			{
				name: text('name'),
				file: { bytes: new Uint8Array(await video.arrayBuffer()), mime: video.type },
				poster,
				posterSmall: poster && 'bytes' in poster ? await posterSmallFrom(form) : [],
				draft,
				minorsRead,
				shootId,
				fields: fields()
			},
			by
		);
		if (!r.ok) return json({ ok: false, message: MEDIA_PROBLEM_WORDS[r.problem] }, { status: 400 });
		return json({ ok: true, id: r.media.id });
	}

	const files: UploadFile[] = [];
	for (const w of MEDIA_LIMITS.widths) {
		const f = form.get(`file-${w}`);
		if (!(f instanceof File)) continue;
		if (f.size > MEDIA_LIMITS.fileBytes)
			return json({ ok: false, message: MEDIA_PROBLEM_WORDS['too-big'] }, { status: 413 });
		const width = Number(form.get(`width-${w}`));
		files.push({
			width: Number.isInteger(width) && width > 0 ? width : w,
			mime: f.type,
			bytes: new Uint8Array(await f.arrayBuffer())
		});
	}
	// The small WebP copies (`small-<width>`): optional, a browser that cannot make WebP sends none.
	const small: UploadFile[] = [];
	for (const w of MEDIA_LIMITS.small) {
		const f = form.get(`small-${w}`);
		if (!(f instanceof File) || f.size > MEDIA_LIMITS.fileBytes) continue;
		small.push({ width: w, mime: f.type, bytes: new Uint8Array(await f.arrayBuffer()) });
	}
	const r = await createMedia(
		env.DB,
		env.MEDIA,
		{ name: text('name'), files, small, draft, minorsRead, shootId, fields: fields() },
		by
	);
	if (!r.ok) return json({ ok: false, message: MEDIA_PROBLEM_WORDS[r.problem] }, { status: 400 });
	return json({ ok: true, id: r.media.id });
};
