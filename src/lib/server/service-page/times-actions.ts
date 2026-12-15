// The Times tab's action for a leader: set a team's "be there by" time (slice 3). The route spreads
// this object beside `own-actions.ts` and `lead-actions.ts`. The team is checked on the server from
// the person's roles, never from the form: a leader of another team gets the same plain 404 as
// anyone else, and the band's time goes through `setBandService` on the version the form saw.
import { error, fail } from '@sveltejs/kit';
import type { Actions } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can, type AnyRole } from '#lib/capabilities.js';
import { parseServiceKey } from '#lib/band.js';
import { cleanCallTime } from '#lib/service-times.js';
import { requireCan } from '../guards.js';
import { bandOn, setBandService } from '../band-rota.js';
import { getHubSettings } from '../hub-settings.js';
import { setCallTime } from '../service-notes.js';

export const STALE_TIME =
	'That changed while you were looking. The new time is showing: try again.';

export type CallTimeInput =
	| { team: 'av' | 'creative'; serviceId: string; time: string; version: number }
	| { team: 'band'; serviceKey: string; time: string; version: number };

export type CallTimeOutcome =
	{ ok: true; message: string } | { ok: false; status: 404 | 400 | 409; message: string };

/**
 * The guarded write behind the form (pure of the request, so it is tested directly). A person who
 * leads another team is refused as if the page were not there.
 */
export async function applyCallTime(
	db: D1Database,
	roles: readonly AnyRole[],
	by: string,
	i: CallTimeInput
): Promise<CallTimeOutcome> {
	if (i.team === 'band') {
		if (!can(roles, 'band.manage') || !bandOn(await getHubSettings(db)))
			return { ok: false, status: 404, message: 'Not found' };
		if (!parseServiceKey(i.serviceKey))
			return { ok: false, status: 400, message: 'That service is not there.' };
		const clean = cleanCallTime(i.time);
		if (clean === null) return { ok: false, status: 400, message: 'Give the time like 8:15 am.' };
		const r = await setBandService(db, {
			serviceKey: i.serviceKey,
			version: i.version,
			callTime: clean,
			by
		});
		return r.ok ? { ok: true, message: 'Saved.' } : { ok: false, status: 409, message: STALE_TIME };
	}
	if (i.team !== 'av' && i.team !== 'creative')
		return { ok: false, status: 404, message: 'Not found' };
	if (!can(roles, 'rota.edit', i.team)) return { ok: false, status: 404, message: 'Not found' };
	const r = await setCallTime(db, {
		serviceId: i.serviceId,
		team: i.team,
		time: i.time,
		version: i.version,
		by
	});
	if (r.ok) return { ok: true, message: 'Saved.' };
	if (r.reason === 'stale') return { ok: false, status: 409, message: STALE_TIME };
	if (r.reason === 'no-service')
		return { ok: false, status: 400, message: 'That service is not there.' };
	return { ok: false, status: 400, message: 'Give the time like 8:15 am.' };
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const timesActions: Actions = {
	callTime: async ({ request, locals, url }) => {
		const w = requireCan(locals, 'service.read', url);
		const f = await request.formData();
		const team = text(f, 'team');
		const version = Number(text(f, 'version')) || 0;
		const time = text(f, 'time');
		const by = w.rota || w.user.name || 'Leader';
		const out = await applyCallTime(
			env.DB,
			locals.roles,
			by,
			team === 'band'
				? { team, serviceKey: text(f, 'serviceKey'), time, version }
				: { team: team as 'av' | 'creative', serviceId: text(f, 'serviceId'), time, version }
		);
		if (out.ok) return { message: out.message };
		if (out.status === 404) error(404, 'Not found');
		return fail(out.status, { message: out.message });
	}
};
