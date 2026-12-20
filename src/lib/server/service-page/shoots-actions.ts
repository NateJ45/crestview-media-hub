// The service page's shoot actions: a Creative leader adds, changes or archives a shoot, and a
// Creative person takes a spot or gives it back. Each is the shoot board's own write
// (src/lib/server/shoots.ts) behind the board's own capability, so nothing new is written and
// nothing is emailed from here (the pull's own "New shoot" email, places-mail.ts, goes out as it does
// for a shoot added on the board). The person on a spot is always the one signed in, never a field.
import { env } from 'cloudflare:workers';
import { fail, type Actions } from '@sveltejs/kit';
import { SHOOT_PROBLEM_WORDS } from '#lib/shoots.js';
import { creativeRotaNames } from '#lib/rota-teams.js';
import { listPeople, todayIso } from '../db.js';
import { ASK_WORDS, askForShoot, withdrawShootAsk } from '../shoot-asks.js';
import { requireCan } from '../guards.js';
import { personKey } from '../person-key.js';
import { shootPeople } from '../shoot-people.js';
import {
	CLAIM_WORDS,
	PUT_ON_WORDS,
	claimShoot,
	createShoot,
	putOnShoot,
	setShootStatus,
	unclaimShoot,
	updateShoot
} from '../shoots.js';

interface Event {
	request: Request;
	locals: App.Locals;
	url: URL;
}
const GONE = 'That shoot is not on the board any more.';
const STALE = 'Someone changed that shoot just now. The page shows what is there now.';

export function shootsActionsWith(today: () => string = todayIso): Actions {
	return {
		/** Adds a shoot, or saves one (`id` with `seen`, the version the form was filled from). */
		shootSave: async ({ request, locals, url }: Event) => {
			const { rota } = requireCan(locals, 'shoots.manage', url);
			const raw = Object.fromEntries(
				[...(await request.formData()).entries()].map(([k, v]) => [k, String(v)])
			);
			const by = rota || personKey(locals);
			const r = raw.id
				? await updateShoot(env.DB, raw.id, raw, by, new Date(), raw.seen ?? '')
				: await createShoot(env.DB, raw, by);
			if (!r.ok) {
				if (r.problem === 'missing') return fail(404, { message: GONE });
				if (r.problem === 'stale') return fail(409, { message: STALE });
				return fail(400, { message: SHOOT_PROBLEM_WORDS[r.problem], field: r.problem });
			}
			return {
				message: raw.id ? 'Shoot saved.' : 'Shoot added.',
				shoot: { id: r.shoot.id, date: r.shoot.date, seen: r.shoot.updatedAt }
			};
		},
		/** Off the board, or back on it. Nothing is deleted. */
		shootStatus: async ({ request, locals, url }: Event) => {
			const { rota } = requireCan(locals, 'shoots.manage', url);
			const f = await request.formData();
			const to = String(f.get('to') ?? '');
			if (to !== 'open' && to !== 'archived') return fail(400, { message: GONE });
			const ok = await setShootStatus(
				env.DB,
				String(f.get('id') ?? ''),
				to,
				rota || personKey(locals)
			);
			if (!ok) return fail(404, { message: GONE });
			return { message: to === 'archived' ? 'Shoot taken off.' : 'Shoot put back.' };
		},
		/**
		 * "Ask someone": the shoot board's own ask (shoot-asks.ts), so the same rules hold: one Creative
		 * rota person, not already on the shoot, not asked twice, a shoot still to come with a spot left.
		 * The person answers Yes or No in For you; nobody is emailed from here.
		 */
		shootAsk: async ({ request, locals, url }: Event) => {
			const { rota } = requireCan(locals, 'shoots.manage', url);
			const f = await request.formData();
			const r = await askForShoot(
				env.DB,
				String(f.get('id') ?? ''),
				String(f.get('person') ?? ''),
				String(f.get('job') ?? '') || null,
				creativeRotaNames(await listPeople(env.DB)),
				rota || personKey(locals),
				today()
			);
			if (!r.ok) return fail(400, { message: ASK_WORDS[r.reason] });
			return { message: 'Asked. They get a Yes or No in For you.' };
		},
		/**
		 * "Put them on": a leader adds someone who has already said yes. No ask and no message; the
		 * person is checked against the Creative team's own list, never taken as typed.
		 */
		shootPutOn: async ({ request, locals, url }: Event) => {
			const { rota } = requireCan(locals, 'shoots.manage', url);
			const f = await request.formData();
			const team = await shootPeople(env.DB, await listPeople(env.DB), env.ADMIN_EMAILS);
			const r = await putOnShoot(
				env.DB,
				String(f.get('id') ?? ''),
				String(f.get('person') ?? ''),
				String(f.get('job') ?? '') || null,
				team.map((p) => p.key),
				rota || personKey(locals),
				today()
			);
			if (!r.ok) return fail(400, { message: PUT_ON_WORDS[r.reason] });
			return { message: 'They are on the shoot.' };
		},
		/** A leader takes someone off; the spot opens again. Not once their pictures are up. */
		shootTakeOff: async ({ request, locals, url }: Event) => {
			const { rota } = requireCan(locals, 'shoots.manage', url);
			const f = await request.formData();
			const ok = await unclaimShoot(
				env.DB,
				String(f.get('id') ?? ''),
				String(f.get('person') ?? ''),
				new Date(),
				rota || personKey(locals)
			);
			if (!ok) return fail(409, { message: 'They have no spot to take back here.' });
			return { message: 'Taken off. The spot is open again.' };
		},
		shootAskWithdraw: async ({ request, locals, url }: Event) => {
			const { rota } = requireCan(locals, 'shoots.manage', url);
			const f = await request.formData();
			const ok = await withdrawShootAsk(
				env.DB,
				String(f.get('ask') ?? ''),
				rota || personKey(locals)
			);
			if (!ok) return fail(400, { message: 'That ask has already been answered.' });
			return { message: 'Ask taken back.' };
		},
		shootClaim: async ({ request, locals, url }: Event) => {
			requireCan(locals, 'shoots.claim', url);
			const f = await request.formData();
			const r = await claimShoot(
				env.DB,
				String(f.get('id') ?? ''),
				personKey(locals),
				String(f.get('job') ?? '') || null,
				today()
			);
			if (!r.ok) return fail(409, { message: CLAIM_WORDS[r.reason] });
			return { message: 'You have a spot on this shoot.' };
		},
		shootUnclaim: async ({ request, locals, url }: Event) => {
			requireCan(locals, 'shoots.claim', url);
			const f = await request.formData();
			const ok = await unclaimShoot(env.DB, String(f.get('id') ?? ''), personKey(locals));
			if (!ok) return fail(409, { message: 'You do not have a spot to give back.' });
			return { message: 'Your spot is open again.' };
		}
	};
}

export const shootsActions: Actions = shootsActionsWith();
