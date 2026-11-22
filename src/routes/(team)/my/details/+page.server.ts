// My details: wishes (Roster K:R through setMyWishes) and away dates (Schedule H through setAway).
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { addDays, getMeta, listPeople, servicesInRange, todayIso } from '#lib/server/db.js';
import { FAV_JOBS, NEVER_WEEKS, saveWishes, setAway, wishesOf } from '#lib/server/team-actions.js';
import { teamDeps } from '#lib/server/team-env.js';
import { jobsOf, jobWords } from '#lib/team.js';
import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
import { pathProgress } from '#lib/training-paths.js';
import { listTraining } from '#lib/server/db.js';
import { livePaths, progressFor, trainingRow } from '#lib/server/training-paths.js';
import type { Actions, PageServerLoad } from './$types';

/** How far ahead the away list goes. */
const AWAY_WEEKS = 16;

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('rota:data');
	const rota = locals.rota!;
	const today = todayIso();
	const [meta, people, rows, training, paths, marks] = await Promise.all([
		getMeta(env.DB),
		listPeople(env.DB),
		servicesInRange(env.DB, today, addDays(today, AWAY_WEEKS * 7)),
		listTraining(env.DB),
		livePaths(env.DB),
		progressFor(env.DB, rota)
	]);
	const me = people.find((p) => p.rota === rota);
	const row = me ? trainingRow(training, me) : undefined;
	// A line per job: what the Training tab says and how far along its learning path.
	const learning = TRAINING_JOBS.map((job) => {
		const { done, total } = pathProgress(
			paths.find((p) => p.job === job)?.steps ?? [],
			marks.filter((m) => m.job === job)
		);
		return {
			job,
			label: TRAINING_INFO[job].job,
			tone: TRAINING_INFO[job].tone,
			level: row?.[job] ?? '',
			done,
			total
		};
	});
	return {
		learning,
		wishes: me ? wishesOf(me) : null,
		choices: {
			services: meta?.choices?.services ?? [],
			maxPerMonth: meta?.choices?.maxPerMonth ?? [],
			contact: meta?.choices?.contact ?? [],
			never: [...NEVER_WEEKS],
			fav: [...FAV_JOBS]
		},
		others: people.filter((p) => p.rota !== rota && p.status === 'On rota').map((p) => p.rota),
		away: rows.map((s) => ({
			id: s.id,
			date: s.date,
			note: s.special ? s.note : '',
			away: s.away.includes(rota),
			jobs: jobWords(jobsOf(s, rota))
		}))
	};
};

export const actions: Actions = {
	wishes: async ({ locals, request }) => {
		const f = await request.formData();
		const r = await saveWishes(teamDeps(), locals.rota!, {
			services: String(f.get('services') ?? ''),
			maxPerMonth: String(f.get('maxPerMonth') ?? ''),
			best: String(f.get('best') ?? ''),
			never: f.getAll('never').map(String),
			notRunning: f.get('notRunning') === 'Yes',
			with: String(f.get('with') ?? ''),
			notWith: String(f.get('notWith') ?? ''),
			fav: String(f.get('fav') ?? '')
		});
		if (!r.ok) return fail(409, { form: 'wishes', message: r.message, current: r.current ?? null });
		return { form: 'wishes', message: r.message };
	},
	away: async ({ locals, request }) => {
		const f = await request.formData();
		const id = String(f.get('id') ?? '');
		const r = await setAway(teamDeps(), locals.rota!, id, f.get('away') === '1', todayIso());
		if (!r.ok)
			return fail(409, { form: 'away', id, message: r.message, current: r.current ?? null });
		return { form: 'away', id, message: r.message };
	}
};
