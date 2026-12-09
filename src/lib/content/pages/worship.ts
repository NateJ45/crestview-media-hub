// The public worship page (/worship): an invitation to sing or play with the worship team, as
// blocks. Starting words only: EVERY specific here (which service, rehearsal rhythm, "no
// audition") is a guess for the Worship Director to check (docs/WORSHIP-PUBLIC-PLAN.md section
// 2). The page stays dark until the hub's `bandRota` setting is on (src/lib/worship-public.ts), so
// nothing unchecked is public. Words are edited at /admin/pages/worship; this is only the
// default. No song titles, lyrics, names, contacts or counts of members, ever.
import type { GalleryItem, PageMeta } from '#lib/blocks/types.js';
import { pageHero, step, stepsExtras } from './shared';

const pic = (id: string, caption: string, size: GalleryItem['size'] = 'normal'): GalleryItem => ({
	photo: `media:${id}`,
	caption,
	size
});

/**
 * Pictures already live on the other public pages (library ids, released, checked by eye
 * 2026-12-09): the choir and the band, Sundays and services through the year. Captions never name
 * anyone. A slot with no ready picture draws the panel.
 */
export const worshipGallery: GalleryItem[] = [
	pic('life-ash-02', 'The band leads a quiet evening service.', 'wide'),
	pic('life-souper-01', 'The choir, mid-song.'),
	pic('life-sunday-01', 'Strings and a voice on a Sunday.'),
	pic('life-easter-04', 'The choir with brass and timpani on Easter morning.', 'wide'),
	pic('life-ash-01', 'A singer and a guitar.'),
	pic('life-maundy-03', 'The choir on Maundy Thursday.')
];

export function worshipPage(): PageMeta {
	return {
		seo: {
			title: 'Worship',
			description:
				'Sing or play with the worship band, or join the choir, at Crestview. Tell us what you do and a leader will write back.',
			image: null
		},
		blocks: [
			pageHero(
				'Come and sing or play with us',
				'The worship team leads our singing on Sunday, and there is room for more voices and more instruments. If you sing in the car or play in your bedroom, we would love to hear from you.',
				['Singers', 'Musicians', 'Choir']
			),
			{
				id: 'ways',
				type: 'perks',
				title: 'Three ways in',
				lede: 'Pick the one that sounds like you. {worshipLeads} will help you find the right fit.',
				items: [
					{
						title: 'Sing in the choir',
						text: 'The choir sings in our Traditional service and rehearses once a week. You do not need to read music.'
					},
					{
						title: 'Sing with the band',
						text: 'Lead vocals and harmonies in our Contemporary service. Tell us what you sing and we will find a spot.'
					},
					{
						title: 'Play with the band',
						text: 'Guitar, keys, bass, drums or something else. Tell us what you play and for how long, and we will talk it through.'
					}
				],
				link: null
			},
			{
				id: 'moments',
				type: 'gallery',
				title: 'What it looks like',
				lede: 'A few frames from our own Sundays.',
				items: worshipGallery
			},
			{
				id: 'sundays',
				type: 'steps',
				variant: 'day',
				title: 'What a Sunday looks like',
				items: [
					step({
						title: 'Arrive and settle in',
						meta: 'Early',
						text: 'Say hello, plug in or find your seat.'
					}),
					step({
						title: 'A short run-through',
						meta: 'Before the service',
						text: 'In the room with the sound and screen team, so nothing is a surprise.'
					}),
					step({
						title: 'Lead the singing',
						meta: 'In the service',
						text: 'You help the whole church sing together.'
					}),
					step({
						title: 'Pack up and go',
						meta: 'After',
						text: 'Put things away, a quick thank you, and you are free.'
					})
				],
				...stepsExtras,
				note: 'The details change with the service. A leader walks you through your first one.'
			},
			{
				id: 'first',
				type: 'steps',
				variant: 'process',
				title: 'From hello to the rota',
				items: [
					step({
						title: 'Say hello',
						text: 'Tell us whether you sing or play, and what.'
					}),
					step({
						title: 'Come to a rehearsal',
						text: 'Sit in and see how it feels. Nobody asks you to perform.'
					}),
					step({
						title: 'Sit in on a Sunday',
						text: 'Beside someone who knows the set, so you see how a service runs.'
					}),
					step({
						title: 'Join the rota',
						text: 'You pick the Sundays you can do. You will not be asked for every one.'
					})
				],
				...stepsExtras,
				note: 'Four steps from your first message to the rota.'
			},
			{
				id: 'faq',
				type: 'steps',
				variant: 'faq',
				title: 'Questions',
				items: [
					step({
						title: 'Who is it for?',
						text: 'Anyone who loves to sing or play and wants to serve. Young and old are welcome.'
					}),
					step({
						title: 'Do I need to audition?',
						text: 'We will have a friendly chat and hear you sing or play, so we can find the right fit.'
					}),
					step({
						title: 'Can I join if I am under 18?',
						text: 'You are welcome. A parent signs off first.'
					}),
					step({
						title: 'How much time is it?',
						text: 'A weekly rehearsal plus Sunday. You pick the Sundays you can do.'
					}),
					step({
						title: 'Do I need my own instrument?',
						text: 'Tell us what you have and we will sort the rest.'
					})
				],
				...stepsExtras,
				note: 'Something else on your mind? Find {worshipLeads} after any service, or [ask in the form](#join).',
				faces: 'worshipLeads'
			},
			{
				id: 'join',
				type: 'tryForm',
				variant: 'closing',
				title: 'Come and say hello',
				lede: 'Tell us whether you sing or play, and what. In the question box, say whether you are thinking of the choir or the band. A worship leader writes back.',
				items: [
					{
						title: 'What it is',
						text: 'Singing and playing with a friendly team that leads Sunday worship.'
					},
					{
						title: 'Time it asks',
						text: 'A weekly rehearsal and the Sundays you choose.'
					},
					{
						title: 'How to start',
						text: 'Come and sit in. Nothing to sign, and no pressure to come back.'
					}
				],
				photo: null,
				formTitle: ''
			}
		]
	};
}
