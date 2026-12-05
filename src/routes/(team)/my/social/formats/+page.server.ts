// The format library (docs/REFERENCE.md "Social desk"): each format as a card with a drawn example, a
// recipe and a shot list. Anyone on the desk (social.read) reads it and can "Plan one this
// week" (an Idea card, format_key set); social.manage can also "Ask for a shoot" (a Sheet with
// the brief prefilled from the shot list, through createShoot). Layout guards do not cover
// loads or form actions, so every one checks its capability again. The person is ALWAYS
// locals.rota; the format is looked up on the server by id, never trusted from the form.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { getSocialLists } from '#lib/server/social-lists.js';
import { planFromFormat, shootFromFormat } from '#lib/server/social-formats.js';
import { SHOOT_PROBLEM_WORDS, type ShootProblem } from '#lib/shoots.js';
import { POST_PROBLEM_WORDS, formatDef, weekOf } from '#lib/social.js';
import { shootKindFor, shotsBrief } from '#lib/social-formats.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'social.read', url);
	const lists = await getSocialLists(env.DB);
	const canManage = can(locals.roles, 'social.manage');
	return {
		canManage,
		week: weekOf(todayIso()),
		formats: lists.formats.map((f) => ({
			id: f.id,
			title: f.title,
			fits: f.fits,
			fitsLabel: formatDef(f.fits).label,
			drawing: f.drawing,
			recipe: f.recipe,
			shots: f.shots,
			// Only the coordinator form needs these.
			shootKind: shootKindFor(f.fits),
			brief: canManage ? shotsBrief(f) : ''
		}))
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const actions: Actions = {
	/** "Plan one this week": an Idea card of that format on this week's board. */
	plan: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.read', url);
		const id = text(await request.formData(), 'id');
		const format = (await getSocialLists(env.DB)).formats.find((f) => f.id === id);
		if (!format) return fail(400, { message: 'That format is not in the library any more.' });
		const r = await planFromFormat(env.DB, weekOf(todayIso()), format, rota);
		if (!r.ok) {
			const message =
				r.problem in POST_PROBLEM_WORDS
					? POST_PROBLEM_WORDS[r.problem as keyof typeof POST_PROBLEM_WORDS]
					: 'That did not save. Try again.';
			return fail(400, { message });
		}
		return { planned: format.title };
	},

	/** "Ask for a shoot": a coordinator's request, brief prefilled from the shot list. */
	shoot: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'social.manage', url);
		const f = await request.formData();
		const format = (await getSocialLists(env.DB)).formats.find((x) => x.id === text(f, 'id'));
		if (!format) return fail(400, { shootMessage: 'That format is not in the library any more.' });
		const r = await shootFromFormat(
			env.DB,
			format,
			{
				date: text(f, 'date'),
				start: text(f, 'start'),
				endTime: text(f, 'endTime'),
				place: text(f, 'place'),
				kind: text(f, 'kind'),
				needs: text(f, 'needs')
			},
			rota
		);
		if (!r.ok) {
			const message =
				r.problem in SHOOT_PROBLEM_WORDS
					? SHOOT_PROBLEM_WORDS[r.problem as ShootProblem]
					: 'That did not save. Try again.';
			return fail(400, { shootMessage: message });
		}
		return { asked: format.title, shootId: r.shoot.id };
	}
};
