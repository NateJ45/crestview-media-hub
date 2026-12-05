// The Creative team's shoot board for volunteers: Upcoming, Mine and Past. Claim a spot, give it
// back, say you have uploaded. App-owned in D1 (src/lib/server/shoots.ts); nothing goes to the
// Sheet and nobody is emailed. The person is ALWAYS locals.rota, never a form field.
// Layout guards do not cover form actions, so every action checks 'shoots.read' again.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { todayIso } from '#lib/server/db.js';
import { chatAvailable, viewerOf } from '#lib/server/chat.js';
import { requireCan } from '#lib/server/guards.js';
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
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	const { rota: name } = requireCan(locals, 'shoots.read', url);
	// Only people on the rota hold spots: a guest's name is typed, so it must never match a claim.
	const canClaim = can(locals.roles, 'team.enter');
	const rota = canClaim ? name : '';
	const today = todayIso();
	const [all, kit] = await Promise.all([
		listShoots(env.DB),
		kitBoard(env.DB, rota, isKitLeader(locals.roles))
	]);
	const v = shootViews(all, rota, today);
	// Only first names of the people who hold a spot; the full rota name stays on the server.
	const first = (n: string) => n.split(/\s+/)[0] ?? n;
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
	const asked = url.searchParams.get('tab');
	const tab: 'upcoming' | 'mine' | 'past' | 'pipeline' =
		asked === 'mine' || asked === 'past' || asked === 'pipeline' ? asked : 'upcoming';
	// The Pipeline view (read only): recent shoots and how far their pictures have got. Counts
	// only, never who; four queries for all of them, and only when the view is open.
	const pipelines =
		tab === 'pipeline'
			? (await loadPipelines(env.DB, today)).map((r) => ({
					id: r.id,
					date: r.date,
					title: r.title,
					when: timeWords({ start: r.start, endTime: null }),
					pipeline: r.pipeline
				}))
			: [];
	// "Where to stand": the spots a leader chose for each open shoot (places only, one query).
	const where = await spotsForShoots(
		env.DB,
		[...v.upcoming, ...v.mine].map((s) => s.id)
	);
	return {
		today,
		tab,
		where,
		upcoming: v.upcoming.map(view),
		mine: v.mine.map(view),
		past: v.past.map(view),
		kit,
		kitLeader: isKitLeader(locals.roles),
		pipelines,
		canManage: can(locals.roles, 'shoots.manage'),
		canClaim,
		// "Talk about this": only when team chat is on and this person may use it. The thread's own
		// JSON door re-checks the shoot itself.
		chat: await chatAvailable(env.DB, viewerOf(locals))
	};
};

export const actions: Actions = {
	claim: async ({ request, locals, url }) => {
		requireCan(locals, 'shoots.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const f = await request.formData();
		const id = url.searchParams.get('id') ?? '';
		const r = await claimShoot(env.DB, id, rota, String(f.get('job') ?? '') || null, todayIso());
		if (!r.ok) return fail(400, { id, message: CLAIM_WORDS[r.reason] });
		return { id, done: 'claimed' as const };
	},
	unclaim: async ({ locals, url }) => {
		requireCan(locals, 'shoots.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const id = url.searchParams.get('id') ?? '';
		const ok = await unclaimShoot(env.DB, id, rota);
		if (!ok) return fail(400, { id, message: 'There was no open spot of yours to give back.' });
		return { id, done: 'unclaimed' as const };
	},
	uploaded: async ({ request, locals, url }) => {
		requireCan(locals, 'shoots.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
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
