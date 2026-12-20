// The Creative team's shoot board for volunteers: Upcoming, Mine and Past. Claim a spot, give it
// back, say you have uploaded. App-owned in D1 (src/lib/server/shoots.ts); nothing goes to the
// Sheet and nobody is emailed. The person is ALWAYS personKey(locals) (the rota name, or
// guest:<sign-in id> for the Creative team off the rota), never a form field or a typed name.
// Layout guards do not cover form actions, so every action checks 'shoots.read' again.
// A leader (`shoots.manage`) also gets the board's leader part (post, edit, ask someone, archive:
// src/lib/server/shoots-leader-route.ts, the old /admin/shoots): its data is left out of the page
// data for everyone else, and its actions check 'shoots.manage' themselves.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { todayIso } from '#lib/server/db.js';
import { chatAvailable, viewerOf } from '#lib/server/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { guestFirstNames, holderFirst } from '#lib/server/guest-names.js';
import { streamed } from '#lib/server/stream.js';
import {
	CLAIM_WORDS,
	UPLOAD_WORDS,
	claimShoot,
	listShoots,
	markUploaded,
	unclaimShoot
} from '#lib/server/shoots.js';
import { kitBoard } from '#lib/server/gear-loans.js';
import { isKitLeader } from '#lib/server/kit-access.js';
import { shootViews, timeWords } from '#lib/shoots.js';
import { loadPipelines } from '#lib/server/shoot-pipeline.js';
import { spotsForShoots } from '#lib/server/shot-spots.js';
import { ANSWER_WORDS, answerShootAsk, openAsksFor } from '#lib/server/shoot-asks.js';
import { leaderShootActions, loadLeaderShoots } from '#lib/server/shoots-leader-route.js';
import { TICK_WORDS, setShotTick, tickView, ticksForShoots } from '#lib/server/shot-ticks.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	requireCan(locals, 'shoots.read', url);
	// The Creative team holds spots, on the rota or off it (shoots.claim, flow audit 2026-12-11). Off
	// the rota the key is guest:<sign-in id>, so a typed name never matches a Roster person's claim.
	const canClaim = can(locals.roles, 'shoots.claim');
	const rota = canClaim ? personKey(locals) : '';
	const today = todayIso();
	// One step: "where to stand" chains onto the list it needs instead of waiting for the rest.
	const allP = listShoots(env.DB);
	// Who has got which shot (first names; one query for the shoots a person can open to tick).
	const ticksP = allP.then(async (a) => {
		const v0 = shootViews(a, rota, today);
		return ticksForShoots(
			env.DB,
			[...v0.upcoming, ...v0.mine].map((s) => s.id)
		);
	});
	const canManage = can(locals.roles, 'shoots.manage');
	const [all, kit, where, chat, tickRows, asks, leader] = await Promise.all([
		allP,
		kitBoard(env.DB, rota, isKitLeader(locals.roles)),
		// The spots a leader chose for each open shoot (places only, one query).
		allP.then((a) => {
			const open = shootViews(a, rota, today);
			return spotsForShoots(
				env.DB,
				[...open.upcoming, ...open.mine].map((s) => s.id)
			);
		}),
		// "Talk about this": only when team chat is on and this person may use it. The thread's
		// own JSON door re-checks the shoot itself.
		chatAvailable(env.DB, viewerOf(locals)),
		ticksP,
		// A leader asked this person to take a spot ("Ask someone"): answered at the top.
		openAsksFor(env.DB, rota, today),
		// The leader part, read beside the rest and only for someone who may change shoots.
		canManage ? loadLeaderShoots(locals, url) : null
	]);
	const v = shootViews(all, rota, today);
	// Only first names of the people who hold a spot; the full rota name, and an off-rota person's
	// key, stay on the server (one query for every guest holder and ticker).
	const names = await guestFirstNames(env.DB, [
		...all.flatMap((s) => s.claims.map((c) => c.person)),
		...[...tickRows.values()].flatMap((t) => (t ?? []).map((x) => x.person))
	]);
	const first = (n: string) => holderFirst(n, names);
	const view = (s: (typeof all)[number]) => ({
		...s,
		claims: s.claims.map((c) => ({
			who: first(c.person),
			mine: c.person === rota,
			job: c.job,
			uploadedAt: c.uploadedAt,
			uploadNote: c.person === rota ? c.uploadNote : ''
		}))
	});
	// The view (?tab=) is read by the page, never here, so a tab click makes no request
	// (src/lib/view-param.ts). The Pipeline view (read only: recent shoots and how far their
	// pictures have got, counts only, never who; four queries for all of them) is streamed: it
	// starts once the list above is in, so it never holds the first screen, and it is there by
	// the time someone opens its tab.
	const pipelines = streamed(
		async () =>
			(await loadPipelines(env.DB, today)).map((r) => ({
				id: r.id,
				date: r.date,
				title: r.title,
				when: timeWords({ start: r.start, endTime: null }),
				uploadBy: r.uploadBy,
				pipeline: r.pipeline
			})),
		null
	);
	return {
		today,
		where,
		/** Shot key to who got it, per shoot (first names only). */
		ticks: Object.fromEntries([...tickRows].map(([id, t]) => [id, tickView(t, rota, names)])),
		upcoming: v.upcoming.map(view),
		mine: v.mine.map(view),
		past: v.past.map(view),
		kit,
		kitLeader: isKitLeader(locals.roles),
		pipelines,
		canManage,
		...(leader ? { leader } : {}),
		canClaim,
		chat,
		asks: asks.map((a) => ({
			id: a.id,
			shootId: a.shootId,
			title: a.title,
			date: a.date,
			when: timeWords({ start: a.start, endTime: null }),
			job: a.job,
			by: a.askedBy.split(/\s+/)[0] ?? ''
		}))
	};
};

export const actions: Actions = {
	...leaderShootActions,
	claim: async ({ request, locals, url }) => {
		requireCan(locals, 'shoots.read', url);
		requireCan(locals, 'shoots.claim', url);
		const rota = personKey(locals);
		const f = await request.formData();
		const id = url.searchParams.get('id') ?? '';
		const r = await claimShoot(env.DB, id, rota, String(f.get('job') ?? '') || null, todayIso());
		if (!r.ok) return fail(400, { id, message: CLAIM_WORDS[r.reason] });
		return { id, done: 'claimed' as const };
	},
	/** Yes or No to a leader's ask (For you and the top of this page). The person is locals.rota. */
	answerAsk: async ({ request, locals, url }) => {
		requireCan(locals, 'shoots.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const f = await request.formData();
		const yes = String(f.get('answer') ?? '') === 'yes';
		const r = await answerShootAsk(env.DB, String(f.get('ask') ?? ''), rota, yes, todayIso());
		if (!r.ok) return fail(400, { message: ANSWER_WORDS[r.reason] });
		return {
			done: 'answered' as const,
			message:
				r.status === 'yes'
					? 'You have the spot. It is under Mine.'
					: 'Thanks for saying. The leader will ask someone else.'
		};
	},
	unclaim: async ({ locals, url }) => {
		requireCan(locals, 'shoots.read', url);
		requireCan(locals, 'shoots.claim', url);
		const rota = personKey(locals);
		const id = url.searchParams.get('id') ?? '';
		const ok = await unclaimShoot(env.DB, id, rota);
		if (!ok) return fail(400, { id, message: 'There was no open spot of yours to give back.' });
		return { id, done: 'unclaimed' as const };
	},
	/** Tick or untick one shot (a live spot on the shoot is needed; the person is locals.rota). */
	tick: async ({ request, locals, url }) => {
		requireCan(locals, 'shoots.read', url);
		requireCan(locals, 'shoots.claim', url);
		const rota = personKey(locals);
		const f = await request.formData();
		const id = url.searchParams.get('id') ?? '';
		const r = await setShotTick(
			env.DB,
			id,
			String(f.get('key') ?? ''),
			String(f.get('on') ?? '') === '1',
			rota
		);
		if (!r.ok)
			return fail(400, {
				id,
				message:
					r.reason === 'taken' && r.by
						? `${TICK_WORDS.taken} It was ${holderFirst(r.by, await guestFirstNames(env.DB, [r.by]))}.`
						: TICK_WORDS[r.reason]
			});
		return { id, done: 'ticked' as const };
	},
	uploaded: async ({ request, locals, url }) => {
		requireCan(locals, 'shoots.read', url);
		requireCan(locals, 'shoots.claim', url);
		const rota = personKey(locals);
		const f = await request.formData();
		const id = url.searchParams.get('id') ?? '';
		const r = await markUploaded(
			env.DB,
			id,
			rota,
			String(f.get('note') ?? ''),
			String(f.get('albumUrl') ?? '')
		);
		if (!r.ok) return fail(400, { id, message: UPLOAD_WORDS[r.reason] });
		return { id, done: 'uploaded' as const };
	}
};
