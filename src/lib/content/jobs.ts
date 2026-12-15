// "Meet the jobs" copy, one entry per job in the same order as `jobs` in hub.ts.
// Real photos where approved (see photos.ts); Camera is still a placeholder.
import { jobName, stemIcon, type JobIconName } from '#lib/catalog.js';
import type { JobKey } from './hub';
import { photos, type Photo } from './photos';

export type JobDetail = {
	key: JobKey;
	name: string;
	photoLabel: string;
	photo?: Photo;
	text: string;
	when: string;
	need: string;
	cta: string;
};

export const jobDetails: JobDetail[] = [
	{
		key: 'sound',
		get name() {
			return jobName('sound');
		},
		photoLabel: 'Photo: the sound desk mid-service',
		photo: photos.sound,
		text: 'You look after what everyone hears: the pastor’s mic, the singers and the band. You keep it clear and steady, and you’re the one who sorts out a mic that dies.',
		when: 'Arrive early for a sound check, then stay at the desk until the last song.',
		need: 'Nothing to start. You sit beside someone who knows the desk for a few Sundays first.',
		get cta() {
			return `Try ${jobName('Sound')}`;
		}
	},
	{
		key: 'pp',
		get name() {
			return jobName('pp');
		},
		photoLabel: 'Photo: the ProPresenter screen in the booth',
		photo: photos.pp,
		text: 'You put the words on the screens: songs, readings and sermon slides, each one at the moment it’s needed. If you can follow along in a hymn book, you can do this.',
		when: 'The slides are built during the week. On Sunday you follow the service and click through them.',
		need: 'Nothing to start. The checklist and a friendly hand get you through your first Sundays.',
		get cta() {
			return `Try ${jobName('ProPresenter')}`;
		}
	},
	{
		key: 'stream',
		get name() {
			return jobName('stream');
		},
		photoLabel: 'Photo: the livestream laptop and mixer',
		photo: photos.stream,
		text: 'You send the 11:00 service out to everyone watching from home, and keep an eye on how it looks and sounds for them.',
		when: 'The Traditional service at 11:00, from the booth in the Main Sanctuary.',
		need: 'Nothing to start. The checklist walks you through going live and finishing.',
		get cta() {
			return `Try ${jobName('Stream')}`;
		}
	},
	{
		key: 'cam',
		get name() {
			return jobName('cam');
		},
		photoLabel: 'Photo: the camera at the back of the sanctuary',
		text: 'You choose what people at home see: the pulpit, the choir, the font at a baptism. Slow, steady moves are the whole skill.',
		when: 'The Traditional service at 11:00, working with whoever is on Stream.',
		need: 'Nothing to start. A steady hand and a good eye help more than any experience.',
		get cta() {
			return `Try ${jobName('Camera')}`;
		}
	},
	{
		key: 'photo',
		get name() {
			return jobName('photo');
		},
		photoLabel: 'Photo: a volunteer shooting a church event',
		text: 'You take the pictures of Sundays and events, and pick your best 20 for the team to use.',
		when: 'A Sunday service or an event. A few dozen good frames beat a few hundred rushed ones.',
		need: 'Nothing to start. A phone camera is fine. We show you where to stand and what to look for.',
		get cta() {
			return `Try ${jobName('Photo')}`;
		}
	},
	{
		key: 'video',
		get name() {
			return jobName('video');
		},
		photoLabel: 'Photo: a volunteer filming a church event',
		text: 'You film short clips of the room, the details and the people, for recaps and Reels.',
		when: 'A Sunday service or an event: a wide of the room, a close-up of hands, a few seconds of someone laughing.',
		need: 'Nothing to start. A phone and a steady hand help more than gear.',
		get cta() {
			return `Try ${jobName('Video')}`;
		}
	}
];

/** Alt text for a labelled photo placeholder. */
export function placeholderAlt(photoLabel: string): string {
	return 'Photo placeholder: ' + photoLabel.replace(/^Photo: /, '');
}

/**
 * Which tab an arrow, Home or End key moves to in a row of `count` tabs,
 * wrapping at the ends. Returns null for keys the tab list ignores.
 */
export function nextTab(current: number, key: string, count: number): number | null {
	switch (key) {
		case 'ArrowRight':
		case 'ArrowDown':
			return (current + 1) % count;
		case 'ArrowLeft':
		case 'ArrowUp':
			return (current - 1 + count) % count;
		case 'Home':
			return 0;
		case 'End':
			return count - 1;
		default:
			return null;
	}
}

/** The time a job asks, in one line, for the job cards. */
export const jobTime: Record<JobKey, string> = {
	sound: 'One service, arriving early for the sound check',
	pp: 'One service, plus a little time in the week for slides',
	stream: 'The 11:00 service, ready from 10:45',
	cam: 'The 11:00 service, ready from 10:45',
	photo: 'About an hour on a Sunday, plus a short upload after',
	video: 'About an hour of filming, then send your clips in'
};

/**
 * Tips for doing each job well, shown to the person on that job on This Sunday (the hub, never
 * the public site). Starting words only: leaders change them in Content, Jobs (the `tips` field
 * of the job's wording, one a line).
 */
export const jobTips: Record<JobKey, string[]> = {
	sound: [
		'Check every mic before people arrive. Speak into it, never tap it.',
		'Make small moves on the faders, then listen for a moment before the next one.',
		'If a mic dies, bring up the spare first and work out why afterwards.'
	],
	pp: [
		'Read through the whole order once before the service, so nothing surprises you.',
		'Change the slide as the last word of the line is sung, not after it.',
		'If you lose your place, go to the blank slide and find it calmly.'
	],
	stream: [
		'Start a few minutes early and check the stream on a phone with the sound on.',
		'Watch the stream, not the room. You are the eyes and ears of people at home.',
		'If the stream drops, restart it calmly. People at home will come back.'
	],
	cam: [
		'Frame the shot before it is used, then hold it still.',
		'Move slowly. A slow pan reads as calm, a quick one as a mistake.',
		'Leave a little room above heads, and in the direction someone is looking.'
	],
	photo: [
		'Stay low and quiet during prayers and the sermon. Move between moments, not during them.',
		'Look for faces and hands, not the backs of heads.',
		'Pick your best 20 the same day, while you remember which ones mattered.'
	],
	video: [
		'Hold each clip still for at least five seconds before you move.',
		'Get a wide, a mid and a close-up of the same moment, so the edit has choices.',
		'Ask whether the clip is for an upright or a sideways screen before you start.'
	]
};

/** Each job's first icon, worn until a leader picks another in Rota setup. */
const FIRST_ICON: Record<JobKey, JobIconName> = {
	sound: 'mic',
	pp: 'slides',
	stream: 'live',
	cam: 'video',
	photo: 'camera',
	video: 'video'
};

/** An icon for each job (decorative; the job name always sits beside it): the job record's. */
export const jobIcon = Object.defineProperties(
	{} as Record<JobKey, JobIconName>,
	Object.fromEntries(
		(Object.keys(FIRST_ICON) as JobKey[]).map((k) => [
			k,
			{ enumerable: true, get: () => stemIcon(k) ?? FIRST_ICON[k] }
		])
	)
);

/** Which job tab a link like /jobs#tab-stream opens, or null for no or unknown hash. */
export function tabFromHash(hash: string, keys: string[]): number | null {
	const i = keys.indexOf(hash.replace(/^#(tab-)?/, ''));
	return i === -1 ? null : i;
}

/*
 * Story variant words (public redesign). The "learn" figures are DRAFTS: the coordinators
 * will correct how many Sundays each job really takes before this goes live.
 */
export const jobWhy: Record<JobKey, string> = {
	sound: 'Everyone in the room and everyone at home hears every word because of you.',
	pp: 'The room sings together because the words are there at the right moment.',
	stream: 'People who cannot be there still share the service.',
	cam: 'You decide what people at home get to see.',
	photo: 'Your pictures are how the church remembers its year.',
	video: 'A few seconds of film can show a newcomer what Crestview feels like.'
};

export const jobLearn: Record<JobKey, string> = {
	sound: 'Running it yourself after about six Sundays beside someone.',
	pp: 'Running it yourself after about three Sundays beside someone.',
	stream: 'Running it yourself after about three Sundays beside someone.',
	cam: 'Running it yourself after about two Sundays beside someone.',
	photo: 'Shooting on your own after two or three Sundays or events beside someone.',
	video: 'Shooting on your own after two or three Sundays or events beside someone.'
};
