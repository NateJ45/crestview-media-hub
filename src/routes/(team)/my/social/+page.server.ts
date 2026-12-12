// The social desk's week planner (docs/REFERENCE.md "Social desk", docs/SOCIAL-PLAN.md): one board per
// week, Monday to Sunday, post cards moving Idea, Being made, Ready to post, Posted. App-owned
// in D1 (src/lib/server/social.ts): nothing goes to the Sheet, nobody is emailed or pushed.
// The person is ALWAYS locals.rota, never a form field. Layout guards do not cover form
// actions, so every action checks its capability again: social.read to add, take and move,
// social.manage to mark Posted, carry to next week and archive. The sermon panel (docs/REFERENCE.md
// "Social desk"): social.read sets the sermon, marks clips, makes a post from a mark and takes
// away its own marks (social.manage anyone's); clips.approve gives or takes back the preacher's OK.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can, isPastorOnly } from '#lib/capabilities.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { gateBoard, gateCard, gateNew } from '#lib/server/social-gate.js';
import { moveYouthPost } from '#lib/server/social-youth.js';
import { youthActions } from '#lib/server/social-youth-actions.js';
import {
	YOUTH_MOVE_WORDS,
	captionPrompts,
	TAKEDOWN_REASONS,
	waitingForCheck
} from '#lib/social-youth.js';
import { getSocialLists } from '#lib/server/social-lists.js';
import { repostIdeas, repostTitle } from '#lib/server/social-lookback.js';
import {
	addClip,
	archiveClip,
	clipToPost,
	getSermon,
	giveOk,
	listClips,
	okByClip,
	setSermon,
	takeBackOk
} from '#lib/server/social-clips.js';
import {
	addPost,
	archivePost,
	carryPost,
	listWeek,
	movePost,
	setMaker
} from '#lib/server/social.js';
import { CLIP_PROBLEM_WORDS, SERMON_PROBLEM_WORDS } from '#lib/social-clips.js';
import {
	FORMATS,
	MOVE_WORDS,
	PLATFORMS_FOR,
	POST_PROBLEM_WORDS,
	firstOf,
	formatDef,
	nextWeek,
	postedThisWeek,
	prevWeek,
	ticksWords,
	weekDays,
	weekFrom,
	weekMix,
	weekOf,
	weekWords
} from '#lib/social.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('social:week');
	// Main (social.read) as always; `?account=youth` is the Youth board (switch on, social.youth.make).
	const gate = await gateBoard(locals, url, url.searchParams.get('account'));
	const { rota, account } = gate;
	const youth = account === 'youth';
	const today = todayIso();
	const week = weekFrom(url.searchParams.get('week'), today);
	// The sermon panel, clips and reposts are Main only: a youth board gets them empty.
	const postsP = listWeek(env.DB, week, account);
	const [posts, lists, sermon, clips, reposts, oks] = await Promise.all([
		postsP,
		getSocialLists(env.DB),
		youth ? null : getSermon(env.DB, week),
		youth ? [] : listClips(env.DB, week),
		youth ? [] : repostIdeas(env.DB),
		// Whether a clip post still waits for the preacher's OK (the Move menu hides Ready until
		// then): chained onto the week's posts, so it does not wait for the other reads.
		postsP.then((ps) =>
			okByClip(
				env.DB,
				ps.flatMap((p) => (p.clipId ? [p.clipId] : []))
			)
		)
	]);
	const stepsFor = (format: string) => {
		if (youth) return lists.youthCheck;
		const key = formatDef(format).checklist;
		return key ? lists.checklists[key] : [];
	};
	return {
		today,
		week,
		weekWords: weekWords(week),
		thisWeek: weekOf(today),
		prev: prevWeek(week),
		next: nextWeek(week),
		days: weekDays(week),
		posted: postedThisWeek(posts),
		mix: weekMix(posts),
		formats: FORMATS.map((f) => ({ key: f.key, label: f.label, hint: f.hint })),
		canManage: youth ? gate.canYouthApprove : can(locals.roles, 'social.manage'),
		// A pastor gives the OK at /admin/clips: the hook refuses their posts here.
		canApprove: can(locals.roles, 'clips.approve') && !isPastorOnly(locals.roles),
		// The youth account (docs/REFERENCE.md "Social desk"): which board this is and what this person may do.
		account,
		youthOn: gate.youthOn,
		canYouthMake: gate.canYouthMake,
		canYouthApprove: gate.canYouthApprove,
		// The OK-to-post list and the term review (youth approvers, coordinators, admins).
		canYouthOversee: gate.youthOn && can(locals.roles, 'social.youth.oversee'),
		canMain: gate.canMain,
		platforms: PLATFORMS_FOR[account],
		youthLists: youth
			? { check: lists.youthCheck, hooks: lists.youthHooks, worry: lists.youthWorry }
			: null,
		takedownReasons: youth ? TAKEDOWN_REASONS : [],
		/** Youth cards a creator has asked an approver to look at (first names only). */
		waitingForCheck: youth
			? posts
					.filter(waitingForCheck)
					.map((p) => ({ id: p.id, title: p.title, by: firstOf(p.checkAskedBy) }))
			: [],
		sermon: sermon ? { link: sermon.link, title: sermon.title, by: firstOf(sermon.setBy) } : null,
		clips: clips.map((c) => ({
			id: c.id,
			start: c.start,
			end: c.end,
			hook: c.hook,
			note: c.note,
			// First names only, like the makers on the cards.
			by: firstOf(c.createdBy),
			mine: c.createdBy === rota,
			ok: c.okAt !== null,
			post: c.post ? { id: c.post.id, state: c.post.state } : null
		})),
		posts: posts.map((p) => ({
			id: p.id,
			stage: p.state,
			title: p.title,
			format: p.format,
			platform: p.platform,
			day: p.day,
			// First names only: volunteers never see each other's full rota names here.
			maker: p.maker ? firstOf(p.maker) : null,
			mine: p.maker === rota,
			media: p.media.length,
			clipWaiting: p.clipId ? oks.get(p.clipId) === false : false,
			checks: ticksWords(p.ticks, stepsFor(p.format)),
			carried: !!p.carriedFrom,
			account: p.account,
			checkAsked: p.checkAskedAt !== null,
			peopleChecked: p.peopleCheckedAt !== null,
			approved: p.approvedAt !== null,
			changeNote: p.changeNote,
			takenDown: p.takenDownAt !== null,
			prompts: youth ? captionPrompts(p.caption) : []
		})),
		policy: lists.policy,
		// Titles only: the look-back numbers belong to social.manage and never reach this load.
		reposts
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const actions: Actions = {
	/** "Add an idea": anyone on the desk. */
	add: async ({ request, locals, url }) => {
		const f = await request.formData();
		// The board's tab sets the account (re-checked here); Main when the form says nothing.
		const { rota, account } = await gateNew(locals, url, text(f, 'account'));
		const week = weekFrom(text(f, 'week'), todayIso());
		const r = await addPost(
			env.DB,
			week,
			{
				title: text(f, 'title'),
				format: text(f, 'format'),
				platform: text(f, 'platform'),
				day: text(f, 'day')
			},
			rota,
			new Date(),
			account
		);
		if (!r.ok) {
			const message =
				r.problem in POST_PROBLEM_WORDS
					? POST_PROBLEM_WORDS[r.problem as keyof typeof POST_PROBLEM_WORDS]
					: 'That did not save. Try again.';
			return fail(400, { addMessage: message });
		}
		return { added: r.post.id };
	},

	/** "Plan it again": a post marked Worth reposting becomes an Idea on this week's board. */
	again: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.read', url);
		const f = await request.formData();
		const title = await repostTitle(env.DB, text(f, 'id'));
		if (!title) return fail(400, { message: 'That one is not on the reposting list any more.' });
		const week = weekFrom(text(f, 'week'), todayIso());
		const r = await addPost(env.DB, week, { title, format: 'other', platform: 'both' }, rota);
		if (!r.ok) return fail(400, { message: 'That did not save. Try again.' });
		return { added: r.post.id };
	},

	/** A board move (StageBoard's Move menu or a drag). Posted needs social.manage. */
	move: async ({ request, locals, url }) => {
		const f = await request.formData();
		const { rota, account } = await gateCard(locals, url, text(f, 'id'));
		if (account === 'youth') {
			const y = await moveYouthPost(
				env.DB,
				text(f, 'id'),
				text(f, 'stage'),
				rota,
				can(locals.roles, 'social.youth.approve')
			);
			if (!y.ok) {
				const first = y.safety?.[0];
				return fail(400, {
					message: first
						? `Not cleared to post yet: ${first.id} ${first.words} Open the post card to see everything.`
						: YOUTH_MOVE_WORDS[y.problem]
				});
			}
			return { ok: true };
		}
		const r = await movePost(
			env.DB,
			text(f, 'id'),
			text(f, 'stage'),
			rota,
			can(locals.roles, 'social.manage')
		);
		if (!r.ok) {
			const first = r.safety?.[0];
			const message = first
				? `Not cleared to post yet: ${first.id} ${first.words} Open the post card to see everything.`
				: MOVE_WORDS[r.problem];
			return fail(400, { message });
		}
		return { ok: true };
	},

	/** "I'll make it": the maker is always the person pressing it. */
	take: async ({ request, locals, url }) => {
		const id = text(await request.formData(), 'id');
		const { rota } = await gateCard(locals, url, id);
		const ok = await setMaker(env.DB, id, rota, true);
		if (!ok) return fail(400, { message: 'Someone is already making that one.' });
		return { ok: true };
	},

	/** Move an unposted card to next week. */
	carry: async ({ request, locals, url }) => {
		const id = text(await request.formData(), 'id');
		const { rota } = await gateCard(locals, url, id, 'approve');
		const r = await carryPost(env.DB, id, rota);
		if (!r.ok) return fail(400, { message: 'Only a post not yet posted can move to next week.' });
		return { carried: r.post.week };
	},

	/** Take a card off the board. The row stays (archive, never delete). */
	archive: async ({ request, locals, url }) => {
		const id = text(await request.formData(), 'id');
		const { rota } = await gateCard(locals, url, id, 'approve');
		const ok = await archivePost(env.DB, id, rota);
		if (!ok) return fail(400, { message: 'That post is not on the board any more.' });
		return { ok: true };
	},

	/** Youth: "Ask for a check", "Needs a change", "People checked", "Taken down". */
	askCheck: async ({ request, locals, url }) =>
		youthActions.askCheck(locals, url, text(await request.formData(), 'id')),
	needsChange: async ({ request, locals, url }) => {
		const f = await request.formData();
		return youthActions.needsChange(locals, url, text(f, 'id'), f);
	},
	peopleChecked: async ({ request, locals, url }) => {
		const f = await request.formData();
		return youthActions.peopleChecked(locals, url, text(f, 'id'), f);
	},
	takeDown: async ({ request, locals, url }) => {
		const f = await request.formData();
		return youthActions.takeDown(locals, url, text(f, 'id'), f);
	},

	/** Set or change the week's sermon link (social.read). */
	setSermon: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.read', url);
		const f = await request.formData();
		const week = weekFrom(text(f, 'week'), todayIso());
		const r = await setSermon(
			env.DB,
			week,
			{ link: text(f, 'link'), title: text(f, 'title') },
			rota
		);
		if (!r.ok) return fail(400, { sermonMessage: SERMON_PROBLEM_WORDS[r.problem] });
		return { sermonSaved: true };
	},

	/** "Mark a clip": anyone on the desk. */
	addClip: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.read', url);
		const f = await request.formData();
		const week = weekFrom(text(f, 'week'), todayIso());
		const r = await addClip(
			env.DB,
			week,
			{
				start: text(f, 'start'),
				end: text(f, 'end'),
				hook: text(f, 'hook'),
				note: text(f, 'note')
			},
			rota
		);
		if (!r.ok) return fail(400, { clipMessage: CLIP_PROBLEM_WORDS[r.problem] });
		return { clipAdded: r.clip.id };
	},

	/** "Make a post" from a mark: one press, at most one post per mark. */
	clipToPost: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.read', url);
		const r = await clipToPost(env.DB, text(await request.formData(), 'id'), rota);
		if (!r.ok)
			return fail(400, {
				message:
					r.problem === 'already'
						? 'That clip already has a post.'
						: 'That clip is not on the week any more.'
			});
		return { clipPost: r.postId };
	},

	/** Take a mark off the week: your own, or anyone's with social.manage. */
	removeClip: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.read', url);
		const ok = await archiveClip(
			env.DB,
			text(await request.formData(), 'id'),
			rota,
			can(locals.roles, 'social.manage')
		);
		if (!ok) return fail(400, { message: 'You can take off your own marks only.' });
		return { ok: true };
	},

	/** The preacher's OK (clips.approve). */
	giveOk: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'clips.approve', url);
		const ok = await giveOk(env.DB, text(await request.formData(), 'id'), rota);
		if (!ok) return fail(400, { message: 'That clip is not waiting for an OK.' });
		return { ok: true };
	},

	/** Take the OK back (clips.approve): a Ready post made from it goes back to Being made. */
	takeBackOk: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'clips.approve', url);
		const ok = await takeBackOk(env.DB, text(await request.formData(), 'id'), rota);
		if (!ok) return fail(400, { message: 'That clip has no OK to take back.' });
		return { ok: true };
	}
};
