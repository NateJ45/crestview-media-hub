// Safeguarding training dates, for leaders (safeguarding.manage on every load and action). Per
// person only a training name, the date done and the date it runs out. docs/REFERENCE.md "Safeguarding
// training dates". Nothing here is emailed or sent to the Sheet; the person comes from the Roster.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { dateState, stateWords } from '#lib/safeguarding.js';
import { listPeople, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import {
	addDate,
	addTraining,
	endDate,
	endTraining,
	listDates,
	listTrainings,
	type Outcome
} from '#lib/server/safeguarding.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'safeguarding.manage', url);
	depends('rota:data');
	const today = todayIso();
	const [dates, trainings, people] = await Promise.all([
		listDates(env.DB),
		listTrainings(env.DB, locals.rota ?? 'leader'),
		listPeople(env.DB)
	]);
	return {
		today,
		trainings,
		people: people.map((p) => p.rota).sort((a, b) => a.localeCompare(b)),
		dates: dates.map((d) => ({
			...d,
			state: dateState(d.expiresOn, today),
			words: stateWords(d.expiresOn, today)
		}))
	};
};

const answer = (r: Outcome) =>
	r.ok ? { ok: true, message: r.message } : fail(400, { ok: false, message: r.message });

/** Every change: the capability first, then the person from the address, never a field. */
function by(locals: App.Locals, url: URL): string {
	return requireCan(locals, 'safeguarding.manage', url).rota;
}

export const actions: Actions = {
	addDate: async ({ locals, url, request }) => {
		const who = by(locals, url);
		const f = await request.formData();
		return answer(
			await addDate(
				env.DB,
				{
					person: String(f.get('person') ?? ''),
					trainingId: String(f.get('training') ?? ''),
					doneOn: String(f.get('doneOn') ?? ''),
					expiresOn: String(f.get('expiresOn') ?? '')
				},
				who
			)
		);
	},
	endDate: async ({ locals, url, request }) => {
		const who = by(locals, url);
		const f = await request.formData();
		return answer(await endDate(env.DB, String(f.get('id') ?? ''), who));
	},
	addTraining: async ({ locals, url, request }) => {
		const who = by(locals, url);
		const f = await request.formData();
		return answer(await addTraining(env.DB, String(f.get('name') ?? ''), who));
	},
	endTraining: async ({ locals, url, request }) => {
		const who = by(locals, url);
		const f = await request.formData();
		return answer(await endTraining(env.DB, String(f.get('id') ?? ''), who));
	}
};
