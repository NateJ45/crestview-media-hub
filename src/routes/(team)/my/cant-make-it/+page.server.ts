// "I can't make it" for one row (?id=). My Sundays opens the same form as a sheet or dialog;
// this page is where it posts, and what shows without scripts. Before sending, the form lists
// who could cover each job; an AV pick is asked by the hub (suggested-asks.ts).
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { getMeta, getService, listChecklists, todayIso } from '#lib/server/db.js';
import { queuePush } from '#lib/server/push-run.js';
import { cleanSuggestions, coverForPerson } from '#lib/server/requests.js';
import { finishedToday } from '#lib/service-day.js';
import { answerer } from '#lib/server/own-place.js';
import { cantPart, isPartId } from '#lib/server/team-part.js';
import { saidSo } from '#lib/cant-words.js';
import { avPickNote, type AskEnv } from '#lib/server/suggested-asks.js';
import { cantMakeIt } from '#lib/server/team-actions.js';
import { teamDeps } from '#lib/server/team-env.js';
import { loadMySundays, toCard } from '#lib/server/team-sundays.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	const today = todayIso();
	// No ?id= (a bare link, the rail's old address): the Sunday you are next on, so the page is
	// about the job that is coming up and not an empty "nothing".
	const asked = url.searchParams.get('id') ?? '';
	const id = asked || ((await loadMySundays(env.DB, locals.rota!, today)).next?.id ?? '');
	const [row, meta, lists, cover] = await Promise.all([
		getService(env.DB, id),
		getMeta(env.DB),
		listChecklists(env.DB),
		coverForPerson(env.DB, locals.rota!, today)
	]);
	return {
		id,
		card:
			row && row.date >= today && !finishedToday(new Date(), row, meta?.setup, locals.rota!)
				? toCard(row, locals.rota!, meta?.setup ?? null, lists, today)
				: null,
		coordinators: meta?.setup?.coordinators ?? '',
		cover: cover[id] ?? {}
	};
};

export const actions: Actions = {
	default: async ({ locals, request, url }) => {
		// Layouts do not guard form actions: only a signed-in rota person may do this.
		const f = await request.formData();
		const id = String(f.get('id') ?? '');
		const note = String(f.get('note') ?? '');
		const today = todayIso();
		const rota = await answerer(env.DB, locals, url, id);
		// A place on a team added in the hub goes to that team's own leaders, and frees only that place.
		if (isPartId(id)) {
			const r = await cantPart(teamDeps(), rota, id, today, note);
			if (!r.ok) return fail(409, { id, note, message: r.message, current: null });
			queuePush();
			return { id, sent: true, suggested: false };
		}
		// Only a name from the cover list is kept; anything else is dropped.
		const cover = (await coverForPerson(env.DB, locals.rota!, today))[id] ?? {};
		const suggested = cleanSuggestions(f, cover);
		const r = await cantMakeIt(
			teamDeps(),
			locals.rota!,
			id,
			note,
			today,
			suggested,
			null,
			saidSo(f)
		);
		if (r.ok) queuePush(); // the coordinators have cover to find
		if (!r.ok) return fail(409, { id, note, message: r.message, current: r.current ?? null });
		const asked = await avPickNote(env.DB, env as unknown as AskEnv, id, f, suggested);
		return { id, sent: true, suggested: Object.values(suggested).length > 0, asked };
	}
};
