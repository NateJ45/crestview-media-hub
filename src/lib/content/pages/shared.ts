// Pieces the page defaults share: the join facts, the "come and try it" prompt, the jobs.
import { mediaRef } from '#lib/blocks/photos.js';
import type { CtaBlock, Fact, HeroBlock, JobItem, StepItem } from '#lib/blocks/types.js';
import { joinFacts, tryHref } from '../involved';
import { jobsByTeam, type TeamKey } from '../hub';
import { jobDetails, jobLearn, jobTime, jobWhy } from '../jobs';

export const facts = (): Fact[] => joinFacts.map((f) => ({ title: f.label, text: f.text }));

// Camera and the Creative jobs have no built-in photo: theirs come from the library only.
// Camera's is the room the camera sends out (PhotoPlaceholder draws its monitor over it).
const libraryJobPhotos: Partial<Record<string, string>> = {
	cam: 'media:life-sunday-03',
	photo: 'media:life-vbs-19',
	video: 'media:life-vbs-23'
};

/** A short library clip that plays over a job's photo (cards and carousel; missing = the photo). */
const libraryJobClips: Partial<Record<string, string>> = {
	video: 'media:life-clip-kids-dancing'
};

/** The job cards of the given teams (AV only by default), in the jobs list's order. */
export const jobItems = (teams: TeamKey[] = ['av']): JobItem[] =>
	jobDetails
		.filter((j) => teams.flatMap((t) => jobsByTeam(t)).some((x) => x.key === j.key))
		.map((j) => ({
			key: j.key,
			name: j.name,
			text: j.text,
			time: jobTime[j.key],
			when: j.when,
			need: j.need,
			cta: j.cta,
			photo: mediaRef(j.photo) ?? libraryJobPhotos[j.key] ?? null,
			...(libraryJobClips[j.key] ? { clip: libraryJobClips[j.key] } : {})
		}));

/** The jobs of the given teams (all six by default, AV then Creative), with the story variant's "why" and "learn" words. */
export const storyJobItems = (teams: TeamKey[] = ['av', 'creative']): JobItem[] =>
	jobItems(teams).map((j) => ({ ...j, why: jobWhy[j.key], learn: jobLearn[j.key] }));

/** A step with only the fields it uses filled. */
export const step = ({
	title,
	text,
	...rest
}: Partial<StepItem> & Pick<StepItem, 'title' | 'text'>): StepItem => ({
	title,
	text,
	meta: '',
	icon: '',
	tags: [],
	photo: null,
	link: null,
	...rest
});

/** The steps block's fields that only some styles use. */
export const stepsExtras = {
	asideTitle: '',
	asideText: '',
	endText: '',
	note: '',
	ask: ''
};

/** JoinPrompt's own defaults, as a block. */
export function cta(over: Partial<CtaBlock> = {}): CtaBlock {
	return {
		id: 'join',
		type: 'cta',
		title: 'Come and try a Sunday',
		lede: 'Nobody starts knowing how. You sit beside someone who does, and see if you like it.',
		facts: facts(),
		button: { label: 'Try a Sunday', href: tryHref },
		emphasis: 'primary',
		ask: 'Questions first? Find {coordinators} after any service.',
		spacing: 'normal',
		...over
	};
}

/** A plain page header. */
export const pageHero = (title: string, lede: string, badges: string[] = []): HeroBlock => ({
	id: 'top',
	type: 'hero',
	variant: 'page',
	title,
	lede,
	photo: null,
	buttons: [],
	badges,
	sunday: 'hide'
});
