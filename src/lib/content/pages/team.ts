// "For the team", as blocks.
import type { PageMeta } from '#lib/blocks/types.js';
import { cta, pageHero } from './shared';

export function teamPage(): PageMeta {
	return {
		seo: {
			title: 'For the team',
			description:
				'For people already on the Crestview Media Team: sign in to see your Sundays and your checklist.',
			image: null
		},
		blocks: [
			pageHero('For the team', 'Your Sundays, your checklist and swaps, all in one place.'),
			{
				id: 'sign-in',
				type: 'signIn',
				title: 'On the rota?',
				text: 'Sign in with the email the rota emails go to. No password needed.',
				perks: [
					'Your Sundays, with the time and room',
					'Your checklist, ticked off as you go',
					"Tell the coordinators if you can't make it"
				],
				button: { label: 'Sign in', href: '/sign-in' },
				otherTitle: 'Not on the team yet?',
				otherText: 'Have a look at the jobs and how to join. Nobody is thrown in at the deep end.',
				otherButton: { label: 'Meet the jobs', href: '/jobs' }
			},
			cta({ emphasis: 'secondary' })
		]
	};
}
