// What each job is, in plain words, for somebody who does not know the hub's names yet: the first
// volunteer who tried the hub looked for "the slides" and had never heard of ProPresenter. The facts
// are the church's own, from "Meet the jobs" (#lib/content/jobs.ts).
import type { TrainingJob } from './admin-info.js';

const JOB_PLAIN: Record<TrainingJob, string> = {
	camera: 'What people at home see',
	sound: 'What everyone hears',
	pro: 'The words and slides on the screens',
	stream: 'The service, live for people at home',
	photo: 'Pictures of Sundays and events',
	video: 'Short clips of Sundays and events'
};

/** The line under a job's name; '' for a job that has none. */
export const plainJob = (job: string): string => JOB_PLAIN[job as TrainingJob] ?? '';

/** The same words inside a sentence: "You are on Sound (what everyone hears)". */
export const inPlain = (job: string): string => {
	const words = plainJob(job);
	return words && ` (${words[0].toLowerCase()}${words.slice(1)})`;
};
