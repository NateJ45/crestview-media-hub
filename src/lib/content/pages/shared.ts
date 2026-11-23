// Pieces the page defaults share: the join facts, the "come and try it" prompt, the jobs.
import { mediaRef } from '#lib/blocks/photos.js';
import type { CtaBlock, Fact, HeroBlock, JobItem, StepItem } from '#lib/blocks/types.js';
import { coordinatorList, joinFacts, tryHref } from '../involved';
import { jobsByTeam } from '../hub';
import { jobDetails, jobTime } from '../jobs';

// The public pages still show the AV team only; the Creative team gets its own pages later.
const avKeys: string[] = jobsByTeam('av').map((j) => j.key);

export const facts = (): Fact[] => joinFacts.map((f) => ({ title: f.label, text: f.text }));

export const jobItems = (): JobItem[] =>
	jobDetails
		.filter((j) => avKeys.includes(j.key))
		.map((j) => ({
			key: j.key,
			name: j.name,
			text: j.text,
			time: jobTime[j.key],
			when: j.when,
			need: j.need,
			cta: j.cta,
			photo: mediaRef(j.photo)
		}));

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
		ask: `Questions first? Find ${coordinatorList()} after any service.`,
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
