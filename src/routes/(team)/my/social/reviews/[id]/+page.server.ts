// One video review (docs/REFERENCE.md "Video review"): the player, its versions, and the comments pinned to
// moments. reviews.read watches, uploads a version, comments, replies and resolves; reviews.approve
// (leaders) marks the newest version Approved or Needs changes and puts a review away. Layout
// guards do not cover form actions, so every action checks its capability again. The person is
// ALWAYS from locals (personKey and first name), never a form field; a comment is plain text.
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import {
	createVideo,
	getMedia,
	MEDIA_LIMITS,
	MEDIA_PROBLEM_WORDS,
	videoUrl
} from '#lib/server/media.js';
import { personKey } from '#lib/server/person-key.js';
import {
	addComment,
	addVersion,
	archiveReview,
	decide,
	getReview,
	listComments,
	retractComment,
	setResolved
} from '#lib/server/video-review.js';
import { videoOverWords } from '#lib/media-over.js';
import { REVIEW_PROBLEM_WORDS, type Decision } from '#lib/video-review.js';
import type { Actions, PageServerLoad } from './$types';

const me = (locals: App.Locals) => ({
	key: personKey(locals),
	first: (locals.rota ?? locals.user?.name ?? 'Someone').split(/\s+/)[0] || 'Someone'
});

export const load: PageServerLoad = async ({ locals, url, params, depends }) => {
	requireCan(locals, 'reviews.read', url);
	depends('review:data');
	const review = await getReview(env.DB, params.id);
	if (!review || review.versions.length === 0) error(404, 'Not found');
	const asked = Number(url.searchParams.get('v'));
	const latest = review.versions[review.versions.length - 1];
	const version = review.versions.find((v) => v.n === asked) ?? latest;
	const [comments, media] = await Promise.all([
		listComments(env.DB, version.id, personKey(locals)),
		getMedia(env.DB, version.mediaId)
	]);
	return {
		review,
		version,
		isLatest: version.id === latest.id,
		comments,
		video: media
			? {
					src: videoUrl(media.id),
					durationMs: media.duration ? Math.round(media.duration * 1000) : 0,
					width: media.width,
					height: media.height
				}
			: null,
		canApprove: can(locals.roles, 'reviews.approve')
	};
};

export const actions: Actions = {
	comment: async ({ request, locals, url, params }) => {
		requireCan(locals, 'reviews.read', url);
		const f = await request.formData();
		const r = await addComment(
			env.DB,
			String(f.get('version') ?? ''),
			{
				body: f.get('body'),
				atMs: f.get('at'),
				endMs: f.get('end'),
				parentId: String(f.get('parent') ?? '') || null
			},
			me(locals)
		);
		if (!r.ok) return fail(400, { message: REVIEW_PROBLEM_WORDS[r.problem], review: params.id });
		return { posted: r.id };
	},
	resolve: async ({ request, locals, url }) => {
		requireCan(locals, 'reviews.read', url);
		const f = await request.formData();
		const r = await setResolved(
			env.DB,
			String(f.get('comment') ?? ''),
			f.get('to') === 'resolved',
			me(locals)
		);
		if (!r.ok) return fail(400, { message: REVIEW_PROBLEM_WORDS[r.problem] });
		return { done: true };
	},
	retract: async ({ request, locals, url }) => {
		requireCan(locals, 'reviews.read', url);
		const f = await request.formData();
		const r = await retractComment(
			env.DB,
			String(f.get('comment') ?? ''),
			me(locals),
			can(locals.roles, 'reviews.approve')
		);
		if (!r.ok) return fail(400, { message: REVIEW_PROBLEM_WORDS[r.problem] });
		return { done: true };
	},
	decide: async ({ request, locals, url }) => {
		requireCan(locals, 'reviews.approve', url);
		const f = await request.formData();
		const to = String(f.get('to') ?? '');
		if (to !== 'approved' && to !== 'changes' && to !== 'pending')
			return fail(400, { message: REVIEW_PROBLEM_WORDS.missing });
		const r = await decide(env.DB, String(f.get('version') ?? ''), to as Decision, me(locals));
		if (!r.ok) return fail(400, { message: REVIEW_PROBLEM_WORDS[r.problem] });
		return { done: true };
	},
	version: async ({ request, locals, url, params }) => {
		requireCan(locals, 'reviews.read', url);
		const f = await request.formData();
		const file = f.get('video');
		if (!(file instanceof File) || file.size === 0)
			return fail(400, { message: REVIEW_PROBLEM_WORDS['no-file'] });
		if (file.size > MEDIA_LIMITS.videoBytes)
			return fail(413, { message: videoOverWords(file.size, MEDIA_LIMITS.videoBytes) });
		const review = await getReview(env.DB, params.id);
		if (!review) return fail(404, { message: REVIEW_PROBLEM_WORDS.missing });
		const who = me(locals);
		const made = await createVideo(
			env.DB,
			env.MEDIA,
			{
				name: `${review.title} v${review.versions.length + 1}`,
				file: { bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type },
				draft: true,
				minorsRead: can(locals.roles, 'minors.read'),
				fields: { alt: review.title }
			},
			who.key
		);
		if (!made.ok) return fail(400, { message: MEDIA_PROBLEM_WORDS[made.problem] });
		const r = await addVersion(
			env.DB,
			params.id,
			{ mediaId: made.media.id, note: String(f.get('note') ?? '') },
			who
		);
		if (!r.ok) return fail(400, { message: REVIEW_PROBLEM_WORDS[r.problem] });
		redirect(303, `/my/social/reviews/${params.id}?v=${r.n}`);
	},
	archive: async ({ locals, url, params }) => {
		requireCan(locals, 'reviews.approve', url);
		await archiveReview(env.DB, params.id, me(locals));
		redirect(303, '/my/social/reviews');
	}
};
