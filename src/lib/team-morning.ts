// The Sunday-morning layout of My Sundays (booth piece D, 2026-11-22): on a day you serve,
// /my leads with what you need in the booth. Pure, so it is tested without a page.
import { withAmPm, type JobTone } from './team.js';

interface Job {
	role: string;
	service: string;
	tone: JobTone;
	time: string | null;
	arrive: string | null;
	room: string;
}

/** True when `next` (your next Sunday with a job) is today, church time. */
export function servingToday(next: { date: string; jobs: Job[] } | null, today: string): boolean {
	return !!next && next.jobs.length > 0 && next.date.slice(0, 10) === today;
}

/** The earliest time you need to be there today, with am or pm ("8:45 am"), or null. */
export function arriveBy(jobs: Job[]): string | null {
	const times = jobs
		.map((j) => j.arrive ?? j.time)
		.filter((t): t is string => !!t)
		.sort((a, b) => minutes(a) - minutes(b));
	return times[0] ? withAmPm(times[0]) : null;
}

function minutes(t: string): number {
	const [h, m] = t.split(':').map(Number);
	return h * 60 + (m || 0);
}

/** The guides section for "something's wrong" (wiki slug, permanent). */
export const TROUBLESHOOTING_HREF = '/wiki/troubleshooting';

/** The two or three troubleshooting guides most asked for each job. Slugs never change. */
export const FIXES: Record<JobTone, { title: string; href: string }[]> = {
	sound: [
		{ title: 'No sound in the room', href: '/wiki/troubleshooting/no-sound-in-the-room' },
		{ title: 'One microphone is not working', href: '/wiki/troubleshooting/mic-not-working' },
		{ title: 'Squealing or feedback', href: '/wiki/troubleshooting/feedback' }
	],
	pp: [
		{
			title: 'The slides are not on the screens',
			href: '/wiki/troubleshooting/slides-not-showing'
		},
		{ title: 'A screen is black', href: '/wiki/troubleshooting/screen-is-black' }
	],
	stream: [
		{
			title: 'The stream is silent or too quiet',
			href: '/wiki/troubleshooting/stream-silent-or-quiet'
		},
		{ title: 'The stream has stopped or frozen', href: '/wiki/troubleshooting/stream-dropped' }
	],
	cam: [
		{ title: 'A camera shows no picture', href: '/wiki/troubleshooting/camera-no-picture' },
		{
			title: 'The stream picture looks wrong',
			href: '/wiki/troubleshooting/stream-picture-problems'
		}
	],
	// Photo and Video have no troubleshooting guides yet: nothing to show until some exist.
	photo: [],
	video: []
};

/** Fixes for your jobs today, in job order, without repeats, at most four. */
export function fixesFor(tones: JobTone[]): { title: string; href: string }[] {
	const seen = new Set<string>();
	const out: { title: string; href: string }[] = [];
	for (const t of tones) {
		for (const f of FIXES[t]) {
			if (seen.has(f.href)) continue;
			seen.add(f.href);
			out.push(f);
		}
	}
	return out.slice(0, 4);
}
