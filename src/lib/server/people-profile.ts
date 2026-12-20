// One person's page for coordinators (/admin/people/<rota name>): jobs, learning paths,
// wishes from the Roster, upcoming Sundays, recent swaps and can't-make-its, last sign-in
// and how often they say "I'll be there". Reads the mirror and app tables only.
import { heldWordsOn } from '#lib/service-words.js';
import { TRAINING_JOBS, TRAINING_INFO, type TrainingJob } from '#lib/admin-info.js';
import type { Person } from '#lib/rota-types.js';
import { jobsOf, jobWords } from '#lib/team.js';
import { courseMarks, pathProgress, signedOff, type PathStep } from '#lib/training-paths.js';
import { cellFor } from '#lib/courses-grid.js';
import { attempts, lessonMarks, liveCourses, passedCourses, progressByCourse } from './courses.js';
import { addDays, listPeople, listTraining, servicesInRange, sundaysFor } from './db.js';
import { confirmationsFor, isConfirmed, swapEntries } from './confirmations.js';
import { recentSignIns } from './admin-data.js';
import { livePaths, progressFor, trainingRow, type ProgressRow } from './training-paths.js';

/** Weeks looked back for the confirm rate. */
export const CONFIRM_WEEKS = 12;

const same = (a: string | undefined, b: string) =>
	(a ?? '').trim().toLowerCase() === b.trim().toLowerCase();

/** The Roster row for a name from the URL (any case), or null. */
export function findPerson(people: Person[], name: string): Person | null {
	return people.find((p) => same(p.rota, name)) ?? null;
}

export interface JobPath {
	job: TrainingJob;
	label: string;
	tone: string;
	/** What the Training tab says now. */
	level: string;
	title: string;
	steps: (PathStep & { mark: ProgressRow | null })[];
	done: number;
	total: number;
	/** First step not done yet. */
	nextId: string | null;
}

/** Each job's live path with this person's marks on it. */
export function jobPaths(
	paths: Awaited<ReturnType<typeof livePaths>>,
	marks: ProgressRow[],
	levels: Partial<Record<TrainingJob, string>>,
	/** Courses this person has passed: `course` steps count as done. */
	passed: ReadonlySet<string> = new Set()
): JobPath[] {
	return paths.map((p) => {
		const person = marks[0]?.person ?? '';
		const auto: ProgressRow[] = courseMarks(p.steps, passed).map((m) => ({
			...m,
			id: `course:${m.stepId}`,
			person,
			job: p.job,
			kind: 'course',
			note: '',
			sheet: null
		}));
		const mine = [...marks.filter((m) => m.job === p.job), ...auto];
		const prog = pathProgress(p.steps, mine);
		return {
			job: p.job,
			label: TRAINING_INFO[p.job].job,
			tone: TRAINING_INFO[p.job].tone,
			level: levels[p.job] ?? '',
			title: p.title,
			steps: p.steps.map((s) => ({ ...s, mark: mine.find((m) => m.stepId === s.id) ?? null })),
			done: prog.done,
			total: prog.total,
			nextId: prog.next?.id ?? null
		};
	});
}

export async function profileData(db: D1Database, name: string, today: string) {
	const people = await listPeople(db);
	const person = findPerson(people, name);
	if (!person) return null;
	const rota = person.rota;
	const [courseList, cMarks, cTries] = await Promise.all([
		liveCourses(db),
		lessonMarks(db, rota),
		attempts(db, rota)
	]);
	const cProgress = progressByCourse(courseList, cMarks, cTries, rota);
	const [training, paths, marks, upcoming, past, swaps, signIns] = await Promise.all([
		listTraining(db),
		livePaths(db),
		progressFor(db, rota),
		sundaysFor(db, rota, today, 8),
		servicesInRange(db, addDays(today, -CONFIRM_WEEKS * 7), addDays(today, -1)),
		swapEntries(db, 200),
		recentSignIns(db, 500)
	]);
	const row = trainingRow(training, person);
	const levels = Object.fromEntries(TRAINING_JOBS.map((j) => [j, row?.[j] ?? ''])) as Record<
		TrainingJob,
		string
	>;

	// Confirm rate: of the past rows they had a job on, how many they said yes to.
	const held = past.filter((s) => jobsOf(s, rota).length > 0);
	const confs = await confirmationsFor(
		db,
		held.map((s) => s.id)
	);
	const yes = held.filter((s) =>
		isConfirmed(
			s,
			rota,
			confs.find((c) => c.serviceId === s.id && same(c.person, rota))
		)
	).length;

	return {
		person: {
			rota,
			full: person.full,
			status: person.status,
			email: person.email,
			colour: person.colour,
			services: person.services,
			maxPerMonth: person.maxPerMonth,
			best: person.best,
			prefs: person.prefs,
			until: person.until
		},
		// Each live course with where this person is, in words (the Courses card).
		courses: courseList.map((c) => ({
			slug: c.slug,
			title: c.title,
			...cellFor(cProgress[c.slug])
		})),
		trainingName: row?.name ?? null,
		trainingNote: row?.note ?? '',
		paths: jobPaths(paths, marks, levels, await passedCourses(db, rota)),
		upcoming: upcoming.map((u) => ({
			id: u.service.id,
			date: u.service.date,
			special: u.service.special,
			note: u.service.special ? u.service.note : '',
			jobs: heldWordsOn(jobsOf(u.service, rota), u.service),
			standby: u.standby,
			learning: u.learning,
			away: u.away
		})),
		swaps: swaps.filter((s) => same(s.name, rota)).slice(0, 8),
		lastSignIn: signIns.find((s) => same(s.rota, rota))?.lastSeen ?? null,
		confirm: { yes, of: held.length, weeks: CONFIRM_WEEKS },
		// Past Sundays to pick from when signing off a step (newest first), plus the upcoming.
		sundays: [...new Set([...past.map((s) => s.date), today])].sort().reverse().slice(0, 10)
	};
}

export type Profile = NonNullable<Awaited<ReturnType<typeof profileData>>>;

const counts = (steps: PathStep[], marks: ProgressRow[]) => {
	const { done, total, next } = pathProgress(steps, marks);
	// The next step is one a coordinator signs off (a Sunday beside someone): it waits on us.
	return { done, total, waiting: !!next && signedOff(next.kind) };
};

/** Everyone on the rota with a one-line learning summary, for /admin/people. */
/** `all` keeps people who are not on the rota (the People list shows the whole Roster). */
export async function peopleList(db: D1Database, opts: { all?: boolean } = {}) {
	const [people, training, paths, marks] = await Promise.all([
		listPeople(db),
		listTraining(db),
		livePaths(db),
		progressFor(db)
	]);
	return people
		.filter((p) => opts.all || p.status === 'On rota')
		.sort((a, b) => a.rota.localeCompare(b.rota))
		.map((p) => {
			const row = trainingRow(training, p);
			const mine = marks.filter((m) => m.person === p.rota);
			return {
				rota: p.rota,
				colour: p.colour,
				jobs: TRAINING_JOBS.map((j) => ({
					job: j,
					label: TRAINING_INFO[j].job,
					tone: TRAINING_INFO[j].tone,
					level: row?.[j] ?? '',
					...counts(
						paths.find((x) => x.job === j)?.steps ?? [],
						mine.filter((m) => m.job === j)
					)
				}))
			};
		});
}
