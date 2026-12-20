// The leaders' glance at one person, inside the team directory's panel (/my/team/people?who=, read by
// GET /my/team/leader; docs/REFERENCE.md "Profiles and team directory"). A slim cut of the
// People page (`profileData`): training per job, the next few Sundays, the Training tab note and
// the Roster email. Read only, `rota.read` (checked by the route), never a volunteer. Under-18
// rules: a locked under-18's email is left out (`sharingIsLocked`, the same rule as the directory)
// and only `minors.read` learns that the person is under 18, as a yes, never the record or the
// guardian. Everything else stays on /admin/people/<name>.
import { heldWordsOn } from '#lib/service-words.js';
import { TRAINING_JOBS, type TrainingJob } from '#lib/admin-info.js';
import type { Glance } from '#lib/people-glance.js';
import { jobsOf, jobWords } from '#lib/team.js';
import { signedOff } from '#lib/training-paths.js';
import { jobTeam } from '#lib/rota-teams.js';
import { listPeople, listTraining, sundaysFor } from './db.js';
import { passedCourses } from './courses.js';
import { livePaths, progressFor, trainingRow } from './training-paths.js';
import { findPerson, jobPaths } from './people-profile.js';
import { sharingIsLocked, minorsNow } from './minors.js';
import { minorKey } from '#lib/minors.js';

/** How many Sundays ahead the panel lists. */
export const GLANCE_SUNDAYS = 4;

export async function leaderGlance(
	db: D1Database,
	name: string,
	today: string,
	opts: { minors: boolean }
): Promise<Glance | null> {
	const person = findPerson(await listPeople(db), name);
	if (!person) return null;
	const rota = person.rota;
	const [training, paths, marks, passed, upcoming, locked, minors] = await Promise.all([
		listTraining(db),
		livePaths(db),
		progressFor(db, rota),
		passedCourses(db, rota),
		sundaysFor(db, rota, today, GLANCE_SUNDAYS),
		sharingIsLocked(db, rota, today),
		opts.minors ? minorsNow(db, today) : Promise.resolve(null)
	]);
	const row = trainingRow(training, person);
	const levels = Object.fromEntries(TRAINING_JOBS.map((j) => [j, row?.[j] ?? ''])) as Record<
		TrainingJob,
		string
	>;
	const email = person.email?.trim() || '';
	return {
		rota,
		status: person.status,
		email: email && !locked ? email : null,
		emailHeld: !!email && locked,
		note: row?.note ?? '',
		jobs: jobPaths(paths, marks, levels, passed).map((p) => {
			const next = p.steps.find((s) => s.id === p.nextId) ?? null;
			return {
				job: p.job,
				label: p.label,
				tone: p.tone,
				level: p.level,
				done: p.done,
				total: p.total,
				next: next ? { title: next.title, leader: signedOff(next.kind) } : null,
				av: jobTeam(p.job) === 'av'
			};
		}),
		sundays: upcoming.map((u) => ({
			id: u.service.id,
			date: u.service.date,
			special: u.service.special,
			jobs: heldWordsOn(jobsOf(u.service, rota), u.service),
			standby: u.standby,
			learning: u.learning,
			away: u.away
		})),
		...(minors ? { under18: minors.has(minorKey(rota)) } : {})
	};
}
