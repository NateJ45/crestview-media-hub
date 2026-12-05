// "Watch live", as blocks. The service times in the lede are live ({streamTimes}).
import type { PageMeta } from '#lib/blocks/types.js';
import { subsplash, youtubeChannelUrl } from '../hub';
import { cta, pageHero } from './shared';

export function watchPage(): PageMeta {
	return {
		seo: {
			title: 'Watch live',
			description: 'Watch the Crestview Sunday service live, or catch up on the latest message.',
			image: null
		},
		blocks: [
			pageHero('Watch live', 'Both Sunday services stream live: {streamTimes}.'),
			{
				id: 'player',
				type: 'liveStage',
				liveTitle: 'Live now',
				offTitle: "We're off air",
				offText:
					'Both services stream here every Sunday, and the player comes on a little before each one. Until then, watch a past service or catch up on the latest sermon.',
				buttons: [
					{ label: 'Past services and sermons', href: subsplash.mediaUrl },
					{ label: 'Crestview on YouTube', href: youtubeChannelUrl }
				],
				note: 'No sound? Check the volume on the player itself, then on your phone or computer. You can also watch in the Crestview app on your phone or TV.'
			},
			// Live from Subsplash (subsplash.ts): draws nothing until the feed is on and has read.
			{
				id: 'sermons',
				type: 'sermons',
				title: 'Latest sermons',
				lede: 'Missed a Sunday? Catch up on the most recent messages.',
				count: 3,
				link: { label: 'Every sermon on Subsplash', href: subsplash.mediaUrl }
			},
			cta({
				emphasis: 'secondary',
				title: 'Someone like you makes this stream',
				lede: 'Every Sunday a few volunteers run the cameras and send the service out. You could be one of them.'
			})
		]
	};
}
