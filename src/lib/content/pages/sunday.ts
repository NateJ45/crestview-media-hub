// "How a Sunday comes together", as blocks.
import type { PageMeta } from '#lib/blocks/types.js';
import { sundaySteps } from '../sunday';
import { cta, pageHero, step, stepsExtras } from './shared';

export function sundayPage(): PageMeta {
	return {
		seo: {
			title: 'How a Sunday comes together',
			description: 'Follow a Sunday from setup to the last song: who does what, and when.',
			image: null
		},
		blocks: [
			pageHero(
				'How a Sunday comes together',
				"Most of a Sunday happens before you sit down. Here's the week, from the first slide to the live stream."
			),
			{
				id: 'week',
				type: 'steps',
				variant: 'timeline',
				// The first tag sets the colour, so the step's badge goes first.
				items: sundaySteps.map((s) =>
					step({
						title: s.title,
						text: s.text,
						meta: s.when,
						icon: s.icon,
						tags: [s.badge, ...s.tags.filter((t) => t !== s.badge)]
					})
				),
				...stepsExtras,
				asideTitle: 'Sunday at a glance',
				asideText:
					'You come for one service. The checklist tells you what to do and when, and someone who knows the job is there with you.',
				endText: 'Live at {liveTime}. Every step has a seat for someone new.'
			},
			cta({
				title: 'Find your place in the week',
				lede: 'Pick the step that sounds like you and try it once, beside someone who already knows it.'
			})
		]
	};
}
