// "When I can't serve" (docs/REFERENCE.md "Availability"). Days, stretches and "never" weeks are
// saved in the hub first and then sent to the rota's own record (`?/days`, `?/stretch`, `?/end`,
// `?/weeks`); the check-in answers (how often, which service, how to reach you) still need
// FORMS_IN_APP. The person is always the viewer.
import { error, fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { addDays, getMeta, listPeople, servicesInRange, todayIso } from '#lib/server/db.js';
import {
	STRETCH_AHEAD_DAYS,
	STRETCH_MAX_DAYS,
	availabilityTiles,
	endMine,
	myAwayItems,
	saveAvailability,
	saveDaysHub,
	saveStretch,
	saveWeeksHub,
	type HubResult
} from '#lib/server/availability.js';
import { myAway } from '#lib/server/away-dates.js';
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
	const last = [CHECK_IN_LAST_DAY, addDays(today, STRETCH_AHEAD_DAYS + STRETCH_MAX_DAYS)].sort()[1];
	const [meta, rows, people] = await Promise.all([
		getMeta(env.DB),
		servicesInRange(env.DB, today, last),
		listPeople(env.DB)
	]);
	const me = people.find((p) => p.rota === rota);
	return {
		today,
		me,
		rows,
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
	const rota = locals.rota!;
	const { me, tiles, check, today } = await context(rota);
	return {
		on: formsInApp(env),
		today,
		stretchMax: STRETCH_MAX_DAYS,
		/** The viewer's own times away, as the hub holds them. Only ever their own. */
		mine: myAwayItems(await myAway(env.DB, rota, today)),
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

/** Hub actions: the capability, then the viewer. */
function hubOnly(locals: App.Locals, url: URL): string {
	requireCan(locals, 'team.enter', url);
	return locals.rota!;
}

const answer = (form: string, r: HubResult) =>
	r.ok ? { form, message: r.message, refused: r.refused } : fail(400, { form, message: r.message });

export const actions: Actions = {
	// Named, never `default`: SvelteKit refuses every POST on a page that has a default action
	// beside named ones, so the hub saves below would all answer 500.
	often: async ({ locals, request, url }) => {
		requireCan(locals, 'team.enter', url);
		if (!formsInApp(env)) error(404, 'Not found');
		const rota = locals.rota!;
		const f = await request.formData();
		const text = (k: string) => String(f.get(k) ?? '');
		const ctx = await context(rota);
		const input = {
			// Days and weeks have their own saves: the check-in sends neither.
			away: [],
			never: ctx.me ? parseNever(ctx.me.prefs.never) : [],
			often: text('often'),
			services: text('services'),
			contact: text('contact')
		};
		const r = await saveAvailability({ ...formsDeps(), team: teamDeps() }, rota, input, ctx);
		if (r.state === 'ok') {
			const missed = 'wishes' in r && r.wishes === 'not-saved';
			return {
				sent: input.away,
				message: missed
					? 'Your days are sent. The "never on" weeks did not save: try them again in My details.'
					: 'Sent to the rota.'
			};
		}
		return fail(r.state === 'invalid' ? 400 : 409, { message: resultMessage(r), input });
	},

	days: async ({ locals, request, url }) => {
		const rota = hubOnly(locals, url);
		const f = await request.formData();
		const ctx = await context(rota);
		const r = await saveDaysHub(
			formsDeps(),
			rota,
			{ away: f.getAll('away').map(String), back: f.getAll('back').map(String) },
			ctx
		);
		return answer('days', r);
	},

	stretch: async ({ locals, request, url }) => {
		const rota = hubOnly(locals, url);
		const f = await request.formData();
		const ctx = await context(rota);
		const r = await saveStretch(
			formsDeps(),
			rota,
			{
				from: String(f.get('from') ?? ''),
				to: String(f.get('to') ?? ''),
				week: Number(f.get('week') ?? 0)
			},
			{ rows: ctx.rows, today: ctx.today }
		);
		return answer('stretch', r);
	},

	end: async ({ locals, request, url }) => {
		const rota = hubOnly(locals, url);
		const f = await request.formData();
		const ctx = await context(rota);
		const r = await endMine(formsDeps(), rota, Number(f.get('id') ?? 0), { rows: ctx.rows });
		return answer('end', r);
	},

	weeks: async ({ locals, request, url }) => {
		const rota = hubOnly(locals, url);
		const f = await request.formData();
		const ctx = await context(rota);
		const r = await saveWeeksHub(
			{ ...formsDeps(), team: teamDeps() },
			rota,
			f.getAll('never').map(String),
			ctx.me
		);
		return answer('weeks', r);
	}
};
