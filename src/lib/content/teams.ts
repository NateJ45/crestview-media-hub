// The three teams the public site recruits for, as equals (Nathan, 2026-12-09): the AV Team, the
// Creative team and Worship. One list for the Try form's team step, the home page's Teams block
// and the Try dialog, so a team's name, page, colour and jobs are said once. Colours are the
// tokens in src/app.css (`--sound` for AV, `--video` for Creative, `--worship`), always beside a
// word (DESIGN.md "Colour"). Band and choir choices are always on: never behind `bandRota`.
import type { IconName } from '#lib/cue-grid.js';
import { BAND_JOBS, type BandJob } from '#lib/band-jobs.js';
import type { JobKey } from './hub';

export const PUBLIC_TEAMS = ['av', 'creative', 'worship'] as const;
export type PublicTeam = (typeof PUBLIC_TEAMS)[number];
/** What a Try form offers: one team's jobs first, or all three behind a team step. */
export type FormTeam = PublicTeam | 'all';
export const FORM_TEAMS = ['all', ...PUBLIC_TEAMS] as const;

export type TeamInfo = {
	id: PublicTeam;
	name: string;
	/** One short line: what the team does. */
	line: string;
	/** The same in a few words, where a row has to fit a phone (the home hero). */
	short: string;
	icon: IconName;
	/** The team's public page. */
	path: string;
	/** The colour token (no `var()`), drawn beside the name. */
	tone: string;
	jobs: readonly (JobKey | BandJob)[];
};

export const TEAM_INFO: Record<PublicTeam, TeamInfo> = {
	av: {
		id: 'av',
		name: 'AV Team',
		line: 'Sound, slides, the live stream and the cameras',
		short: 'Sound, slides, stream, camera',
		icon: 'jobs',
		path: '/av',
		tone: 'sound',
		jobs: ['sound', 'pp', 'stream', 'cam']
	},
	creative: {
		id: 'creative',
		name: 'Creative team',
		line: 'Photos and short films of church life',
		short: 'Photos and short films',
		icon: 'camera',
		path: '/creative',
		tone: 'video',
		jobs: ['photo', 'video']
	},
	worship: {
		id: 'worship',
		name: 'Worship',
		line: 'Sing or play in the band, or join the choir',
		short: 'The band and the choir',
		icon: 'music',
		path: '/worship',
		tone: 'worship',
		jobs: BAND_JOBS
	}
};

export const isFormTeam = (v: unknown): v is FormTeam =>
	typeof v === 'string' && (FORM_TEAMS as readonly string[]).includes(v);

/** The team a job belongs to ('any' and unknown keys have none). */
export function teamOfJob(job: string): PublicTeam | null {
	for (const t of PUBLIC_TEAMS)
		if ((TEAM_INFO[t].jobs as readonly string[]).includes(job)) return t;
	return null;
}

/** The team a public page recruits for, from its path; home, /try and the rest are 'all'. */
export function teamOfPath(path: string): FormTeam {
	const p = path.replace(/^\/preview\//, '/').replace(/\/$/, '');
	for (const t of PUBLIC_TEAMS) if (TEAM_INFO[t].path === p) return t;
	return 'all';
}
