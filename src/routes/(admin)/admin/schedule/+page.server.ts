import { env } from 'cloudflare:workers';
import { scheduleData } from '#lib/server/admin-data.js';
import { gapActions } from '#lib/server/gap-actions.js';
import { editActions } from '#lib/server/admin-route.js';
import { todayIso } from '#lib/server/db.js';
import { requestPull } from '#lib/server/sync.js';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { supervisionFor } from '#lib/server/minors.js';
import { withSupervision } from '#lib/server/cover-cascade-view.js';
import { cascadeOn } from '#lib/server/hub-settings.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const today = todayIso();
	// "Ask in turn" (the setting) starts with the rest; only its supervision prompt waits.
	const [schedule, supervision, inTurn] = await Promise.all([
		scheduleData(env.DB, today),
		// "Check supervision" prompts (minors.read only).
		can(locals.roles, 'minors.read') ? supervisionFor(env.DB, today) : [],
		cascadeOn(env.DB)
	]);
	// The calm supervision prompt on a cascade's open ask (minors.read only; the cascade skips
	// nobody). It reads nothing unless a cascade is open.
	const gaps = can(locals.roles, 'minors.read')
		? await withSupervision(env.DB, Object.values(schedule.gaps), today).then((list) =>
				Object.fromEntries(list.map((g) => [`${g.id}:${g.slot}`, g]))
			)
		: schedule.gaps;
	return {
		...schedule,
		gaps,
		supervision,
		inTurn,
		canEdit: can(locals.roles, 'rota.edit')
	};
};

const deps = (rota: string) => ({
	env,
	db: env.DB,
	// Queue a pull in the realtime room (a real snapshot takes 10 to 20 s); the page shows
	// the saved value until the copy catches up.
	refresh: () => requestPull(env, true, rota)
});

export const actions = {
	...editActions(['slot', 'note', 'standby', 'learning', 'away'], deps),
	// The cover list at a gap: the same three actions as the overview (gap-actions.ts).
	...gapActions(deps)
};
