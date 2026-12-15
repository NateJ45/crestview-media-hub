// "Sign someone off" on the leaders' Today page (DESIGN.md "Leaders on a phone", 2026-12-06):
// who a leader is most likely to sign off, so the way in is one tap from /admin and the person
// is the second. Finding only: the sign-off itself stays on the person's page (`signOff`,
// `setTraining`, up only, with `expected`). Pure, so it is tested without a database.

import { jobInUse } from '#lib/catalog.js';

/** One job of one person, as `peopleList` gives it. */
export interface PickJob {
	job: string;
	label: string;
	level: string;
	done: number;
	total: number;
	/** Their next step is one a leader signs off. */
	waiting: boolean;
}

export interface SignOffPick {
	person: string;
	job: string;
	label: string;
	done: number;
	total: number;
	/** They have started the path and the next step is a leader's: the same rule as the queue row. */
	ready: boolean;
	href: string;
}

const trained = (level: string) => level.trim().toLowerCase() === 'trained';
const learning = (level: string) => level.trim().toLowerCase() === 'training';

/** Where a pick opens: the person's Learning tab with that job in view. */
export const signOffHref = (person: string, job: string) =>
	`/admin/people/${encodeURIComponent(person)}?tab=learning&job=${encodeURIComponent(job)}`;

/**
 * People with a job they are learning (the Training tab says Training) or whose next step on a
 * path they have started is a leader's sign-off. Ready first, then by name; a Trained job is
 * never listed (nothing is left to sign off), and neither is a stopped job.
 */
export function signOffPicks(people: { rota: string; jobs: PickJob[] }[]): SignOffPick[] {
	const out: SignOffPick[] = [];
	for (const p of people) {
		for (const j of p.jobs) {
			if (trained(j.level) || !jobInUse(j.job)) continue;
			const ready = j.waiting && j.done > 0;
			if (!ready && !learning(j.level)) continue;
			out.push({
				person: p.rota,
				job: j.job,
				label: j.label,
				done: j.done,
				total: j.total,
				ready,
				href: signOffHref(p.rota, j.job)
			});
		}
	}
	return out.sort(
		(a, b) =>
			Number(b.ready) - Number(a.ready) ||
			a.person.localeCompare(b.person) ||
			a.label.localeCompare(b.label)
	);
}

/** The muted line under a name: the job and how far along its path they are. */
export const pickWords = (p: Pick<SignOffPick, 'label' | 'done' | 'total'>) =>
	p.total ? `${p.label} · ${p.done} of ${p.total} steps` : p.label;
