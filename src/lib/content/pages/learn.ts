// "Learn the jobs", as blocks. The guides themselves stay in learn.ts.
import type { PageMeta } from '#lib/blocks/types.js';
import { churchfrontChannel, churchfrontCourses } from '../learn';
import { cta, pageHero } from './shared';

export function learnPage(): PageMeta {
	return {
		seo: {
			title: 'Learn the jobs',
			description:
				'Free videos and courses for sound, slides, camera and the live stream, plus free lessons for photo and video. Watch one before you try a Sunday.',
			image: null
		},
		blocks: [
			pageHero(
				'Learn the jobs',
				"Curious what it's like in the booth? Watch one short video before you decide. Everything here is free, and none of it is homework.",
				['Free', 'Watch at home, at your own pace']
			),
			{
				id: 'start',
				type: 'guides',
				variant: 'fly',
				title: 'Start here',
				lede: 'One video per job. No account, no sign-up: press play and see.',
				figure: '',
				link: null,
				statement: 'Learn the jobs at home, at your own pace.'
			},
			{
				id: 'desk',
				type: 'deskTour',
				title: 'A tour of the desk',
				lede: 'The three things on the booth table, drawn simply. Tap a number to see what it does.'
			},
			{
				id: 'deep',
				type: 'guides',
				variant: 'byJob',
				title: 'Go deeper, whenever you like',
				lede: "Next steps for each job. Churchfront's courses need a free account, made with just your email.",
				figure: '',
				link: null
			},
			{
				id: 'creative',
				type: 'guides',
				variant: 'creative',
				title: 'Photo and video',
				lede: 'Never shot in a church before? Start here. These free lessons go deeper than we can on a Sunday. They are optional, and none of them is needed to start. Each one opens in its own tab.',
				figure: '',
				link: null
			},
			{
				id: 'room',
				type: 'guides',
				variant: 'general',
				title: 'How the room fits together',
				lede: 'For anyone who likes to know where the cables go.',
				figure: '',
				link: null
			},
			{
				id: 'credit',
				type: 'text',
				variant: 'tint',
				text: `Most of these come from [Churchfront on YouTube](${churchfrontChannel}) and their [free courses for church teams](${churchfrontCourses}), with an X32 desk guide from Plugged-in AV and help pages from Renewed Vision (ProPresenter) and Subsplash (our live stream). We link to them; we don't copy them. Every link opens on their site.`
			},
			cta({
				title: 'Seen enough to try it?',
				lede: 'Videos only go so far. The best way to learn is one Sunday beside someone who knows the job.',
				spacing: 'extra'
			})
		]
	};
}
