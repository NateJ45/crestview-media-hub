// "Try a Sunday" (the sign-up form page), as blocks.
import { mediaRef } from '#lib/blocks/photos.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { coordinatorList } from '../involved';
import { photos } from '../photos';

export function tryPage(): PageMeta {
	const who = coordinatorList();
	return {
		seo: {
			title: 'Try a Sunday',
			description:
				'Sit beside someone on the Crestview Media Team for one service. No experience needed, nothing to sign.',
			image: null
		},
		blocks: [
			{
				id: 'try',
				type: 'tryForm',
				variant: 'page',
				title: 'Try a Sunday',
				lede: 'One service, sitting beside someone who knows the job. No experience needed, nothing to sign, and no pressure to come back.',
				items: [
					{
						title: 'Tell us who you are',
						text: 'Three fields. Your name, how to reach you, and the job you are curious about.'
					},
					{
						title: `${who} gets in touch`,
						text: 'One of them finds a Sunday that suits you. You pick the date.'
					},
					{
						title: 'You sit beside someone for one service',
						text: 'Watch, ask anything, have a go if you like. Then you decide if it is for you.'
					}
				],
				photo: mediaRef(photos.visitor),
				formTitle: 'Tell us who you are'
			}
		]
	};
}
