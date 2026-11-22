// One picture in the media library: its words, focal point, trim and photo release, where it is
// used, and its history with restore. Every action re-checks media.upload (layout guards do not
// cover form actions).
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import {
	archiveMedia,
	getMedia,
	isPublicReady,
	listMediaRevisions,
	MEDIA_PROBLEM_WORDS,
	mediaImage,
	mediaUsage,
	restoreMedia,
	saveMedia,
	unarchiveMedia,
	type MediaResult
} from '#lib/server/media.js';
import { photoUsage } from '#lib/content/photos.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'media.upload', url);
	const m = await getMedia(env.DB, params.id);
	if (!m) error(404, 'That picture is not in the library.');
	const [revisions, usage] = await Promise.all([
		listMediaRevisions(env.DB, m.id),
		mediaUsage(env.DB, photoUsage)
	]);
	return {
		media: m,
		image: mediaImage(m),
		ready: isPublicReady(m),
		usedOn: usage[m.id] ?? [],
		revisions
	};
};

const by = (locals: App.Locals) => locals.rota ?? locals.user?.name ?? 'Unknown';
const num = (v: FormDataEntryValue | null, d: number) => {
	const n = Number(v);
	return v === null || v === '' || !Number.isFinite(n) ? d : n;
};
const answer = (r: MediaResult, saved: string) =>
	r.ok
		? { saved }
		: fail(r.problem === 'conflict' ? 409 : 400, { problem: MEDIA_PROBLEM_WORDS[r.problem] });

export const actions: Actions = {
	save: async ({ request, locals, url, params }) => {
		requireCan(locals, 'media.upload', url);
		const f = await request.formData();
		// Trim: how much to take off each edge, in percent.
		const left = num(f.get('trimLeft'), 0) / 100;
		const top = num(f.get('trimTop'), 0) / 100;
		const right = num(f.get('trimRight'), 0) / 100;
		const bottom = num(f.get('trimBottom'), 0) / 100;
		const r = await saveMedia(
			env.DB,
			params.id,
			{
				alt: String(f.get('alt') ?? ''),
				caption: String(f.get('caption') ?? ''),
				credit: String(f.get('credit') ?? ''),
				focalX: num(f.get('focalX'), 0.5),
				focalY: num(f.get('focalY'), 0.5),
				crop: { x: left, y: top, w: 1 - left - right, h: 1 - top - bottom },
				releaseOnFile: f.get('release') === 'on',
				releaseBy: String(f.get('releaseBy') ?? '')
			},
			by(locals),
			{ expectedUpdatedAt: String(f.get('updatedAt') ?? '') || undefined }
		);
		return answer(r, 'Saved');
	},
	archive: async ({ locals, url, params }) => {
		requireCan(locals, 'media.upload', url);
		return answer(await archiveMedia(env.DB, params.id, by(locals)), 'Archived');
	},
	unarchive: async ({ locals, url, params }) => {
		requireCan(locals, 'media.upload', url);
		return answer(await unarchiveMedia(env.DB, params.id, by(locals)), 'Back in the library');
	},
	restore: async ({ request, locals, url, params }) => {
		requireCan(locals, 'media.upload', url);
		const id = Number((await request.formData()).get('revision'));
		if (!Number.isInteger(id)) return fail(400, { problem: MEDIA_PROBLEM_WORDS['not-found'] });
		return answer(await restoreMedia(env.DB, params.id, id, by(locals)), 'Restored');
	}
};
