// Free training for the four jobs, picked from Churchfront and the makers of the
// software we use (research note 2026-11-21). Every guide is a link out: never
// re-host or copy their videos, lesson text or notes (Churchfront's terms allow
// links and short credited quotes only). Churchfront's "Premium" training videos
// are left out until someone confirms they play on a free account.
import type { JobKey } from './hub';

export type GuideJob = JobKey | 'general';

export type Guide = {
	title: string;
	href: string;
	source: 'Churchfront' | 'Renewed Vision' | 'Subsplash' | 'Plugged-in AV';
	kind: 'Video' | 'Course' | 'Article' | 'Help pages';
	/** Rough length in minutes; null when the source does not say. */
	minutes: number | null;
	/** Needs a free account with the source (Churchfront courses). */
	account: boolean;
	level: 'start' | 'next';
	jobs: GuideJob[];
	/** What you get from it, in our own words. */
	blurb: string;
	/** About our own gear (the X32 desk): listed first after the start-here video. */
	ours?: boolean;
};

const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const cf = (slug: string) => `https://app.churchfront.com/learn/${slug}`;

export const churchfrontChannel = 'https://www.youtube.com/@Churchfront';
export const churchfrontCourses = 'https://churchfront.com/free-courses';

export const guides: Guide[] = [
	// Start here: one free video per job, no account.
	{
		title: 'Take church sound volunteers from amateur to pro',
		href: yt('kn3KDjZmgVA'),
		source: 'Churchfront',
		kind: 'Video',
		minutes: 52,
		account: false,
		level: 'start',
		jobs: ['sound'],
		blurb:
			'A talk about what a sound volunteer actually does and how good teams help new people learn.'
	},
	{
		title: 'ProPresenter tutorial for churches: full crash course',
		href: yt('0qNOuSN31jQ'),
		source: 'Churchfront',
		kind: 'Video',
		minutes: 32,
		account: false,
		level: 'start',
		jobs: ['pp'],
		blurb: 'Songs, readings and slides from the very start: what each part of the screen is for.'
	},
	{
		title: 'A beginner’s guide to church live streaming',
		href: yt('pv_szC8oSTU'),
		source: 'Churchfront',
		kind: 'Video',
		minutes: 36,
		account: false,
		level: 'start',
		jobs: ['stream'],
		blurb: 'How a service gets from the room to someone watching at home, in plain steps.'
	},
	{
		title: 'Camera operator and video director training for churches',
		href: yt('Ee0dPih39fw'),
		source: 'Churchfront',
		kind: 'Video',
		minutes: 40,
		account: false,
		level: 'start',
		jobs: ['cam'],
		blurb: 'Framing, slow steady moves and following the service without drawing attention.'
	},
	// Next steps.
	{
		// Our desk is a Behringer X32 (Nathan, 2026-11-21), so desk-specific guides are X32 only.
		title: 'How to use a Behringer X32',
		href: yt('_iCH9aL5S98'),
		source: 'Plugged-in AV',
		kind: 'Video',
		minutes: 48,
		account: false,
		level: 'next',
		jobs: ['sound'],
		blurb: 'A walk around the X32, the same desk we use, made with church volunteers in mind.',
		ours: true
	},
	{
		title: 'Audio 101: the basics of sound and mixing',
		href: cf('audio-101'),
		source: 'Churchfront',
		kind: 'Course',
		minutes: 25,
		account: true,
		level: 'next',
		jobs: ['sound'],
		blurb: 'Eight short lessons: microphones, levels and what the desk is doing.'
	},
	{
		title: 'Your church sound problem probably isn’t the gear',
		href: yt('uzTO4t01lH8'),
		source: 'Churchfront',
		kind: 'Video',
		minutes: 45,
		account: false,
		level: 'next',
		jobs: ['sound'],
		blurb: 'Why a clear, steady mix is mostly habits, not equipment.'
	},
	{
		title: 'ProPresenter deep dive for church volunteers',
		href: yt('brqsYAlBgqA'),
		source: 'Churchfront',
		kind: 'Video',
		minutes: 33,
		account: false,
		level: 'next',
		jobs: ['pp'],
		blurb: 'The next layer: building a service, timing each slide and fixing slips calmly.'
	},
	{
		title: 'ProPresenter Essentials',
		href: cf('propresenter-essentials'),
		source: 'Churchfront',
		kind: 'Course',
		minutes: 243,
		account: true,
		level: 'next',
		jobs: ['pp'],
		blurb: 'A full course in short lessons, for when you want to know the whole program.'
	},
	{
		title: 'ProPresenter tutorials',
		href: 'https://renewedvision.com/propresenter/tutorials',
		source: 'Renewed Vision',
		kind: 'Video',
		minutes: null,
		account: false,
		level: 'next',
		jobs: ['pp'],
		blurb: 'Short how-to videos from the people who make ProPresenter.'
	},
	{
		title: '4 simple steps to live streaming for churches',
		href: yt('XUV42UEiP38'),
		source: 'Churchfront',
		kind: 'Video',
		minutes: 26,
		account: false,
		level: 'next',
		jobs: ['stream'],
		blurb: 'The four things every stream needs, and how they fit together.'
	},
	{
		title: 'Subsplash Live help',
		href: 'https://support.subsplash.com/en/collections/6584725-live',
		source: 'Subsplash',
		kind: 'Help pages',
		minutes: null,
		account: false,
		level: 'next',
		jobs: ['stream'],
		blurb: 'Help from Subsplash, the service our stream goes out on.'
	},
	{
		title: 'Video 101: video fundamentals',
		href: cf('video-101'),
		source: 'Churchfront',
		kind: 'Course',
		minutes: 15,
		account: true,
		level: 'next',
		jobs: ['cam'],
		blurb: 'Ten bite-size lessons on shots, framing and light, with a short quiz.'
	},
	{
		title: 'Video 102: video mixing',
		href: cf('video-102'),
		source: 'Churchfront',
		kind: 'Course',
		minutes: 14,
		account: true,
		level: 'next',
		jobs: ['cam', 'stream'],
		blurb: 'How shots are chosen and switched during a live service.'
	},
	// How the room fits together.
	{
		title: 'AV Technician 101',
		href: cf('av-technician-trainings'),
		source: 'Churchfront',
		kind: 'Course',
		minutes: 37,
		account: true,
		level: 'start',
		jobs: ['general'],
		blurb: 'Cables, connections and the gear you will see in any booth.'
	},
	{
		title: 'Projects 101: inside a church AV system',
		href: cf('projects-101'),
		source: 'Churchfront',
		kind: 'Course',
		minutes: 16,
		account: true,
		level: 'start',
		jobs: ['general'],
		blurb: 'How sound, screens, cameras and the stream connect in one room.'
	}
];

/** Guides for one job (or the general ones), start-here first, shortest first. */
export function guidesFor(job: GuideJob, list: Guide[] = guides): Guide[] {
	const rank = (g: Guide) => (g.level === 'start' ? 0 : g.ours ? 1 : 2);
	return list
		.filter((g) => g.jobs.includes(job))
		.sort((a, b) => rank(a) - rank(b) || (a.minutes ?? 999) - (b.minutes ?? 999));
}

/**
 * Where a lesson that serves more than one job goes on a list grouped by job: under the first of its
 * own jobs that has a group, so it is listed, numbered and counted once.
 */
export const homeJob = (g: Guide, groups: readonly GuideJob[]): GuideJob | undefined =>
	g.jobs.find((j) => groups.includes(j));

/** The one free, no-account video to start with for a job. */
export function startHere(job: JobKey, list: Guide[] = guides): Guide | undefined {
	return list.find((g) => g.level === 'start' && !g.account && g.jobs.includes(job));
}

/** "32 min", "4 hr 3 min", or null when the length is unknown. */
export function guideLength(minutes: number | null): string | null {
	if (minutes === null) return null;
	if (minutes < 60) return `${minutes} min`;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return m ? `${h} hr ${m} min` : `${h} hr`;
}

/** The card's visible line, when its picture already shows the length and the page says once
 * that everything is free: the kind, plus the account only when one is needed. */
export function guideNote(g: Guide): string {
	return [g.kind, g.account ? `Free ${g.source} account` : ''].filter(Boolean).join(' · ');
}

/** One line under a guide's title: "Video · 32 min · Free" */
export function guideMeta(g: Guide): string {
	return [
		g.kind,
		guideLength(g.minutes),
		g.account ? `Free ${g.source} account` : 'Free, no account'
	]
		.filter(Boolean)
		.join(' · ');
}

/** The still of a YouTube guide (its own thumbnail, linked not re-hosted); null for the rest. */
export function guideThumb(href: string): string | null {
	const id = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{6,})/.exec(href)?.[1];
	return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

/** A free lesson for the Creative team: a link out with one line, never copied or re-hosted. */
export type CreativeGuide = { title: string; href: string; note: string };
export type CreativeGroup = { title: string; items: CreativeGuide[] };

/** The free photo and video lessons on /learn (the Creative team section), grouped. */
export const creativeGuides: CreativeGroup[] = [
	{
		title: 'Church photography',
		items: [
			{
				title: 'Life.Church, Church Photography',
				href: 'https://opennetwork.life.church/churchphotography',
				note: 'Free signup. A full course from a large church team.'
			},
			{
				title: 'Tithe.ly, 15 ways to improve your worship photography',
				href: 'https://get.tithe.ly/blog/15-ways-to-improve-your-worship-photography',
				note: 'Quick tips you can use this Sunday.'
			},
			{
				title: 'Tithe.ly, Church photography best practices',
				href: 'https://get.tithe.ly/blog/church-photography-best-practices',
				note: "The do's and don'ts in one place."
			},
			{
				title: 'Zoner, Photography in churches',
				href: 'https://learn.zoner.com/photography-in-churches',
				note: 'Practical advice for working in worship.'
			}
		]
	},
	{
		title: 'Shot lists and websites',
		items: [
			{
				title: 'ResourceUMC, Meet imagery goals with a shot list',
				href: 'https://www.resourceumc.org/content/meet-imagery-goals-with-a-shot-list',
				note: 'How to plan what to shoot.'
			},
			{
				title: 'Nucleus, Church website photography',
				href: 'https://www.nucleus.church/blog/church-website-photography',
				note: 'What makes a good website photo.'
			},
			{
				title: 'Church Production, 12 tips for better social media photography',
				href: 'https://churchproduction.com/magazine/12-tips-for-better-social-media-photography',
				note: 'For feed and Stories.'
			}
		]
	},
	{
		title: 'Video',
		items: [
			{
				title: 'Ruah Creative House, How to film Vacation Bible School',
				href: 'https://ruahcreativehouse.org/blog/how-to-film-vacation-bible-school/',
				note: 'Fits VBS.'
			},
			{
				title: 'Reach Right Studios, Church videography',
				href: 'https://reachrightstudios.com/podcast/church-videography',
				note: 'A podcast episode, good for a drive.'
			},
			{
				title: 'CapCut, Instagram Reels beginner guide',
				href: 'https://www.capcut.com/resource/instagram-reels-beginner-guide',
				note: 'Cutting a first Reel.'
			}
		]
	},
	{
		title: 'Low light',
		items: [
			{
				title: 'Apple, Use Night mode on iPhone',
				href: 'https://support.apple.com/102519',
				note: 'The official steps.'
			},
			{
				title: 'Google, Use Night Sight on Pixel',
				href: 'https://support.google.com/pixelcamera/answer/9708795',
				note: 'The Pixel version.'
			}
		]
	},
	{
		title: 'Consent, files and the team',
		items: [
			{
				title: 'UCC, Church liability and best practices for posting photos and videos',
				href: 'https://www.ucc.org/church-liability-and-best-practices-for-posting-photos-and-videos/',
				note: 'Why consent matters.'
			},
			{
				title: "Church Visuals, Organizing your church's visual files",
				href: 'https://churchvisuals.com/article/organizing-your-churchs-visual-files-the-right-way',
				note: 'Naming and folders.'
			},
			{
				title: 'Tithe.ly, Developing a volunteer photography team',
				href: 'https://get.tithe.ly/blog/developing-a-volunteer-photography-team',
				note: 'How other churches run a team.'
			},
			{
				title: 'Pushpay, How to build a church creative team',
				href: 'https://pushpay.com/blog/how-to-build-church-creative-team/',
				note: 'Roles and rotation.'
			}
		]
	}
];
