// The Away check (docs/REFERENCE.md "Availability", docs/SWITCH.md "Away dates in the hub"): every place
// the hub's away dates and the Sheet's Away column (and "never" weeks) disagree, from today on.
// Exists only while AWAY_HUB is on. Reading needs rota.read; each settle button needs rota.edit
// and settles one difference; nothing is ever changed on its own.
import { error, fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { awayHubOn } from '#lib/away-dates.js';
import {
	adoptAllFromSheet,
	adoptSheetDay,
	adoptSheetWishes,
	awayDifferences,
	endHubDay,
	lastAwayCheck,
	sendHubDay
} from '#lib/server/away-dates.js';
import { requireCan } from '#lib/server/guards.js';
import { requestPull } from '#lib/server/sync.js';
import { can } from '#lib/capabilities.js';
import type { Actions, PageServerLoad } from './$types';

function on() {
	if (!awayHubOn(env)) error(404, 'Not found');
}

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'rota.read', url);
	on();
	depends('rota:data');
	const [diffs, last] = await Promise.all([awayDifferences(env.DB), lastAwayCheck(env.DB)]);
	return { diffs, last, canEdit: can(locals.roles, 'rota.edit') };
};

const pick = async (request: Request) => {
	const f = await request.formData();
	return { rowId: String(f.get('rowId') ?? ''), person: String(f.get('person') ?? '') };
};
const done = (r: { ok: boolean; message: string }) =>
	r.ok ? { message: r.message } : fail(409, { message: r.message });

export const actions: Actions = {
	/** Sheet-only day: copy it into the hub. */
	adopt: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		on();
		return done(await adoptSheetDay(env.DB, rota, await pick(request)));
	},
	/** "Never" weeks differ: take the Roster's into the hub. */
	wishes: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		on();
		const { person } = await pick(request);
		return done(await adoptSheetWishes(env.DB, rota, person));
	},
	/** Every Sheet-only day and differing weeks, into the hub (the first day after switching on). */
	adoptAll: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		on();
		return done(await adoptAllFromSheet(env.DB, rota));
	},
	/** Hub-only day: send it to the Sheet again. */
	send: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		on();
		return done(
			await sendHubDay(
				{ db: env.DB, sheet: env, refresh: () => requestPull(env, true, rota) },
				rota,
				await pick(request)
			)
		);
	},
	/** Hub-only single day: end it in the hub. */
	end: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		on();
		return done(await endHubDay(env.DB, rota, await pick(request)));
	}
};
