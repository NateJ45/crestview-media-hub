// "Try a Sunday" (the sign-up form page), as blocks. The same closing band as the end of home
// and the Try dialog (redesign 2026-11-30): one design for all three.
import type { PageMeta } from '#lib/blocks/types.js';

export function tryPage(): PageMeta {
	return {
		seo: {
			title: 'Try a Sunday',
			description:
				'Come along beside someone on the AV Team, the Creative team or Worship for one service. No experience needed, nothing to sign.',
			image: null
		},
		blocks: [
			{
				id: 'try',
				type: 'tryForm',
				variant: 'closing',
				title: 'Try a Sunday',
				lede: 'One service, beside someone who knows the job. No experience needed, nothing to sign, and no pressure to come back. A leader from your team will find a Sunday that suits you.',
				items: [
					{
						title: 'It takes a minute',
						text: 'Pick a team, tick what sounds like you (or say you are not sure yet) and tell us how to reach you.'
					},
					{
						title: 'A leader writes back',
						text: 'Within a few days, to find a Sunday that suits you.'
					},
					{
						title: 'You sit in on one service',
						text: 'Beside someone who knows the job. Then you decide.'
					}
				],
				photo: null,
				formTitle: ''
			}
		]
	};
}
