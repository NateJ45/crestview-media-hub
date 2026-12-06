// Video review, the list (docs/REFERENCE.md "Video review"): every live review with where it stands, and a
// form that starts a new one from an MP4 (stored as a library video through createVideo, never
// released to public pages). reviews.read opens it. Layout guards do not cover form actions, so the
// action checks its capability again. The person is ALWAYS from locals, never a form field.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { createVideo, MEDIA_LIMITS, MEDIA_PROBLEM_WORDS, videoUrl } from '#lib/server/media.js';
import { personKey } from '#lib/server/person-key.js';
import { createReview, listReviews, openCounts, reviewStanding } from '#lib/server/video-review.js';
import { videoOverWords } from '#lib/media-over.js';
import { REVIEW_PROBLEM_WORDS } from '#lib/video-review.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'reviews.read', url);
	const [reviews, open] = await Promise.all([listReviews(env.DB), openCounts(env.DB)]);
	return {
		canManage: can(locals.roles, 'social.manage'),
		reviews: reviews.map((r) => {
			const last = r.versions[r.versions.length - 1];
			return {
				id: r.id,
				title: r.title,
				updatedAt: r.updatedAt,
				versions: r.versions.length,
				standing: reviewStanding(r),
				open: last ? (open.get(last.id) ?? 0) : 0,
				// The newest cut: the card shows its first frame (signed-in, reviews.read only).
				src: last ? videoUrl(last.mediaId) : null
			};
		})
	};
};

export const actions: Actions = {
	start: async ({ request, locals, url }) => {
		requireCan(locals, 'reviews.read', url);
		const f = await request.formData();
		const title = String(f.get('title') ?? '');
		const file = f.get('video');
		// Checked first, so a missing title never leaves a stored video with no review.
		if (!title.trim()) return fail(400, { message: REVIEW_PROBLEM_WORDS['no-title'], title });
		if (!(file instanceof File) || file.size === 0)
			return fail(400, { message: REVIEW_PROBLEM_WORDS['no-file'], title });
		if (file.size > MEDIA_LIMITS.videoBytes)
			return fail(413, { message: videoOverWords(file.size, MEDIA_LIMITS.videoBytes), title });
		const key = personKey(locals);
		const first = (locals.rota ?? locals.user?.name ?? 'Someone').split(/\s+/)[0];
		const made = await createVideo(
			env.DB,
			env.MEDIA,
			{
				name: title || file.name,
				file: { bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type },
				draft: true,
				minorsRead: can(locals.roles, 'minors.read'),
				fields: { alt: title || 'A video under review' }
			},
			key
		);
		if (!made.ok) return fail(400, { message: MEDIA_PROBLEM_WORDS[made.problem], title });
		const r = await createReview(
			env.DB,
			{ title, note: String(f.get('note') ?? ''), mediaId: made.media.id },
			{ key, first }
		);
		if (!r.ok) return fail(400, { message: REVIEW_PROBLEM_WORDS[r.problem], title });
		redirect(303, `/my/social/reviews/${r.id}`);
	}
};
