// Insights (/my/insights, docs/REFERENCE.md "Insights"). One read for the whole page: every
// query starts together (`Promise.all`), none runs per item. The rules live in #lib/insights.ts.
//
// "you" is the signed-in person's own numbers (`rota` for the rota, `person` = personKey for the
// Academy tables). "team" is counts only: this module never puts a name in it, and the spec
// checks that no Roster name reaches it. An under-18 viewer gets no other person's name at all.
import { TRAINING_JOBS } from '#lib/admin-info.js';
import { coverageCells, type CoverageCell } from '#lib/chart-data.js';
import { anniversary, yearsOnTeam } from '#lib/milestones.js';
import { myYear, type MyYear } from '#lib/my-year.js';
import { currentTraining } from '#lib/rota-health.js';
import {
	aheadOf,
	besideYou,
	servedDates,
	servicesServed,
	teamYear,
	type AheadShare,
	type ServiceSplit,
	type TeamYear
} from '#lib/insights.js';
import { ADMIN_WEEKS, onRota, trainStats, weekStats } from './admin-data.js';
import { addDays, listPeople, listTraining, servicesInRange } from './db.js';
import { passedCourses } from './courses.js';
import { isMinorNow } from './minors.js';
import { jobPaths } from './people-profile.js';
import { livePaths, progressFor, trainingRow } from './training-paths.js';

export interface MyInsights {
	year: MyYear;
	services: ServiceSplit[];
	ahead: AheadShare;
	/** Own path per job: only the jobs begun or on the Training tab. */
	paths: { job: string; label: string; tone: string; done: number; total: number; level: string }[];
	learning: { guides: number; lessons: number; courses: number };
	milestones: {
		/** Every past service day served, all years. */
		total: number;
		first: string | null;
		years: number;
		/** The next anniversary of the first Sunday (a date, never a countdown). */
		nextAnniversary: string | null;
		/** The day the 100th was served, once it has been. */
		hundredth: string | null;
	};
	/** First names, alphabetical; always empty for someone under 18. */
	beside: string[];
}

export interface TeamInsights {
	year: TeamYear;
	/** People on the rota now. */
	size: number;
	/** The next eight weeks: jobs filled of jobs needed, per service day. */
	coverage: CoverageCell[];
	/** Per job, how many current people are trained and how many are learning. */
	trained: { job: string; tone: string; trained: number; learning: number }[];
	shootsDone: number;
	faultsFixed: number;
	coursesPassed: number;
	guidesPublished: number;
}

export interface Insights {
	today: string;
	you: MyInsights | null;
	team: TeamInsights;
}

/** Only served and ahead days leave the server: never an away day, not even your own. */
const servingOnly = (y: MyYear): MyYear => ({
	...y,
	days: y.days.filter((d) => d.state === 'served' || d.state === 'ahead'),
	over: []
});

const n = (r: { n: number | null } | null) => Number(r?.n ?? 0);

export async function loadInsights(
	db: D1Database,
	viewer: { rota: string | null; person: string },
	today: string
): Promise<Insights> {
	const y = today.slice(0, 4);
	const from = `${y}-01-01`;
	const next = `${Number(y) + 1}-01-01`;
	const rota = viewer.rota?.trim() ?? '';
	const count = (sql: string, ...bind: unknown[]) =>
		db
			.prepare(sql)
			.bind(...bind)
			.first<{ n: number | null }>()
			.then(n);
	const [
		all,
		people,
		training,
		shootsDone,
		faultsFixed,
		coursesPassed,
		guidesPublished,
		reads,
		confirmations,
		paths,
		marks,
		passed,
		minor
	] = await Promise.all([
		servicesInRange(db, '0000-01-01', '9999-12-31'),
		listPeople(db),
		listTraining(db),
		count(
			`SELECT COUNT(*) AS n FROM shoots WHERE status = 'done' AND date >= ? AND date < ?`,
			from,
			next
		),
		count(
			`SELECT COUNT(*) AS n FROM faults WHERE state = 'fixed' AND updated_at >= ? AND updated_at < ?`,
			from,
			next
		),
		count(
			`SELECT COUNT(*) AS n FROM (SELECT DISTINCT person, course FROM course_attempts
			 WHERE passed = 1 AND at >= ? AND at < ?)`,
			from,
			next
		),
		count(
			`SELECT COUNT(*) AS n FROM wiki_pages
			 WHERE archived_at IS NULL AND unpublished = 0 AND area <> 'course'`
		),
		viewer.person
			? db
					.prepare(
						`SELECT SUM(CASE WHEN p.area = 'course' THEN 0 ELSE 1 END) AS guides,
						        SUM(CASE WHEN p.area = 'course' THEN 1 ELSE 0 END) AS lessons
						 FROM reading_progress r JOIN wiki_pages p ON p.id = r.page_id
						 WHERE r.person = ? AND r.read_at IS NOT NULL`
					)
					.bind(viewer.person)
					.first<{ guides: number | null; lessons: number | null }>()
			: null,
		rota
			? db
					.prepare(`SELECT service_id, at FROM confirmations WHERE person = ?`)
					.bind(rota)
					.all<{ service_id: string; at: string }>()
					.then((r) => r.results)
			: [],
		rota ? livePaths(db) : [],
		rota ? progressFor(db, rota) : [],
		viewer.person ? passedCourses(db, viewer.person) : new Set<string>(),
		rota ? isMinorNow(db, rota, today) : false
	]);

	const soon = all.filter((s) => s.date >= today && s.date <= addDays(today, ADMIN_WEEKS * 7 - 1));
	const current = currentTraining(training, people, today);
	const team: TeamInsights = {
		year: teamYear(all, today),
		size: onRota(people).length,
		coverage: coverageCells(weekStats(soon), ADMIN_WEEKS),
		trained: trainStats(current, TRAINING_JOBS)
			.filter((t) => t.trained + t.learning > 0)
			.map((t) => ({ job: t.job, tone: t.tone, trained: t.trained, learning: t.learning })),
		shootsDone,
		faultsFixed,
		coursesPassed,
		guidesPublished
	};
	if (!rota) return { today, you: null, team };

	const me = people.find((p) => p.rota === rota);
	const row = me ? trainingRow(training, me) : undefined;
	const levels = Object.fromEntries(TRAINING_JOBS.map((j) => [j, row?.[j] ?? '']));
	const served = servedDates(all, rota, today);
	const years = served[0] ? yearsOnTeam(served[0], today) : 0;
	return {
		today,
		team,
		you: {
			year: servingOnly(myYear(all, rota, today, me?.maxPerMonth)),
			services: servicesServed(all, rota, today),
			ahead: aheadOf(all, rota, today, confirmations),
			paths: jobPaths(paths, marks, levels, passed)
				.filter((p) => p.total > 0 && (p.done > 0 || p.level !== ''))
				.map((p) => ({
					job: p.job,
					label: p.label,
					tone: p.tone,
					done: p.done,
					total: p.total,
					level: p.level
				})),
			learning: {
				guides: Number(reads?.guides ?? 0),
				lessons: Number(reads?.lessons ?? 0),
				courses: passed.size
			},
			milestones: {
				total: served.length,
				first: served[0] ?? null,
				years,
				nextAnniversary: served[0] ? anniversary(served[0], years + 1) : null,
				hundredth: served[99] ?? null
			},
			beside: minor ? [] : besideYou(all, rota, today)
		}
	};
}
