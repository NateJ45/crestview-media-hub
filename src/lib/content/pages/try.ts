// "Try a Sunday" (the sign-up form page), as blocks. The same closing band as the end of home
// and the Try dialog (redesign 2026-11-30): one design for all three.
import type { PageMeta } from '#lib/blocks/types.js';
import { coordinatorList } from '../involved';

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
				variant: 'closing',
				title: 'Try a Sunday',
				lede: `One service, sitting beside someone who knows the job. No experience needed, nothing to sign, and no pressure to come back. ${who} will find a Sunday that suits you.`,
				items: [],
				photo: null,
				formTitle: ''
			}
		]
	};
}
