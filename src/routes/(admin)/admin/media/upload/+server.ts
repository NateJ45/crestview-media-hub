// Add a picture to the media library. The browser has already made the web sizes
// (MediaUpload.svelte); createMedia checks each file's type, size and bytes. Re-checks the
// capability: the admin layout does not cover endpoints.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { can } from '#lib/server/access.js';
import {
	createMedia,
	MEDIA_LIMITS,
	MEDIA_PROBLEM_WORDS,
	type UploadFile
} from '#lib/server/media.js';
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
	const text = (k: string) => String(form.get(k) ?? '');
	const r = await createMedia(
		env.DB,
		env.MEDIA,
		{
			name: text('name'),
			files,
			fields: {
				alt: text('alt'),
				caption: text('caption'),
				credit: text('credit'),
				releaseOnFile: form.get('release') === 'on',
				releaseBy: text('releaseBy')
			}
		},
		locals.rota ?? locals.user.name
	);
	if (!r.ok) return json({ ok: false, message: MEDIA_PROBLEM_WORDS[r.problem] }, { status: 400 });
	return json({ ok: true, id: r.media.id });
};
