// What THIS viewer may change about one person, for the panel on People (GET /my/team/leader; the
// shape and its words are in src/lib/person-edit.ts). Reads only. Every save posts to an action that
// already existed and checks its own capability again:
//   AV jobs            `rota.edit`              /my/learn/team?/training
//   Photo and Video    `rota.edit` (creative)   /my/team/people?/creativeMark
//   a hub-added team   `jobs.manage` (its own)  /admin/setup?/marks, its own people only
//   the Roster row     `roster.edit`            /my/team/people?/rosterPerson
//   Creative rota      `roster.edit` (creative) /my/team/people?/creativeRota
//   teams and leading  `roles.manage`           /admin/people/roles?/set
// A part the viewer could not save is left out of the answer, never sent and hidden. Whoever does
// not read the whole list (`rota.read`) is answered about their own people only: null for anybody
// else, as for a name nobody has.
import { can, mayLead } from '#lib/capabilities.js';
import { catalog, onSundayRota, type Job } from '#lib/catalog.js';
import { levelOf, type EditTeam, type PersonEdit } from '#lib/person-edit.js';
import { isCreativeSlot, type Person } from '#lib/rota-types.js';
import { onTeamRota } from '#lib/rota-teams.js';
import { addedJobTeams } from '#lib/team-reach.js';
import { activeTeamIds, TEAM_LABELS, type TeamId } from '#lib/teams.js';
import { addedTeamPeople } from './added-team-people.js';
import { addedMarks, getMeta, listPeople, listTraining } from './db.js';
import { futureJobs } from './leaving.js';
import { findPerson } from './people-profile.js';
import { sharingIsLocked } from './minors.js';
import { trainingRow } from './training-paths.js';
import type { AccessRow } from './access-screen.js';

type Roles = Readonly<App.Locals['roles']>;

/** The teams added in the hub whose jobs this person keeps. */
const ownTeams = (roles: Roles): TeamId[] =>
	addedJobTeams().filter((t) => can(roles, 'jobs.manage', t));

/** The teams whose jobs this viewer may mark people for. Empty for a volunteer and the pastor. */
export const marksTeams = (roles: Roles): TeamId[] => [
	...(can(roles, 'rota.edit') ? ['av'] : []),
	...(can(roles, 'rota.edit', 'creative') ? ['creative'] : []),
	...ownTeams(roles)
];

/** Whoever may ask GET /my/team/leader at all: a People reader, or a leader of one of those teams. */
export const maySeePanel = (roles: Roles): boolean =>
	can(roles, 'rota.read') || marksTeams(roles).length > 0;

export async function personEdit(
	db: D1Database,
	name: string,
	roles: Roles,
	today: string,
	/** Their row on Roles and teams, read only for `roles.manage` (roles-route.ts `accessRowOf`). */
	accessOf: (person: Person) => Promise<{ row: AccessRow; youthOn: boolean } | null>
): Promise<PersonEdit | null> {
	const person = findPerson(await listPeople(db), name);
	if (!person) return null;
	const marks = marksTeams(roles);
	const marksAv = marks.includes('av');
	const marksCreative = marks.includes('creative');
	const own = ownTeams(roles);
	const readsAll = can(roles, 'rota.read');
	const editsRoster = can(roles, 'roster.edit');
	const [training, members, added, meta, future, locked, access] = await Promise.all([
		marksAv || marksCreative || own.length ? listTraining(db) : [],
		addedTeamPeople(db, marksCreative && !readsAll ? ['creative', ...own] : own),
		own.length ? addedMarks(db) : () => '',
		editsRoster ? getMeta(db) : null,
		editsRoster ? futureJobs(db, today) : null,
		editsRoster ? sharingIsLocked(db, person.rota, today) : true,
		can(roles, 'roles.manage') ? accessOf(person) : null
	]);
	const row = trainingRow(training, person);
	const jobs = catalog().jobs.filter((j) => !j.retired);
	// Theirs: on a team they lead. For Creative also whoever is on the AV or Creative schedule, whom
	// they pick from, or already does Photo or Video.
	const theirs =
		readsAll ||
		Object.values(members).some((m) => m.includes(person.full)) ||
		(marksCreative &&
			(onTeamRota(person, 'av') ||
				onTeamRota(person, 'creative') ||
				jobs.some((j) => j.team === 'creative' && levelOf(row?.[j.key]) !== 'Not trained')));
	if (!theirs) return null;
	const team = (id: TeamId, via: 'av' | 'creative' | 'team', list: Job[]): EditTeam[] =>
		list.length
			? [
					{
						team: id,
						label: TEAM_LABELS[id],
						jobs: list.map((j) => ({
							job: j.key,
							label: j.name,
							icon: j.icon,
							hue: j.hue,
							mark: via === 'team' ? added(j.key, person.full) : (row?.[j.key] ?? ''),
							under: via === 'team' ? person.full : (row?.name ?? person.full),
							via,
							upOnly: via === 'creative'
						}))
					}
				]
			: [];
	const creativeLead = mayLead(roles, 'creative');
	return {
		teams: [
			// Anybody on the list: the first mark makes their training row (av-rota.ts `setTrainingHub`).
			...(marksAv && (row || person.full.trim())
				? team(
						'av',
						'av',
						jobs.filter((j) => j.team === 'av')
					)
				: []),
			...(marksCreative && row
				? team(
						'creative',
						'creative',
						jobs.filter((j) => j.team === 'creative')
					)
				: []),
			...own
				.filter((t) => members[t]?.includes(person.full))
				.flatMap((t) =>
					team(
						t,
						'team',
						jobs.filter((j) => j.team === t && !onSundayRota(j.key))
					)
				)
		],
		creative: can(roles, 'roster.edit', 'creative') ? !!person.creativeRota : null,
		roster: editsRoster
			? {
					status: person.status,
					until: person.until ?? '',
					email: person.email && locked ? null : person.email,
					services: person.services,
					maxPerMonth: String(person.maxPerMonth ?? ''),
					getsRota: person.getsRota === undefined ? '' : person.getsRota ? 'Yes' : 'No'
				}
			: null,
		choices: {
			services: meta?.choices?.services ?? ['Both'],
			maxPerMonth: meta?.choices?.maxPerMonth ?? ['1', '2', '3', '4', '5']
		},
		holds: (future?.[person.rota.trim().toLowerCase()] ?? []).map((j) => ({
			key: `${j.id}:${j.slot}`,
			date: j.date,
			job: j.job,
			mine: creativeLead || !isCreativeSlot(j.slot)
		})),
		access: access
			? {
					key: access.row.key,
					admin: access.row.admin,
					teams: activeTeamIds()
						.filter((t) => access.youthOn || t !== 'youth')
						.map((t) => ({ team: t, place: access.row.teams[t] }))
				}
			: null
	};
}
