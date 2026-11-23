// "Meet the jobs" copy, one entry per job in the same order as `jobs` in hub.ts.
// Real photos where approved (see photos.ts); Camera is still a placeholder.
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
		name: 'Sound',
		photoLabel: 'Photo: the sound desk mid-service',
		photo: photos.sound,
		text: 'You look after what everyone hears: the pastor’s mic, the singers and the band. You keep it clear and steady, and you’re the one who sorts out a mic that dies.',
		when: 'Arrive early for a sound check, then stay at the desk until the last song.',
		need: 'Nothing to start. You sit beside someone who knows the desk for a few Sundays first.',
		cta: 'Try Sound with someone beside you'
	},
	{
		key: 'pp',
		name: 'ProPresenter',
		photoLabel: 'Photo: the ProPresenter screen in the booth',
		photo: photos.pp,
		text: 'You put the words on the screens: songs, readings and sermon slides, each one at the moment it’s needed. If you can follow along in a hymn book, you can do this.',
		when: 'The slides are built during the week. On Sunday you follow the service and click through them.',
		need: 'Nothing to start. The checklist and a friendly hand get you through your first Sundays.',
		cta: 'Try ProPresenter with someone beside you'
	},
	{
		key: 'stream',
		name: 'Stream',
		photoLabel: 'Photo: the livestream laptop and mixer',
		photo: photos.stream,
		text: 'You send the 11:00 service out to everyone watching from home, and keep an eye on how it looks and sounds for them.',
		when: 'The Traditional service at 11:00, from the booth in the Main Sanctuary.',
		need: 'Nothing to start. The checklist walks you through going live and finishing.',
		cta: 'Try Stream with someone beside you'
	},
	{
		key: 'cam',
		name: 'Camera',
		photoLabel: 'Photo: the camera at the back of the sanctuary',
		text: 'You choose what people at home see: the pulpit, the choir, the font at a baptism. Slow, steady moves are the whole skill.',
		when: 'The Traditional service at 11:00, working with whoever is on Stream.',
		need: 'Nothing to start. A steady hand and a good eye help more than any experience.',
		cta: 'Try Camera with someone beside you'
	},
	{
		key: 'photo',
		name: 'Photo',
		photoLabel: 'Photo: a volunteer shooting a church event',
		text: 'You take pictures of services and church events for our socials, the website and print. A good eye for a moment, such as a baptism or a hello at the door, is the whole skill.',
		when: 'A Sunday service or a midweek event, a few times a month. You pick the ones that suit you.',
		need: 'Nothing to start. Bring a camera or phone you like, and we show you what we look for.',
		cta: 'Try Photo with someone beside you'
	},
	{
		key: 'video',
		name: 'Video',
		photoLabel: 'Photo: a volunteer filming a church event',
		text: 'You film services and events, then help turn the footage into short clips for socials, the website and print. Steady shots and a feel for a story go a long way.',
		when: 'A Sunday service or an event, plus an hour or two of editing afterwards if you enjoy it.',
		need: 'Nothing to start. We pair you with someone and lend kit if you need it.',
		cta: 'Try Video with someone beside you'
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
	photo: 'A service or an event, a few times a month',
	video: 'A service or an event, plus some editing time if you like'
};

/** An icon for each job (decorative; the job name always sits beside it). */
export const jobIcon: Record<JobKey, 'mic' | 'slides' | 'live' | 'video' | 'camera'> = {
	sound: 'mic',
	pp: 'slides',
	stream: 'live',
	cam: 'video',
	photo: 'camera',
	video: 'video'
};

/** Which job tab a link like /jobs#tab-stream opens, or null for no or unknown hash. */
export function tabFromHash(hash: string, keys: string[]): number | null {
	const i = keys.indexOf(hash.replace(/^#(tab-)?/, ''));
	return i === -1 ? null : i;
}
