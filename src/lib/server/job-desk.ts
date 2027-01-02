// One job and who can do it, for the job's panel on People (GET /my/team/job; the shape is in
// src/lib/job-desk.ts). Reads only: its saves post to the actions Rota setup and the training
// board always had (`?/job`, `?/marks`, `?/training`, `?/creativeMark`), which check again. For a
// leader of the job's own team only (`marksTeams`); null for anyone else and for a job that is not
// in use, so a refusal never says which.
import { can } from '#lib/capabilities.js';
import { catalog, onSundayRota } from '#lib/catalog.js';
import type { JobDesk } from '#lib/job-desk.js';
import { levelOf } from '#lib/person-edit.js';
import type { Person } from '#lib/rota-types.js';
import { addedTeamPeople } from './added-team-people.js';
import { upcomingByJob } from './catalog.js';
import { addedMarks, listPeople, listTraining } from './db.js';
import { marksTeams } from './person-edit.js';
import { trainingRow } from './training-paths.js';

export async function jobDesk(
	db: D1Database,
	key: string,
	roles: App.Locals['roles'],
	today: string
): Promise<JobDesk | null> {
	const job = catalog().jobs.find((j) => j.key === key && !j.retired);
	if (!job || !marksTeams(roles).includes(job.team)) return null;
	const via = job.team === 'av' || job.team === 'creative' ? job.team : 'team';
	const [people, training, members, added, coming] = await Promise.all([
		listPeople(db),
		listTraining(db),
		via === 'team' ? addedTeamPeople(db, [job.team]) : null,
		via === 'team' ? addedMarks(db) : null,
		upcomingByJob(db, today)
	]);
	const on = (p: Person, mark: string) =>
		via === 'team'
			? !!members?.[job.team]?.includes(p.full)
			: levelOf(mark) !== 'Not trained' ||
				(via === 'creative' ? !!p.creativeRota : p.status === 'On rota');
	return {
		job: {
			key: job.key,
			team: job.team,
			name: job.name,
			icon: job.icon,
			hue: job.hue,
			arriveMinutes: job.arriveMinutes,
			dayWide: job.dayWide,
			version: job.version,
			first: onSundayRota(job.key)
		},
		via,
		people: people
			.flatMap((p) => {
				const row = trainingRow(training, p);
				// The marks of the two rotas are kept on the training row: nobody without one can be set.
				if (!row && via !== 'team') return [];
				const mark = (added ? added(job.key, p.full) : row?.[job.key]) ?? '';
				return on(p, mark)
					? [
							{
								rota: p.rota,
								full: added ? p.full : (row?.name ?? p.full),
								name: p.full || p.rota,
								mark
							}
						]
					: [];
			})
			.toSorted((a, b) => a.name.localeCompare(b.name)),
		upcoming: coming[job.key] ?? 0,
		mayEdit: can(roles, 'jobs.manage', job.team)
	};
}
