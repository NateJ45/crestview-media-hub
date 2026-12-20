// What helps someone shoot well, for one shoot (docs/REFERENCE.md "Shoot day"): the cheat sheets
// (the field card for their job, and the shot spots) and the Academy guides, course and drill that
// fit it. The home card and the day-before email both read this list. Pure: the server keeps only
// what is published (`server/shoot-learning.ts`), so a guide taken down never leaves a dead link.
import { jobName } from './catalog.js';
import { fieldCardPath, type FieldCardJob } from './field-cards.js';
import { situationLabel, type SituationKey } from './shot-list.js';
import { spotsListHref } from './shot-spots.js';

export interface LearnLink {
	title: string;
	note: string;
	href: string;
}
export interface ShootLearning {
	/** Cheat sheets: open these on the day. */
	sheets: LearnLink[];
	/** Academy: read these before. */
	guides: LearnLink[];
}

/** One Academy thing: its title comes from the page itself, or is given here for a drill. */
export interface LearnRef {
	kind: 'guide' | 'course' | 'drill';
	slug: string;
	title?: string;
	note: string;
}

const LOW_LIGHT: LearnRef = {
	kind: 'guide',
	slug: 'creative/low-light-basics',
	note: 'Sharp pictures in a dim sanctuary, with no flash.'
};
const RULES: LearnRef = {
	kind: 'guide',
	slug: 'creative/church-photo-rules',
	note: 'Who and when not to photograph.'
};

const REFS: Record<FieldCardJob, LearnRef[]> = {
	photo: [
		{ kind: 'guide', slug: 'creative/shot-lists', note: 'What to look for, and where to stand.' },
		RULES,
		{ kind: 'course', slug: 'photo-101', note: 'The short course, if you are new to this.' }
	],
	video: [
		{
			kind: 'guide',
			slug: 'creative/short-video-and-reels',
			note: 'Filming clips that cut together well.'
		},
		RULES,
		{ kind: 'course', slug: 'video-101', note: 'The short course, if you are new to this.' }
	]
};
const DIM_DRILL: LearnRef = {
	kind: 'drill',
	slug: 'dim-room',
	title: 'Dim room',
	note: 'Practise the three settings on a pretend shoot.'
};

/** The Academy things for this job, the dim room ones first when the shoot is dark. */
export function learnRefs(
	job: FieldCardJob,
	situations: readonly SituationKey[],
	mayPractise: boolean
): LearnRef[] {
	const dark = situations.includes('low-light') || situations.includes('candlelight');
	return [
		...(dark ? [LOW_LIGHT] : []),
		...(dark && job === 'photo' && mayPractise ? [DIM_DRILL] : []),
		...REFS[job]
	];
}

const list = (xs: string[]) =>
	xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

/** The cheat sheets: the field card opened for this shoot, then the maps of where to stand. */
export function cheatSheets(
	job: FieldCardJob,
	situations: readonly SituationKey[],
	shoot: string
): LearnLink[] {
	const tricky = situations.map((k) => situationLabel(k).toLowerCase());
	return [
		{
			title: `${jobName(job)} cheat sheet`,
			note: tricky.length
				? `The settings to copy, and what to do about ${list(tricky)}.`
				: 'The settings to copy, and what to do when it looks wrong.',
			href: `${fieldCardPath(job)}?shoot=${encodeURIComponent(shoot)}`
		},
		{ title: 'Shot spots', note: 'Maps of where to stand in each room.', href: spotsListHref }
	];
}

export const learnHref = (r: Pick<LearnRef, 'kind' | 'slug'>): string =>
	r.kind === 'guide'
		? `/wiki/${r.slug}`
		: r.kind === 'course'
			? `/my/learn/c/${r.slug}`
			: `/my/learn/practice/${r.slug}`;
