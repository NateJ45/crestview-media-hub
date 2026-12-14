// The "Get ready for Sunday" steps on My Sundays, as plain data so they can be tested.
import { serviceName, jobName } from './catalog.js';
import { jobWords, withAmPm } from './team.js';

export type ReadyKey = 'rota' | 'time' | 'confirm' | 'calendar' | 'checklist';

export interface ReadyStep {
	key: ReadyKey;
	title: string;
	sub: string;
	done: boolean;
}

interface Job {
	role: string;
	service: string;
	time: string | null;
	arrive: string | null;
}

/**
 * The five steps for the next Sunday. `calDone` is remembered on the phone itself;
 * `confirmed` is the volunteer's own "I'll be there" (stored in D1).
 */
export function readySteps(
	next: { jobs: Job[] },
	ready: { checklistSteps: number; checklistDone: number } | null,
	calDone: boolean,
	confirmed = false
): ReadyStep[] {
	const total = ready?.checklistSteps ?? 0;
	const ticked = ready?.checklistDone ?? 0;
	const roles = [...new Set(next.jobs.map((j) => jobName(j.role)))].join(' and ');
	const times = next.jobs
		.map(
			(j) =>
				`${serviceName(j.service)}${j.time ? ` ${withAmPm(j.time)}` : ''}${j.arrive ? `, arrive ${j.arrive}` : ''}`
		)
		.join('; ');
	return [
		{ key: 'rota', title: "You're on the rota", sub: jobWords(next.jobs), done: true },
		{ key: 'time', title: 'Know your time', sub: times, done: true },
		{
			key: 'confirm',
			title: "Say you'll be there",
			sub: confirmed ? "You've said you'll be there" : 'One tap, so the leaders know',
			done: confirmed
		},
		{
			key: 'calendar',
			title: 'Add it to your calendar',
			sub: 'So your phone reminds you',
			done: calDone
		},
		{
			key: 'checklist',
			title: 'Look over your checklist',
			sub: total ? `${ticked} of ${total} steps for ${roles}` : `No checklist for ${roles} yet`,
			done: total > 0 && ticked >= total
		}
	];
}
