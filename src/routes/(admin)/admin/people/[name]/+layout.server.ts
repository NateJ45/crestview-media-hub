// The list pane beside a person's page (ui/ListPane): everyone on the schedule with their face, what
// they can do in words (`jobLine`, a job added in the hub too), and one amber "needs you" chip when
// something waits on a leader: a learning step to sign off, or never signed in.
// Filter chips: Needs you, and who serves on the next Sunday. Nothing here is about under 18s
// (that stays behind minors.read on the person's own page). It never reads params, so hopping
// from one person to the next does not run it again. Layout guards do not cover loads: this
// checks 'rota.read' itself.
import { env } from 'cloudflare:workers';
import { catalog } from '#lib/catalog.js';
import { jobLine } from '#lib/people-list.js';
import { jobsOf } from '#lib/team.js';
import { requireCan } from '#lib/server/guards.js';
import { recentSignIns } from '#lib/server/admin-data.js';
import { addDays, addedMarks, listTraining, servicesInRange, todayIso } from '#lib/server/db.js';
import { peopleList } from '#lib/server/people-profile.js';
import { jobsHeld } from '#lib/server/profiles.js';
import { trainingRow } from '#lib/server/training-paths.js';
import type { LayoutServerLoad } from './$types';

const same = (a: string | undefined, b: string) =>
	(a ?? '').trim().toLowerCase() === b.trim().toLowerCase();

export const load: LayoutServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const today = todayIso();
	const [people, training, marks, signIns, week] = await Promise.all([
		peopleList(env.DB),
		listTraining(env.DB),
		addedMarks(env.DB),
		recentSignIns(env.DB, 500),
		servicesInRange(env.DB, today, addDays(today, 6))
	]);
	// The jobs people are scheduled for: AV's and Creative's, added ones too.
	const jobs = catalog().jobs.filter((j) => !j.retired && ['av', 'creative'].includes(j.team));
	// The next Sunday's services (both, when there are two).
	const nextDate = week[0]?.date ?? null;
	const nextServices = week.filter((s) => s.date === nextDate);

	return {
		pane: people.map((p) => {
			const signOff = p.jobs.filter((j) => j.level === 'Training' && j.waiting);
			const signedIn = signIns.some((s) => same(s.rota, p.rota));
			const serving = nextServices.some((s) => jobsOf(s, p.rota).length > 0);
			const needs = signOff.length
				? signOff.length === 1
					? `Sign off ${signOff[0].label}`
					: `${signOff.length} sign-offs`
				: !signedIn
					? 'Not signed in yet'
					: null;
			return {
				key: p.rota,
				href: `/admin/people/${encodeURIComponent(p.rota)}`,
				title: p.rota,
				face: p.rota,
				meta: jobLine(jobsHeld(jobs, trainingRow(training, p), marks, p.full)) || 'No jobs yet',
				badge: needs
					? ({ label: needs, tone: signOff.length ? 'warn' : 'neutral' } as const)
					: undefined,
				tags: [signOff.length || !signedIn ? 'needs' : '', serving ? 'sunday' : ''].filter(Boolean)
			};
		})
	};
};
