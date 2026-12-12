// "Learn the jobs", as blocks. The guides themselves stay in learn.ts. The page is short on
// purpose (redesign 2026-11-30). Since step 8 of the public lift (2026-12-12) the lesson index leads:
// every free video and course numbered and grouped by job in large type, a picture that follows
// the row you point at; our own desk tour (first before any outbound link from 2026-12-02 to
// 2026-12-12) now follows it. The photo and video lessons stay a browse row (round 2) so it never reads as homework.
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
				"Curious what it's like in the booth? Watch one video before you decide. Everything here is free and optional: watch at home, whenever suits you."
			),
			{
				id: 'lessons',
				type: 'guides',
				variant: 'index',
				title: 'Every lesson, by job',
				lede: 'Free, and in order from the best place to start. Videos come first in each job. The Churchfront courses need a free account, made with just your email.',
				figure: '',
				link: null
			},
			{
				id: 'desk',
				type: 'deskTour',
				title: 'Not sure what you are looking at? Our own desk tour',
				lede: "The three things on the booth table, drawn from the makers' manuals, so the videos make sense. Tap a number to see what each one does."
			},
			{
				id: 'creative',
				type: 'guides',
				variant: 'creative',
				title: 'Photo and video',
				lede: 'Never shot in a church before? Start here. These lessons go deeper than we can on a Sunday.',
				figure: '',
				link: null,
				fold: 'browse'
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
