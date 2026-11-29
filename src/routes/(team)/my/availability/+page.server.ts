// "When I can't serve" (README "Availability"). The picker is read only unless FORMS_IN_APP is
// "on", exactly like /my/check-in, whose Sheet action it uses. The person is always the viewer.
import { error, fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { getMeta, listPeople, servicesInRange, todayIso } from '#lib/server/db.js';
import { availabilityTiles, saveAvailability } from '#lib/server/availability.js';
import {
	CHECK_IN_LAST_DAY,
	OFTEN,
	checkInDates,
	checkInDefaults,
	formsInApp,
	resultMessage
} from '#lib/server/forms.js';
import { formsDeps } from '#lib/server/forms-route.js';
import { NEVER_WEEKS, parseNever } from '#lib/server/team-actions.js';
import { teamDeps } from '#lib/server/team-env.js';
import type { Actions, PageServerLoad } from './$types';

async function context(rota: string) {
	const today = todayIso();
	const [meta, rows, people] = await Promise.all([
		getMeta(env.DB),
		servicesInRange(env.DB, today, CHECK_IN_LAST_DAY),
		listPeople(env.DB)
	]);
	const me = people.find((p) => p.rota === rota);
	return {
		me,
		tiles: availabilityTiles(rows, rota, meta?.setup ?? null, today),
		check: {
			servicesChoices: meta?.choices?.services ?? [],
			contactChoices: meta?.choices?.contact ?? [],
			dates: checkInDates(rows, today)
		}
	};
}

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'team.enter', url);
	depends('rota:data');
	const { me, tiles, check } = await context(locals.rota!);
	return {
		on: formsInApp(env),
		tiles,
		often: OFTEN,
		neverWeeks: [...NEVER_WEEKS],
		servicesChoices: check.servicesChoices,
		contactChoices: check.contactChoices,
		defaults: checkInDefaults(me, check),
		/** The Roster's "up to N a month", even when it is not one of the check-in's answers. */
		maxPerMonth: me?.maxPerMonth ?? '',
		never: me ? parseNever(me.prefs.never) : []
	};
};

export const actions: Actions = {
	default: async ({ locals, request, url }) => {
		requireCan(locals, 'team.enter', url);
		if (!formsInApp(env)) error(404, 'Not found');
		const rota = locals.rota!;
		const f = await request.formData();
		const text = (k: string) => String(f.get(k) ?? '');
		const input = {
			away: f.getAll('away').map(String),
			never: f.getAll('never').map(String),
			often: text('often'),
			services: text('services'),
			contact: text('contact')
		};
		const r = await saveAvailability(
			{ ...formsDeps(), team: teamDeps() },
			rota,
			input,
			await context(rota)
		);
		if (r.state === 'ok') {
			const missed = 'wishes' in r && r.wishes === 'not-saved';
			return {
				sent: input.away,
				message: missed
					? 'Your days are sent. The "never on" weeks did not save: try them again in My details.'
					: 'Sent to the rota. It shows here once the Sheet has it.'
			};
		}
		return fail(r.state === 'invalid' ? 400 : 409, { message: resultMessage(r), input });
	}
};
