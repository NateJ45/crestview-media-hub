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
			{ id: 'onair', type: 'thisSunday', variant: 'onAir' },
			{
				id: 'player',
				type: 'video',
				stageTitle: 'Watch on Subsplash',
				stageText: 'Opens the Crestview live stream. Before a service, it shows a countdown.',
				sideTitle: "Can't see the stream?",
				sideText: 'Open it on Subsplash, or in the Crestview app on your phone or TV.',
				buttons: [
					{ label: 'Open the live stream', href: subsplash.liveUrl },
					{ label: 'Past services and sermons', href: subsplash.mediaUrl },
					{ label: 'Crestview on YouTube', href: youtubeChannelUrl }
				],
				note: 'No sound? Check the volume on the player itself, then on your phone or computer.'
			},
			cta({
				emphasis: 'secondary',
				title: 'Someone like you makes this stream',
				lede: 'Every Sunday a few volunteers run the cameras and send the service out. You could be one of them.'
			})
		]
	};
}
