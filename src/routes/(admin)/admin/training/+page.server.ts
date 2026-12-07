import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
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
import { trainingView } from '#lib/admin-views.js';
import { jobTeam } from '#lib/rota-teams.js';
import { OTHER_DESK } from '#lib/server/admin-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url, untrack }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	// The table and the board are views of one page, picked from the address in the browser
	// (admin-views.ts): both are read here, together, and the query is not a dependency of this
	// load, so a switch of view or job costs no request (docs/PERFORMANCE.md "Leaders area,
	// 2026-12-05"). The courses grid is a view people arrive at from Courses, so it is read
	// only when the address asks for it at load time, without tracking the query (`untrack`);
	// the page asks again (`training:grid`) in the rare case it is wanted and not here.
	depends('training:grid');
	const wantsGrid = untrack(() => trainingView(url.searchParams).view === 'courses');
	const [base, people, grid] = await Promise.all([
		trainingData(env.DB),
		peopleList(env.DB),
		wantsGrid ? courseGrid() : null
	]);
	// Learning-path progress per person (rota name) and job, for the board's cards.
	const progress: Record<string, Record<string, { done: number; total: number }>> = {};
	for (const p of people) {
		progress[p.rota] = Object.fromEntries(
			p.jobs.map((j) => [j.job, { done: j.done, total: j.total }])
		);
	}
	// The AV desk's marks only: Photo and Video are on the Creative desk (/admin/creative/people).
	return { ...base, trainingJobs: [], grid, progress, signOffSunday: lastSunday(todayIso()) };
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
		// Photo and Video are signed off on the Creative desk (/admin/creative/people).
		if (jobTeam(String(f.get('job') ?? '')) !== 'av') return fail(403, { message: OTHER_DESK });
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
