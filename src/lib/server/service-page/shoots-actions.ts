// The service page's shoot actions: a Creative leader adds, changes or archives a shoot, and a
// Creative person takes a spot or gives it back. Each is the shoot board's own write
// (src/lib/server/shoots.ts) behind the board's own capability, so nothing new is written and
// nothing is emailed from here (the pull's own "New shoot" email, places-mail.ts, goes out as it does
// for a shoot added on the board). The person on a spot is always the one signed in, never a field.
import { env } from 'cloudflare:workers';
import { fail, type Actions } from '@sveltejs/kit';
import { SHOOT_PROBLEM_WORDS } from '#lib/shoots.js';
import { todayIso } from '../db.js';
import { requireCan } from '../guards.js';
import { personKey } from '../person-key.js';
import {
	CLAIM_WORDS,
	claimShoot,
	createShoot,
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
