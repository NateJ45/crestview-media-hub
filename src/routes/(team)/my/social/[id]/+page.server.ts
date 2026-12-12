// One post card on the social desk (docs/REFERENCE.md "Social desk"): its words, its pictures and clips,
// its checklist and its state. Saving is guarded by updated_at (two people at once never
// overwrite each other). Ready to post re-runs the safe-to-post check on the server
// (`safetyOf`: isPublicReady plus the under-18 hold for the website and social consents).
// The person is ALWAYS locals.rota. Every action checks its capability again. A post made from
// a sermon clip shows the clip and its OK (clips.approve gives or takes it back); social.manage
// can ask for a shoot (the one door: the Creative leader may not have shoots.manage).
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import { can, isPastorOnly } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { requireYouthOn, youthAccountOn } from '#lib/server/hub-settings.js';
import { gateCard } from '#lib/server/social-gate.js';
import { moveYouthPost, youthSafety } from '#lib/server/social-youth.js';
import { postPeople } from '#lib/server/youth-ok.js';
import { youthActions } from '#lib/server/social-youth-actions.js';
import {
	CHANGE_NOTE_MAX,
	TAKEDOWN_REASONS,
	YOUTH_MOVE_WORDS,
	captionPrompts
} from '#lib/social-youth.js';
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
	PLATFORMS_FOR,
	POST_PROBLEM_WORDS,
	firstOf,
	formatDef,
	shootBrief,
	shootKindFor,
	weekDays,
	weekWords
} from '#lib/social.js';
import { reviewsForMedia } from '#lib/server/video-review.js';
import { reviewLine } from '#lib/video-review.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params, depends }) => {
	depends('social:post');
	const post = await getPost(env.DB, params.id);
	// A youth card needs the switch (404 while off) and social.youth.make; a Main card needs
	// social.read as always, so a youth creator gets a 403 on a Main card.
	const youth = post?.account === 'youth';
	if (youth) await requireYouthOn(env.DB);
	const { rota } = requireCan(locals, youth ? 'social.youth.make' : 'social.read', url);
	if (!post) error(404, 'That post is not on the board any more.');
	const [lists, choices, safety, ysafe] = await Promise.all([
		getSocialLists(env.DB),
		mediaChoices(env.DB),
		safetyOf(env.DB, post.media),
		youth ? youthSafety(env.DB, post) : null
	]);
	const canYouthApprove = youth && can(locals.roles, 'social.youth.approve');
	// Who can be recognised, from the OK-to-post list: approvers only (never a youth creator).
	const okPeople = canYouthApprove ? await postPeople(env.DB, post.id) : null;
	const [clip, shoot] = await Promise.all([
		!youth && post.clipId ? getClip(env.DB, post.clipId, true) : null,
		!youth && post.shootId ? getShoot(env.DB, post.shootId) : null
	]);
	// A review of one of this post's videos (docs/REFERENCE.md "Video review"): a note only, it never
	// changes what `safetyOf` or the preacher's OK say.
	const reviews =
		!youth && can(locals.roles, 'reviews.read')
			? [...(await reviewsForMedia(env.DB, post.media)).values()]
			: [];
	const sermon = clip ? await getSermon(env.DB, clip.week) : null;
	const checklistKey = formatDef(post.format).checklist;
	const byId = new Map(choices.map((c) => [c.id, c]));
	return {
		reviews: reviews.map((r) => ({ ...r, words: reviewLine(r.decision, r.version) })),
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
			updatedAt: post.updatedAt,
			account: post.account,
			checkAsked: post.checkAskedAt
				? { at: post.checkAskedAt, by: firstOf(post.checkAskedBy) }
				: null,
			peopleChecked: post.peopleCheckedAt
				? { at: post.peopleCheckedAt, by: firstOf(post.peopleCheckedBy) }
				: null,
			approved: post.approvedAt ? { at: post.approvedAt, by: firstOf(post.approvedBy) } : null,
			changeNote: post.changeNote,
			takenDown: post.takenDownAt
				? { at: post.takenDownAt, by: firstOf(post.takenDownBy), reason: post.takenDownReason }
				: null
		},
		// The youth account: what this person may do, and what stands between the card and Ready.
		account: post.account,
		youthOn: youth ? true : await youthAccountOn(env.DB),
		canYouthMake: can(locals.roles, 'social.youth.make') && youth,
		canYouthApprove,
		canMain: can(locals.roles, 'social.read'),
		platforms: PLATFORMS_FOR[post.account],
		prompts: youth ? captionPrompts(post.caption) : [],
		youthSafety: ysafe
			? {
					checklistDone: ysafe.checklistDone,
					peopleChecked: ysafe.peopleChecked,
					ok: ysafe.ok,
					// Why the people check no longer holds: approvers only.
					listEnded: canYouthApprove ? ysafe.listEnded > 0 : false
				}
			: null,
		okPeople,
		worry: youth ? lists.youthWorry : [],
		takedownReasons: youth ? TAKEDOWN_REASONS : [],
		changeNoteMax: CHANGE_NOTE_MAX,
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
		// A pastor gives the OK at /admin/clips: the hook refuses their posts here.
		canApprove: can(locals.roles, 'clips.approve') && !isPastorOnly(locals.roles),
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
		steps: youth ? lists.youthCheck : checklistKey ? lists.checklists[checklistKey] : [],
		hooks: (youth ? lists.youthHooks : lists.hooks).filter(
			(h) => !h.fits || h.fits === 'any' || h.fits === post.format
		),
		captions: lists.captions,
		reminder: CAPTION_REMINDER,
		/** The items on this post (in order), with what the picker knows of them. */
		picked: post.media.map(
			(id) => byId.get(id) ?? { id, video: false, ready: false, thumb: null, label: id }
		),
		choices,
		safety,
		canManage: youth ? false : can(locals.roles, 'social.manage'),
		/** Coordinators can open an item in the media library to clear it. */
		canLibrary: can(locals.roles, 'media.upload')
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

/** Back to the board the card came from: the church's, or the youth one. */
const boardHref = (p: { week: string; account: string }) =>
	`/my/social?week=${p.week}${p.account === 'youth' ? '&account=youth' : ''}`;

export const actions: Actions = {
	save: async ({ request, locals, url, params }) => {
		const { rota } = await gateCard(locals, url, params.id);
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
		const { rota } = await gateCard(locals, url, params.id);
		const f = await request.formData();
		const ok = await tickStep(env.DB, params.id, text(f, 'step'), f.get('on') === 'on', rota);
		if (!ok) return fail(400, { message: 'That tick did not save. Try again.' });
		return { ticked: true };
	},

	move: async ({ request, locals, url, params }) => {
		const { rota, account } = await gateCard(locals, url, params.id);
		if (account === 'youth') {
			const y = await moveYouthPost(
				env.DB,
				params.id,
				text(await request.formData(), 'to'),
				rota,
				can(locals.roles, 'social.youth.approve')
			);
			if (!y.ok) return fail(400, { message: YOUTH_MOVE_WORDS[y.problem] });
			return { moved: y.post.state };
		}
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
		const { rota } = await gateCard(locals, url, params.id);
		if (!(await setMaker(env.DB, params.id, rota, true)))
			return fail(400, { message: 'Someone is already making this one.' });
		return { taken: true };
	},

	letgo: async ({ locals, url, params }) => {
		const { rota } = await gateCard(locals, url, params.id);
		if (!(await setMaker(env.DB, params.id, rota, false)))
			return fail(400, { message: 'You are not the one making this.' });
		return { letgo: true };
	},

	carry: async ({ locals, url, params }) => {
		const { rota } = await gateCard(locals, url, params.id, 'approve');
		const r = await carryPost(env.DB, params.id, rota);
		if (!r.ok) return fail(400, { message: 'Only a post not yet posted can move to next week.' });
		redirect(303, boardHref(r.post));
	},

	archive: async ({ locals, url, params }) => {
		const { rota } = await gateCard(locals, url, params.id, 'approve');
		const p = await getPost(env.DB, params.id);
		if (!p || !(await archivePost(env.DB, params.id, rota)))
			return fail(400, { message: MOVE_WORDS.missing });
		redirect(303, boardHref(p));
	},

	/** Youth: "Ask for a check", "Needs a change", "People checked", "Taken down". */
	askCheck: async ({ locals, url, params }) => youthActions.askCheck(locals, url, params.id),
	needsChange: async ({ request, locals, url, params }) =>
		youthActions.needsChange(locals, url, params.id, await request.formData()),
	peopleChecked: async ({ request, locals, url, params }) =>
		youthActions.peopleChecked(locals, url, params.id, await request.formData()),
	takeDown: async ({ request, locals, url, params }) =>
		youthActions.takeDown(locals, url, params.id, await request.formData()),
	/** Youth: who can be recognised, picked from the OK-to-post list (approvers). */
	okPeople: async ({ request, locals, url, params }) =>
		youthActions.okPeople(locals, url, params.id, await request.formData()),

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
		// Shoot drafting is Main only: a youth card never asks for a shoot.
		if ((await getPost(env.DB, params.id))?.account === 'youth')
			return fail(400, { shootMessage: 'A youth post does not ask for a shoot here.' });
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
