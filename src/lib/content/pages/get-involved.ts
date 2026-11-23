// "Get involved", as blocks.
import { mediaRef } from '#lib/blocks/photos.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { coordinatorList, involvedSteps, tryHref } from '../involved';
import { cta, facts, pageHero, step, stepsExtras } from './shared';

// Steps with no approved photo get a drawn panel with this icon (never a "photo to come").
const stepIcon = ['user', 'team', 'calendar', 'heart', 'camera'];

export function getInvolvedPage(): PageMeta {
	const who = coordinatorList();
	return {
		seo: {
			title: 'Get involved',
			description:
				'Six jobs on two teams, no experience needed. See what each one involves, then try a Sunday beside someone who knows it.',
			image: null
		},
		blocks: [
			pageHero(
				'Get involved',
				'From small to big. Every step is a fine place to stop, and nobody signs you up for more than you want.',
				['No experience needed', 'A few Sundays a quarter, your choice']
			),
			{
				id: 'facts',
				type: 'steps',
				variant: 'facts',
				items: facts().map((f) => step(f)),
				...stepsExtras
			},
			{
				id: 'steps',
				type: 'steps',
				variant: 'accordion',
				items: involvedSteps.map((s, i) =>
					step({
						title: s.title,
						text: s.text,
						meta: s.meta,
						icon: stepIcon[i] ?? 'camera',
						photo: mediaRef(s.photo),
						link: s.link ? { label: s.link.label, href: s.link.href } : null
					})
				),
				...stepsExtras,
				note: `**Ready now?** [Try a Sunday](${tryHref}): three fields, and one of us gets in touch. Questions first? Find ${who} after any service, or watch a short video on the [Learn page](/learn).`,
				ask: `Find ${who} after any service and say you'd like to.`
			},
			cta({ marquee: 'Nobody starts knowing how' })
		]
	};
}
