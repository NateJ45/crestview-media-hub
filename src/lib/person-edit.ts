// What a leader may change about one person, from the person's own panel on People
// (profile/PersonControls.svelte). Built by src/lib/server/person-edit.ts for the viewer: a part
// they could not save is null or left out, so the panel never has to decide who may do what.
import type { JobHue, JobIconName } from '#lib/catalog.js';
import type { TeamPlace } from '#lib/server/access-screen.js';
import type { RosterField } from '#lib/roster-edit.js';
import type { TeamId } from '#lib/teams.js';

/** How far along someone is on a job, in the words the rota keeps. */
export const LEVELS = ['Not trained', 'Training', 'Trained'] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_WORDS: Record<Level, string> = {
	'Not trained': 'Not yet',
	Training: 'Learning',
	Trained: 'Trained'
};
/** A stored mark as a level: a blank cell, a dash and "Not trained" all mean not yet. */
export const levelOf = (mark: string | undefined): Level =>
	LEVELS.find((l) => l === (mark ?? '').trim()) ?? 'Not trained';

export interface EditJob {
	job: string;
	label: string;
	icon: JobIconName;
	hue: JobHue;
	/** The stored mark as it is, which the write checks nobody has changed meanwhile. */
	mark: string;
	/** The name that mark is kept under. */
	under: string;
	/** Which existing action saves it: the AV board, the Creative list, or a hub-added team's marks. */
	via: 'av' | 'creative' | 'team';
	/** Creative marks only go up here (an admin lowers one on the training board). */
	upOnly: boolean;
}

export interface EditTeam {
	team: TeamId;
	label: string;
	jobs: EditJob[];
}

export interface PersonEdit {
	/** On the training list, where AV and Creative marks are kept (made when they first go on a rota). */
	onList: boolean;
	teams: EditTeam[];
	/** On the Creative rota (Photo and Video), for a Creative leader; null for anyone else. */
	creative: boolean | null;
	/** Their Roster row, for `roster.edit`. `email` is null when the under-18 rule keeps it back. */
	roster:
		| (Record<Exclude<RosterField, 'email' | 'creativeRota'>, string> & { email: string | null })
		| null;
	choices: { services: string[]; maxPerMonth: string[] };
	/** Jobs they still hold from today on; `mine` = this leader may open it for cover. */
	holds: { key: string; date: string; job: string; mine: boolean }[];
	/** Their place on each team, for `roles.manage` (an admin). */
	access: { key: string; admin: boolean; teams: { team: TeamId; place: TeamPlace }[] } | null;
}

/** Nothing here for this viewer to change. */
export const nothingToEdit = (e: PersonEdit | null): boolean =>
	!e || (!e.teams.length && e.creative === null && !e.roster && !e.access);

/** The post that sets one person's level on one job, to the action that has always done it. */
export function levelPost(
	team: TeamId,
	j: Pick<EditJob, 'job' | 'via'>,
	who: { rota: string; full: string },
	value: string,
	expected: string
): { action: string; fields: Record<string, string> } {
	if (j.via === 'team')
		return {
			action: '/admin/setup?/marks',
			fields: { team, job: j.job, mark: JSON.stringify([who.full, expected, value]) }
		};
	return {
		action: j.via === 'av' ? '/my/learn/team?/training' : '/my/team/people?/creativeMark',
		fields: { name: j.via === 'av' ? who.full : who.rota, job: j.job, value, expected }
	};
}

/** What the note says once a level is saved. */
export const levelSaid = (who: string, job: string, level: Level): string =>
	level === 'Trained'
		? `${who} is trained on ${job}.`
		: level === 'Training'
			? `${who} is learning ${job}.`
			: `${who} is not on ${job} now.`;
