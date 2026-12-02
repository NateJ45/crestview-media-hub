// One post card on the social desk (README "Social desk"): its words, its pictures and clips,
// its checklist and its state. Saving is guarded by updated_at (two people at once never
// overwrite each other). Ready to post re-runs the safe-to-post check on the server
// (`safetyOf`: isPublicReady plus the under-18 hold for the website and social consents).
// The person is ALWAYS locals.rota. Every action checks its capability again. A post made from
// a sermon clip shows the clip and its OK (clips.approve gives or takes it back); social.manage
// can ask for a shoot (the one door: the Creative lead may not have shoots.manage).
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { getSocialLists } from '#lib/server/social-lists.js';
import { shotListOf } from '#lib/social-lists.js';
import { getClip, getSermon, giveOk, takeBackOk } from '#lib/server/social-clips.js';
import { getShoot } from '#lib/server/shoots.js';
import { SHOOT_PROBLEM_WORDS } from '#lib/shoots.js';
import {
	archivePost,
	carryPost,
	draftShoot,
	getPost,
	mediaChoices,
	movePost,
	safetyOf,
	savePost,
	setMaker,
	tickStep
} from '#lib/server/social.js';
import {
	CAPTION_REMINDER,
	FORMATS,
	MOVE_WORDS,
	POST_PROBLEM_WORDS,
	firstOf,
	formatDef,
	shootBrief,
	shootKindFor,
	weekDays,
	weekWords
} from '#lib/social.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params, depends }) => {
	depends('social:post');
	const { rota } = requireCan(locals, 'social.read', url);
	const post = await getPost(env.DB, params.id);
	if (!post) error(404, 'That post is not on the board any more.');
	const [lists, choices, safety] = await Promise.all([
		getSocialLists(env.DB),
		mediaChoices(env.DB),
		safetyOf(env.DB, post.media)
	]);
	const [clip, shoot] = await Promise.all([
		post.clipId ? getClip(env.DB, post.clipId, true) : null,
		post.shootId ? getShoot(env.DB, post.shootId) : null
	]);
	const sermon = clip ? await getSermon(env.DB, clip.week) : null;
	const checklistKey = formatDef(post.format).checklist;
	const byId = new Map(choices.map((c) => [c.id, c]));
	return {
		post: {
			id: post.id,
			week: post.week,
			weekWords: weekWords(post.week),
			day: post.day ?? '',
			format: post.format,
			platform: post.platform,
			title: post.title,
			state: post.state,
			maker: post.maker ? firstOf(post.maker) : null,
			mine: post.maker === rota,
			caption: post.caption,
			nextStep: post.nextStep,
			media: post.media,
			ticks: post.ticks,
			carriedFrom: post.carriedFrom,
			posted: post.postedAt ? { at: post.postedAt, by: firstOf(post.postedBy) } : null,
			updatedAt: post.updatedAt
		},
		clip: clip
			? {
					id: clip.id,
					start: clip.start,
					end: clip.end,
					hook: clip.hook,
					note: clip.note,
					by: firstOf(clip.createdBy),
					ok: clip.okAt !== null,
					okBy: clip.okBy ? firstOf(clip.okBy) : null,
					link: sermon?.link ?? null
				}
			: null,
		canApprove: can(locals.roles, 'clips.approve'),
		shoot: shoot ? { id: shoot.id, title: shoot.title, date: shoot.date } : null,
		/** What the "Ask for a shoot" sheet starts with (a coordinator may change any of it). */
		shootDraft: {
			title: `For the post: ${post.title}`.slice(0, 120),
			kind: shootKindFor(post.format),
			needs: '1',
			date: post.day ?? '',
			brief: shootBrief(post.title, post.format, shotListOf(lists.formats, post.formatKey))
		},
		days: weekDays(post.week),
		formats: FORMATS.map((f) => ({ key: f.key, label: f.label, hint: f.hint })),
		steps: checklistKey ? lists.checklists[checklistKey] : [],
		hooks: lists.hooks.filter((h) => !h.fits || h.fits === 'any' || h.fits === post.format),
		captions: lists.captions,
		reminder: CAPTION_REMINDER,
		/** The items on this post (in order), with what the picker knows of them. */
		picked: post.media.map(
			(id) => byId.get(id) ?? { id, video: false, ready: false, thumb: null, label: id }
		),
		choices,
		safety,
		canManage: can(locals.roles, 'social.manage'),
		/** Coordinators can open an item in the media library to clear it. */
		canLibrary: can(locals.roles, 'media.upload')
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const actions: Actions = {
	save: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'social.read', url);
		const f = await request.formData();
		const r = await savePost(
			env.DB,
			params.id,
			{
				title: text(f, 'title'),
				format: text(f, 'format'),
				platform: text(f, 'platform'),
				day: text(f, 'day'),
				caption: text(f, 'caption'),
				nextStep: text(f, 'nextStep'),
				media: f.getAll('media').map(String)
			},
			rota,
			text(f, 'updatedAt')
		);
		if (!r.ok) {
			const message =
				r.problem === 'stale'
					? 'Someone else changed this post while you were editing. Reload to see theirs, then try again.'
					: r.problem === 'missing'
						? MOVE_WORDS.missing
						: POST_PROBLEM_WORDS[r.problem];
			return fail(r.problem === 'stale' ? 409 : 400, { message });
		}
		return { saved: true };
	},

	tick: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'social.read', url);
		const f = await request.formData();
		const ok = await tickStep(env.DB, params.id, text(f, 'step'), f.get('on') === 'on', rota);
		if (!ok) return fail(400, { message: 'That tick did not save. Try again.' });
		return { ticked: true };
	},

	move: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'social.read', url);
		const r = await movePost(
			env.DB,
			params.id,
			text(await request.formData(), 'to'),
			rota,
			can(locals.roles, 'social.manage')
		);
		if (!r.ok) return fail(400, { message: MOVE_WORDS[r.problem] });
		return { moved: r.post.state };
	},

	take: async ({ locals, url, params }) => {
		const { rota } = requireCan(locals, 'social.read', url);
		if (!(await setMaker(env.DB, params.id, rota, true)))
			return fail(400, { message: 'Someone is already making this one.' });
		return { taken: true };
	},

	letgo: async ({ locals, url, params }) => {
		const { rota } = requireCan(locals, 'social.read', url);
		if (!(await setMaker(env.DB, params.id, rota, false)))
			return fail(400, { message: 'You are not the one making this.' });
		return { letgo: true };
	},

	carry: async ({ locals, url, params }) => {
		const { rota } = requireCan(locals, 'social.manage', url);
		const r = await carryPost(env.DB, params.id, rota);
		if (!r.ok) return fail(400, { message: 'Only a post not yet posted can move to next week.' });
		redirect(303, `/my/social?week=${r.post.week}`);
	},

	archive: async ({ locals, url, params }) => {
		const { rota } = requireCan(locals, 'social.manage', url);
		const p = await getPost(env.DB, params.id);
		if (!p || !(await archivePost(env.DB, params.id, rota)))
			return fail(400, { message: MOVE_WORDS.missing });
		redirect(303, `/my/social?week=${p.week}`);
	},

	/** The preacher's OK (clips.approve). */
	giveOk: async ({ locals, url, params }) => {
		const { rota } = requireCan(locals, 'clips.approve', url);
		const p = await getPost(env.DB, params.id);
		if (!p?.clipId || !(await giveOk(env.DB, p.clipId, rota)))
			return fail(400, { message: 'That clip is not waiting for an OK.' });
		return { okGiven: true };
	},

	/** Take the OK back (clips.approve): a Ready post goes back to Being made. */
	takeBackOk: async ({ locals, url, params }) => {
		const { rota } = requireCan(locals, 'clips.approve', url);
		const p = await getPost(env.DB, params.id);
		if (!p?.clipId || !(await takeBackOk(env.DB, p.clipId, rota)))
			return fail(400, { message: 'That clip has no OK to take back.' });
		return { okTaken: true };
	},

	/** "Ask for a shoot": drafts one on the shoot board, linked to this card once. */
	shoot: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'social.manage', url);
		const f = await request.formData();
		const r = await draftShoot(
			env.DB,
			params.id,
			{
				title: text(f, 'title'),
				date: text(f, 'date'),
				start: text(f, 'start'),
				endTime: text(f, 'endTime'),
				place: text(f, 'place'),
				kind: text(f, 'kind'),
				needs: text(f, 'needs'),
				brief: text(f, 'brief')
			},
			rota
		);
		if (!r.ok) {
			const message =
				r.problem === 'missing'
					? MOVE_WORDS.missing
					: r.problem === 'already'
						? 'This post already asked for a shoot.'
						: SHOOT_PROBLEM_WORDS[r.problem];
			return fail(400, { shootMessage: message });
		}
		return { shootDrafted: r.shoot.id };
	}
};
