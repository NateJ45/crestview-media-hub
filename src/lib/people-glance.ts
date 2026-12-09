// The shape of the leaders' glance at one person (src/lib/server/people-glance.ts), shared with
// the directory panel that draws it (profile/LeaderGlance.svelte). Types only.
import type { TrainingJob } from '#lib/admin-info.js';

export interface GlanceJob {
	job: TrainingJob;
	label: string;
	tone: string;
	/** What the Training tab says ('' = not yet). */
	level: string;
	done: number;
	total: number;
	/** The first step not done, and whether a leader signs it off. */
	next: { title: string; leader: boolean } | null;
	/** An AV job: the People page's sign-off is for these (Creative jobs sign off on their desk). */
	av: boolean;
}

export interface Glance {
	rota: string;
	status: string;
	/** The Roster email; null when there is none or the under-18 rule keeps it back. */
	email: string | null;
	/** True when an email exists but the under-18 rule keeps it off this panel. */
	emailHeld: boolean;
	note: string;
	jobs: GlanceJob[];
	sundays: {
		id: string;
		date: string;
		special: boolean;
		jobs: string;
		standby: boolean;
		learning: boolean;
		away: boolean;
	}[];
	/** Only for `minors.read`: undefined for everyone else, so the answer never hints. */
	under18?: boolean;
}
