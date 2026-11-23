// The jobs page, as blocks.
import type { PageMeta } from '#lib/blocks/types.js';
import { cta, jobItems, pageHero } from './shared';

export function jobsPage(): PageMeta {
	return {
		seo: {
			title: 'Meet the jobs',
			description:
				'Sound, slides, camera and the live stream on the AV team, photo and video on the Creative team: what each job on the Crestview Media Team involves.',
			image: null
		},
		blocks: [
			pageHero(
				'Meet the jobs',
				'Six jobs on two teams keep a Sunday on the screens and on the stream, and tell its story afterwards. You can start any of them knowing nothing.'
			),
			{
				id: 'learn',
				type: 'jobCards',
				variant: 'tabs',
				title: 'Learn {job} at home first',
				lede: 'Free videos and courses, if you like to know a bit before you sit down. Not needed to start.',
				link: { label: 'All the guides', href: '/learn' },
				timeNote: 'A few Sundays a quarter, your choice.',
				jobs: jobItems(['av', 'creative'])
			},
			cta({
				emphasis: 'secondary',
				title: 'Not sure which one suits you?',
				lede: 'Watch a Sunday from the booth first, or try one job for a single service. Either way, you decide after.'
			})
		]
	};
}
