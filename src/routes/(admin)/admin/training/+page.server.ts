import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { TRAINING_JOBS } from '#lib/admin-info.js';
import { trainingData } from '#lib/server/admin-data.js';
import { editActions } from '#lib/server/admin-route.js';
import { listPeople, listTraining, todayIso } from '#lib/server/db.js';
import { peopleList } from '#lib/server/people-profile.js';
import { callAction } from '#lib/server/sheet.js';
import { requestPull } from '#lib/server/sync.js';
import { requireCan } from '#lib/server/guards.js';
import { boardMove } from '#lib/server/training-board.js';
import { cellFor, coursesPassed, gridTotals, passedBy } from '#lib/courses-grid.js';
import { attempts, lessonMarks, liveCourses, progressByCourse } from '#lib/server/courses.js';
import { lastSunday } from '#lib/training-board.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const asView = url.searchParams.get('view');
	const board = asView === 'board';
	const courses = asView === 'courses';
	const asked = url.searchParams.get('job') ?? '';
	const job = (TRAINING_JOBS as readonly string[]).includes(asked) ? asked : TRAINING_JOBS[0];
	const base = await trainingData(env.DB);
	// Learning-path progress per person (rota name) and job, only for the board's cards.
	const progress: Record<string, Record<string, { done: number; total: number }>> = {};
	if (board) {
		for (const p of await peopleList(env.DB)) {
			progress[p.rota] = Object.fromEntries(
				p.jobs.map((j) => [j.job, { done: j.done, total: j.total }])
			);
		}
	}
	return {
		...base,
		view: board ? 'board' : courses ? 'courses' : 'table',
		grid: courses ? await courseGrid() : null,
		job,
		progress,
		signOffSunday: lastSunday(todayIso())
	};
};

/** Who knows what: one row per person on the Roster, one column per live course. */
async function courseGrid() {
	const [people, live, marks, tries] = await Promise.all([
		listPeople(env.DB),
		liveCourses(env.DB),
		lessonMarks(env.DB),
		attempts(env.DB)
	]);
	const names = people.map((p) => p.rota).sort((a, b) => a.localeCompare(b));
	const rows = names.map((person) => ({
		person,
		progress: progressByCourse(live, marks, tries, person)
	}));
	const totals = gridTotals(
		live.map((c) => c.slug),
		rows
	);
	return {
		courses: live.map((c) => ({
			slug: c.slug,
			title: c.title,
			passedBy: passedBy(totals.perCourse[c.slug], names.length)
		})),
		rows: rows.map((r) => ({
			person: r.person,
			cells: live.map((c) => cellFor(r.progress[c.slug])),
			total: coursesPassed(totals.perPerson[r.person], live.length)
		}))
	};
}

const edits = editActions(['training'], (rota) => ({
	env,
	db: env.DB,
	// Queue a pull in the realtime room (a real snapshot takes 10 to 20 s); the page shows
	// the saved value until the copy catches up.
	refresh: () => requestPull(env, true, rota)
}));

export const actions: Actions = {
	...edits,
	// A card moved up on the board: a Sunday sign-off through the existing path (see
	// server/training-board.ts). Checks the capability again and refuses any move down.
	board: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		const f = await request.formData();
		const r = await boardMove(
			{
				db: env.DB,
				callAction: (a) => callAction(env, a),
				refresh: () => requestPull(env, true, rota)
			},
			{
				by: rota,
				name: String(f.get('name') ?? ''),
				job: f.get('job'),
				to: f.get('to'),
				sunday: String(f.get('sunday') ?? ''),
				training: await listTraining(env.DB),
				people: await listPeople(env.DB)
			}
		);
		return r.ok ? { ok: true, message: r.message } : fail(r.status, { message: r.message });
	}
};
