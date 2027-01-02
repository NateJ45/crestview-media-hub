// The People page's list: who is in it, in what order, and how a name is matched and written out.
// Apart from profiles.ts on purpose: every page loads that one (each avatar needs it), and only the
// People page, its add sheets and the server need these. Pure, no bindings.
import type { DirectoryJob, DirectoryPerson } from '#lib/profiles.js';
import { hasJobList } from '#lib/team-reach.js';
import { TEAM_LABELS, type TeamId } from '#lib/teams.js';

/** One list, nobody twice, by name. With a team picked, that team's leads come first. */
export function sortPeople(
	people: readonly DirectoryPerson[],
	team: TeamId | null = null
): DirectoryPerson[] {
	const rank = (p: DirectoryPerson) => (team && p.leads.includes(team) ? 0 : 1);
	return [...people].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'en-US'));
}

/** What somebody can do, in one line: "Sound, Stream · learning Lights". '' with no jobs. */
export function jobLine(jobs: readonly Pick<DirectoryJob, 'label' | 'level'>[]): string {
	const at = (level: DirectoryJob['level']) =>
		jobs.flatMap((j) => (j.level === level ? [j.label] : [])).join(', ');
	const learning = at('training');
	const line = [at('trained'), learning && `learning ${learning}`].filter(Boolean).join(' · ');
	return line.charAt(0).toUpperCase() + line.slice(1);
}

/** Nobody has said what they can do, on a team whose jobs are on this page. The band keeps its own
 *  parts and Youth has none, so there an empty list says nothing about the person. */
export const needsJobs = (p: Pick<DirectoryPerson, 'jobs' | 'teams'>): boolean =>
	!p.jobs.length && p.teams.some((t) => t !== 'worship' && hasJobList(t));

/** "Worship leader", for each of these teams. Youth's leaders are never named: it could hint at age. */
export const leaderTags = (teams: readonly TeamId[]): string[] =>
	teams.flatMap((t) => (t === 'youth' ? [] : [`${TEAM_LABELS[t] ?? t} leader`]));

/** The People page's "Status" filter: what a person's jobs already say on the page. */
export const PEOPLE_STATUS = {
	trained: 'Trained',
	training: 'Learning',
	none: 'No jobs yet',
	/** Only for somebody who reads the whole list (`DirectoryPerson.off`). */
	off: 'Not on the schedule'
} as const;
export type PeopleStatus = keyof typeof PEOPLE_STATUS;

/** With a job picked the status is about that job ("in training on Sound"), else about any job. */
const hasStatus = (p: DirectoryPerson, status: PeopleStatus, job: string) =>
	status === 'off'
		? !!p.off
		: status === 'none'
			? needsJobs(p)
			: p.jobs.some((j) => j.level === status && (!job || j.job === job));

/** The directory's one filter: a team (null = everyone) and a name. Somebody who is not on the schedule
 *  (`off`) is in no plain list: typing their name finds them, or picking that status. */
export function filterPeople(
	people: readonly DirectoryPerson[],
	team: TeamId | null,
	query: string,
	job = '',
	status: PeopleStatus | '' = ''
): DirectoryPerson[] {
	const q = query.trim().toLowerCase();
	return people.filter(
		(p) =>
			(!p.off || !!q || status === 'off') &&
			(!team || p.teams.includes(team)) &&
			(!job || p.jobs.some((j) => j.job === job)) &&
			(!status || hasStatus(p, status, job)) &&
			(!q || p.name.toLowerCase().includes(q) || p.rota.toLowerCase().includes(q))
	);
}

/** A name as lowercase words, punctuation dropped ("Mary-Ann O'Neil" gives mary ann oneil). */
export const nameWords = (name: string) =>
	name
		.toLowerCase()
		.replace(/['’.]/g, '')
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);

/** Does a name fit what is typed so far? Each typed word starts one of theirs, in order; a last name
 *  shown as an initial ("Sam E.") fits the whole word it stands for. */
export function fitsName(name: string, typed: string): boolean {
	const words = nameWords(typed).filter(Boolean);
	const theirs = nameWords(name).filter(Boolean);
	return (
		words.length > 0 &&
		words.every((w, n) => {
			const t = theirs[n] ?? '';
			return !!t && (t.startsWith(w) || (n > 0 && t.length === 1 && w.startsWith(t)));
		})
	);
}

/**
 * The name the team sees: what they go by (display name or rota name) plus the Roster surname
 * (the last word of the full name), unless that name already has it. "Jess" + "Jessica Sams"
 * gives "Jess Sams". The letters that tell two people apart on the schedule give way to the name
 * they stand for ("Robin T" is "Robin Test"). No full name, or a one-word one, leaves it as it is.
 */
export function withSurname(name: string, full: string): string {
	const words = full.trim().split(/\s+/).filter(Boolean);
	if (words.length < 2) return name;
	const surname = words[words.length - 1];
	const last = nameWords(surname).join('');
	const own = nameWords(name);
	if (!last || own.includes(last)) return name;
	const short = own.length > 1 && last.startsWith(own[own.length - 1]);
	return `${short ? name.trim().replace(/\s+\S+$/, '') : name} ${surname}`;
}

export const byDirectoryOrder = (a: DirectoryPerson, b: DirectoryPerson) =>
	Number(b.coordinator) - Number(a.coordinator) || a.name.localeCompare(b.name, 'en-US');
