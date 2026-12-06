// What we need for each Sunday (docs/REFERENCE.md "Sunday prep"): per Sunday and service, the things to get
// from the preacher and others, with a due time and a status. Hub only: nothing is emailed or
// pushed. Layout guards do not cover form actions, so every action checks 'prep.manage' again.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { addDays, servicesInRange, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import {
	addUsualNeeds,
	archiveNeed,
	listNeeds,
	listSeries,
	restoreNeed,
	saveNeed,
	setNeedStatus
} from '#lib/server/prep.js';
import { PREP_PROBLEM_WORDS, addDaysIso, seriesFor, sundayOnOrAfter } from '#lib/prep.js';
import type { NeedStatus } from '#lib/prep.js';
import type { Actions, PageServerLoad } from './$types';

const WEEKS = 6;

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'prep.manage', url);
	const today = todayIso();
	const first = sundayOnOrAfter(today);
	const last = addDaysIso(first, (WEEKS - 1) * 7);
	const [needs, series, services] = await Promise.all([
		listNeeds(env.DB, first, last),
		listSeries(env.DB),
		servicesInRange(env.DB, first, last)
	]);
	const sundays = Array.from({ length: WEEKS }, (_, i) => addDaysIso(first, i * 7));
	return {
		today,
		now: new Date().toISOString(),
		sundays: sundays.map((date) => ({
			date,
			series: seriesFor(series, date)?.title ?? '',
			// First names only (cleanPreachers), as the series page shows them.
			preaching: seriesFor(series, date)?.preachers ?? '',
			// Service names for the picker: the Sheet's note, else its position.
			services: services
				.filter((s) => s.date === date)
				.map((s, i) => (s.note || `Service ${i + 1}`).slice(0, 40)),
			needs: needs.filter((n) => n.sunday === date)
		}))
	};
};

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'prep.manage', url);
		const f = await request.formData();
		const raw = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
		const r = await saveNeed(env.DB, url.searchParams.get('id') ?? '', raw, rota);
		if (!r.ok) return fail(400, { message: PREP_PROBLEM_WORDS[r.problem], values: raw });
		return { saved: r.value.id };
	},
	status: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'prep.manage', url);
		const to = (url.searchParams.get('to') ?? '') as NeedStatus;
		const ok = await setNeedStatus(env.DB, url.searchParams.get('id') ?? '', to, rota);
		if (!ok) return fail(404, { message: PREP_PROBLEM_WORDS.missing });
		return { changed: to };
	},
	archive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'prep.manage', url);
		const ok = await archiveNeed(env.DB, url.searchParams.get('id') ?? '', rota);
		if (!ok) return fail(404, { message: PREP_PROBLEM_WORDS.missing });
		return { archived: true };
	},
	restore: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'prep.manage', url);
		const ok = await restoreNeed(env.DB, url.searchParams.get('id') ?? '', rota);
		if (!ok) return fail(404, { message: PREP_PROBLEM_WORDS.missing });
		return { restored: true };
	},
	usual: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'prep.manage', url);
		const f = await request.formData();
		const sunday = String(f.get('sunday') ?? '');
		if (!/^\d{4}-\d{2}-\d{2}$/.test(sunday) || sunday < addDays(todayIso(), -7))
			return fail(400, { message: PREP_PROBLEM_WORDS.sunday });
		const added = await addUsualNeeds(
			env.DB,
			sunday,
			String(f.get('service') ?? '').slice(0, 40),
			rota
		);
		return { added };
	}
};
