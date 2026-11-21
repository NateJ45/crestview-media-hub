// "How a Sunday comes together": the week as six steps along a route.
// `tags` name the jobs (or the whole team) involved; colours come from tokens.
import type { JobKey } from './hub';

export type SundayIcon = 'slides' | 'mail' | 'heart' | 'mic' | 'video' | 'live';

export type Crew = JobKey | 'team';

export type SundayStep = {
	when: string;
	title: string;
	text: string;
	icon: SundayIcon;
	/** The badge colour: a job's solid colour, or the whole team's navy. */
	badge: Crew;
	tags: Crew[];
};

export const sundaySteps: SundayStep[] = [
	{
		when: 'Tuesday',
		title: 'Slides start',
		icon: 'slides',
		badge: 'pp',
		text: 'The order of service and song words come in from the office, and the ProPresenter person starts building the slides.',
		tags: ['pp']
	},
	{
		when: 'Friday',
		title: 'The reminder email',
		icon: 'mail',
		badge: 'team',
		text: 'Everyone serving on Sunday gets an email with their job, the time and their checklist. Anyone who can’t come can ask for a swap from it.',
		tags: ['team']
	},
	{
		when: 'Saturday',
		title: 'A prayer for Sunday',
		icon: 'heart',
		badge: 'team',
		text: 'A short prayer goes out with Saturday’s note, for the service, the team and everyone watching from home.',
		tags: ['team']
	},
	{
		when: 'Sunday morning',
		title: 'Desks on, mics checked',
		icon: 'mic',
		badge: 'sound',
		text: 'Sound checks every mic with the singers and the band, and ProPresenter clicks through the slides once before people arrive.',
		tags: ['sound', 'pp']
	},
	{
		when: 'Sunday, 10:45',
		title: 'Cameras and stream ready',
		icon: 'video',
		badge: 'cam',
		text: 'Camera frames the pulpit and the choir. Stream puts up a welcome slide a few minutes before the service starts.',
		tags: ['cam', 'stream']
	},
	{
		when: 'Sunday, 11:00',
		title: 'On air',
		icon: 'live',
		badge: 'stream',
		text: 'The Traditional service goes out to everyone at home on the church live stream (the 9:00 Contemporary streams too). Afterwards the team works down the checklist and shuts everything off.',
		tags: ['stream', 'cam']
	}
];

/** The route the dashed line follows behind the cards, in a 390 by 1960 box. */
export const routePath =
	'M200 0 C 10 120, 10 230, 40 300 S 385 470, 350 600 S 5 790, 40 900 S 385 1090, 350 1200 S 5 1390, 40 1500 S 385 1690, 300 1800 S 200 1900, 195 1960';
