// The public worship page (/worship): an invitation to sing or play with the worship team, as
// blocks. Starting words only: EVERY specific here (which service, rehearsal rhythm, "no
// audition") is a guess for the Worship Director to check (docs/REFERENCE.md "Public worship
// page", the words still to check). The page is always public (Nathan, 2026-12-09: never behind `bandRota` again). Since public
// lift step 11 (2026-12-12) it reads like a concert programme: a cover photograph, the band and
// the choir as two line-ups of parts, and the week as a running order (DESIGN.md "Worship
// programme page"). Words are edited at /admin/pages/worship; this
// is only the default. No song titles, lyrics, names, contacts or counts of members, ever.
import type { PageMeta } from '#lib/blocks/types.js';
import { tryHref } from '../involved';
import { step, stepsExtras } from './shared';

export function worshipPage(): PageMeta {
	return {
		seo: {
			title: 'Worship',
			description:
				'Sing or play with the worship band, or join the choir, at Crestview. Tell us what you do and a leader will write back.',
			image: null
		},
		blocks: [
			{
				id: 'hero',
				type: 'hero',
				variant: 'cover',
				title: 'Come and sing or play with us',
				lede: 'The worship team leads our singing on Sunday, and there is room for more voices and more instruments. If you sing in the car or play in your bedroom, we would love to hear from you.',
				photo: 'media:creative-lowlight-band',
				buttons: [{ label: 'Try a Sunday', href: tryHref }],
				badges: [],
				sunday: 'hide',
				// The two ways in, named on the first screen and linking to their line-ups.
				ways: [
					{
						label: 'The band',
						text: 'Vocals, keys, guitar, bass, drums and more.',
						href: '#band'
					},
					{
						label: 'The choir',
						text: 'Sing in the Traditional service. No need to read music.',
						href: '#choir'
					}
				]
			},
			{
				// Kept id: the Dock and old links point at #ways.
				id: 'ways',
				type: 'lineups',
				eyebrow: 'Two ways in',
				title: 'The band and the choir',
				lede: 'Pick the one that sounds like you. {worshipLeads} will help you find the right fit.',
				wantedText: 'Wanted',
				items: [
					{
						title: 'The band',
						kicker: 'Contemporary service',
						text: 'Lead vocals, harmonies and instruments. Tell us what you sing or play, and for how long, and we will talk it through.',
						parts: [
							{ name: 'Vocals', text: 'Lead or harmony. Tell us what you sing.' },
							{ name: 'Keys', text: 'Piano or keyboard.' },
							{ name: 'Acoustic guitar', text: 'Rhythm and chords under the singing.' },
							{ name: 'Electric guitar', text: 'Lines and texture around the tune.' },
							{ name: 'Bass', text: 'Bass guitar.' },
							{ name: 'Drums', text: 'Kit or cajon.' },
							{ name: 'And more', text: 'Strings, brass, anything else you play.' }
						],
						job: 'band',
						cta: 'Try the band'
					},
					{
						title: 'The choir',
						kicker: 'Traditional service',
						text: 'The choir rehearses once a week and sings in our Traditional service. You do not need to read music.',
						parts: [
							{ name: 'Soprano', text: 'The highest part.' },
							{ name: 'Alto', text: 'The part under the tune.' },
							{ name: 'Tenor', text: 'The part above the bass.' },
							{ name: 'Bass', text: 'The lowest part.' }
						],
						job: 'choir',
						cta: 'Try the choir'
					}
				]
			},
			{
				// Kept id: the Dock and old links point at #sundays.
				id: 'sundays',
				type: 'runningOrder',
				eyebrow: 'The week',
				title: 'A week, in order',
				lede: 'Rehearsal, a run-through and the two Sunday services.',
				items: [
					{
						when: 'Through the week',
						title: 'Rehearsal',
						text: 'A weekly rehearsal with the music in front of you. Nobody asks you to perform.'
					},
					{
						when: 'Before the service',
						title: 'Sound check',
						text: 'A short run-through with the sound and screen team, so nothing is a surprise.'
					},
					{
						when: '',
						service: 'first',
						title: 'Contemporary service',
						text: 'The band leads the singing.'
					},
					{
						when: '',
						service: 'second',
						title: 'Traditional service',
						text: 'The choir sings, with the congregation.'
					},
					{
						when: 'After',
						title: 'Pack up and go',
						text: 'Put things away, a quick thank you, and you are free.'
					}
				],
				note: 'The details change with the service. A leader walks you through your first one.'
			},
			{
				// The one picture section besides the cover: four short clips of the room. They play
				// without sound, so the heading promises a look and not a listen.
				id: 'sound',
				type: 'moments',
				title: 'What it looks like on a Sunday',
				items: ['choir-row', 'organ', 'violin', 'percussion'].map((c) => ({
					media: `media:life-clip-${c}`,
					caption: ''
				})),
				featured: 1,
				layout: 'strip'
			},
			{
				id: 'first',
				type: 'steps',
				variant: 'process',
				title: 'From hello to the team',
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
						title: 'Serve when you can',
						text: 'You pick the Sundays you can do. You will not be asked for every one.'
					})
				],
				...stepsExtras,
				note: 'Four steps from your first message to a place on the team.'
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
				team: 'worship',
				title: 'Come and say hello',
				lede: 'Tell us whether you would sing or play, and what, or that you would like to join the choir. {worshipLeads} writes back.',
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
