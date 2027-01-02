// One job, and who can do it: what its panel on People draws (profile/JobPanel.svelte). Built by
// src/lib/server/job-desk.ts for a leader of the job's own team.
import type { JobHue, JobIconName } from '#lib/catalog.js';
import type { EditJob } from '#lib/person-edit.js';
import type { TeamId } from '#lib/teams.js';

export interface JobDesk {
	job: {
		key: string;
		team: TeamId;
		name: string;
		icon: JobIconName;
		hue: JobHue;
		arriveMinutes: number;
		dayWide: boolean;
		version: number;
		/** One of the six first jobs: its whole-day rule stays as it is. */
		first: boolean;
	};
	via: EditJob['via'];
	/** Everyone who could be marked for it, with their mark as it is stored. */
	people: { rota: string; full: string; name: string; mark: string }[];
	/** Dates after today with someone on it. */
	upcoming: number;
	/** May this viewer rename, change or stop using it (`jobs.manage` for its team)? */
	mayEdit: boolean;
}
