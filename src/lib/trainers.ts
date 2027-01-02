// The three Academy trainers as one family (DESIGN.md "Trainers"): the sound desk, the slides
// screen and the stream screen. One registry for every way in (the Academy home card, the job
// path's "start here" block, the aside link on guides and lessons, search, Practice) and the
// one mode switch they share. Pure: the server reads the person's own rows, this decides.
// Every trainer page is guarded by TRAINER_CAP; every entry checks the same capability.
import { can, type AnyRole } from '#lib/capabilities.js';

/** Each trainer page's own guard (routes/(team)/my/learn/{desk,slides,stream}/+page.server.ts). */
export const TRAINER_CAP = 'practice.play';

/**
 * "Being checked against the booth" until a coordinator has checked each trainer's words at the
 * booth. The content modules re-export these; flip one here when its trainer is checked.
 */
export const TRAINER_CHECKED = { desk: false, slides: false, stream: false } as const;

export const TRAINER_IDS = ['desk', 'slides', 'stream'] as const;
export type TrainerId = (typeof TRAINER_IDS)[number];

export const MODE_IDS = ['explore', 'try', 'check'] as const;
export type ModeId = (typeof MODE_IDS)[number];

/** The same three words, in the same order, on every trainer. */
export const MODE_LABELS: Record<ModeId, string> = {
	explore: 'Explore',
	try: 'Try it',
	check: 'Check yourself'
};

/** The status chip and the practice note, worded once (DESIGN.md "Trainers"). */
export const CHECKING_CHIP = 'Being checked against the booth';
export const CHECKING_SHORT = 'Being checked';

export interface TrainerMode {
	id: ModeId | '3d';
	label: string;
	/** A link to the trainer at this mode, or null when it has no address of its own. */
	href: string | null;
	what: string;
}

export interface Trainer {
	id: TrainerId;
	title: string;
	href: string;
	/** Training jobs (paths) this trainer belongs to; the first is its own job. */
	jobs: readonly string[];
	/** Guide areas and wiki job keys whose guides link to it. */
	areas: readonly string[];
	/** Semantics key (#lib/semantics.ts) for icon, hue and word. */
	sem: string;
	/** The card's one line. */
	line: string;
	/** The primary action on cards and the path block. */
	action: string;
	/** The aside link's words on guides and lessons. */
	aside: string;
	/** Where it is practised, for the path block title. */
	start: string;
	/** Is it a practice version of a real app? Then the page says so in one note. */
	practiceNote: string | null;
	/** Every word people use for it, for search. */
	keywords: string;
	/** Words in a guide or lesson that mean it is about this trainer's screen. */
	mentions: RegExp;
	/** The Check yourself drill (src/lib/practice/drills.ts). */
	drill: string;
	modes: readonly TrainerMode[];
}

const DESK_HREF = '/my/learn/desk';
const SLIDES_HREF = '/my/learn/slides';
const STREAM_HREF = '/my/learn/stream';

export const TRAINERS: readonly Trainer[] = [
	{
		id: 'desk',
		title: 'Sound desk',
		href: DESK_HREF,
		jobs: ['sound'],
		areas: ['sound'],
		sem: 'job-sound',
		line: 'See every control, try the gain, EQ and fader, then test yourself.',
		action: 'Open the desk',
		aside: 'Open the desk trainer',
		start: 'Start at the desk',
		practiceNote: null,
		keywords:
			'desk sound desk x32 mixer mixing console soundboard sound board eq equaliser equalizer gain fader trainer',
		mentions: /\b(desk|x32|mixer|mixing console|soundboard|sound board|fader|faders|gain)\b/i,
		drill: 'find-the-control',
		modes: [
			{
				id: 'explore',
				label: 'Explore',
				href: DESK_HREF,
				what: 'Every control, one at a time: what it does and when you touch it on a Sunday.'
			},
			{
				id: '3d',
				label: 'Rotate in 3D',
				href: null,
				what: 'Inside Explore: turn the desk round to see it from any side.'
			},
			{
				id: 'try',
				label: 'Try it',
				href: `${DESK_HREF}?mode=try`,
				what: 'Set the gain against a meter, shape the EQ and bring a fader up to unity.'
			},
			{
				id: 'check',
				label: 'Check yourself',
				href: `${DESK_HREF}?mode=check`,
				what: 'Find the control the question asks for. Your own score only.'
			}
		]
	},
	{
		id: 'slides',
		title: 'Slides',
		href: SLIDES_HREF,
		jobs: ['pro'],
		areas: ['slides', 'pp'],
		sem: 'job-pp',
		line: 'Look round a practice slides screen, then follow a service and change the words on cue.',
		action: 'Open the slides',
		aside: 'Open the slides trainer',
		start: 'Start on the slides screen',
		practiceNote: 'Practice version, not the real app',
		keywords:
			'slides slide trainer propresenter pro presenter lyrics words screens playlist next slide logo clear practise',
		mentions: /\b(propresenter|pro presenter|slides?|lyrics|playlist)\b/i,
		drill: 'screens-on-cue',
		modes: [
			{
				id: 'explore',
				label: 'Explore',
				href: SLIDES_HREF,
				what: 'Every part of the slides screen, one at a time: what it is for on a Sunday.'
			},
			{
				id: 'try',
				label: 'Try it',
				href: `${SLIDES_HREF}?mode=try`,
				what: 'Follow a practice service and change the words as the leader speaks or sings.'
			},
			{
				id: 'check',
				label: 'Check yourself',
				href: `${SLIDES_HREF}?mode=check`,
				what: 'What to press when the service does something unexpected. Your own score only.'
			}
		]
	},
	{
		id: 'stream',
		title: 'Stream',
		href: STREAM_HREF,
		jobs: ['stream', 'camera'],
		areas: ['stream', 'cameras', 'cam'],
		sem: 'job-stream',
		line: 'Practice going live, watching the stream and choosing shots, for both services.',
		action: 'Open the stream',
		aside: 'Open the stream trainer',
		start: 'Start on the stream screen',
		practiceNote: 'Practice version, not the real app',
		keywords:
			'stream trainer obs subsplash practise going live shots streaming livestream camera shots',
		mentions: /\b(stream|streaming|livestream|obs|subsplash|camera|cameras|shot|shots)\b/i,
		drill: 'stream-check',
		modes: [
			{
				id: 'explore',
				label: 'Explore',
				href: STREAM_HREF,
				what: 'Every part of the stream screen, for both set-ups.'
			},
			{
				id: 'try',
				label: 'Try it',
				href: `${STREAM_HREF}?mode=try`,
				what: 'Go live, keep an eye on the stream and choose camera shots.'
			},
			{
				id: 'check',
				label: 'Check yourself',
				href: `${STREAM_HREF}?mode=check`,
				what: 'Five short questions on going live, sound at home and shots. Your own score only.'
			}
		]
	}
];

export const trainerById = (id: string): Trainer | undefined => TRAINERS.find((t) => t.id === id);

/** May this person see any way into a trainer? The same rule as the pages. */
export const mayOpenTrainers = (roles: readonly AnyRole[] | undefined): boolean =>
	can(roles ?? [], TRAINER_CAP);

/** The trainer for a job path (sound, pro, stream, camera), or null. */
export const trainerForJob = (job: string): Trainer | null =>
	TRAINERS.find((t) => t.jobs.includes(job)) ?? null;

/** A button that says what it does, for somebody who already holds the job: "Practice the desk". */
export const practiceWords = (t: Trainer, job: string): string =>
	job === 'camera' && t.id === 'stream' ? 'Practice camera shots' : `Practice the ${t.id}`;

/** The Camera path starts the stream trainer at its shots part. */
export const pathStartHref = (t: Trainer, job: string): string =>
	t.id === 'stream' && job === 'camera' ? `${t.href}?mode=try&part=shots` : t.href;

/**
 * Which trainer cards the Academy home shows (DESIGN.md "Trainers"). At most ONE lead card,
 * for a trainer whose job the person is learning or trained on (the Academy's own `mine`);
 * the job of their next path step wins, else the first in TRAINERS order. Every other trainer
 * goes in the one compact "Practice screens" card, so nobody sees three large cards stacked.
 * Someone on no relevant job gets no lead, only the compact card. Only the person's own rows.
 */
export function trainerCardsFor(
	jobs: readonly { job: string; mine: boolean }[],
	nextJob: string | null = null
): { lead: TrainerId | null; rest: TrainerId[] } {
	const mine = TRAINERS.filter((t) => jobs.some((j) => j.mine && t.jobs.includes(j.job)));
	const lead =
		(nextJob ? mine.find((t) => t.jobs.includes(nextJob)) : undefined) ?? mine[0] ?? null;
	return {
		lead: lead?.id ?? null,
		rest: TRAINERS.filter((t) => t.id !== lead?.id).map((t) => t.id)
	};
}

/** The one aside link a guide gets: a guide of a trainer's area that talks about its screen. */
export function guideTrainer(g: {
	area: string;
	jobs: readonly string[];
	title: string;
	body: string;
}): TrainerId | null {
	const text = `${g.title}\n${g.body}`;
	const t = TRAINERS.find(
		(t) =>
			(t.areas.includes(g.area) || g.jobs.some((j) => t.areas.includes(j))) && t.mentions.test(text)
	);
	return t?.id ?? null;
}

/** A lesson of a course for a trainer's job that talks about its screen gets the same link. */
export function lessonTrainer(job: string | null, title: string, body: string): TrainerId | null {
	if (!job) return null;
	const t = trainerForJob(job);
	return t && t.mentions.test(`${title}\n${body}`) ? t.id : null;
}

/** Read the mode from the address: anything unknown is Explore. */
export function modeFrom(params: { get(key: string): string | null }): ModeId {
	const m = params.get('mode');
	return m === 'try' || m === 'check' ? m : 'explore';
}

/**
 * The mode tabs' links: the same address with `mode` set (Explore drops it), keeping the
 * page's own parameters (the stream's `s`) and dropping ones that belong to a mode (`c`, `part`).
 */
export function modeHrefs(url: { href: string }): { href: string; label: string; id: ModeId }[] {
	return MODE_IDS.map((id) => {
		const u = new URL(url.href);
		u.searchParams.delete('c');
		u.searchParams.delete('part');
		if (id === 'explore') u.searchParams.delete('mode');
		else u.searchParams.set('mode', id);
		const q = u.searchParams.toString();
		return { id, label: MODE_LABELS[id], href: `${u.pathname}${q ? `?${q}` : ''}` };
	});
}
