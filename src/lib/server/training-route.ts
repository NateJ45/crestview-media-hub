// Team training: one leaders' page, /my/learn/team, with up to four views (step 11, part 3). Each
// view is the old page it came from and asks that page's own capability:
//   - Sign off (the board) and Levels (the table): `rota.read` to look, `rota.edit` to change
//     (it was /admin/training; the pastor reads it and the hook refuses their writes);
//   - Who has passed (the courses grid): `rota.read`, read only when the address asks for it;
//   - Assigned (give learning): `learning.assign` (it was /admin/training/assigned).
// A part the person may not open is left out of the page data here, never hidden on screen, and its
// actions refuse them (layout loads do not guard form actions). The two old addresses keep
// exporting their own actions from this module, because a tab left open on the old build still
// posts to them.
import { env } from 'cloudflare:workers';
import { fail, type RequestEvent, type ServerLoadEvent } from '@sveltejs/kit';
import { can, type AnyRole } from '#lib/capabilities.js';
import { cellFor, coursesPassed, gridTotals, passedBy } from '#lib/courses-grid.js';
import { OTHER_DESK, editActions } from '#lib/server/admin-route.js';
import { attempts, lessonMarks, liveCourses, progressByCourse } from '#lib/server/courses.js';
import { listPeople, listTraining, todayIso } from '#lib/server/db.js';
import { requireAnyCan, requireCan } from '#lib/server/guards.js';
import { assignLearning, boardFor, catalogue, endAssignment } from '#lib/server/learning-assign.js';
import { callAction } from '#lib/server/sheet.js';
import { requestPull } from '#lib/server/sync.js';
import {
	boardMove,
	signOffRow,
	takeBackRow,
	trainingBoardData
} from '#lib/server/training-board.js';
import { jobTeam } from '#lib/rota-teams.js';

/** The views of Team training, in the order they are offered. */
export const TRAINING_VIEWS = ['board', 'levels', 'passed', 'assigned'] as const;
export type TrainingPageView = (typeof TRAINING_VIEWS)[number];

/** Which parts of Team training a person may open: one capability each, as on the old pages. */
export function trainingParts(roles: readonly AnyRole[]) {
	return {
		read: can(roles, 'rota.read'),
		edit: can(roles, 'rota.edit'),
		assign: can(roles, 'learning.assign')
	};
}
export type TrainingParts = ReturnType<typeof trainingParts>;
export type CourseGrid = Awaited<ReturnType<typeof courseGrid>>;

/**
 * The page's load. Open to anyone with `rota.read` (lead, admin, pastor), `rota.edit` or
 * `learning.assign`. `board` is what /admin/training returned (the table's and the board's rows,
 * present only with `rota.read`), `assigned`, `things` and `today` are what /admin/training/assigned
 * returned (`assigned` and `things` only with `learning.assign`), `grid` is the courses grid
 * (only with `rota.read`, and only when the address asks for it at load time).
 */
export async function trainingLoad({
	locals,
	url,
	depends,
	untrack
}: Pick<ServerLoadEvent, 'locals' | 'url' | 'depends' | 'untrack'>) {
	requireAnyCan(locals, ['rota.read', 'rota.edit', 'learning.assign'], url);
	depends('rota:data');
	// The courses grid is a view people arrive at from Courses, so it is read only when the address
	// asks for it at load time, without tracking the query (`untrack`: a switch of view costs no
	// request); the page asks again (`training:grid`) in the rare case it is wanted and not here.
	depends('training:grid');
	const parts = trainingParts(locals.roles);
	const wantsGrid = untrack(() => url.searchParams.get('view') === 'passed');
	// The parts start together (docs/PERFORMANCE.md "Leaders area"); each only for who may have it.
	const [board, assigned, things, grid] = await Promise.all([
		parts.read ? trainingBoardData(env.DB) : null,
		parts.assign ? boardFor(env.DB) : null,
		parts.assign ? catalogue(env.DB) : null,
		parts.read && wantsGrid ? courseGrid() : null
	]);
	return { parts, board, assigned, things, today: todayIso(), grid };
}

/** Who knows what: one row per person on the Roster, one column per live course. */
export async function courseGrid() {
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

/** A level in the table (`?/training`): each save checks `rota.edit` on the AV desk again. */
const edits = editActions(['training'], (rota) => ({
	env,
	db: env.DB,
	// Queue a pull in the realtime room (a real snapshot takes 10 to 20 s); the page shows
	// the saved value until the copy catches up.
	refresh: () => requestPull(env, true, rota)
}));

/**
 * A card moved up on the board (`?/board`): a Sunday sign-off through the existing path (see
 * server/training-board.ts). Checks the capability again and refuses any move down.
 */
async function board({ request, locals, url }: RequestEvent) {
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

/**
 * "Sign off" on somebody who is ready (`?/signoff`): their next step, for the day they were on the
 * job. With `undo` it is taken back, the training mark with it. `rota.edit`, asked again here.
 */
async function signoff({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'rota.edit', url);
	const f = await request.formData();
	const field = (k: string) => String(f.get(k) ?? '');
	// Photo and Video are signed off on the Creative desk (/admin/creative/people).
	if (jobTeam(field('job')) !== 'av') return fail(403, { message: OTHER_DESK });
	const [training, people] = await Promise.all([listTraining(env.DB), listPeople(env.DB)]);
	const r = await (field('undo') ? takeBackRow : signOffRow)(
		{
			db: env.DB,
			callAction: (a) => callAction(env, a),
			refresh: () => requestPull(env, true, rota)
		},
		{
			by: rota,
			person: field('person'),
			job: field('job'),
			step: field('step'),
			sunday: field('sunday'),
			was: field('was'),
			training,
			people
		}
	);
	return r.ok ? { ok: true, message: r.message } : fail(r.status, { message: r.message });
}

/** Give learning (`?/give`): the giver is always `locals.rota`, the people are Roster names. */
async function give({ locals, request, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'learning.assign', url);
	const f = await request.formData();
	const r = await assignLearning(env.DB, {
		by: rota,
		kind: f.get('kind'),
		ref: f.get('ref'),
		to: f.getAll('to').filter((v): v is string => typeof v === 'string'),
		note: f.get('note'),
		due: f.get('due')
	});
	return r.ok ? { message: r.message } : fail(r.status, { message: r.message });
}

/** Take something off a person's list (`?/end`): nothing is deleted. */
async function end({ locals, request, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'learning.assign', url);
	const id = String((await request.formData()).get('id') ?? '');
	const done = await endAssignment(env.DB, id, rota);
	return done ? { message: 'Taken off their list.' } : fail(404, { message: 'Already taken off.' });
}

/** What /admin/training answered: a level and a board move. */
export const trainingActions = { training: edits.training, board };
/** What /admin/training/assigned answered: give and end. */
export const assignedActions = { give, end };
/** Team training answers all of them, each re-checking its own capability. */
export const teamTrainingActions = { ...trainingActions, ...assignedActions, signoff };
